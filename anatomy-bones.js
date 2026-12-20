import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMuscle, MUSCLE_C } from './anatomy-muscle.js';
import { loadBP3D } from './load-bp3d.js';
import { SPL_PATELLA_SIZE, SPL_KNEE_CENTERS } from './spl-knee-meta.js';

export { MUSCLE_C };

// Bones organ: the Z-Anatomy skeleton in body.glb already has a material per mesh (anatomy-body.js), so this
// module only groups the meshes into NCERT structures (parts/targets/anchors), adds joint markers (level 2)
// and hosts the muscle inset (level 3).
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
  const bone = {}, markers = [];
  const knee = new THREE.Group();
  knee.visible = false;
  group.add(knee);
  let ready = false, regions = false, showJoints = false, kneeReady = false, kneeMarker;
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
    const find = (id, re, s) => side(id, s).find(e => re.test(e.name))?.c;

    // Level 1 labels: lateral bones sit on the patient's right (screen left) with the label outside the body
    for (const id of Object.keys(bone)) {
      const r = side(id, 'R'), b = union(r.length ? r : bone[id]), c = b.getCenter(new THREE.Vector3());
      const dy = { ulna: 0.25, radius: -0.25 }[id] ?? 0; // the two forearm labels would overlap otherwise
      (anchors[id] ??= []).push({ pos: r.length ? new THREE.Vector3(b.min.x, c.y + dy * (b.max.y - b.min.y), c.z) : c, left: !!r.length, levels: [1] });
    }
    anchors.skeleton = [{ pos: new THREE.Vector3(midX + 26, 4, 0), left: false, levels: [0] }];

    // Level 2: joint markers (right side), found from bone landmarks
    const top = (id, dx) => { const b = union(side(id, 'R')), c = b.getCenter(new THREE.Vector3()); return new THREE.Vector3(b.max.x - dx, b.max.y - 3, c.z); };
    const mid2 = (a, b) => a && b && a.clone().add(b).multiplyScalar(0.5);
    const sk = union(bone.cranium), sc = sk.getCenter(new THREE.Vector3());
    const J = {
      'fibrous-joint': [[new THREE.Vector3(sc.x, sk.max.y - 1.5, sc.z + 0.1 * (sk.max.z - sk.min.z)), 0xb0b4bb, false]],
      'cartilaginous-joint': [[mid2(bone['lumbar-vertebrae'].find(e => e.name.endsWith('l3'))?.c, bone['lumbar-vertebrae'].find(e => e.name.endsWith('l4'))?.c), 0x2aa198, false]],
      'ball-socket-joint': [[top('humerus', 2.2), 0xe8793a, true], [top('femur', 2.5), 0xe8793a, true]],
      'hinge-joint': [[union(side('patella', 'R')).getCenter(new THREE.Vector3()), 0xd9a400, true], [top('ulna', 0), 0xd9a400, true]],
      'pivot-joint': [[bone['cervical-vertebrae'].find(e => e.name.startsWith('atlas'))?.c, 0x8a5cd6, false]],
      'gliding-joint': [[union(side('carpals', 'R')).getCenter(new THREE.Vector3()), 0x3b9ae1, false]],
      'saddle-joint': [[find('carpals', /^trapezium/, 'R'), 0xd6457d, true]],
    };
    // Schematic joint surfaces, scaled around the fitted bone landmarks.
    const jointShape = id => {
      const tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 12, 40, arc).rotateX(Math.PI / 2);
      if (id === 'hinge-joint') return mergeGeometries([
        tor(0.85, 0.24, Math.PI * 1.6).translate(-0.7, 0, 0),
        tor(0.85, 0.24, Math.PI * 1.6).translate(0.7, 0, 0),
        new THREE.SphereGeometry(1, 18, 12).scale(0.2, 1.3, 0.25).rotateZ(0.45),
        new THREE.SphereGeometry(1, 18, 12).scale(0.2, 1.3, 0.25).rotateZ(-0.45),
      ]);
      if (id === 'pivot-joint') return mergeGeometries([tor(1.15, 0.25), new THREE.SphereGeometry(1, 16, 12).scale(0.45, 1.3, 0.45)]);
      if (id === 'ball-socket-joint') return mergeGeometries([new THREE.SphereGeometry(1.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.7), tor(1.35, 0.2)]);
      if (id === 'fibrous-joint') return new THREE.SphereGeometry(1, 20, 12).scale(1.8, 0.23, 0.7);
      if (id === 'cartilaginous-joint') return new THREE.CylinderGeometry(1.5, 1.5, 0.55, 32).scale(1, 1, 0.8);
      return mergeGeometries([new THREE.SphereGeometry(1, 20, 12).scale(1.5, 0.28, 1.1).translate(0, 0.3, 0),
        new THREE.SphereGeometry(1, 20, 12).scale(1.5, 0.28, 1.1).translate(0, -0.3, 0)]);
    };
    for (const [id, list] of Object.entries(J)) for (const [pos, color, left] of list) {
      console.assert(pos, 'no landmark for joint', id);
      if (!pos) continue;
      const m = new THREE.Mesh(jointShape(id), new THREE.MeshStandardMaterial({ color, emissive: 0, roughness: 0.4, transparent: true, opacity: 0.92, depthTest: true }));
      m.position.copy(pos); m.renderOrder = 5; m.userData.id = id; m.visible = false;
      group.add(m); markers.push(m);
      if (id === 'hinge-joint' && !kneeMarker) kneeMarker = m;
      (parts[id] ??= []).push(m);
      targetsAt[2].push(m);
      (anchors[id] ??= []).push({ pos: pos.clone().add(new THREE.Vector3(left ? -2.2 : 2.2, 0, 0)), left, levels: [2] });
    }
    const hs = union(side('humerus', 'L'));
    anchors['synovial-joint'] = [{ pos: new THREE.Vector3(hs.min.x + 2.2, hs.max.y - 3, 0), left: false, levels: [2] }];
    // Fit the mirrored MRI atlas to the right patella. Other joints retain
    // their schematic surfaces because the atlas contains only the knee.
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
      loadBP3D('./assets/knee-spl.glb').then(records => {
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
        if (kneeReady && kneeMarker) kneeMarker.visible = false;
      }).catch(err => console.warn('Knee atlas unavailable, using joint schematic', err));
    }
    ready = true;
  }

  const setRegions = on => {
    regions = on;
    for (const [id, es] of Object.entries(bone)) if (APPENDICULAR.has(id)) for (const e of es) if (!e.cart) e.mesh.material.color.setHex(on ? 0x9ebbe0 : 0xe6decb);
  };

  function setDisplayState({ organ, level }) {
    const mine = organ === 'bone';
    showJoints = mine && level === 2;
    markers.forEach(m => (m.visible = showJoints && !(m === kneeMarker && kneeReady)));
    knee.visible = showJoints && kneeReady;
    muscle.group.visible = mine && level === 3;
  }

  function update(dt, { on, active, level, t }) {
    markers.forEach((m, i) => m.scale.setScalar(1 + 0.18 * Math.sin(t * 3 + i)));
    return muscle.update(dt, { on, active: active && level === 3 });
  }

  return { group, parts, targetsAt, anchors, notes, build, setRegions, setDisplayState, update, get ready() { return ready; }, get regions() { return regions; } };
}
