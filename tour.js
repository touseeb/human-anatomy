// Guided tour: every feature, shown on the running app. Starts by itself on the first visit, again with the "?" button.
// A step = what to say (`t`, `b`, `phone`: added on small screens), what to open (`at`, see `set`), what to ring (`el`), `see`: keep the 3D view bright, `end`: show the foot of the card,
// `if`: leave the step out when false. A new feature = a new step here.
const LUNGS = 'lungs/airways', CELLS = 'lungs/alveoli', CARD = 'left-ventricle';
export const STEPS = [
  { t: 'Welcome 👋', b: 'This is a real-size human body in 3D. The tour shows you everything it can do, in about 2 minutes. Stop whenever you like.' },
  { t: 'Turn it, zoom it', b: '<b>Drag</b> to turn the model. <b>Pinch</b> or scroll to zoom. Drag with <b>two fingers</b> (or the right mouse button) to move it sideways. Try it now.',
    phone: 'The buttons fold away while you explore. <b>☰</b> brings them back.', see: true },
  { t: 'Go inside', el: '#crumbs', at: { view: 'heart/inside' }, see: true, b: 'These tabs take you from the whole <b>Body</b> to the organ, and then <b>Inside</b> it. Zooming does the same.' },
  { t: 'Tap any part', el: '#card', at: { view: CARD }, see: true, b: 'Tap a name, a dot or the model itself. The card says what the part does, how it works and what to remember. The tag at the top shows whether it is in the <b>NEET</b> list.' },
  { t: 'Hop to the next part', el: '#c-related, #card .foot', at: { view: CARD }, see: true, end: true, b: 'These buttons open the parts it works with. Found a mistake? You can report it here.' },
  { t: 'Pick an organ', el: '#menu-btn, #menu-pop', at: { pop: 'menu-btn' }, b: 'All organs and systems are in this list. Open one, or look through its parts and diseases first.' },
  { t: 'Search', el: '#find, #find-pop', at: { pop: 'find', type: 'windpipe' }, b: 'Know the name? Type it. Everyday words and Hindi work too: <b>windpipe</b> finds the trachea.' },
  { t: 'Ask by voice', el: '#voice', if: () => !document.getElementById('voice').hidden, b: 'Tap the microphone and say <b>“show me the kidney”</b>, <b>“inside the heart”</b> or <b>“zoom in”</b>. Hindi works too when Hindi names are on. It listens only after you tap.' },
  { t: 'Names in Hindi', el: '#hindi', at: { hindi: true }, see: true, b: '<b>हि</b> changes every name in the model to Hindi. Tap it again for English.' },
  { t: 'Down to the cells', el: '#crumbs', at: { view: CELLS }, see: true, b: 'Many organs have a magnified view. Here: the air sacs of the lungs. Others: the nephron, neuron, villus, muscle fibre and blood cells.' },
  { t: 'Healthy or ill', el: '#cond', at: { view: CELLS, cond: 'emphysema' }, see: true, b: 'Choose a disease and watch the organ change: here the walls of the air sacs break down. Lungs and kidneys have this list.' },
  { t: 'See it working', el: '#breath, #air', at: { view: LUNGS, air: true }, see: true, b: 'Each organ has its own buttons to start and stop its motion: breathing and air flow here, blood flow, nerve impulses, urine, food, hormones or muscle contraction in others.' },
  { t: 'Live graphs', el: '#graph-panel', at: { view: LUNGS, graphs: true }, see: true, b: 'The lungs also have graphs that move with each breath: lung volumes and the oxygen curve.' },
  { t: 'Show more or less', el: '#layers', at: { view: 'lungs/lungs', layers: 'bone' }, see: true, b: 'Put the skeleton, muscles or blood vessels around an organ, or show the organs alone. Muscles also have <b>Isolate</b>, bones have <b>Regions</b> and eyes have <b>Near focus</b>.' },
  { t: 'Quiz', el: '#quiz', b: 'The names disappear and you find 10 parts by tapping the model. Stuck? <b>Show me</b> gives the answer.' },
  { t: 'Exam questions', el: '#questions', b: 'Ten questions with four answers about the organ you have open. Each answer is explained and can be shown in 3D. The ones you miss come first next time.' },
  { t: 'Share it, keep it', b: 'Every part has its own address: copy it from the browser to send a friend the same part. What you have opened also works <b>without internet</b>, and you can add this page to your home screen like an app.' },
  { t: 'You are ready 🎉', el: '#help', b: 'Tap <b>?</b> to see this tour again. Prefer reading? <a href="learn/">All lessons as plain pages</a>. <a href="about.html">Sources and privacy</a>' },
];
const KEY = 'anatomy-tour-done';
const id = i => document.getElementById(i), pressed = i => id(i).getAttribute('aria-pressed') === 'true', press = (i, on) => pressed(i) !== on && id(i).click();

