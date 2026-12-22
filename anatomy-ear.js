import * as THREE from 'three';
import { loadBP3D } from './load-bp3d.js';
import { tissue } from './realism.js';

export const EAR_C = new THREE.Vector3(75, 105, 0);
const MAG = 16;

// Drawn pinna (6.2 × 3.5 cm, adult size) and ear canal (2.5 cm), from the measured eardrum centre out to the side of the skull (2.5 cm further out).
// side: 1 = left, -1 = right
function outerEar(drum, side) {
  const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), S = THREE.MathUtils.smoothstep, NR = 40, NA = 96;
  const relief = (rho, a) => {
    const c = Math.cos(a), s = Math.sin(a), u = 1.75 * rho * c, w = 3.1 * rho * s;
    const helix = 0.42 * bump(rho, 0.9, 0.08) * S(s, -0.65, -0.2) * (c < 0 ? S(s, -0.1, 0.35) : 1);
    const anti = 0.34 * bump(rho, 0.6, 0.11) * S(c, -0.35, 0.25) * S(s, -0.85, -0.5);
    const concha = -0.8 * Math.exp(-((u + 0.45) ** 2 + ((w + 0.5) * 0.8) ** 2) / 0.6);
    const tragus = 0.45 * Math.exp(-((u + 1.4) ** 2 + ((w + 0.55) * 0.8) ** 2) / 0.09);
    return helix + anti + concha + tragus;
  };
  const pos = [], idx = [], turn = new THREE.Euler(-0.17, 0.42, 0, 'YXZ'), q = new THREE.Vector3(), root = new THREE.Vector3(2.5, 0.55, -0.6);
  for (const back of [0, 1]) for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
    const rho = i / NR, a = (j / NA) * 2 * Math.PI, s = Math.sin(a), h = relief(rho, a);
    q.set(0, 3.1 * rho * s, -1.75 * rho * Math.cos(a) * (1 - 0.35 * Math.max(0, -s) ** 1.5)); // back of the ear = −z
    q.x = back ? h * 0.8 - 0.26 * (1 - rho ** 8) : h;
    q.applyEuler(turn).add(root);
    pos.push(drum.x + side * q.x, drum.y + q.y, drum.z + q.z);
  }
  const W = NA + 1, half = (NR + 1) * W;
  for (const b of [0, 1]) for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const k = b * half + i * W + j, f = (b === 1) !== (side < 0);
    idx.push(...(f ? [k, k + 1, k + W, k + 1, k + W + 1, k + W] : [k, k + W, k + 1, k + 1, k + W, k + W + 1]));
  }
  const pinna = new THREE.BufferGeometry();
  pinna.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pinna.setIndex(idx);
  pinna.computeVertexNormals();
  const P = (x, y, z) => new THREE.Vector3(drum.x + side * x, drum.y + y, drum.z + z);
  const canal = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(0.05, 0, 0), P(0.9, 0.12, 0.1), P(1.5, 0.1, -0.15), P(2.0, 0.1, -0.1)]), 32, 0.36, 20, false);
  return [pinna, canal];
}

/**
 * Ear (1 unit = 1 cm), from assets/ear.glb (tools/atlas/ear.mjs): eardrum, ossicles, auditory tube and nerve (Z-Anatomy), inner ear (NIH 3D), both sides.
 * The inset shows the same left eardrum, ossicles and inner ear magnified ×16. The outer ear (pinna and canal) is drawn: no free mesh exists.
 * Levels: 0 Body · 1 Ear in place · 2 Middle and inner ear magnified.
 */
