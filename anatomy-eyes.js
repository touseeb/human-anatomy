import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { tissue } from './realism.js';
import { buildTaperedTube } from './geom-helpers.js';

export const EYE_SECTION = new THREE.Vector3(72, 26, 0);
const MAG = 8;
const COLORS = {
  sclera: 0xe5dfcf, cornea: 0x9bdde5, iris: 0x47877c, lens: 0xe7e6b5,
  choroid: 0x82422d, retina: 0xe8a14b, vitreous: 0x91cbd2,
  lacrimal: 0xd58b79, pupil: 0x171b22, 'optic-nerve': 0xdab64c,
};

export function createEyes() {
  const group = new THREE.Group(), globes = new THREE.Group(), section = new THREE.Group();
  group.add(globes, section);
  const parts = {}, anchors = {}, notes = [], outer = [], inner = [];
  const targetsAt = [outer, outer, inner];
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), EYE_SECTION.y);
  let lens = null, rays = [], focus = 0;
  const V = a => new THREE.Vector3(...a);
  const add = (id, geometry, parent, targets, clipped = false) => {
    const key = 'eye-' + id;
    const transparent = ['cornea', 'lens', 'vitreous'].includes(id);
    const mat = tissue(COLORS[id], { roughness: transparent ? 0.18 : 0.48, bump: transparent ? 0.01 : 0.12 });
    mat.transparent = transparent;
    mat.opacity = id === 'cornea' ? 0.27 : id === 'vitreous' ? 0.16 : id === 'lens' ? 0.62 : 1;
    mat.depthWrite = !transparent;
    mat.side = THREE.DoubleSide;
    if (clipped) mat.clippingPlanes = [cut];
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.userData.id = key;
    mesh.userData.baseEmissive = 0;
    (parts[key] ??= []).push(mesh);
    targets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const at = (id, pos, levels) => (anchors[id] ??= []).push({ pos: pos.clone(), left: pos.x > 40 ? pos.x < EYE_SECTION.x : pos.x < -2.2, levels });
  function bake(obj) {
    const src = obj.geometry, a = src.getAttribute('position');
    const p = new Float32Array(a.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(obj.matrixWorld).toArray(p, i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    if (src.index) g.setIndex(src.index.clone());
    g.computeVertexNormals(); g.computeBoundingBox();
    return g;
  }
  async function build() {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/eyes-bp3d.glb');
    gltf.scene.updateMatrixWorld(true);
    const records = [];
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const [id, side] = o.name.split('|');
      records.push({ id, side, geo: bake(o) });
    });
    const sclera = records.find(r => r.id === 'sclera' && r.side === 'left');
    if (!sclera) throw new Error('Missing left sclera');
    const center = sclera.geo.boundingBox.getCenter(new THREE.Vector3());
    const sectionPoint = p => p.clone().sub(center).multiplyScalar(MAG).add(EYE_SECTION);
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
      if (side !== 'left' || id === 'lacrimal') continue;
      const g = geo.clone().translate(-center.x, -center.y, -center.z).scale(MAG, MAG, MAG)
        .translate(EYE_SECTION.x, EYE_SECTION.y, EYE_SECTION.z);
      const mesh = add(id, g, section, inner, true);
      if (id === 'lens') {
        // Scale around the lens centre during accommodation.
        const lc = g.boundingBox ? g.boundingBox.getCenter(new THREE.Vector3()) : sectionPoint(c);
        g.translate(-lc.x, -lc.y, -lc.z);
        mesh.position.copy(lc);
        lens = mesh;
      }
      const p = sectionPoint(c);
      p.y = Math.min(p.y, EYE_SECTION.y - 0.5);
      if (!seen.has('inner-' + id)) { at('eye-' + id, p, [2]); seen.add('inner-' + id); }
      if (id === 'choroid') {
        const retina = geo.clone().translate(-center.x, -center.y, -center.z).scale(0.96, 0.96, 0.96)
          .scale(MAG, MAG, MAG).translate(EYE_SECTION.x, EYE_SECTION.y, EYE_SECTION.z);
        add('retina', retina, section, inner, true);
        if (!seen.has('retina')) {
          at('eye-retina', p.clone().add(new THREE.Vector3(0, -1, -1)), [2]);
          seen.add('retina');
        }
      }
    }
    for (const side of ['left', 'right']) {
      const sc = records.find(r => r.id === 'sclera' && r.side === side).geo.boundingBox.getCenter(new THREE.Vector3());
      const sign = side === 'left' ? -1 : 1;
      const pts = [sc.clone().add(V([0, 0, -1.05])), sc.clone().add(V([sign * 0.45, -0.06, -1.8])),
        sc.clone().add(V([sign * 1.1, -0.1, -2.7]))];
      add('optic-nerve', buildTaperedTube(pts, u => 0.2 + u * 0.05, 20, 12), globes, outer);
      if (side === 'left') {
        const sg = pts.map(sectionPoint);
        add('optic-nerve', buildTaperedTube(sg, u => (0.2 + u * 0.05) * MAG, 20, 12), section, inner, true);
        at('eye-optic-nerve', sg[1], [2]);
        const iris = records.find(r => r.id === 'iris' && r.side === side).geo.boundingBox.getCenter(new THREE.Vector3());
        const pupil = new THREE.CircleGeometry(0.23 * MAG, 32);
        const pm = add('pupil', pupil, section, inner, true);
        pm.position.copy(sectionPoint(iris)); pm.position.z -= 0.08 * MAG;
        at('eye-pupil', pm.position.clone().add(V([0, -0.5, 0])), [2]);
      }
    }
    // Place shell labels along the cut edge so their centres do not overlap.
    const callouts = {
      'eye-sclera': [-9, -1, 0], 'eye-choroid': [-7.5, -1.5, -3],
      'eye-retina': [7, -1, -3], 'eye-vitreous': [2.5, -2, -1],
      'eye-lens': [-2, -2, 5], 'eye-iris': [3, -2, 7],
      'eye-pupil': [0, -3, 8], 'eye-cornea': [-4, -2, 9],
    };
    for (const [id, offset] of Object.entries(callouts))
      for (const a of anchors[id] ?? []) if (a.levels.includes(2)) {
        a.pos.copy(EYE_SECTION).add(V(offset)); a.left = offset[0] < 0;
      }
    at('eyes-system', V([-2.2, 29, 6]), [0]);
    // Schematic light rays, shown only in the magnified section.
    for (const y of [-0.65, -1.5, -2.4]) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.8 }));
      line.frustumCulled = false; section.add(line); rays.push({ line, y });
    }
    notes.push({ text: 'Eye section · schematic ×8', pos: EYE_SECTION.clone().add(V([0, 11, 0])), levels: [2] });
    setDisplayState({ organ: '', level: 0 });
  }
  function setDisplayState({ organ, level }) {
    group.visible = organ === 'eyes' && level > 0;
    globes.visible = level === 1;
    section.visible = level === 2;
  }
  function update(dt, near) {
    focus = THREE.MathUtils.damp(focus, near ? 1 : 0, 5, dt);
    if (lens) lens.scale.z = 1 + 0.25 * focus;
    for (const { line, y } of rays) {
      const a = line.geometry.attributes.position;
      const z = EYE_SECTION.z, x = EYE_SECTION.x, cy = EYE_SECTION.y;
      a.setXYZ(0, x, cy + y * (1 + focus * 0.6), z + 17);
      a.setXYZ(1, x, cy + y, z + 7.5);
      a.setXYZ(2, x, cy + y * 0.75, z + 4);
      a.setXYZ(3, x, cy - 0.3, z - 8);
      a.needsUpdate = true;
    }
    return { text: near ? 'Near focus · lens becomes rounder' : 'Distant focus · lens is flatter' };
  }
  return { group, parts, anchors, notes, targetsAt, build, setDisplayState, update };
}
