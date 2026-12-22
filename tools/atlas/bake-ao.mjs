// Baked shading: how closed-in every vertex is (0 = open, 255 = deep in a groove), one byte each, for the model files the app loads.
// Writes assets/ao/<file>.occ = gzip of [mesh count, vertex count per mesh …] as uint32, then the bytes, in the order GLTFLoader walks the file.
// The model files stay untouched; load-bp3d.js attaches the bytes as the attribute `occ`. Needs, in this folder: npm i three@0.170.0 three-mesh-bvh draco3d
// Run: node tools/atlas/bake-ao.mjs [file …]   (again after any model file changes: the app ignores a table whose counts do not fit)
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from 'three-mesh-bvh';
import draco3d from 'draco3d';

const RAYS = 64, MAX = 1.5; // cm
// Meshes with the same group shade each other; null = only itself (cut-open insets, inner parts, things that can be shown alone)
const GROUP = {
  body: (n, m) => (m.userData.type === 'muscle' || /Muscle/.test(m.material?.name) ? 'muscle' : /bursa|sheath/i.test(n) ? null : 'bone'),
  organs: n => (/^lung/.test(n) ? 'lung' : /^(liver|stomach|spleen|pancreas|duodenum|small|colon|gall)/.test(n) ? 'gut' : /aorta|cava|artery|vein|vena|trunk/.test(n) ? 'vessel' : null),
  extras: () => null, 'brain-bp3d': n => (/^(ctx|cb|pons|med)\b/.test(n) ? 'brain' : null),
  'digestive-bp3d': n => (/^(tongue|submand)/.test(n) ? null : 'gut'), 'digestive-extras': n => n.split('|')[0],
  airways: n => (/^(pleura|larynx|epiglottis)/.test(n) ? null : 'tree'), 'lungs-bp3d': () => 'tree', vessels: () => 'vessel', nerves: () => 'nerve',
  heart_organui: n => (/ventricle$|atrium$/.test(n) && !/wall/.test(n) ? null : 'heart'), 'heart-vessels-bp3d': () => 'vessel',
  'reproductive-bp3d': n => (/testis|epididymis|vas-def|seminal|prostate|penis/.test(n) ? 'male' : /mammary/.test(n) ? 'breast' : /ctx-pelvis/.test(n) ? 'pelvis' : 'female'),
  lymph: n => (/^node-/.test(n) ? null : n.split('|')[0]),
};
const FILES = ['body', 'organs', 'extras', 'airways', 'lungs-bp3d', 'brain-bp3d', 'brain-inside', 'digestive-bp3d', 'digestive-extras', 'ear', 'eyes-bp3d', 'eye-section', 'heart_organui',
  'heart-interior-bp3d', 'heart-joins', 'joints', 'kidney-section', 'knee-spl', 'lymph', 'nerves', 'reproductive-bp3d', 'reproductive-inside', 'vessels'];

const draco = await draco3d.createDecoderModule({});
const DRACO = { // the part of DRACOLoader that GLTFLoader calls, without web workers
  preload() { return this; },
  decodeDracoFile(buffer, done, ids) {
    const d = new draco.Decoder(), buf = new draco.DecoderBuffer(), mesh = new draco.Mesh(), g = new THREE.BufferGeometry();
    buf.Init(new Int8Array(buffer), buffer.byteLength); d.DecodeBufferToMesh(buf, mesh);
    const nf = mesh.num_faces(), np = mesh.num_points(), pi = draco._malloc(nf * 12);
    d.GetTrianglesUInt32Array(mesh, nf * 12, pi);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(draco.HEAPF32.buffer, pi, nf * 3).slice(), 1)); draco._free(pi);
    const p = draco._malloc(np * 12);
    d.GetAttributeDataArrayForAllPoints(mesh, d.GetAttributeByUniqueId(mesh, ids.position), draco.DT_FLOAT32, np * 12, p);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(draco.HEAPF32.buffer, p, np * 3).slice(), 3)); draco._free(p);
    for (const x of [mesh, buf, d]) draco.destroy(x);
    done(g);
  },
};
// evenly spread directions over a half-sphere, denser near its axis (cosine weighted)
const DIRS = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, a = i * 2.39996323; return [Math.sqrt(u) * Math.cos(a), Math.sqrt(u) * Math.sin(a), Math.sqrt(1 - u)]; });

