import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { NEURON_TREE } from './neuron-tree.js';

// Animal tissues (NCERT Class 11, "Structural Organisation in Animals"): small blocks cut open at the front so the cells and nuclei show.
// Everything here is drawn from the textbook figures, cells much larger than life. Used as three views in anatomy-topics.js.
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const TALL = () => innerWidth / innerHeight < 0.7;
export const TISSUE_SIZE = { six: () => (TALL() ? [30, 48] : [48, 32]), four: () => (TALL() ? [18, 58] : [38, 32]) };
const NUCLEUS = 0x5b3a78;

// where block i of n stands
const spot = (i, n) => { const cols = TALL() ? (n === 6 ? 2 : 1) : n / 2, rows = n / cols; return V((i % cols - (cols - 1) / 2) * 15.5, ((rows - 1) / 2 - Math.floor(i / cols)) * (TALL() ? 14.5 : 15.5) - 0.8, 0); };
// repeatable "random" 0..1
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Collects many small shapes, each with its own tint, into one mesh per part. */
function bag(T, id, at, look = {}) {
  const list = [], c = new THREE.Color();
  return {
    put(geo, p, color, s = [1, 1, 1], r = [0, 0, 0]) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s)));
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      c.set(color);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      if (!geo.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      list.push(g);
    },
    done() { return T.add(id, mergeGeometries(list), T.mat(0xffffff, { vertexColors: true, roughness: 0.5, bump: 0.08, side: THREE.DoubleSide, ...look }), at); },
  };
}
const shade = (color, k) => new THREE.Color(color).multiplyScalar(k);
// six-sided cell with softened edges, flat side to the front, standing on y = 0
function cell(r, h, b = 0.1) {
  const g = new THREE.LatheGeometry([[0.001, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0.001, h]].map(p => new THREE.Vector2(...p)), 6).rotateY(Math.PI / 6).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
const ball = new THREE.SphereGeometry(1, 20, 14), chip = new THREE.SphereGeometry(1, 12, 8);
const APO = Math.sqrt(3) / 2; // centre to flat side of a hexagon of radius 1

// ---------- epithelial ----------
function sheetOf(b, { r, h, cols, rows, y = 0, color, rnd, nucleus, only }) {
  const shape = cell(r, 1, Math.min(0.1, r * 0.12));
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
    const x = (i - (cols - 1) / 2) * 1.5 * r, z = 2.2 - (k + (i % 2) / 2) * 2 * APO * r, hh = h * (0.96 + 0.08 * rnd());
    if (only && !only(i, k)) continue;
    b.put(shape, V(x, y, z), shade(color, 0.92 + 0.16 * rnd()), [0.97, hh, 0.97]);
    nucleus?.(b, x, y, z, hh, k === 0, i, k);
  }
}
const onFace = (r, up, size) => (b, x, y, z, h, first) => first && b.put(ball, V(x, y + h * up, z + APO * r * 0.97), NUCLEUS, size);
function membrane(b, y = -0.22) { b.put(new THREE.BoxGeometry(12.4, 0.4, 7.6), V(0, y, -1), 0xb9a3c9); b.put(new THREE.BoxGeometry(12.4, 0.9, 7.4), V(0, y - 0.65, -1), 0xe9c9bd); }

