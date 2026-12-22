// Quiz: names are hidden, the learner taps the part that is asked for. Questions come from the labels of the open view.
const ROUNDS = 10;
export function createQuiz({ candidates, name, openView, show }) {
  const btn = document.getElementById('quiz'), bar = document.getElementById('quiz-bar'), ask = document.getElementById('quiz-ask'), note = document.getElementById('quiz-note');
  let on = false, want = null, n = 0, right = 0, tries = 0, used = [], timer = 0;
  function next() {
    const left = candidates().filter(id => !used.includes(id));
    if (n === ROUNDS || !left.length) {
      want = null;
      ask.textContent = n ? `Score: ${right} of ${n}` : 'Nothing to ask in this view';
      note.textContent = n ? (right === n ? 'All right on the first try!' : 'Right on the first try. Press Quiz to end, or open another view.') : 'Open another view first.';
      return;
    }
    want = left[Math.floor(Math.random() * left.length)];
    used.push(want);
    n++;
    tries = 0;
    ask.textContent = `Tap: ${name(want)}`;
    note.textContent = `Question ${n} · ${right} right`;
  }
  function stop() { on = false; want = null; clearTimeout(timer); document.body.classList.remove('quiz'); bar.hidden = true; btn.setAttribute('aria-pressed', 'false'); }
  function start() {
    on = true; n = right = 0; used = [];
    document.body.classList.add('quiz');
    bar.hidden = false;
    btn.setAttribute('aria-pressed', 'true');
    ask.textContent = 'Get ready…';
    note.textContent = '';
    timer = setTimeout(next, openView() ? 1800 : 50); // after the flight into the organ
  }
  btn.onclick = () => (on ? stop() : start());
  document.getElementById('quiz-show').onclick = () => { if (!want) return; const id = want; want = null; show(id); note.textContent = `${name(id)} is shown now`; timer = setTimeout(next, 3500); };
  return {
    stop: () => on && stop(),
    restart: () => { if (on) { stop(); start(); } },
    /** A tap on the model. True: the quiz used it. */
    answer(id) {
      if (!on) return false;
      if (!want) return true;
      if (id === want || name(id) === name(want)) {
        if (!tries) right++;
        want = null;
        note.textContent = tries ? 'Yes, that is it' : 'Right!';
        timer = setTimeout(next, 1200);
      } else { tries++; note.textContent = `No, that is: ${name(id)}`; }
      return true;
    },
  };
}
