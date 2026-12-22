import * as THREE from 'three';
import { createMuscle, MUSCLE_C } from './anatomy-muscle.js';
import { loadBP3D } from './load-bp3d.js';
import { SPL_PATELLA_SIZE, SPL_KNEE_CENTERS } from './spl-knee-meta.js';

export { MUSCLE_C };

// Bones organ: the Z-Anatomy skeleton in body.glb already has a material per mesh (anatomy-body.js), so this
// module only groups the meshes into NCERT structures (parts/targets/anchors), adds the soft tissue of the
// joints (level 2, assets/joints.glb built by tools/atlas/joints.mjs) and hosts the muscle inset (level 3).
const RIBS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const RULES = [
  [/^(parietal|frontal|occipital|sphenoid|temporal|ethmoid)/, 'cranium'],
  [/^(nasal bone|lacrimal|maxilla|palatine|zygomatic|mandible|vomer|inferior nasal|upper |lower |major alar|lateral process of nasal|nasal septal)/, 'facial-bones'],
  [/^(malleus|incus|stapes)/, 'ear-ossicles'], [/^hyoid/, 'hyoid'],
  [/^(atlas|axis|vertebra c)/, 'cervical-vertebrae'], [/^vertebra t/, 'thoracic-vertebrae'], [/^vertebra l/, 'lumbar-vertebrae'],
  [/^sacrum/, 'sacrum'], [/^coccyx/, 'coccyx'], [/sternum|xiphoid/, 'sternum'],
  [/^clavicle/, 'clavicle'], [/^scapula/, 'scapula'], [/^humerus/, 'humerus'], [/^radius/, 'radius'], [/^ulna/, 'ulna'],
  [/^(scaphoid|lunate|triquetrum|pisiform|trapezium|trapezoid|capitate|hamate)/, 'carpals'],
  [/metacarpal/, 'metacarpals'], [/phalanx.*foot/, 'phalanges-foot'], [/phalanx/, 'phalanges-hand'],
  [/^hip bone/, 'hip-bone'], [/^femur/, 'femur'], [/^patella/, 'patella'], [/^tibia/, 'tibia'], [/^fibula/, 'fibula'],
  [/^(talus|calcaneus|navicular|cuboid|\w+ cuneiform|sesamoid)/, 'tarsals'], [/metatarsal/, 'metatarsals'],
];
const APPENDICULAR = new Set(['clavicle', 'scapula', 'humerus', 'radius', 'ulna', 'carpals', 'metacarpals', 'phalanges-hand', 'hip-bone', 'femur',
  'patella', 'tibia', 'fibula', 'tarsals', 'metatarsals', 'phalanges-foot']);
// GLTFLoader turns spaces into "_" and drops "."; Z-Anatomy duplicates carry a ".001"-style suffix
const clean = n => n.toLowerCase().replace(/_/g, ' ').replace(/\d{3}$/, '').trim();
export function boneId(raw) {
  const n = clean(raw), rib = n.match(/^(?:costal cartilage of )?(\w+) rib$/);
  if (rib && RIBS.includes(rib[1])) { const i = RIBS.indexOf(rib[1]); return i < 7 ? 'true-ribs' : i < 10 ? 'false-ribs' : 'floating-ribs'; }
  return RULES.find(([re]) => re.test(n))?.[1];
}

