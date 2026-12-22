// Inner ear (cochlea, vestibule, semicircular canals) for assets/ear.glb, from NIH 3D 3DPX-002432 by nevitdilmen (CC BY 4.0): one closed
// surface of a RIGHT ear, upright, in mm. The bony nerve canal is trimmed off and closed, the scan roughness smoothed, the surface cut into the three parts.
import { THREE, read, weld, simplify } from './lib.mjs';
const V = THREE.Vector3;

// Fit to the ear already in the scene: true size (mm → cm), no turning. The oval window (side wall of the vestibule, source mm
// 48.35, 13.8, −100.8) goes on the footplate of the right stapes (−6.28, 27.05, −1.97). The model's own nerve canal then lies on the real nerve.
const OFFSET = [-11.115, 25.67, 8.11], MID = -2.2;

// cut planes, source mm: [normal, a point on it]
const P = {
  ampullae: [[-1, 1, 0], [48.2, 17, 0]], crus: [[0, 1, -1], [0, 15.6, -105]], posterior: [[0, -1, -0.35], [0, 12.6, -103.6]], back: [[0, 0, -1], [0, 0, -107.9]], lateral: [[-1, 0, 0], [47.9, 0, 0]],
  basal: [[0.5, -0.5, 0.7], [50.5, 11.9, -99.5]], upper: [[1, 0, 1], [51.2, 0, -98.8]], low: [[0, 1, 0], [0, 13.3, 0]],
  canalV: [[1, 0.33, 0], [52.1, 13.5, 0]], canalC: [[0, 0, -1], [0, 0, -97.95]], neck: [[1, 0, 1], [50, 0, -98.9]], neckTop: [[0, 1, 0], [0, 15.4, 0]],
};
const past = (k, c) => P[k][0].reduce((s, n, i) => s + n * (c[i] - P[k][1][i]), 0) > 0;
const nerveCanal = c => (past('canalV', c) || past('upper', c) || (past('neck', c) && past('neckTop', c))) && past('canalC', c) && c[1] > 12.75 && c[2] > -104;
const partOf = c => (past('ampullae', c) && c[2] > -104.8) || c[1] > 18.6 || (past('crus', c) && c[2] < -104) || (past('posterior', c) && c[2] < -102.5) || past('back', c) || (past('lateral', c) && c[2] < -102.5) ? 'ear-semicircular-canals'
  : past(past('low', c) ? 'upper' : 'basal', c) ? 'ear-cochlea' : 'ear-vestibule';

const centre = (m, i) => [0, 1, 2].map(k => (m.pos[m.idx[i] * 3 + k] + m.pos[m.idx[i + 1] * 3 + k] + m.pos[m.idx[i + 2] * 3 + k]) / 3);
const keep = (m, test) => { const idx = []; for (let i = 0; i < m.idx.length; i += 3) if (test(i)) idx.push(...m.idx.slice(i, i + 3)); return weld({ ...m, idx }); };

// adds edges along the planes; removes nothing
function split(m, planes) {
  for (const k of planes) {
    const pos = [...m.pos], idx = [], made = new Map(), [n, p] = P[k], s = [];
    for (let i = 0; i < pos.length; i += 3) s.push(n[0] * (pos[i] - p[0]) + n[1] * (pos[i + 1] - p[1]) + n[2] * (pos[i + 2] - p[2]));
    const mid = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!made.has(key)) { const t = s[a] / (s[a] - s[b]); made.set(key, pos.length / 3); for (let c = 0; c < 3; c++) pos.push(pos[a * 3 + c] + (pos[b * 3 + c] - pos[a * 3 + c]) * t); }
      return made.get(key);
    };
    for (let i = 0; i < m.idx.length; i += 3) {
      const t = m.idx.slice(i, i + 3), g = t.map(v => s[v] >= 0), c = g.filter(Boolean).length;
      if (c === 0 || c === 3) { idx.push(...t); continue; }
      const o = g.findIndex(x => x === (c === 1)), [a, b, e] = [t[o], t[(o + 1) % 3], t[(o + 2) % 3]], u = mid(a, b), w = mid(a, e);
      idx.push(a, u, w, u, b, e, u, e, w);
    }
    m = { ...m, pos, idx };
  }
  return m;
}

