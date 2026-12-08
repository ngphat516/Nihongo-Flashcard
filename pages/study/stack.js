import { $, h } from '../../core/dom.js';
import { renderFurigana } from '../../core/furigana.js';
import { getCards, getDeck } from '../../core/repo.js';
import { createStudyFeedback } from './feedback.js';
import { createStackState } from './stack-state.js';
import { bindStackGesture } from './stack-gesture.js';

let opening = false;

export async function openQuickStack(deckId) {
  if (opening) return;
  opening = true;
  const feedback = createStudyFeedback();
  feedback.loading('Đang tải thẻ ôn nhanh…');
  try {
    const deck = await getDeck(deckId);
    if (!deck) throw new Error('Không tìm thấy bộ thẻ.');
    const cards = (await getCards(deckId)).map(card => ({ ...card, definition: card.meaning }));
    mountStack(deck, cards);
    feedback.settled();
  } catch (error) {
    feedback.failed(error, () => openQuickStack(deckId));
  } finally {
    opening = false;
  }
}

function face(card, back = false, contentId = null) {
  return h('span', { class: `flashcard-face flashcard-${back ? 'back' : 'front'}`,
    'aria-hidden': back ? 'true' : 'false' },
  h('span', { class: 'study-stack-label' }, back ? 'Định nghĩa' : 'Thuật ngữ'),
  h('span', { class: 'study-stack-content', id: contentId, lang: back ? 'vi' : 'ja' },
    back ? card.definition : renderFurigana(card.term),
    back && card.reading && h('span', { class: 'study-stack-reading', lang: 'ja' }, card.reading),
    back && card.example && h('span', { class: 'study-stack-example', lang: 'ja' }, renderFurigana(card.example))),
  h('span', { class: 'study-stack-label', id: contentId && `${contentId}-hint` }, 'Chạm để lật thẻ'));
}

