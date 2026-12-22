import * as THREE from 'three';
import { loadBP3D } from './load-bp3d.js';
import { tissue } from './realism.js';

/**
 * Peripheral nerves (1 unit = 1 cm). Real Z-Anatomy meshes (CC BY-SA 4.0) from assets/nerves.glb, built by
 * tools/atlas/nerves.mjs; thin tubes are fattened there to ~0.9 mm radius. Brain stem and cord are pale context.
 * No phrenic nerve exists in the source: the lungs organ draws it.
 * Levels: 0 Body (faint) · 1 Nerves · 2 Head & neck · 3 Arm · 4 Trunk · 5 Leg.
 */
const SOMATIC = 0xe6c229, PLEXUS = 0xe39b22, CRANIAL = 0xf0dc6a, AUTONOMIC = 0xb9c43a, CORD = 0xd9cdb4;
const INWARD = ['lumbosacral-plexus', 'median-nerve', 'ulnar-nerve', 'radial-nerve']; // label towards the body in the full view: fits a phone
const COLOR = { 'nerves-system': CORD, 'cranial-nerves': CRANIAL, 'vagus-nerve': AUTONOMIC, 'sympathetic-trunk': AUTONOMIC, 'brachial-plexus': PLEXUS, 'lumbosacral-plexus': PLEXUS };
// label position per level: height (and side) to aim for; the anchor is the real vertex nearest it, front-most
const AT = {
  'cranial-nerves': { 1: 29, 2: 24 }, 'vagus-nerve': { 1: -2, 2: 19, 4: -12 }, 'spinal-roots': { 1: -22, 2: 20, 4: -24 },
  'brachial-plexus': { 1: 11, 2: 13, 3: 7 }, 'median-nerve': { 1: -30, 3: -30 }, 'ulnar-nerve': { 1: -44, 3: -18 }, 'radial-nerve': { 1: -12, 3: -40 },
  'musculocutaneous-nerve': { 3: -10 }, 'axillary-nerve': { 3: 5 }, 'intercostal-nerves': { 1: -8, 4: -3 }, 'lumbosacral-plexus': { 1: -36, 4: -30, 5: -38 },
  'femoral-nerve': { 1: -48, 5: -50 }, 'sciatic-nerve': { 1: -64, 5: -66 }, 'tibial-nerve': { 1: -105, 5: -105 }, 'fibular-nerve': { 1: -95, 5: -92 },
  'sympathetic-trunk': { 1: 4, 2: 17, 4: -6 },
};

// Camera target and distance → level (the region is where you look)
export function nerveLevel({ x, y }, d) {
  if (d > 250) return 0;
  if (d > 150) return 1;
  const dx = Math.abs(x + 2.2);
  if (dx > 8 && y < 11 && (y > -28 ? y > -36 : dx > 18 && y > -70)) return 3;
  return y >= 11 ? 2 : y > -36 ? 4 : 5;
}

export function createNerves() {
  const group = new THREE.Group();
  group.visible = false;
  const parts = {}, anchors = {}, notes = [], targets = [];
  const targetsAt = Array.from({ length: 6 }, () => targets);
  let loaded, last = -1;

  const build = () => (loaded ??= loadBP3D('assets/nerves.glb').then(records => {
    const mats = {};
    for (const { name, geometry } of records) {
      const [key, side] = name.split('|'), id = key === 'cns' ? 'nerves-system' : key;
      mats[id] ??= tissue(COLOR[id] ?? SOMATIC, { bump: 0.1 });
      const mesh = new THREE.Mesh(geometry, mats[id]);
      mesh.userData.id = id;
      mesh.userData.side = side;
      (parts[id] ??= []).push(mesh);
      targets.push(mesh);
      group.add(mesh);
    }
    for (const [id, at] of Object.entries(AT)) {
      // patient's right (screen left) when the structure has one
      const mesh = parts[id].find(m => m.userData.side === 'r') ?? parts[id][0], p = mesh.geometry.getAttribute('position');
      anchors[id] = Object.entries(at).map(([level, y]) => {
        let best = 0, score = -Infinity;
        for (let i = 0; i < p.count; i++) {
          const s = p.getZ(i) * 0.1 - Math.abs(p.getY(i) - y);
          if (s > score) { score = s; best = i; }
        }
        return { pos: new THREE.Vector3().fromBufferAttribute(p, best), left: mesh.userData.side === 'r' && !(level === '1' && INWARD.includes(id)), levels: [+level] };
      });
    }
    anchors['nerves-system'] = [{ pos: new THREE.Vector3(-30, 0, 0), left: false, levels: [0] }];
  }));

  function setDisplayState({ organ, level }) {
    group.visible = organ === 'nerves';
    if (!group.visible || level === last || !targets.length) return;
    last = level;
    for (const ms of Object.values(parts)) { ms[0].material.opacity = level ? 1 : 0.35; ms[0].material.depthWrite = !!level; }
  }

  const TEXT = ['Peripheral nervous system · 12 pairs of cranial + 31 pairs of spinal nerves', 'Nerves · tap one (thin nerves are drawn thicker than life)',
    'Head and neck · cranial nerves, vagus, sympathetic chain', 'Arm · brachial plexus C5–T1 and its branches',
    'Trunk · intercostal nerves, vagus, sympathetic trunk', 'Leg · femoral in front, sciatic behind'];
  const update = (dt, { level }) => ({ text: TEXT[level] ?? TEXT[0] });

  return { group, parts, anchors, notes, targetsAt, build, setDisplayState, update };
}
