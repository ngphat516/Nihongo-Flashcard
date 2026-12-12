/**
 * AI tạo thẻ từ PDF (AI3, AI4). Cần đăng nhập; user chỉ lấy từ req.user.id.
 *
 *   GET  /api/ai/usage  → { limit, remaining }  lượt còn lại hôm nay
 *   POST /api/ai/cards  { text, deckId? } → { cards, remaining }
 *
 * - text: chữ đã tách từ PDF ở trình duyệt, không rỗng, tối đa MAX_TEXT ký tự. Không lưu, không log.
 * - deckId (không bắt buộc): có thì phải là bộ của user, không thì 404. Đang tạo bộ mới thì không gửi.
 * - Hạn mức AI_DAILY_LIMIT lượt mỗi user mỗi ngày (bảng ai_usage, ngày theo giờ Việt Nam). Trừ lượt trước khi
 *   gọi AI, một câu UPDATE có điều kiện nên gửi đồng thời cũng không vượt. Hết lượt → 429.
 * - AI không trả được kết quả trọn vẹn → provider.js ném lỗi, route hoàn lượt:
 *   - Gemini chưa chạy (mất kết nối, Gemini 429, lỗi HTTP) → luôn hoàn.
 *   - Gemini có thể đã chạy và tính phí (quá giờ, bị cắt vì MAX_TOKENS, bị chặn, trả rỗng; lỗi có cappedRefund) →
 *     chỉ hoàn MAX_CAPPED_REFUNDS lần mỗi ngày (cột refunded_count), vì nội dung PDF gây ra được các lỗi này.
 * - AI đã trả xong nhưng sai định dạng thì
 *   không hoàn, vì Gemini đã tính lượt; nếu hoàn, một PDF cố tình làm AI trả sai sẽ gọi được không giới hạn.
 * - Kết quả không lưu vào bộ: trình duyệt hiện bảng xem trước, người dùng chọn rồi mới lưu.
 */
import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { query } from '../db/pool.js';
import { requireItem } from '../db/records.js';
import { HttpError } from '../errors.js';
import { uuid } from '../validate.js';
import { generateCards } from '../ai/provider.js';
import { parseAiCards } from '../ai/validate.js';

/** Tối đa ký tự mỗi lần gọi, khớp giới hạn ở trình duyệt (pages/create/pdf-text.js). */
export const MAX_TEXT = 20_000;
const DEFAULT_DAILY_LIMIT = 10;
/** Số lần mỗi ngày được hoàn lượt khi Gemini dừng giữa chừng (lỗi có cappedRefund). Quá thì vẫn tính lượt. */
export const MAX_CAPPED_REFUNDS = 3;

const badText = (message) => new HttpError(400, 'VALIDATION_ERROR', message);

/** AI_DAILY_LIMIT trong .env; trống hoặc sai thì dùng mặc định (không coi chuỗi rỗng là 0 lượt). */
export function dailyLimit() {
  const raw = process.env.AI_DAILY_LIMIT?.trim();
  const value = raw ? Number(raw) : DEFAULT_DAILY_LIMIT;
  return Number.isSafeInteger(value) && value >= 0 ? value : DEFAULT_DAILY_LIMIT;
}

/** Ngày YYYY-MM-DD theo giờ Việt Nam, để hạn mức đổi lúc nửa đêm của người dùng. */
export function usageDay(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

async function usedToday(userId) {
  const { rows } = await query('SELECT used_count FROM ai_usage WHERE user_id = $1 AND day_key = $2', [userId, usageDay()]);
  return rows[0]?.used_count ?? 0;
}

/** Trừ một lượt. Trả số lượt đã dùng sau khi trừ; hết lượt thì ném 429. */
async function takeTurn(userId, day, limit) {
  const tooMany = new HttpError(429, 'RATE_LIMITED',
    `Hôm nay bạn đã dùng hết ${limit} lượt tạo thẻ bằng AI. Ngày mai thử lại nhé.`);
  if (limit <= 0) throw tooMany;
  const { rows } = await query(`
    INSERT INTO ai_usage (user_id, day_key, used_count, updated_at) VALUES ($1, $2, 1, $3)
    ON CONFLICT (user_id, day_key) DO UPDATE
      SET used_count = ai_usage.used_count + 1, updated_at = EXCLUDED.updated_at
      WHERE ai_usage.used_count < $4
    RETURNING used_count`, [userId, day, Date.now(), limit]);
  if (!rows.length) throw tooMany;
  return rows[0].used_count;
}

/** Hoàn một lượt. `capped`: Gemini có thể đã chạy, chỉ hoàn khi hôm nay chưa hoàn đủ MAX_CAPPED_REFUNDS lần. */
async function giveBackTurn(userId, day, { capped = false } = {}) {
  if (!capped) {
    await query(`UPDATE ai_usage SET used_count = used_count - 1, updated_at = $3
      WHERE user_id = $1 AND day_key = $2 AND used_count > 0`, [userId, day, Date.now()]);
    return;
  }
  // Một câu UPDATE có điều kiện: gửi đồng thời cũng không hoàn quá giới hạn.
  await query(`UPDATE ai_usage SET used_count = used_count - 1, refunded_count = refunded_count + 1, updated_at = $3
    WHERE user_id = $1 AND day_key = $2 AND used_count > 0 AND refunded_count < $4`,
  [userId, day, Date.now(), MAX_CAPPED_REFUNDS]);
}

export function createAiRouter() {
  const router = Router();
  router.use('/ai', requireAuth);

  router.get('/ai/usage', async (req, res) => {
    const limit = dailyLimit();
    res.json({ limit, remaining: Math.max(0, limit - await usedToday(req.user.id)) });
  });

  router.post('/ai/cards', async (req, res) => {
    const { text, deckId } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) throw badText('Chưa có chữ để tạo thẻ.');
    if (text.length > MAX_TEXT) {
      throw badText(`Chữ dài quá ${MAX_TEXT.toLocaleString('vi-VN')} ký tự. Hãy chọn ít trang hơn.`);
    }
    if (deckId !== undefined && deckId !== null) await requireItem({ query }, 'decks', uuid(deckId), req.user.id);

    const userId = req.user.id;
    const day = usageDay();
    const limit = dailyLimit();
    const used = await takeTurn(userId, day, limit);
    let raw;
    try {
      raw = await generateCards(text);
    } catch (err) {
      await giveBackTurn(userId, day, { capped: Boolean(err?.cappedRefund) })
        .catch(() => console.error('Không hoàn được lượt AI.'));
      throw err;
    }
    res.json({ cards: parseAiCards(raw, { source: text }), remaining: Math.max(0, limit - used) });
  });

  return router;
}
