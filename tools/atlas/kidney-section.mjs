// Builds assets/kidney-section.glb: the LEFT kidney cut open through its hilum (HuBMAP Visible Human male, CC BY 4.0), in cm around its own centre.
// Local frame: y = long axis, −x = hilum, +z = towards the viewer; the cut face is z = 0. Run from the project root: node tools/atlas/kidney-section.mjs
// Sources in tools/atlas/src/hubmap/: 3d-vh-m-kidney-l.glb and 3d-vh-m-ureter-l.glb (they share one frame, so both get the same matrix).
import { THREE, read, weld, move, merge, box, cut, simplify, write } from './lib.mjs';
const dir = 'tools/atlas/src/hubmap/3d-vh-m-', V = THREE.Vector3;
const all = [...await read(dir + 'kidney-l.glb'), ...await read(dir + 'ureter-l.glb')], get = re => all.filter(m => re.test(m.name));
const mid = m => box(m).getCenter(new V());

// long axis = direction in which the capsule's points spread most (power iteration on the covariance)
const cap = weld(get(/capsule/)[0]), c = mid(cap);
let up = new V(0, 1, 0);
for (let k = 0; k < 60; k++) {
  const n = new V(), p = new V();
  for (let i = 0; i < cap.pos.length; i += 3) { p.fromArray(cap.pos, i).sub(c); n.addScaledVector(p, p.dot(up)); }
  up = n.normalize();
}
if (up.y < 0) up.negate();
const hil = mid(get(/hilum/)[0]).sub(c);
const x = hil.addScaledVector(up, -hil.dot(up)).normalize().negate(), z = new V().crossVectors(x, up);
const M = new THREE.Matrix4().makeBasis(x, up, z).transpose().multiply(new THREE.Matrix4().makeTranslation(c.clone().negate()));
console.log('long axis', up.toArray().map(v => v.toFixed(2)).join(), '| towards the viewer', z.toArray().map(v => v.toFixed(2)).join());
for (const m of all) m.pos = move(m, M).pos;

const out = [];
for (const [id, re, n] of [['capsule', /capsule/, 9000], ['cortex', /outer_cortex/, 12000], ['renal-columns', /renal_column/, 16000]]) {
  const [open, face] = cut({ ...weld(get(re)[0]), name: id });
  out.push(simplify(open, n, 0.004), face);
}
out.push({ ...cut({ ...weld(get(/hilum/)[0]), name: 'sinus' })[0] }); // the lining of the sinus is a sheet: no cut face
for (const m of [...get(/pyramid|papilla/), ...get(/calyx|renal_pelvis/)]) {
  const kind = /pyramid/.test(m.name) ? 'medulla' : /papilla/.test(m.name) ? 'papilla' : /minor/.test(m.name) ? 'calyx-minor' : /major/.test(m.name) ? 'calyx-major' : 'renal-pelvis';
  out.push(simplify({ ...m, name: `${kind}|${m.name.slice(-1)}` }, 1500, 0.01));
}
// only the first 5 cm of the ureter
const u = weld(get(/ureter_L/)[0]), top = box(u).max.y, keep = [];
for (let i = 0; i < u.idx.length; i += 3) if (u.idx.slice(i, i + 3).every(j => u.pos[j * 3 + 1] > top - 5)) keep.push(...u.idx.slice(i, i + 3));
out.push(simplify({ name: 'ureter', pos: u.pos, idx: keep }, 1500, 0.01));
for (const m of out) { const b = box(m), s = b.getSize(new V()), q = b.getCenter(new V()); console.log(m.name.padEnd(20), String(m.idx.length / 3).padStart(6), q.toArray().map(v => v.toFixed(1)).join(), '|', s.toArray().map(v => v.toFixed(1)).join()); }
write('assets/kidney-section.glb', out, 'HuBMAP Human Reference Atlas, Visible Human male left kidney (CC BY 4.0)');
