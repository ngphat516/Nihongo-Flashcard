/**
 * Xuất file (C7) của trang Tạo thẻ: hộp thoại #export-dialog tải các thẻ ĐÃ LƯU của bộ đang mở ra file .csv hoặc
 * .json (file-io.js). Còn thay đổi chưa lưu thì hộp thoại nhắc rằng file không có phần đó.
 */
import { getCards } from '../../core/repo.js';
import { $, h } from '../../core/dom.js';
import { cardsToCsv, cardsToJson, exportFileName } from './file-io.js';
import { showFailure, toast } from './feedback.js';
import { lockControl } from './network.js';

/**
 * @param {{
 *   getDeck: () => object | null,  bộ đang mở; null khi đang tạo bộ mới (chưa có gì để xuất)
 *   isDirty: () => boolean,        trang còn thay đổi chưa lưu
 * }} options
 */
export function createExportDialog({ getDeck, isDirty }) {
  const exportDialog = $('#export-dialog');
  /** Thẻ đã lưu của bộ, đọc lúc mở hộp thoại. */
  let exportCards = [];

  $('#export-csv').addEventListener('click', () => exportAs('csv'));
  $('#export-json').addEventListener('click', () => exportAs('json'));
  $('#export-close').addEventListener('click', () => exportDialog.close());

  async function openExport() {
    if (!getDeck()) return;
    const unlock = lockControl($('#open-export'));
    try {
      exportCards = await getCards(getDeck().id);
    } catch (err) {
      showFailure(err, 'Không tải được thẻ để xuất file');
      return;
    } finally {
      unlock();
    }
    const deck = getDeck();
    $('#export-text').textContent = exportCards.length
      ? `${exportCards.length} thẻ đã lưu của bộ “${deck.name}”. Chọn định dạng:`
      : `Bộ “${deck.name}” chưa có thẻ nào đã lưu. File sẽ chỉ có thông tin bộ.`;
    $('#export-unsaved').hidden = !isDirty();
    exportDialog.showModal();
    $('#export-csv').focus();
  }

  function exportAs(format) {
    const deck = getDeck();
    const text = format === 'csv' ? cardsToCsv(exportCards) : cardsToJson(deck, exportCards);
    const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json';
    const fileName = exportFileName(deck.name, format);
    downloadText(fileName, text, type);
    exportDialog.close();
    toast(`Đã tải ${fileName}`);
  }

  return { openExport };
}

function downloadText(fileName, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: fileName, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
