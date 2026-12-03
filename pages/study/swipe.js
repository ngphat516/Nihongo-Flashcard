export function bindStudySwipe(stage, moveCard, isLocked) {
  let start = null;
  let suppressClick = false;

  stage.addEventListener('pointerdown', (event) => {
    suppressClick = false;
    start = null;
    if (event.pointerType !== 'touch' || isLocked()) return;
    if (!event.isPrimary) {
      suppressClick = true;
      return;
    }
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });

  stage.addEventListener('pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    suppressClick = Math.hypot(dx, dy) > 12;
    if (!isLocked() && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      moveCard(dx < 0 ? 1 : -1);
    }
  });

  stage.addEventListener('pointercancel', () => {
    start = null;
    suppressClick = true;
  });

  // Trình duyệt có thể phát click sau khi thả ngón tay: không lật thẻ vừa chuyển.
  stage.addEventListener('click', (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
