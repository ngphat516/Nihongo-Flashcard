/**
 * Đưa dữ liệu khách lên tài khoản (BE7). `account.js` đăng ký `offerGuestUpload` bằng `onSignIn()`, nên hàm
 * chạy ngay sau khi đăng nhập, trước khi tải lại trang. Trang không phải viết gì.
 *
 * Luồng:
 *   1. Đọc `nholau:decks`, `nholau:cards`, `nholau:reviewLogs` (`storage.readGuestData`), kiểm tra từng bản ghi
 *      (`prepareGuestData`). Không có bản ghi hợp lệ nào → không hỏi.
 *   2. Hộp thoại "Bạn đang có dữ liệu trên máy. Đưa lên tài khoản?" kèm số bộ thẻ, thẻ, lượt ôn.
 *      - "Không": giữ nguyên dữ liệu trên máy; lần đăng nhập sau hỏi lại.
 *      - "Đưa lên": `storage.uploadGuestData` (bộ → thẻ → lượt ôn). Lỗi thì báo trong hộp thoại, bấm "Thử lại"
 *        gửi lại từ đầu (batch chỉ thêm mới nên không nhân đôi, không đè tiến độ trên server).
 *        Xong hết thì xóa các bản ghi đã đưa lên khỏi máy (`storage.removeGuestData`).
 *   3. Hàm chỉ trả về khi hộp thoại đã đóng, vì `onSignIn` tải lại trang ngay sau đó.
 * Bản ghi không hợp lệ bị bỏ qua (bộ bị bỏ thì thẻ của bộ cũng bị bỏ), vẫn nằm trên máy và được báo số lượng.
 * Tên bộ, nội dung thẻ không hiện trong hộp thoại; mọi chữ dựng bằng `h()`.
 */
import { h } from './dom.js';
import { upgradeCard } from './migrate.js';
import { COLLECTIONS, DECK_COLORS, DECK_DIRECTIONS, validateCard, validateDeck } from './models.js';
import { readGuestData, removeGuestData, uploadGuestData } from './storage.js';

// ======================= Kiểm tra dữ liệu (hàm thuần, có test) =======================
// Giống phần kiểm tra của server (server/validate.js): bản ghi nào server từ chối thì bỏ ở đây,
// để một bản ghi hỏng không làm cả batch bị 400. Server vẫn tự kiểm tra lại.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATES = ['new', 'learning', 'review', 'relearning'];
const DECK_FIELDS = ['id', 'name', 'description', 'newPerDay', 'color', 'direction', 'createdAt', 'updatedAt'];
const CARD_FIELDS = ['id', 'deckId', 'term', 'meaning', 'reading', 'example', 'state', 'due', 'interval', 'ease',
  'step', 'reps', 'lapses', 'lastReview', 'createdAt', 'updatedAt'];
const LOG_FIELDS = ['id', 'cardId', 'deckId', 'rating', 'prevState', 'prevInterval', 'newInterval', 'prevEase',
  'reviewedAt', 'timeMs'];

const isUuid = (v) => typeof v === 'string' && UUID.test(v);
const isInt = (v, max = Number.MAX_SAFE_INTEGER, min = 0) => Number.isSafeInteger(v) && v >= min && v <= max;
const isNum = (v, max = Number.MAX_SAFE_INTEGER) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const isText = (v) => typeof v === 'string';
const pick = (obj, fields) => Object.fromEntries(fields.map((f) => [f, obj[f]]));
const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/** Mốc thời gian (ms). Dữ liệu mẫu `?seed` có số lẻ (VD 1785586352810.64) mà server chỉ nhận số nguyên: làm tròn. */
const TIME_FIELDS = ['createdAt', 'updatedAt', 'due', 'lastReview', 'reviewedAt'];
function roundTimes(item) {
  for (const f of TIME_FIELDS) {
    if (typeof item[f] === 'number' && Number.isFinite(item[f])) item[f] = Math.round(item[f]);
  }
  return item;
}

/** Trả bản ghi đã chuẩn hóa, hoặc null nếu server sẽ từ chối. */
function passes(check, item) {
  try {
    return check(item) ? item : null;
  } catch {
    return null; // validateDeck / validateCard ném ValidationError
  }
}

function toDeck(raw, i) {
  if (!isObject(raw)) return null;
  // Bộ tạo trước L6 / L8 chưa có màu, chiều học: điền giống repo.js đọc ra (màu theo thứ tự danh sách).
  const deck = roundTimes(pick({
    ...raw,
    description: raw.description ?? '',
    color: DECK_COLORS.includes(raw.color) ? raw.color : DECK_COLORS[i % DECK_COLORS.length],
    direction: DECK_DIRECTIONS.includes(raw.direction) ? raw.direction : DECK_DIRECTIONS[0],
  }, DECK_FIELDS));
  return passes((d) => isUuid(d.id) && isText(d.name) && isText(d.description) && d.name.trim() !== ''
    && isInt(d.createdAt) && isInt(d.updatedAt) && (validateDeck(d), true), deck);
}

