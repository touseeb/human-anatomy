import * as THREE from 'three';
import { loadBP3D } from './load-bp3d.js';
import { LOOK as REAL, tissue } from './realism.js';
import { frontView } from './geom-helpers.js';

// Paths of the drawn vessels, cm. Points were measured on the body's own meshes: [distance from the midline, y, z]; `both` paths are mirrored.
// Duct: right of the aorta on the front of the vertebrae, crosses to the left at T5, ends where the left jugular and subclavian veins meet.
const MID = -2.2;
const DUCT = [[-.4, -22.6, .95], [-.5, -21, .75], [-.7, -18, 0], [-.8, -15, -.85], [-.5, -12, -1.75], [-.4, -9, -2.65], [-.4, -6, -3.3], [-.4, -3, -3.85], [-.3, 0, -4.15], [.2, 3, -4.25], [1.2, 6, -3.95], [1.7, 9, -3.3], [2.1, 12, -1.5], [2.6, 12.9, -.4], [2.7, 11.4, .5]];
const RIGHT_DUCT = [[-3.4, 13.3, -.5], [-3.1, 12.7, -.3], [-2.8, 11.4, .5]];
const both = [
  [[3.3, -111.4, -4.1], [2.4, -97.4, -5.3], [1.9, -83.4, -5.9], [3.1, -69.4, -.7], [6.3, -55.4, .6], [6.4, -51, 3], [5.7, -45, 4]], // beside the great saphenous vein to the groin nodes
  [[5.7, -45, 4], [4.6, -42, -1.9], [3.5, -38, -1.9], [3.4, -34, .3], [2.7, -30, 1.4], [1.6, -26, 1.4], [-.4, -22.6, .95]], // pelvic and lumbar nodes to the duct
  [[23.8, -46, -.8], [22.5, -40, -1.3], [20.7, -34, -2.6], [18.5, -28, -4.2], [18.1, -22, -5], [18.5, -16, -5.7], [17.4, -10, -5.2], [15.8, -4, -3.2], [14.7, 4, -.9]], // beside the basilic vein to the armpit nodes
  [[14.7, 4, -.9], [10.9, 6.3, -.7], [8.6, 10, .3], [5.5, 11.8, .9], [2.8, 11.5, .6]], // subclavian trunk
  [[3.6, 23, 2.2], [3.2, 17, -1], [3.1, 14, -.6], [2.8, 11.6, .5]], // jugular trunk
];

export const NODE_C = new THREE.Vector3(75, -105, 0);
const MAG = 15;

/**
 * Lymphatic system (1 unit = 1 cm), from assets/lymph.glb (tools/atlas/lymph.mjs). In the body: spleen, palatine tonsils, thymus and
 * lymph node groups (Z-Anatomy). Inset: one real lymph node cut open (HuBMAP), magnified ×15.
 * The lymph vessels and the two ducts are drawn (no free mesh exists), along the measured veins, nodes and backbone.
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
    'lymph-vessels': 0x9ccf6a, 'thoracic-duct': 0xf0c419, 'right-lymphatic-duct': 0xe08a2b,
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
    // lymph vessels look beaded: they bulge between their valves
    const draw = (id, path, r, end = r) => {
      const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => V(MID + x, y, z)), false, 'centripetal'), len = curve.getLength(), n = Math.ceil(len * 4), K = 8;
      const geo = new THREE.TubeGeometry(curve, n, 1, K, false), p = geo.attributes.position, c = V(0, 0, 0), q = V(0, 0, 0);
      for (let i = 0; i <= n; i++) {
        curve.getPointAt(i / n, c);
        const k = r + (end - r) * Math.min(1, (i / n) * 8), w = k * (0.78 + 0.3 * Math.abs(Math.sin(Math.PI * len * i / n / 1.5)));
        for (let j = 0; j <= K; j++) p.setXYZ(i * (K + 1) + j, ...q.fromBufferAttribute(p, i * (K + 1) + j).sub(c).multiplyScalar(w).add(c).toArray());
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mats[id] ??= tissue(LOOK[id], SOLID));
      Object.assign(mesh.userData, { id, baseEmissive: 0 });
      body.add(mesh);
      (parts[id] ??= []).push(mesh);
      bodyT.push(mesh);
    };
    draw('thoracic-duct', DUCT, 0.42, 0.24); // starts as the wider cisterna chyli
    draw('right-lymphatic-duct', RIGHT_DUCT, 0.2);
    for (const path of both) for (const side of [1, -1]) draw('lymph-vessels', path.map(([x, y, z]) => [x === -.4 ? x : side * x, y, z]), 0.15);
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
    side('thoracic-duct', p => p.y > -16 && p.y < -13);
    side('right-lymphatic-duct');
    side('lymph-vessels', p => p.x > 0 && p.y > -80 && p.y < -60);
    at('lymph-system', front('axillary-nodes', p => p.x > 8 && p.y > -2), false, [0]);

    group.updateMatrixWorld(true);
    const cover = frontView(insetT);
    for (const [id, left] of [['node-capsule', true], ['node-follicles', false], ['node-paracortex', true], ['node-medulla', false],
      ['node-vessels', false], ['node-afferent', true], ['node-efferent', false]]) at(id, world(seen(id, cover)), left, [2]);
    notes.push({ text: `One lymph node, cut open · 3D reference model, magnified ×${MAG}`, pos: world(V(0, 0.78, 0)), levels: [2], cls: 'cap' });
  }

  // Of a part's triangles that nothing covers from the front, the one with the most others within 1 mm (node-local cm)
  function seen(id, cover) {
    const pts = [];
    for (const m of parts[id]) {
      const p = m.geometry.attributes.position, idx = m.geometry.index, n = (idx?.count ?? p.count) / 3, step = Math.max(1, Math.ceil(n / 80));
      for (let t = 0; t < n; t += step) {
        const q = V(0, 0, 0);
        for (let k = 0; k < 3; k++) q.add(new THREE.Vector3().fromBufferAttribute(p, idx ? idx.getX(t * 3 + k) : t * 3 + k));
        q.divideScalar(3);
        const w = world(q);
        if (cover(w.x, w.y)?.userData.id === id) pts.push(q);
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