const ringOf = m => { const r = Array.from({ length: m.pos.length / 3 }, () => new Set()); for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = m.idx.slice(i, i + 3); r[a].add(b).add(c); r[b].add(a).add(c); r[c].add(a).add(b); } return r; };
// moves each point towards the mean of its neighbours by force(point, round)
function relax(m, rounds, force) {
  const ring = ringOf(m);
  let p = m.pos;
  for (let k = 0; k < rounds; k++) {
    const q = [...p];
    ring.forEach((r, i) => { const f = force(i, k); if (f && r.size) for (let c = 0; c < 3; c++) { let s = 0; for (const j of r) s += p[j * 3 + c]; q[i * 3 + c] += f * (s / r.size - p[i * 3 + c]); } });
    p = q;
  }
  return { ...m, pos: p };
}

function biggestPiece(m) {
  const up = [...Array(m.pos.length / 3).keys()], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, n = {};
  for (let i = 0; i < m.idx.length; i += 3) { up[root(m.idx[i])] = root(m.idx[i + 1]); up[root(m.idx[i + 1])] = root(m.idx[i + 2]); }
  for (let i = 0; i < m.idx.length; i += 3) n[root(m.idx[i])] = (n[root(m.idx[i])] ?? 0) + 1;
  const best = +Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return keep(m, i => root(m.idx[i]) === best);
}

// closes every hole with a fan; returns the closed mesh and the points of the lids
function close(m) {
  const pos = [...m.pos], idx = [...m.idx], open = new Map(), lids = [];
  for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map(t => t.map(k => idx[i + k]))) if (!open.delete(`${b}_${a}`)) open.set(`${a}_${b}`, [b, a]);
  const next = new Map(open.values());
  console.assert(next.size === open.size, 'a hole touches itself');
  while (next.size) {
    const loop = [];
    for (let i = next.keys().next().value; next.has(i);) { loop.push(i); const t = next.get(i); next.delete(i); i = t; }
    const pts = loop.map(i => new V().fromArray(pos, i * 3)), c = pts.reduce((s, p) => s.add(p), new V()).divideScalar(pts.length), k = pos.length / 3;
    pos.push(...c);
    loop.forEach((a, i) => idx.push(a, loop[(i + 1) % loop.length], k));
    lids.push(c, ...pts.map((_, i) => new V().fromArray(pos, loop[i] * 3)));
  }
  return [{ ...m, pos, idx }, lids];
}

/** [{name: 'ear-cochlea|l', …}, …]: the three parts of both ears in scene cm (the left ear is the mirrored right one). */
export async function innerEar() {
  let [m] = await read('tools/atlas/src/nih/cochlea_and_semicircular_canals-nih3d.glb', new THREE.Matrix4()), lids;
  m = split(weld(m), ['canalV', 'canalC', 'upper', 'neck', 'neckTop']);
  m = biggestPiece(keep(m, i => !nerveCanal(centre(m, i))));
  [m, lids] = close(m);
  m = relax(m, 24, (i, k) => (k % 2 ? -0.53 : 0.5)); // in and out again, so the size stays
  const near = Array.from({ length: m.pos.length / 3 }, (_, i) => { const v = new V().fromArray(m.pos, i * 3); return Math.max(0, 1 - Math.min(...lids.map(l => l.distanceTo(v)))); });
  m = relax(m, 40, i => 0.6 * near[i]); // rounds off the lids, fading out 1 mm from them
  m = split(simplify(m, 14000, 0.004), ['ampullae', 'crus', 'posterior', 'back', 'lateral', 'basal', 'upper', 'low']);
  const out = [];
  for (const id of ['ear-cochlea', 'ear-semicircular-canals', 'ear-vestibule']) {
    const p = keep(m, i => partOf(centre(m, i)) === id), right = p.pos.map((c, i) => c / 10 + OFFSET[i % 3]);
    const left = right.map((c, i) => (i % 3 ? c : 2 * MID - c)), flipped = p.idx.map((_, i) => p.idx[i - (i % 3) + [0, 2, 1][i % 3]]);
    out.push({ name: `${id}|l`, pos: left, idx: flipped }, { name: `${id}|r`, pos: right, idx: p.idx });
  }
  return out;
}
