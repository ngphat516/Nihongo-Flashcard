import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_AI_TEXT, joinTextItems, normalizeKanji, pickPageRange, textForRange } from '../pages/create/pdf-text.js';
import { MAX_TEXT } from '../server/routes/ai.js';

test('Giới hạn ký tự ở trình duyệt khớp server', () => {
  assert.equal(MAX_AI_TEXT, MAX_TEXT);
});

test('joinTextItems: ghép liền chữ Nhật, xuống dòng theo hasEOL, bỏ khoảng trắng thừa', () => {
  const items = [
    { str: '約束', hasEOL: false }, { str: 'を守る。', hasEOL: true },
    { str: '  ', hasEOL: true }, { str: '', hasEOL: true }, { str: '', hasEOL: true },
    { str: '第3課　 新しい', hasEOL: false }, { str: '言葉', hasEOL: true },
    {}, // mục không có chữ (marked content)
  ];
  assert.equal(joinTextItems(items), '約束を守る。\n\n第3課 新しい言葉');
  assert.equal(joinTextItems([]), '');
});

test('normalizeKanji: bộ thủ Khang Hy trong PDF thành kanji thường, chữ khác giữ nguyên', () => {
  // ⽇ U+2F47, ⼈ U+2F08, ⽣ U+2F63, ⾬ U+2FAC: lấy từ PDF thật in bằng Edge
  assert.equal(normalizeKanji('⽇本の⼈、先⽣、⾬'), '日本の人、先生、雨');
  assert.equal(joinTextItems([{ str: '⽥中さん', hasEOL: false }]), '田中さん');
  // Không đổi chữ ngoài khối bộ thủ (NFKC cho cả chuỗi sẽ đổi chữ toàn góc, ①...)
  assert.equal(normalizeKanji('ＡＢＣ①ｶﾀｶﾅ〜'), 'ＡＢＣ①ｶﾀｶﾅ〜');
  // Kanji tương thích (U+F900–U+FAFF) về kanji thường nhờ NFC
  assert.equal(normalizeKanji('隆'), '隆');
});

test('textForRange: trang đánh số từ 1, bỏ trang trống, cách nhau một dòng trống', () => {
  const pages = ['một', '', 'ba', 'bốn'];
  assert.equal(textForRange(pages, 1, 3), 'một\n\nba');
  assert.equal(textForRange(pages, 2, 2), '');
  assert.equal(textForRange(pages, 3, 9), 'ba\n\nbốn');
});

test('pickPageRange: lấy nhiều trang nhất không quá giới hạn, ít nhất một trang', () => {
  const pages = ['a'.repeat(4), 'b'.repeat(4), 'c'.repeat(4), 'd'.repeat(4)];
  // 4 + 2 + 4 = 10 ký tự cho 2 trang
  assert.deepEqual(pickPageRange(pages, 10), { from: 1, to: 2, length: 10, tooLong: false });
  assert.deepEqual(pickPageRange(pages, 100), { from: 1, to: 4, length: 22, tooLong: false });
  assert.deepEqual(pickPageRange(pages, 10, 3), { from: 3, to: 4, length: 10, tooLong: false });
  assert.deepEqual(pickPageRange(pages, 3), { from: 1, to: 1, length: 4, tooLong: true });
  // Trang trống (ảnh) không tốn ký tự
  assert.deepEqual(pickPageRange(['', '', 'abc'], 10), { from: 1, to: 3, length: 3, tooLong: false });
  assert.deepEqual(pickPageRange([], 10), { from: 1, to: 1, length: 0, tooLong: false });
  const book = Array.from({ length: 30 }, () => 'あ'.repeat(1500));
  const range = pickPageRange(book);
  assert.equal(range.to, 13); // 13 × 1500 + 12 × 2 = 19.524 ≤ 20.000; thêm trang 14 thì quá
  assert.ok(textForRange(book, 1, range.to).length <= MAX_AI_TEXT);
});
