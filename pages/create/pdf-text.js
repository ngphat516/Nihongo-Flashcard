/**
 * Tách chữ PDF ngay trên trình duyệt bằng pdf.js (AI1). File PDF không gửi đi đâu, chỉ chữ đã tách được gửi
 * lên server khi tạo thẻ bằng AI (ai.js).
 *
 * pdf.js do server phục vụ ở /vendor/pdfjs/ (gói pdfjs-dist), kèm bảng mã CMap để đọc đúng chữ Nhật.
 * Chỉ tải khi người dùng chọn PDF lần đầu, các trang không dùng AI không tải thêm gì.
 *
 * Hàm thuần, có test (tests/pdf-text.test.js): joinTextItems, pickPageRange, textForRange.
 */

/** Giới hạn kích thước file PDF ở trình duyệt. */
export const MAX_PDF_BYTES = 15 * 1024 * 1024;
/** Tối đa ký tự mỗi lần gửi AI, khớp MAX_TEXT của server/routes/ai.js. */
export const MAX_AI_TEXT = 20_000;
const PAGE_SEPARATOR = '\n\n';

const PDFJS_BASE = new URL('../../vendor/pdfjs/', import.meta.url);
let pdfjsPromise = null;

function loadPdfjs() {
  pdfjsPromise ??= import(new URL('pdf.min.mjs', PDFJS_BASE).href)
    .then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', PDFJS_BASE).href;
      return lib;
    })
    .catch((err) => {
      pdfjsPromise = null;
      throw err;
    });
  return pdfjsPromise;
}

/** Lỗi đọc PDF, `message` hiện được cho người dùng. */
export class PdfError extends Error {
  name = 'PdfError';
}

/**
 * Đọc chữ của mọi trang.
 * @param {File} file
 * @param {{ onProgress?: (done: number, total: number) => void }} [options]
 * @returns {Promise<string[]>} chữ từng trang, theo thứ tự trang
 */
export async function readPdfPages(file, { onProgress } = {}) {
  let lib;
  try {
    lib = await loadPdfjs();
  } catch {
    throw new PdfError('Không tải được bộ đọc PDF. Kiểm tra mạng rồi thử lại.');
  }
  let task;
  let doc;
  try {
    task = lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: new URL('cmaps/', PDFJS_BASE).href,
      cMapPacked: true,
      isEvalSupported: false,
      enableXfa: false,
    });
    doc = await task.promise;
  } catch (err) {
    task?.destroy();
    if (err?.name === 'PasswordException') throw new PdfError('PDF có mật khẩu, chưa hỗ trợ.');
    throw new PdfError('Không đọc được file này. File có thể không phải PDF hoặc bị hỏng.');
  }
  try {
    const pages = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      pages.push(joinTextItems((await page.getTextContent()).items));
      page.cleanup();
      onProgress?.(number, doc.numPages);
    }
    return pages;
  } catch {
    throw new PdfError('Đọc PDF bị lỗi giữa chừng. Hãy thử lại hoặc dùng file khác.');
  } finally {
    task.destroy(); // giải phóng worker và bộ nhớ của file
  }
}

// Bộ thủ Khang Hy (U+2F00–U+2FD5). Nhiều PDF (VD in từ Chrome, Word) ghi kanji thường bằng các mã này:
// 日 thành ⽇ (U+2F47), 人 thành ⼈. Nhìn giống nhau nhưng AI và furigana không coi là kanji.
const KANGXI_RADICAL = /[⼀-⿕]/g;

/** Đổi bộ thủ Khang Hy về kanji thường (NFKC chỉ cho khối này, không đổi chữ khác), rồi NFC như cleanText. */
export function normalizeKanji(text) {
  return text.replace(KANGXI_RADICAL, (char) => char.normalize('NFKC')).normalize('NFC');
}

/**
 * Ghép các mẩu chữ pdf.js trả về thành chữ của một trang.
 * Chữ Nhật không có dấu cách giữa các từ nên ghép liền; xuống dòng theo `hasEOL`. Bỏ dòng trống thừa.
 * @param {{ str?: string, hasEOL?: boolean }[]} items
 */
export function joinTextItems(items) {
  const text = normalizeKanji(items.map((item) => (item.str ?? '') + (item.hasEOL ? '\n' : '')).join(''));
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t　]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Chữ của các trang from..to (đánh số từ 1), các trang cách nhau một dòng trống. */
export function textForRange(pages, from, to) {
  return pages.slice(from - 1, to).filter((text) => text.trim()).join(PAGE_SEPARATOR);
}

/**
 * Khoảng trang dài nhất bắt đầu từ `from` mà chữ không quá `limit` ký tự (ít nhất 1 trang).
 * @param {string[]} pages
 * @returns {{ from: number, to: number, length: number, tooLong: boolean }}
 *   tooLong: riêng trang `from` đã quá `limit` (người dùng phải chọn trang khác)
 */
export function pickPageRange(pages, limit = MAX_AI_TEXT, from = 1) {
  const start = Math.min(Math.max(1, from), Math.max(1, pages.length));
  let to = start;
  let length = textForRange(pages, start, start).length;
  while (to < pages.length) {
    const next = textForRange(pages, start, to + 1).length;
    if (next > limit) break;
    to++;
    length = next;
  }
  return { from: start, to, length, tooLong: length > limit };
}
