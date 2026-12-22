import * as THREE from 'three';
import { tissue } from './realism.js';
import { buildTaperedTube } from './geom-helpers.js';
import { loadBP3D } from './load-bp3d.js';

export const EYE_SECTION = new THREE.Vector3(72, 26, 0);
const MAG = 8;
// direction from the section to the camera (main.js eyes view), for picking label spots
const VIEW = new THREE.Vector3(0.25, 0.65, 1).normalize();
const COLORS = {
  sclera: 0xe5dfcf, cornea: 0x9bdde5, iris: 0x47877c, lens: 0xe7e6b5,
  choroid: 0x82422d, retina: 0xe8a14b, vitreous: 0x91cbd2,
  lacrimal: 0xd58b79, pupil: 0x171b22, 'optic-nerve': 0xdab64c,
  'ciliary-muscle': 0xa84f45, 'ciliary-body': 0x6e332b, 'ciliary-processes': 0x8a4436, suspensory: 0xe9e3cf,
  macula: 0xf2c12e, fovea: 0xa8641a, 'optic-disc': 0xf4e3a6,
};
const PART_ID = { 'ciliary-muscle': 'ciliary-body', 'ciliary-processes': 'ciliary-body', suspensory: 'ciliary-body', macula: 'fovea', 'optic-disc': 'optic-nerve' };

