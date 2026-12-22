import * as THREE from 'three';
import { tissue, LOOK } from './realism.js';
import { loadBP3D } from './load-bp3d.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { epithelial, connective, muscleNeural, TISSUE_SIZE } from './anatomy-tissues.js';

/**
 * Extra teaching views that stand beside the body, each one more tab of an organ: double circulation (Blood vessels), adrenal gland cut open
 * (Glands), ovary and testis cut open, pregnancy, birth control (Reproductive). main.js adds the tab, view, labels and picking for every entry.
 * Real shapes come from assets/topics.glb (tools/atlas/topics.mjs) or from the reproductive organ; follicles, tubules and vessels of the scheme are drawn.
 */
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1);
const RED = 0xb03a2e, BLUE = 0x3f5f9e;
let files;
const parts3d = () => (files ??= loadBP3D('./assets/topics.glb').then(list => Object.fromEntries(list.map(r => [r.name, r.geometry]))));

function topic(organ, level, name, center, size, status, build) {
  const T = { organ, level, name, center, size, status, group: new THREE.Group(), parts: {}, targets: [], anchors: {}, notes: [], tick: null };
  T.group.position.copy(center); T.group.visible = false;
  T.mat = (color, o = {}) => { const m = tissue(color, { bump: 0.15, scale: 2, ...o }); m.transparent = (o.opacity ?? 1) < 1; return m; };
  T.add = (id, geo, mat, at, ray = true) => {
    const m = new THREE.Mesh(geo, mat); m.userData.id = id; m.userData.baseEmissive = 0;
    if (at) m.position.copy(at);
    if (id) (T.parts[id] ??= []).push(m);
    if (id && ray) T.targets.push(m); else m.raycast = () => {};
    T.group.add(m); return m;
  };
  T.label = (id, x, y, z = 0, left = x < 0) => (T.anchors[id] ??= []).push({ pos: V(x, y, z).add(center), left, levels: [level] });
  T.cap = (text, x, y) => T.notes.push({ text, pos: V(x, y).add(center), levels: [level], cls: 'cap' });
  T.build = async src => { await build(T, src); };
  T.update = dt => T.tick?.(dt);
  return T;
}
const tube = (pts, r, seg = 60, side = 14) => buildTaperedTube(pts, typeof r === 'function' ? r : () => r, seg, side);
const flat = (color, o) => ({ roughness: 0.75, clearcoat: 0, side: THREE.DoubleSide, bump: 0.1, ...o });