function mountStack(deck, cards) {
  const picker = $('#deck-picker');
  const returnFocus = document.activeElement;
  const state = createStackState(cards);
  let busy = false;
  let closed = false;
  let card;
  let preview;
  let disposeGesture;
  let animation;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = h('section', { class: `study-stack cover-${deck.color}`, 'aria-label': 'Ôn nhanh bằng chồng thẻ' });
  const heading = h('h1', { class: 'page-title' }, deck.name);
  const close = h('button', { class: 'btn', type: 'button', onClick: () => {
    closed = true;
    disposeGesture?.();
    animation?.cancel();
    root.remove();
    picker.hidden = false;
    if (returnFocus?.isConnected) returnFocus.focus();
  } }, 'Thoát');
  const position = h('span', { class: 'study-stack-position' });
  const progress = h('progress', { class: 'study-stack-progress', 'aria-label': 'Số thẻ đã phân loại' });
  const learning = h('strong');
  const known = h('strong');
  const counts = h('div', { class: 'study-stack-counts', 'aria-live': 'polite' },
    h('span', { class: 'study-stack-learning' }, 'Đang học ', learning),
    h('span', { class: 'study-stack-known' }, 'Đã biết ', known));
  const board = h('div', { class: 'study-stack-board' });
  const undo = h('button', { class: 'btn btn-ghost', type: 'button', onClick: undoLast }, 'Hoàn tác');
  const again = h('button', { class: 'btn study-stack-learning', type: 'button', onClick: () => classify(false) }, '← Đang học');
  const good = h('button', { class: 'btn study-stack-known', type: 'button', onClick: () => classify(true) }, 'Đã biết →');
  const actions = h('div', { class: 'study-stack-actions', role: 'group', 'aria-label': 'Phân loại thẻ' }, again, good);
  root.append(h('header', { class: 'study-stack-header' }, heading, close),
    h('p', { class: 'muted study-stack-caption' }, 'Ôn nhanh · Không thay đổi lịch ôn SM-2'),
    h('div', { class: 'study-stack-tools' }, position, undo), progress, counts, board, actions,
    h('p', { class: 'muted study-stack-caption' }, 'Vuốt trái: đang học · Vuốt phải: đã biết'));
  picker.hidden = true;
  $('main').append(root);

  function updateControls() {
    again.disabled = good.disabled = busy || !state.current;
    undo.disabled = busy || !state.completed;
    if (card) card.disabled = busy;
    root.setAttribute('aria-busy', String(busy));
  }

  function flip() {
    if (busy || !card) return;
    const flipped = card.classList.toggle('is-flipped');
    card.setAttribute('aria-labelledby', flipped ? 'study-stack-definition' : 'study-stack-term');
    card.setAttribute('aria-describedby', flipped ? 'study-stack-definition-hint' : 'study-stack-term-hint');
    card.querySelector('.flashcard-front').setAttribute('aria-hidden', String(flipped));
    card.querySelector('.flashcard-back').setAttribute('aria-hidden', String(!flipped));
  }

  function render() {
    disposeGesture?.();
    card = null;
    position.textContent = `${Math.min(state.completed + 1, state.total)} / ${state.total}`;
    progress.max = Math.max(1, state.total);
    progress.value = state.completed;
    learning.textContent = state.learning;
    known.textContent = state.known;
    actions.hidden = !state.current;
    board.replaceChildren();
    if (!state.current) {
      const title = h('h2', { class: 'empty-title', tabindex: '-1' }, state.total ? 'Xong rồi!' : 'Bộ này chưa có thẻ nào');
      const repeat = h('button', { class: 'btn', type: 'button', onClick: () => restart(true) }, 'Ôn lại thẻ đang học');
      repeat.disabled = state.learning === 0;
      board.append(h('div', { class: 'panel study-stack-summary' }, title,
        h('p', {}, `${state.learning} thẻ đang học · ${state.known} thẻ đã biết`),
        repeat,
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => restart() }, 'Học lại từ đầu')));
      title.focus({ preventScroll: true });
      updateControls();
      return;
    }
    preview = h('div', { class: 'study-stack-preview', 'aria-hidden': 'true' }, state.next ? face(state.next) : null);
    preview.hidden = !state.next;
    const badge = h('span', { class: 'study-stack-choice', 'aria-hidden': 'true' });
    card = h('button', { class: 'flashcard study-stack-card', type: 'button',
      'aria-labelledby': 'study-stack-term', 'aria-describedby': 'study-stack-term-hint' },
      h('span', { class: 'flashcard-inner' }, face(state.current, false, 'study-stack-term'),
        face(state.current, true, 'study-stack-definition')), badge);
    board.append(preview, card);
    disposeGesture = bindStackGesture(card, preview, badge, { classify, flip, isLocked: () => busy || closed });
    updateControls();
    if (!busy) card.focus({ preventScroll: true });
  }

  async function classify(isKnown, offset = { x: 0, y: 0, rotation: 0 }) {
    if (busy || closed || !state.current) return;
    busy = true;
    disposeGesture?.();
    updateControls();
    const direction = isKnown ? 1 : -1;
    const endX = direction * (innerWidth + card.getBoundingClientRect().width);
    preview.animate([{ transform: getComputedStyle(preview).transform }, { transform: 'none' }],
      { duration: reduced() ? 0 : 200, fill: 'forwards' });
    animation = card.animate([
      { transform: `translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${offset.rotation}deg)`, opacity: 1 },
      { transform: `translate3d(${endX}px, ${offset.y}px, 0) rotate(${direction * 10}deg)`, opacity: 0 },
    ], { duration: reduced() ? 0 : 220, easing: 'ease-in', fill: 'forwards' });
    await animation.finished.catch(() => {});
    if (closed) return;
    state.classify(isKnown);
    busy = false;
    render();
  }

  async function undoLast() {
    if (busy || !state.completed) return;
    busy = true;
    const previous = state.undo();
    render();
    animation = card.animate([
      { transform: `translateX(${(previous.known ? 1 : -1) * innerWidth}px) rotate(${previous.known ? 8 : -8}deg)`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: reduced() ? 0 : 260, easing: 'ease-out' });
    await animation.finished.catch(() => {});
    if (closed) return;
    busy = false;
    updateControls();
    card.focus({ preventScroll: true });
  }

  function restart(learningOnly = false) {
    if (busy) return;
    state.restart(learningOnly);
    render();
  }

  root.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      classify(event.key === 'ArrowRight');
    } else if (event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undoLast();
    } else if (event.key === ' ' && event.target === card) {
      event.preventDefault();
      flip();
    }
  });
  render();
}
