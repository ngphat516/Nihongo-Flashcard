import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDeckColor } from '../pages/create/deck-form.js';
import { DECK_COLORS } from '../core/models.js';

describe('trang Tạo thẻ: màu chọn sẵn cho bộ mới (C8)', () => {
  test('chưa có bộ nào thì lấy màu đầu tiên', () => {
    assert.equal(nextDeckColor([]), DECK_COLORS[0]);
  });

  test('lấy màu sau màu của bộ cuối, hết danh sách thì quay về đầu', () => {
    assert.equal(nextDeckColor([{ color: 'yellow' }, { color: 'pink' }]), 'peach');
    assert.equal(nextDeckColor([{ color: DECK_COLORS.at(-1) }]), DECK_COLORS[0]);
  });

  test('bộ cuối có màu lạ thì lấy màu đầu tiên', () => {
    assert.equal(nextDeckColor([{ color: 'den' }]), DECK_COLORS[0]);
  });
});
