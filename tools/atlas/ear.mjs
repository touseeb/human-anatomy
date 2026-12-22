// Builds assets/ear.glb (both ears, scene cm): eardrum, auditory tube and nerves from Z-Anatomy NervousSystem100, ossicles from
// SkeletalSystem100 (CC BY-SA 4.0). The inner ear is NIH 3D 3DPX-002432
// (inner-ear.mjs); Z-Anatomy's own is deliberately left out. Run from the project root: node tools/atlas/ear.mjs
import { THREE, Z_ANATOMY, read, merge, box, move, tris, cut, write } from './lib.mjs';
import { innerEar } from './inner-ear.mjs';
const V = THREE.Vector3, src = 'tools/atlas/src/';
const all = [...await read(src + 'SkeletalSystem100.glb', Z_ANATOMY), ...await read(src + 'NervousSystem100.glb', Z_ANATOMY)];
const PARTS = [['ear-tympanum', /^Tympanic_membrane/], ['ear-malleus', /^Malleus/], ['ear-incus', /^Incus/], ['ear-stapes', /^Stapes/],
  ['ear-eustachian-tube', /^Auditory_tube/], ['ear-nerve', /^(Vestibulocochlear|Cochlear|Vestibular)_nerve/]];
// the cochlear nerve ends in a fan made for Z-Anatomy's own cochlea: cut it off inside this one, 3.55 cm from the midline
const END = 3.55, M4 = THREE.Matrix4;
for (const m of all.filter(m => /^Cochlear_nerve/.test(m.name))) {
  const s = box(m).getCenter(new V()).x > -2.2 ? 1 : -1, turn = new M4().makeRotationY(-s * Math.PI / 2).multiply(new M4().makeTranslation(2.2 - s * END, 0, 0));
  Object.assign(m, merge(m.name, cut(move(m, turn)).map(p => move(p, turn.clone().invert()))));
}
const out = [], by = {};
for (const [id, re] of PARTS) for (const side of ['l', 'r']) {
  // both ossicle chains carry an "r" suffix in the source: the side is told by x (midline −2.2)
  const list = all.filter(m => re.test(m.name) && (box(m).getCenter(new V()).x > -2.2) === (side === 'l'));
  console.assert(list.length, 'no mesh', id, side);
  const m = merge(`${id}|${side}`, list);
  out.push(m); by[m.name] = m;
}
for (const m of await innerEar()) { out.push(m); by[m.name] = m; }
// joins (nearest vertex distance, cm)
const near = (a, b) => { let d = 1e9; for (let i = 0; i < a.pos.length; i += 3) for (let j = 0; j < b.pos.length; j += 3) d = Math.min(d, Math.hypot(a.pos[i] - b.pos[j], a.pos[i + 1] - b.pos[j + 1], a.pos[i + 2] - b.pos[j + 2])); return d.toFixed(3); };
for (const s of ['l', 'r']) console.log(s, [['tympanum', 'malleus'], ['malleus', 'incus'], ['incus', 'stapes'], ['stapes', 'eustachian-tube'], ['stapes', 'vestibule'], ['vestibule', 'cochlea'], ['vestibule', 'semicircular-canals'], ['cochlea', 'nerve'], ['vestibule', 'nerve']]
  .map(([a, b]) => `${a}–${b} ${near(by[`ear-${a}|${s}`], by[`ear-${b}|${s}`])}`).join(' | '));
console.log('triangles', out.reduce((s, m) => s + tris(m), 0));
write('assets/ear.glb', out, 'Z-Anatomy NervousSystem + SkeletalSystem (CC BY-SA 4.0); inner ear NIH 3D 3DPX-002432 by nevitdilmen (CC BY 4.0)');
