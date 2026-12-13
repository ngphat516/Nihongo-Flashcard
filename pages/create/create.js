/**
 * Tạo thẻ: soạn một bộ thẻ.
 *
 *   pages/create/             → tạo bộ mới
 *   pages/create/?deck=<id>   → sửa bộ đó: tên, mô tả, màu bìa, thêm / sửa / xóa thẻ
 *
 * Mọi thay đổi chỉ nằm trên trang cho tới khi bấm Lưu (hoặc Ctrl+Enter). Lúc lưu, trang kiểm tra
 * hết các ô trước rồi mới ghi qua repo.js, nên một lượt lưu không dừng giữa chừng vì nhập sai.
 * Thẻ đã lưu bị xóa (bấm thùng rác hoặc xóa trắng cả 4 ô) thì hỏi xác nhận một lần trước khi lưu.
 *
 * Module trong folder: card-rows.js (các dòng thẻ), feedback.js (báo lỗi, toast, hộp xác nhận),
 * preview.js (thẻ xem trước, C4), paste.js (tách văn bản dán thành thẻ, C5).
 *
 * Xem trước (C4): khung thẻ hiện dòng đang focus hoặc đang gõ, theo chiều học của bộ; ‹ › chuyển
 * giữa các thẻ đã gõ, dòng đang xem được tô viền. "Xem thử cả bộ" (#review-dialog) lật lần lượt cả bộ.
 * Dán nhiều thẻ (C5): hộp thoại #paste-dialog, xem trước thành bảng, thêm vào các dòng thẻ (chưa lưu).
 * Xuất / nhập file (C7, file-io.js): Xuất file tải bản đã lưu (.csv hoặc .json). Nhập file đọc file rồi
 * mở chung hộp thoại với Dán nhiều thẻ (ẩn ô dán); bộ mới chưa có tên thì lấy tên, màu... từ file JSON.
 *
 * Tạo từ PDF bằng AI (AI1, AI2, ai.js): hộp thoại #ai-dialog; thẻ đã chọn thành dòng thẻ chưa lưu như Dán nhiều thẻ.
 * Bảng xem trước của Dán nhiều thẻ, Nhập file và AI dùng chung checked-table.js.
 * Thẻ tiếng Nhật (C9): createCards / updateCard nhận { term, meaning, reading, example }.
 * Màu bìa (C8): chọn màu từ DECK_COLORS qua .color-picker; tạo bộ mới chọn sẵn màu kế tiếp.
 * Chiều học (C10): radio name="direction" (DECK_DIRECTIONS), mặc định Nhật → Việt; xem trước đổi theo ngay.
 * Kanji chưa có [cách đọc] (reading.js): nhắc dưới ô Từ / Ví dụ, nút "Thêm cách đọc" chèn [] để gõ.
 * So trùng thẻ dùng plainFurigana(term) (furigana.js) để 約束[やくそく] trùng với 約束.
 * Trạng thái mạng (BE8, network.js): mở trang thì hiện "Đang tải bộ thẻ…", lỗi thì khung lỗi có nút Thử lại
 * (có mạng lại thì tự tải). Đang lưu thì khóa nút Lưu và ô chọn bộ. Lưu lỗi mạng thì giữ nguyên các dòng,
 * thanh Lưu ghi "Chưa lưu · Mất kết nối"; lần lưu sau đối chiếu với server trước để không tạo trùng bộ hay thẻ.
 */
import {
  createCards,
  createDeck,
  deleteCard,
  getCards,
  getDecks,
  updateCard,
  updateDeck,
} from '../../core/repo.js';
import { DECK_COLORS, DECK_DIRECTIONS, cleanText, LIMITS } from '../../core/models.js';
import { routes } from '../../core/routes.js';
import { $, getParam, h, startPage } from '../../core/dom.js';
import {
  autosize,
  autosizeRow,
  createCardRows,
  fieldsOf,
  hasContent,
  isRowChanged,
  snapshot,
} from './card-rows.js';
import { confirmDialog, setError, showFailure, toast } from './feedback.js';
import { createPreview } from './preview.js';
import { parsePaste } from './paste.js';
import { renderCheckedRows, summarizeRows } from './checked-table.js';
import { MAX_FILE_BYTES, cardsToCsv, cardsToJson, exportFileName, readCardFile } from './file-io.js';
import { addReadingBrackets } from './reading.js';
import { createAiDialog } from './ai.js';
import { createLoadState, findCreatedDeck, lockControl, matchSavedRows, saveProblem } from './network.js';