// ---------- double circulation ----------
function circulation(T, { lungs }) {
  const red = T.mat(RED, { roughness: 0.35 }), blue = T.mat(BLUE, { roughness: 0.35 }), ways = [];
  const wayOf = (pts, id, mat, r) => { ways.push(new THREE.CatmullRomCurve3(pts.map(p => V(...p)))); T.add(id, tube(pts, r), mat); };
  // the heart: two halves that do not mix, atrium above ventricle
  const chamber = (id, mat, x, y, z, sx, sy, sz, turn = 0) => { const g = new THREE.SphereGeometry(1, 48, 36), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const v = V(a.getX(i), a.getY(i), a.getZ(i)), n = 1 + 0.035 * Math.sin(v.x * 5 + v.y * 3) * Math.sin(v.z * 4 + 1); a.setXYZ(i, v.x * n, v.y * n, v.z * n); } g.computeVertexNormals(); g.scale(sx, sy, sz).rotateZ(turn); return T.add(id, g, mat, V(x, y, z)); };
  const deep = T.mat(0x4a5f95, { ...LOOK.heart, pattern: undefined, roughness: 0.4 }), warm = T.mat(0xa03a32, { roughness: 0.4 });
  const beats = [chamber('ci-right-heart', deep, -2.15, 2.2, 0, 1.9, 1.7, 1.7), chamber('ci-left-heart', warm, 2.15, 2.2, 0, 1.9, 1.7, 1.7), chamber('ci-right-heart', deep, -1.75, -1.6, 0.1, 1.85, 2.7, 1.8, 0.28), chamber('ci-left-heart', warm, 1.85, -1.8, 0, 1.95, 3.0, 1.95, -0.22)];
  // capillary beds: many thin loops that change colour on the way
  const bed = (id, a, b, spread, n, from, to, axis) => {
    const mid = new THREE.Color(from).lerp(new THREE.Color(to), 0.5), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1) - 0.5, z = Math.sin(i * 2.4) * 1.1, pts = Array.from({ length: 7 }, (_, k) => { const t = k / 6, w = Math.sin(t * Math.PI), p = V(...a).lerp(V(...b), t); p.addScaledVector(axis, s * spread * Math.sqrt(w) + 0.25 * w * Math.sin(k * 2.1 + i)); p.z += z * w; return p.toArray(); });
      const g = tube(pts, u => 0.13 + 0.12 * Math.abs(2 * u - 1) ** 3, 48, 8), uv = g.attributes.uv, col = [];
      for (let k = 0; k < uv.count; k++) { const u = uv.getY(k); c.set(u < 0.5 ? from : to).lerp(mid, 1 - Math.min(1, Math.abs(u - 0.5) * 3)); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      T.add(id, g, bed[id] ??= T.mat(0xffffff, { vertexColors: true, roughness: 0.4 }));
      if (i % 2) ways.push(Object.assign(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), { from, to }));
    }
  };
  for (const s of [-1, 1]) {
    wayOf([[-0.9, 0.2, 1.7], [-0.2, 4.2, 2.1], [s * 1.6, 7.2, 1.4], [s * 3.9, 9.6, 0.4]], 'ci-pulmonary-artery', blue, 0.62);
    bed('ci-lungs', [s * 3.9, 9.6, 0.4], [s * 6.6, 8.0, -0.6], 7, 9, BLUE, RED, V(s * 0.75, 0.66).normalize());
    wayOf([[s * 6.6, 8.0, -0.6], [s * 5.6, 5.6, -1.6], [s * 3.2 + 1, 3.9, -1.8], [2.2 + s * 0.7, 2.7, -0.9]], 'ci-pulmonary-veins', red, 0.52);
  }
  wayOf([[1.2, 0.6, -0.4], [0.7, 4.0, -0.3], [2.4, 6.0, -1.2], [5.4, 4.6, -2.0], [7.6, 1.0, -1.6], [7.8, -5.0, -0.6], [6.2, -9.6, 0]], 'ci-aorta', red, 0.78);
  bed('ci-body', [6.2, -9.6, 0], [-6.2, -9.6, 0], 7.5, 13, RED, BLUE, UP);
  wayOf([[-6.2, -9.6, 0], [-7.8, -5.0, -0.4], [-7.4, 0, -0.6], [-5.2, 2.6, -0.3], [-3.0, 2.5, 0]], 'ci-vena-cava', blue, 0.86);
  // the two lungs around their beds, see-through
  const shell = T.mat(0xe7b3ad, { opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
  for (const [side, x] of [['right', -1], ['left', 1]]) for (const g of lungs(side)) T.add('', g.scale(0.62, 0.62, 0.62).translate(x * 6.0, 9.4, -0.2), shell).renderOrder = 3;

  const per = 9, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), ways.length * per), m4 = new THREE.Matrix4(), p = V(0, 0), light = { [RED]: new THREE.Color(0xffb3a5), [BLUE]: new THREE.Color(0xa9c6ff) };
  dots.frustumCulled = false; dots.raycast = () => {}; dots.renderOrder = 2; dots.material.depthTest = false; dots.material.transparent = true; dots.material.opacity = 0.85; T.group.add(dots);
  const colours = [];
  const isRed = w => { const a = w.points[0], b = w.points.at(-1); return b.x > 1 && b.y < 3 && a.y > 5 || a.x > 1 && a.y < 1; }; // to the left heart, or out of it
  ways.forEach((w, i) => { if (!w.from) colours[i] = light[isRed(w) ? RED : BLUE]; w.len = w.getLength(); });
  let clock = 0;
  T.tick = dt => {
    clock += dt;
    ways.forEach((w, i) => { const n = Math.min(per, Math.ceil(w.len / 1.6)); for (let k = 0; k < per; k++) { const u = (clock * 3.4 / w.len + k / n) % 1; if (k < n) w.getPointAt(u, p); dots.setMatrixAt(i * per + k, k < n ? m4.makeTranslation(p) : m4.makeScale(0, 0, 0)); dots.setColorAt(i * per + k, colours[i] ?? light[u < 0.5 ? w.from : w.to]); } });
    dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
    const s = 1 + 0.035 * Math.max(0, Math.sin(clock * 5.2)); beats.forEach((b, i) => b.scale.setScalar(i < 2 ? 2.03 - s : s));
  };
  T.tick(0);
  T.label('ci-right-heart', -3.6, -2.0, 1); T.label('ci-left-heart', 3.8, -2.2, 1); T.label('ci-pulmonary-artery', -1.0, 6.2, 2); T.label('ci-pulmonary-veins', 5.4, 5.2, -1);
  T.label('ci-lungs', -7.2, 11.4, 1); T.label('ci-aorta', 8.5, -3.0); T.label('ci-vena-cava', -8.6, -3.0); T.label('ci-body', 0, -12.6, 1, false);
  T.cap('Double circulation · scheme, not to scale', 0, 16.4);
}

