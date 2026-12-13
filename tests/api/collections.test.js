import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { postgresUnavailable } from '../helpers/postgres.js';
import { database, deck, card, log, USER_B } from './helpers.js';
const skip = await postgresUnavailable();

test('API collections: hai máy sửa cùng phiên bản hoặc lưu sau khi máy kia đã xóa', { skip }, async t => {
  const { request } = await database(t);
  const d = deck(), c = card(d.id);
  for (const [collection, item, field] of [['decks', d, 'name'], ['cards', c, 'meaning']]) {
    const url = '/api/' + collection + '/' + item.id;
    assert.equal((await request(url, { method: 'PUT', body: item })).status, 200);
    const values = ['Máy 1', 'Máy 2'];
    const writes = await Promise.all(values.map(value => request(url, {
      method: 'PUT', body: { ...item, [field]: value, expectedUpdatedAt: item.updatedAt },
    })));
    assert.deepEqual(writes.map(r => r.status).sort(), [200, 409]);
    assert.equal(writes.find(r => r.status === 409).body.error.code, 'CONFLICT');
    const winner = writes.findIndex(r => r.status === 200);
    const saved = writes[winner].body.item;
    assert.equal(saved[field], values[winner]);
    assert.ok(saved.updatedAt > item.updatedAt);
    assert.deepEqual((await request(url)).body.item, saved);
  }

  // Xóa thẻ trước để kiểm tra thẻ đã mất trong khi bộ vẫn còn.
  for (const [collection, item] of [['cards', c], ['decks', d]]) {
    await t.test('không tạo lại bản ghi đã xóa trong ' + collection, async () => {
      const url = '/api/' + collection + '/' + item.id;
      const old = (await request(url)).body.item;
      assert.equal((await request(url, { method: 'DELETE' })).status, 204);
      const reply = await request(url, { method: 'PUT', body: { ...old, expectedUpdatedAt: old.updatedAt } });
      assert.equal(reply.status, 404);
      assert.equal(reply.body.error.code, 'NOT_FOUND');
      assert.equal((await request(url)).status, 404);
    });
  }
});

test('API collections: 2 user, CRUD, filter, conflict, rollback, xóa giữ lịch sử', { skip }, async t => {
  const { request } = await database(t);
  const d = deck(), c = card(d.id), l = log(c);
  const deckB = deck(), cardB = card(deckB.id), logB = log(cardB);
  for (const [collection, item, own] of [['decks', d, deckB], ['cards', c, cardB], ['reviewLogs', l, logB]]) {
    assert.equal((await request('/api/' + collection + '/' + item.id, { method: 'PUT', body: item })).status, 200);
    assert.equal((await request('/api/' + collection)).body.items.length, 1);
    assert.equal((await request('/api/' + collection, { user: USER_B })).body.items.length, 0);
    const url = '/api/' + collection + '/' + item.id;
    for (const options of [{}, { method: 'PUT', body: item }, { method: 'DELETE' }]) {
      assert.equal((await request(url, { ...options, user: USER_B })).status, 404);
    }
    assert.equal((await request('/api/' + collection + '/batch', {
      user: USER_B, method: 'POST', body: { items: [item] },
    })).status, 404);
    // Bộ/thẻ cha hợp lệ của B: chỉ UUID trùng với A. Cả lô phải bị hủy, kể cả mục hợp lệ đứng đầu.
    const collision = { ...own, id: item.id };
    const ownUrl = '/api/' + collection + '/' + own.id;
    assert.equal((await request(url, { user: USER_B, method: 'PUT', body: collision })).status, 404);
    if (item.updatedAt !== undefined) {
      assert.equal((await request(url, {
        user: USER_B, method: 'PUT', body: { ...collision, expectedUpdatedAt: item.updatedAt },
      })).status, 404);
    }
    assert.equal((await request('/api/' + collection + '/batch', {
      user: USER_B, method: 'POST', body: { items: [own, collision] },
    })).status, 404);
    assert.equal((await request(ownUrl, { user: USER_B })).status, 404);
    assert.equal((await request(ownUrl, { user: USER_B, method: 'PUT', body: own })).status, 200);
    assert.equal((await request('/api/' + collection + '/delete', {
      user: USER_B, method: 'POST', body: { ids: [own.id, item.id] },
    })).status, 404);
    assert.deepEqual((await request(ownUrl, { user: USER_B })).body.item, own);
    assert.deepEqual((await request(url)).body.item, item);
  }
  assert.equal((await request('/api/cards/' + randomUUID(), {
    user: USER_B, method: 'PUT', body: card(d.id),
  })).status, 400);
  const foreignCard = card(d.id);
  assert.equal((await request('/api/cards/' + foreignCard.id, { user: USER_B, method: 'PUT', body: foreignCard })).status, 404);
  assert.equal((await request('/api/cards?deckId=' + d.id, { user: USER_B })).status, 404);
  assert.equal((await request('/api/cards?deckId=' + d.id)).body.items.length, 1);
  assert.equal((await request('/api/reviewLogs?from=2000&to=2000')).body.items.length, 1);
  assert.deepEqual((await request('/api/reviewLogs?from=2000&to=2000', { user: USER_B })).body.items, [logB]);
  assert.equal((await request('/api/reviewLogs?from=2001')).body.items.length, 0);
  assert.equal((await request('/api/reviewLogs?from=x')).status, 400);
  assert.equal((await request('/api/constructor')).status, 404);
  assert.equal((await request('/api/health', { user: null })).body.db, true);
  const changed = await request('/api/decks/' + d.id, { method: 'PUT', body: { ...d, name: 'Tên mới' } });
  assert.equal(changed.status, 200);
  assert.equal((await request('/api/decks/' + d.id, { method: 'PUT', body: { ...d, name: 'Bản cũ', expectedUpdatedAt: d.updatedAt } })).status, 409);
  const withoutVersion = await request('/api/decks/' + d.id, {
    method: 'PUT', body: { ...d, name: 'Không gửi phiên bản', updatedAt: 2000 },
  });
  assert.equal(withoutVersion.status, 200);
  const added = card(d.id), missing = card(randomUUID());
  assert.equal((await request('/api/cards/batch', { method: 'POST', body: { items: [added, missing] } })).status, 404);
  assert.equal((await request('/api/cards/' + added.id)).status, 404);
  const resent = { ...c, meaning: 'Nội dung nhập lại không được ghi đè', reps: 8 };
  assert.equal((await request('/api/cards/batch', { method: 'POST', body: { items: [resent, resent] } })).status, 200);
  assert.deepEqual((await request('/api/cards/' + c.id)).body.item, c);
  assert.equal((await request('/api/cards')).body.items.length, 1);
  assert.equal((await request('/api/me/data', { user: USER_B, method: 'DELETE' })).status, 204);
  for (const [collection, item] of [['decks', withoutVersion.body.item], ['cards', c], ['reviewLogs', l]]) {
    assert.deepEqual((await request('/api/' + collection, { user: USER_B })).body.items, []);
    assert.deepEqual((await request('/api/' + collection)).body.items, [item]);
  }
  assert.equal((await request('/api/decks/' + d.id, { method: 'DELETE' })).status, 204);
  assert.equal((await request('/api/decks/' + d.id, { method: 'DELETE' })).status, 204);
  assert.equal((await request('/api/cards')).body.items.length, 0);
  assert.equal((await request('/api/reviewLogs')).body.items.length, 1);
  assert.equal((await request('/api/reviewLogs/delete', { method: 'POST', body: { ids: [l.id] } })).status, 204);
  assert.equal((await request('/api/reviewLogs')).body.items.length, 0);
});
