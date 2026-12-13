/**
 * Phần bộ thẻ của trang Tạo thẻ (C1, C3, C8, C10).
 *
 *   ô chọn bộ (#deck-select)   "+ Bộ mới" và các bộ có sẵn, ẩn khi chưa có bộ nào
 *   tiêu đề, link              tên bộ đang mở, "Xem trong album", "Học ngay"; ?deck= trên URL
 *   các ô của bộ               tên, số thẻ mới/ngày (mặc định 20), mô tả
 *   màu bìa (C8)               .color-picker theo DECK_COLORS; bộ mới chọn sẵn màu sau màu của bộ cuối
 *   chiều học (C10)            radio name="direction" theo DECK_DIRECTIONS, mặc định Nhật → Việt
 */
import { DECK_COLORS, DECK_DIRECTIONS, LIMITS, cleanText } from '../../core/models.js';
import { routes } from '../../core/routes.js';
import { $, h } from '../../core/dom.js';
import { setError } from './feedback.js';

const DEFAULT_NEW_PER_DAY = 20;

/** Màu chọn sẵn cho bộ mới: màu sau màu của bộ cuối trong `decks` (cũ trước mới sau), theo thứ tự DECK_COLORS. */
export function nextDeckColor(decks) {
  const last = decks.at(-1);
  return last ? DECK_COLORS[(DECK_COLORS.indexOf(last.color) + 1) % DECK_COLORS.length] : DECK_COLORS[0];
}

/** @param {HTMLFormElement} form  form #editor, chứa radio name="color" và name="direction" */
export function createDeckForm(form) {
  const select = $('#deck-select');
  const nameInput = $('#deck-name');
  const limitInput = $('#deck-limit');
  const descInput = $('#deck-desc');

  function getColor() {
    return form.elements.color?.value || DECK_COLORS[0];
  }

  function setColor(color) {
    const valid = DECK_COLORS.includes(color) ? color : DECK_COLORS[0];
    if (form.elements.color) form.elements.color.value = valid;
  }

  function getDirection() {
    return form.elements.direction?.value || DECK_DIRECTIONS[0];
  }

  function setDirection(direction) {
    form.elements.direction.value = DECK_DIRECTIONS.includes(direction) ? direction : DECK_DIRECTIONS[0];
  }

  /** Giá trị đang nhập. `newPerDay` vẫn là chuỗi, validate() kiểm tra trước khi lưu. */
  function values() {
    return {
      name: cleanText(nameInput.value),
      description: cleanText(descInput.value),
      newPerDay: limitInput.value.trim(),
      color: getColor(),
      direction: getDirection(),
    };
  }

  /**
   * Điền các ô theo bộ đã lưu. `deck` null là bộ mới: ô trống, 20 thẻ mới/ngày, màu kế tiếp sau bộ cuối
   * trong `decks`, Nhật → Việt. Xóa lời báo lỗi còn lại từ bộ trước.
   */
  function fill(deck, decks) {
    if (deck) {
      nameInput.value = deck.name;
      limitInput.value = deck.newPerDay;
      descInput.value = deck.description;
      setColor(deck.color);
      setDirection(deck.direction);
    } else {
      nameInput.value = '';
      limitInput.value = DEFAULT_NEW_PER_DAY;
      descInput.value = '';
      setColor(nextDeckColor(decks));
      setDirection(DECK_DIRECTIONS[0]);
    }
    setError(nameInput, null);
    setError(limitInput, null);
  }

  /** Các ô khác với bộ đã lưu `deck`; bộ mới (`deck` null) thì so với form trống. */
  function isChanged(deck) {
    const { name, description, newPerDay, color, direction } = values();
    if (!deck) return Boolean(name || description) || newPerDay !== String(DEFAULT_NEW_PER_DAY);
    return (
      name !== deck.name ||
      description !== deck.description ||
      newPerDay !== String(deck.newPerDay) ||
      color !== deck.color ||
      direction !== (deck.direction ?? DECK_DIRECTIONS[0])
    );
  }

  /** Kiểm tra tên và số thẻ mới/ngày, báo lỗi dưới ô. Trả về các ô sai theo thứ tự trên trang. */
  function validate() {
    const invalid = [];
    const fail = (input, message) => {
      setError(input, message);
      invalid.push(input);
    };
    const { name, newPerDay } = values();
    if (!name) fail(nameInput, 'Nhập tên bộ thẻ.');
    const limit = Number(newPerDay);
    if (newPerDay === '' || !Number.isInteger(limit) || limit < 0 || limit > LIMITS.newPerDayMax) {
      fail(limitInput, `Nhập số nguyên từ 0 đến ${LIMITS.newPerDayMax}.`);
    }
    return invalid;
  }

  /** Điền thông tin bộ trong file JSON đang nhập (tên, mô tả, số thẻ mới/ngày, màu, chiều học), trường nào có thì lấy. */
  function applyInfo(info) {
    if (info.name) nameInput.value = info.name;
    if (info.description !== undefined) descInput.value = info.description;
    if (info.newPerDay !== undefined) limitInput.value = info.newPerDay;
    if (info.color) setColor(info.color);
    if (info.direction) setDirection(info.direction);
    setError(nameInput, null);
    setError(limitInput, null);
    $('#page-title').textContent = info.name || 'Bộ thẻ mới';
  }

  /** Hiện bộ đang mở (`deck` null là bộ mới): các lựa chọn của ô chọn bộ, tiêu đề, link và ?deck=. */
  function render(deck, decks) {
    select.replaceChildren(
      h('option', { value: '' }, '+ Bộ mới'),
      ...decks.map((d) => h('option', { value: d.id }, d.name)),
    );
    select.value = deck?.id ?? '';
    $('#deck-picker').hidden = decks.length === 0;
    $('#page-title').textContent = deck ? deck.name : 'Bộ thẻ mới';
    $('#deck-links').hidden = !deck;
    if (deck) {
      $('#link-album').href = routes.album(deck.id);
      $('#link-study').href = routes.study(deck.id);
    }
    setDeckParam(deck?.id);
  }

  return {
    values,
    fill,
    isChanged,
    validate,
    applyInfo,
    render,
    /** Chiều học đang chọn, để xem trước lật theo. */
    direction: getDirection,
    focusName: () => nameInput.focus(),
  };
}

/** Ghi bộ đang mở vào ?deck= (tải lại trang vẫn đúng bộ). Giữ nguyên các tham số khác trên URL. */
function setDeckParam(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('deck', id);
  else url.searchParams.delete('deck');
  if (url.href !== location.href) history.replaceState(null, '', url);
}