const DEFAULT_NEW_PER_DAY = 20;
const BLANK_ROWS_FOR_NEW_DECK = 3;

const form = $('#editor');
const select = $('#deck-select');
const nameInput = $('#deck-name');
const limitInput = $('#deck-limit');
const descInput = $('#deck-desc');
const addButton = $('#add-card');
const saveButton = $('#save');
const statusText = $('#status');
const notice = $('#notice');
const pasteDialog = $('#paste-dialog');
const pasteInput = $('#paste-input');
const pasteAdd = $('#paste-add');
const importInput = $('#import-file');
const exportDialog = $('#export-dialog');

const cards = createCardRows($('#cards'), $('#card-template'));
const { rows } = cards;
const preview = createPreview($('#preview'));
const reviewDialog = $('#review-dialog');
const review = createPreview(reviewDialog);
const loadState = createLoadState($('#load-state'));
const aiDialog = createAiDialog({
  getExistingTerms: () => rows.filter(hasContent).map((row) => fieldsOf(row).term),
  getDeckId: () => deck?.id ?? null,
  onAdd: (picked) => {
    addCardsToRows(picked);
    toast(`Đã thêm ${picked.length} thẻ do AI tạo. Kiểm tra lại rồi bấm Lưu để lưu vào bộ.`);
  },
});

let decks = [];
/** Bộ đang sửa; null khi đang tạo bộ mới. */
let deck = null;
/** id các thẻ đã lưu mà người dùng bấm xóa; chỉ xóa thật khi Lưu. */
let removedIds = [];
let saving = false;
/** Đang đọc thẻ của bộ vừa chọn ở ô chọn bộ. */
let opening = false;
/** Dòng đang hiện trong khung xem trước. */
let activeRow = null;
/** Kết quả parsePaste() của ô dán (hoặc readCardFile() của file nhập), thêm `selected`. */
let pasted = [];
/** Thông tin bộ trong file JSON đang nhập (tên, màu...); null khi dán hoặc file không có. */
let importedDeck = null;
/** Thẻ đã lưu của bộ, đọc lúc mở hộp thoại Xuất file. */
let exportCards = [];
/** Thẻ đang xem trong hộp thoại Xem thử: vị trí trong `reviewRows`. */
let reviewRows = [];
let reviewIndex = 0;
/** Trạng thái lúc mở trang: đang tải, tải lỗi (khung lỗi có nút Thử lại) hay đã mở xong. */
let loading = false;
let loaded = false;
/** Lần lưu trước lỗi mạng: lần lưu sau đối chiếu với server trước (reconcile). */
let unsure = false;
/** Đang tạo bộ mới mà lỗi mạng: tên đã gửi và id các bộ đã biết lúc gửi, để nhận ra bộ đã tạo trên server. */
let pendingDeck = null;
/** Chữ ngắn của lần lưu lỗi gần nhất (network.js › saveProblem), hiện cạnh "Chưa lưu" tới khi lưu được. */
let problem = '';

startPage(() => {
  window.addEventListener('online', onOnline);
  return load();
});

/** Mở trang: đọc các bộ rồi mở bộ trên ?deck= (hoặc bộ mới). Lỗi thì ẩn form, hiện khung lỗi có nút Thử lại. */
async function load({ manual = false } = {}) {
  if (loading || loaded) return;
  loading = true;
  loadState.loading('Đang tải bộ thẻ…');
  form.inert = true;
  form.setAttribute('aria-busy', 'true');
  let wantedId = null;
  try {
    decks = await getDecks();
    wantedId = getParam('deck');
    const wanted = wantedId ? decks.find((d) => d.id === wantedId) : null;
    if (wanted) await openDeck(wanted);
    else openNewDeck();
    loaded = true;
  } catch (err) {
    console.error(err);
    form.hidden = true;
    const button = loadState.failed(err, () => load({ manual: true }));
    if (manual) button.focus({ preventScroll: true });
    return;
  } finally {
    loading = false;
    form.inert = false;
    form.removeAttribute('aria-busy');
  }
  form.hidden = false;
  loadState.done();
  bindEvents();
  if (!deck) {
    if (wantedId) showNotice('Không tìm thấy bộ thẻ này. Bạn có thể tạo một bộ mới bên dưới.');
    if (matchMedia('(pointer: fine)').matches) nameInput.focus();
  }
}

