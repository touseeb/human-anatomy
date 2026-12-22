// Shared mesh helpers for the build scripts in this folder (build time only, never shipped).
// A mesh here is { name, pos: [x,y,z,…] in cm, idx: [a,b,c,…] }.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as THREE from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/build/three.module.js';
import { GLTFLoader } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
export { THREE };

// Z-Anatomy metres → scene cm (same as pull.mjs and anatomy-body.js)
export const Z_ANATOMY = new THREE.Matrix4().set(100, 0, 0, -2.2, 0, 100, 0, -131.05, 0, 0, 100, -1.5, 0, 0, 0, 1);
export const CM = new THREE.Matrix4().makeScale(100, 100, 100);

export async function read(file, matrix = CM) {
  const b = fs.readFileSync(file), v = new THREE.Vector3(), out = [];
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position, m = matrix.clone().multiply(o.matrixWorld), pos = [];
    for (let i = 0; i < a.count; i++) pos.push(...v.fromBufferAttribute(a, i).applyMatrix4(m));
    out.push({ name: o.name, pos, idx: o.geometry.index ? Array.from(o.geometry.index.array) : [...Array(a.count).keys()] });
  });
  return out;
}

export const merge = (name, list) => {
  const pos = [], idx = [];
  for (const m of list) { const b = pos.length / 3; for (const c of m.pos) pos.push(c); for (const i of m.idx) idx.push(i + b); }
  return { name, pos, idx };
};
export const move = (m, matrix) => {
  const v = new THREE.Vector3(), pos = [];
  for (let i = 0; i < m.pos.length; i += 3) pos.push(...v.fromArray(m.pos, i).applyMatrix4(matrix));
  return { ...m, pos };
};
// One vertex per grid cell of size h (their mean): joins split vertices, drops collapsed triangles and unused vertices
export function weld(m, h = 1e-4) {
  const cell = new Map(), sum = [], idx = [];
  const at = i => {
    const q = [0, 1, 2].map(k => m.pos[i * 3 + k]), id = q.map(c => Math.round(c / h)).join();
    if (!cell.has(id)) { cell.set(id, sum.length); sum.push([0, 0, 0, 0]); }
    const s = sum[cell.get(id)];
    q.forEach((c, k) => (s[k] += c)); s[3]++;
    return cell.get(id);
  };
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [at(m.idx[i]), at(m.idx[i + 1]), at(m.idx[i + 2])];
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) idx.push(...t);
  }
  return { ...m, pos: sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), idx };
}
export const box = m => new THREE.Box3().setFromArray(m.pos);
export const tris = m => m.idx.length / 3;

/**
 * Cuts a closed mesh with the plane z = 0, keeps z ≤ 0 and closes the cut. Returns [the open part, the flat cut face].
 * The face is filled in with the even-odd rule, so a hollow part keeps its hole. `gap` = longest break in an outline that is bridged (cm).
 */