function toCard(raw, deckIds) {
  if (!isObject(raw)) return null;
  // Thẻ tạo trước L6 (front / back) hoặc trước L16 (jlpt): đổi sang dạng mới như migrate.js.
  const upgraded = upgradeCard(raw);
  const card = roundTimes(pick({ ...upgraded, lastReview: upgraded.lastReview ?? null }, CARD_FIELDS));
  return passes((c) => isUuid(c.id) && deckIds.has(c.deckId)
    && ['term', 'meaning', 'reading', 'example'].every((f) => isText(c[f]))
    && c.term.trim() !== '' && c.meaning.trim() !== '' && (validateCard(c), true)
    && STATES.includes(c.state) && ['due', 'step', 'reps', 'lapses'].every((f) => isInt(c[f]))
    && isNum(c.interval, 1e9) && isNum(c.ease, 1e9) && (c.lastReview === null || isInt(c.lastReview))
    && isInt(c.createdAt) && isInt(c.updatedAt), card);
}

function toLog(raw) {
  if (!isObject(raw)) return null;
  const log = roundTimes(pick(raw, LOG_FIELDS));
  // Lượt ôn được trỏ tới thẻ / bộ đã xóa (xóa bộ vẫn giữ lịch sử ôn), nên không đòi thẻ còn trên máy.
  return passes((l) => isUuid(l.id) && isUuid(l.cardId) && isUuid(l.deckId) && isInt(l.rating, 4, 1)
    && STATES.includes(l.prevState) && isNum(l.prevInterval) && isNum(l.newInterval) && isNum(l.prevEase)
    && isInt(l.reviewedAt) && isInt(l.timeMs, 86_400_000), log);
}

/**
 * Chọn ra bản ghi đưa lên được.
 * @param {{ decks: object[], cards: object[], reviewLogs: object[] }} raw đọc từ localStorage
 * @returns {{ decks: object[], cards: object[], reviewLogs: object[],
 *             skipped: { decks: number, cards: number, reviewLogs: number } }}
 */
export function prepareGuestData(raw) {
  const decks = raw.decks.map(toDeck).filter(Boolean);
  const deckIds = new Set(decks.map((d) => d.id));
  const cards = raw.cards.map((c) => toCard(c, deckIds)).filter(Boolean);
  const reviewLogs = raw.reviewLogs.map(toLog).filter(Boolean);
  return {
    decks,
    cards,
    reviewLogs,
    skipped: {
      decks: raw.decks.length - decks.length,
      cards: raw.cards.length - cards.length,
      reviewLogs: raw.reviewLogs.length - reviewLogs.length,
    },
  };
}

const hasAny = (counts) => counts.decks + counts.cards + counts.reviewLogs > 0;
const countsOf = (data) => ({ decks: data.decks.length, cards: data.cards.length, reviewLogs: data.reviewLogs.length });

/** "3 bộ thẻ, 42 thẻ, 380 lượt ôn" — bỏ phần bằng 0. */
export function describeCounts({ decks, cards, reviewLogs }) {
  const n = (x) => x.toLocaleString('vi-VN');
  return [
    decks && `${n(decks)} bộ thẻ`,
    cards && `${n(cards)} thẻ`,
    reviewLogs && `${n(reviewLogs)} lượt ôn`,
  ].filter(Boolean).join(', ');
}

// ============================== Hộp thoại ==============================

/**
 * Hỏi đưa dữ liệu khách lên tài khoản vừa đăng nhập. Trả về khi hộp thoại đã đóng.
 * Không có dữ liệu (hoặc không có DOM, VD chạy test Node) thì trả về ngay.
 */
export async function offerGuestUpload() {
  if (typeof document === 'undefined') return;
  let data;
  try {
    data = prepareGuestData(readGuestData());
  } catch (err) {
    // JSON trong localStorage hỏng: báo rõ, không gửi gì.
    return showDialog({ title: 'Không đọc được dữ liệu trên máy', text: err.message, error: true });
  }
  if (!hasAny(countsOf(data))) return;
  return askAndUpload(data);
}

function skippedLine(skipped) {
  return hasAny(skipped)
    ? h('p', { class: 'field-hint' }, `Bỏ qua ${describeCounts(skipped)} không hợp lệ, chúng vẫn nằm trên máy.`)
    : null;
}

