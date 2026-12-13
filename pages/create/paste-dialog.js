/**
 * Dán nhiều thẻ (C5) và Nhập file (C7) của trang Tạo thẻ: chung hộp thoại #paste-dialog.
 *
 * Dán nhiều thẻ: ô dán tách bằng paste.js, bảng xem trước cập nhật theo lúc gõ, Ctrl+Enter để thêm.
 * Nhập file: file-io.js đọc file rồi mở cùng hộp thoại, ẩn ô dán. Đang tạo bộ mới mà chưa gõ tên thì lấy tên, mô tả,
 * màu bìa và chiều học theo file JSON.
 * Bảng xem trước dùng checked-table.js: dòng lỗi tô đỏ, bỏ chọn được từng dòng. Thẻ đã chọn thành dòng thẻ chưa lưu.
 */
import { $ } from '../../core/dom.js';
import { parsePaste } from './paste.js';
import { renderCheckedRows, summarizeRows } from './checked-table.js';
import { MAX_FILE_BYTES, readCardFile } from './file-io.js';
import { toast } from './feedback.js';

/**
 * @param {{
 *   getExistingTerms: () => string[],    từ của các dòng thẻ đang có (để nhắc trùng)
 *   canUseDeckInfo: () => boolean,       đang tạo bộ mới và chưa gõ tên: dùng được thông tin bộ trong file
 *   applyDeckInfo: (info: object) => void,
 *   onAdd: (cards: { term: string, meaning: string, reading: string, example: string }[]) => void,
 * }} options
 */
export function createPasteDialog({ getExistingTerms, canUseDeckInfo, applyDeckInfo, onAdd }) {
  const pasteDialog = $('#paste-dialog');
  const pasteInput = $('#paste-input');
  const pasteAdd = $('#paste-add');
  const importInput = $('#import-file');
  /** Kết quả parsePaste() của ô dán (hoặc readCardFile() của file nhập), thêm `selected`. */
  let pasted = [];
  /** Thông tin bộ trong file JSON đang nhập (tên, màu...); null khi dán hoặc file không có. */
  let importedDeck = null;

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
  importInput.addEventListener('change', () => importFile(importInput.files[0]));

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
    pasted = parsePaste(pasteInput.value, getExistingTerms()).map((item) => ({ ...item, selected: !item.error }));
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

  /** Nút "Nhập file": mở hộp chọn file của trình duyệt (chọn lại đúng file cũ vẫn chạy). */
  function pickFile() {
    importInput.value = '';
    importInput.click();
  }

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
    const result = readCardFile(file.name, text, getExistingTerms());
    if (result.error) {
      toast(result.error, true);
      return;
    }
    pasted = result.rows.map((item) => ({ ...item, selected: !item.error }));
    importedDeck = canUseDeckInfo() ? result.deck : null;
    setPasteMode(file.name);
    $('#paste-file-hint').textContent = importedDeck?.name
      ? `Bộ chưa có tên nên sẽ lấy tên “${importedDeck.name}”, mô tả, màu bìa và chiều học theo file. Bỏ chọn dòng không muốn thêm.`
      : 'Kiểm tra lại trước khi thêm. Bỏ chọn dòng không muốn thêm.';
    renderPaste();
    pasteDialog.showModal();
    pasteAdd.disabled ? $('#paste-cancel').focus() : pasteAdd.focus();
  }

  /** Thêm các dòng đã chọn thành dòng thẻ chưa lưu; file JSON có thông tin bộ thì điền luôn vào form bộ. */
  function addPasted() {
    const picked = pasted.filter((item) => item.selected).map((item) => item.card);
    if (!picked.length) return;
    const withDeck = Boolean(importedDeck && canUseDeckInfo());
    if (withDeck) applyDeckInfo(importedDeck);
    importedDeck = null;
    pasteDialog.close();
    onAdd(picked);
    toast(`Đã thêm ${picked.length} thẻ${withDeck ? ' và thông tin bộ' : ''}. Bấm Lưu để lưu vào bộ.`);
  }

  return { openPaste, pickFile };
}
