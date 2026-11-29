// BE7 trên PostgreSQL thật: storage.uploadGuestData gửi dữ liệu khách (?seed) qua server thật.
// Gửi 2 lần không nhân đôi; server có tiến độ mới hơn thì giữ bản server; 2 user không ghi chéo.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { installMemoryStorage } from '../helpers/memory-storage.js';
import { postgresUnavailable } from '../helpers/postgres.js';
import { createApp } from '../../server/index.js';
import * as storage from '../../core/storage.js';
import { prepareGuestData } from '../../core/guest-upload.js';
import { seedDemoData } from '../../core/seed.js';
import { database, deck, USER_A, USER_B } from './helpers.js';

const skip = await postgresUnavailable();

test('API: đưa dữ liệu khách lên tài khoản (BE7)', { skip }, async t => {
  const { request } = await database(t);
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const origin = 'http://127.0.0.1:' + server.address().port;

  // storage.js gọi `<core>/../api/...`; chuyển sang server thử, đăng nhập bằng X-Dev-User.
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  let user = USER_A;
  globalThis.fetch = (url, init = {}) => realFetch(origin + new URL(url).pathname.replace(/^.*\/api\//, '/api/'),
    { ...init, headers: { ...init.headers, 'X-Dev-User': user } });

  installMemoryStorage();
  await seedDemoData();
  const data = prepareGuestData(storage.readGuestData());
  assert.deepEqual(data.skipped, { decks: 0, cards: 0, reviewLogs: 0 });
  const counts = () => Promise.all(['decks', 'cards', 'reviewLogs'].map(async c =>
    (await request('/api/' + c, { user })).body.items.length));
  const expected = [data.decks.length, data.cards.length, data.reviewLogs.length];

  await storage.uploadGuestData(data);
  assert.deepEqual(await counts(), expected);
  const studied = data.cards.find(c => c.reps > 0);
  assert.equal((await request('/api/cards/' + studied.id)).body.item.reps, studied.reps);

  // Máy khác học tiếp thẻ này: server có tiến độ mới hơn. Đưa lên lần 2 không đè, không nhân đôi.
  const newer = { ...studied, reps: studied.reps + 5, lapses: studied.lapses + 1, state: 'relearning' };
  assert.equal((await request('/api/cards/' + studied.id, { method: 'PUT', body: newer })).status, 200);
  await storage.uploadGuestData(data);
  assert.deepEqual(await counts(), expected);
  const kept = (await request('/api/cards/' + studied.id)).body.item;
  assert.equal(kept.reps, newer.reps);
  assert.equal(kept.state, 'relearning');

  // Cùng máy, tài khoản B: id đã thuộc A → 404 cả batch, B không có gì, dữ liệu A không đổi.
  user = USER_B;
  await assert.rejects(storage.uploadGuestData(data), { name: 'NotFoundError', message: /tài khoản khác/ });
  assert.deepEqual(await counts(), [0, 0, 0]);
  user = USER_A;
  assert.deepEqual(await counts(), expected);
  assert.equal((await request('/api/cards/' + studied.id)).body.item.reps, newer.reps);

  // B đưa dữ liệu của mình lên được.
  user = USER_B;
  await storage.uploadGuestData({ decks: [deck()] });
  assert.deepEqual(await counts(), [1, 0, 0]);
});