/** Hộp thoại chỉ có một nút Đóng. */
function showDialog({ title, text, error = false }) {
  const titleId = 'guest-upload-title';
  const ok = h('button', { class: 'btn btn-primary', type: 'button' }, 'Đóng');
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': titleId },
    h('h2', { class: 'dialog-title', id: titleId }, title),
    h('p', { class: error ? 'alert alert-error' : null, role: error ? 'alert' : null }, text),
    h('div', { class: 'dialog-actions' }, ok));
  ok.addEventListener('click', () => dialog.close());
  return open(dialog);
}

/** Mở hộp thoại, trả Promise xong khi hộp thoại đóng (rồi gỡ khỏi trang). */
function open(dialog, { beforeClose } = {}) {
  // Space / phím 1–4 trong hộp thoại không lan lên trang (trang Học dùng để lật, chấm thẻ).
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  document.body.append(dialog);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', async () => {
      await beforeClose?.();
      dialog.remove();
      resolve(dialog.returnValue);
    }, { once: true });
  });
}

function askAndUpload(data) {
  const titleId = 'guest-upload-title';
  const textId = 'guest-upload-text';
  const counts = countsOf(data);
  const title = h('h2', { class: 'dialog-title', id: titleId }, 'Bạn đang có dữ liệu trên máy. Đưa lên tài khoản?');
  const text = h('p', { id: textId },
    `Trên máy này có ${describeCounts(counts)}. Đưa lên để học tiếp trên máy khác. `
    + 'Đưa lên xong, dữ liệu trên máy được xóa. Bộ thẻ, thẻ đã có trên tài khoản giữ nguyên, không bị ghi đè.');
  const skipped = skippedLine(data.skipped);
  const error = h('p', { class: 'alert alert-error', role: 'alert', hidden: true });
  const status = h('p', { class: 'field-hint', role: 'status' });
  const no = h('button', { class: 'btn', type: 'button' }, 'Không');
  const yes = h('button', { class: 'btn btn-primary', type: 'button' }, 'Đưa lên');
  const actions = h('div', { class: 'dialog-actions' }, no, yes);
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': titleId, 'aria-describedby': textId },
    title, text, skipped, error, status, actions);

  let uploading = null;

  const setBusy = (busy) => {
    no.disabled = busy;
    yes.disabled = busy;
    if (busy) dialog.setAttribute('aria-busy', 'true');
    else dialog.removeAttribute('aria-busy');
  };

  const showDone = (removeError) => {
    title.textContent = 'Đã đưa dữ liệu lên tài khoản';
    text.replaceChildren(`Đã đưa lên ${describeCounts(counts)}.`);
    text.className = 'alert alert-success';
    status.textContent = removeError
      ? `Chưa xóa được dữ liệu trên máy: ${removeError.message}`
      : 'Dữ liệu trên máy đã được xóa. Trang sẽ tải lại để hiện dữ liệu trên tài khoản.';
    const next = h('button', { class: 'btn btn-primary', type: 'button' }, 'Tiếp tục');
    next.addEventListener('click', () => dialog.close('done'));
    actions.replaceChildren(next);
    next.focus();
  };

  const upload = async () => {
    setBusy(true);
    error.hidden = true;
    yes.textContent = 'Đang đưa lên…';
    status.textContent = 'Đang đưa lên…';
    try {
      await uploadGuestData(data, {
        onProgress: ({ sent, total }) => {
          status.textContent = `Đang đưa lên… ${sent.toLocaleString('vi-VN')}/${total.toLocaleString('vi-VN')}`;
        },
      });
    } catch (err) {
      setBusy(false);
      error.textContent = `${err?.message || 'Không đưa lên được.'} Dữ liệu trên máy vẫn còn, bấm "Thử lại" để gửi tiếp.`;
      error.hidden = false;
      status.textContent = '';
      yes.textContent = 'Thử lại';
      yes.focus();
      return;
    }
    let removeError = null;
    try {
      removeGuestData(data);
    } catch (err) {
      removeError = err;
    }
    setBusy(false);
    showDone(removeError);
  };

  yes.addEventListener('click', () => {
    if (!uploading) uploading = upload().finally(() => { uploading = null; });
  });
  no.addEventListener('click', () => dialog.close('no'));
  // Esc khi đang gửi: không đóng. Trình duyệt vẫn có thể ép đóng (bấm Esc liên tục) → `beforeClose` chờ gửi xong.
  dialog.addEventListener('cancel', (event) => {
    if (uploading) event.preventDefault();
  });
  return open(dialog, { beforeClose: () => uploading });
}
