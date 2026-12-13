/**
 * Tạo thẻ: soạn một bộ thẻ.
 *
 *   pages/create/             → tạo bộ mới
 *   pages/create/?deck=<id>   → sửa bộ đó: tên, mô tả, màu bìa, thêm / sửa / xóa thẻ
 *
 * File này là điểm vào: mở trang, mở bộ, nối các phần dưới đây với nhau và gắn sự kiện của form.
 * Mọi thay đổi chỉ nằm trên trang cho tới khi bấm Lưu (hoặc Ctrl+Enter).
 *
 * Module trong folder:
 *   deck-form.js      phần bộ thẻ: ô chọn bộ, tiêu đề, tên, mô tả, số thẻ mới/ngày, màu bìa (C8), chiều học (C10)
 *   card-rows.js      các dòng thẻ 4 ô (C2, C9); reading.js nhắc kanji chưa có [cách đọc], nút "Thêm cách đọc"
 *   preview-panel.js  khung xem trước và hộp thoại "Xem thử cả bộ" (C4), thẻ vẽ bằng preview.js
 *   paste-dialog.js   Dán nhiều thẻ (C5) và Nhập file (C7): paste.js, file-io.js, bảng checked-table.js
 *   export-dialog.js  Xuất file (C7): file-io.js
 *   ai.js             Tạo từ PDF bằng AI (AI1, AI2): pdf-text.js, bảng checked-table.js
 *   save.js           kiểm tra và lưu (C2, C3), đối chiếu sau lỗi mạng (BE8)
 *   network.js        khung "Đang tải bộ thẻ…" / lỗi lúc mở trang, khóa nút khi chờ mạng, đối chiếu (BE8)
 *   feedback.js       báo lỗi dưới ô, toast, hộp xác nhận
 *
 * Thẻ từ Dán nhiều thẻ, Nhập file và AI thành dòng thẻ chưa lưu (addCardsToRows), sửa được rồi mới Lưu.
 * Mở trang lỗi thì khung lỗi có nút Thử lại; có mạng lại (sự kiện online) thì tự tải.
 */
import { getCards, getDecks } from '../../core/repo.js';
import { $, getParam, startPage } from '../../core/dom.js';
import { autosize, autosizeRow, createCardRows, fieldsOf, hasContent, isRowChanged } from './card-rows.js';
import { confirmDialog, setError, showFailure, toast } from './feedback.js';
import { addReadingBrackets } from './reading.js';
import { createAiDialog } from './ai.js';
import { createLoadState, lockControl } from './network.js';
import { createDeckForm } from './deck-form.js';
import { createPreviewPanel } from './preview-panel.js';
import { createPasteDialog } from './paste-dialog.js';
import { createExportDialog } from './export-dialog.js';
import { createSaver } from './save.js';

const BLANK_ROWS_FOR_NEW_DECK = 3;

const form = $('#editor');
const select = $('#deck-select');
const addButton = $('#add-card');
const statusText = $('#status');
const notice = $('#notice');

/**
 * Trạng thái của trang, save.js đọc và ghi cùng object này.
 *   decks       các bộ đã đọc, cũ trước mới sau
 *   deck        bộ đang sửa; null khi đang tạo bộ mới
 *   removedIds  id các thẻ đã lưu mà người dùng bấm xóa; chỉ xóa thật khi Lưu
 *   opening     đang đọc thẻ của bộ vừa chọn ở ô chọn bộ (chặn Lưu)
 */
const state = { decks: [], deck: null, removedIds: [], opening: false };
/** Trạng thái lúc mở trang: đang tải, tải lỗi (khung lỗi có nút Thử lại) hay đã mở xong. */
let loading = false;
let loaded = false;

const cards = createCardRows($('#cards'), $('#card-template'));
const { rows } = cards;
const deckForm = createDeckForm(form);
const panel = createPreviewPanel({ rows, getDirection: deckForm.direction });
const loadState = createLoadState($('#load-state'));
const existingTerms = () => rows.filter(hasContent).map((row) => fieldsOf(row).term);
const pasteDialog = createPasteDialog({
  getExistingTerms: existingTerms,
  // Thông tin bộ trong file chỉ dùng khi đang tạo bộ mới và chưa gõ tên
  canUseDeckInfo: () => !state.deck && !deckForm.values().name,
  applyDeckInfo: deckForm.applyInfo,
  onAdd: addCardsToRows,
});
const exportDialog = createExportDialog({ getDeck: () => state.deck, isDirty });
const aiDialog = createAiDialog({
  getExistingTerms: existingTerms,
  getDeckId: () => state.deck?.id ?? null,
  onAdd: (picked) => {
    addCardsToRows(picked);
    toast(`Đã thêm ${picked.length} thẻ do AI tạo. Kiểm tra lại rồi bấm Lưu để lưu vào bộ.`);
  },
});
const saver = createSaver(state, { cards, deckForm, hideNotice, refresh });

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
    state.decks = await getDecks();
    wantedId = getParam('deck');
    const wanted = wantedId ? state.decks.find((d) => d.id === wantedId) : null;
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
  if (!state.deck) {
    if (wantedId) showNotice('Không tìm thấy bộ thẻ này. Bạn có thể tạo một bộ mới bên dưới.');
    if (matchMedia('(pointer: fine)').matches) deckForm.focusName();
  }
}