/** app: here() → the address of what is open, open(address), condition(lung disease) */
export function createTour(app) {
  const ring = Object.assign(document.createElement('div'), { className: 'tour-ring', hidden: true });
  const box = document.createElement('div');
  box.className = 'tour-box';
  box.hidden = true;
  box.id = 'tour-box';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'tour-t');
  box.innerHTML = '<div class="tour-bar"><i></i></div><div aria-live="polite"><h3 id="tour-t"></h3><p></p></div><div class="tour-nav"><button class="tour-skip"></button><span></span><button class="tour-back">Back</button><button class="tour-next"></button></div>';
  document.body.append(ring, box);
  const $ = s => box.querySelector(s);
  let steps = STEPS, i = 0, turn = 0, timer = 0, before; // before: what was open when the tour began, once the tour has changed it

  /** Brings the app into the state of a step; whatever a step does not name is as on a first visit */
  async function set({ view = 'heart/heart', hindi = false, air = false, graphs = false, layers = '', cond = 'healthy', pop, type }) {
    const my = ++turn;
    document.body.classList.remove('ui-min');
    for (const b of ['menu-btn', 'find']) if (id(b).getAttribute('aria-expanded') === 'true') id(b).click();
    press('quiz', false);
    if (!id('exam').hidden) id('ex-close').click();
    press('hindi', hindi); press('air', air); press('graphs', graphs);
    if (id('layers').value !== layers) { id('layers').value = layers; id('layers').onchange(); }
    if (view !== app.here()) await app.open(view); // the organ may still have to load
    if (my !== turn) return;
    if (id('cond').value !== cond) app.condition(cond);
    if (pop) id(pop).click();
    if (type) { id('find-in').value = type; id('find-in').oninput(); }
  }
  /** Ring round the step's element(s), box where there is more room (style.css: beside the model on wide screens). Runs all the time: buttons and cards come and go */
  function place() {
    if (document.body.classList.contains('exam-on')) return void (ring.hidden = true); // trying out the questions
    const r = (steps[i].el ? [...document.querySelectorAll(steps[i].el)] : []).map(e => e.getBoundingClientRect()).filter(r => r.width);
    ring.hidden = !r.length;
    if (ring.hidden) return box.classList.remove('top', 'left');
    const left = Math.max(3, Math.min(...r.map(r => r.left)) - 6), top = Math.max(3, Math.min(...r.map(r => r.top)) - 6);
    const right = Math.min(innerWidth - 3, Math.max(...r.map(r => r.right)) + 6), bottom = Math.min(innerHeight - 3, Math.max(...r.map(r => r.bottom)) + 6);
    Object.assign(ring.style, { left: left + 'px', top: top + 'px', width: right - left + 'px', height: bottom - top + 'px' });
    box.classList.toggle('top', top > innerHeight - bottom);
    box.classList.toggle('left', left > innerWidth / 2 && bottom - top > innerHeight / 6); // a tall panel on the right (the card)
  }
  async function show() {
    const s = steps[i], last = i === steps.length - 1;
    $('h3').textContent = s.t;
    $('p').innerHTML = s.b + (s.phone && matchMedia('(max-width: 720px)').matches ? ' ' + s.phone : '');
    $('.tour-bar i').style.width = (i / (steps.length - 1)) * 100 + '%';
    $('.tour-nav span').textContent = i ? `${i + 1} / ${steps.length}` : '';
    $('.tour-skip').textContent = i ? 'Skip' : 'Not now';
    $('.tour-skip').hidden = last;
    $('.tour-back').hidden = !i;
    $('.tour-next').textContent = last ? 'Start exploring' : i ? 'Next' : 'Show me around';
    ring.classList.toggle('see', !!s.see);
    if (i) {
      before ??= { view: app.here(), hindi: pressed('hindi'), air: pressed('air'), graphs: pressed('graphs'), layers: id('layers').value, cond: id('cond').value };
      id('hint').hidden = true; // the tour says it better, and it covers the model on phones
      await set(s.at ?? {});
      if (s !== steps[i] || box.hidden) return;
      id('card').scrollTop = s.end ? 1e5 : 0;
    }
    place();
    $('.tour-next').focus({ preventScroll: true }); // also takes it from the search box, so no keyboard opens on phones
  }
  function end() {
    if (box.hidden) return;
    ring.hidden = box.hidden = true;
    clearInterval(timer);
    try { localStorage.setItem(KEY, '1'); } catch {} // private mode: it will just show again next visit
    if (before) set(before);
    before = undefined;
  }
  const go = d => { if (i + d >= steps.length) return end(); i = Math.max(0, i + d); show(); };
  $('.tour-next').onclick = () => go(1);
  $('.tour-back').onclick = () => go(-1);
  $('.tour-skip').onclick = end;
  addEventListener('keydown', e => {
    if (box.hidden || /INPUT|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight' && i < steps.length - 1) go(1);
    else if (e.key === 'ArrowLeft' && i) go(-1);
  });

  const start = () => {
    document.body.classList.remove('ui-min');
    steps = STEPS.filter(s => !s.if || s.if());
    i = 0; box.hidden = false; show();
    clearInterval(timer); timer = setInterval(place, 200);
  };
  let seen = false;
  try { seen = !!localStorage.getItem(KEY); } catch {}
  return { start, startIfNew: () => seen || start() };
}
