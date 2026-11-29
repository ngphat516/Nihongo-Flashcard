// BE7: đưa dữ liệu khách lên tài khoản. Dùng fetch giả, không cần server.
//   - storage.uploadGuestData: thứ tự gửi, chia batch theo số lượng và kích thước, lỗi giữa chừng rồi thử lại.
//   - storage.readGuestData / removeGuestData: đọc thẳng localStorage dù chế độ nào, chỉ xóa bản đã đưa lên.
//   - prepareGuestData: bỏ bản ghi server sẽ từ chối, bộ bị bỏ thì thẻ của bộ cũng bị bỏ.
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { installMemoryStorage } from './helpers/memory-storage.js';
import * as storage from '../core/storage.js';
import { describeCounts, prepareGuestData } from '../core/guest-upload.js';
import { seedDemoData } from '../core/seed.js';

const deck = (changes = {}) => ({ id: randomUUID(), name: 'Bộ', description: '', newPerDay: 20, color: 'pink',
  direction: 'ja-vi', createdAt: 1000, updatedAt: 1000, ...changes });
const card = (deckId, changes = {}) => ({ id: randomUUID(), deckId, term: '約束[やくそく]', meaning: 'lời hứa',
  reading: '', example: '', state: 'new', due: 0, interval: 0, ease: 0, step: 0, reps: 0, lapses: 0,
  lastReview: null, createdAt: 1000, updatedAt: 1000, ...changes });
const log = (c, changes = {}) => ({ id: randomUUID(), cardId: c.id, deckId: c.deckId, rating: 3, prevState: 'new',
  prevInterval: 0, newInterval: 1, prevEase: 0, reviewedAt: 2000, timeMs: 100, ...changes });
const mapOf = (items) => JSON.stringify(Object.fromEntries(items.map((x) => [x.id, x])));

let local;
let calls;
function fakeFetch(handler = () => ({})) {
  calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const call = { method: init.method ?? 'GET', path: new URL(url).pathname.replace(/^.*\/api\//, ''),
      bytes: init.body === undefined ? 0 : new TextEncoder().encode(init.body).length,
      body: init.body === undefined ? undefined : JSON.parse(init.body) };
    calls.push(call);
    const { status = 200, body = { items: call.body?.items ?? [] }, throws } = handler(call, calls.length) ?? {};
    if (throws) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(body), { status });
  };
}

const realFetch = globalThis.fetch;
beforeEach(() => {
  local = installMemoryStorage();
  storage.forgetSession();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete globalThis.location;
  storage.forgetSession();
});

describe('uploadGuestData', () => {
  test('gửi bộ → thẻ → lượt ôn qua POST /batch, báo tiến độ', async () => {
    const d = deck(), c = card(d.id), l = log(c);
    fakeFetch();
    const progress = [];
    await storage.uploadGuestData({ reviewLogs: [l], cards: [c], decks: [d] }, { onProgress: (p) => progress.push(p) });
    assert.deepEqual(calls.map((x) => [x.method, x.path]),
      [['POST', 'decks/batch'], ['POST', 'cards/batch'], ['POST', 'reviewLogs/batch']]);
    assert.deepEqual(calls.map((x) => x.body.items[0].id), [d.id, c.id, l.id]);
    assert.deepEqual(progress, [{ sent: 1, total: 3 }, { sent: 2, total: 3 }, { sent: 3, total: 3 }]);
  });

  test('không theo chế độ đã nhớ: session() đang là khách vẫn gửi lên API, không ghi localStorage', async () => {
    globalThis.location = { protocol: 'http:' };
    fakeFetch();
    assert.equal(await storage.isSignedIn(), false); // chế độ khách đã được nhớ, như lúc vừa đăng nhập
    await storage.uploadGuestData({ decks: [deck()] });
    assert.deepEqual(calls.map((x) => x.path), ['decks/batch']);
    assert.equal(local.getItem('nholau:decks'), null);
  });

  test('chia batch tối đa 1000 bản ghi', async () => {
    const d = deck();
    const cards = Array.from({ length: 2500 }, () => card(d.id));
    fakeFetch();
    await storage.uploadGuestData({ decks: [d], cards });
    assert.deepEqual(calls.map((x) => x.body.items.length), [1, 1000, 1000, 500]);
    assert.deepEqual(calls.flatMap((x) => x.body.items.map((i) => i.id)), [d.id, ...cards.map((c) => c.id)]);
  });

  test('chia batch theo kích thước: mỗi body dưới 2 MB', async () => {
    const d = deck();
    const long = 'あ'.repeat(2000); // 6000 byte UTF-8 mỗi ô
    const cards = Array.from({ length: 300 }, () => card(d.id, { term: long, meaning: long, reading: long, example: long }));
    fakeFetch();
    await storage.uploadGuestData({ decks: [d], cards });
    const cardCalls = calls.filter((x) => x.path === 'cards/batch');
    assert.ok(cardCalls.length >= 2, 'phải chia thành nhiều batch');
    for (const x of cardCalls) assert.ok(x.bytes <= 2 * 1024 * 1024, `body ${x.bytes} byte vượt 2 MB`);
    assert.equal(cardCalls.reduce((n, x) => n + x.body.items.length, 0), 300);
  });

  test('lỗi giữa chừng: ném lỗi, dừng gửi; gọi lại thì gửi lại từ đầu và xong', async () => {
    const d = deck();
    const cards = Array.from({ length: 1500 }, () => card(d.id));
    const data = { decks: [d], cards, reviewLogs: [log(cards[0])] };
    fakeFetch((x, n) => (n === 3 ? { throws: true } : {})); // batch thẻ thứ 2 mất mạng
    await assert.rejects(storage.uploadGuestData(data), { name: 'NetworkError' });
    assert.equal(calls.length, 3, 'không gửi tiếp lượt ôn khi thẻ chưa lên đủ');
    fakeFetch();
    await storage.uploadGuestData(data);
    assert.deepEqual(calls.map((x) => [x.path, x.body.items.length]),
      [['decks/batch', 1], ['cards/batch', 1000], ['cards/batch', 500], ['reviewLogs/batch', 1]]);
  });

  test('404 (id đã thuộc tài khoản khác) → NotFoundError có câu rõ; 401 → AuthError; 5xx → NetworkError', async () => {
    const error = (message) => ({ error: { code: 'X', message } });
    for (const [status, name, message] of [
      [404, 'NotFoundError', /tài khoản khác/],
      [401, 'AuthError', /Phiên đăng nhập/],
      [503, 'NetworkError', /Máy chủ đang lỗi/],
    ]) {
      fakeFetch(() => ({ status, body: error('Máy chủ đang lỗi, vui lòng thử lại sau.') }));
      await assert.rejects(storage.uploadGuestData({ decks: [deck()] }), { name, message });
    }
  });
});

