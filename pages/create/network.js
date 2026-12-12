/**
 * Trạng thái mạng của trang Tạo thẻ (BE8). Chỉ gặp khi đã đăng nhập (dữ liệu trên server);
 * chế độ khách đọc ghi localStorage nên không có lỗi mạng.
 *
 *   createLoadState   khung #load-state lúc mở trang: "Đang tải bộ thẻ…", hoặc lỗi kèm nút Thử lại
 *   lockControl       khóa nút / ô chọn trong lúc chờ mạng, mở lại thì trả focus
 *   saveProblem       chữ ngắn cạnh số thẻ trên thanh Lưu sau một lần lưu lỗi
 *
 * Đối chiếu sau lỗi mạng: lỗi giữa lúc lưu thì không biết request cuối đã tới server chưa. Tạo bộ
 * (createDeck) và thêm thẻ (createCards) mà gọi lại ngay sẽ nhân đôi, vì repo tạo id mới mỗi lần gọi.
 * Nên lần lưu sau đọc lại server trước và nhận phần đã lưu bằng `findCreatedDeck` và `matchSavedRows`.
 * Sửa bộ, sửa thẻ, xóa thẻ gọi lại an toàn: repo đọc bản mới nhất trước khi ghi, xóa id không còn
 * thì server vẫn trả 204.
 */
import { h } from '../../core/dom.js';

const CARD_FIELDS = ['term', 'meaning', 'reading', 'example'];

/**
 * Bộ đã tạo trên server mà trang chưa nhận được kết quả: không có trong `knownIds` (các bộ trang đã
 * biết lúc gửi) và đúng tên đã gửi. Nhiều bộ khớp thì lấy bộ tạo sau cùng. Không có → null.
 * @param {object[]} latest  getDecks() đọc lại, cũ trước mới sau
 * @param {Set<string>} knownIds
 * @param {string} name
 */
export function findCreatedDeck(latest, knownIds, name) {
  return latest.findLast((deck) => !knownIds.has(deck.id) && deck.name === name) ?? null;
}

/**
 * Ghép dòng thẻ chưa có id với thẻ đã nằm trên server mà trang chưa biết, khi đủ 4 trường giống hệt.
 * Mỗi thẻ server ghép với tối đa một dòng.
 * @param {{ term: string, meaning: string, reading: string, example: string }[]} fresh  fieldsOf() của các dòng chưa lưu
 * @param {object[]} serverCards  thẻ của bộ đọc lại từ server
 * @param {Set<string>} takenIds  id đã gắn với một dòng trên trang
 * @returns {(object|null)[]} thẻ server ứng với từng dòng trong `fresh`; null là dòng đó chưa được lưu
 */
export function matchSavedRows(fresh, serverCards, takenIds) {
  const pool = serverCards.filter((card) => !takenIds.has(card.id));
  return fresh.map((fields) => {
    const i = pool.findIndex((card) => CARD_FIELDS.every((field) => (card[field] ?? '') === fields[field]));
    return i < 0 ? null : pool.splice(i, 1)[0];
  });
}

/** Chữ ngắn cạnh "Chưa lưu" trên thanh Lưu sau một lần lưu lỗi; lỗi khác (nhập sai...) thì không ghi gì. */
export function saveProblem(error) {
  if (error?.name === 'NetworkError') return 'Mất kết nối';
  if (error?.name === 'AuthError') return 'Hết phiên đăng nhập';
  return '';
}

/**
 * Khóa nút hoặc ô chọn trong lúc chờ mạng. Phần tử bị khóa khi đang được focus thì trình duyệt đưa focus
 * về <body>, nên hàm trả về `unlock()`: mở khóa và trả focus lại nếu chưa có gì khác nhận focus.
 * @param {HTMLButtonElement | HTMLSelectElement} control
 */
export function lockControl(control) {
  const focused = document.activeElement === control;
  control.disabled = true;
  return () => {
    control.disabled = false;
    if (focused && (document.activeElement === document.body || !document.activeElement)) {
      control.focus({ preventScroll: true });
    }
  };
}

/**
 * Khung trạng thái lúc mở trang, giống Trang chủ: đang tải (role="status") hoặc lỗi (role="alert")
 * kèm nút "Thử lại". Hết phiên đăng nhập thì nút là "Tải lại trang" (trang mở lại ở chế độ khách).
 * @param {HTMLElement} box
 */
export function createLoadState(box) {
  function show(className, role, ...children) {
    box.className = className;
    box.setAttribute('role', role);
    box.replaceChildren(...children);
    box.hidden = false;
  }

  return {
    loading(message) {
      show('create-load muted', 'status', message);
    },
    /** Hiện lỗi, trả về nút trong khung để người gọi focus khi cần. */
    failed(error, retry) {
      const expired = error?.name === 'AuthError';
      const button = expired
        ? h('button', { type: 'button', class: 'btn', onClick: () => location.reload() }, 'Tải lại trang')
        : h('button', { type: 'button', class: 'btn', onClick: retry }, 'Thử lại');
      show(
        'alert alert-error create-load',
        'alert',
        h('div', {}, h('strong', {}, 'Chưa tải được bộ thẻ.'), h('p', {}, error?.message ?? String(error))),
        button,
      );
      return button;
    },
    done() {
      box.hidden = true;
      box.replaceChildren();
    },
  };
}