// ---------- adrenal gland cut open ----------
async function adrenal(T) {
  const g = await parts3d();
  T.add('ad-capsule', g['adrenal|half'], T.mat(0xcf9f52, { ...LOOK.pancreas, side: THREE.DoubleSide }));
  for (const [id, part, color, scale] of [['ad-capsule', 'capsule', 0xf0e2bd, 2], ['ad-glomerulosa', 'glomerulosa', 0xe0a13c, 3], ['ad-fasciculata', 'fasciculata', 0xeec56a, 1.6], ['ad-reticularis', 'reticularis', 0xb9793a, 3], ['ad-medulla', 'medulla', 0x8c3f45, 2]])
    T.add(id, g['adrenal|' + part], T.mat(color, flat(color, { mottle: 0.22, scale })));
  // the big vein of the medulla, cut across
  const face = g['adrenal|medulla'], c = widest(face);
  T.add('ad-medulla', new THREE.CircleGeometry(Math.min(1.1, c.r * 0.4), 32), T.mat(0x3f5f9e, flat()), V(c.x, c.y, 0.09));
  const at = (part, dx, dy) => near(g['adrenal|' + part], c.x + dx, c.y + dy);
  const ring = [['ad-capsule', 'capsule', 20, 16], ['ad-glomerulosa', 'glomerulosa', -20, 9], ['ad-fasciculata', 'fasciculata', 14, 1], ['ad-reticularis', 'reticularis', -11, -4], ['ad-medulla', 'medulla', 2, -3]];
  for (const [id, part, dx, dy] of ring) { const p = at(part, dx, dy); T.label(id, p.x, p.y, 0.3, dx < 0); }
  T.cap('Left adrenal gland, cut open · 3D atlas ×9 · zones drawn by depth', 0, 22.5);
}
// point of a flat face farthest from its edge (coarse), and the vertex of a face nearest a wanted spot
function widest(g) { const a = g.attributes.position, edge = [], e = new Map(), I = g.index.array; for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const p = I[i + k], q = I[i + (k + 1) % 3], key = p < q ? p * 1e6 + q : q * 1e6 + p; e.set(key, (e.get(key) ?? 0) + 1); } for (const [k, n] of e) if (n === 1) edge.push([a.getX(k % 1e6), a.getY(k % 1e6)]); let best = { r: 0, x: 0, y: 0 }; for (let i = 0; i < a.count; i += 3) { const x = a.getX(i), y = a.getY(i), r = Math.min(...edge.map(q => Math.hypot(q[0] - x, q[1] - y))); if (r > best.r) best = { r, x, y }; } return best; }
function near(g, x, y) { const a = g.attributes.position; let d = 1e9, r = V(0, 0); for (let i = 0; i < a.count; i++) { const e = Math.hypot(a.getX(i) - x, a.getY(i) - y); if (e < d) { d = e; r = V(a.getX(i), a.getY(i)); } } return r; }