/** Có mạng lại: mở trang đang lỗi thì tự tải lại; lần lưu trước lỗi mạng thì nhắc bấm Lưu (không tự gửi). */
function onOnline() {
  if (!loaded) {
    load();
    return;
  }
  if (!unsure || !problem) return;
  problem = '';
  refresh();
  toast('Đã có mạng lại. Bấm Lưu để lưu tiếp.');
}

// ------------------------------ Màu bìa ------------------------------

function nextDeckColor() {
  const last = decks.at(-1);
  return last ? DECK_COLORS[(DECK_COLORS.indexOf(last.color) + 1) % DECK_COLORS.length] : DECK_COLORS[0];
}

function getSelectedColor() {
  return form.elements.color?.value || DECK_COLORS[0];
}

function setSelectedColor(color) {
  const valid = DECK_COLORS.includes(color) ? color : DECK_COLORS[0];
  if (form.elements.color) form.elements.color.value = valid;
}

// ------------------------------ Chiều học (C10) ------------------------------

function getSelectedDirection() {
  return form.elements.direction?.value || DECK_DIRECTIONS[0];
}

function setSelectedDirection(direction) {
  form.elements.direction.value = DECK_DIRECTIONS.includes(direction) ? direction : DECK_DIRECTIONS[0];
}

// ------------------------------ Mở bộ ------------------------------

async function openDeck(target) {
  const deckCards = await getCards(target.id);
  deck = target;
  nameInput.value = deck.name;
  limitInput.value = deck.newPerDay;
  descInput.value = deck.description;
  setSelectedColor(deck.color);
  setSelectedDirection(deck.direction);
  cards.clear();
  deckCards.forEach((card) => cards.add(card));
  cards.add();
  afterOpen();
}

function openNewDeck() {
  deck = null;
  nameInput.value = '';
  limitInput.value = DEFAULT_NEW_PER_DAY;
  descInput.value = '';
  setSelectedColor(nextDeckColor());
  setSelectedDirection(DECK_DIRECTIONS[0]);
  cards.clear();
  for (let i = 0; i < BLANK_ROWS_FOR_NEW_DECK; i++) cards.add();
  afterOpen();
}

function afterOpen() {
  removedIds = [];
  // Lỗi của lần lưu trước thuộc về bộ cũ; bộ vừa mở đọc thẳng từ server nên không cần đối chiếu
  unsure = false;
  pendingDeck = null;
  problem = '';
  setError(nameInput, null);
  setError(limitInput, null);
  renderDeckOptions();
  renderHeader();
  setDeckParam(deck?.id);
  refresh();
}

