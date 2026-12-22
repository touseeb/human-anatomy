// Builds assets/digestive-extras.glb from Z-Anatomy (CC BY-SA 4.0), in scene cm: salivary glands and ducts, colon, taeniae, appendix, omenta.
// Also prints the large-intestine part of the food path (LM.lc in anatomy-digestive.js). Run from the project root: node tools/atlas/digestive.mjs
import { THREE, read, weld, merge, simplify, smooth, write, Z_ANATOMY } from './lib.mjs';

const all = await read('tools/atlas/src/VisceralSystem100.glb', Z_ANATOMY);
const get = (...names) => {
  const list = all.filter(m => names.includes(m.name));
  console.assert(list.length === names.length, 'missing or repeated mesh', names);
  return weld(merge(names[0], list), 0.01);
};
const out = [], add = (name, m) => out.push({ ...m, name });
for (const s of ['l', 'r']) { // suffix = patient's side
  add(`parotid-gland|${s}`, smooth(get(`Parotid_gland${s}`)));
  add(`parotid-gland|accessory-${s}`, smooth(get(`(Accessory_parotid_gland)${s}`)));
  add(`parotid-gland|duct-${s}`, smooth(get(`Parotid_duct${s}`)));
  add(`sublingual-gland|${s}`, smooth(get(`Sublingual_gland${s}`)));
  add(`submandibular-gland|${s}`, smooth(get(`Submandibular_gland${s}`)));
  add(`submandibular-gland|duct-${s}`, smooth(get(`Submandibular_duct${s}`)));
}
const colon = { asc: get('Ascending_colon'), trn: get('Transverse_colon'), dsc: get('Descending_colon') };
for (const [k, m] of Object.entries(colon)) add(`large-intestine|${k}`, m);
for (const [k, n] of [['free', 'Free_taenia'], ['mesocolic', 'Mesocolic_taenia'], ['omental', 'Omental_taenia']]) add(`taeniae-coli|${k}`, get(n));
add('appendix|0', smooth(get('Vermiform_appendix')));
add('greater-omentum|greater', simplify(get('Greater_omentum'), 9000, 0.01));
add('greater-omentum|lesser', simplify(get('Lesser_omentum'), 1500, 0.01));

// ---- colon centreline: distance along the wall from one end (Dijkstra), one centroid per 2.4 cm slice ----
const P = (m, i) => new THREE.Vector3().fromArray(m.pos, i * 3);
function centreline(m, from, step = 2.4) {
  const n = m.pos.length / 3, near = Array.from({ length: n }, () => new Set()), d = Array(n).fill(Infinity), todo = new Set();
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.idx[i + k], b = m.idx[i + (k + 1) % 3]; near[a].add(b); near[b].add(a); }
  let start = 0;
  for (let i = 1; i < n; i++) if (from(P(m, i)) < from(P(m, start))) start = i;
  d[start] = 0; todo.add(start);
  while (todo.size) {
    let a = -1;
    for (const i of todo) if (a < 0 || d[i] < d[a]) a = i;
    todo.delete(a);
    for (const b of near[a]) { const e = d[a] + P(m, a).distanceTo(P(m, b)); if (e < d[b]) { d[b] = e; todo.add(b); } }
  }
  const sum = [];
  for (let i = 0; i < n; i++) {
    if (d[i] === Infinity) continue;
    const s = (sum[Math.floor(d[i] / step)] ??= [new THREE.Vector3(), 0]);
    s[0].add(P(m, i)); s[1]++;
  }
  return sum.filter(s => s && s[1] > 8).map(s => s[0].divideScalar(s[1]));
}
// the wall has an inner and an outer face, so the walk runs up one and back down the other: stop at the top
const up = centreline(colon.asc, p => p.y), asc = up.slice(0, up.findIndex((p, i) => i && up[i + 1]?.y < p.y) + 1), trn = centreline(colon.trn, p => p.x);
const dsc = centreline(colon.dsc, p => p.distanceTo(trn.at(-1)));
// the last two points are dropped: from the sigmoid on, LM.lc follows the BodyParts3D rectum mesh that is kept
console.log('centreline', JSON.stringify([...asc, ...trn, ...dsc.slice(0, -2)].map(p => p.toArray().map(v => +v.toFixed(2)))));

write('assets/digestive-extras.glb', out, 'Z-Anatomy viscera (CC BY-SA 4.0)');