export function createEyes() {
  const group = new THREE.Group(), globes = new THREE.Group(), section = new THREE.Group();
  group.add(globes, section);
  const parts = {}, anchors = {}, notes = [], outer = [], inner = [];
  const targetsAt = [outer, outer, inner];
  section.position.copy(EYE_SECTION);
  section.scale.setScalar(MAG); // section children are in cm of the real eye
  let rays = [], focus = 0;
  const lens = [];
  const V = a => new THREE.Vector3(...a);
  const add = (id, geometry, parent, targets, look = id, face = false) => {
    const key = 'eye-' + id;
    const opacity = { cornea: face ? 0.75 : 0.27, vitreous: face ? 0.22 : 0.12, lens: face ? 0.92 : 0.62 }[id] ?? 1;
    const mat = tissue(COLORS[look], { roughness: opacity < 1 ? 0.18 : 0.48, bump: opacity < 1 || parent === section ? 0.01 : 0.12 });
    mat.transparent = opacity < 1;
    mat.opacity = opacity;
    mat.depthWrite = opacity === 1;
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.userData.id = key;
    mesh.userData.baseEmissive = 0;
    (parts[key] ??= []).push(mesh);
    targets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const at = (id, pos, levels) => (anchors[id] ??= []).push({ pos: pos.clone(), left: pos.x > 40 ? pos.x < EYE_SECTION.x : pos.x < -2.2, levels });
  async function build() {
    const [records, cuts] = await Promise.all([loadBP3D('./assets/eyes-bp3d.glb'), loadBP3D('./assets/eye-section.glb')]);
    for (const r of records) {
      [r.id, r.side] = r.name.split('|');
      r.geo = r.geometry;
    }
    const sclera = records.find(r => r.id === 'sclera' && r.side === 'left');
    if (!sclera) throw new Error('Missing left sclera');
    const seen = new Set();
    for (const { id, side, geo } of records) {
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      if (['sclera', 'cornea', 'iris', 'lacrimal'].includes(id)) {
        add(id, geo, globes, outer);
        if (side === 'left' && !seen.has('outer-' + id)) {
          at('eye-' + id, c.clone().add(new THREE.Vector3(0, 0, 0.2)), [1]);
          seen.add('outer-' + id);
        }
      }
    }
    // the section: the real left eye cut through its optic axis (the file has the cut facing +z; here it faces up, front = +z)
    for (const { name, geometry } of cuts) {
      const look = name.replace(/-cut$/, '');
      geometry.rotateX(-Math.PI / 2).computeBoundingBox();
      const mesh = add(PART_ID[look] ?? look, geometry, section, inner, look, look !== name);
      if (look === 'lens') lens.push(mesh);
    }
    // accommodation scales the lens around its own centre
    const lc = lens.reduce((b, m) => b.union(m.geometry.boundingBox), new THREE.Box3()).getCenter(new THREE.Vector3());
    for (const m of lens) {
      m.geometry.translate(-lc.x, -lc.y, -lc.z);
      m.position.copy(lc);
    }
    for (const side of ['left', 'right']) {
      const sc = records.find(r => r.id === 'sclera' && r.side === side).geo.boundingBox.getCenter(new THREE.Vector3());
      const sign = side === 'left' ? -1 : 1;
      const pts = [sc.clone().add(V([0, 0, -1.05])), sc.clone().add(V([sign * 0.45, -0.06, -1.8])),
        sc.clone().add(V([sign * 1.1, -0.1, -2.7]))];
      add('optic-nerve', buildTaperedTube(pts, u => 0.2 + u * 0.05, 20, 12), globes, outer);
    }
    // one label per part, on the visible spot nearest to the place wanted (cm from the eye's centre: x right, z front)
    const spots = {
      sclera: [-1.2, 0, -0.2], choroid: [1.05, 0, -0.55], retina: [0.65, -0.3, -0.75], vitreous: [-0.3, 0, -0.1],
      lens: [-0.15, 0, 0.9], cornea: [0.3, 0, 1.25], iris: [0.35, 0, 1], 'ciliary-body': [-0.7, 0, 0.75],
      pupil: [0, 0, 1.07], fovea: [0, -0.1, -0.95], 'optic-nerve': [-0.6, 0, -1.5],
    };
    group.updateMatrixWorld(true);
    for (const [id, spot] of Object.entries(spots)) at('eye-' + id, shownSpot('eye-' + id, V(spot)), [2]);
    at('eyes-system', V([-2.2, 29, 6]), [0]);
    // Schematic light rays, shown only in the magnified section.
    for (const x of [-0.3, 0, 0.3]) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.8 }));
      line.frustumCulled = false; section.add(line); rays.push({ line, x });
    }
    notes.push({ text: 'Left eye, cut open · 3D reference model, magnified ×8 · optic nerve and light rays drawn', pos: EYE_SECTION.clone().add(V([0, 11, 0])), levels: [2], cls: 'cap' });
    setDisplayState({ organ: '', level: 0 });
  }
  // world position of the visible sample of a part closest to `want`; see-through parts do not hide what is behind them
  function shownSpot(id, want) {
    const ray = new THREE.Raycaster(), goal = want.multiplyScalar(MAG).add(EYE_SECTION), mid = new THREE.Vector3(), tri = new THREE.Triangle();
    const samples = [];
    for (const m of parts[id].filter(m => m.parent === section)) {
      const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix.count / 3;
      for (let f = 0; f < n; f += Math.ceil(n / 600)) {
        tri.setFromAttributeAndIndices(p, ix.getX(f * 3), ix.getX(f * 3 + 1), ix.getX(f * 3 + 2)).getMidpoint(mid);
        samples.push(mid.clone().applyMatrix4(m.matrixWorld));
      }
    }
    samples.sort((p, q) => p.distanceToSquared(goal) - q.distanceToSquared(goal));
    const found = samples.find(q => {
      ray.set(q.clone().addScaledVector(VIEW, 30), VIEW.clone().negate());
      const hit = ray.intersectObjects(inner, false).find(h => h.object.userData.id === id || !h.object.material.transparent);
      return hit?.object.userData.id === id && hit.point.distanceTo(q) < 0.3;
    });
    console.assert(found, 'eye section: hidden part', id);
    return found ?? samples[0];
  }
  function setDisplayState({ organ, level }) {
    group.visible = organ === 'eyes' && level > 0;
    globes.visible = level === 1;
    section.visible = level === 2;
  }
  function update(dt, near) {
    focus = THREE.MathUtils.damp(focus, near ? 1 : 0, 5, dt);
    for (const m of lens) m.scale.z = 1 + 0.25 * focus;
    for (const { line, x } of rays) {
      // just above the cut face: in (near light still spreading) → cornea → lens → fovea
      const a = line.geometry.attributes.position;
      a.setXYZ(0, x * (1 - 0.6 * focus), 0.05, 2.1);
      a.setXYZ(1, x, 0.05, 1.2);
      a.setXYZ(2, x * 0.75, 0.05, 0.9);
      a.setXYZ(3, 0, 0.05, -0.92);
      a.needsUpdate = true;
    }
    return { text: near ? 'Near focus · lens becomes rounder' : 'Distant focus · lens is flatter' };
  }
  return { group, parts, anchors, notes, targetsAt, build, setDisplayState, update };
}
