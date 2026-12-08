import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStackState } from './stack-state.js';

const cards = [
  { id: '1', term: '朝', definition: 'buổi sáng' },
  { id: '2', term: '秋', definition: 'mùa thu' },
  { id: '3', term: '口', definition: 'miệng' },
];

test('phân loại, đếm, undo và không vượt quá số thẻ', () => {
  const s = createStackState(cards);
  assert.equal(s.current, cards[0]);
  assert.equal(s.next, cards[1]);
  s.classify(true);
  s.classify(false);
  assert.equal(s.known, 1);
  assert.equal(s.learning, 1);
  assert.deepEqual(s.undo(), { card: cards[1], known: false });
  assert.equal(s.current, cards[1]);
  assert.equal(s.learning, 0);
  for (let i = 0; i < 100; i++) s.classify(false);
  assert.equal(s.completed, 3);
  assert.equal(s.current, null);
  assert.equal(s.known + s.learning, s.total);
});

test('ôn lại nhóm đang học, undo trong vòng mới và học lại toàn bộ', () => {
  const s = createStackState(cards);
  s.classify(true);
  s.classify(false);
  s.classify(false);
  s.restart(true);
  assert.equal(s.total, 2);
  assert.equal(s.current, cards[1]);
  assert.equal(s.completed, 0);
  s.classify(true);
  s.undo();
  assert.equal(s.current, cards[1]);
  assert.equal(s.known, 0);
  s.restart();
  assert.equal(s.total, 3);
  assert.equal(s.current, cards[0]);
  assert.deepEqual(cards.map(c => c.id), ['1', '2', '3']);
});

test('bộ rỗng, tất cả đã biết và undo trước lượt đầu đều an toàn', () => {
  const empty = createStackState([]);
  assert.equal(empty.undo(), null);
  empty.classify(true);
  assert.equal(empty.completed, 0);
  const s = createStackState(cards);
  cards.forEach(() => s.classify(true));
  s.restart(true);
  assert.equal(s.current, null);
  assert.equal(s.total, 0);
  s.restart();
  assert.equal(s.total, 3);
});