export function cut(m, gap = 0.15) {
  const w = weld(m), pos = [...w.pos], idx = [], mid = new Map(), next = new Map();
  const z = i => pos[i * 3 + 2];
  for (let i = 2; i < pos.length; i += 3) if (Math.abs(pos[i]) < 1e-6) pos[i] = -1e-6; // no vertex exactly on the plane
  const cross = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!mid.has(key)) {
      const t = z(a) / (z(a) - z(b));
      mid.set(key, pos.length / 3);
      pos.push(pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t, pos[a * 3 + 1] + (pos[b * 3 + 1] - pos[a * 3 + 1]) * t, 0);
    }
    return mid.get(key);
  };
  for (let i = 0; i < w.idx.length; i += 3) {
    let t = w.idx.slice(i, i + 3);
    const inside = t.filter(j => z(j) < 0).length;
    if (inside === 3) idx.push(...t);
    if (inside === 0 || inside === 3) continue;
    while ((z(t[0]) < 0) !== (inside === 1) || (z(t[1]) < 0) === (inside === 1)  || (z(t[2]) < 0) === (inside === 1)) t = [t[1], t[2], t[0]]; // the odd one out first
    const [a, b, c] = t, p = cross(a, b), q = cross(a, c);
    if (inside === 1) idx.push(a, p, q); else idx.push(p, b, c, p, c, q);
    const [from, to] = inside === 1 ? [p, q] : [q, p];
    (next.get(from) ?? next.set(from, []).get(from)).push(to);
  }
  // chain the cut edges into outlines, then join the loose ends that are close to each other
  const loops = [], open = [];
  while (next.size) {
    const targets = new Set([...next.values()].flat()), start = [...next.keys()].find(k => !targets.has(k)) ?? next.keys().next().value, chain = [start];
    for (let at = start; next.has(at);) {
      const to = next.get(at), n = to.pop();
      if (!to.length) next.delete(at);
      if (n === start) { loops.push(chain); at = null; } else { chain.push(n); at = n; }
      if (at === null) { chain.closed = true; break; }
    }
    if (!chain.closed) open.push(chain);
  }
  const P = i => new THREE.Vector2(pos[i * 3], pos[i * 3 + 1]);
  let bridged = 0, dropped = 0;
  while (open.length) {
    const c = open.pop(), end = P(c.at(-1));
    let best = P(c[0]).distanceTo(end), who = -1;
    open.forEach((o, k) => { const d = P(o[0]).distanceTo(end); if (d < best) { best = d; who = k; } });
    if (best > gap) { dropped++; if (c.length > 20) loops.push(c); continue; }
    bridged = Math.max(bridged, best);
    if (who < 0) loops.push(c); else open[who] = [...c, ...open[who]];
  }
  // nesting depth of each outline: even = tissue, odd = hole of the smallest outline around it
  const polys = loops.filter(l => l.length > 2).map(l => l.map(P)).map(pts => ({ pts, area: Math.abs(THREE.ShapeUtils.area(pts)) })).filter(p => p.area > 0.002).sort((a, b) => b.area - a.area);
  const within = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
  polys.forEach((p, i) => { const around = polys.slice(0, i).filter(q => within(p.pts[0], q.pts)); p.depth = around.length; p.parent = around.at(-1); });
  const cp = [], ci = [];
  for (const p of polys.filter(p => p.depth % 2 === 0)) {
    const outer = THREE.ShapeUtils.area(p.pts) < 0 ? [...p.pts].reverse() : p.pts;
    const holes = polys.filter(q => q.depth % 2 && q.parent === p).map(q => (THREE.ShapeUtils.area(q.pts) > 0 ? [...q.pts].reverse() : q.pts));
    const base = cp.length / 3;
    for (const v of [outer, ...holes].flat()) cp.push(v.x, v.y, 0);
    for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) ci.push(...f.map(k => k + base));
  }
  console.log(`  cut ${m.name}: ${polys.length} outlines, longest bridged break ${bridged.toFixed(2)} cm, ${dropped} not closed, face ${polys.reduce((s, p) => s + (p.depth % 2 ? -p.area : p.area), 0).toFixed(1)} cm²`);
  return [weld({ name: m.name, pos, idx }), { name: m.name + '-cut', pos: cp, idx: ci }];
}

// Fewer triangles with the shape kept: `n` = triangles wanted, `err` = largest move allowed (part of the size)
const { MeshoptSimplifier } = await import(fs.readdirSync(process.env.HOME + '/.npm/_npx').map(d => `${process.env.HOME}/.npm/_npx/${d}/node_modules/meshoptimizer/meshopt_simplifier.js`).find(f => fs.existsSync(f)) ?? 'meshoptimizer');
await MeshoptSimplifier.ready;
export function simplify(m, n, err = 0.01) {
  const w = weld(m);
  if (tris(w) <= n) return w;
  const [i] = MeshoptSimplifier.simplify(Uint32Array.from(w.idx), Float32Array.from(w.pos), 3, Math.round(n) * 3, err, ['Prune']);
  return weld({ ...w, idx: Array.from(i) });
}

