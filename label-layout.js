import * as THREE from 'three';

// Keeps the label texts readable: a text that would cover another one, one of the app's panels or the screen edge
// slides away from its dot, joined to it by a thin line. A text with no free place left is hidden, its dot stays.
const SPOTS = [];
for (const dy of [0, 15, 30, 45, 60, 80, 100, 125, 150]) for (const s of dy ? [-1, 1] : [1]) for (const flip of [0, 1]) for (const out of [0, 34, 80])
  SPOTS.push({ dy: dy * s, flip, out, cost: dy + flip * 14 + out * 0.7 });
SPOTS.sort((a, b) => a.cost - b.cost);
const hits = (x, y, w, h, b) => x < b.x + b.w && b.x < x + w && y < b.y + b.h && b.y < y + h;
const PANELS = '.bar, #crumbs, #card, #graph-panel, .legend, #phase, .hud button, .hud select, #hint';

export function createLabelLayout(camera) {
  const p = new THREE.Vector3();
  let frame = 0, panels = [];
  return function layout(labels, selected) {
    if (frame++ % 3) return;
    const W = innerWidth, H = innerHeight;
    if (frame % 30 === 1) panels = [...document.querySelectorAll(PANELS)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height).map(r => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
    const shown = [];
    for (const L of labels) {
      if (!L.obj.visible) { L.spot = null; continue; }
      p.setFromMatrixPosition(L.obj.matrixWorld).project(camera);
      L.x = (p.x + 1) / 2 * W; L.y = (1 - p.y) / 2 * H;
      const slack = L.cap ? 90 : 4;
      if (p.z > 1 || L.x < -slack || L.x > W + slack || L.y < -slack || L.y > H + slack) { L.el.classList.add('crowded'); L.spot = null; continue; } // its dot left the screen
      L.w ||= L.text.offsetWidth; L.h ||= L.text.offsetHeight;
      if (L.w) shown.push(L);
    }
    // The lesson's first parts get names (phone: 12, one each), the other dots get theirs on zooming in
    const phone = W <= 720, most = phone ? 12 : 30, named = new Set([selected]);
    for (const L of shown) {
      L.mute = !!L.s.id && L.s.id !== selected && (named.has(L.s.id) ? phone : named.size > most || (phone && panels.some(o => hits(L.x, L.y, 1, 1, o))));
      if (L.s.id && !L.mute) named.add(L.s.id);
    }
    const rank = L => (L.s.id && L.s.id === selected ? 0 : L.cap ? 1 : L.s.id ? 2 : 3);
    shown.sort((a, b) => rank(a) - rank(b) || a.y - b.y);
    const boxes = [], dots = shown.filter(L => L.s.id).map(L => ({ x: L.x - 4, y: L.y - 4, w: 8, h: 8, L }));
    for (const L of shown) {
      const box = s => {
        const left = L.left !== !!s.flip, x = L.cap ? L.x - L.w / 2 : left ? L.x - 10 - s.out - L.w : L.x + (L.s.id ? 10 : 0) + s.out;
        return { x: Math.min(Math.max(x, 6), Math.max(6, W - L.w - 6)), y: Math.min(Math.max(L.y - L.h / 2 + s.dy, 6), H - L.h - 6), w: L.w, h: L.h };
      };
      const free = (b, strict) => !boxes.some(o => hits(b.x - 2, b.y, b.w + 4, b.h, o)) && !panels.some(o => hits(b.x, b.y, b.w, b.h, o)) && !(strict && dots.some(o => hits(b.x, b.y, b.w, b.h, o)));
      let spot = L.mute ? undefined : SPOTS.find(s => free(box(s), true)) ?? SPOTS.find(s => free(box(s)));
      if (L.spot && spot && L.spot !== spot && L.spot.cost < spot.cost + 24 && free(box(L.spot), true)) spot = L.spot; // no jumping while the view turns
      L.spot = spot;
      L.el.classList.toggle('crowded', !spot);
      if (!spot) continue;
      const b = box(spot);
      boxes.push(b);
      const x = b.x - L.x, y = b.y - L.y;
      L.text.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (L.line) {
        const ex = x > 0 ? x - 2 : x + b.w < 0 ? x + b.w + 2 : Math.min(Math.max(0, x), x + b.w), ey = y > 0 ? y : y + b.h < 0 ? y + b.h : y + b.h / 2, len = Math.hypot(ex, ey);
        L.line.style.cssText = len > 14 ? `width:${len.toFixed(1)}px;transform:rotate(${Math.atan2(ey, ex).toFixed(3)}rad)` : 'width:0';
      }
    }
  };
}
