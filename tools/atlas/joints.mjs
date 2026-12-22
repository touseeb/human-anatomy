// Builds assets/joints.glb: the soft tissue of each joint type in the Joints view (Z-Anatomy, CC BY-SA 4.0), in the body's own place.
// Where the atlas has no soft tissue the real bones are highlighted:
// the seams where skull bones meet (sutures), atlas and axis, trapezium and first metacarpal.
// Names are `jointId|tissue|spot|side`. Run from the project root: node tools/atlas/joints.mjs
import { THREE, Z_ANATOMY, read, weld, merge, box, tris, write } from './lib.mjs';
const src = 'tools/atlas/src/', joints = await read(src + 'Joints100.glb', Z_ANATOMY), bones = await read(src + 'SkeletalSystem100.glb', Z_ANATOMY);
const V = THREE.Vector3, MID = -2.2;
const side = m => { const x = box(m).getCenter(new V()).x; return x < MID - 1 ? 'r' : x > MID + 1 ? 'l' : 'm'; };

// [joint id, tissue, spot, mesh names (without the l / r ending), side wanted]
const PICK = [
  ['ball-socket-joint', 'capsule', 'shoulder', /^Articular_capsule_of_glenohumeral_joint/],
  ['ball-socket-joint', 'cartilage', 'shoulder', /^Glenoid_labrum/],
  ['ball-socket-joint', 'ligament', 'shoulder', /^(Superior|Middle|Inferior)_glenohumeral|^Coracohumeral/],
  ['ball-socket-joint', 'capsule', 'hip', /^Articular_capsule_of_hip/],
  ['ball-socket-joint', 'cartilage', 'hip', /^Acetabular_labrum/],
  ['ball-socket-joint', 'ligament', 'hip', /iliofemoral|^Pubofemoral|^Ischiofemoral|^Ligament_of_head_of_femur|^Transverse_acetabular/],
  ['hinge-joint', 'capsule', 'elbow', /^Articular_capsule_of_elbow/],
  ['hinge-joint', 'ligament', 'elbow', /^(Radial|Ulnar)_collateral_ligament[lr]$|^Annular_ligament_of_radius/],
  // left knee only: the right knee is the SPL scan
  ['hinge-joint', 'capsule', 'knee', /^Articular_capsule_of_knee/, 'l'],
  ['hinge-joint', 'cartilage', 'knee', /^(Medial|Lateral)_meniscus/, 'l'],
  ['hinge-joint', 'ligament', 'knee', /cruciate_ligament|tibial_collateral|^Fibular_collateral|meniscotibial|^Meniscopatellar|^Transverse_ligament_of_knee/, 'l'],
  ['gliding-joint', 'capsule', 'wrist', /^Articular_capsule_of_radiocarpal/],
  ['gliding-joint', 'ligament', 'wrist', /intercarpal|carpal_ligament|interosseous_ligament[lr]$|^Scaphotrapezio|capitate_ligament|^Radiate_carpal/],
  ['cartilaginous-joint', 'cartilage', 'lumbar', /^Intervertebral_disc_L3-L4/],
  ['cartilaginous-joint', 'cartilage', 'spine', /^Intervertebral_disc_(?!L3-L4)|^Sacrococcygeal_symphysis/],
  ['cartilaginous-joint', 'cartilage', 'pubic', /^Interpubic_disc|^Pubic_symphysis/],
  ['cartilaginous-joint', 'ligament', 'pubic', /pubic_ligament/],
];
// interosseous ligaments of the foot and sacro-iliac joint are not wrist ligaments
const inWrist = m => { const c = box(m).getCenter(new V()); return c.y < -43 && c.y > -50 && Math.abs(c.x - MID) > 20; };

