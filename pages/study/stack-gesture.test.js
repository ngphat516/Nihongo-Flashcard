import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindStackGesture } from './stack-gesture.js';

function setup(t) {
  for (const [key, value] of Object.entries({
    innerWidth: 375, matchMedia: () => ({ matches: true }), cancelAnimationFrame: () => {},
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  const card = new EventTarget();
  let captured = false;
  Object.assign(card, {
    style: { setProperty() {}, removeProperty() {} },
    getBoundingClientRect: () => ({ width: 300 }),
    setPointerCapture: () => { captured = true; },
    hasPointerCapture: () => captured,
    releasePointerCapture: () => { captured = false; },
  });
  let flips = 0;
  bindStackGesture(card, { style: {} }, { style: {}, classList: { toggle() {} } }, {
    classify: () => assert.fail('Kéo ngắn không được phân loại'),
    flip: () => flips++, isLocked: () => false,
  });
  const send = (type, props = {}) => card.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
    pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 150, clientY: 100, ...props,
  }));
  return { send, flips: () => flips };
}

test('chồng thẻ chỉ chặn click dư 500ms sau kéo hoặc hủy', t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const s = setup(t);
  for (const end of ['pointerup', 'pointercancel']) {
    s.send('pointerdown');
    s.send(end, { clientX: 180 });
    const before = s.flips();
    s.send('click', { detail: 1 });
    assert.equal(s.flips(), before);
    s.send('pointerdown');
    s.send(end, { clientX: 180 });
    now += 501;
    s.send('click', { detail: 1 });
    assert.equal(s.flips(), before + 1);
  }
});

test('Enter/trợ năng kích hoạt chồng thẻ ngay sau kéo không bị nuốt', t => {
  t.mock.method(performance, 'now', () => 1000);
  const s = setup(t);
  s.send('pointerdown');
  s.send('pointerup', { clientX: 180 });
  s.send('click', { detail: 0 });
  assert.equal(s.flips(), 1);
});
