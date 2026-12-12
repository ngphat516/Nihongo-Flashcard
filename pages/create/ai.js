/**
 * Tạo thẻ từ PDF bằng AI (AI1, AI2): hộp thoại #ai-dialog của trang Tạo thẻ.
 *
 * Luồng:
 *   1. Mở hộp thoại → GET /api/ai/usage: đã đăng nhập chưa, hôm nay còn mấy lượt.
 *   2. Chọn PDF → pdf-text.js tách chữ ngay trên trình duyệt (file không gửi đi đâu).
 *   3. Đọc xong thì điền sẵn khoảng trang gợi ý (các trang đầu vừa MAX_AI_TEXT ký tự) và DỪNG, chưa gọi AI: mỗi lần
 *      gọi tốn một lượt, nên người dùng kiểm tra / sửa khoảng trang rồi bấm "Tạo thẻ" mới gửi POST /api/ai/cards.
 *      Đổi khoảng trang rồi bấm "Tạo lại" thì tốn thêm một lượt.
 *   4. Bảng xem trước (checked-table.js): bỏ chọn, nhắc trùng với thẻ đang có (trùng thì bỏ chọn sẵn), nhắc thiếu
 *      cách đọc. "Thêm N thẻ" → thành dòng thẻ chưa lưu, sửa được; bấm Lưu mới ghi qua repo.js (createCards).
 * Kết quả AI không bao giờ được lưu thẳng.
 *
 * Gọi /api/ai/* bằng fetch (không phải dữ liệu bộ thẻ nên không qua repo.js). Cần đăng nhập và chạy trên server của
 * nhóm (cùng origin); bản tĩnh không có /api thì báo không dùng được.
 */
import { $ } from '../../core/dom.js';
import { checkRows } from './paste.js';
import { renderCheckedRows, summarizeRows } from './checked-table.js';
import { MAX_AI_TEXT, MAX_PDF_BYTES, PdfError, pickPageRange, readPdfPages, textForRange } from './pdf-text.js';

const API_BASE = new URL('../../api/', import.meta.url);
const number = (n) => n.toLocaleString('vi-VN');
const SIGN_IN_MESSAGE = 'Cần đăng nhập để tạo thẻ bằng AI. Bấm nút Tài khoản để đăng nhập bằng Google.';

/**
 * Dấu "đã đăng nhập" mà core/storage.js ghi (SIGNED_IN_KEY). Trang không import storage.js nên đọc thẳng key này;
 * khách thì báo cần đăng nhập ngay, không gọi API (tránh dòng lỗi 401 đỏ trong Console).
 */
function maybeSignedIn() {
  try {
    return localStorage.getItem('nholau-signed-in') === '1';
  } catch {
    return false;
  }
}

/** Lỗi gọi API AI, `message` hiện được cho người dùng. */
class AiFailure extends Error {
  name = 'AiFailure';
}

