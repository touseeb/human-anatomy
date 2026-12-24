// Great vessels of the heart with their ends joined to the body's vessels → assets/heart-joins.glb (heart-local cm).
// Run from the project root: node tools/atlas/heart-joins.mjs
// Sources already on disk: heart_organui.glb and heart-vessels-bp3d.glb (BodyParts3D, CC BY 4.0), organs.glb (Z-Anatomy, CC BY-SA 4.0),
// vessels.glb (BodyParts3D, CC BY 4.0). Everything below is measured and computed in scene cm; only the file is heart-local.
import { THREE, read, weld, merge, move, write } from './lib.mjs';

const HEART_SCALE = 0.91, N = 24;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const I = new THREE.Matrix4(), LOCAL = new THREE.Matrix4().makeScale(1 / HEART_SCALE, 1 / HEART_SCALE, 1 / HEART_SCALE);
const organ = await read('assets/heart_organui.glb', new THREE.Matrix4().makeScale(5.4 * HEART_SCALE, 5.4 * HEART_SCALE, 5.4 * HEART_SCALE));
const bp3d = await read('tools/atlas/src/heart-vessels-bp3d.glb', new THREE.Matrix4().makeScale(HEART_SCALE, HEART_SCALE, HEART_SCALE));
const zan = await read('assets/organs.glb', I), ves = await read('assets/vessels.glb', I);
const get = (list, name) => { const m = list.find(o => o.name === name || o.name.endsWith('|' + name)); if (!m) throw new Error('missing mesh ' + name); return m; };
const P = (m, i) => V().fromArray(m.pos, i * 3);
const mean = ps => ps.reduce((s, p) => s.add(p), V()).divideScalar(ps.length);

