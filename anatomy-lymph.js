import * as THREE from 'three';
import { loadBP3D } from './load-bp3d.js';
import { LOOK as REAL, tissue } from './realism.js';

export const NODE_C = new THREE.Vector3(75, -105, 0);
const MAG = 15;

/**
 * Lymphatic system (1 unit = 1 cm), from assets/lymph.glb (tools/atlas/lymph.mjs). In the body: spleen, palatine tonsils, thymus and
 * lymph node groups (Z-Anatomy). Inset: one real lymph node cut open (HuBMAP), magnified ×15. No lymph vessels are drawn: the source has none.
 * Levels: 0 Body · 1 Lymph organs · 2 Lymph node inset.
 */
export function createLymph() {
  const group = new THREE.Group(), body = new THREE.Group(), inset = new THREE.Group();
  inset.position.copy(NODE_C);
  inset.scale.setScalar(MAG);
  group.add(body, inset);
  group.visible = false;
  const parts = {}, anchors = {}, notes = [], bodyT = [], insetT = [];
  const targetsAt = [bodyT, bodyT, insetT];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const world = p => p.clone().multiplyScalar(MAG).add(NODE_C);
  const at = (id, pos, left, levels) => (anchors[id] ??= []).push({ pos, left, levels });

  const SOLID = { opacity: 1, transparent: false, side: THREE.DoubleSide };
  const LOOK = {
    spleen: REAL.spleen.color, 'palatine-tonsils': 0xd9707a, 'lymph-thymus': 0xd9b48a,
    'neck-nodes': 0x4f8f2f, 'axillary-nodes': 0x4f8f2f, 'chest-nodes': 0x4f8f2f, 'abdominal-nodes': 0x4f8f2f, 'inguinal-nodes': 0x4f8f2f,
    'node-capsule': 0xe6d3b8, 'node-floor': 0x8a6f68, 'node-follicles': 0x8a6cc9, 'node-paracortex': 0x4f9b76, 'node-medulla': 0xd08a4c,
    'node-vessels': 0xc0392b, 'node-afferent': 0xd9cc4a, 'node-efferent': 0x3fb8c4,
  };

  async function load() {
    const mats = {};
    for (const { name, geometry } of await loadBP3D('./assets/lymph.glb')) {
      const id = name.split('|')[0].replace(/-cut$/, ''), isNode = id.startsWith('node-');
      const mesh = new THREE.Mesh(geometry, mats[id] ??= tissue(LOOK[id], id === 'spleen' ? { ...REAL.spleen, ...SOLID } : SOLID));
      (isNode ? inset : body).add(mesh);
      if (id === 'node-floor') continue; // only the pale background of the cut: nothing to name
      mesh.userData.id = id;
      mesh.userData.baseEmissive = 0;
      (parts[id] ??= []).push(mesh);
      (isNode ? insetT : bodyT).push(mesh);
    }
    group.updateMatrixWorld(true);

    // labels sit on a real vertex: the frontmost one in the chosen region
    const front = (id, keep = () => true) => {
      let best = null;
      const q = V(0, 0, 0);
      for (const m of parts[id]) {
        const p = m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) if (keep(q.fromBufferAttribute(p, i)) && (!best || q.z > best.z)) best = q.clone();
      }
      console.assert(best, 'lymph: no anchor for', id);
      return best ?? V(0, 0, 0);
    };
    const side = (id, keep) => { const p = front(id, keep); at(id, p, p.x < -2.2, [1]); };
    side('spleen');
    side('palatine-tonsils', p => p.x < -2.2);
    side('lymph-thymus', p => p.x > -2.2 && p.y > 3);
    side('neck-nodes', p => p.x < -4 && p.y > 11 && p.y < 17);
    side('axillary-nodes', p => p.x < -12 && p.y > -2 && p.y < 7);
    side('chest-nodes', p => p.x > 1 && p.y > -2 && p.y < 4);
    side('abdominal-nodes', p => p.x < -4 && p.y > -36 && p.y < -24);
    side('inguinal-nodes', p => p.x > 0 && p.y > -52 && p.y < -42);
    at('lymph-system', front('axillary-nodes', p => p.x > 8 && p.y > -2), false, [0]);

    for (const [id, left] of [['node-capsule', true], ['node-follicles', false], ['node-paracortex', true], ['node-medulla', false],
      ['node-vessels', false], ['node-afferent', true], ['node-efferent', false]]) at(id, world(seen(id)), left, [2]);
    notes.push({ text: `One lymph node, cut open · 3D reference model, magnified ×${MAG}`, pos: world(V(0, 0.78, 0)), levels: [2], cls: 'cap' });
  }

  // Of a part's triangles that nothing covers from the front, the one with the most others within 1 mm (node-local cm)
  function seen(id) {
    const ray = new THREE.Raycaster(), pts = [], all = [...insetT];
    for (const m of parts[id]) {
      const p = m.geometry.attributes.position, idx = m.geometry.index, n = (idx?.count ?? p.count) / 3, step = Math.max(1, Math.ceil(n / 80));
      for (let t = 0; t < n; t += step) {
        const q = V(0, 0, 0);
        for (let k = 0; k < 3; k++) q.add(new THREE.Vector3().fromBufferAttribute(p, idx ? idx.getX(t * 3 + k) : t * 3 + k));
        q.divideScalar(3);
        ray.set(world(q).setZ(NODE_C.z + 30), V(0, 0, -1));
        if (ray.intersectObjects(all, false)[0]?.object.userData.id === id) pts.push(q);
      }
    }
    console.assert(pts.length, 'lymph node: hidden part', id);
    const near = a => pts.filter(b => b.distanceTo(a) < 0.1).length;
    return pts.reduce((a, b) => (near(b) > near(a) ? b : a), pts[0] ?? V(0, 0, 0));
  }

  let loading = null;
  const build = () => (loading ??= load());

  function setDisplayState({ organ, level }) {
    group.visible = organ === 'lymph';
    body.visible = level < 2;
    inset.visible = level === 2;
  }

  function update(dt, { active, level }) {
    if (!active) return { text: '' };
    return {
      text: level === 0 ? 'Lymphatic system · tap the lymph organs'
        : level === 1 ? 'Primary: thymus (and bone marrow) · Secondary: spleen, nodes, tonsils'
          : 'Lymph in by afferent vessels → cortex → medulla → out by the efferent vessel',
    };
  }

  return { group, parts, targetsAt, anchors, notes, build, update, setDisplayState };
}
