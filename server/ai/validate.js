/**
 * Kiểm tra kết quả AI trước khi trả cho trình duyệt (AI3). Kết quả AI là dữ liệu không tin được, như dữ liệu người dùng.
 *
 *   parseAiCards(raw) → [{ term, meaning, reading, example }], tối đa MAX_CARDS thẻ
 *
 * - JSON hỏng, không phải mảng (hoặc { cards: [...] }) → 502 AI_UPSTREAM_ERROR.
 * - Thẻ sai (thiếu từ/nghĩa, sai kiểu, dài quá, có thẻ HTML như <script>) → bỏ thẻ đó.
 *   AI trả thẻ mà không thẻ nào dùng được → 502. Mảng rỗng (tài liệu không có từ vựng) → [].
 * - Furigana sửa theo cú pháp của core/furigana.js: [cách đọc] không phải kana, hay ngoặc không gắn
 *   với kanji, thì bỏ phần ngoặc đó để thẻ không hiện chữ thừa.
 * - Từ chỉ có kana (VD ありがとう, コーヒー), hoặc `reading` chỉ lặp lại từ → để `reading` trống, theo product.md
 *   › Thẻ tiếng Nhật; không thì mặt sau hiện hai dòng giống hệt nhau.
 * - Trùng từ (so bằng plainFurigana, không phân biệt hoa thường) → giữ thẻ đầu.
 * - Có `source` (chữ PDF đã gửi AI): câu ví dụ phải chép từ tài liệu. Bỏ furigana, khoảng trắng và dấu câu cuối
 *   mà không tìm thấy trong `source` thì xóa câu ví dụ (AI tự bịa hoặc tự sửa chữ), vẫn giữ thẻ. `source` được chuẩn
 *   hóa NFC như câu ví dụ (PDF xuất từ macOS có thể ghi が thành か + dấu ゛ tổ hợp).
 */
import { CARD_FIELDS, cleanText, validateCard } from '../../core/models.js';
import { parseFurigana, plainFurigana } from '../../core/furigana.js';
import { HttpError } from '../errors.js';
import { MAX_CARDS } from './prompt.js';

const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+$/u;
const KANJI = /[\p{Script=Han}々]/u;
const HTML_TAG = /<\/?[a-z!][^>]*>/i;
/** Đọc tối đa chừng này phần tử, tránh tốn CPU nếu AI trả mảng rất dài. */
const MAX_ITEMS_READ = MAX_CARDS * 4;

const broken = () => new HttpError(502, 'AI_UPSTREAM_ERROR', 'AI trả kết quả không đúng định dạng, vui lòng thử lại.');

/**
 * Giữ furigana đúng cú pháp, bỏ phần ngoặc hỏng.
 *   fixFurigana('約束[yakusoku]') → '約束'
 *   fixFurigana('する[する]')       → 'する'
 */
export function fixFurigana(text) {
  return parseFurigana(text).map((segment) => {
    if ('base' in segment) return KANA.test(segment.ruby) ? `${segment.base}[${segment.ruby}]` : segment.base;
    return segment.text
      .replace(/\[[^[\]]*\]/g, '') // ngoặc đủ cặp nhưng không đứng sau kanji
      .replace(/\[[^\]]*$/, '') // ngoặc mở không đóng ở cuối
      .replace(/[[\]]/g, '');
  }).join('');
}

/** Dạng để so câu ví dụ với tài liệu: bỏ furigana, mọi khoảng trắng (PDF hay xuống dòng giữa câu), dấu câu cuối. */
const comparable = (text) => plainFurigana(text).replace(/\s+/g, '').replace(/[。．.!！?？]+$/u, '');

/** Một thẻ từ AI → thẻ sạch, hoặc null nếu không dùng được. */
function cleanCard(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const card = {};
  for (const field of CARD_FIELDS) {
    const value = item[field] ?? '';
    if (typeof value !== 'string' || HTML_TAG.test(value)) return null;
    card[field] = cleanText(value);
  }
  card.term = fixFurigana(card.term);
  card.example = fixFurigana(card.example);
  const word = plainFurigana(card.term);
  if (card.reading === card.term || (!KANJI.test(word) && (KANA.test(word) || card.reading === word))) card.reading = '';
  try {
    validateCard({ ...card, deckId: 'ai-preview' });
  } catch {
    return null;
  }
  return card;
}

/**
 * @param {string | unknown} raw  chuỗi JSON từ provider.js (hoặc giá trị đã parse)
 * @param {{ source?: string }} [options]  source: chữ PDF đã gửi AI, để kiểm tra câu ví dụ
 * @returns {{ term: string, meaning: string, reading: string, example: string }[]}
 */
export function parseAiCards(raw, { source } = {}) {
  const sourceText = source === undefined ? null : String(source).normalize('NFC').replace(/\s+/g, '');
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      throw broken();
    }
  }
  const items = Array.isArray(data) ? data : Array.isArray(data?.cards) ? data.cards : null;
  if (!items) throw broken();

  const cards = [];
  const seen = new Set();
  for (const item of items.slice(0, MAX_ITEMS_READ)) {
    const card = cleanCard(item);
    if (!card) continue;
    if (sourceText !== null && card.example && !sourceText.includes(comparable(card.example))) card.example = '';
    const key = plainFurigana(card.term).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push(card);
    if (cards.length === MAX_CARDS) break;
  }
  if (items.length && !cards.length) throw broken();
  return cards;
}
