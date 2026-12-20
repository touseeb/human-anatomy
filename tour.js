// First-visit tutorial: a few steps, each pointing at one real UI element. Replay with the "?" button.
const STEPS = [
  { t: 'Welcome 👋', b: 'Explore a real-scale human body in 3D. Try it now: <b>drag</b> to rotate, <b>pinch</b> (or scroll) to zoom, <b>tap</b> any label to learn about it.' },
  { el: '#menu-btn', t: 'Pick an organ', b: 'Tap <b>Organ</b> to switch between Heart, Lungs, Brain, Kidneys, Bones, Muscles and more. You can also search a single structure there.' },
  { el: '#crumbs', t: 'Go deeper', b: 'These buttons zoom you from the whole <b>Body</b> to the organ and then <b>Inside</b>. Zooming with your fingers does the same.' },
  { el: '#hint', t: 'Tap a label', b: 'Names in the 3D view are tappable. A card opens with the function, how it works and NCERT key points. Tap the <b>related</b> chips to hop between parts.' },
  { el: '.tools', t: 'Make it move', b: 'These buttons start or pause animations such as blood flow, breathing and impulses. Each organ has its own.' },
  { t: 'You are ready 🎉', b: 'Tap <b>?</b> in the top bar any time to see this guide again.' },
];
const KEY = 'anatomy-tour-done';

export function createTour() {
  const ring = Object.assign(document.createElement('div'), { className: 'tour-ring', hidden: true });
  const box = document.createElement('div');
  box.className = 'tour-box';
  box.hidden = true;
  box.id = 'tour-box';
  box.setAttribute('role', 'dialog');
  box.innerHTML = '<h3></h3><p></p><div class="tour-nav"><button class="tour-skip">Skip</button><span></span><button class="tour-next"></button></div>';
  document.body.append(ring, box);
  const $ = s => box.querySelector(s);
  let i = 0;

  function show() {
    const s = STEPS[i], target = s.el && document.querySelector(s.el);
    $('h3').textContent = s.t;
    $('p').innerHTML = s.b;
    $('.tour-nav span').textContent = `${i + 1} / ${STEPS.length}`;
    $('.tour-next').textContent = i === STEPS.length - 1 ? 'Start exploring' : 'Next';
    const r = target?.getBoundingClientRect();
    ring.hidden = !r || !r.width;
    if (!ring.hidden) Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    // Box sits on the opposite half of the screen from the highlighted element, so it never covers it
    box.classList.toggle('top', !!r && r.top > innerHeight / 2);
  }
  function end() {
    ring.hidden = box.hidden = true;
    try { localStorage.setItem(KEY, '1'); } catch {} // private mode: it will just show again next visit
  }
  $('.tour-next').onclick = () => (i === STEPS.length - 1 ? end() : (i++, show()));
  $('.tour-skip').onclick = end;
  addEventListener('resize', () => !box.hidden && show());

  const start = () => { document.body.classList.remove('ui-min'); i = 0; box.hidden = false; show(); };
  let seen = false;
  try { seen = !!localStorage.getItem(KEY); } catch {}
  return { start, startIfNew: () => seen || start() };
}