// ---------- ovary and testis cut open ----------
async function gonads(T) {
  const g = await parts3d(), OV = V(-10.5, 0), TE = V(9, -1), TALL = innerWidth / innerHeight < 0.7;
  if (TALL) { OV.set(0, 11, 0); TE.set(1, -9.5, 0); }
  const wall = T.mat(0xd98c93, { side: THREE.DoubleSide });
  T.add('go-stroma', g['ovary|half'], wall, OV);
  [['capsule', 0xf3d6cf], ['cortex', 0xe5a5a3], ['medulla', 0xc9717a]].forEach(([p, c]) => T.add('go-stroma', g['ovary|' + p], T.mat(c, flat(c, { mottle: 0.25, scale: 3 })), OV));
  // a follicle halved: bowls inside each other; radii from outside in
  const bowl = (id, at, r, color, z) => { const m = T.mat(color, flat(color, { mottle: 0.25, scale: 6 })); T.add(id, new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(Math.PI / 2), m, at); if (z !== null) T.add(id, new THREE.CircleGeometry(r, 48), m, at.clone().add(V(0, 0, z))); };
  const ball = (id, at, r, color, o) => T.add(id, new THREE.SphereGeometry(r, 32, 24), T.mat(color, o), at);
  const cells = (id, at, r, n, size, color, z = 0.14) => { const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 10, 8), T.mat(color), n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) inst.setMatrixAt(i, m4.makeTranslation(Math.cos((i / n) * 6.2832) * r, Math.sin((i / n) * 6.2832) * r, z)); inst.position.copy(at); inst.userData.id = id; inst.userData.baseEmissive = 0; inst.raycast = () => {}; T.parts[id].push(inst); T.group.add(inst); };
  const egg = (id, at, r) => { ball(id, at, r * 1.18, 0xf6e7f0, { opacity: 0.45, depthWrite: false }); ball(id, at, r, 0xf0cf9c); ball(id, at.clone().add(V(0.12 * r, 0.1 * r, 0.75 * r)), r * 0.38, 0x8a5b8f); };
  const cortex = g['ovary|cortex']; cortex.computeBoundingBox(); const A = cortex.boundingBox.max.x, H = cortex.boundingBox.max.y, OC = cortex.boundingBox.getCenter(V(0, 0));
  const F = (id, x, y, r, o) => {
    const p = V(OV.x + x * A, OV.y + OC.y + y * H, 0.05); bowl(id, p, r, 0xb8606b, 0.02);
    if (o.theca) bowl(id, p, r * 0.9, 0xd98792, 0.04);
    bowl(id, p, r * (o.theca ? 0.82 : 0.86), 0xf0b7a8, 0.06);
    for (let k = 0; k < o.rows; k++) { const rr = r * (o.theca ? 0.74 : 0.7) - k * 0.17; cells(id, p, rr, Math.round((rr * 6.28) / 0.19), 0.085, 0x9b4f6b); }
    let e = p.clone().add(V(0, 0, 0.1));
    if (o.antrum) { T.add(id, new THREE.CircleGeometry(r * o.antrum, 40), T.mat(0xf9e9d8, flat(0, { roughness: 0.3, clearcoat: 0.6 })), p.clone().add(V(0, 0, 0.1))); e = p.clone().add(V(r * 0.32, -r * 0.3, 0.2)); ball(id, e, o.egg * 1.7, 0xeaa79c, { roughness: 0.8 }); cells(id, e, o.egg * 1.55, 16, 0.085, 0x9b4f6b, 0.12); e.z += o.egg * 0.95; }
    egg(id, e, o.egg);
  };
  F('go-primary', -0.76, 0.12, 0.5, { rows: 1, egg: 0.19 }); F('go-primary', -0.66, -0.3, 0.42, { rows: 1, egg: 0.17 }); F('go-secondary', -0.42, -0.38, 0.72, { theca: 1, rows: 2, egg: 0.2 });
  F('go-tertiary', -0.08, -0.4, 1.0, { theca: 1, rows: 2, antrum: 0.48, egg: 0.2 }); F('go-graafian', 0.36, -0.3, 1.4, { theca: 1, rows: 2, antrum: 0.55, egg: 0.26 });
  // burst follicle, the egg outside with its crown of cells, and the yellow body
  const hole = V(OV.x + 0.62 * A, OV.y + OC.y + 0.5 * H, 0.05); bowl('go-ovum', hole, 0.95, 0xb8606b, null); T.add('go-ovum', new THREE.RingGeometry(0.72, 0.95, 40, 1, 0.9, 5.2), T.mat(0xf0b7a8, flat()), hole.clone().add(V(0, 0, 0.05)));
  const free = V(OV.x + 0.8 * A, OV.y + OC.y + 1.35 * H, 0.6); egg('go-ovum', free, 0.42); for (let i = 0; i < 46; i++) { const y = 1 - (2 * i + 1) / 46, a = i * 2.4, s = Math.sqrt(1 - y * y); ball('go-ovum', free.clone().add(V(Math.cos(a) * s, y, Math.sin(a) * s).multiplyScalar(0.62)), 0.1, 0xe09aa0); }
  const cl = V(OV.x - 0.1 * A, OV.y + OC.y + 0.42 * H, 0), clg = new THREE.SphereGeometry(1.1, 60, 40), a = clg.attributes.position; for (let i = 0; i < a.count; i++) { const v = V(a.getX(i), a.getY(i), a.getZ(i)), t = Math.atan2(v.y, v.x), k = 1 + 0.07 * Math.sin(t * 9 + v.z * 2) ; a.setXYZ(i, v.x * k, v.y * k, v.z * 0.45); } clg.computeVertexNormals();
  T.add('go-corpus-luteum', clg, T.mat(0xe8b23e, { ...LOOK.fat }), cl); ball('go-corpus-luteum', cl.clone().add(V(0, 0, 0.45)), 0.42, 0x9c4a3c);

  // testis: nine lobules, a coiled tubule in each, all running to the net at the back
  T.add('go-tunica', g['testis|half'], T.mat(0xd9b3a6, { side: THREE.DoubleSide }), TE);
  T.add('go-tunica', g['testis|tunica'], T.mat(0xf1e6da, flat()), TE); T.add('go-lobule', g['testis|inside'], T.mat(0xe2b79b, flat(0, { mottle: 0.2, scale: 3 })), TE);
  T.add('go-epididymis', g['testis|epididymis'], T.mat(0xc98d74), TE); T.add('go-epididymis', g['testis|vas'], T.mat(0xd9b77a), TE);
  const inside = g['testis|inside']; inside.computeBoundingBox(); const ib = inside.boundingBox, ec = g['testis|epididymis'].boundingBox ?? (g['testis|epididymis'].computeBoundingBox(), g['testis|epididymis'].boundingBox), back = Math.sign(ec.getCenter(V(0, 0)).x - ib.getCenter(V(0, 0)).x) || 1;
  const probe = new THREE.Mesh(inside, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), hit = (x, y) => (ray.set(V(x, y, 5), V(0, 0, -1)), ray.intersectObject(probe).length > 0);
  const mid = ib.getCenter(V(0, 0)), hub = V(mid.x + back * (ib.max.x - ib.min.x) * 0.3, mid.y + 1), wallMat = T.mat(0xf3e8dc, flat()), tubMat = T.mat(0xc9824f, { roughness: 0.45 }), N = 9;
  const reach = th => { let r = 0; while (hit(hub.x + Math.cos(th) * r, hub.y + Math.sin(th) * r) && r < 20) r += 0.1; return r; };
  const from = back > 0 ? Math.PI * 0.42 : -Math.PI * 0.58, span = Math.PI * 1.16;
  for (let i = 0; i <= N; i++) {
    const th = from + (span * i) / N, d = V(Math.cos(th), Math.sin(th));
    if (i && i < N) T.add('go-lobule', tube([0.9, 0.55 * reach(th), reach(th) - 0.05].map(r => [TE.x + hub.x + d.x * r, TE.y + hub.y + d.y * r, 0.1]), 0.075, 16, 8), wallMat);
    if (i === N) break;
    const pts = [[TE.x + hub.x, TE.y + hub.y, 0.3]]; let side = 1;
    for (let r = 1.4; r < 20; r += 0.42) { // snake outwards, turning at the lobule's walls
      const t0 = th + 0.16 / Math.sqrt(r), t1 = th + span / N - 0.16 / Math.sqrt(r), n = Math.max(2, Math.round(((t1 - t0) * r) / 0.5)), row = [];
      for (let k = 0; k <= n; k++) { const t = t0 + ((t1 - t0) * k) / n, w = r + 0.12 * Math.sin(k * 2.6 + r * 3); if (reach(t) > w + 0.3) row.push([TE.x + hub.x + Math.cos(t) * w, TE.y + hub.y + Math.sin(t) * w, 0.24 + 0.08 * Math.sin(k * 1.9 + r)]); }
      if (!row.length) break;
      pts.push(...(side > 0 ? row : row.reverse())); side = -side;
    }
    T.add('go-tubules', tube(pts, 0.165, pts.length * 5, 8), tubMat);
  }
  const net = T.mat(0xe9d9a0), e = ec.getCenter(V(0, 0));
  for (let i = 0; i < 9; i++) { const y = hub.y + (i - 4) * 0.42; T.add('go-rete', tube([[TE.x + hub.x - back * 0.35, TE.y + y, 0.35], [TE.x + hub.x + back * 0.3, TE.y + y + 0.3 * Math.sin(i * 2), 0.5], [TE.x + hub.x + back * 0.8, TE.y + y - 0.2, 0.35]], 0.12, 16, 8), net); }
  for (let i = 0; i < 6; i++) T.add('go-rete', tube([[TE.x + hub.x + back * 0.7, TE.y + hub.y + 0.2 + i * 0.3, 0.35], [TE.x + hub.x + back * 1.3, TE.y + hub.y + 1.3 + i * 0.5, 0.6], [TE.x + e.x, TE.y + Math.min(ec.max.y - 0.8, hub.y + 2.2 + i * 0.55), 0.2]], 0.1, 20, 8), net);

  const L = (id, x, y, left, z = 0.6) => T.label(id, x, y, z, left);
  const O = (id, x, y, left) => L(id, OV.x + x * A, OV.y + OC.y + y * H, left);
  O('go-primary', -0.8, 0.12, true); O('go-secondary', -0.45, -0.6, true); O('go-tertiary', -0.08, -0.72, true); O('go-graafian', 0.5, -0.6, false);
  O('go-ovum', 0.84, 1.4, false); O('go-corpus-luteum', -0.12, 0.7, true); O('go-stroma', -0.5, 0.6, true);
  L('go-tunica', TE.x + ib.min.x - 0.1, TE.y + mid.y + 3.4, true); L('go-lobule', TE.x + mid.x - 2.6, TE.y + mid.y - 3.8, true); L('go-tubules', TE.x + mid.x - back * 2.4, TE.y + mid.y + 0.6, back > 0); L('go-rete', TE.x + hub.x + back * 0.4, TE.y + hub.y - 1.0, back < 0, 0.7); L('go-epididymis', TE.x + e.x, TE.y + ec.max.y - 1, back < 0, 1);
  T.cap('Ovary, cut open · 3D model ×6 · follicles drawn', OV.x, OV.y + 7.2); T.cap('Testis, cut open · 3D model ×4.4 · tubules drawn', TE.x, TE.y + (TALL ? -8 : 13.2));
}