/** Ghi bộ đang mở vào ?deck= (tải lại trang vẫn đúng bộ). Giữ nguyên các tham số khác trên URL. */
function setDeckParam(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('deck', id);
  else url.searchParams.delete('deck');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function renderDeckOptions() {
  select.replaceChildren(
    h('option', { value: '' }, '+ Bộ mới'),
    ...decks.map((d) => h('option', { value: d.id }, d.name)),
  );
  select.value = deck?.id ?? '';
  $('#deck-picker').hidden = decks.length === 0;
}

function renderHeader() {
  $('#page-title').textContent = deck ? deck.name : 'Bộ thẻ mới';
  $('#deck-links').hidden = !deck;
  if (deck) {
    $('#link-album').href = routes.album(deck.id);
    $('#link-study').href = routes.study(deck.id);
  }
}

/** Cập nhật số thứ tự, cảnh báo trùng và thanh Lưu. Gọi sau mỗi thay đổi. */
function refresh() {
  cards.refresh();
  if (!rows.includes(activeRow)) activeRow = rows.find(hasContent) ?? null;
  showPreview();
  const dirty = isDirty();
  const failed = dirty && Boolean(problem);
  // Lần lưu trước lỗi thì ghi lỗi thay cho số thẻ, để thanh Lưu ở 375px không cao thêm một dòng
  statusText.textContent = failed
    ? `Chưa lưu · ${problem}`
    : `${rows.filter(hasContent).length} thẻ${dirty ? ' · Chưa lưu' : ''}`;
  statusText.classList.toggle('is-dirty', dirty);
  statusText.classList.toggle('is-error', failed);
}

function showPreview() {
  preview.show(activeRow && fieldsOf(activeRow), activeRow, getSelectedDirection());
  const filled = rows.filter(hasContent);
  const position = filled.indexOf(activeRow);
  $('#preview-count').textContent = filled.length
    ? position >= 0 ? `Thẻ ${position + 1} / ${filled.length}` : `${filled.length} thẻ`
    : '';
  $('#preview-prev').disabled = !neighbour(-1);
  $('#preview-next').disabled = !neighbour(1);
  $('#open-review').disabled = !filled.length;
  for (const row of rows) row.el.classList.toggle('is-previewing', row === activeRow && filled.length > 1);
}

/** Dòng có nội dung liền trước (-1) hoặc liền sau (1) dòng đang xem trước. */
function neighbour(step) {
  const from = activeRow ? rows.indexOf(activeRow) : step > 0 ? -1 : rows.length;
  for (let i = from + step; i >= 0 && i < rows.length; i += step) {
    if (hasContent(rows[i])) return rows[i];
  }
  return null;
}

function stepPreview(step) {
  const row = neighbour(step);
  if (!row) return;
  activeRow = row;
  showPreview();
  row.el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function deckFields() {
  return {
    name: cleanText(nameInput.value),
    description: cleanText(descInput.value),
    newPerDay: limitInput.value.trim(),
    color: getSelectedColor(),
    direction: getSelectedDirection(),
  };
}

function isDeckChanged() {
  const { name, description, newPerDay, color, direction } = deckFields();
  if (!deck) return Boolean(name || description) || newPerDay !== String(DEFAULT_NEW_PER_DAY);
  return (
    name !== deck.name ||
    description !== deck.description ||
    newPerDay !== String(deck.newPerDay) ||
    color !== deck.color ||
    direction !== (deck.direction ?? DECK_DIRECTIONS[0])
  );
}

function isDirty() {
  return (
    removedIds.length > 0 ||
    isDeckChanged() ||
    rows.some((row) => (row.saved ? isRowChanged(row) : hasContent(row)))
  );
}

// ------------------------------ Sự kiện ------------------------------

function bindEvents() {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save();
  });
  form.addEventListener('input', onInput);
  form.addEventListener('keydown', onKeydown);
  $('#cards').addEventListener('click', (event) => {
    const button = event.target.closest('.create-card-delete');
    if (button) deleteRow(cards.find(button));
    const addReading = event.target.closest('.create-reading-add');
    if (addReading) insertReadingBrackets($('textarea', addReading.closest('.field')));
  });
  $('#cards').addEventListener('focusout', () => cards.refresh());
  $('#cards').addEventListener('focusin', (event) => {
    const row = cards.find(event.target);
    if (row && row !== activeRow) {
      activeRow = row;
      showPreview();
    }
  });
  $('#preview-prev').addEventListener('click', () => stepPreview(-1));
  $('#preview-next').addEventListener('click', () => stepPreview(1));
  $('#open-review').addEventListener('click', openReview);
  $('#review-prev').addEventListener('click', () => showReview(reviewIndex - 1));
  $('#review-next').addEventListener('click', () =>
    showReview(reviewIndex === reviewRows.length - 1 ? 0 : reviewIndex + 1));
  $('#review-flip').addEventListener('click', () => review.flip());
  $('#review-edit').addEventListener('click', editReviewed);
  $('#review-close').addEventListener('click', () => reviewDialog.close());
  reviewDialog.addEventListener('keydown', onReviewKeydown);
  bindReviewSwipe($('#review-stage'));
  $('#open-paste').addEventListener('click', openPaste);
  pasteInput.addEventListener('input', updatePaste);
  pasteInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      addPasted();
    }
  });
  pasteAdd.addEventListener('click', addPasted);
  $('#paste-cancel').addEventListener('click', () => pasteDialog.close());
  pasteDialog.addEventListener('close', () => { importedDeck = null; });
  $('#open-import').addEventListener('click', () => {
    importInput.value = '';
    importInput.click();
  });
  importInput.addEventListener('change', () => importFile(importInput.files[0]));
  $('#open-ai').addEventListener('click', () => aiDialog.open());
  $('#open-export').addEventListener('click', openExport);
  $('#export-csv').addEventListener('click', () => exportAs('csv'));
  $('#export-json').addEventListener('click', () => exportAs('json'));
  $('#export-close').addEventListener('click', () => exportDialog.close());
  addButton.addEventListener('click', () => {
    cards.add().term.focus();
    refresh();
  });
  select.addEventListener('change', onSelectDeck);
  window.addEventListener('beforeunload', (event) => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => rows.forEach(autosizeRow));
  });
}

