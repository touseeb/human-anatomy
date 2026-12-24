// Exam questions with four answers (questions.js), ten at a time from the open organ. Missed ones come first next time; that is kept in this browser only.
import { QUESTIONS } from './questions.js';
const ROUND = 10, KEY = 'questions';
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
/** known: { key: 1 right last time, 0 missed }. Missed first, then new ones, then the rest. */
export const pick = (pool, known) => { const rank = q => [0, 2][known[q.key]] ?? 1; return shuffle(pool).sort((a, b) => rank(a) - rank(b)).slice(0, ROUND); };

export function createExam({ organOf, organ, title, open, show, report }) {
  const $ = id => document.getElementById(id), btn = $('questions'), box = $('exam'), head = $('ex-q'), list = $('ex-list'), why = $('ex-why');
  let round = [], at = 0, right = 0, topic = '', known = {};
  try { known = Object(JSON.parse(localStorage.getItem(KEY))); } catch {} // private mode or damaged: start afresh
  const option = (text, onclick) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => onclick(b); list.append(b); return b; };
  const clear = (small, big) => { $('ex-n').textContent = small; head.textContent = big; list.replaceChildren(); why.textContent = ''; box.classList.remove('done'); box.scrollTop = 0; head.focus({ preventScroll: true }); };
  function start(o) {
    topic = o ? title(o) : 'All topics';
    round = pick(o ? QUESTIONS.filter(q => organOf(q.id) === o) : QUESTIONS, known);
    at = right = 0;
    ask();
  }
  function ask() {
    const q = round[at];
    if (!q) return end();
    clear(`${topic} · question ${at + 1} of ${round.length}`, q.q);
    $('ex-next').textContent = at + 1 < round.length ? 'Next' : 'See the score';
    $('ex-report').href = report(q.q, q.id);
    for (const text of shuffle([q.right, ...q.wrong])) option(text, b => {
      if (box.classList.contains('done')) return;
      const ok = text === q.right;
      if (ok) right++;
      known[q.key] = +ok;
      try { localStorage.setItem(KEY, JSON.stringify(known)); } catch {}
      for (const x of list.children) { x.className = x.textContent === q.right ? 'yes' : x === b ? 'no' : ''; x.setAttribute('aria-disabled', 'true'); }
      why.textContent = `${ok ? 'Right.' : `The answer is: ${q.right}.`} ${q.why}`;
      box.classList.add('done');
      $('ex-next').scrollIntoView({ block: 'nearest' });
    });
  }
  function end() {
    const missed = round.length - right, o = organ();
    clear(topic, `${right} of ${round.length} right`);
    why.textContent = missed ? `The ${missed === 1 ? 'one' : missed} you missed will come first next time.` : 'All right. Well done!';
    option(`More questions: ${title(o)}`, () => start(o));
    option('Questions from all topics', () => start());
  }
  function close() { box.hidden = true; document.body.classList.remove('exam-on'); btn.focus({ preventScroll: true }); }
  btn.onclick = () => { open(); box.hidden = false; document.body.classList.add('exam-on'); start(organ()); };
  $('ex-close').onclick = close;
  $('ex-next').onclick = () => { at++; ask(); };
  $('ex-show').onclick = () => show(round[at].id);
  box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
}
