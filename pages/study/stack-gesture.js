const transform = (x, y, rotation) => `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)`;

export function bindStackGesture(card, preview, badge, { classify, flip, isLocked }) {
  let drag = null;
  let suppressUntil = 0;
  let frame = 0;
  let spring = null;
  let offset = { x: 0, y: 0, rotation: 0 };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function paint() {
    frame = 0;
    if (!drag) return;
    const { x, y, width } = drag;
    const strength = Math.min(1, Math.abs(x) / (innerWidth * 0.3));
    offset = { x, y: y * 0.25, rotation: reduced() ? 0 : Math.max(-10, Math.min(10, x / width * 10)) };
    card.style.transform = transform(offset.x, offset.y, offset.rotation);
    preview.style.transform = `translateY(${12 * (1 - strength)}px) scale(${0.95 + strength * 0.05})`;
    badge.textContent = x >= 0 ? 'Đã nhớ' : 'Chưa nhớ';
    badge.classList.toggle('is-known', x >= 0);
    badge.style.opacity = strength;
    card.style.setProperty('--stack-drag-color', x >= 0 ? 'var(--deck-sky-ink)' : 'var(--deck-peach-ink)');
    card.style.setProperty('--stack-drag-strength', strength);
  }

  function reset() {
    card.style.transform = '';
    card.style.removeProperty('--stack-drag-strength');
    preview.style.transform = '';
    badge.style.opacity = 0;
  }

  function settle() {
    reset();
    if (reduced()) return;
    const frames = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const factor = i === 24 ? 0 : Math.exp(-7 * t) * Math.cos(13 * t);
      return { transform: transform(offset.x * factor, offset.y * factor, offset.rotation * factor) };
    });
    spring = card.animate(frames, { duration: 550, easing: 'linear' });
  }

  card.addEventListener('pointerdown', event => {
    if (!event.isPrimary) {
      if (drag) { drag = null; suppressUntil = performance.now() + 500; settle(); }
      return;
    }
    if (isLocked() || event.button !== 0) return;
    spring?.cancel();
    cancelAnimationFrame(frame);
    reset();
    offset = { x: 0, y: 0, rotation: 0 };
    suppressUntil = 0;
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY,
      x: 0, y: 0, lastX: event.clientX, lastTime: event.timeStamp, velocity: 0,
      width: card.getBoundingClientRect().width, moved: false };
    card.setPointerCapture(event.pointerId);
  });

  card.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag.x = event.clientX - drag.startX;
    drag.y = event.clientY - drag.startY;
    const elapsed = event.timeStamp - drag.lastTime;
    if (elapsed > 0) drag.velocity = (event.clientX - drag.lastX) / elapsed;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    drag.moved ||= Math.hypot(drag.x, drag.y) > 8;
    if (!frame) frame = requestAnimationFrame(paint);
  });

  function end(event, cancelled = false) {
    if (!drag || drag.id !== event.pointerId) return;
    if (!cancelled) {
      drag.x = event.clientX - drag.startX;
      drag.y = event.clientY - drag.startY;
      drag.moved ||= Math.hypot(drag.x, drag.y) > 8;
    }
    cancelAnimationFrame(frame);
    paint();
    const gesture = drag;
    drag = null;
    suppressUntil = gesture.moved || cancelled ? performance.now() + 500 : 0;
    if (card.hasPointerCapture(event.pointerId)) card.releasePointerCapture(event.pointerId);
    const horizontal = Math.abs(gesture.x) > Math.abs(gesture.y) * 1.2;
    const fast = event.timeStamp - gesture.lastTime < 100 &&
      Math.abs(gesture.velocity) > 0.65 && gesture.velocity * gesture.x > 0 && Math.abs(gesture.x) > 24;
    if (!cancelled && !isLocked() && horizontal && (Math.abs(gesture.x) >= innerWidth * 0.3 || fast)) {
      classify(gesture.x > 0, offset);
    } else if (gesture.moved) settle();
    else reset();
  }
  card.addEventListener('pointerup', event => end(event));
  card.addEventListener('pointercancel', event => end(event, true));
  card.addEventListener('lostpointercapture', event => {
    if (event.target === card) end(event, true);
  });
  card.addEventListener('click', event => {
    event.preventDefault();
    if ((event.detail === 0 || performance.now() >= suppressUntil) && !isLocked()) flip();
    suppressUntil = 0;
  });
  return () => {
    cancelAnimationFrame(frame);
    spring?.cancel();
    drag = null;
  };
}