// ---------- pregnancy ----------
async function pregnancy(T, { rep }) {
  const g = await parts3d();
  // egg-shaped wall, cut in half: outer and inner profile turned half around, then the flat cut between them
  const prof = (grow, y0) => Array.from({ length: 49 }, (_, i) => { const t = i / 48, y = 10.2 + grow - t * (10.2 + grow - y0), k = (y + 1) / (y > -1 ? 11.2 + grow : 9.5 + grow), r = (8.1 + grow) * Math.sqrt(Math.max(0, 1 - k * k)); return new THREE.Vector2(r, y); });
  const outer = prof(1.0, -11.3), inner = prof(0, -10.2), muscle = T.mat(0xc4616d, { bump: 0.35, mottle: 0.18, side: THREE.DoubleSide }), cutMat = T.mat(0xdc8f92, flat(0, { mottle: 0.2, scale: 2 })), neck = T.mat(0xcf7f86, { side: THREE.DoubleSide });
  const half = p => new THREE.LatheGeometry(p, 60, Math.PI / 2, Math.PI);
  T.add('pr-uterus', half(outer), muscle); T.add('pr-uterus', half(inner), T.mat(0xe7a3a0, { side: THREE.DoubleSide }));
  const face = (a, b, mat, id, z = 0) => { const s = new THREE.Shape([...a, ...[...a].reverse().map(p => new THREE.Vector2(-p.x, p.y))]); s.holes.push(new THREE.Path([...b, ...[...b].reverse().map(p => new THREE.Vector2(-p.x, p.y))])); T.add(id, new THREE.ShapeGeometry(s), mat, V(0, 0, z)); };
  face(outer, inner, cutMat, 'pr-uterus');
  // cervix: a thick ring below, its canal closed by mucus
  const cyl = (r0, r1, y0, y1) => new THREE.CylinderGeometry(r0, r1, y0 - y1, 40, 1, true, Math.PI / 2, Math.PI).translate(0, (y0 + y1) / 2, 0);
  T.add('pr-cervix', cyl(2.6, 2.3, -10.2, -14.6), neck); T.add('pr-cervix', cyl(0.62, 0.62, -10.4, -14.6), neck);
  for (const s of [-1, 1]) T.add('pr-cervix', new THREE.ShapeGeometry(new THREE.Shape([V(0.62, -10.3), V(2.62, -10.1), V(2.3, -14.6), V(0.62, -14.6)].map(p => new THREE.Vector2(p.x * s, p.y)))), T.mat(0xe0a0a2, flat()), V(0, 0, 0.03));
  T.add('pr-cervix', new THREE.CapsuleGeometry(0.6, 3.0, 12, 24).translate(0, -12.3, 0), T.mat(0xdfe6c4, { roughness: 0.15, clearcoat: 1, opacity: 0.9 }));
  // amniotic sac: a thin see-through half shell inside the wall
  const sac = prof(-0.35, -9.7); T.add('pr-amnion', half(sac), T.mat(0xbcd9ea, { opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, roughness: 0.15, clearcoat: 1 }), null, false).renderOrder = 2;
  face(sac.map(p => p.clone()), prof(-0.5, -9.55), T.mat(0x9cc6de, flat()), 'pr-amnion', 0.02);
  // the real placenta, bent to the top of the wall, its cord side down
  const plates = rep('rep-placenta', 3), box = new THREE.Box3(), mean = g => { const a = g.attributes.position, m = V(0, 0), p = V(0, 0); for (let i = 0; i < a.count; i++) m.add(p.fromBufferAttribute(a, i)); return m.divideScalar(a.count); };
  // plates[0] = basal plate (mother's side), [1] = chorionic plate (smooth, the cord starts here): that side goes to +z
  const flatten = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(mean(plates[1].geometry).sub(mean(plates[0].geometry)).normalize(), V(0, 0, 1)));
  plates.forEach(m => m.geometry.applyMatrix4(flatten)); plates.forEach(m => box.expandByObject(new THREE.Mesh(m.geometry)));
  const c = box.getCenter(V(0, 0)), size = box.getSize(V(0, 0)), k = 9.4 / Math.max(size.x, size.y);
  for (const { geometry: q, color } of plates) {
    const p = q.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = (p.getX(i) - c.x) * k, z = (p.getY(i) - c.y) * k * 0.62, d = (p.getZ(i) - c.z) * k; p.setXYZ(i, x, 8.0 - d * 0.9 - (x * x + z * z) / 13.5, z - 2.7); }
    q.computeVertexNormals(); q.computeBoundingBox(); q.computeBoundingSphere(); T.add('pr-placenta', q, T.mat(color, { side: THREE.DoubleSide, bump: 0.3 }));
  }
  // foetus head down, facing the viewer's left
  const B = 1.36, turn = new THREE.Matrix4().makeRotationZ(Math.PI - 0.12), baby = g['foetus|skin'].clone().scale(B, B, B).applyMatrix4(turn).applyMatrix4(new THREE.Matrix4().makeRotationY(0.35)).translate(-0.2, -1.6, -0.3);
  T.add('pr-foetus', baby, T.mat(0xe3a78e, { roughness: 0.5, clearcoat: 0.3, sss: 0.7, bump: 0.12, scale: 3 }));
  const navel = V(-2.0, -0.7, 0).multiplyScalar(B).applyMatrix4(turn).applyMatrix4(new THREE.Matrix4().makeRotationY(0.35)).add(V(-0.2, -1.6, -0.3));
  const line = new THREE.CatmullRomCurve3([navel, navel.clone().add(V(1.3, -0.4, 1.0)), V(5.6, -0.6, 1.2), V(5.9, 2.2, 0.4), V(4.6, 4.2, 1.2), V(2.2, 4.4, 1.4), V(1.2, 5.6, -0.2), V(0.6, 7.0, -2.0)]), fr = line.computeFrenetFrames(160), twist = (off, r) => { const pts = []; for (let i = 0; i <= 160; i += 2) { const u = i / 160, a = u * 44 + off, p = line.getPointAt(u); pts.push(p.addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r).toArray()); } return pts; };
  T.add('pr-cord', tube(line.getPoints(40).map(p => p.toArray()), 0.36, 160, 14), T.mat(0xeadfd6, { opacity: 0.5, depthWrite: false, roughness: 0.2, clearcoat: 0.8 })).renderOrder = 1;
  T.add('pr-cord', tube(twist(0, 0.17), 0.17, 260, 8), T.mat(RED)); for (const o of [2.1, 4.2]) T.add('pr-cord', tube(twist(o, 0.22), 0.1, 260, 8), T.mat(BLUE));
  T.label('pr-foetus', -2.4, 2.2, 2.5, true); T.label('pr-uterus', 8.5, -3, 0.2, false); T.label('pr-amnion', -7.0, -4.2, 0.2, true); T.label('pr-placenta', -3.2, 7.4, 0.6, true); T.label('pr-cord', 5.9, 1.6, 1, false); T.label('pr-cervix', 0.6, -12.6, 0.8, false);
  T.cap('Foetus in the uterus · model · real placenta', 0, 13.2);
}

