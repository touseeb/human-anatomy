// Builds assets/eye-section.glb: the LEFT eye cut open on the horizontal plane through its optic axis (HuBMAP Visible Human male, CC BY 4.0),
// in cm around the centre of the sclera. File frame: x as in the donor (−x = nose), −y = front of the eye, +z = up; the cut face is z = 0.
// The optic nerve is not in the scan: a plain tube is drawn from the optic disc. Run from the project root: node tools/atlas/eye.mjs
import { THREE, read, weld, box, cut, simplify, write } from './lib.mjs';
const V = THREE.Vector3, all = await read('tools/atlas/src/hubmap/3d-vh-m-eye-l.glb');
const get = re => { const f = all.filter(m => re.test(m.name)); console.assert(f.length === 1, 'not one mesh', re); return f[0]; };
const c = box(get(/^VH_M_sclera_L/)).getCenter(new V());
const local = m => {
  const pos = [];
  for (let i = 0; i < m.pos.length; i += 3) pos.push(m.pos[i] - c.x, c.z - m.pos[i + 2], m.pos[i + 1] - c.y);
  return { ...m, pos };
};
const out = [];
// [id, mesh, triangles wanted, layer of its cut face: a higher one lies 0.002 cm above the one below, so faces never flicker]
for (const [id, re, n, layer] of [
  ['vitreous', /vitreous/, 8000, 0], ['sclera', /VH_M_sclera/, 12000, 1], ['cornea', /VH_M_cornea/, 8000, 2], ['choroid', /choroid/, 12000, 3], ['retina', /VH_M_retina/, 10000, 4],
  ['ciliary-muscle', /ciliary_muscle/, 9000, 5], ['ciliary-body', /ciliary_body/, 7000, 6], ['ciliary-processes', /ciliary_processes/, 9000, 7], ['suspensory', /suspensory/, 8000, 8],
  ['iris', /VH_M_iris/, 12000, 9], ['lens', /VH_M_lens/, 1700, 10], ['pupil', /pupil/, 960, 11],
]) {
  const [open, face] = cut({ ...weld(local(get(re))), name: id });
  out.push(simplify(open, n, 0.004));
  for (let i = 2; i < face.pos.length; i += 3) face.pos[i] = 0.002 * layer;
  if (face.idx.length) out.push(face);
}
// patches on the retina: lifted a little into the eye (−y) so they do not flicker against it
for (const [id, re, lift, n] of [['macula', /macula/, 0.012, 1500], ['fovea', /fovea/, 0.022, 226], ['optic-disc', /optic_disc/, 0.016, 2000]]) {
  const [open] = cut({ ...weld(local(get(re))), name: id });
  for (let i = 1; i < open.pos.length; i += 3) open.pos[i] -= lift;
  out.push(simplify(open, n, 0.004));
}
// drawn: the optic nerve, from just behind the optic disc, back and towards the nose
const d = box(local(get(/optic_disc/))).getCenter(new V());
const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([d.clone().add(new V(0, 0.02, 0)), d.clone().add(new V(-0.12, 0.45, 0)), d.clone().add(new V(-0.45, 1.05, 0))].map(p => p.setZ(0))), 24, 0.17, 20);
const [nerve, nerveCut] = cut({ name: 'optic-nerve', pos: Array.from(tube.attributes.position.array), idx: Array.from(tube.index.array) }, 0.6);
for (let i = 2; i < nerveCut.pos.length; i += 3) nerveCut.pos[i] = 0.026;
out.push(nerve, nerveCut);
for (const m of out) { const b = box(m); console.log(m.name.padEnd(24), String(m.idx.length / 3).padStart(6), b.getCenter(new V()).toArray().map(v => v.toFixed(2)).join(), '|', b.getSize(new V()).toArray().map(v => v.toFixed(2)).join()); }
write('assets/eye-section.glb', out, 'HuBMAP Human Reference Atlas, Visible Human male left eye (CC BY 4.0)');