export function createEar() {
  const group = new THREE.Group(), body = new THREE.Group(), inset = new THREE.Group();
  inset.position.copy(EAR_C);
  group.add(body, inset);
  group.visible = false;
  const parts = {}, anchors = {}, notes = [], bodyT = [], insetT = [];
  const targetsAt = [bodyT, bodyT, insetT];
  const at = (id, pos, left, levels) => (anchors[id] ??= []).push({ pos, left, levels });
  const LOOK = { 'ear-pinna': 0xdca58a, 'ear-tympanum': 0xd9a79a, 'ear-malleus': 0xe8d9a8, 'ear-incus': 0xd9c088, 'ear-stapes': 0xcf9f6a, 'ear-eustachian-tube': 0xc98083, 'ear-nerve': 0xe3c94a,
    'ear-cochlea': 0xb58fc4, 'ear-vestibule': 0xd98f8f, 'ear-semicircular-canals': 0x7fb0c8 };
  const INSET = ['ear-tympanum', 'ear-malleus', 'ear-incus', 'ear-stapes', 'ear-vestibule', 'ear-cochlea', 'ear-semicircular-canals']; // the tube stops 1.1 cm short of these in the source

  async function load() {
    const mats = {}, geo = {}, reg = (id, mesh, parent, list) => {
      mesh.userData.id = id;
      mesh.userData.baseEmissive = 0;
      (parts[id] ??= []).push(mesh);
      list.push(mesh);
      parent.add(mesh);
    };
    for (const { name, geometry } of await loadBP3D('./assets/ear.glb')) {
      const [id, side] = name.split('|');
      mats[id] ??= tissue(LOOK[id], { opacity: 1, transparent: false, side: THREE.DoubleSide });
      reg(id, new THREE.Mesh(geometry, mats[id]), body, bodyT);
      geo[name] = geometry;
    }
    for (const side of [1, -1]) for (const g of outerEar(geo[`ear-tympanum|${side > 0 ? 'l' : 'r'}`].boundingBox.getCenter(new THREE.Vector3()), side)) {
      mats['ear-pinna'] ??= tissue(LOOK['ear-pinna'], { opacity: 1, transparent: false, side: THREE.DoubleSide });
      reg('ear-pinna', new THREE.Mesh(g, mats['ear-pinna']), body, bodyT);
    }
    // one scale about the centre of these left-ear parts
    const centre = INSET.reduce((b, id) => b.union(geo[`${id}|l`].boundingBox), new THREE.Box3()).getCenter(new THREE.Vector3());
    for (const id of INSET) reg(id, new THREE.Mesh(geo[`${id}|l`].clone().translate(-centre.x, -centre.y, -centre.z).scale(MAG, MAG, MAG), mats[id]), inset, insetT);
    group.updateMatrixWorld(true);

    // labels on real vertices: the frontmost one that passes `keep`
    const front = (mesh, keep = () => true) => {
      const p = mesh.geometry.attributes.position, q = new THREE.Vector3();
      let best = null;
      for (let i = 0; i < p.count; i++) if (keep(q.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)) && (!best || q.z > best.z)) best = q.clone();
      console.assert(best, 'ear: no anchor for', mesh.userData.id);
      return best ?? q;
    };
    const [L, R] = [0, 1]; // order of the sides in the file
    // everything is within 2 cm here: five labels fit, the ossicles and vestibule are named in the inset only
    at('ear-semicircular-canals', front(parts['ear-semicircular-canals'][L], p => p.y > 27.7), true, [1]);
    at('ear-eustachian-tube', front(parts['ear-eustachian-tube'][L], p => p.x > 0.3), false, [1]);
    at('ear-cochlea', front(parts['ear-cochlea'][R], p => p.y > 27.2), true, [1]);
    at('ear-tympanum', front(parts['ear-tympanum'][R], p => p.y < 26.5), true, [1]);
    at('ear-nerve', front(parts['ear-nerve'][R], p => p.x > -5.45 && p.x < -5.2), false, [1]);
    at('ear-pinna', front(parts['ear-pinna'][0], p => p.y > 28), false, [1]);
    at('ear-system', front(parts['ear-pinna'][0], p => p.y > 26), false, [0]);
    const inT = id => parts[id][2];
    const top = p => p.y > EAR_C.y + 6;
    at('ear-malleus', front(inT('ear-malleus'), top), false, [2]);
    at('ear-incus', front(inT('ear-incus')), false, [2]);
    at('ear-stapes', front(inT('ear-stapes')), false, [2]);
    at('ear-tympanum', front(inT('ear-tympanum'), p => p.y < EAR_C.y - 6), false, [2]);
    at('ear-semicircular-canals', front(inT('ear-semicircular-canals'), top), true, [2]);
    at('ear-vestibule', front(inT('ear-vestibule')), true, [2]);
    at('ear-cochlea', front(inT('ear-cochlea')), true, [2]);
    notes.push({ text: `Left middle and inner ear · 3D atlas and MRI models, magnified ×${MAG}`, pos: new THREE.Vector3(0, 19, 0).add(EAR_C), levels: [2], cls: 'cap' });
  }

  let loading = null;
  const build = () => (loading ??= load());

  function setDisplayState({ organ, level }) {
    group.visible = organ === 'ear';
    body.visible = level < 2;
    inset.visible = level === 2;
  }

  function update(dt, { active, level }) {
    if (!active) return { text: '' };
    return {
      text: level === 0 ? 'Ear · hearing and balance · tap the ear'
        : level === 1 ? 'Outer ear on the head · middle and inner ear inside the temporal bone'
          : 'Sound → eardrum → malleus → incus → stapes → oval window → cochlea → auditory nerve',
    };
  }

  return { group, parts, targetsAt, anchors, notes, build, update, setDisplayState };
}
