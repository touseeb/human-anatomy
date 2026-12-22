// Builds assets/organs.glb: the Z-Anatomy organs of the same man as assets/body.glb, already in scene cm (no fitting).
// Sources (CC BY-SA 4.0) in tools/atlas/src/: VisceralSystem100, CardioVascular41, LymphoidOrgans100 .glb
// from https://github.com/pernelluvsya/atlas-proto, plus assets/ct_body.glb (brain, cord) and assets/brain-bp3d.glb (hypothalamus). Run from the project root:
//   node tools/atlas/pull.mjs && npx @gltf-transform/cli@4 meshopt tools/atlas/src/organs_raw.glb assets/organs.glb
import fs from 'node:fs';
import * as THREE from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/build/three.module.js';
import { GLTFLoader } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';

import { smooth } from './lib.mjs';

// key = the mesh name the organ modules already ask for
const MAP = {
  lung_upper_lobe_left: /^Superior_lobe_of_left_lung/, lung_lower_lobe_left: /^Inferior_lobe_of_left_lung/,
  lung_upper_lobe_right: /^Superior_lobe_of_right_lung/, lung_middle_lobe_right: /^Middle_lobe_of_right_lung/, lung_lower_lobe_right: /^Inferior_lobe_of_right_lung/,
  trachea: /^(Trachea$|(Left|Right)_main_bronchus)/,
  kidney_left: /^Kidneyl$/, kidney_right: /^Kidneyr$/, adrenal_gland_left: /^Suprarenal_glandl$/, adrenal_gland_right: /^Suprarenal_glandr$/,
  urinary_bladder: /^Urinary_bladder$/, thyroid_gland: /^Thyroid_gland$/, pancreas: /^Pancreas/, liver: /^Liver/, spleen: /^Spleen$/,
  stomach: /^Stomach$/, duodenum: /^Duodenum/, small_bowel: /^(Jejunum|Ileum)/, colon: /^(Ascending|Transverse|Descending|Sigmoid)_colon/,
  esophagus: /^Oesophagus$/, gallbladder: /^Gallbladder$/,
  aorta: /^(Thoracic_aorta|Abdominal_aorta)/, inferior_vena_cava: /^Inferior_vena_cava/, brachiocephalic_trunk: /^Brachiocephalic_trunk/,
  common_carotid_artery_left: /^Left_common_carotid/, common_carotid_artery_right: /^Right_common_carotid/,
  subclavian_artery_left: /^Left_subclavian_artery/, subclavian_artery_right: /^Right_subclavian_artery/,
  brachiocephalic_vein_left: /^Left_brachiocephalic_vein/, brachiocephalic_vein_right: /^Right_brachiocephalic_vein/,
  iliac_artery_left: /^(Common|External)_iliac_arteryl/, iliac_artery_right: /^(Common|External)_iliac_arteryr/,
  iliac_vena_left: /^(Common|External)_iliac_veinl/, iliac_vena_right: /^(Common|External)_iliac_veinr/,
  portal_vein_and_splenic_vein: /^(Hepatic_portal_vein|Splenic_vein)/,
  // small parts: the body hides these (anatomy-body.js), the organ modules draw them
  thymus_left: /^Left_lobe_of_thymus$/, thymus_right: /^Right_lobe_of_thymus$/,
  pineal_gland: /^Pineal_gland$/, adenohypophysis: /^Adenohypophysis$/, neurohypophysis: /^Neurohypophysis$/,
  parathyroid_1: /^Superior_parathyroid_glandr$/, parathyroid_2: /^Superior_parathyroid_glandl$/, parathyroid_3: /^Inferior_parathyroid_glandr$/, parathyroid_4: /^Inferior_parathyroid_glandl$/,
  pancreatic_duct: /^(Accessory_p|P)ancreatic_duct$/,
  ureter_left: /^Ureterl$/, ureter_right: /^Ureterr$/, urethra: /^Urethra$/, renal_pelvis_left: /^Renal_pelvisl$/, renal_pelvis_right: /^Renal_pelvisr$/,
  renal_artery_left: /^(Left_renal_artery|(Ant|Post)erior_branch_of_renal_arteryl)/, renal_artery_right: /^(Right_renal_artery|(Ant|Post)erior_branch_of_renal_arteryr)/,
  renal_vein_left: /^(Left_renal_vein|Intrarenal_veins_of_left_kidney)/, renal_vein_right: /^(Right_renal_vein|Intrarenal_veins_of_right_kidney)/,
};
// the renal veins only reach the kidney through its inner branches: keep those up to the hilum, drop the rest (hidden in the kidney)
// the duct tree has 33,000 triangles for 6 mm: merge its vertices per grid cell of this size (cm)
const SMOOTH = ['spleen', 'urinary_bladder']; // coarse meshes that looked faceted
const GRID = { pancreatic_duct: 0.1 };
const CROP = { renal_vein_left: x => x < 2.8, renal_vein_right: x => x > -7 };
// metres → scene cm: the placement anatomy-body.js gives body.glb
const tx = new THREE.Matrix4().set(100, 0, 0, -2.2, 0, 100, 0, -131.05, 0, 0, 100, -1.5, 0, 0, 0, 1);
// The three files have no brain or spinal cord (they are in NervousSystem100, plan step 6), so keep the CT ones exactly
// where they were: this is the CT→skeleton affine the app used to compute at load time (Matrix4.elements, column-major).
// Needs assets/ct_body.glb: do not delete it while brain/spinal_cord come from here.
const ctFit = new THREE.Matrix4().fromArray([
  97.8816255966687, 5.237483890750099, 8.41245005403215, 0,
  -5.711358056515564, 115.76338854281995, -5.666103351451824, 0,
  -8.956545782364145, 13.79664978453286, 104.66265993801062, 0,
  -0.19195463012457026, -53.06410093130121, 1.3262699713749413, 1,
]);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), bag = {}, v = new THREE.Vector3();
async function collect(file, matrix, keyOf) {
  const buf = fs.readFileSync(file);
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    const key = o.isMesh && keyOf(o.name);
    if (!key) return;
    const g = o.geometry, a = g.getAttribute('position'), out = (bag[key] ??= { pos: [], idx: [], n: 0 });
    const base = out.pos.length / 3;
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(matrix);
      out.pos.push(v.x, v.y, v.z);
    }
    for (let i = 0, n = g.index ? g.index.count : a.count; i < n; i += 3) {
      const t = [0, 1, 2].map(k => base + (g.index ? g.index.getX(i + k) : i + k));
      if (!CROP[key] || t.every(j => CROP[key](out.pos[j * 3]))) out.idx.push(...t);
    }
    out.n++;
  });
}
for (const f of ['VisceralSystem100', 'CardioVascular41', 'LymphoidOrgans100'])
  await collect(`tools/atlas/src/${f}.glb`, tx, name => Object.keys(MAP).find(k => MAP[k].test(name)));