export function epithelial(T) {
  const start = (id, i) => bag(T, id, spot(i, 6).add(V(0, -3)));
  const label = (id, i, top) => { const p = spot(i, 6); T.label(id, p.x - 1.5, p.y - 3 + top + 1, 0, false); }; // the name stands above the block
  let rnd = dice(7), b = start('ti-squamous', 0);
  membrane(b);
  sheetOf(b, { r: 1.35, h: 0.42, cols: 6, rows: 3, color: 0xf0b6a6, rnd, nucleus: (b, x, y, z, h) => b.put(ball, V(x, y + h, z), NUCLEUS, [0.42, 0.2, 0.36]) });
  b.done(); label('ti-squamous', 0, 0.5);

  b = start('ti-cuboidal', 1); membrane(b);
  sheetOf(b, { r: 0.98, h: 1.75, cols: 8, rows: 4, color: 0xeaa79c, rnd, nucleus: onFace(0.98, 0.48, [0.42, 0.42, 0.14]) });
  b.done(); label('ti-cuboidal', 1, 1.8);

  b = start('ti-columnar', 2); membrane(b);
  sheetOf(b, { r: 0.72, h: 4.4, cols: 11, rows: 5, color: 0xe79a97, rnd, nucleus: onFace(0.72, 0.28, [0.3, 0.6, 0.12]) });
  b.done(); label('ti-columnar', 2, 4.4);

  b = start('ti-ciliated', 3); membrane(b);
  const hair = new THREE.ConeGeometry(0.045, 1.0, 5).translate(0, 0.5, 0);
  sheetOf(b, { r: 0.72, h: 3.8, cols: 11, rows: 5, color: 0xdf9aa8, rnd, nucleus: (b, x, y, z, h, first) => {
    onFace(0.72, 0.3, [0.3, 0.55, 0.12])(b, x, y, z, h, first);
    for (let j = 0; j < 9; j++) { const a = j * 2.4, q = 0.17 * Math.sqrt(j); b.put(hair, V(x + Math.cos(a) * q, y + h - 0.03, z + Math.sin(a) * q), 0xf4dfe0, [1, 0.9 + 0.2 * rnd(), 1], [0.12, 0, -0.3]); }
  } });
  b.done(); label('ti-ciliated', 3, 4.9);

  // glandular: goblet cells (cup full of mucus) between columnar cells
  b = start('ti-glandular', 4); membrane(b);
  const isGoblet = (i, k) => (i + 2 * k) % 4 === 1;
  const cup = new THREE.LatheGeometry([[0.001, 0], [0.3, 0], [0.26, 1.4], [0.42, 2], [0.72, 2.9], [0.7, 3.7], [0.42, 4.3], [0.001, 4.45]].map(p => new THREE.Vector2(...p)), 18);
  sheetOf(b, { r: 0.72, h: 4.2, cols: 11, rows: 5, color: 0xe79a97, rnd, only: (i, k) => !isGoblet(i, k), nucleus: onFace(0.72, 0.28, [0.3, 0.55, 0.12]) });
  for (let i = 0; i < 11; i++) for (let k = 0; k < 5; k++) if (isGoblet(i, k)) {
    const x = (i - 5) * 1.08, z = 2.2 - (k + (i % 2) / 2) * 1.247;
    b.put(cup, V(x, 0, z), 0x8fb7cf); b.put(ball, V(x, 1.05, z + 0.2), NUCLEUS, [0.24, 0.34, 0.14]);
    b.put(chip, V(x, 4.62, z), 0xc4dceb, [0.34, 0.24, 0.34]);
  }
  b.done(); label('ti-glandular', 4, 4.9);

  // compound: many layers, tall at the base, flat at the surface
  b = start('ti-compound', 5); membrane(b);
  let y = 0;
  for (const [r, h, cols, rows, color, size] of [[0.72, 1.5, 11, 5, 0xc97f8d, [0.28, 0.42, 0.12]], [0.85, 1.05, 9, 5, 0xd98f92, [0.32, 0.32, 0.12]], [0.98, 0.9, 8, 4, 0xe3a199, [0.34, 0.28, 0.12]], [1.15, 0.6, 7, 4, 0xecb5a6, [0.4, 0.17, 0.1]], [1.35, 0.34, 6, 3, 0xf3cbbb, [0.45, 0.1, 0.08]]]) {
    sheetOf(b, { r, h, cols, rows, y, color, rnd, nucleus: onFace(r, 0.5, size) });
    y += h * 0.98;
  }
  b.done(); label('ti-compound', 5, 4.4);
  T.cap('Epithelial tissue · drawn from microscope figures, cells far larger than life', 0, TALL() ? 25 : 16.5);
}