/** Smoother surface for coarse meshes: one round of Loop subdivision, then scaled back to the size it had (smoothing shrinks). */
export function smooth(m) {
  const w = weld(m), n = w.pos.length / 3, V = i => new THREE.Vector3().fromArray(w.pos, i * 3), edges = new Map(), near = Array.from({ length: n }, () => new Set()), rim = Array.from({ length: n }, () => new Set());
  const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let i = 0; i < w.idx.length; i += 3) for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]].map(t => t.map(k => w.idx[i + k]))) {
    (edges.get(key(a, b)) ?? edges.set(key(a, b), { a, b, opp: [] }).get(key(a, b))).opp.push(c);
    near[a].add(b); near[b].add(a);
  }
  for (const e of edges.values()) if (e.opp.length === 1) { rim[e.a].add(e.b); rim[e.b].add(e.a); }
  const pos = [];
  for (let i = 0; i < n; i++) {
    const ring = [...(rim[i].size ? rim[i] : near[i])], k = ring.length, beta = rim[i].size ? 1 / 8 : k === 3 ? 3 / 16 : 3 / (8 * k);
    const p = V(i).multiplyScalar(1 - k * beta);
    for (const j of ring) p.addScaledVector(V(j), beta);
    pos.push(...p);
  }
  for (const e of edges.values()) {
    e.id = pos.length / 3;
    const p = V(e.a).add(V(e.b)).multiplyScalar(e.opp.length === 2 ? 3 / 8 : 1 / 2);
    if (e.opp.length === 2) for (const o of e.opp) p.addScaledVector(V(o), 1 / 8);
    pos.push(...p);
  }
  const idx = [];
  for (let i = 0; i < w.idx.length; i += 3) {
    const [a, b, c] = w.idx.slice(i, i + 3), [x, y, z] = [[a, b], [b, c], [c, a]].map(([p, q]) => edges.get(key(p, q)).id);
    idx.push(a, x, z, b, y, x, c, z, y, x, y, z);
  }
  const out = { ...w, pos, idx }, A = box(w), B = box(out), sa = A.getSize(new THREE.Vector3()), sb = B.getSize(new THREE.Vector3()), ca = A.getCenter(new THREE.Vector3()), cb = B.getCenter(new THREE.Vector3());
  return move(out, new THREE.Matrix4().makeTranslation(ca).multiply(new THREE.Matrix4().makeScale(sa.x / sb.x, sa.y / sb.y, sa.z / sb.z)).multiply(new THREE.Matrix4().makeTranslation(cb.negate())));
}

/** Writes the meshes to `file` (assets/…glb), meshopt-compressed. `generator` carries the credit line. */
export function write(file, meshes, generator) {
  const views = [], accessors = [], chunks = [];
  let offset = 0;
  const view = (arr, target) => { const b = Buffer.from(arr.buffer); views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target }); chunks.push(b); offset += b.length; return views.length - 1; };
  for (const m of meshes) {
    console.assert(m.idx.length > 0, 'empty mesh', m.name);
    const b = box(m);
    accessors.push({ bufferView: view(Float32Array.from(m.pos), 34962), componentType: 5126, count: m.pos.length / 3, type: 'VEC3', min: b.min.toArray().map(Math.fround), max: b.max.toArray().map(Math.fround) });
    accessors.push({ bufferView: view(Uint32Array.from(m.idx), 34963), componentType: 5125, count: m.idx.length, type: 'SCALAR' });
  }
  const json = { asset: { version: '2.0', generator }, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
    meshes: meshes.map((m, i) => ({ name: m.name, primitives: [{ attributes: { POSITION: i * 2 }, indices: i * 2 + 1 }] })), accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
  let js = Buffer.from(JSON.stringify(json));
  while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  const chunk = (data, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
  const body = Buffer.concat([chunk(js, 0x4e4f534a), chunk(Buffer.concat(chunks), 0x004e4942)]), head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
  const raw = 'tools/atlas/src/raw_' + file.split('/').pop();
  fs.writeFileSync(raw, Buffer.concat([head, body]));
  execFileSync('npx', ['@gltf-transform/cli@4', 'meshopt', raw, file], { stdio: 'pipe' });
  fs.unlinkSync(raw);
  const total = meshes.reduce((s, m) => s + tris(m), 0), mb = fs.statSync(file).size / 1e6;
  console.log(`${file}: ${meshes.length} meshes, ${total} triangles, ${mb.toFixed(2)} MB`);
  console.assert(mb <= 2 && total <= 250000, 'over the budget of 2 MB / 250,000 triangles per organ');
}