// ---------- birth control ----------
function birthControl(T, { rep }) {
  const TALL = innerWidth / innerHeight < 0.7, M = { k: 1.5, c: V(-2.2, -49.5), at: TALL ? V(0, 15) : V(-14.5, 0) }, W = { k: 1.95, c: V(-2.4, -42.2, 0.6), at: TALL ? V(0, -17) : V(10.5, 0) }, thread = T.mat(0x26313d, { roughness: 0.6, clearcoat: 0 });
  const put = (id, m, S, color, opt = {}) => { const q = m.geometry; q.translate(-S.c.x, -S.c.y, -(S.c.z || 0)).scale(S.k, S.k, S.k); return T.add(id, q, T.mat(color, { side: THREE.DoubleSide, ...opt }), S.at); };
  // takes the piece between two planes out of a tube, sets it aside and ties both ends
  const cutTube = (id, mesh, axis, lo, hi, aside) => {
    const [below, rest] = split(mesh.geometry, axis, lo), [piece, above] = split(rest, axis, hi);
    mesh.geometry = below; T.add(mesh.userData.id, above, mesh.material, mesh.position); T.add(mesh.userData.id, piece, mesh.material, mesh.position.clone().add(aside));
    return [[below, lo, -1], [above, hi, 1]].map(([g, at, out]) => {
      const a = g.attributes.position, c = V(0, 0); let n = 0;
      for (let i = 0; i < a.count; i++) if (Math.abs(a.getComponent(i, axis) - at) < 1e-3) { c.add(V(a.getX(i), a.getY(i), a.getZ(i))); n++; }
      console.assert(n, 'birth control: no tube at the cut', id);
      c.divideScalar(n || 1).add(mesh.position);
      for (const k of [0.12, 0.3]) { const r = new THREE.TorusGeometry(0.4, 0.09, 10, 28); T.add(id, axis ? r.rotateX(Math.PI / 2) : r.rotateY(Math.PI / 2), thread, c.clone().setComponent(axis, c.getComponent(axis) + out * k)); }
      T.add(id, new THREE.SphereGeometry(0.17, 14, 10), thread, c.clone().add(V(axis ? 0 : out * 0.2, axis ? out * 0.2 : 0.1, 0.45)));
      return c;
    });
  };
  for (const [id, color] of [['rep-testis', 0xd3a190], ['rep-epididymis', 0xc58b79], ['rep-seminal-vesicle', 0xd8a36d], ['rep-prostate', 0xc97a6b]]) for (const m of rep(id, 1)) put('bc-male', m, M, color);
  let knot;
  for (const m of rep('rep-vas-deferens', 1)) { const v = put('bc-vas', m, M, 0xe0b85c), s = Math.sign(v.geometry.boundingBox?.getCenter(V(0, 0)).x ?? (v.geometry.computeBoundingBox(), v.geometry.boundingBox.getCenter(V(0, 0)).x)); const r = cutTube('bc-vasectomy', v, 1, -5.4, -3.9, V(s * 2.0, 0, 0.6)); if (s < 0) knot = r[1]; }
  for (const [id, color] of [['rep-uterus', 0xc96b7a], ['rep-cervix', 0xb95f6d], ['rep-ovary', 0xe39aa6]]) for (const m of rep(id, 2)) put('bc-female', m, W, color);
  for (const m of rep('rep-fimbriae', 2)) put('bc-infundibulum', m, W, 0xf0b36f);
  let tie;
  for (const m of rep('rep-uterine-tube', 2)) {
    m.geometry.computeBoundingBox(); const w = m.geometry.boundingBox.getSize(V(0, 0)).x, isthmus = w < 1.5, v = put(isthmus ? 'bc-isthmus' : 'bc-ampulla', m, W, isthmus ? 0xd98a4f : 0xe7a577); v.geometry.computeBoundingBox();
    if (isthmus) {
      const b = v.geometry.boundingBox, c = b.getCenter(V(0, 0)), s = Math.sign(c.x), end = s > 0 ? b.min.x : b.max.x, a = v.geometry.attributes.position, p = V(0, 0); let n = 0;
      for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i) - end) < 0.25) { p.add(V(a.getX(i), a.getY(i), a.getZ(i))); n++; }
      p.divideScalar(n); T.add('bc-isthmus', tube([[p.x + s * 0.2, p.y, p.z], [p.x - s * 0.5, p.y, p.z], [p.x - s * 1.3, p.y - 0.1, p.z]], 0.3, 12, 14), v.material, W.at); // the source meshes stop short of the uterus
      T.label('bc-isthmus', W.at.x + c.x, W.at.y + b.max.y, 1.6, c.x < 0); continue; }
    const b = v.geometry.boundingBox, s = Math.sign(b.getCenter(V(0, 0)).x), x0 = s > 0 ? b.min.x : b.max.x, [lo, hi] = [x0 + s * 0.9, x0 + s * 2.1].sort((p, q) => p - q), r = cutTube('bc-tubectomy', v, 0, lo, hi, V(0, 2.2, 0.8)); if (s < 0) tie = r[0];
  }
  T.label('bc-vasectomy', knot.x, knot.y, knot.z + 0.4, true); T.label('bc-vas', M.at.x + 6.2, M.at.y + 9.0, 0, false); T.label('bc-male', M.at.x + 3.5, M.at.y - 11, 6, false);
  T.label('bc-tubectomy', tie.x, tie.y, tie.z + 0.5, true); T.label('bc-infundibulum', W.at.x + 9.9, W.at.y + 6.0, 0.5, false); T.label('bc-ampulla', W.at.x + 11.4, W.at.y + 2.4, 1, false); T.label('bc-female', W.at.x + 0.5, W.at.y - 2.2, 3, false);
  T.anchors['bc-isthmus'] = T.anchors['bc-isthmus'].filter(p => !p.left);
  T.cap('Vasectomy: both vasa cut and tied', M.at.x, M.at.y + 14); T.cap('Tubectomy: both tubes cut and tied', W.at.x, W.at.y + (TALL ? 9 : 14));
}