// b's triangles in a 0.5 cm grid, so that "is this point within d of bone b" is quick
function surface(b, d) {
  const H = 0.5, grid = new Map(), P = i => new V().fromArray(b.pos, i * 3), q = new V();
  for (let i = 0; i < b.idx.length; i += 3) {
    const t = new THREE.Triangle(...[0, 1, 2].map(k => P(b.idx[i + k])));
    const bx = new THREE.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(d);
    for (let x = Math.floor(bx.min.x / H); x <= bx.max.x / H; x++)
      for (let y = Math.floor(bx.min.y / H); y <= bx.max.y / H; y++)
        for (let z = Math.floor(bx.min.z / H); z <= bx.max.z / H; z++) (grid.get(`${x},${y},${z}`) ?? grid.set(`${x},${y},${z}`, []).get(`${x},${y},${z}`)).push(t);
  }
  return p => (grid.get(`${Math.floor(p.x / H)},${Math.floor(p.y / H)},${Math.floor(p.z / H)}`) ?? []).some(t => t.closestPointToPoint(p, q).distanceTo(p) < d);
}
// triangles of bone a that lie within d of a surface
function near(a, touches) {
  const hit = Array.from({ length: a.pos.length / 3 }, (_, i) => touches(new V().fromArray(a.pos, i * 3)));
  const idx = [];
  for (let i = 0; i < a.idx.length; i += 3) if (a.idx.slice(i, i + 3).filter(j => hit[j]).length >= 2) idx.push(...a.idx.slice(i, i + 3));
  // lifted 0.05 cm off the bone so the two do not flicker
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
  g.setIndex(a.idx);
  g.computeVertexNormals();
  const n = g.attributes.normal.array;
  return weld({ name: a.name, pos: a.pos.map((c, i) => c + n[i] * 0.05), idx });
}
const bone = (re, s) => weld(merge('bone', bones.filter(m => re.test(m.name) && (!s || side(m) === s))));

const out = [];
for (const [id, tissue, spot, re, want] of PICK) {
  const found = joints.filter(m => re.test(m.name) && (!want || side(m) === want) && (spot !== 'wrist' || inWrist(m)));
  console.assert(found.length, 'nothing for', id, tissue, spot);
  for (const s of ['r', 'l', 'm']) {
    const list = found.filter(m => side(m) === s);
    if (list.length) out.push(weld(merge(`${id}|${tissue}|${spot}|${s}`, list)));
  }
}
// sutures: where one skull bone meets another
const SKULL = [['Parietal_boner', 'r'], ['Parietal_bonel', 'l'], ['Frontal_bone'], ['Occipital_bone'], ['Temporal_bone', 'r'], ['Temporal_bone', 'l'], ['Sphenoid_bone']]
  .map(([n, s]) => bone(new RegExp('^' + n), s));
const seams = SKULL.map((a, i) => near(a, surface(merge('rest', SKULL.filter((_, j) => j !== i)), 0.12)));
out.push({ ...weld(merge('seams', seams)), name: 'fibrous-joint|suture|skull|m' });
// the contact surfaces are hidden between the bones, so the two bones themselves are tinted
for (const [id, spot, ra, rb, s] of [
  ['pivot-joint', 'atlas', /^Atlas_\(?C1/, /^Axis_\(?C2/],
  ['saddle-joint', 'thumb', /^Trapezium_bone/, /^First_metacarpal_bone/, 'r'],
  ['saddle-joint', 'thumb', /^Trapezium_bone/, /^First_metacarpal_bone/, 'l'],
]) out.push({ ...merge('s', [ra, rb].map(re => near(bone(re, s), () => true))), name: `${id}|bones|${spot}|${s ?? 'm'}` });

for (const m of out) { const b = box(m); console.log(m.name.padEnd(44), String(tris(m)).padStart(6), b.getCenter(new V()).toArray().map(v => v.toFixed(1)).join(), '|', b.getSize(new V()).toArray().map(v => v.toFixed(1)).join()); }
// join check: share of each atlas ligament / cartilage / capsule's vertices that lie within 0.1 and 0.3 cm of a bone
const all = merge('all', bones.filter(m => !/muscle/i.test(m.name))), at = [0.1, 0.3].map(d => surface(all, d));
for (const m of out.filter(m => !/suture|bones/.test(m.name))) {
  const p = Array.from({ length: m.pos.length / 3 }, (_, i) => new V().fromArray(m.pos, i * 3));
  console.log('join', m.name.padEnd(44), ...at.map(f => `${Math.round((100 * p.filter(f).length) / p.length)}%`));
}
write('assets/joints.glb', out, 'Z-Anatomy joints and skeleton (CC BY-SA 4.0)');
