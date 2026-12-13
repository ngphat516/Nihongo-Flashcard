/**
 * Xem trước của trang Tạo thẻ (C4), dùng thẻ của preview.js.
 *
 * Khung #preview: hiện dòng đang focus hoặc đang gõ, theo chiều học của bộ; ‹ › chuyển giữa các thẻ đã gõ,
 * dòng đang xem được tô viền.
 * Hộp thoại "Xem thử cả bộ" (#review-dialog): lật lần lượt các thẻ đã gõ, bắt đầu từ thẻ đang xem. Mũi tên trái / phải
 * chuyển thẻ, Space lật, vuốt ngang trên điện thoại; "Sửa thẻ này" đóng hộp thoại và đưa con trỏ về dòng đó.
 */
import { $ } from '../../core/dom.js';
import { fieldsOf, hasContent } from './card-rows.js';
import { createPreview } from './preview.js';

/**
 * @param {{
 *   rows: object[],              các dòng thẻ (createCardRows().rows), đọc lại mỗi lần vẽ
 *   getDirection: () => string,  chiều học đang chọn trong form
 * }} options
 */
export function createPreviewPanel({ rows, getDirection }) {
  const preview = createPreview($('#preview'));
  const reviewDialog = $('#review-dialog');
  const review = createPreview(reviewDialog);
  /** Dòng đang hiện trong khung xem trước. */
  let activeRow = null;
  /** Thẻ đang xem trong hộp thoại Xem thử: vị trí trong `reviewRows`. */
  let reviewRows = [];
  let reviewIndex = 0;

  $('#preview-prev').addEventListener('click', () => stepPreview(-1));
  $('#preview-next').addEventListener('click', () => stepPreview(1));
  $('#review-prev').addEventListener('click', () => showReview(reviewIndex - 1));
  $('#review-next').addEventListener('click', () =>
    showReview(reviewIndex === reviewRows.length - 1 ? 0 : reviewIndex + 1));
  $('#review-flip').addEventListener('click', () => review.flip());
  $('#review-edit').addEventListener('click', editReviewed);
  $('#review-close').addEventListener('click', () => reviewDialog.close());
  reviewDialog.addEventListener('keydown', onReviewKeydown);
  bindReviewSwipe($('#review-stage'));

  function showPreview() {
    preview.show(activeRow && fieldsOf(activeRow), activeRow, getDirection());
    const filled = rows.filter(hasContent);
    const position = filled.indexOf(activeRow);
    $('#preview-count').textContent = filled.length
      ? position >= 0 ? `Thẻ ${position + 1} / ${filled.length}` : `${filled.length} thẻ`
      : '';
    $('#preview-prev').disabled = !neighbour(-1);
    $('#preview-next').disabled = !neighbour(1);
    $('#open-review').disabled = !filled.length;
    for (const row of rows) row.el.classList.toggle('is-previewing', row === activeRow && filled.length > 1);
  }

  /** Dòng có nội dung liền trước (-1) hoặc liền sau (1) dòng đang xem trước. */
  function neighbour(step) {
    const from = activeRow ? rows.indexOf(activeRow) : step > 0 ? -1 : rows.length;
    for (let i = from + step; i >= 0 && i < rows.length; i += step) {
      if (hasContent(rows[i])) return rows[i];
    }
    return null;
  }

  function stepPreview(step) {
    const row = neighbour(step);
    if (!row) return;
    activeRow = row;
    showPreview();
    row.el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // ------------------------------ Xem thử cả bộ ------------------------------

  function openReview() {
    reviewRows = rows.filter(hasContent);
    if (!reviewRows.length) return;
    reviewDialog.showModal();
    showReview(Math.max(0, reviewRows.indexOf(activeRow)));
    $('#review-stage .flashcard').focus();
  }

  function showReview(index) {
    if (index < 0 || index >= reviewRows.length) return;
    reviewIndex = index;
    const row = reviewRows[index];
    review.show(fieldsOf(row), row, getDirection());
    const total = reviewRows.length;
    $('#review-bar').style.width = `${((index + 1) / total) * 100}%`;
    // Thẻ cuối: báo hết bộ, nút Sau thành "Xem lại từ đầu" (mũi tên → vẫn dừng ở đây)
    const last = index === total - 1;
    $('#review-count').textContent = last && total > 1 ? `Thẻ ${total} / ${total} · Hết bộ` : `Thẻ ${index + 1} / ${total}`;
    $('#review-prev').disabled = index === 0;
    $('#review-next').disabled = total === 1;
    $('#review-next').classList.toggle('is-end', last);
    $('#review-next-label').textContent = last ? 'Xem lại từ đầu' : 'Sau';
  }

  function onReviewKeydown(event) {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowLeft') showReview(reviewIndex - 1);
    else if (event.key === 'ArrowRight') showReview(reviewIndex + 1);
    else if (event.key === ' ' && !event.target.closest('.flashcard')) review.flip(); // thẻ là <button>: Space tự lật
    else return;
    event.preventDefault();
  }

  /** Vuốt ngang trên thẻ (điện thoại): sang trái là thẻ sau, sang phải là thẻ trước. Vuốt xong thì không lật. */
  function bindReviewSwipe(stage) {
    let start = null;
    let swiped = false;
    stage.addEventListener('pointerdown', (event) => {
      start = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY };
      swiped = false;
    });
    stage.addEventListener('pointerup', (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      swiped = true;
      showReview(reviewIndex + (dx < 0 ? 1 : -1));
    });
    stage.addEventListener('pointercancel', () => { start = null; });
    stage.addEventListener('click', (event) => {
      if (!swiped) return;
      swiped = false;
      event.stopPropagation();
    }, true);
  }

  /** Đóng hộp thoại, đưa con trỏ tới ô Từ của thẻ đang xem để sửa. */
  function editReviewed() {
    const row = reviewRows[reviewIndex];
    reviewDialog.close();
    activeRow = row;
    showPreview();
    row.term.focus({ preventScroll: true });
    row.el.scrollIntoView({ block: 'center' });
  }

  return {
    /** Dòng đang hiện trong khung xem trước. Gán xong thì gọi refresh() để vẽ lại. */
    get row() {
      return activeRow;
    },
    set row(row) {
      activeRow = row;
    },
    /** Vẽ lại khung. Dòng đang xem đã bị bỏ thì chuyển sang dòng có nội dung đầu tiên. */
    refresh() {
      if (!rows.includes(activeRow)) activeRow = rows.find(hasContent) ?? null;
      showPreview();
    },
    /** Mở hộp thoại "Xem thử cả bộ" (nút #open-review). */
    openReview,
  };
}