export function createBones() {
  const group = new THREE.Group(), muscle = createMuscle();
  group.add(muscle.group);
  const parts = { ...muscle.parts }, anchors = { ...muscle.anchors }, notes = [...muscle.notes];
  const bone = {};
  const knee = new THREE.Group(), tissues = new THREE.Group();
  knee.visible = tissues.visible = false;
  group.add(knee, tissues);
  let ready = false, regions = false, showJoints = false, kneeReady = false, kneeLoad = Promise.resolve();
  const targetsAt = [[], [], [], muscle.targets];

  function build(bodyRoot) {
    bodyRoot.updateMatrixWorld(true);
    const midX = bodyRoot.position.x;
    bodyRoot.traverse(o => {
      if (!o.isMesh || o.userData?.type === 'muscle' || !o.visible) return;
      const id = boneId(o.name || '');
      if (!id) return;
      const box = new THREE.Box3().setFromObject(o);
      o.userData.id = id;
      (bone[id] ??= []).push({ mesh: o, box, c: box.getCenter(new THREE.Vector3()), name: clean(o.name), cart: /cartilage/.test(o.name.toLowerCase()) });
      (parts[id] ??= []).push(o);
      targetsAt[0].push(o); targetsAt[1].push(o);
      if (/cartilage/i.test(o.name)) o.material.color.setHex(0xcfe0ee); // cartilage: blue-white
    });
    const side = (id, s) => (bone[id] ?? []).filter(e => (s === 'R' ? e.c.x < midX - 1 : e.c.x > midX + 1));
    const union = es => es.reduce((b, e) => b.union(e.box), new THREE.Box3());

    // Level 1 labels: lateral bones sit on the patient's right (screen left) with the label outside the body
    for (const id of Object.keys(bone)) {
      const r = side(id, 'R'), b = union(r.length ? r : bone[id]), c = b.getCenter(new THREE.Vector3());
      const dy = { ulna: 0.25, radius: -0.25 }[id] ?? 0; // the two forearm labels would overlap otherwise
      (anchors[id] ??= []).push({ pos: r.length ? new THREE.Vector3(b.min.x, c.y + dy * (b.max.y - b.min.y), c.z) : c, left: !!r.length, levels: [1] });
    }
    anchors.skeleton = [{ pos: new THREE.Vector3(midX + 26, 4, 0), left: false, levels: [0] }];

    // Level 2: the right knee is the scan, so its hinge label sits on the front of the patella
    const kneecap = side('patella', 'R');
    if (kneecap.length) anchors['hinge-joint'] = [{ pos: best(kneecap.map(e => e.mesh), v => v.z), left: true, levels: [2] }];
    const hs = union(side('humerus', 'L'));
    anchors['synovial-joint'] = [{ pos: new THREE.Vector3(hs.min.x + 2.2, hs.max.y - 3, 0), left: false, levels: [2] }];
    // Fit the mirrored MRI atlas to the right patella.
    const patella = union(side('patella', 'R'));
    if (!patella.isEmpty()) {
      knee.position.copy(patella.getCenter(new THREE.Vector3()));
      knee.scale.copy(patella.getSize(new THREE.Vector3())).divide(new THREE.Vector3(...SPL_PATELLA_SIZE));
      for (const [id, xyz] of Object.entries(SPL_KNEE_CENTERS)) {
        const p = new THREE.Vector3(...xyz).multiply(knee.scale).add(knee.position);
        p.x += id.includes('lateral') || id.includes('fibular') ? -0.7 : 0.7;
        p.z += 0.7;
        anchors[id] = [{ pos: p, left: p.x < knee.position.x, levels: [2] }];
      }
      kneeLoad = loadBP3D('./assets/knee-spl.glb').then(records => {
        for (const { name, geometry } of records) {
          const color = name.includes('cartilage') ? 0x9ccbd4 : name.includes('meniscus') ? 0x77aaa8 : 0xe3bf83;
          const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.48, side: THREE.DoubleSide }));
          mesh.userData.id = name;
          knee.add(mesh);
          (parts[name] ??= []).push(mesh);
          targetsAt[2].push(mesh);
        }
        kneeReady = records.length > 0;
        knee.visible = kneeReady && showJoints;
      }).catch(err => console.warn('Knee atlas unavailable', err));
    }
    ready = true;
    // the skeleton works without this file, so a failure only loses the joint tissue
    return loadBP3D('./assets/joints.glb').then(addJoints).catch(err => console.warn('Joint tissue unavailable', err));
  }

  function addJoints(records) {
    const LOOK = {
      ligament: { color: 0xf1ecdc }, cartilage: { color: 0xb9d5f0 }, suture: { color: 0xc98a3a }, bones: { color: 0x9fc3e8 },
      capsule: { color: 0xcfe0e6, transparent: true, opacity: 0.32, depthWrite: false },
    };
    const spots = new Map();
    for (const { name, geometry } of records) {
      const [id, kind, spot, s] = name.split('|');
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ ...LOOK[kind], roughness: 0.45, side: THREE.DoubleSide }));
      mesh.userData.id = id;
      tissues.add(mesh);
      (parts[id] ??= []).push(mesh);
      targetsAt[2].push(mesh);
      if (s === 'l' && spot !== 'pubic') continue; // labels go on the right side and the midline
      if (spot === 'spine' || spot === 'knee') continue;
      const key = `${id}|${spot}`;
      (spots.get(key) ?? spots.set(key, { id, spot, right: s === 'r', meshes: [] }).get(key)).meshes.push(mesh);
    }
    for (const { id, spot, right, meshes } of spots.values()) {
      const score = spot === 'suture' ? v => v.y + 0.5 * v.z : spot === 'atlas' || spot === 'thumb' ? v => v.y + v.z : right ? v => v.z - 0.5 * v.x : v => v.z;
      (anchors[id] ??= []).push({ pos: best(meshes, score), left: right, levels: [2] });
    }
    tissues.visible = showJoints;
  }

  // the vertex of these meshes that scores highest, in world space: labels sit on the part itself
  function best(meshes, score) {
    const v = new THREE.Vector3(), out = new THREE.Vector3();
    let top = -Infinity;
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (score(v) > top) { top = score(v); out.copy(v); }
      }
    }
    return out;
  }

  const setRegions = on => {
    regions = on;
    for (const [id, es] of Object.entries(bone)) if (APPENDICULAR.has(id)) for (const e of es) if (!e.cart) e.mesh.material.color.setHex(on ? 0x9ebbe0 : 0xe6decb);
  };

  function setDisplayState({ organ, level }) {
    const mine = organ === 'bone';
    showJoints = mine && level === 2;
    tissues.visible = showJoints;
    knee.visible = showJoints && kneeReady;
    muscle.group.visible = mine && level === 3;
  }

  function update(dt, { on, active, level }) {
    return muscle.update(dt, { on, active: active && level === 3 });
  }

  return { group, parts, targetsAt, anchors, notes, build, setRegions, setDisplayState, update, get ready() { return ready; }, get kneeLoaded() { return kneeLoad; }, get regions() { return regions; } };
}