export const createTopics = () => [
  topic('vessel', 3, 'Double circulation', V(140, 0), [24, 34], 'Double circulation · right heart → lungs → left heart → body → right heart', circulation),
  topic('endo', 3, 'Adrenal gland', V(140, 80), [46, 42], 'Adrenal gland cut open · cortex in three zones around the medulla', adrenal),
  topic('reproductive', 4, 'Ovary & testis', V(140, 0), innerWidth / innerHeight < 0.7 ? [22, 40] : [38, 28], 'Ovary with all follicle stages · testis with its lobules and tubules', gonads),
  topic('reproductive', 5, 'Pregnancy', V(140, 160), [24, 32], 'Foetus in the uterus with placenta, cord and amniotic sac', pregnancy),
  topic('reproductive', 6, 'Birth control', V(140, 80), innerWidth / innerHeight < 0.7 ? [28, 60] : [54, 32], 'Vasectomy and tubectomy · a piece of each tube is taken out and the ends tied', birthControl),
  topic('tissues', 1, 'Epithelial', V(140, 0), TISSUE_SIZE.six(), 'Epithelial tissue · covers surfaces, lines tubes and cavities', epithelial),
  topic('tissues', 2, 'Connective', V(140, 80), TISSUE_SIZE.six(), 'Connective tissue · links, supports and protects', connective),
  topic('tissues', 3, 'Muscle & neural', V(140, 160), TISSUE_SIZE.four(), 'Muscle tissue moves the body · neural tissue controls it', muscleNeural),
];

