/** ALBUM — trạng thái tải, hộp thoại và thông báo. */
import { $, h } from '../../core/dom.js';

function reloadButton() {
  return h('button', { type: 'button', class: 'btn', onClick: () => location.reload() }, 'Tải lại trang');
}

export function showLoadError(container, error, retry) {
  const button = !retry || error.name === 'AuthError'
    ? reloadButton()
    : h('button', { type: 'button', class: 'btn', onClick: retry }, 'Thử lại');
  container.replaceChildren(h('div', { class: 'alert alert-error row album-error', role: 'alert' },
    h('span', {}, error.message), button));
  return button;
}

/** Giữ hộp xác nhận mở tới khi hành động hoàn tất. Hủy trả về null. */
export function confirmAction({ title, text, okLabel, action, pending = 'Đang xóa…' }) {
  const dialog = $('#confirm-dialog');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  $('#confirm-ok').textContent = okLabel;
  return openForm(dialog, { save: action, pending });
}

/** Lỗi sau khi gửi: có thể sửa và lưu lại bản nháp, nhưng tránh lặp thao tác xóa / đặt lại. */
function showFormError(err, error, submitButton, fields, confirming) {
  const uncertain = err.name === 'NetworkError';
  error.textContent = err.message;
  if (uncertain) error.textContent += confirming
    ? ' Chưa rõ kết quả. Tải lại trang để kiểm tra.'
    : ' Thay đổi có thể đã được lưu.';
  error.hidden = false;
  error.scrollIntoView({ block: 'nearest' });
  if (['ConflictError', 'NotFoundError', 'AuthError'].includes(err.name) || (uncertain && confirming)) {
    const reload = reloadButton();
    submitButton.replaceWith(reload);
    reload.focus();
    return true;
  }
  const empty = err.name === 'ValidationError' ? fields.filter((field) => !field.value.trim()) : [];
  empty.forEach((field) => field.setAttribute('aria-invalid', 'true'));
  if (empty.length) empty[0].focus();
  else submitButton.focus({ preventScroll: true });
  return false;
}

/** Bấm Lưu hoặc xác nhận → trả kết quả đã lưu. Khi lỗi giữ nguyên dữ liệu đang nhập. */
export function openForm(dialog, { values, save, pending = 'Đang lưu…' }) {
  const form = $('form', dialog);
  const confirming = dialog.id === 'confirm-dialog';
  const submitButton = $(confirming ? '#confirm-ok' : '[type="submit"]', form);
  const label = submitButton.textContent;
  const fields = [...form.querySelectorAll('[aria-required="true"]')];
  const clearInvalid = () => fields.forEach((field) => field.removeAttribute('aria-invalid'));
  clearInvalid();
  for (const [name, value] of Object.entries(values ?? {})) form.elements[name].value = value;

  const actions = $('.dialog-actions', form);
  const error = $('.alert-error', form) ?? h('p', { class: 'alert alert-error', role: 'alert' });
  error.classList.add('album-form-error');
  error.hidden = true;
  actions.before(error);
  const status = h('span', { class: 'visually-hidden', role: 'status' });
  dialog.append(status);
  $('.album-toast')?.remove();
  dialog.returnValue = '';
  dialog.showModal();

  return new Promise((resolve) => {
    const listeners = new AbortController();
    const { signal } = listeners;
    let result = null;
    let busy = false;
    let needsReload = false;

    function setBusy(on) {
      busy = on;
      // Trình duyệt có thể ép đóng dialog khi người dùng nhấn Esc liên tiếp.
      if (on) dialog.setAttribute('closedby', 'none');
      else dialog.removeAttribute('closedby');
      form.setAttribute('aria-busy', String(on));
      for (const control of form.elements) control.disabled = on;
      submitButton.textContent = on ? pending : label;
      status.textContent = on ? pending : '';
      if (on) actions.scrollIntoView({ block: 'nearest' });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy || needsReload || !dialog.open) return;
      if (confirming && event.submitter !== submitButton) return;
      clearInvalid();
      error.hidden = true;
      // Đọc trước khi khóa: FormData bỏ qua các ô bị disabled.
      const data = Object.fromEntries(new FormData(form));
      setBusy(true);
      try {
        result = (await save(data)) ?? true; // deleteCard và deleteDeck không trả bản ghi.
      } catch (err) {
        setBusy(false);
        needsReload = showFormError(err, error, submitButton, fields, confirming);
        return;
      }
      dialog.close();
      setBusy(false);
    }, { signal });

    $('[value="cancel"]', form).addEventListener('click', (event) => {
      event.preventDefault();
      if (!busy) dialog.close();
    }, { signal });
    dialog.addEventListener('cancel', (event) => {
      if (busy) event.preventDefault();
    }, { signal });
    document.addEventListener('keydown', (event) => {
      if (busy && event.key === 'Escape') event.preventDefault();
    }, { signal });
    form.addEventListener('keydown', (event) => {
      if (!confirming && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        if (!busy && !needsReload) form.requestSubmit();
      }
    }, { signal });
    dialog.addEventListener('close', () => {
      listeners.abort();
      status.remove();
      if (needsReload) {
        // Đóng bằng Esc hoặc Hủy cũng không cho phép ghi từ dữ liệu đã cũ.
        const detail = $('#detail-view');
        const box = h('div');
        detail.replaceChildren($('.back-link', detail), box);
        showLoadError(box, { message: error.textContent }).focus();
      }
      resolve(result);
    }, { once: true });
  });
}

export function toast(message) {
  const el = h('div', { class: 'toast album-toast', role: 'status' }, message);
  document.body.append(el);
  el.addEventListener('animationend', () => el.remove());
}
