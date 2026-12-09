import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindStudySwipe } from './swipe.js';

function setup() {
  const stage = new EventTarget();
  const moves = [];
  let flips = 0;
  let locked = false;
  bindStudySwipe(stage, offset => moves.push(offset), () => locked);
  stage.addEventListener('click', () => flips++);
  const send = (type, props = {}) => stage.dispatchEvent(Object.assign(
    new Event(type, { cancelable: true }),
    { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 150, clientY: 100, ...props }));
  return { send, moves, flips: () => flips, lock: () => { locked = true; } };
}

test('vuốt trái/phải đổi đúng thẻ và không phát click lật sau vuốt', () => {
  const s = setup();
  for (const x of [50, 250]) {
    s.send('pointerdown');
    s.send('pointerup', { clientX: x });
    s.send('click');
  }
  assert.deepEqual(s.moves, [1, -1]);
  assert.equal(s.flips(), 0);
});

test('chạm vẫn lật; kéo nhẹ, kéo dọc hoặc chéo không đổi/lật thẻ', () => {
  const s = setup();
  s.send('pointerdown');
  s.send('pointerup', { clientX: 153 });
  s.send('click');
  assert.equal(s.flips(), 1);
  for (const [clientX, clientY] of [[170, 100], [155, 200], [210, 160]]) {
    s.send('pointerdown');
    s.send('pointerup', { clientX, clientY });
    s.send('click');
  }
  assert.deepEqual(s.moves, []);
  assert.equal(s.flips(), 1);
});

test('hủy vuốt, nhiều ngón, sai pointer hoặc đang lưu đều không đổi thẻ', () => {
  const s = setup();
  s.send('pointerdown');
  s.send('pointercancel');
  s.send('pointerup', { clientX: 50 });
  s.send('pointerdown');
  s.send('pointerdown', { pointerId: 2, isPrimary: false });
  s.send('pointerup', { clientX: 50 });
  s.send('pointerdown');
  s.send('pointerup', { clientX: 50, pointerId: 2 });
  s.send('pointerdown');
  s.lock();
  s.send('pointerup', { clientX: 50 });
  s.send('pointerdown');
  s.send('pointerup', { clientX: 50 });
  assert.deepEqual(s.moves, []);
});

test('kéo bằng chuột không đổi thẻ; lần chạm sau vuốt vẫn lật bình thường', () => {
  const s = setup();
  s.send('pointerdown', { pointerType: 'mouse' });
  s.send('pointerup', { pointerType: 'mouse', clientX: 50 });
  assert.deepEqual(s.moves, []);
  s.send('pointerdown');
  s.send('pointerup', { clientX: 50 });
  s.send('pointerdown');
  s.send('pointerup');
  s.send('click');
  assert.equal(s.flips(), 1);
});

test('click dư chỉ bị chặn trong 500ms, kể cả sau khi hủy cử chỉ', t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  for (const end of ['pointerup', 'pointercancel']) {
    const s = setup();
    s.send('pointerdown');
    s.send(end, { clientX: 50 });
    s.send('click', { detail: 1 });
    assert.equal(s.flips(), 0);
    s.send('pointerdown');
    s.send(end, { clientX: 50 });
    now += 501;
    s.send('click', { detail: 1 });
    assert.equal(s.flips(), 1);
  }
});

test('Enter và trình đọc màn hình vẫn kích hoạt ngay sau vuốt', t => {
  t.mock.method(performance, 'now', () => 1000);
  const s = setup();
  s.send('pointerdown');
  s.send('pointerup', { clientX: 50 });
  s.send('click', { detail: 0 });
  assert.equal(s.flips(), 1);
});
