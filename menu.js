// Organ menu: one button that opens Organ → structures (grouped by kind) → preview of what that structure does.
// Same path as the 3D view and the card ("Heart › Chamber › Left ventricle"), so the hierarchy is easy to memorise.
export const NAMES = {
  tissues: ['Animal tissues', 'Structural organisation'],
  nerves: ['Nerves (PNS)', 'Neural control'],
  ear: ['Ear', 'Sensory reception'],
  lymph: ['Lymphatic system', 'Body fluids & immunity'],
  eyes: ['Eyes', 'Sensory reception'],
  reproductive: ['Reproductive system', 'Reproduction'],
  heart: ['Heart', 'Body fluids & circulation'], lungs: ['Lungs', 'Breathing & gas exchange'], brain: ['Brain & spinal cord', 'Neural control'],
  kidney: ['Kidneys', 'Excretion'], bone: ['Bones & muscle', 'Locomotion & movement'], endo: ['Endocrine glands', 'Chemical coordination'], muscle: ['Muscular system', 'Locomotion & movement'], digestive: ['Digestive system', 'Digestion & absorption'], vessel: ['Blood vessels', 'Body fluids & circulation'],
};

const h = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
const cssKind = k => `k-${k.toLowerCase().replace(/ /g, '-')}`;

export function createMenu({ ORGANS, ALL, byId, onOrgan, onBody, onSelect }) {
  const root = document.getElementById('menu'), btn = document.getElementById('menu-btn'), pop = document.getElementById('menu-pop');
  const cur = document.getElementById('menu-cur'), orgs = document.getElementById('organs'), subs = document.getElementById('m-subs'), prev = document.getElementById('m-prev');
  const touch = () => matchMedia('(hover: none), (max-width: 720px)').matches; // no hover: structures are browsed step by step via each organ's Parts button
  let current = 'heart', shownOrgan = null, step = 0;
  const setStep = n => (pop.dataset.step = step = n);
  const levelName = s => (s.levels.length ? ORGANS[s.organ].crumbs[ORGANS[s.organ].tabs?.[s.levels[0]] ?? s.levels[0]] : 'Notes'); // where to zoom to see it

  // ---- column 1: organs ----
  const body = h('button', 'm-item m-body');
  body.append(h('b', '', 'Body'), h('small', '', 'Whole body, 170 cm, real scale'));
  body.onmouseenter = body.onfocus = () => showBody();
  body.onclick = () => { onBody(); close(); };
  const li = el => { const l = document.createElement('li'); l.append(el); return l; };
  orgs.replaceChildren(li(body), ...Object.keys(ORGANS).map(o => {
    const n = ALL.filter(s => s.organ === o).length, b = h('button', 'm-item');
    b.dataset.organ = o;
    b.append(h('b', '', NAMES[o][0]), h('small', '', `${NAMES[o][1]} · ${n} parts`), h('i', 'm-chev', '›'));
    b.onmouseenter = b.onfocus = () => !touch() && showSubs(o);
    b.onclick = () => (onOrgan(o), close()); // tap an organ = open it; on touch the "Parts" button lists its structures
    const more = h('button', 'm-more', 'Parts ›');
    more.setAttribute('aria-label', `Browse parts of ${NAMES[o][0]}`);
    more.onclick = () => (showSubs(o), setStep(1));
    const l = li(b);
    l.append(more);
    return l;
  }), li(Object.assign(h('a', 'm-about', 'Credits and privacy'), { href: 'about.html' })));

  // ---- column 2: structures of the hovered organ, grouped by kind ----
  function showBody() {
    shownOrgan = null;
    orgs.querySelectorAll('.m-item').forEach(b => b.classList.toggle('hot', b === body));
    subs.replaceChildren(h('p', 'm-empty', 'Zoom all the way out to see every system in place. Then pick an organ.'));
    prev.replaceChildren(h('p', 'm-empty', 'Tip: each structure below an organ shows where it sits and what it does.'));
  }
  function showSubs(o) {
    if (shownOrgan === o) return;
    shownOrgan = o;
    orgs.querySelectorAll('.m-item').forEach(b => b.classList.toggle('hot', b.dataset.organ === o));
    const head = h('div', 'm-head'), back = h('button', 'm-back', '‹ Organs'), open = h('button', 'm-open', `Open ${NAMES[o][0]} ›`);
    back.onclick = () => setStep(0);
    open.onclick = () => { onOrgan(o); close(); };
    head.append(back, h('b', '', NAMES[o][0]), open);
    const groups = new Map();
    for (const s of ALL.filter(s => s.organ === o)) (groups.get(s.kind) ?? groups.set(s.kind, []).get(s.kind)).push(s);
    const list = h('div', 'm-list');
    for (const [kind, items] of groups) {
      const g = h('section', `m-group ${cssKind(kind)}`);
      g.append(h('h4', '', `${kind} · ${items.length}`));
      for (const s of items) {
        const b = h('button', 'm-sub');
        b.dataset.id = s.id;
        b.append(h('span', '', s.short ?? s.name));
        b.onmouseenter = b.onfocus = () => !touch() && showPreview(s.id);
        b.onclick = () => (touch() ? (showPreview(s.id), setStep(2)) : (onSelect(s.id), close()));
        g.append(b);
      }
      list.append(g);
    }
    subs.replaceChildren(head, list);
    prev.replaceChildren(h('p', 'm-empty', `Point at a structure of the ${NAMES[o][0].toLowerCase()} to see what it does.`));
  }

  // ---- column 3: preview ----
  function showPreview(id) {
    const s = byId[id];
    subs.querySelectorAll('.m-sub').forEach(b => b.classList.toggle('hot', b.dataset.id === id));
    const trail = h('p', 'm-trail');
    trail.append(...[NAMES[s.organ][0], s.kind, levelName(s)].flatMap((t, i) => [i ? h('i', '', '›') : '', h('span', '', t)]).filter(Boolean));
    const back = h('button', 'm-back', '‹ Structures'), open = h('button', 'm-go', 'Show in 3D ›');
    back.onclick = () => setStep(1);
    open.onclick = () => { onSelect(id); close(); };
    const rel = h('div', 'm-rel');
    for (const r of (s.related ?? []).slice(0, 6)) {
      const b = h('button', '', byId[r].short ?? byId[r].name);
      b.onmouseenter = b.onfocus = () => !touch() && showPreview(r);
      b.onclick = () => showPreview(r);
      rel.append(b);
    }
    prev.replaceChildren(back, trail, h('h3', '', s.name), s.specs ? h('p', 'm-specs', s.specs) : '', h('h5', '', 'Function'), h('p', '', s.func),
      ...(rel.children.length ? [h('h5', '', 'Linked to'), rel] : []), open);
  }

  // ---- open / close ----
  function open() {
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    shownOrgan = null;
    showSubs(current);
    setStep(0);
  }
  function close() {
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  }
  btn.onclick = () => (pop.hidden ? open() : close());
  addEventListener('pointerdown', e => !pop.hidden && !root.contains(e.target) && close());
  addEventListener('keydown', e => e.key === 'Escape' && !pop.hidden && close());

  return { setCurrent(o) { current = o; cur.textContent = NAMES[o][0]; orgs.querySelectorAll('.m-item[data-organ]').forEach(b => b.classList.toggle('active', b.dataset.organ === o)); } };
}
