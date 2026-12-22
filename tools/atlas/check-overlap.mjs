// Which organs poke into each other? Reads the dump of tools/look-around.js dumpBody() and prints every pair with a share of points inside and the depth.
// Run: node tools/atlas/check-overlap.mjs body.bin [min depth in cm, default 0.3]
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const b = fs.readFileSync(process.argv[2]), MIN = +(process.argv[3] ?? 0.3), hl = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + hl).toString());
let at = 4 + hl;
const own = new Map();
// real solid organs only: no see-through wraps, no whole-body ids, no text-book tubes that run inside others
const SKIP = /pleura|pericard|omentum|mater|arachnoid|falx|system|skeleton|^lungs$|bronch|epiglot|larynx|nerve|plexus|vagus|node|villus|lymph|capillar|airway|nostril|nasal|pharynx|rib-cage|rhythm|centre|chemo|asthma|area|gyrus|lobe-|cortex$|joint|cartilage-|ligament|menisc|synov|membrane|stone|hilum|ctx|scrotum|taeniae|flow|dots/i;
for (const h of head) {
  const P = new Float32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + h.n * 4)); at += h.n * 4;
  const I = new Uint32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + h.m * 4)); at += h.m * 4;
  const id = h.id || h.name;
  if (h.m < 60 || SKIP.test(id)) continue;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox();
  const key = id + (h.id && h.name && h.name !== h.id ? ' · ' + h.name : '');
  if (own.has(key + h.n)) continue; // the same mesh drawn by two organ modules
  own.set(key + h.n, { key, id, P, I, g, box: g.boundingBox });
}
const list = [...own.values()], winding = ({ P, I }, x, y, z) => {
  let w = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
    const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
    w += 2 * Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
  }
  return Math.abs(w) / (4 * Math.PI);
};
const out = [], q = new THREE.Vector3(), hit = {};
const shard = +(process.env.SHARD ?? 0), of = +(process.env.OF ?? 1);
list.forEach((A, i) => { if (i % of !== shard) return; for (const B of list) {
  if (A === B || A.id === B.id || !A.box.intersectsBox(B.box)) continue;
  const near = []; for (let k = 0; k < A.P.length; k += 3) { q.fromArray(A.P, k); if (B.box.containsPoint(q)) near.push(k); }
  if (near.length < 4) continue;
  const st = Math.max(1, Math.floor(near.length / 60)); let inside = 0, seen = 0, depth = 0, where;
  B.bvh ??= new MeshBVH(B.g, { setBoundingBox: false });
  for (let k = 0; k < near.length; k += st) {
    q.fromArray(A.P, near[k]); seen++;
    const d = B.bvh.closestPointToPoint(q, hit).distance;
    if (d < MIN * 0.5) continue; // touching
    if (winding(B, q.x, q.y, q.z) > 0.5) { inside++; if (d > depth) { depth = d; where = q.toArray().map(x => +x.toFixed(1)); } }
  }
  if (depth >= MIN) out.push([depth, `${depth.toFixed(2)} cm  ${A.key}  in  ${B.key}  (${Math.round(100 * inside * st / (A.P.length / 3))}% of it) at ${where}`]);
} });
console.log(out.sort((a, b) => b[0] - a[0]).map(x => x[1]).join('\n'));