describe('readGuestData / removeGuestData', () => {
  test('đọc thẳng localStorage kể cả khi đã đăng nhập', async () => {
    const d = deck();
    local.setItem('nholau:decks', mapOf([d]));
    globalThis.location = { protocol: 'http:' };
    storage.rememberSignedIn(true);
    fakeFetch(() => ({ body: { user: { id: randomUUID(), email: 'a@example.invalid' } } }));
    assert.equal(await storage.isSignedIn(), true);
    assert.deepEqual(storage.readGuestData(), { decks: [d], cards: [], reviewLogs: [] });
  });

  test('JSON hỏng → ném lỗi, không trả rỗng', () => {
    local.setItem('nholau:cards', '{hỏng');
    assert.throws(() => storage.readGuestData(), /bị hỏng/);
  });

  test('chỉ xóa bản đã đưa lên; bảng hết bản ghi thì xóa key; key khác giữ nguyên', () => {
    const d = deck(), c1 = card(d.id), c2 = card(d.id), l = log(c1);
    local.setItem('nholau:decks', mapOf([d]));
    local.setItem('nholau:cards', mapOf([c1, c2]));
    local.setItem('nholau:reviewLogs', mapOf([l]));
    local.setItem('nholau-furigana', 'off');
    storage.removeGuestData({ decks: [d], cards: [c1], reviewLogs: [l] });
    assert.equal(local.getItem('nholau:decks'), null);
    assert.deepEqual(Object.keys(JSON.parse(local.getItem('nholau:cards'))), [c2.id]);
    assert.equal(local.getItem('nholau:reviewLogs'), null);
    assert.equal(local.getItem('nholau-furigana'), 'off');
  });
});

describe('prepareGuestData', () => {
  test('dữ liệu mẫu ?seed hợp lệ hết', async () => {
    await seedDemoData();
    const raw = storage.readGuestData();
    const data = prepareGuestData(raw);
    assert.deepEqual(data.skipped, { decks: 0, cards: 0, reviewLogs: 0 });
    assert.equal(data.decks.length, 3);
    assert.equal(data.cards.length, raw.cards.length);
    assert.equal(data.reviewLogs.length, raw.reviewLogs.length);
  });

  test('bỏ bản ghi hỏng; bộ hỏng thì bỏ cả thẻ của bộ; lượt ôn của thẻ đã xóa vẫn giữ', () => {
    const good = deck(), bad = deck({ name: '   ' });
    const c1 = card(good.id), c2 = card(bad.id), c3 = card(good.id, { state: 'lạ' }), c4 = card(randomUUID());
    const logs = [log(c1), log(card(good.id)), log(c1, { rating: 5 }), log(c1, { timeMs: 1.5 })];
    const data = prepareGuestData({ decks: [good, bad, 'x'], cards: [c1, c2, c3, c4, null], reviewLogs: logs });
    assert.deepEqual(data.decks.map((d) => d.id), [good.id]);
    assert.deepEqual(data.cards.map((c) => c.id), [c1.id]);
    assert.deepEqual(data.reviewLogs.map((l) => l.id), [logs[0].id, logs[1].id]);
    assert.deepEqual(data.skipped, { decks: 2, cards: 4, reviewLogs: 2 });
  });

  test('dữ liệu cũ: bộ chưa có màu / chiều học, thẻ front/back, id không phải UUID', () => {
    const { color, direction, ...old } = deck();
    const d2 = deck({ id: 'abc' });
    const { term, meaning, ...rest } = card(old.id, { front: 'ねこ', back: 'con mèo', jlpt: 'N5', extra: 'bỏ' });
    const data = prepareGuestData({ decks: [old, d2], cards: [rest], reviewLogs: [] });
    assert.equal(data.decks[0].color, 'pink');
    assert.equal(data.decks[0].direction, 'ja-vi');
    assert.equal(data.cards[0].term, 'ねこ');
    assert.equal(data.cards[0].meaning, 'con mèo');
    assert.equal('front' in data.cards[0] || 'jlpt' in data.cards[0] || 'extra' in data.cards[0], false);
    assert.equal(data.skipped.decks, 1);
  });

  test('describeCounts bỏ phần bằng 0', () => {
    assert.equal(describeCounts({ decks: 3, cards: 1200, reviewLogs: 0 }), '3 bộ thẻ, 1.200 thẻ');
    assert.equal(describeCounts({ decks: 0, cards: 0, reviewLogs: 2 }), '2 lượt ôn');
  });
});