// ---------- connective ----------
export function connective(T) {
  const start = (id, i, look) => bag(T, id, spot(i, 6), look);
  const label = (id, i) => { const p = spot(i, 6); T.label(id, p.x - 1.5, p.y + 5.1, 0, false); };
  const rnd = dice(23), R = (a, b) => a + (b - a) * rnd();
  const wave = (from, to, amp, turns, r, side = 7) => {
    const d = to.clone().sub(from), n = V(-d.y, d.x).normalize(), ph = R(0, 6);
    return buildTaperedTube(Array.from({ length: 13 }, (_, i) => from.clone().addScaledVector(d, i / 12).addScaledVector(n, amp * Math.sin((i / 12) * turns * 6.28 + ph)).add(V(0, 0, amp * 0.5 * Math.cos((i / 12) * turns * 6.28)))), () => r, 40, side);
  };
  const fibroblast = (b, p, a, k = 1) => { b.put(chip, p, 0xc98fb0, [1.15 * k, 0.26 * k, 0.2 * k], [0, 0, a]); b.put(chip, p.clone().add(V(0, 0, 0.12 * k)), NUCLEUS, [0.42 * k, 0.17 * k, 0.15 * k], [0, 0, a]); };

  // loose net of fibres with its cells
  let b = start('ti-areolar', 0);
  for (let i = 0; i < 11; i++) { const a = R(-0.7, 0.7) + (i % 3 ? 0 : 1.2), m = V(R(-2, 2), R(-2.2, 2.2), R(-2, 1.4)), d = V(Math.cos(a), Math.sin(a)).multiplyScalar(Math.min(5.6 / Math.abs(Math.cos(a)), 4 / Math.abs(Math.sin(a) || 1e-3), 6)); b.put(wave(m.clone().sub(d), m.clone().add(d), 0.3, 1.5, 0.24), V(0, 0), 0xe9a7a4); }
  for (let i = 0; i < 12; i++) { const a = R(0, 3.14), m = V(R(-3, 3), R(-2, 2), R(-1.6, 1.9)), d = V(Math.cos(a) * 3.4, Math.sin(a) * 2.8); b.put(wave(m.clone().sub(d), m.clone().add(d), 0.08, 2, 0.06, 5), V(0, 0), 0xd9b13b); }
  for (const [x, y, a] of [[-3.6, 2.2, 0.4], [0.6, 2.6, -0.3], [3.4, -0.6, 0.9], [-1.4, -2.6, 0.1]]) fibroblast(b, V(x, y, 2.3), a);
  for (const [x, y] of [[-3.4, -1.2], [3.2, 2.5]]) { b.put(ball, V(x, y, 2.1), 0xb9c6de, [0.85, 0.7, 0.5]); b.put(ball, V(x + 0.15, y, 2.45), NUCLEUS, [0.36, 0.28, 0.24]); }
  { const p = V(0.8, -0.5, 2.3); b.put(ball, p, 0xc4a0d8, [0.75, 0.62, 0.45]); for (let i = 0; i < 34; i++) { const t = i * 2.4, q = Math.sqrt(i / 34) * 0.62; b.put(chip, p.clone().add(V(Math.cos(t) * q, Math.sin(t) * q * 0.82, 0.42 * Math.sqrt(1 - q * q))), 0x6b3a94, [0.06, 0.06, 0.06]); } }
  b.done(); label('ti-areolar', 0);

  // fat cells: one big drop, the nucleus pushed to the edge
  b = start('ti-adipose', 1, { roughness: 0.3 });
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - (j % 2); i++) {
    const p = V((i - (5 - (j % 2)) / 2) * 1.95 + R(-0.12, 0.12), (j - 1.5) * 1.75, 1 - k * 1.75), r = R(0.98, 1.1), a = R(0, 6.28);
    b.put(ball, p, shade(0xf2d27a, R(0.92, 1.06)), [r, r * R(0.92, 1), r]);
    if (!k) b.put(chip, p.clone().add(V(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.66)), NUCLEUS, [0.3, 0.13, 0.12], [0, 0, a + Math.PI / 2]);
  }
  b.done(); label('ti-adipose', 1);

  // tendon: bundles side by side, fibroblasts in rows between them
  b = start('ti-dense-regular', 2);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 9; j++) b.put(buildTaperedTube(Array.from({ length: 15 }, (_, i) => V((i / 14 - 0.5) * 12, (j - 4) * 0.8 + 0.14 * Math.sin(i * 1.35 + k), 1.6 - k * 0.8)), () => 0.41, 56, 9), V(0, 0), shade(0xf0c7bb, R(0.92, 1.05)));
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) fibroblast(b, V((i - 1.5) * 3 + (j % 2) * 1.2 - 0.6, (j - 3.5) * 0.8, 1.93), 0, 0.72);
  b.done(); label('ti-dense-regular', 2);

  // skin: bundles in every direction
  b = start('ti-dense-irregular', 3);
  for (let i = 0; i < 44; i++) { const a = i * 1.1, m = V(R(-3, 3), R(-2.2, 2.2), 1.7 - (i / 44) * 3.6), c = Math.cos(a), s = Math.sin(a), L = Math.min(Math.abs((5.9 - Math.abs(m.x)) / (c || 1e-3)), Math.abs((3.7 - Math.abs(m.y)) / (s || 1e-3))), d = V(c * L, s * L); b.put(wave(m.clone().sub(d), m.clone().add(d), 0.16, 1.2, R(0.28, 0.42), 8), V(0, 0), shade(0xe6aca4, R(0.88, 1.08))); }
  for (const [x, y, a] of [[-3.8, 1.4, 1], [0.2, 2.5, 0.2], [2.6, -2, -0.6], [-1.6, -1.6, 0.6], [3.9, 1, 1.4]]) fibroblast(b, V(x, y, 2.35), a, 0.8);
  b.done(); label('ti-dense-irregular', 3);

  // cartilage: cells in pairs in small cavities of a firm matrix
  b = start('ti-cartilage', 4);
  b.put(new THREE.BoxGeometry(12, 7.6, 3.6), V(0, 0, 0), 0xa9c6d6);
  b.put(new THREE.BoxGeometry(12.1, 0.7, 3.7), V(0, 3.9, 0), 0xe6b7ae);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
    const p = V((i - 2) * 2.35 + (j % 2 ? 0.6 : -0.5), 2.4 - j * 1.75, 1.8), a = R(-0.5, 0.5), pair = (i + j) % 3 !== 0;
    b.put(ball, p, 0xd9e8ef, [pair ? 1.02 : 0.72, 0.64, 0.12], [0, 0, a]);
    for (const s of pair ? [-1, 1] : [0]) { const q = p.clone().add(V(Math.cos(a) * 0.44 * s, Math.sin(a) * 0.44 * s, 0.08)); b.put(ball, q, 0x86a9c4, [0.4, 0.46, 0.2], [0, 0, a]); b.put(chip, q.clone().add(V(0, 0, 0.16)), NUCLEUS, [0.17, 0.17, 0.1]); }
  }
  b.done(); label('ti-cartilage', 4);

  // bone: rings of matrix round a canal with its vessels, bone cells between the rings
  b = start('ti-bone', 5);
  b.put(new THREE.BoxGeometry(12, 7.8, 3.4), V(0, 0, 0), 0xd9c9a6);
  const osteon = (cx, cy, r, n) => {
    for (let i = 0; i < n; i++) { const o = r * (1 - i / (n + 1.2)), q = r * (1 - (i + 1) / (n + 1.2)); b.put(new THREE.CylinderGeometry(o, o, 0.1 + i * 0.05, 56).rotateX(Math.PI / 2), V(cx, cy, 1.75), i % 2 ? 0xe9dcc0 : 0xcfbb92);
      const m = Math.round((o + q) * 2.6); for (let k = 0; k < m; k++) { const a = (k / m) * 6.283 + i, p = V(cx + Math.cos(a) * (o + q) / 2, cy + Math.sin(a) * (o + q) / 2, 1.8 + i * 0.027); b.put(chip, p, 0x5e4a3a, [0.17, 0.075, 0.05], [0, 0, a + Math.PI / 2]); for (const s of [-1, 1]) b.put(new THREE.BoxGeometry(0.022, 0.34, 0.03), p.clone().add(V(Math.cos(a + s * 0.12) * 0.03, 0, 0)), 0x8a7458, [1, 1, 1], [0, 0, a + Math.PI / 2 + s * 0.35]); } }
    b.put(new THREE.CylinderGeometry(r / (n + 1.2), r / (n + 1.2), 0.5, 32).rotateX(Math.PI / 2), V(cx, cy, 1.8), 0x5a3a30);
    b.put(ball, V(cx - r * 0.055, cy, 2.05), 0xb03a2e, [r * 0.06, r * 0.06, 0.08]); b.put(ball, V(cx + r * 0.06, cy + r * 0.02, 2.05), 0x3f5f9e, [r * 0.07, r * 0.07, 0.08]);
  };
  osteon(-2.4, 0.2, 3.45, 6); osteon(3.35, 1.7, 2.1, 4); osteon(3.2, -2.35, 1.5, 3);
  b.done(); label('ti-bone', 5);
  T.cap('Connective tissue · cells spread out in fibres or matrix · drawn, not to scale', 0, TALL() ? 25 : 16.5);
}

