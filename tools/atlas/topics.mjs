// assets/topics.glb: parts of the extra teaching views (anatomy-topics.js), each around its own origin, cut face towards +z.
// adrenal ×9 (Z-Anatomy, organs.glb) · ovary ×6 (HuBMAP) and testis ×4 (BodyParts3D), from reproductive-bp3d.glb · foetus = sculpted here, no free scan exists.
// Mesh names: topic|part. Run: node tools/atlas/topics.mjs, then node tools/atlas/bake-ao.mjs topics
import { THREE, box, cut, merge, move, read, simplify, smooth, weld, write } from './lib.mjs';

const ONE = new THREE.Matrix4(), out = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
const put = (name, m) => out.push({ ...m, name });
// centre of the mesh to the origin, turned by euler, times k
function pose(m, k, euler = [0, 0, 0], at = box(m).getCenter(V())) {
  return move(m, new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...euler))).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z)));
}
/** The cut face again as flat layers lying one on the other: layer i = everything deeper than depths[i] below the outline. */
function layers(face, depths, h) {
  const edge = new Map(), key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`), f = weld(face, 1e-3);
  for (let i = 0; i < f.idx.length; i += 3) for (let k = 0; k < 3; k++) { const e = key(f.idx[i + k], f.idx[i + (k + 1) % 3]); edge.set(e, (edge.get(e) ?? 0) + 1); }
  const seg = [...edge].filter(([, n]) => n === 1).map(([e]) => e.split('_').flatMap(i => [f.pos[i * 3], f.pos[i * 3 + 1]]));
  const b = box(f), nx = Math.ceil((b.max.x - b.min.x) / h) + 3, ny = Math.ceil((b.max.y - b.min.y) / h) + 3, D = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = b.min.x + (i - 1) * h, y = b.min.y + (j - 1) * h; let d = 1e9, odd = false;
    for (const [ax, ay, bx, by] of seg) {
      const ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
      d = Math.min(d, Math.hypot(x - ax - t * ux, y - ay - t * uy));
      if ((ay > y) !== (by > y) && x < (ux * (y - ay)) / uy + ax) odd = !odd;
    }
    D[j * nx + i] = odd ? d : -d;
  }
  return depths.map((lim, n) => { // marching squares, filled
    const pos = [], idx = [], P = (i, j) => [b.min.x + (i - 1) * h, b.min.y + (j - 1) * h, D[j * nx + i] - lim];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) for (const tri of [[P(i, j), P(i + 1, j), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i, j + 1)]]) {
      const poly = [];
      tri.forEach((p, k) => { const q = tri[(k + 1) % 3]; if (p[2] > 0) poly.push(p); if ((p[2] > 0) !== (q[2] > 0)) { const t = p[2] / (p[2] - q[2]); poly.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
      const o = pos.length / 3; for (const p of poly) pos.push(p[0], p[1], 0.012 * n);
      for (let k = 2; k < poly.length; k++) idx.push(o, o + k - 1, o + k);
    }
    return weld({ name: '', pos, idx }, h * 0.02);
  });
}

// ---- adrenal gland, cut along its long axis ----
const organs = await read('assets/organs.glb', ONE), adrenal = organs.find(m => m.name === 'adrenal_gland_left');
{
  const [half, face] = cut(pose(adrenal, 9, JSON.parse(process.env.ADRENAL ?? '[0,0,0]')));
  put('adrenal|half', half);
  layers(face, [0, 0.45, 1.1, 4.7, 5.8], 0.34).forEach((m, i) => m.idx.length && put('adrenal|' + ['capsule', 'glomerulosa', 'fasciculata', 'reticularis', 'medulla'][i], m));
}
// ---- ovary and testis ----
const rep = await read('assets/reproductive-bp3d.glb', ONE), get = n => rep.find(m => m.name === n);
{
  const o = smooth(simplify(weld(get('rep-ovary|VH_F_left_ovary'), 1e-3), 4000)), c = box(o).getCenter(V());
  let xx = 0, yy = 0, xy = 0; for (let i = 0; i < o.pos.length; i += 3) { const x = o.pos[i] - c.x, y = o.pos[i + 1] - c.y; xx += x * x; yy += y * y; xy += x * y; }
  const [half, face] = cut(pose(o, 6, [0, 0, -0.5 * Math.atan2(2 * xy, xx - yy)])); // its long side level
  put('ovary|half', half);
  layers(face, [0, 0.3, 2.3], 0.2).forEach((m, i) => put('ovary|' + ['capsule', 'cortex', 'medulla'][i], m));
}
{
  const t = get('rep-testis|Testisl'), e = get('rep-epididymis|Epididymisl'), v = get('rep-vas-deferens|Ductus_deferensl'), at = box(t).getCenter(V()), turn = [0, -Math.PI / 2, 0]; // seen from its side: the epididymis lies behind it
  const [half, face] = cut(pose(t, 4.4, turn, at));
  put('testis|half', half);
  layers(face, [0, 0.28], 0.2).forEach((m, i) => put('testis|' + ['tunica', 'inside'][i], m));
  put('testis|epididymis', pose(e, 4.4, turn, at));
  const up = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, -9, 0)); // only the first stretch of the vas, cut level
  const [low, end] = cut(move(pose(v, 4.4, turn, at), up));
  put('testis|vas', move(merge('vas', [low, end]), up.clone().invert()));
}

// ---- foetus: a smooth union of round cones, head up here; the view turns it head down ----
{
  const parts = [], cone = (a, b, ra, rb, k = 0.35) => parts.push({ a: V(...a), b: V(...b), ra, rb, k }), ball = (c, r, k = 0.3) => parts.push({ c: V(...c), r: V(...r), k });
  ball([-0.35, 4.3, 0], [2.35, 2.15, 1.85]); ball([-1.75, 3.25, 0], [1.05, 1.15, 1.1], 0.5); ball([-2.95, 3.62, 0], [0.32, 0.3, 0.3], 0.25); ball([-2.55, 4.55, 0], [0.5, 0.6, 1.1], 0.4); // skull, face, nose, forehead
  ball([-2.75, 2.95, 0], [0.24, 0.13, 0.42], 0.12); ball([-2.68, 2.7, 0], [0.24, 0.13, 0.36], 0.12); ball([-2.3, 2.3, 0], [0.4, 0.32, 0.45], 0.25); // lips, chin
  cone([-0.2, 2.8, 0], [0.5, 1.3, 0], 1.0, 1.35, 0.5); cone([0.6, 1.2, 0], [1.25, -0.9, 0], 1.55, 1.85, 0.5); cone([1.25, -0.9, 0], [0.75, -3.0, 0], 1.85, 1.7, 0.5); ball([-0.5, -0.9, 0], [1.6, 1.9, 1.6], 0.5);
  for (const s of [-1, 1]) {
    ball([-2.28, 3.85, s * 0.72], [0.34, 0.24, 0.42], 0.16); ball([-1.75, 2.95, s * 0.75], [0.7, 0.6, 0.6], 0.35); // closed eye, cheek
    ball([0.05, 3.75, s * 1.8], [0.42, 0.62, 0.2], 0.1); ball([-0.1, 3.75, s * 1.98], [0.18, 0.34, 0.12], -0.12); // ear and its hollow
    const far = s < 0 ? 0.45 : 0; // the two sides are not mirror images, so knees and hands do not meet
    cone([0.6, -3.2, s * 0.85], [-2.6, -1.9 - far, s * 1.45], 1.12, 0.72); cone([-2.6, -1.9 - far, s * 1.45], [-1.35, -4.75, s * 0.75], 0.68, 0.4); cone([-1.25, -4.95, s * 0.75], [-2.65, -5.35 - far * 0.6, s * 0.7], 0.4, 0.3, 0.25);
    for (let i = 0; i < 5; i++) ball([-2.95 + i * 0.03, -5.36 - far * 0.6, s * (0.42 + i * 0.14)], [i ? 0.13 : 0.18, 0.12, 0.09], 0.05);
    cone([0.35, 0.95, s * 1.45], [-1.15, -0.55 + far, s * 2.0], 0.68, 0.48); cone([-1.15, -0.55 + far, s * 2.0], [-2.55, 1.05 + far, s * 1.25], 0.46, 0.3); ball([-2.8, 1.4 + far, s * 1.1], [0.36, 0.42, 0.28], 0.15);
    for (let i = 0; i < 4; i++) cone([-2.9, 1.62 + far, s * (0.86 + i * 0.15)], [-3.2, 2.0 + far - i * 0.05, s * (0.74 + i * 0.15)], 0.105, 0.085, 0.05);
    cone([-2.75, 1.3 + far, s * 0.82], [-3.1, 1.52 + far, s * 0.5], 0.12, 0.09, 0.06);
  }
  const p = V(), ba = V(), pa = V(), sd = q => {
    let d = 9;
    for (const s of parts) {
      let e;
      if (s.c) { pa.subVectors(q, s.c).divide(s.r); const l = pa.length(); e = l < 1e-6 ? -Math.min(s.r.x, s.r.y, s.r.z) : (l * (l - 1)) / pa.divide(s.r).length(); }
      else { ba.subVectors(s.b, s.a); const t = Math.min(1, Math.max(0, pa.subVectors(q, s.a).dot(ba) / ba.lengthSq())); e = pa.addScaledVector(ba, -t).length() - (s.ra + (s.rb - s.ra) * t); }
      if (s.k < 0) { const h = Math.max(-s.k - Math.abs(d + e), 0) / -s.k; d = Math.max(d, -e) + (h * h * -s.k) / 4; continue; } // carve
      const h = Math.max(s.k - Math.abs(d - e), 0) / s.k; d = Math.min(d, e) - (h * h * s.k) / 4;
    }
    return d;
  };
  // surface nets: one vertex per grid cell the surface crosses
  const h = 0.085, lo = V(-4, -6.2, -3), n = [Math.ceil(7.5 / h), Math.ceil(13.2 / h), Math.ceil(6 / h)], at = (i, j, k) => (k * n[1] + j) * n[0] + i, D = new Float32Array(n[0] * n[1] * n[2]).fill(1);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[at(i, j, k)] = sd(p.set(lo.x + i * h, lo.y + j * h, lo.z + k * h));
  const id = new Int32Array(D.length).fill(-1), pos = [], idx = [], C = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, (c >> 1) & 1, c >> 2]), E = [];
  for (let a = 0; a < 8; a++) for (const x of [1, 2, 4]) if (!(a & x)) E.push([a, a | x]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const d = C.map(c => D[at(i + c[0], j + c[1], k + c[2])]); let m = 0; const s = [0, 0, 0];
    for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); m++; for (let c = 0; c < 3; c++) s[c] += C[a][c] + (C[b][c] - C[a][c]) * t; }
    if (!m) continue;
    id[at(i, j, k)] = pos.length / 3; pos.push(lo.x + (i + s[0] / m) * h, lo.y + (j + s[1] / m) * h, lo.z + (k + s[2] / m) * h);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (const [x, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) {
    const a = D[at(i, j, k)] < 0, b = D[at(i + x[0], j + x[1], k + x[2])] < 0; if (a === b) continue;
    const c = (p, q) => id[at(i - p * u[0] - q * v[0], j - p * u[1] - q * v[1], k - p * u[2] - q * v[2])], q = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)]; if (a) q.reverse();
    idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  put('foetus|skin', simplify({ name: 'foetus', pos, idx }, 30000, 0.002));
}
write('assets/topics.glb', out, 'Z-Anatomy (CC BY-SA 4.0), BodyParts3D, (c) DBCLS (CC BY 4.0), HuBMAP HRA (CC BY 4.0); foetus modelled');
for (const m of out) console.log(m.name, m.idx.length / 3, box(m).getSize(V()).toArray().map(x => x.toFixed(1)).join(' × '));
