// Builds assets/brain-inside.glb: Z-Anatomy ventricles, dural folds, spinal dura, callosum, thalamus, limbic parts and the real spinal cord
// (CC BY-SA 4.0), in scene cm, plus their mid-sagittal cut faces and a magnified slice of the cord. Run from the project root: node tools/atlas/brain.mjs
// The cord centreline it prints is the CORD table in anatomy-brain.js.
import { THREE, Z_ANATOMY, read, weld, move, merge, box, cut, simplify, smooth, write } from './lib.mjs';
const MX = -2.2, V = THREE.Vector3;
const z = await read('tools/atlas/src/NervousSystem100.glb', Z_ANATOMY);
const get = re => { const l = z.filter(m => re.test(m.name)); console.assert(l.length, 'missing', re); return merge('', l); };

// [mesh name, source, triangles, cut at the midline?]
const PARTS = [
  ['ventricles|lateral', /^Lateral_ventricle[lr]$/, 6000],
  ['ventricles|third', /^Third_ventricle$/, 2500, true],
  ['ventricles|aqueduct', /^Aqueduct_of_midbrain$/, 460, true],
  ['ventricles|fourth', /^Fourth_ventricle$/, 3000, true],
  ['ventricles|choroid', /^Choroid_plexus[lr]$/, 3000],
  ['dura-mater|falx', /^Falx_cerebri$/, 5000],
  ['dura-mater|tentorium', /^Tentorium_cerebelli[lr]$/, 4000],
  ['dura-mater|spinal', /^Spinal_dura$/, 7000],
  ['corpus-callosum|', /^Corpus_callosum$/, 4000, true],
  ['septum|', /^Septum_pellucidum$/, 2400, true],
  ['thalamus|', /^Thalamus[lr]$/, 1516], // coarse: smoothed below
  ['limbic-system|fornix', /^Fornix[lr]$/, 3000, true],
  ['limbic-system|hippocampus', /^Hippocampus[lr]$/, 2040],
  ['limbic-system|amygdala', /^Amygdaloid_body[lr]$/, 768],
  ['spinal-cord|', /^White_matter_of_spinal_cord$/, 9000, true],
  ['cord-grey-matter|', /^(Anterior|Posterior)_horn_of_spinal_cord$/, 9000],
  ['cord-central-canal|', /^Central_canal'?$/, 1500, true],
  ['cord-dorsal-root|', /^Posterior_root_of_spinal_nerve[lr]$/, 12096],
  ['cord-ventral-root|', /^Anterior_root_of_spinal_nerve[lr]$/, 13248],
  ['cord-dorsal-ganglion|', /^Spinal_ganglion[lr]$/, 3360],
  ['cauda-equina|', /^Cauda_equina$/, 10000],
];
// x = MX → z = 0, keeping the patient's right half (lib cut() keeps z ≤ 0), and back
const toZ = new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(-MX, 0, 0));
const out = [];
for (const [name, re, n, sliced] of PARTS) {
  let m = { ...get(re), name };
  if (name === 'thalamus|') m = smooth(m);
  out.push(simplify(m, name === 'thalamus|' ? 6100 : n, 0.005));
  if (!sliced) continue;
  const face = cut(move(m, toZ))[1];
  if (face.idx.length) out.push({ ...move(face, toZ.clone().invert()), name: name + '-cut' });
}