await collect('assets/ct_body.glb', ctFit, name => (name === 'brain' || name === 'spinal_cord' ? name : null));
// No hypothalamus in the three files either (NervousSystem100 again): the BodyParts3D one, already in scene cm
await collect('assets/brain-bp3d.glb', new THREE.Matrix4(), name => (/^hyp\|[LR]$/.test(name) ? 'hypothalamus' : null));

const keys = [...Object.keys(MAP), 'hypothalamus', 'brain', 'spinal_cord'];
const missing = keys.filter(k => !bag[k]);
if (missing.length) { console.error('missing meshes:', missing.join(', ')); process.exit(1); }

// one vertex per grid cell (their mean), no unused vertices, no collapsed triangles
for (const k of keys) {
  const { pos, idx } = bag[k], h = GRID[k] ?? 1e-4, cell = new Map(), sum = [], tri = [];
  for (let i = 0; i < idx.length; i += 3) {
    const t = [0, 1, 2].map(j => {
      const q = pos.slice(idx[i + j] * 3, idx[i + j] * 3 + 3), id = q.map(c => Math.round(c / h)).join();
      if (!cell.has(id)) { cell.set(id, sum.length); sum.push([0, 0, 0, 0]); }
      const s = sum[cell.get(id)];
      q.forEach((c, a) => (s[a] += c)); s[3]++;
      return cell.get(id);
    });
    if (new Set(t).size === 3) tri.push(...t);
  }
  bag[k].pos = sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]); bag[k].idx = tri;
  if (SMOOTH.includes(k)) Object.assign(bag[k], smooth(bag[k]));
}

// minimal GLB writer: one node + mesh per key, Float32 positions, Uint32 indices (all 4-byte aligned)
const views = [], accessors = [], meshes = [], nodes = [], chunks = [];
let offset = 0;
const view = (arr, target) => {
  const b = Buffer.from(arr.buffer);
  views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target });
  chunks.push(b); offset += b.length;
  return views.length - 1;
};
for (const name of keys) {
  const pos = Float32Array.from(bag[name].pos), idx = Uint32Array.from(bag[name].idx), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i++) { min[i % 3] = Math.min(min[i % 3], pos[i]); max[i % 3] = Math.max(max[i % 3], pos[i]); }
  accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
  accessors.push({ bufferView: view(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
  meshes.push({ name, primitives: [{ attributes: { POSITION: accessors.length - 2 }, indices: accessors.length - 1 }] });
  nodes.push({ name, mesh: meshes.length - 1 });
  console.log(name.padEnd(30), bag[name].n, 'meshes', idx.length / 3, 'tris');
}
const json = { asset: { version: '2.0', generator: 'Z-Anatomy organ extraction (CC BY-SA 4.0)' }, scene: 0,
  scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
let js = Buffer.from(JSON.stringify(json));
while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
const chunk = (data, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
const body = Buffer.concat([chunk(js, 0x4e4f534a), chunk(Buffer.concat(chunks), 0x004e4942)]);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
fs.writeFileSync('tools/atlas/src/organs_raw.glb', Buffer.concat([head, body]));
console.log(`wrote ${keys.length} meshes, ${((12 + body.length) / 1e6).toFixed(2)} MB (uncompressed)`);
