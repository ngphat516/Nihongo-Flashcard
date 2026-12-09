export function bindStudySwipe(stage, moveCard, isLocked) {
  let start = null;
  let suppressUntil = 0;

  stage.addEventListener('pointerdown', (event) => {
    suppressUntil = 0;
    start = null;
    if (event.pointerType !== 'touch' || isLocked()) return;
    if (!event.isPrimary) {
      suppressUntil = performance.now() + 500;
      return;
    }
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });

  stage.addEventListener('pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    suppressUntil = Math.hypot(dx, dy) > 12 ? performance.now() + 500 : 0;
    if (!isLocked() && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      moveCard(dx < 0 ? 1 : -1);
    }
  });

  stage.addEventListener('pointercancel', () => {
    start = null;
    suppressUntil = performance.now() + 500;
  });

  // Trình duyệt có thể phát click sau khi thả ngón tay: không lật thẻ vừa chuyển.
  stage.addEventListener('click', (event) => {
    if (event.detail === 0 || performance.now() >= suppressUntil) return;
    suppressUntil = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