// ---------- muscle and neural ----------
export function muscleNeural(T) {
  const label = (id, i) => { const p = spot(i, 4); T.label(id, p.x - 1.5, p.y + 5, 0, false); };
  const rnd = dice(41), R = (a, b) => a + (b - a) * rnd();
  // a fibre along `pts` with dark and light bands every `step` cm; `disc`: darker plate every so many cm
  const banded = (pts, r, step, light, dark, disc) => {
    const len = pts.at(-1).distanceTo(pts[0]), n = Math.ceil((len / step) * 6), g = buildTaperedTube(pts, r, n, 18), uv = g.attributes.uv, col = [], c = new THREE.Color();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = ((x / step) % 1 + 1) % 1; c.set(k < 0.5 ? dark : light); if (disc && Math.abs(((x - disc.at) / disc.every) - Math.round((x - disc.at) / disc.every)) * disc.every < 0.09) c.set(0x5a1f2a); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return uv && g;
  };
  let b = bag(T, 'ti-skeletal', spot(0, 4));
  for (const [y, z] of [[2.7, 0], [0.9, 0.7], [-0.9, 0.7], [-2.7, 0], [1.8, -1.4], [0, -1.2], [-1.8, -1.4]]) {
    b.put(banded([V(-6, y, z), V(-2, y, z), V(2, y, z), V(6, y, z)], () => 0.9, 0.42, 0xe08f86, 0xb5534f), V(0, 0), 0xffffff);
    if (z >= 0) for (let i = 0; i < 6; i++) { const a = R(-0.7, 0.9), x = (i - 2.5) * 1.95 + R(-0.4, 0.4); b.put(chip, V(x, y + Math.sin(a) * 0.88, z + Math.cos(a) * 0.88), NUCLEUS, [0.32, 0.13, 0.1], [-a, 0, 0]); }
  }
  b.done(); label('ti-skeletal', 0);

  b = bag(T, 'ti-smooth', spot(1, 4));
  for (let k = 0; k < 2; k++) for (let j = 0; j < 9; j++) for (let i = -1; i < 2; i++) {
    const x = i * 5.4 + (j % 2) * 2.7 - 1.35, y = (j - 4) * 0.78, z = 0.9 - k * 0.9;
    if (Math.abs(x) > 4.3) continue;
    b.put(buildTaperedTube([V(-2.9, 0), V(-1, 0.06), V(1, -0.06), V(2.9, 0)], t => 0.04 + 0.46 * Math.sin(Math.PI * t) ** 0.8, 40, 12), V(x, y, z), shade(0xd98c86, R(0.92, 1.08)));
    if (!k) b.put(chip, V(x, y, z + 0.4), NUCLEUS, [0.5, 0.15, 0.13]);
  }
  b.done(); label('ti-smooth', 1);

  b = bag(T, 'ti-cardiac', spot(2, 4));
  for (let j = 0; j < 4; j++) {
    const y = (j - 1.5) * 1.95, at = j % 2 ? 0.4 : 1.9, look = [0.46, 0xd8776f, 0xa8433f, { at, every: 3.4 }];
    b.put(banded([V(-6, y), V(-2, y + 0.1), V(2, y - 0.1), V(6, y)], () => 0.78, ...look), V(0, 0), 0xffffff);
    if (j < 3) for (const x of j % 2 ? [-3.9, 2.7] : [-1.5, 4.2]) b.put(banded([V(x - 1.5, y + 0.1), V(x - 0.5, y + 0.55), V(x + 0.5, y + 1.4), V(x + 1.5, y + 1.85)], () => 0.52, ...look), V(0, 0), 0xffffff); // branch to the next fibre
    for (let n = -2; n < 3; n++) { const x = at + (n + 0.5) * 3.4; if (Math.abs(x) < 5.4) b.put(chip, V(x, y, 0.74), NUCLEUS, [0.42, 0.24, 0.14]); }
  }
  b.done(); label('ti-cardiac', 2);

  // a real traced nerve cell (the one of the Neuron view) with drawn supporting cells round it
  b = bag(T, 'ti-neural', spot(3, 4));
  const pts = NEURON_TREE.flatMap(l => { const o = []; for (let i = 0; i < l.length; i += 4) o.push([l[i], l[i + 1]]); return o; }), K = Math.min(11.5 / (Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0]))), 9.6 / (Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))));
  const mid = V((Math.max(...pts.map(p => p[0])) + Math.min(...pts.map(p => p[0]))) / 2, (Math.max(...pts.map(p => p[1])) + Math.min(...pts.map(p => p[1]))) / 2);
  for (const l of NEURON_TREE) {
    const q = []; for (let i = 0; i < l.length; i += 4) q.push(V((l[i] - mid.x) * K, (l[i + 1] - mid.y) * K, l[i + 2] * K));
    if (q.length > 1) b.put(buildTaperedTube(q, t => 0.045 + 0.13 * (1 - t) ** 3 * (l[3] > 5 ? 2 : 0.5), 60, 8), V(0, 0), 0xd9b24a);
  }
  const soma = V(-mid.x * K, -mid.y * K);
  b.put(ball, soma, 0xd9b24a, [0.75, 0.8, 0.62]); b.put(ball, soma.clone().add(V(0, 0, 0.5)), NUCLEUS, [0.32, 0.32, 0.22]);
  b.done(); T.label('ti-neural', spot(3, 4).x + soma.x, spot(3, 4).y + soma.y, 0.7, false);
  b = bag(T, 'ti-neuroglia', spot(3, 4));
  const glia = [[-4.6, 3], [3.6, 3.4], [-4.4, -3.2], [3.9, -2.9], [-1.8, 1.4]];
  for (const [x, y] of glia) { b.put(ball, V(x, y), 0x7fa8a0, [0.34, 0.34, 0.3]); b.put(chip, V(x, y, 0.22), NUCLEUS, [0.17, 0.17, 0.12]); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + R(-0.2, 0.2), L = R(0.8, 1.2); b.put(buildTaperedTube([V(x, y), V(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5, R(-0.2, 0.2)), V(x + Math.cos(a + 0.2) * L, y + Math.sin(a + 0.2) * L, R(-0.4, 0.4))], t => 0.085 * (1 - t) + 0.015, 10, 6), V(0, 0), 0x8fb8ae); } }
  b.done(); T.label('ti-neuroglia', spot(3, 4).x + glia[3][0], spot(3, 4).y + glia[3][1], 0.4, false);
  T.cap('Muscle and neural tissue · the neuron is traced from a real one, the rest drawn', 0, TALL() ? 30 : 16.5);
}
