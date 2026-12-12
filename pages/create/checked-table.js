/**
 * Bảng xem trước thẻ sẽ thêm, dùng chung cho Dán nhiều thẻ / Nhập file (create.js) và Tạo từ PDF bằng AI (ai.js).
 * Mỗi dòng là kết quả checkRows() của paste.js kèm `selected`: ô chọn, từ (có furigana), nghĩa, cách đọc, ví dụ,
 * lời nhắc lỗi / trùng / thiếu cách đọc. Dựng bằng h(), không dùng innerHTML.
 */
import { h } from '../../core/dom.js';
import { renderFurigana } from '../../core/furigana.js';

/**
 * Vẽ lại các dòng vào `tbody`. Bấm ô chọn thì đổi `item.selected`, tô lại dòng đó rồi gọi `onChange()`
 * (chỉ cần cập nhật tóm tắt; không vẽ lại bảng để ô chọn giữ focus khi dùng bàn phím).
 * @param {HTMLElement} tbody
 * @param {Array<import('./paste.js').CheckedRow & { selected: boolean }>} items
 * @param {() => void} onChange
 */
export function renderCheckedRows(tbody, items, onChange) {
  tbody.replaceChildren(...items.map((item) => {
    const { card, error, duplicate, noReading } = item;
    const message = error || duplicate;
    return h('tr', { class: error ? 'is-error' : item.selected ? '' : 'is-off' },
      h('td', {}, h('input', {
        type: 'checkbox',
        checked: item.selected,
        disabled: Boolean(error),
        'aria-label': `Thêm dòng ${item.line}`,
        onchange: (event) => {
          item.selected = event.target.checked;
          event.target.closest('tr').classList.toggle('is-off', !item.selected);
          onChange();
        },
      })),
      h('td', { class: 'create-paste-line' }, item.line),
      h('td', {},
        card.term ? renderFurigana(card.term) : null,
        message && h('span', { class: error ? 'create-paste-error' : 'create-paste-note' }, message),
        noReading.length > 0 && h('span', { class: 'create-paste-note' },
          'Chưa có cách đọc: ', h('span', { lang: 'ja' }, noReading.join('、')))),
      h('td', {}, card.meaning),
      h('td', { lang: 'ja' }, card.reading),
      h('td', {}, card.example ? renderFurigana(card.example) : null),
    );
  }));
}

/**
 * Dòng tóm tắt dưới tiêu đề hộp thoại, VD "12 dòng, sẽ thêm 10 thẻ · 2 dòng trùng từ".
 * @param {string} unit  'dòng' (dán, nhập file) hoặc 'thẻ' (AI)
 * @returns {{ picked: number, summary: string }}
 */
export function summarizeRows(items, unit = 'dòng') {
  const picked = items.filter((item) => item.selected).length;
  const errors = items.filter((item) => item.error).length;
  const duplicates = items.filter((item) => item.duplicate).length;
  const noReading = items.filter((item) => item.noReading.length).length;
  const summary = items.length
    ? [
        `${items.length} ${unit}, sẽ thêm ${picked} thẻ`,
        errors && `${errors} ${unit} lỗi không thêm được`,
        duplicates && `${duplicates} ${unit} trùng từ`,
        noReading && `${noReading} ${unit} có kanji chưa có cách đọc`,
      ].filter(Boolean).join(' · ')
    : '';
  return { picked, summary };
}