function deleteRow(row) {
  const i = rows.indexOf(row);
  cards.remove(row);
  if (row.id) removedIds.push(row.id);
  const next = rows[i] ?? rows[i - 1];
  (next ? next.term : addButton).focus();
  refresh();
}

/** Nút "Thêm cách đọc": chèn [] sau cụm kanji thiếu đầu tiên, đặt con trỏ vào giữa để gõ luôn. */
function insertReadingBrackets(input) {
  const result = addReadingBrackets(input.value);
  if (!result) return;
  input.value = result.text;
  input.focus();
  input.setSelectionRange(result.cursor, result.cursor);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function onInput(event) {
  const input = event.target;
  if (input === select) return;
  if (input.classList.contains('create-card-input')) {
    autosize(input);
    activeRow = cards.find(input);
  }
  setError(input, null);
  refresh();
}

function onKeydown(event) {
  if (event.isComposing) return; // đang gõ bằng bộ gõ tiếng Nhật/Việt: Enter là để chọn chữ
  const input = event.target;
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    form.requestSubmit();
  } else if (event.key === 'Enter' && input.tagName === 'INPUT') {
    event.preventDefault(); // Enter trong ô một dòng không lưu ngay
  } else if (event.key === 'Tab' && !event.shiftKey && input.dataset.field === 'example') {
    // Tab ở ô Ví dụ của thẻ cuối: thêm dòng mới để gõ tiếp
    const row = cards.find(input);
    if (row === rows.at(-1) && hasContent(row)) {
      event.preventDefault();
      cards.add().term.focus();
      refresh();
    }
  }
}

async function onSelectDeck() {
  const target = decks.find((d) => d.id === select.value) ?? null;
  if (
    isDirty() &&
    !(await confirmDialog({
      title: 'Bỏ thay đổi chưa lưu?',
      text: 'Những gì bạn vừa sửa ở bộ này sẽ mất.',
      ok: 'Bỏ thay đổi',
    }))
  ) {
    select.value = deck?.id ?? '';
    return;
  }
  hideNotice();
  // Khóa ô chọn tới khi đọc xong thẻ của bộ mới chọn, để hai lần đổi bộ liền nhau không mở lẫn nhau;
  // `opening` chặn Lưu trong lúc các dòng thẻ đang được thay
  const unlock = lockControl(select);
  opening = true;
  form.setAttribute('aria-busy', 'true');
  try {
    if (target) await openDeck(target);
    else openNewDeck();
  } catch (err) {
    select.value = deck?.id ?? ''; // không mở được thì ô chọn quay về bộ đang hiện
    showFailure(err, 'Không mở được bộ thẻ');
  } finally {
    opening = false;
    form.removeAttribute('aria-busy');
    unlock();
  }
}

// ------------------------------ Xem thử cả bộ ------------------------------

function openReview() {
  reviewRows = rows.filter(hasContent);
  if (!reviewRows.length) return;
  reviewDialog.showModal();
  showReview(Math.max(0, reviewRows.indexOf(activeRow)));
  $('#review-stage .flashcard').focus();
}

function showReview(index) {
  if (index < 0 || index >= reviewRows.length) return;
  reviewIndex = index;
  const row = reviewRows[index];
  review.show(fieldsOf(row), row, getSelectedDirection());
  const total = reviewRows.length;
  $('#review-bar').style.width = `${((index + 1) / total) * 100}%`;
  // Thẻ cuối: báo hết bộ, nút Sau thành "Xem lại từ đầu" (mũi tên → vẫn dừng ở đây)
  const last = index === total - 1;
  $('#review-count').textContent = last && total > 1 ? `Thẻ ${total} / ${total} · Hết bộ` : `Thẻ ${index + 1} / ${total}`;
  $('#review-prev').disabled = index === 0;
  $('#review-next').disabled = total === 1;
  $('#review-next').classList.toggle('is-end', last);
  $('#review-next-label').textContent = last ? 'Xem lại từ đầu' : 'Sau';
}

function onReviewKeydown(event) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'ArrowLeft') showReview(reviewIndex - 1);
  else if (event.key === 'ArrowRight') showReview(reviewIndex + 1);
  else if (event.key === ' ' && !event.target.closest('.flashcard')) review.flip(); // thẻ là <button>: Space tự lật
  else return;
  event.preventDefault();
}