async function api(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(new URL(path, API_BASE), {
      method,
      signal,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new AiFailure('Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  if (res.status === 401) throw new AiFailure(SIGN_IN_MESSAGE);
  if (!data?.error?.message) throw new AiFailure('Bản app này không có máy chủ nên chưa dùng được AI. Hãy mở app qua máy chủ của nhóm.');
  throw new AiFailure(data.error.message);
}

/**
 * @param {{
 *   getExistingTerms: () => string[],  từ của các dòng thẻ đang có (để nhắc trùng)
 *   getDeckId: () => string | null,    bộ đã lưu đang sửa; null khi tạo bộ mới
 *   onAdd: (cards: { term: string, meaning: string, reading: string, example: string }[]) => void,
 * }} options
 */
export function createAiDialog({ getExistingTerms, getDeckId, onAdd }) {
  const dialog = $('#ai-dialog');
  const fileInput = $('#ai-file');
  const pickButton = $('#ai-pick');
  const fromInput = $('#ai-from');
  const toInput = $('#ai-to');
  const runButton = $('#ai-run');
  const addButton = $('#ai-add');
  const status = $('#ai-status');

  /** Chữ từng trang của PDF đang chọn. */
  let pages = [];
  /** Kết quả checkRows() của thẻ AI trả về, kèm `selected`. */
  let items = [];
  let quota = null;
  let busy = false;
  let generated = false;
  /** Hủy lần gọi AI đang chạy khi đóng hộp thoại hay chọn file khác. */
  let controller = null;
  /** Tăng mỗi lần mở hộp thoại / chọn file / gọi AI; kết quả của lượt cũ về muộn thì bỏ. */
  let turn = 0;

  pickButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const [file] = fileInput.files;
    fileInput.value = ''; // chọn lại đúng file đó vẫn chạy
    if (file) loadFile(file);
  });
  for (const input of [fromInput, toInput]) {
    input.addEventListener('input', render);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!runButton.disabled) generate();
      }
    });
  }
  runButton.addEventListener('click', () => generate());
  addButton.addEventListener('click', add);
  $('#ai-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    turn++;
    controller?.abort();
    busy = false;
  });

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
    status.classList.toggle('is-busy', busy);
  }

  /** Khoảng trang đang nhập và chữ của nó; `error` là lý do chưa gửi được. */
  function readRange() {
    const from = Number(fromInput.value);
    const to = Number(toInput.value);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > pages.length) {
      return { from, to, text: '', error: `Chọn trang từ 1 đến ${pages.length}, trang đầu không lớn hơn trang cuối.` };
    }
    const text = textForRange(pages, from, to);
    if (!text) return { from, to, text, error: 'Các trang này không có chữ (có thể là ảnh scan).' };
    if (text.length > MAX_AI_TEXT) {
      return { from, to, text, error: `Trang ${from}–${to} có ${number(text.length)} ký tự, quá ${number(MAX_AI_TEXT)}. Hãy chọn ít trang hơn.` };
    }
    return { from, to, text, error: '' };
  }

  function render() {
    const noTurns = quota?.remaining === 0;
    $('#ai-quota').textContent = quota ? `Còn ${quota.remaining}/${quota.limit} lượt hôm nay` : '';
    pickButton.disabled = busy || !quota || noTurns;

    $('#ai-range').hidden = !pages.length;
    if (pages.length) {
      const range = readRange();
      $('#ai-page-count').textContent = `/ ${pages.length} trang`;
      $('#ai-range-hint').textContent = range.error || `${number(range.text.length)} / ${number(MAX_AI_TEXT)} ký tự`;
      $('#ai-range-hint').classList.toggle('is-error', Boolean(range.error));
      runButton.textContent = generated ? 'Tạo lại' : 'Tạo thẻ';
      runButton.disabled = busy || noTurns || Boolean(range.error);
    }

    $('#ai-preview').hidden = !items.length;
    $('#ai-preview').setAttribute('aria-busy', String(busy));
    updateSummary();
  }

  function updateSummary() {
    const { picked, summary } = summarizeRows(items, 'thẻ');
    $('#ai-summary').textContent = summary;
    addButton.textContent = picked ? `Thêm ${picked} thẻ` : 'Thêm thẻ';
    addButton.disabled = busy || !picked;
  }

  function setBusy(on, message) {
    busy = on;
    setStatus(message ?? '');
    render();
  }

  /** Mở hộp thoại mới: quên PDF và kết quả lần trước, hỏi server còn mấy lượt. */
  async function open() {
    const mine = ++turn;
    controller?.abort();
    pages = [];
    items = [];
    quota = null;
    generated = false;
    $('#ai-file-name').textContent = 'Chưa chọn file';
    renderCheckedRows($('#ai-rows'), items, updateSummary);
    dialog.showModal();
    if (!maybeSignedIn()) {
      busy = false;
      setStatus(SIGN_IN_MESSAGE, true);
      render();
      $('#ai-cancel').focus();
      return;
    }
    setBusy(true, 'Đang kiểm tra tài khoản…');
    try {
      const usage = await api('ai/usage');
      if (mine !== turn) return;
      quota = usage;
      setBusy(false, usage.remaining === 0
        ? 'Hôm nay bạn đã dùng hết lượt tạo thẻ bằng AI. Ngày mai thử lại nhé.'
        : 'Chọn file PDF có chữ (không phải ảnh scan), kiểm tra khoảng trang rồi bấm Tạo thẻ.');
      (usage.remaining === 0 ? $('#ai-cancel') : pickButton).focus();
    } catch (err) {
      if (mine !== turn) return;
      busy = false;
      setStatus(err.message, true);
      render();
      $('#ai-cancel').focus();
    }
  }

  async function loadFile(file) {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setStatus('Chỉ nhận file .pdf.', true);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setStatus(`File lớn quá ${MAX_PDF_BYTES / 1024 / 1024} MB. Hãy tách PDF thành file nhỏ hơn.`, true);
      return;
    }
    const mine = ++turn;
    controller?.abort();
    pages = [];
    items = [];
    generated = false;
    renderCheckedRows($('#ai-rows'), items, updateSummary);
    $('#ai-file-name').textContent = file.name;
    setBusy(true, 'Đang đọc PDF…');
    let result;
    try {
      result = await readPdfPages(file, {
        onProgress: (done, total) => mine === turn && setStatus(`Đang đọc PDF… trang ${done}/${total}`),
      });
    } catch (err) {
      if (mine !== turn) return;
      busy = false;
      setStatus(err instanceof PdfError ? err.message : 'Không đọc được file này.', true);
      render();
      return;
    }
    if (mine !== turn) return;
    if (!result.some((text) => text.trim())) {
      busy = false;
      setStatus('PDF chỉ có ảnh (bản scan) — chưa hỗ trợ.', true);
      render();
      return;
    }
    pages = result;
    const range = pickPageRange(pages);
    fromInput.max = toInput.max = String(pages.length);
    fromInput.value = String(range.from);
    toInput.value = String(range.to);
    busy = false;
    // Không tự gọi AI: mỗi lần gọi tốn một lượt, để người dùng xem khoảng trang gợi ý trước (VD bỏ bìa, mục lục).
    setStatus(range.tooLong
      ? `Riêng trang ${range.from} đã quá ${number(MAX_AI_TEXT)} ký tự. Chọn trang khác rồi bấm Tạo thẻ.`
      : `Đã đọc ${pages.length} trang. Kiểm tra khoảng trang rồi bấm Tạo thẻ (mỗi lần tạo dùng 1 lượt).`, range.tooLong);
    render();
    fromInput.focus();
  }

  async function generate() {
    const range = readRange();
    if (range.error) {
      setStatus(range.error, true);
      return;
    }
    const mine = ++turn;
    controller?.abort();
    controller = new AbortController();
    items = [];
    renderCheckedRows($('#ai-rows'), items, updateSummary);
    const partial = range.from > 1 || range.to < pages.length;
    setBusy(true, `AI đang tạo thẻ từ trang ${range.from}–${range.to}${partial ? ` (trên ${pages.length} trang)` : ''}… thường mất 5–30 giây.`);
    try {
      const deckId = getDeckId();
      const data = await api('ai/cards', {
        method: 'POST',
        body: { text: range.text, ...(deckId && { deckId }) },
        signal: controller.signal,
      });
      if (mine !== turn) return;
      generated = true;
      quota = { ...quota, remaining: data.remaining };
      items = checkRows(
        data.cards.map((card, i) => ({ line: i + 1, parts: [card.term, card.meaning, card.reading, card.example] })),
        getExistingTerms(),
      ).map((item) => ({ ...item, selected: !item.error && !item.duplicate }));
      renderCheckedRows($('#ai-rows'), items, updateSummary);
      busy = false;
      setStatus(items.length
        ? `Đã tạo ${items.length} thẻ từ trang ${range.from}–${range.to}. Bỏ chọn thẻ không cần, thêm rồi vẫn sửa được.`
        : 'AI không tìm thấy từ vựng tiếng Nhật trong các trang này. Thử khoảng trang khác.');
      render();
      // preventScroll: focus vào nút ở đáy không kéo hộp thoại xuống làm khuất tiêu đề và dòng cảnh báo riêng tư.
      (items.length ? addButton : runButton).focus({ preventScroll: true });
    } catch (err) {
      if (err?.name === 'AbortError' || mine !== turn) return;
      busy = false;
      setStatus(err.message, true);
      render();
      // Server hoàn lượt khi AI lỗi, hoặc báo hết lượt: hỏi lại số lượt còn để nút và dòng "Còn x lượt" đúng.
      api('ai/usage').then((usage) => {
        if (mine !== turn) return;
        quota = usage;
        render();
      }).catch(() => {});
    }
  }

  function add() {
    const picked = items.filter((item) => item.selected).map((item) => item.card);
    if (!picked.length) return;
    dialog.close();
    onAdd(picked);
  }

  return { open };
}
