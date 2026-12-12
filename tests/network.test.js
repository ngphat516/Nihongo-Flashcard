import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findCreatedDeck, matchSavedRows, saveProblem } from '../pages/create/network.js';
import { AuthError, ConflictError, NetworkError, ValidationError } from '../core/models.js';

const card = (id, term, meaning, reading = '', example = '') => ({ id, deckId: 'd1', term, meaning, reading, example });

describe('trang Tạo thẻ: đối chiếu sau lỗi mạng (BE8)', () => {
  test('nhận ra bộ đã tạo trên server mà trang chưa nhận được kết quả', () => {
    const known = new Set(['a']);
    const latest = [{ id: 'a', name: 'N5' }, { id: 'b', name: 'N4' }, { id: 'c', name: 'N5' }];
    assert.equal(findCreatedDeck(latest, known, 'N5')?.id, 'c');
    assert.equal(findCreatedDeck(latest, known, 'N4')?.id, 'b');
  });

  test('không có bộ mới trùng tên thì trả null (request chưa tới server)', () => {
    const latest = [{ id: 'a', name: 'N5' }];
    assert.equal(findCreatedDeck(latest, new Set(['a']), 'N5'), null);
    assert.equal(findCreatedDeck(latest, new Set(), 'N3'), null);
  });

  test('nhiều bộ mới cùng tên thì lấy bộ tạo sau cùng', () => {
    const latest = [{ id: 'x', name: 'N5' }, { id: 'y', name: 'N5' }];
    assert.equal(findCreatedDeck(latest, new Set(), 'N5')?.id, 'y');
  });

  test('ghép dòng chưa lưu với thẻ đã lên server khi đủ 4 trường giống hệt', () => {
    const fresh = [
      { term: '水[みず]', meaning: 'nước', reading: 'みず', example: '' },
      { term: '火', meaning: 'lửa', reading: '', example: '' },
    ];
    const server = [card('c1', '水[みず]', 'nước', 'みず'), card('c9', '木', 'cây')];
    assert.deepEqual(matchSavedRows(fresh, server, new Set()).map((c) => c?.id ?? null), ['c1', null]);
  });

  test('khác một trường thì không ghép', () => {
    const fresh = [{ term: '水', meaning: 'nước', reading: '', example: 'khác' }];
    assert.deepEqual(matchSavedRows(fresh, [card('c1', '水', 'nước')], new Set()), [null]);
  });

  test('thẻ đã gắn với dòng khác hoặc đang chờ xóa thì không ghép lại', () => {
    const fresh = [{ term: '水', meaning: 'nước', reading: '', example: '' }];
    assert.deepEqual(matchSavedRows(fresh, [card('c1', '水', 'nước')], new Set(['c1'])), [null]);
  });

  test('hai dòng giống nhau ghép với hai thẻ khác nhau, mỗi thẻ một lần', () => {
    const row = { term: '水', meaning: 'nước', reading: '', example: '' };
    const server = [card('c1', '水', 'nước'), card('c2', '水', 'nước')];
    assert.deepEqual(matchSavedRows([row, row, row], server, new Set()).map((c) => c?.id ?? null), ['c1', 'c2', null]);
  });

  test('thẻ thiếu trường (bản cũ) coi như chuỗi rỗng', () => {
    const fresh = [{ term: '水', meaning: 'nước', reading: '', example: '' }];
    const server = [{ id: 'c1', term: '水', meaning: 'nước' }];
    assert.equal(matchSavedRows(fresh, server, new Set())[0]?.id, 'c1');
  });

  test('chữ trên thanh Lưu chỉ có với lỗi mạng và hết phiên', () => {
    assert.equal(saveProblem(new NetworkError()), 'Mất kết nối');
    assert.equal(saveProblem(new AuthError()), 'Hết phiên đăng nhập');
    assert.equal(saveProblem(new ConflictError()), '');
    assert.equal(saveProblem(new ValidationError('sai')), '');
    assert.equal(saveProblem(undefined), '');
  });
});