// ---------- magnified slice of the cord: real outlines at one lower-cervical root level, ×N ----------
const N = 3.5;
const comps = m => {
  const w = weld(m, 1e-3), par = [...Array(w.pos.length / 3).keys()], f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let i = 0; i < w.idx.length; i += 3) for (const k of [1, 2]) par[f(w.idx[i + k])] = f(w.idx[i]);
  const g = new Map();
  for (let i = 0; i < w.idx.length; i += 3) { const k = f(w.idx[i]); (g.get(k) ?? g.set(k, []).get(k)).push(...w.idx.slice(i, i + 3)); }
  return [...g.values()].map(idx => ({ pos: idx.flatMap(i => w.pos.slice(i * 3, i * 3 + 3)), idx: idx.map((_, i) => i) }));
};
// the root level nearest y 15 (C6/C7: the roots there run almost level), one component per side
const level = re => merge('', [/l$/, /r$/].map(s => comps(get(new RegExp(re.source + s.source))).sort((a, b) => Math.abs(box(a).getCenter(new V()).y - 15) - Math.abs(box(b).getCenter(new V()).y - 15))[0]));
const roots = { 'cord-dorsal-root': level(/^Posterior_root_of_spinal_nerve/), 'cord-ventral-root': level(/^Anterior_root_of_spinal_nerve/), 'cord-dorsal-ganglion': level(/^Spinal_ganglion/) };
const attach = Object.values(roots).flatMap(m => m.pos.flatMap((c, i) => (i % 3 === 0 && Math.abs(c - MX) < 0.55 ? [m.pos[i + 1]] : [])));
const y0 = attach.reduce((a, b) => a + b, 0) / attach.length;
const white = get(/^White_matter_of_spinal_cord$/);
const slab = white.pos.flatMap((c, i) => (i % 3 === 2 && Math.abs(white.pos[i - 1] - y0) < 0.3 ? [c] : []));
const zc = (Math.min(...slab) + Math.max(...slab)) / 2;
// local frame: x = left, y = posterior (back of the cord up), z = up the body (towards the viewer)
const local = new THREE.Matrix4().set(N, 0, 0, -MX * N, 0, 0, -N, zc * N, 0, N, 0, -y0 * N, 0, 0, 0, 1);
// a flat cut face given a thickness: the face, a copy `d` behind it, and walls along its rim
const slice = (name, re, front, d = 0.8) => {
  const f = weld(cut(move(get(re), local))[1]), n = f.pos.length / 3, edges = new Map();
  console.assert(n > 2, 'no slice for', name);
  const pos = [...f.pos.map((c, i) => (i % 3 === 2 ? front : c)), ...f.pos.map((c, i) => (i % 3 === 2 ? front - d : c))], idx = [...f.idx];
  for (let i = 0; i < f.idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = f.idx[i + a], q = f.idx[i + b]; if (!edges.delete(`${q}_${p}`)) edges.set(`${p}_${q}`, [p, q]); }
  for (const [p, q] of edges.values()) idx.push(p, p + n, q, q, p + n, q + n);
  return { name: 'section|' + name, pos, idx };
};
out.push(slice('cord-white-matter', /^White_matter_of_spinal_cord$/, 0), slice('cord-grey-matter', /^(Anterior|Posterior)_horn_of_spinal_cord$/, 0.08), slice('cord-central-canal', /^Central_canal$/, 0.16));
// roots and ganglia: the real meshes of that one level, flattened into the slice
for (const [name, m] of Object.entries(roots)) {
  const s = move(m, local);
  s.pos = s.pos.map((c, i) => (i % 3 === 2 ? c * 0.25 - 0.4 : c));
  out.push(simplify({ ...s, name: 'section|' + name }, 1500, 0.005));
}
console.log(`slice at y ${y0.toFixed(2)} (z ${zc.toFixed(2)}), magnified ×${N}`);

// ---------- checks ----------
const near = (a, b) => { let best = 1e18; for (let i = 0; i < a.pos.length; i += 3) for (let j = 0; j < b.pos.length; j += 3) best = Math.min(best, (a.pos[i] - b.pos[j]) ** 2 + (a.pos[i + 1] - b.pos[j + 1]) ** 2 + (a.pos[i + 2] - b.pos[j + 2]) ** 2); return Math.sqrt(best); };
const bp = await read('assets/brain-bp3d.glb', new THREE.Matrix4()), B = re => merge('', bp.filter(m => re.test(m.name)));
// same-frame check: how far each new vertex is from its BodyParts3D twin in brain-bp3d.glb (median / worst, cm)
const twin = (label, re, twinRe) => {
  const a = get(re), b = B(twinRe), d = [];
  for (let i = 0; i < a.pos.length; i += 3 * 17) d.push(near({ pos: a.pos.slice(i, i + 3) }, b));
  d.sort((p, q) => p - q);
  console.log(`twin ${label}: median ${d[d.length >> 1].toFixed(2)} max ${d.at(-1).toFixed(2)}`);
  console.assert(d[d.length >> 1] < 0.15, label, 'is not in the frame of the present brain');
};
twin('lateral ventricles', /^Lateral_ventricle/, /^lat\|/); twin('third', /^Third_ventricle$/, /^v3$/); twin('fourth', /^Fourth_ventricle$/, /^v4$/);
twin('hippocampus', /^Hippocampus/, /^hip\|/); twin('midbrain', /^Midbrain/, /^mid\|[LR]$/); twin('medulla', /^Medulla_oblongata/, /^med\|[LR]$/);
const O = re => out.find(m => m.name === re);
for (const [a, b, max] of [
  [O('thalamus|'), B(/^mid\|[LR]$/), 0.15], [O('corpus-callosum|'), B(/^wm\|/), 0.15], [O('spinal-cord|'), B(/^med\|[LR]$/), 0.15],
  [O('cord-dorsal-root|'), O('spinal-cord|'), 0.15], [O('cord-ventral-root|'), O('spinal-cord|'), 0.15], [O('cord-dorsal-ganglion|'), O('cord-dorsal-root|'), 0.15],
  [O('cauda-equina|'), O('spinal-cord|'), 0.3], [O('dura-mater|falx'), O('dura-mater|tentorium'), 0.3],
]) { const d = near(a, b); console.log(`gap ${a.name} → ${b.name || 'brain-bp3d'} ${d.toFixed(3)}`); console.assert(d < max, 'floating', a.name, d); }

// cord centreline for the app: [y, z] every 2 cm
const rows = [];
for (let y = 23; y >= -23; y -= 2) { const s = white.pos.flatMap((c, i) => (i % 3 === 2 && Math.abs(white.pos[i - 1] - y) < 0.5 ? [c] : [])); rows.push([y, +((Math.min(...s) + Math.max(...s)) / 2).toFixed(2)]); }
console.log('CORD', JSON.stringify(rows), 'white matter y', box(white).min.y.toFixed(1), box(white).max.y.toFixed(1));
write('assets/brain-inside.glb', out, 'Z-Anatomy NervousSystem100 (CC BY-SA 4.0)');
