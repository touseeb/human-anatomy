// Lets soft organs give way to what they lie against (organs from three atlases poked into each other by up to 2 cm). Nothing is moved by hand:
// every point found inside a neighbour is carried to that neighbour's surface, and the tissue around it follows smoothly, so organs get the dents they have in life.
// Changes assets/{organs,digestive-bp3d,digestive-extras,vessels}.glb in place, so run it after any of their own build scripts, then bake-ao.mjs for the same files.
// Input: the whole body as the app places it: await dumpBody('body.bin') from tools/look-around.js, saved as tools/atlas/src/body.bin
// Run: node tools/atlas/press.mjs [organ …]
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { read, write } from './lib.mjs';

const ONE = new THREE.Matrix4(), V = () => new THREE.Vector3(), only = process.argv.slice(2);
const dump = (() => {
  const b = fs.readFileSync('tools/atlas/src/body.bin'), hl = b.readUInt32LE(0), out = [];
  let at = 4 + hl;
  for (const h of JSON.parse(b.subarray(4, 4 + hl).toString())) {
    const pos = new Float32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + (at += h.n * 4))), idx = new Uint32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + (at += h.m * 4)));
    out.push({ key: h.id + '|' + h.name, pos, idx });
  }
  return out;
})();
const files = {}, FILE = ['organs', 'digestive-bp3d', 'digestive-extras', 'vessels'];
for (const f of FILE) files[f] = await read(`assets/${f}.glb`, ONE);

const BONES = /vertebra|sacrum|coccyx|\|Hip|ilium|pelvi|disc\||ribs|Rib|sternum|Sternum|clavicle|scapula/, SPINE = /vertebra|sacrum|coccyx|disc\|/;
const HEART = /^(left|right)-(ventricle|atrium)\||^aorta\||^pulmonary-artery\|pulmonary-trunk|^superior-vena-cava\||^inferior-vena-cava\|/;
const WALL = /Psoas_major|Iliacus|Quadratus_lumb|Gluteus_max|Transversus_abd|Rectus_abd|oblique_muscle.*abd|External_abd|Internal_abd|Levator_ani|Piriformis/;
// organ: which meshes, what they give way to (dump names, or "@organ" = one handled earlier), how far the give spreads (cm), what rides along
const STEPS = [
  { name: 'kidneys', of: /^organs:kidney_/, to: [/\|?Psoas_major/, /^adrenal-gland\|/], clear: 0.08, s: 0.9 },
  { name: 'liver', of: /^digestive-bp3d:liver/, to: ['@kidneys', /^adrenal-gland\|/, /^\|?Diaphragm|\|Diaphragm$/, WALL, BONES], clear: 0.08, s: 1.2 },
  { name: 'spleen', of: /^organs:spleen/, to: ['@kidneys', /^adrenal-gland\|/, /\|?Diaphragm$/, BONES], clear: 0.06, s: 1 },
  { name: 'pancreas', of: /^organs:pancreas$/, with: /^organs:pancreatic_duct/, to: ['@kidneys', '@liver', '@spleen', /^ivc-abd\|/, /^abdominal-aorta\|/, /^\|inferior_vena_cava/], clear: 0.05, s: 0.7 },
  { name: 'duodenum', of: /^digestive-bp3d:duodenum/, to: ['@kidneys', '@pancreas', '@liver', /^ivc-abd\|/, /^abdominal-aorta\|/, /^v-ivc\|/, /^descending-aorta\|/, /\|?Psoas_major/], clear: 0.05, s: 0.8 },
  { name: 'stomach', of: /^digestive-bp3d:stomach/, to: ['@liver', '@spleen', '@pancreas', '@duodenum', /^celiac-trunk\|/, /\|portal_vein_and/, /^hepatic-veins\|/, /\|?Diaphragm$/], clear: 0.05, s: 0.9 },
  { name: 'colon', of: /^digestive-(extras|bp3d):(large-intestine|appendix)/, with: /^digestive-extras:(taeniae|greater-omentum)/, to: ['@kidneys', '@liver', '@spleen', '@duodenum', '@stomach', '@pancreas', BONES, WALL, /^(iliac-artery|iliac-vein)\|/], clear: 0.06, s: 1 },
  { name: 'small intestine', of: /^digestive-bp3d:small-intestine/, to: ['@colon', '@liver', '@stomach', '@duodenum', '@pancreas', '@kidneys', /^bladder\|/, BONES, WALL, /^(iliac-artery|iliac-vein|abdominal-aorta|ivc-abd)\|/], clear: 0.04, s: 0.7 },
  { name: 'chest veins', of: /^vessels:(axillary-vein|subclavian-vein|external-jugular-vein|subclavian-artery)\b/, to: ['lungs'], max: 3, clear: 0.15, s: 1.6 },
  { name: 'limb vessels', of: /^vessels:(popliteal-artery|brachial-vein|femoral-artery)\b/, with: /^vessels:(brachial-artery|basilic-vein|cephalic-vein|anterior-tibial|posterior-tibial|fibular)/, to: [/\|(Tibia|Fibula|Femur|Humerus)/i, /Short_head_of_biceps_brach|Long_head_of_biceps_brach|Vastus_medialis/], max: 2.5, clear: 0.05, s: 1.4 },
  { name: 'thymus', of: /^organs:thymus/, to: [HEART, /^\|brachiocephalic_vein|^brachiocephalic-vein/, /^lung-arteries/, BONES], clear: 0.04, s: 0.7 },
  { name: 'lungs', of: /^organs:lung_/, to: [HEART, BONES, '@thymus', '@chest veins', '@liver', '@spleen', '@stomach', /\|?Diaphragm$/, /ntercostal/, /Transversus_abd|Sternocostal_head|Pectoralis_minor|Transversus_thor/, /^(abdominal-aorta|descending-aorta|ivc-abd|azygos-vein|brachiocephalic|oesophagus|trachea|common-carotid)/, /\|subclavian_artery/], clear: 0.12, s: 0.8 },
];
const DROP = { 'large-intestine|asc': 1, 'large-intestine|trn': 1, 'large-intestine|dsc': 1, 'appendix|0': 1 }; // digestive-bp3d still holds these, the app does not draw them