// cross-sections of a mesh by the plane p[axis] = at: [{ c, r }]
function slice(m, at, axis = 1) {
  const w = weld(m, 0.003), pts = new Map(), adj = new Map();
  for (let i = 0; i < w.idx.length; i += 3) {
    const t = w.idx.slice(i, i + 3), hit = [];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], A = P(w, a), B = P(w, b), da = A.getComponent(axis) - at, db = B.getComponent(axis) - at;
      if ((da < 0) === (db < 0)) continue;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`; pts.set(key, A.lerp(B, da / (da - db))); hit.push(key);
    }
    if (hit.length === 2) for (const [x, y] of [hit, [hit[1], hit[0]]]) (adj.get(x) ?? adj.set(x, []).get(x)).push(y);
  }
  const seen = new Set(), out = [];
  for (const s of adj.keys()) {
    if (seen.has(s)) continue;
    const todo = [s], g = []; seen.add(s);
    while (todo.length) { const x = todo.pop(); g.push(pts.get(x)); for (const y of adj.get(x)) if (!seen.has(y)) { seen.add(y); todo.push(y); } }
    const c = mean(g);
    out.push({ c, r: g.reduce((s, p) => s + p.distanceTo(c), 0) / g.length });
  }
  return out;
}
const section = (m, y, near, axis = 1) => {
  const s = slice(m, y, axis).sort((a, b) => a.c.distanceTo(near) - b.c.distanceTo(near))[0];
  if (!s) throw new Error(`no section of ${m.name} at ${y}`);
  return s;
};
// the body shows organs.glb until the Blood vessels organ is built, vessels.glb after: aim between the two
function bodySection(y, near, ...meshes) {
  const s = meshes.map(m => section(m, y, near));
  return { c: mean(s.map(q => q.c.clone())), r: s.reduce((t, q) => t + q.r, 0) / s.length, each: s };
}

// the part of a mesh on one side of the plane y = at (dir 1: above, -1: below)
function keep(m, at, dir) {
  const w = weld(m, 0.003), pos = [...w.pos], idx = [], mid = new Map(), d = i => dir * (pos[i * 3 + 1] - at);
  const cross = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!mid.has(key)) { mid.set(key, pos.length / 3); pos.push(...P(w, a).lerp(P(w, b), d(a) / (d(a) - d(b)))); }
    return mid.get(key);
  };
  for (let i = 0; i < w.idx.length; i += 3) {
    const t = w.idx.slice(i, i + 3), poly = [];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      if (d(a) >= 0) poly.push(a);
      if ((d(a) >= 0) !== (d(b) >= 0)) poly.push(cross(a, b));
    }
    for (let k = 2; k < poly.length; k++) idx.push(poly[0], poly[k - 1], poly[k]);
  }
  return { name: m.name, pos, idx };
}

// open edge of a cut mesh around `near`
function rim(m, y, near) {
  const edges = new Set();
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) edges.add(`${m.idx[i + k]}_${m.idx[i + (k + 1) % 3]}`);
  const vs = new Set();
  for (const e of edges) {
    const [a, b] = e.split('_').map(Number);
    if (!edges.has(`${b}_${a}`) && Math.abs(m.pos[a * 3 + 1] - y) < 0.01 && P(m, a).distanceTo(near) < 2) vs.add(a).add(b);
  }
  if (vs.size < 6) throw new Error(`no open edge on ${m.name} at ${y}`);
  return [...vs].map(i => P(m, i));
}

// ---- lofting: every ring is sorted by angle about its axis, so any two rings zip into an outward-facing band ----
const frame = axis => { const u = V(1, 0, 0); if (Math.abs(axis.x) > 0.8) u.set(0, 0, 1); u.addScaledVector(axis, -u.dot(axis)).normalize(); return [u, V().crossVectors(axis, u)]; };
function ringOf(points, axis) {
  const c = mean(points.map(p => p.clone())), [u, v] = frame(axis);
  const list = points.map(p => { const q = p.clone().sub(c); return { p, a: (Math.atan2(q.dot(v), q.dot(u)) + 2 * Math.PI) % (2 * Math.PI) }; }).sort((a, b) => a.a - b.a);
  return { c, axis, list, r: list.reduce((s, q) => s + q.p.distanceTo(c), 0) / list.length };
}
const circle = (c, r, axis) => { const [u, v] = frame(axis); return ringOf(Array.from({ length: N }, (_, j) => c.clone().addScaledVector(u, r * Math.cos((j / N) * 2 * Math.PI)).addScaledVector(v, r * Math.sin((j / N) * 2 * Math.PI))), axis); };
const sample = (ring, a) => { // point of a ring at angle a
  const L = ring.list, n = L.length, k = L.findIndex(q => q.a > a), j = k < 0 ? 0 : k, A = L[(j + n - 1) % n], B = L[j], span = (B.a - A.a + 2 * Math.PI) % (2 * Math.PI) || 1;
  return A.p.clone().lerp(B.p, ((a - A.a + 2 * Math.PI) % (2 * Math.PI)) / span);
};
function skin(rings) {
  const pos = [], idx = [], at = rings.map(r => r.list.map(q => (pos.push(...q.p), pos.length / 3 - 1)));
  for (let k = 0; k + 1 < rings.length; k++) {
    const A = rings[k].list, B = rings[k + 1].list, a = at[k], b = at[k + 1], n = A.length, m = B.length;
    for (let i = 0, j = 0; i < n || j < m;) {
      const na = i < n ? (i + 1 < n ? A[i + 1].a : A[0].a + 2 * Math.PI) : Infinity, nb = j < m ? (j + 1 < m ? B[j + 1].a : B[0].a + 2 * Math.PI) : Infinity;
      if (na <= nb) { idx.push(a[i % n], a[(i + 1) % n], b[j % m]); i++; } else { idx.push(a[i % n], b[(j + 1) % m], b[j % m]); j++; }
    }
  }
  return { pos, idx };
}
// rounded end: the ring shrinks to a point over `depth` × its radius
function dome(ring, depth = 0.7) {
  const out = [1, 2, 3, 4].map(k => { const f = (k / 5) * (Math.PI / 2); return ringOf(ring.list.map(q => q.p.clone().sub(ring.c).multiplyScalar(Math.cos(f)).add(ring.c).addScaledVector(ring.axis, Math.sin(f) * ring.r * depth)), ring.axis); });
  const tip = ring.c.clone().addScaledVector(ring.axis, ring.r * depth);
  out.push({ list: [{ p: tip, a: 0 }] });
  return out;
}
// smooth band from ring A to ring B, leaving A along its axis and arriving along B's (both point the way of travel)
function bridge(A, B, steps = 8) {
  const L = A.c.distanceTo(B.c), mids = [];
  for (let k = 1; k < steps; k++) {
    const t = k / steps, t2 = t * t, t3 = t2 * t, axis = A.axis.clone().lerp(B.axis, t).normalize();
    mids.push(ringOf(Array.from({ length: N }, (_, j) => {
      const a = (j / N) * 2 * Math.PI, p = sample(A, a), q = sample(B, a);
      return p.multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(A.axis, (t3 - 2 * t2 + t) * L).addScaledVector(q, 3 * t2 - 2 * t3).addScaledVector(B.axis, (t3 - t2) * L);
    }), axis));
  }
  return [A, ...mids, B];
}
// tube through measured cross-sections [{ c, r }] with a rounded far end
function tube(sections) {
  const curve = new THREE.CatmullRomCurve3(sections.map(s => s.c), false, 'centripetal'), n = (sections.length - 1) * 6;
  const rings = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, f = t * (sections.length - 1), k = Math.min(sections.length - 2, Math.floor(f));
    return circle(curve.getPoint(t), THREE.MathUtils.lerp(sections[k].r, sections[k + 1].r, f - k), curve.getTangent(t).normalize());
  });
  return skin([...rings, ...dome(rings.at(-1))]);
}
const report = (label, ours, body) => console.log(`  ${label}: end ring r ${ours.r.toFixed(2)} at ${ours.c.toArray().map(x => x.toFixed(2))}; ` +
  body.each.map((s, k) => `${['organs', 'vessels'][k]} ${ours.c.distanceTo(s.c).toFixed(2)} cm off, r ${s.r.toFixed(2)}`).join('; '));

// ---- aorta: ascending + arch without their caps (the seam), arch into the descending aorta, descending into the body's ----
const up = V(0, 1, 0), down = V(0, -1, 0);
const asc = keep(get(organ, 'ascending-aorta'), 3.3, -1), arch = keep(get(organ, 'aortic-arch'), 3.8, 1);
const desc = keep(keep(get(bp3d, 'aorta|1931'), 1.8, -1), -6.3, 1);
const front = V(-1.6, 3.55, 1.17), back = V(0.2, 3.55, -5.05);
const seam = skin(bridge(ringOf(rim(asc, 3.3, front), up), ringOf(rim(arch, 3.8, front), up), 4));
const turn = skin(bridge(ringOf(rim(arch, 3.8, back), down), ringOf(rim(desc, 1.8, back), down), 10));
const lower = ringOf(rim(desc, -6.3, V(-0.7, -6.3, -3.6)), section(get(bp3d, 'aorta|1931'), -6.8, V(-0.7, -6.3, -3.6)).c.sub(section(get(bp3d, 'aorta|1931'), -5.8, V(-0.7, -6.3, -3.6)).c).normalize());
const aortaBody = bodySection(-8.2, V(-1, -8.2, -2.7), get(zan, 'aorta'), get(ves, 'descending-aorta|A|FJ3427'));
const aortaEnd = circle(aortaBody.c, aortaBody.r, down);
report('descending aorta', aortaEnd, aortaBody);
const sleeve = skin([...bridge(lower, aortaEnd), ...dome(aortaEnd)]);

// arch branches: the body draws them, so the heart keeps only stubs from inside the arch to 2 cm above it
const stubs = [['brachiocephalic', 'brachiocephalic_trunk', 'brachiocephalic-trunk|A|FJ3417', V(-1.1, 6.4, -0.2), [7.5, 8.2, 8.7], 0.68],
  ['left carotid', 'common_carotid_artery_left', 'common-carotid-artery|A|FJ3483', V(-0.5, 6.4, -1.15), [8.6, 9.2], 0.42],
  ['left subclavian', 'subclavian_artery_left', 'subclavian-artery|A|FJ3479', V(0.05, 6.3, -2.05), [8, 9.2], 0.42]].map(([label, z, v, root, ys, r]) => {
  const s = ys.map(y => bodySection(y, V(root.x - (label === 'brachiocephalic' ? (y - 7) * 0.3 : 0), y, root.z), get(zan, z), get(ves, v)));
  report(label, s.at(-1), s.at(-1));
  return tube([{ c: root, r }, ...s]);
});

// ---- superior vena cava: up into the meeting of the two brachiocephalic veins; a collar over the flat rim of the atrium's stub ----
const svcSrc = get(organ, 'superior-vena-cava'), svc = keep(svcSrc, 5.9, -1);
const veins = [get(zan, 'brachiocephalic_vein_left'), get(zan, 'brachiocephalic_vein_right')];
const svcTop = circle(V(-3.62, 6.7, 0.66), 0.86, up);
const join = veins.map(m => section(m, 6.7, svcTop.c));
console.log(`  superior vena cava: end r 0.86 at -3.62,6.70,0.66; brachiocephalic veins ${join.map(s => `${svcTop.c.distanceTo(s.c).toFixed(2)} cm off, r ${s.r.toFixed(2)}`).join('; ')}`);
const svcJoin = skin([...bridge(ringOf(rim(svc, 5.9, V(-3.6, 5.9, 0.4)), up), svcTop, 5), ...dome(svcTop)]);
const collar = list => skin(list.map(([c, r, axis]) => circle(c, r, axis)));
const svcCollar = collar([[V(-3.64, 2.95, 0.18), 1.22, up], [V(-3.64, 3.33, 0.18), 1.3, up], [V(-3.63, 4.1, 0.22), 1.06, up]]);

// ---- inferior vena cava: from inside the atrium down into the body's ----
const ivcBody = bodySection(-7.8, V(-3.6, -7.8, 0), get(zan, 'inferior_vena_cava'), get(ves, 'v-ivc|V|FJ3441'));
report('inferior vena cava', ivcBody, ivcBody);
const ivc = tube([{ c: V(-3.63, -5.3, 0.19), r: 1.05 }, { c: V(-3.63, -6.2, 0.18), r: 1.24 }, { c: V(-3.63, -6.8, 0.15), r: 1.1 }, ivcBody]);

// ---- pulmonary veins: BodyParts3D ends are already closed and round; cover the flat ends of the atrium's four stubs ----
const veinSet = bp3d.filter(m => m.name.startsWith('pulmonary-veins|'));
const funnel = (cap, file) => { // right side: stub rim → the one vein leaving it
  const x = cap.x - 0.6, to = section(get(bp3d, file), x, cap, 0), axis = V(-1, 0, 0);
  console.log(`  pulmonary vein ${file.split('|')[1]}: stub → vein r ${to.r.toFixed(2)}, ${to.c.distanceTo(cap).toFixed(2)} cm`);
  return collar([[cap.clone().add(V(0.25, 0, 0)), 0.72, axis], [cap.clone().add(V(-0.04, 0, 0)), 0.74, axis], [to.c, to.r * 1.03, axis]]);
};
const shoulder = (cap, axis) => { const a = circle(cap.clone().addScaledVector(axis, -0.2), 0.74, axis), b = circle(cap.clone().addScaledVector(axis, 0.03), 0.74, axis); return skin([a, b, ...dome(b, 0.55)]); }; // left side: two or three veins leave one stub
const pvJoins = [funnel(V(-4.22, -0.45, -2.02), 'pulmonary-veins|3020'), funnel(V(-4.25, -2.4, -3.12), 'pulmonary-veins|3040'),
  shoulder(V(2.28, 0.88, -2.45), V(1, 0.12, 0.05).normalize()), shoulder(V(2.29, -1.58, -3.7), V(1, -0.14, 0.08).normalize())];

// ---- pulmonary arteries: round off the right branch where the old crop cut it ----
const right = get(bp3d, 'pulmonary-artery|3019'), rw = weld(right, 0.003);
const edges = new Set();
for (let i = 0; i < rw.idx.length; i += 3) for (let k = 0; k < 3; k++) edges.add(`${rw.idx[i + k]}_${rw.idx[i + (k + 1) % 3]}`);
const open = [...edges].map(e => e.split('_').map(Number)).filter(([a, b]) => !edges.has(`${b}_${a}`)).map(([a]) => P(rw, a));
const oc = mean(open.map(p => p.clone())), out = V();
for (const p of open) for (const q of open) { const n = p.clone().sub(oc).cross(q.clone().sub(oc)); out.add(n.dot(V(-1, -1, -0.7)) < 0 ? n.negate() : n); }
const end = ringOf(open, out.normalize());
console.log(`  right pulmonary artery: cut end r ${end.r.toFixed(2)} at ${end.c.toArray().map(x => x.toFixed(2))} rounded off`);

const groups = {
  aorta: [asc, seam, arch, turn, desc, sleeve, ...stubs],
  'superior-vena-cava': [svc, svcJoin, svcCollar],
  'inferior-vena-cava': [ivc],
  'pulmonary-veins': [...veinSet, ...pvJoins],
  'pulmonary-artery': [get(bp3d, 'pulmonary-artery|2924'), right, skin([end, ...dome(end)])],
};
write('assets/heart-joins.glb', Object.entries(groups).map(([id, list]) => move(weld(merge(id + '|joined', list), 0.003), LOCAL)),
  'BodyParts3D (c) DBCLS, CC BY 4.0; vessel ends computed to meet Z-Anatomy (CC BY-SA 4.0)');
