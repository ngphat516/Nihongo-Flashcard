import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { postgresUnavailable } from '../helpers/postgres.js';
import { database, deck, card, log, USER_A, USER_B } from './helpers.js';
const skip = await postgresUnavailable();

test('API reviews: 2 user, đồng thời, idempotency, rollback và undo', { skip }, async t => {
  const { db, request } = await database(t);
  const d = deck(), before = card(d.id);
  await request('/api/decks/' + d.id, { method: 'PUT', body: d });
  await request('/api/cards/' + before.id, { method: 'PUT', body: before });
  const review = log(before);
  const after = { ...before, state: 'review', interval: 4, ease: 2.5, reps: 1, due: 999999,
    lastReview: review.reviewedAt, updatedAt: review.reviewedAt };
  const body = { card: after, log: review, expectedUpdatedAt: before.updatedAt };
  assert.equal((await request('/api/reviews', { user: USER_B, method: 'POST', body })).status, 404);
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, before);
  assert.deepEqual((await request('/api/reviewLogs')).body.items, []);
  const replies = await Promise.all([1, 2].map(() => request('/api/reviews', { method: 'POST', body })));
  for (const response of replies) assert.equal(response.status, 200);
  assert.deepEqual(replies[0].body, replies[1].body);
  const saved = replies[0].body.card;
  assert.deepEqual(replies[0].body.log, review);
  assert.ok(saved.updatedAt > before.updatedAt);
  assert.deepEqual(saved, { ...after, updatedAt: saved.updatedAt });
  // Đếm trực tiếp trong DB để cả lỗi lọc nhầm user hoặc ghi thừa log với ID khác đều bị phát hiện.
  assert.deepEqual((await db.admin.query('SELECT id, user_id, card_id FROM review_logs')).rows,
    [{ id: review.id, user_id: USER_A, card_id: before.id }]);
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, saved);
  const undoUrl = '/api/reviews/' + review.id + '/undo';
  assert.equal((await request(undoUrl, {
    user: USER_B, method: 'POST', body: { card: before },
  })).status, 404);
  // B có thẻ riêng nhưng không được dùng ID lượt ôn của A, kể cả khi hoàn tác.
  const deckB = deck(), cardB = card(deckB.id);
  assert.equal((await request('/api/decks/' + deckB.id, { user: USER_B, method: 'PUT', body: deckB })).status, 200);
  const urlB = '/api/cards/' + cardB.id;
  assert.equal((await request(urlB, { user: USER_B, method: 'PUT', body: cardB })).status, 200);
  const other = { ...after, id: cardB.id, deckId: deckB.id };
  assert.equal((await request('/api/reviews', {
    user: USER_B, method: 'POST', body: { card: other, log: log(cardB, { id: review.id }) },
  })).status, 404);
  assert.equal((await request(undoUrl, { user: USER_B, method: 'POST', body: { card: cardB } })).status, 404);
  assert.deepEqual((await request(urlB, { user: USER_B })).body.item, cardB);
  assert.deepEqual((await request('/api/reviewLogs', { user: USER_B })).body.items, []);
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, saved);
  const badRestore = { ...before, id: randomUUID() };
  assert.equal((await request(undoUrl, {
    method: 'POST', body: { card: badRestore },
  })).status, 404);
  assert.deepEqual((await request('/api/reviewLogs')).body.items, [review]);
  assert.equal((await request(undoUrl, { method: 'POST', body: { restoredCard: before } })).status, 400);
  const undos = await Promise.all([1, 2].map(() => request(undoUrl, {
    method: 'POST', body: { card: before },
  })));
  for (const response of undos) assert.equal(response.status, 200);
  const restored = undos[0].body.card;
  assert.deepEqual(undos[1].body.card, restored);
  assert.ok(restored.updatedAt > saved.updatedAt);
  assert.deepEqual(restored, { ...before, updatedAt: restored.updatedAt });
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, restored);
  assert.equal((await request('/api/reviewLogs')).body.items.length, 0);
  // Chỉ phiên bản đã đọc bị cũ. Mọi trường khác đều hợp lệ sau khi hoàn tác.
  const stale = { ...body, card: { ...after, updatedAt: restored.updatedAt + 1 }, log: { ...review, id: randomUUID() } };
  assert.equal((await request('/api/reviews', { method: 'POST', body: stale })).status, 409);
  assert.equal((await request('/api/reviewLogs')).body.items.length, 0);
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, restored);
});

test('API reviews: chấm và undo giữ nội dung mới, không cho undo lượt cũ', { skip }, async t => {
  const { request } = await database(t);
  const d = deck(), before = card(d.id);
  await request('/api/decks/' + d.id, { method: 'PUT', body: d });
  await request('/api/cards/' + before.id, { method: 'PUT', body: before });
  const firstLog = log(before);
  const firstRequest = { method: 'POST', body: {
    card: { ...before, meaning: 'Không ghi đè', state: 'review', interval: 4, reps: 1,
      due: 999999, lastReview: 2000, updatedAt: 2000 }, log: firstLog,
  } };
  const first = await request('/api/reviews', firstRequest);
  assert.equal(first.status, 200);
  assert.equal(first.body.card.meaning, before.meaning);
  const edited = await request('/api/cards/' + before.id, { method: 'PUT', body: {
    ...first.body.card, meaning: 'Nghĩa đã sửa trong lúc học',
  } });
  assert.equal(edited.status, 200);
  const secondLog = log(before, { prevState: 'review', prevInterval: 4, newInterval: 10, reviewedAt: 3000 });
  const second = await request('/api/reviews', { method: 'POST', body: {
    card: { ...edited.body.item, interval: 10, reps: 2, due: 9999999, lastReview: 3000 }, log: secondLog,
  } });
  assert.equal(second.status, 200);
  // Gói tin cũ tới muộn sau lượt ôn tiếp theo: giữ nguyên thẻ hiện tại và trả đúng log cũ.
  const retry = await request('/api/reviews', firstRequest);
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.body, { card: second.body.card, log: firstLog });
  assert.deepEqual((await request('/api/cards/' + before.id)).body.item, second.body.card);
  assert.equal((await request('/api/reviews/' + firstLog.id + '/undo', {
    method: 'POST', body: { card: before },
  })).status, 409);
  assert.equal((await request('/api/reviewLogs')).body.items.length, 2);
  const undo = await request('/api/reviews/' + secondLog.id + '/undo', {
    method: 'POST', body: { card: first.body.card },
  });
  assert.equal(undo.status, 200);
  assert.equal(undo.body.card.meaning, 'Nghĩa đã sửa trong lúc học');
  assert.equal(undo.body.card.reps, 1);
});
