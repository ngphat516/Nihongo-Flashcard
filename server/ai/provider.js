/**
 * Nơi DUY NHẤT gọi AI (AI3). Đổi model hay nhà cung cấp chỉ sửa file này, giữ nguyên generateCards(text).
 *
 * Gọi Gemini API (REST, Structured Output theo CARDS_SCHEMA) bằng fetch có sẵn của Node, không cần SDK.
 * Key gửi trong header x-goog-api-key, không đặt trong URL. Không log chữ PDF, không log key.
 * AI_MOCK=1: trả thẻ mẫu, không gọi mạng (npm test và dev không có key).
 *
 * Lỗi ném HttpError: Gemini 429 → 429 RATE_LIMITED; Gemini lỗi, mạng, quá giờ → 502 AI_UPSTREAM_ERROR;
 * thiếu GEMINI_API_KEY → 503. Không tự gọi lại: route trả lỗi ngay để người dùng tự thử lại.
 * Kết quả không xong bình thường (finishReason khác STOP: MAX_TOKENS bị cắt cụt, SAFETY, RECITATION, BLOCKLIST,
 * PROHIBITED_CONTENT…) cũng ném 502 ở đây, để route hoàn lượt thay vì trả JSON dở cho validate.js.
 * Lỗi mà Gemini có thể đã chạy và tính phí (quá giờ, dừng giữa chừng, bị chặn, trả rỗng) có `cappedRefund: true`:
 * nội dung PDF gây ra được các lỗi này, nên route chỉ hoàn lượt có giới hạn mỗi ngày.
 */
import { HttpError } from '../errors.js';
import { CARDS_SCHEMA, SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';

/** Model loại Flash. GEMINI_MODEL trong .env đổi được khi Google ngừng model này. */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const TIMEOUT_MS = 60_000;
/** 50 thẻ có furigana cả câu ví dụ có thể gần 8.192 token; để dư gấp đôi, chạm trần vẫn bị bắt bằng MAX_TOKENS. */
export const MAX_OUTPUT_TOKENS = 16_384;

const MOCK_CARDS = Object.freeze([
  { term: '約束[やくそく]', meaning: 'lời hứa, cuộc hẹn', reading: 'やくそく', example: '友達[ともだち]と約束[やくそく]をしました。' },
  { term: '守[まも]る', meaning: 'giữ, tuân thủ', reading: 'まもる', example: '時間[じかん]を守[まも]る。' },
  { term: '遅刻[ちこく]', meaning: 'đến muộn', reading: 'ちこく', example: '遅刻[ちこく]はしません。' },
  { term: '駅[えき]', meaning: 'nhà ga', reading: 'えき', example: '駅[えき]の前[まえ]で会[あ]います。' },
]);

const upstream = (message) => new HttpError(502, 'AI_UPSTREAM_ERROR', message);
/** Gemini đã nhận yêu cầu và có thể đã chạy (tính phí) nhưng không trả được kết quả dùng được. */
const stopped = (message) => Object.assign(upstream(message), { cappedRefund: true });

/**
 * Tạo thẻ từ chữ trong PDF.
 * @param {string} text  chữ đã tách (route đã kiểm tra không rỗng, tối đa 20.000 ký tự)
 * @param {{ fetch?: typeof fetch, timeoutMs?: number }} [options]  chỉ để test
 * @returns {Promise<string>} JSON AI trả về, chưa kiểm tra (validate.js kiểm tra)
 */
export async function generateCards(text, { fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (process.env.AI_MOCK === '1') return JSON.stringify(MOCK_CARDS);
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    console.error('Thiếu GEMINI_API_KEY nên không gọi được AI.');
    throw new HttpError(503, 'INTERNAL_ERROR', 'Máy chủ chưa cấu hình AI, vui lòng thử lại sau.');
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  let res;
  try {
    res = await fetch(API_BASE + encodeURIComponent(model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: buildUserPrompt(text) }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: 'application/json',
          responseSchema: CARDS_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    // Quá giờ: Gemini có thể vẫn chạy xong và tính phí ở phía Google.
    if (err?.name === 'TimeoutError') throw stopped('AI trả lời quá lâu. Hãy thử lại với ít trang hơn.');
    console.error('Không kết nối được Gemini.', err?.code ?? err?.name ?? '');
    throw upstream('Không kết nối được tới AI, vui lòng thử lại sau.');
  }

  if (res.status === 429) {
    console.error('Gemini trả 429 (hết hạn mức của project).');
    throw new HttpError(429, 'RATE_LIMITED', 'AI đang quá tải, vui lòng thử lại sau.');
  }
  if (!res.ok) {
    console.error('Gemini trả lỗi HTTP', res.status);
    throw upstream(res.status >= 500 ? 'AI đang quá tải, vui lòng thử lại sau.' : 'AI đang lỗi, vui lòng thử lại sau.');
  }

  // Từ đây Gemini đã trả 200: lỗi nào cũng là `stopped` (hoàn lượt có giới hạn).
  const data = await res.json().catch(() => null);
  const candidate = data?.candidates?.[0];
  const finishReason = candidate?.finishReason;
  if (finishReason === 'MAX_TOKENS') {
    console.error('Gemini dừng vì chạm maxOutputTokens.');
    throw stopped('Đoạn tài liệu có quá nhiều từ nên AI trả về bị cắt dở. Hãy chọn ít trang hơn.');
  }
  if (data?.promptFeedback?.blockReason || (finishReason && finishReason !== 'STOP')) {
    console.error('Gemini không trả hết kết quả:', data?.promptFeedback?.blockReason ?? finishReason);
    throw stopped('AI không xử lý được đoạn tài liệu này. Hãy thử khoảng trang khác.');
  }
  // Model có "suy nghĩ" có thể trả kèm phần suy luận (thought: true): chỉ ghép phần kết quả.
  const output = (candidate?.content?.parts ?? []).filter((part) => !part?.thought).map((part) => part?.text ?? '').join('');
  if (!output.trim()) throw stopped('AI không trả kết quả, vui lòng thử lại.');
  return output;
}
