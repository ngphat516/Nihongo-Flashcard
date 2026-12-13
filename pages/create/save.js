/**
 * Lưu của trang Tạo thẻ (C2, C3) và đối chiếu sau lỗi mạng (BE8).
 *
 * Mọi thay đổi chỉ nằm trên trang tới khi bấm Lưu (hoặc Ctrl+Enter). Lúc lưu, kiểm tra hết các ô trước rồi mới
 * ghi qua repo.js, nên một lượt lưu không dừng giữa chừng vì nhập sai. Thẻ đã lưu bị xóa (bấm thùng rác hoặc xóa
 * trắng cả 4 ô) thì hỏi xác nhận một lần trước khi lưu.
 *
 * Đang lưu thì khóa nút Lưu và ô chọn bộ. Lưu lỗi thì giữ nguyên các dòng; thanh Lưu ghi "Chưa lưu · Mất kết nối"
 * (hoặc "Hết phiên đăng nhập"). Lỗi mạng thì lần lưu sau đối chiếu với server trước (network.js) để không tạo trùng
 * bộ hay thẻ.
 */
import { createCards, createDeck, deleteCard, getCards, getDecks, updateCard, updateDeck } from '../../core/repo.js';
import { $ } from '../../core/dom.js';
import { fieldsOf, hasContent, isRowChanged, snapshot } from './card-rows.js';
import { confirmDialog, setError, showFailure, toast } from './feedback.js';
import { findCreatedDeck, lockControl, matchSavedRows, saveProblem } from './network.js';

/**
 * @param {{ decks: object[], deck: object | null, removedIds: string[], opening: boolean }} state
 *   trạng thái chung của trang (create.js). Lưu đọc và ghi `decks`, `deck`, `removedIds`; `opening` chặn Lưu.
 * @param {{
 *   cards: object,           createCardRows() của các dòng thẻ
 *   deckForm: object,        createDeckForm() của phần bộ thẻ
 *   hideNotice: () => void,  lưu xong thì ẩn lời báo trên trang (VD "Không tìm thấy bộ thẻ này")
 *   refresh: () => void,     vẽ lại số thẻ, xem trước và thanh Lưu
 * }} options
 */
