import * as THREE from 'three';
import { MUSCLE_KEYS } from './muscles-data.js';
import { fibre } from './realism.js';

// Muscular system: every named muscle mesh of body.glb (Z-Anatomy), grouped into one tappable structure per muscle
// (heads and parts share a card, left and right glow together). The body module draws these meshes as faint ghosts;
// here each mesh also gets its own solid material, swapped in while the Muscles organ is open (level ≥ 1).
// Diaphragm and intercostals belong to the lungs module (not in MUSCLE_KEYS) and only have text cards here.
// GLTFLoader turns "." into "" and spaces into "_"; this must stay in step with norm() in gen_muscles.py.
const clean = n => n.toLowerCase().replace(/_/g, ' ').replace(/\d{3}$/, '').replace(/[()]/g, '').replace(/ muscles?$/, '').trim();

export function createMuscles() {
  const parts = {}, targets = [], anchors = {}, dist = {};
  let lastKey = '';

  function build(bodyRoot) {
    bodyRoot.updateMatrixWorld(true);
    const midX = bodyRoot.position.x, byId = {};
    bodyRoot.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const id = MUSCLE_KEYS[clean(o.name)];
      if (!id) return;
      o.userData.muscle = id; // not userData.id: the reflex arc has its own id on the right quadriceps
      o.userData.baseMat = o.material;
      // one material per mesh: its fibre direction and tendon ends come from that mesh's own long axis (see realism.js)
      o.userData.mineMat = fibre(new THREE.MeshPhysicalMaterial({
        color: new THREE.Color().setHSL(0.006 + ((id.length * 7) % 9) / 600, 0.72, 0.16 + ((id.length * 13) % 7) / 130), roughness: 0.52, metalness: 0, transparent: true,
        clearcoat: 0.18, clearcoatRoughness: 0.4, sheen: 0.22, sheenColor: new THREE.Color(0xff8a78), sheenRoughness: 0.5,
      }), o);
      const box = new THREE.Box3().setFromObject(o);
      (byId[id] ??= []).push({ box, c: box.getCenter(new THREE.Vector3()) });
      (parts[id] ??= []).push(o);
      targets.push(o);
    });
    // label on the patient's right side (screen left), fly-to distance from the muscle's size
    for (const [id, es] of Object.entries(byId)) {
      const r = es.filter(e => e.c.x < midX - 1), use = r.length ? r : es;
      const b = use.reduce((a, e) => a.union(e.box), new THREE.Box3()), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      anchors[id] = [{ pos: r.length ? new THREE.Vector3(b.min.x, c.y, c.z) : c, left: !!r.length, levels: [1] }];
      dist[id] = THREE.MathUtils.clamp(Math.max(sz.x, sz.y, sz.z) * 1.7, 16, 70);
    }
    anchors['muscular-system'] = [{ pos: new THREE.Vector3(midX + 28, 0, 0), left: false, levels: [0] }];
  }

  // Muscles organ open at level ≥ 1: solid muscles; with Isolate, everything but the selected muscle fades
  function setDisplayState({ organ, level, selected, isolate }) {
    const on = organ === 'muscle' && level >= 1, sel = parts[selected] ? selected : null;
    const key = `${on}|${sel}|${isolate}`;
    if (key === lastKey) return;
    lastKey = key;
    for (const [id, ms] of Object.entries(parts)) for (const m of ms) {
      if (!on) { m.material = m.userData.baseMat; continue; }
      const mat = (m.material = m.userData.mineMat), fade = isolate && sel && sel !== id;
      mat.opacity = fade ? 0.2 : 1;
      mat.depthWrite = !fade;
      mat.emissive.setHex(id === sel ? 0x5a2400 : 0);
    }
  }

  return { parts, targets, anchors, dist, build, setDisplayState };
}