/** Vuốt ngang trên thẻ (điện thoại): sang trái là thẻ sau, sang phải là thẻ trước. Vuốt xong thì không lật. */
function bindReviewSwipe(stage) {
  let start = null;
  let swiped = false;
  stage.addEventListener('pointerdown', (event) => {
    start = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY };
    swiped = false;
  });
  stage.addEventListener('pointerup', (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped = true;
    showReview(reviewIndex + (dx < 0 ? 1 : -1));
  });
  stage.addEventListener('pointercancel', () => { start = null; });
  stage.addEventListener('click', (event) => {
    if (!swiped) return;
    swiped = false;
    event.stopPropagation();
  }, true);
}

/** Đóng hộp thoại, đưa con trỏ tới ô Từ của thẻ đang xem để sửa. */
function editReviewed() {
  const row = reviewRows[reviewIndex];
  reviewDialog.close();
  activeRow = row;
  showPreview();
  row.term.focus({ preventScroll: true });
  row.el.scrollIntoView({ block: 'center' });
}

// ------------------------------ Dán nhiều thẻ (C5) ------------------------------

function openPaste() {
  setPasteMode(null);
  pasteInput.value = '';
  updatePaste();
  pasteDialog.showModal();
  pasteInput.focus();
}

/** Hộp thoại dùng cho ô dán (fileName = null) hay cho file nhập: đổi tiêu đề, ẩn / hiện ô dán. */
function setPasteMode(fileName) {
  $('#paste-title').textContent = fileName ? `Nhập file ${fileName}` : 'Dán nhiều thẻ';
  $('#paste-field').hidden = Boolean(fileName);
  $('#paste-file-hint').hidden = !fileName;
}

function updatePaste() {
  const terms = rows.filter(hasContent).map((row) => fieldsOf(row).term);
  pasted = parsePaste(pasteInput.value, terms).map((item) => ({ ...item, selected: !item.error }));
  renderPaste();
}

function renderPaste() {
  renderCheckedRows($('#paste-rows'), pasted, updatePasteSummary);
  $('#paste-preview').hidden = !pasted.length;
  updatePasteSummary();
}

function updatePasteSummary() {
  const { picked, summary } = summarizeRows(pasted);
  $('#paste-summary').textContent = summary;
  pasteAdd.textContent = picked ? `Thêm ${picked} thẻ` : 'Thêm thẻ';
  pasteAdd.disabled = !picked;
}

// ------------------------------ Nhập file (C7) ------------------------------

async function importFile(file) {
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    toast('File lớn quá 2 MB. Hãy chia nhỏ rồi nhập từng phần.', true);
    return;
  }
  let text;
  try {
    text = await file.text();
  } catch {
    toast('Không đọc được file này.', true);
    return;
  }
  const terms = rows.filter(hasContent).map((row) => fieldsOf(row).term);
  const result = readCardFile(file.name, text, terms);
  if (result.error) {
    toast(result.error, true);
    return;
  }
  pasted = result.rows.map((item) => ({ ...item, selected: !item.error }));
  importedDeck = willUseImportedDeck() ? result.deck : null;
  setPasteMode(file.name);
  $('#paste-file-hint').textContent = importedDeck?.name
    ? `Bộ chưa có tên nên sẽ lấy tên “${importedDeck.name}”, mô tả, màu bìa và chiều học theo file. Bỏ chọn dòng không muốn thêm.`
    : 'Kiểm tra lại trước khi thêm. Bỏ chọn dòng không muốn thêm.';
  renderPaste();
  pasteDialog.showModal();
  pasteAdd.disabled ? $('#paste-cancel').focus() : pasteAdd.focus();
}

/** Thông tin bộ trong file chỉ dùng khi đang tạo bộ mới và chưa gõ tên. */
function willUseImportedDeck() {
  return !deck && !cleanText(nameInput.value);
}

function applyImportedDeck(info) {
  if (info.name) nameInput.value = info.name;
  if (info.description !== undefined) descInput.value = info.description;
  if (info.newPerDay !== undefined) limitInput.value = info.newPerDay;
  if (info.color) setSelectedColor(info.color);
  if (info.direction) setSelectedDirection(info.direction);
  setError(nameInput, null);
  setError(limitInput, null);
  $('#page-title').textContent = info.name || 'Bộ thẻ mới';
}

// ------------------------------ Xuất file (C7) ------------------------------