export function createSaver(state, { cards, deckForm, hideNotice, refresh }) {
  const { rows } = cards;
  const form = $('#editor');
  const saveButton = $('#save');
  const select = $('#deck-select');
  let saving = false;
  /** Lần lưu trước lỗi mạng: lần lưu sau đối chiếu với server trước (reconcile). */
  let unsure = false;
  /** Đang tạo bộ mới mà lỗi mạng: tên đã gửi và id các bộ đã biết lúc gửi, để nhận ra bộ đã tạo trên server. */
  let pendingDeck = null;
  /** Chữ ngắn của lần lưu lỗi gần nhất (network.js › saveProblem), hiện cạnh "Chưa lưu" tới khi lưu được. */
  let problem = '';

  async function save() {
    if (saving || state.opening) return;
    const invalid = validate();
    if (invalid.length) {
      invalid[0].focus({ preventScroll: true });
      invalid[0].scrollIntoView({ block: 'center' });
      toast(`Còn ${invalid.length} ô cần sửa.`, true);
      return;
    }

    const filled = rows.filter(hasContent);
    const toDelete = [...state.removedIds, ...rows.filter((row) => row.id && !hasContent(row)).map((row) => row.id)];
    if (
      toDelete.length &&
      !(await confirmDialog({
        title: `Xóa ${toDelete.length} thẻ?`,
        text: 'Các thẻ này và tiến độ học của chúng sẽ bị xóa khỏi bộ. Không hoàn tác được.',
        ok: 'Xóa và lưu',
      }))
    ) {
      return;
    }

    // Đang lưu: khóa nút Lưu và ô chọn bộ; vẫn gõ được, chỗ gõ thêm thành "Chưa lưu" cho lần sau
    saving = true;
    const unlockSave = lockControl(saveButton);
    const unlockSelect = lockControl(select);
    saveButton.textContent = 'Đang lưu…';
    form.setAttribute('aria-busy', 'true');
    const wasNew = !state.deck;
    try {
      if (unsure) await reconcile();
      const values = deckForm.values();
      const fields = { ...values, newPerDay: Number(values.newPerDay) };
      if (!state.deck) {
        pendingDeck = { name: fields.name, knownIds: new Set(state.decks.map((d) => d.id)) };
        state.deck = await createDeck(fields);
        pendingDeck = null;
        state.decks = [...state.decks, state.deck];
        showDeck(); // lỗi ở bước sau thì trang vẫn đang ở bộ vừa tạo (tiêu đề, ?deck=)
      } else if (deckForm.isChanged(state.deck)) {
        state.deck = await updateDeck(state.deck.id, fields);
        state.decks = state.decks.map((d) => (d.id === state.deck.id ? state.deck : d));
      }

      for (const row of filled.filter((r) => r.id && isRowChanged(r))) {
        const card = await updateCard(row.id, fieldsOf(row));
        row.saved = snapshot(card);
      }
      const fresh = filled.filter((row) => !row.id);
      if (fresh.length) {
        const created = await createCards(state.deck.id, fresh.map(fieldsOf));
        created.forEach((card, i) => {
          fresh[i].id = card.id;
          fresh[i].saved = snapshot(card);
          // Dòng bị xóa trong lúc đang lưu: thẻ đã lên server, lần lưu sau xóa nó
          if (!rows.includes(fresh[i])) state.removedIds.push(card.id);
        });
      }
      for (const id of toDelete) await deleteCard(id);
      // Chỉ bỏ id vừa xóa; thẻ bị xóa trong lúc đang lưu vẫn chờ lần lưu sau
      state.removedIds = state.removedIds.filter((id) => !toDelete.includes(id));
      unsure = false;
      problem = '';

      tidyRowsAfterSave();
      showDeck();
      hideNotice();
      toast(wasNew ? 'Đã tạo bộ thẻ' : 'Đã lưu');
    } catch (err) {
      // Lỗi mạng: không biết request cuối đã tới server chưa, lần lưu sau đối chiếu trước (reconcile)
      if (err?.name === 'NetworkError') unsure = true;
      problem = saveProblem(err);
      showFailure(err, err?.name === 'NetworkError' ? 'Chưa lưu xong' : 'Không lưu được');
    } finally {
      saving = false;
      saveButton.textContent = 'Lưu';
      form.removeAttribute('aria-busy');
      unlockSelect();
      unlockSave();
      refresh();
    }
  }

  /** Bộ đang mở vừa tạo hoặc vừa lưu: cập nhật ô chọn bộ, tiêu đề, các link và ?deck=. */
  function showDeck() {
    deckForm.render(state.deck, state.decks);
  }

  /**
   * Lần lưu trước lỗi mạng (xem network.js): đọc lại server, nhận bộ và các thẻ đã lưu mà trang chưa
   * nhận được kết quả, để lần lưu này không tạo trùng. Lỗi mạng ở đây thì lần lưu sau đối chiếu lại.
   */
  async function reconcile() {
    if (!state.deck && pendingDeck) {
      const latest = await getDecks();
      state.deck = findCreatedDeck(latest, pendingDeck.knownIds, pendingDeck.name);
      state.decks = latest;
      pendingDeck = null;
      if (state.deck) showDeck();
    }
    if (!state.deck) return;
    const fresh = rows.filter((row) => hasContent(row) && !row.id);
    if (!fresh.length) return;
    // Thẻ đã gắn với một dòng, hoặc đang chờ xóa, không được ghép với dòng mới
    const taken = new Set([...rows.map((row) => row.id).filter(Boolean), ...state.removedIds]);
    const matches = matchSavedRows(fresh.map(fieldsOf), await getCards(state.deck.id), taken);
    matches.forEach((card, i) => {
      if (!card) return;
      fresh[i].id = card.id;
      fresh[i].saved = snapshot(card);
    });
  }

  /** Kiểm tra mọi ô, báo lỗi dưới từng ô. Trả về các ô sai theo thứ tự trên trang. */
  function validate() {
    const invalid = deckForm.validate();
    const fail = (input, message) => {
      setError(input, message);
      invalid.push(input);
    };
    for (const row of rows) {
      if (!hasContent(row)) continue;
      const { term, meaning } = fieldsOf(row);
      if (!term) fail(row.term, 'Nhập từ.');
      if (!meaning) fail(row.meaning, 'Nhập nghĩa.');
    }
    return invalid;
  }

  /** Sau khi lưu: bỏ các dòng trống (trừ dòng đang gõ) và chừa đúng một dòng trống ở cuối. */
  function tidyRowsAfterSave() {
    const active = document.activeElement;
    const lastBefore = rows.at(-1);
    for (const row of [...rows]) {
      if (!hasContent(row) && !row.el.contains(active)) cards.remove(row);
    }
    if (rows.length && !hasContent(rows.at(-1))) return;
    const blank = cards.add();
    // Vừa lưu từ thẻ cuối (VD bấm Ctrl+Enter) thì đưa con trỏ xuống dòng mới để gõ thẻ tiếp theo
    if (lastBefore?.el.contains(active)) blank.term.focus();
  }

  return {
    save,
    /** Chữ ngắn của lần lưu lỗi gần nhất ('' nếu không có), thanh Lưu ghi cạnh "Chưa lưu". */
    get problem() {
      return problem;
    },
    /** Vừa mở bộ khác: lỗi và việc đối chiếu của lần lưu trước thuộc về bộ cũ, bộ vừa mở đọc thẳng từ server. */
    reset() {
      unsure = false;
      pendingDeck = null;
      problem = '';
    },
    /** Có mạng lại sau một lần lưu lỗi mạng: nhắc bấm Lưu, không tự gửi. */
    remindOnline() {
      if (!unsure || !problem) return;
      problem = '';
      refresh();
      toast('Đã có mạng lại. Bấm Lưu để lưu tiếp.');
    },
  };
}