for (const file of process.argv.length > 2 ? process.argv.slice(2) : FILES) {
  const t0 = Date.now(), b = fs.readFileSync(`assets/${file}.glb`);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(DRACO).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  const list = [], v = new THREE.Vector3(), scale = file === 'body' ? 100 : 1; // body.glb is stored in metres
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position, p = new Float32Array(a.count * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).multiplyScalar(scale).toArray(p, i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const idx = o.geometry.index ? Uint32Array.from(o.geometry.index.array) : Uint32Array.from({ length: a.count }, (_, i) => i);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    list.push({ name: o.name, group: GROUP[file]?.(o.name, o) ?? null, p, idx, g });
  });
  // one ray tree per group
  const trees = new Map();
  list.forEach((m, i) => { m.key = m.group ?? '#' + i; trees.set(m.key, [...(trees.get(m.key) ?? []), m]); });
  for (const [key, ms] of trees) {
    const pos = new Float32Array(ms.reduce((s, m) => s + m.p.length, 0)), idx = new Uint32Array(ms.reduce((s, m) => s + m.idx.length, 0));
    let vo = 0, io = 0;
    for (const m of ms) { pos.set(m.p, vo * 3); for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo; vo += m.p.length / 3; io += m.idx.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    trees.set(key, new MeshBVH(g));
  }
  const counts = [], bytes = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), ray = new THREE.Ray();
  let sum = 0;
  for (const m of list) {
    const { p, idx } = m, N = p.length / 3, at = new Map(), of = new Uint32Array(N), nor = [];
    for (let i = 0; i < N; i++) { const k = `${Math.round(p[i * 3] * 5e3)},${Math.round(p[i * 3 + 1] * 5e3)},${Math.round(p[i * 3 + 2] * 5e3)}`; if (!at.has(k)) { at.set(k, nor.length); nor.push({ n: new THREE.Vector3(), i }); } of[i] = at.get(k); }
    let vol = 0;
    for (let i = 0; i < idx.length; i += 3) {
      A.fromArray(p, idx[i] * 3); B.fromArray(p, idx[i + 1] * 3); C.fromArray(p, idx[i + 2] * 3);
      vol += A.dot(t.crossVectors(B, C)); n.crossVectors(B.sub(A), C.sub(A));
      for (let k = 0; k < 3; k++) nor[of[idx[i + k]]].n.add(n);
    }
    if (vol < 0) for (const q of nor) q.n.negate(); // stored inside out
    m.g.computeBoundingBox();
    const size = m.g.boundingBox.getSize(v).length(), far = Math.min(MAX, size * 0.25), eps = Math.min(0.012, size * 0.003), tree = trees.get(m.key);
    const occ = nor.map(q => {
      if (q.n.lengthSq() < 1e-20) return 0;
      q.n.normalize(); t.set(Math.abs(q.n.x) < 0.8 ? 1 : 0, Math.abs(q.n.x) < 0.8 ? 0 : 1, 0).cross(q.n).normalize(); s.crossVectors(q.n, t);
      let hit = 0;
      ray.origin.fromArray(p, q.i * 3).addScaledVector(q.n, eps);
      for (const [x, y, z] of DIRS) {
        ray.direction.copy(q.n).multiplyScalar(z).addScaledVector(t, x).addScaledVector(s, y);
        const h = tree.raycastFirst(ray, THREE.DoubleSide, 0, far);
        if (h) hit += 1 - h.distance / far;
      }
      return Math.min(1, (hit / RAYS) * 1.5);
    });
    // two rounds of smoothing over the edges hide the noise of 64 rays
    for (let round = 0; round < 2; round++) {
      const add = new Float32Array(occ.length), k = new Float32Array(occ.length);
      for (let i = 0; i < idx.length; i++) { const a = of[idx[i]], c = of[idx[i - (i % 3) + ((i + 1) % 3)]]; add[a] += occ[c]; k[a]++; add[c] += occ[a]; k[c]++; }
      for (let i = 0; i < occ.length; i++) if (k[i]) occ[i] = occ[i] * 0.5 + (add[i] / k[i]) * 0.5;
    }
    counts.push(N); bytes.push(Uint8Array.from(of, i => Math.round(occ[i] * 31) * 8)); sum += occ.reduce((x, y) => x + y, 0) / occ.length;
  }
  fs.mkdirSync('assets/ao', { recursive: true });
  fs.writeFileSync(`assets/ao/${file}.occ`, gzipSync(Buffer.concat([Buffer.from(Uint32Array.from([counts.length, ...counts]).buffer), ...bytes]), { level: 9 }));
  console.log(file, counts.length, 'meshes', counts.reduce((x, y) => x + y, 0), 'vertices, mean', (sum / counts.length).toFixed(2), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