/** A mesh cut by the plane axis = at: [part below, part above], new points on the plane. */
function split(g, axis, at) {
  const a = g.attributes.position, I = g.index?.array ?? [...Array(a.count).keys()], sides = [[], []];
  for (let i = 0; i < I.length; i += 3) {
    const t = [0, 1, 2].map(k => V(a.getX(I[i + k]), a.getY(I[i + k]), a.getZ(I[i + k])));
    for (const s of [0, 1]) {
      const poly = [], over = p => (p.getComponent(axis) - at) * (s ? 1 : -1);
      t.forEach((p, k) => { const q = t[(k + 1) % 3], x = over(p), y = over(q); if (x >= 0) poly.push(p); if (x * y < 0) poly.push(p.clone().lerp(q, x / (x - y)).setComponent(axis, at)); });
      for (let k = 2; k < poly.length; k++) for (const p of [poly[0], poly[k - 1], poly[k]]) sides[s].push(p.x, p.y, p.z);
    }
  }
  return sides.map(pos => { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = mergeVertices(o, 1e-4); m.computeVertexNormals(); return m; });
}

/** Shapes the views borrow: lobes from organs.glb, organs of the reproductive module (built by then). Copies in world space. */
export function topicSources(roots, reproductive) {
  const copy = m => { m.updateWorldMatrix(true, false); const g = m.geometry.clone().applyMatrix4(m.matrixWorld); g.deleteAttribute('occ'); return g; };
  return {
    lungs(side) {
      const gs = []; roots[0].traverse(o => { if (o.isMesh && o.name.startsWith('lung_') && o.name.endsWith(side)) gs.push(copy(o)); });
      const box = new THREE.Box3(); for (const g of gs) { g.computeBoundingBox(); box.union(g.boundingBox); }
      const c = box.getCenter(V(0, 0)); return gs.map(g => g.translate(-c.x, -c.y, -c.z));
    },
    rep: (id, level) => reproductive.parts[id].filter(m => reproductive.targetsAt[level].includes(m)).map(m => ({ geometry: copy(m), color: m.material.color.getHex() })),
  };
}