async function openExport() {
  if (!deck) return;
  const unlock = lockControl($('#open-export'));
  try {
    exportCards = await getCards(deck.id);
  } catch (err) {
    showFailure(err, 'Không tải được thẻ để xuất file');
    return;
  } finally {
    unlock();
  }
  $('#export-text').textContent = exportCards.length
    ? `${exportCards.length} thẻ đã lưu của bộ “${deck.name}”. Chọn định dạng:`
    : `Bộ “${deck.name}” chưa có thẻ nào đã lưu. File sẽ chỉ có thông tin bộ.`;
  $('#export-unsaved').hidden = !isDirty();
  exportDialog.showModal();
  $('#export-csv').focus();
}

function exportAs(format) {
  const text = format === 'csv' ? cardsToCsv(exportCards) : cardsToJson(deck, exportCards);
  const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json';
  const fileName = exportFileName(deck.name, format);
  downloadText(fileName, text, type);
  exportDialog.close();
  toast(`Đã tải ${fileName}`);
}

function downloadText(fileName, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: fileName, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Điền các dòng đã chọn vào dòng thẻ trống (chưa lưu), hết dòng trống thì thêm dòng mới. */
function addPasted() {
  const picked = pasted.filter((item) => item.selected).map((item) => item.card);
  if (!picked.length) return;
  const withDeck = Boolean(importedDeck && willUseImportedDeck());
  if (withDeck) applyImportedDeck(importedDeck);
  importedDeck = null;
  pasteDialog.close();
  addCardsToRows(picked);
  toast(`Đã thêm ${picked.length} thẻ${withDeck ? ' và thông tin bộ' : ''}. Bấm Lưu để lưu vào bộ.`);
}

/**
 * Thêm thẻ thành dòng thẻ chưa lưu (dán, nhập file, AI): điền vào dòng trống trước, hết thì thêm dòng.
 * @param {{ term: string, meaning: string, reading: string, example: string }[]} picked
 */
function addCardsToRows(picked) {
  const blanks = rows.filter((row) => !row.id && !hasContent(row));
  const added = picked.map((card) => {
    const row = blanks.shift() ?? cards.add();
    for (const field of Object.keys(card)) row[field].value = card[field];
    autosizeRow(row);
    return row;
  });
  if (hasContent(rows.at(-1))) cards.add();
  activeRow = added[0];
  refresh();
  added[0].el.scrollIntoView({ block: 'center' });
}

// ------------------------------ Lưu ------------------------------

async function save() {
  if (saving || opening) return;
  const invalid = validate();
  if (invalid.length) {
    invalid[0].focus({ preventScroll: true });
    invalid[0].scrollIntoView({ block: 'center' });
    toast(`Còn ${invalid.length} ô cần sửa.`, true);
    return;
  }

  const filled = rows.filter(hasContent);
  const toDelete = [...removedIds, ...rows.filter((row) => row.id && !hasContent(row)).map((row) => row.id)];
  if (
    toDelete.length &&
    !(await confirmDialog({
      title: `Xóa ${toDelete.length} thẻ?`,
      text: 'Các thẻ này và tiến độ học của chúng sẽ bị xóa khỏi bộ. Không hoàn tác được.',
      ok: 'Xóa và lưu',
    }))
  ) {
    return;
  }

  // Đang lưu: khóa nút Lưu và ô chọn bộ; vẫn gõ được, chỗ gõ thêm thành "Chưa lưu" cho lần sau
  saving = true;
  const unlockSave = lockControl(saveButton);
  const unlockSelect = lockControl(select);
  saveButton.textContent = 'Đang lưu…';
  form.setAttribute('aria-busy', 'true');
  const wasNew = !deck;
  try {
    if (unsure) await reconcile();
    const fields = { ...deckFields(), newPerDay: Number(limitInput.value) };
    if (!deck) {
      pendingDeck = { name: fields.name, knownIds: new Set(decks.map((d) => d.id)) };
      deck = await createDeck(fields);
      pendingDeck = null;
      decks = [...decks, deck];
      showDeck(); // lỗi ở bước sau thì trang vẫn đang ở bộ vừa tạo (tiêu đề, ?deck=)
    } else if (isDeckChanged()) {
      deck = await updateDeck(deck.id, fields);
      decks = decks.map((d) => (d.id === deck.id ? deck : d));
    }

    for (const row of filled.filter((r) => r.id && isRowChanged(r))) {
      const card = await updateCard(row.id, fieldsOf(row));
      row.saved = snapshot(card);
    }
    const fresh = filled.filter((row) => !row.id);
    if (fresh.length) {
      const created = await createCards(deck.id, fresh.map(fieldsOf));
      created.forEach((card, i) => {
        fresh[i].id = card.id;
        fresh[i].saved = snapshot(card);
        // Dòng bị xóa trong lúc đang lưu: thẻ đã lên server, lần lưu sau xóa nó
        if (!rows.includes(fresh[i])) removedIds.push(card.id);
      });
    }
    for (const id of toDelete) await deleteCard(id);
    // Chỉ bỏ id vừa xóa; thẻ bị xóa trong lúc đang lưu vẫn chờ lần lưu sau
    removedIds = removedIds.filter((id) => !toDelete.includes(id));
    unsure = false;
    problem = '';

    tidyRowsAfterSave();
    showDeck();
    hideNotice();
    toast(wasNew ? 'Đã tạo bộ thẻ' : 'Đã lưu');
  } catch (err) {
    // Lỗi mạng: không biết request cuối đã tới server chưa, lần lưu sau đối chiếu trước (reconcile)
    if (err?.name === 'NetworkError') unsure = true;
    problem = saveProblem(err);
    showFailure(err, err?.name === 'NetworkError' ? 'Chưa lưu xong' : 'Không lưu được');
  } finally {
    saving = false;
    saveButton.textContent = 'Lưu';
    form.removeAttribute('aria-busy');
    unlockSelect();
    unlockSave();
    refresh();
  }
}

/** Bộ đang mở vừa tạo hoặc vừa lưu: cập nhật ô chọn bộ, tiêu đề, các link và ?deck=. */
function showDeck() {
  renderDeckOptions();
  renderHeader();
  setDeckParam(deck.id);
}

/**
 * Lần lưu trước lỗi mạng (xem network.js): đọc lại server, nhận bộ và các thẻ đã lưu mà trang chưa
 * nhận được kết quả, để lần lưu này không tạo trùng. Lỗi mạng ở đây thì lần lưu sau đối chiếu lại.
 */
async function reconcile() {
  if (!deck && pendingDeck) {
    const latest = await getDecks();
    deck = findCreatedDeck(latest, pendingDeck.knownIds, pendingDeck.name);
    decks = latest;
    pendingDeck = null;
    if (deck) showDeck();
  }
  if (!deck) return;
  const fresh = rows.filter((row) => hasContent(row) && !row.id);
  if (!fresh.length) return;
  // Thẻ đã gắn với một dòng, hoặc đang chờ xóa, không được ghép với dòng mới
  const taken = new Set([...rows.map((row) => row.id).filter(Boolean), ...removedIds]);
  const matches = matchSavedRows(fresh.map(fieldsOf), await getCards(deck.id), taken);
  matches.forEach((card, i) => {
    if (!card) return;
    fresh[i].id = card.id;
    fresh[i].saved = snapshot(card);
  });
}

/** Kiểm tra mọi ô, báo lỗi dưới từng ô. Trả về các ô sai theo thứ tự trên trang. */
function validate() {
  const invalid = [];
  const fail = (input, message) => {
    setError(input, message);
    invalid.push(input);
  };
  const { name, newPerDay } = deckFields();
  if (!name) fail(nameInput, 'Nhập tên bộ thẻ.');
  const limit = Number(newPerDay);
  if (newPerDay === '' || !Number.isInteger(limit) || limit < 0 || limit > LIMITS.newPerDayMax) {
    fail(limitInput, `Nhập số nguyên từ 0 đến ${LIMITS.newPerDayMax}.`);
  }
  for (const row of rows) {
    if (!hasContent(row)) continue;
    const { term, meaning } = fieldsOf(row);
    if (!term) fail(row.term, 'Nhập từ.');
    if (!meaning) fail(row.meaning, 'Nhập nghĩa.');
  }
  return invalid;
}

/** Sau khi lưu: bỏ các dòng trống (trừ dòng đang gõ) và chừa đúng một dòng trống ở cuối. */
function tidyRowsAfterSave() {
  const active = document.activeElement;
  const lastBefore = rows.at(-1);
  for (const row of [...rows]) {
    if (!hasContent(row) && !row.el.contains(active)) cards.remove(row);
  }
  if (rows.length && !hasContent(rows.at(-1))) return;
  const blank = cards.add();
  // Vừa lưu từ thẻ cuối (VD bấm Ctrl+Enter) thì đưa con trỏ xuống dòng mới để gõ thẻ tiếp theo
  if (lastBefore?.el.contains(active)) blank.term.focus();
}

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function hideNotice() {
  notice.hidden = true;
  notice.textContent = '';
}