// a mesh as separate closed shells, each with a search tree
function shells({ pos, idx, key, name }) {
  const n = pos.length / 3, root = Array.from({ length: n }, (_, i) => i), at = new Map();
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 500)},${Math.round(pos[i * 3 + 1] * 500)},${Math.round(pos[i * 3 + 2] * 500)}`; if (at.has(k)) root[find(i)] = find(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < idx.length; i += 3) { root[find(idx[i])] = find(idx[i + 1]); root[find(idx[i + 1])] = find(idx[i + 2]); }
  const by = new Map();
  for (let i = 0; i < idx.length; i += 3) { const r = find(idx[i]); if (!by.has(r)) by.set(r, []); by.get(r).push(idx[i], idx[i + 1], idx[i + 2]); }
  return [...by.values()].filter(t => t.length > 60).map(t => {
    const map = new Map(), own = [], I = new Uint32Array(t.map(i => { if (!map.has(i)) { map.set(i, own.length); own.push(i); } return map.get(i); }));
    const g = new THREE.BufferGeometry(), P = new Float32Array(own.length * 3);
    own.forEach((i, k) => { for (let c = 0; c < 3; c++) P[k * 3 + c] = pos[i * 3 + c]; });
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox();
    return { key: key ?? name, own, P, g, get tree() { return (this._t ??= new MeshBVH(g, { indirect: true })); } };
  });
}
const refresh = (s, pos) => { s.own.forEach((i, k) => { for (let c = 0; c < 3; c++) s.P[k * 3 + c] = pos[i * 3 + c]; }); s.g.computeBoundingBox(); s._t = null; };
const RAYS = [[0.31, 0.87, 0.38], [-0.62, 0.25, 0.74], [0.55, -0.42, -0.72]].map(d => new THREE.Vector3(...d).normalize()), ray = new THREE.Ray();
const inside = (s, p) => {
  if (!s.g.boundingBox.containsPoint(p)) return false;
  let yes = 0;
  for (let k = 0; k < 3; k++) {
    ray.origin.copy(p); ray.direction.copy(RAYS[k]);
    const d = s.tree.raycast(ray, THREE.DoubleSide).map(h => h.distance).sort((a, b) => a - b);
    yes += d.filter((x, i) => !i || x - d[i - 1] > 1e-5).length % 2;
    if (k === 1 && yes !== 1) break;
  }
  return yes > 1;
};
// only the faces that are really outside (not the lumen side of a hollow wall, not where two pieces meet)
function skin(list) {
  const P = [], I = [], a = V(), b = V(), c = V(), n = V(), m = V();
  for (const s of list) {
    const idx = s.g.index.array, base = P.length / 3; P.push(...[...s.P].map(Number));
    for (let i = 0; i < idx.length; i += 3) {
      a.fromArray(s.P, idx[i] * 3); b.fromArray(s.P, idx[i + 1] * 3); c.fromArray(s.P, idx[i + 2] * 3);
      n.subVectors(b, a).cross(m.subVectors(c, a)).normalize(); m.copy(a).add(b).add(c).divideScalar(3);
      if (list.length > 1 && list.some(o => o !== s && inside(o, m))) continue;
      I.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
  return new MeshBVH(g, { indirect: true });
}
const done = { lungs: files.organs.filter(m => m.name.startsWith('lung_')).flatMap(shells) }, touched = new Set(), moved = {};
for (const S of STEPS) {
  const all = FILE.flatMap(f => files[f].map(m => ({ f, m, key: f + ':' + m.name }))).filter(({ f, m }) => !(f === 'digestive-bp3d' && DROP[m.name]));
  const mine = all.filter(x => S.of.test(x.key)), ride = S.with ? all.filter(x => S.with.test(x.key)) : [], parts = mine.map(x => ({ ...x, sh: shells(x.m) })), list = parts.flatMap(p => p.sh);
  if (!only.length || only.includes(S.name)) {
    const box = new THREE.Box3(); for (const s of list) box.union(s.g.boundingBox); box.expandByScalar(0.5);
    const seen = new Set(), wall = S.to.flatMap(t => typeof t === 'string' ? done[t.replace('@', '')] : dump.filter(m => { const k = m.key + m.pos.length + m.pos[0]; if (!t.test(m.key) || seen.has(k)) return false; seen.add(k); return true; }).flatMap(shells)).filter(s => s.g.boundingBox.intersectsBox(box));
    const max = S.max ?? 2.2, p = V(), hit = {}, log = []; let last = ''; const path = (moved[S.name] = []);
    for (let round = 0; round < 16; round++) {
      const at = [], push = [], ext = skin(list); let worst = 0, who = '';
      const add = (x, t, d, o) => { at.push(x.clone()); push.push(t); if (d > worst) { worst = d; who = o.key + ' @' + x.toArray().map(c => c.toFixed(1)); } };
      for (const o of wall) {
        for (const s of list) { // my points inside the neighbour
          if (!o.g.boundingBox.intersectsBox(s.g.boundingBox)) continue;
          for (let k = 0; k < s.P.length; k += 3) {
            p.fromArray(s.P, k);
            if (!inside(o, p)) continue;
            const d = o.tree.closestPointToPoint(p, hit).distance;
            if (d < max && d > 1e-4) add(p, hit.point.clone().sub(p).multiplyScalar(1 + S.clear / d), d, o);
          }
        }
        const step = Math.max(1, Math.floor(o.P.length / 3 / 2500)) * 3;
        for (let k = 0; k < o.P.length; k += step) { // the neighbour's points inside me
          p.fromArray(o.P, k);
          if (!box.containsPoint(p) || !list.some(s => inside(s, p))) continue;
          const d = ext.closestPointToPoint(p, hit).distance;
          if (d < max && d > 1e-4) add(hit.point, p.clone().sub(hit.point).multiplyScalar(1 + S.clear / d), d, o);
        }
      }
      log.push(worst.toFixed(2)); last = who;
      if (worst < 0.06 || round === 15) break;
      const R = S.s * 2.5, grid = new Map(), cell = x => `${Math.floor(x.x / R)},${Math.floor(x.y / R)},${Math.floor(x.z / R)}`;
      const keep = Math.min(1, 6000 / at.length); // enough to describe the field
      at.forEach((x, i) => { if ((i * 0.61803) % 1 > keep) return; const k = cell(x); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
      const field = x => {
        const cx = Math.floor(x.x / R), cy = Math.floor(x.y / R), cz = Math.floor(x.z / R), u = V(); let w = 0, top = 0;
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const c of grid.get(`${cx + i},${cy + j},${cz + k}`) ?? []) {
          const e = Math.exp(-at[c].distanceToSquared(x) / (2 * S.s * S.s)), g = e * (0.05 + push[c].length()); u.addScaledVector(push[c], g); w += g; top = Math.max(top, e);
        }
        return w ? u.multiplyScalar(0.85 * top / w) : u;
      };
      path.push(field);
      for (const x of [...parts, ...ride]) for (let k = 0; k < x.m.pos.length; k += 3) { p.fromArray(x.m.pos, k); p.add(field(p)).toArray(x.m.pos, k); }
      for (const x of parts) for (const s of x.sh) refresh(s, x.m.pos);
      for (const x of [...mine, ...ride]) touched.add(x.f);
    }
    console.log(S.name.padEnd(16), wall.length + ' neighbours, deepest point per round (cm):', log.join(' '), '| left:', last);
  }
  done[S.name] = list;
}
const LINES = process.env.GUT && JSON.parse(process.env.GUT); // { organ: [[x, y, z], …] }: only carry these points along (the food travels on lines measured in the old gut) and print them
if (LINES) console.log(JSON.stringify(Object.fromEntries(Object.entries(LINES).map(([organ, pts]) => [organ, pts.map(a => { const p = new THREE.Vector3(...a); for (const f of moved[organ] ?? []) p.add(f(p)); return p.toArray().map(x => +x.toFixed(2)); })]))));
else for (const f of touched) {
  const b = fs.readFileSync(`assets/${f}.glb`);
  write(`assets/${f}.glb`, files[f], JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).asset.generator);
}
