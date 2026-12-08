export function createStackState(cards) {
  let round = [...cards];
  let history = [];
  return {
    get current() { return round[history.length] ?? null; },
    get next() { return round[history.length + 1] ?? null; },
    get total() { return round.length; },
    get completed() { return history.length; },
    get known() { return history.filter(item => item.known).length; },
    get learning() { return history.filter(item => !item.known).length; },
    classify(known) {
      if (!this.current) return;
      history.push({ card: this.current, known });
    },
    undo() { return history.pop() ?? null; },
    restart(learningOnly = false) {
      round = learningOnly ? history.filter(item => !item.known).map(item => item.card) : [...cards];
      history = [];
    },
  };
}