/** Có mạng lại: mở trang đang lỗi thì tự tải lại; lần lưu trước lỗi mạng thì nhắc bấm Lưu (không tự gửi). */
function onOnline() {
  if (!loaded) {
    load();
    return;
  }
  saver.remindOnline();
}

// ------------------------------ Mở bộ ------------------------------

async function openDeck(target) {
  const deckCards = await getCards(target.id);
  state.deck = target;
  deckForm.fill(target);
  cards.clear();
  deckCards.forEach((card) => cards.add(card));
  cards.add();
  afterOpen();
}

function openNewDeck() {
  state.deck = null;
  deckForm.fill(null, state.decks);
  cards.clear();
  for (let i = 0; i < BLANK_ROWS_FOR_NEW_DECK; i++) cards.add();
  afterOpen();
}

function afterOpen() {
  state.removedIds = [];
  saver.reset();
  deckForm.render(state.deck, state.decks);
  refresh();
}

/** Cập nhật số thứ tự, cảnh báo trùng, khung xem trước và thanh Lưu. Gọi sau mỗi thay đổi. */
function refresh() {
  cards.refresh();
  panel.refresh();
  const dirty = isDirty();
  const failed = dirty && Boolean(saver.problem);
  // Lần lưu trước lỗi thì ghi lỗi thay cho số thẻ, để thanh Lưu ở 375px không cao thêm một dòng
  statusText.textContent = failed
    ? `Chưa lưu · ${saver.problem}`
    : `${rows.filter(hasContent).length} thẻ${dirty ? ' · Chưa lưu' : ''}`;
  statusText.classList.toggle('is-dirty', dirty);
  statusText.classList.toggle('is-error', failed);
}

function isDirty() {
  return (
    state.removedIds.length > 0 ||
    deckForm.isChanged(state.deck) ||
    rows.some((row) => (row.saved ? isRowChanged(row) : hasContent(row)))
  );
}

// ------------------------------ Sự kiện ------------------------------

function bindEvents() {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    saver.save();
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
    if (row && row !== panel.row) {
      panel.row = row;
      panel.refresh();
    }
  });
  $('#open-review').addEventListener('click', panel.openReview);
  $('#open-paste').addEventListener('click', pasteDialog.openPaste);
  $('#open-import').addEventListener('click', pasteDialog.pickFile);
  $('#open-ai').addEventListener('click', () => aiDialog.open());
  $('#open-export').addEventListener('click', exportDialog.openExport);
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
  if (row.id) state.removedIds.push(row.id);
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
    panel.row = cards.find(input);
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
  const target = state.decks.find((d) => d.id === select.value) ?? null;
  if (
    isDirty() &&
    !(await confirmDialog({
      title: 'Bỏ thay đổi chưa lưu?',
      text: 'Những gì bạn vừa sửa ở bộ này sẽ mất.',
      ok: 'Bỏ thay đổi',
    }))
  ) {
    select.value = state.deck?.id ?? '';
    return;
  }
  hideNotice();
  // Khóa ô chọn tới khi đọc xong thẻ của bộ mới chọn, để hai lần đổi bộ liền nhau không mở lẫn nhau;
  // `opening` chặn Lưu trong lúc các dòng thẻ đang được thay
  const unlock = lockControl(select);
  state.opening = true;
  form.setAttribute('aria-busy', 'true');
  try {
    if (target) await openDeck(target);
    else openNewDeck();
  } catch (err) {
    select.value = state.deck?.id ?? ''; // không mở được thì ô chọn quay về bộ đang hiện
    showFailure(err, 'Không mở được bộ thẻ');
  } finally {
    state.opening = false;
    form.removeAttribute('aria-busy');
    unlock();
  }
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
  panel.row = added[0];
  refresh();
  added[0].el.scrollIntoView({ block: 'center' });
}

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function hideNotice() {
  notice.hidden = true;
  notice.textContent = '';
}
