// Builds assets/lymph.glb. Run from the project root: node tools/atlas/lymph.mjs
// In the body (cm, scene frame): spleen, palatine tonsils, thymus and lymph node groups from Z-Anatomy LymphoidOrgans100 (CC BY-SA 4.0).
// The inset `node-*`: one lymph node cut open (HuBMAP NIH female lymph node, CC BY 4.0), in cm around its own centre:
// x = long axis, hilum down, +z towards the viewer, cut face at z = 0. Z-Anatomy has no lymph vessels or thoracic duct.
import { THREE, Z_ANATOMY, read, weld, move, merge, box, tris, cut, simplify, smooth, write } from './lib.mjs';
const V = THREE.Vector3, out = [];
const size = m => box(m).getSize(new V()), mid = m => box(m).getCenter(new V());

// ---- in the body ----
const body = await read('tools/atlas/src/LymphoidOrgans100.glb', Z_ANATOMY);
const take = re => { const l = body.filter(m => re.test(m.name)); console.assert(l.length, 'no mesh for', re); return l; };
const organs = await read('assets/organs.glb', new THREE.Matrix4()); // spleen and thymus as the app shows them: moved out of their neighbours by press.mjs
out.push({ ...organs.find(m => m.name === 'spleen') });
take(/^Palatine_tonsil/).forEach((m, i) => out.push({ ...smooth(smooth(m)), name: `palatine-tonsils|${i}` }));
organs.filter(m => m.name.startsWith('thymus_')).forEach((m, i) => out.push({ ...simplify(m, 2600, 0.01), name: `lymph-thymus|${i}` }));
const REGIONS = {
  'neck-nodes': /occipital_node|mastoid|parotid|auricular|nasolabial|bucinator|mandibular|supraclavicular|retropharyngeal|submental|cervical|pretracheal|thyroid|jugul/i,
  'axillary-nodes': /brachial|pectoral|infraclavicular|trochlear|cubital|axillary/i,
  'chest-nodes': /intrapulmonary|superior_diaphragmatic|prevertebral|parasternal|intercostal|tracheobronchial|pericardial|paratracheal_thoracic|ligamentum|azygos|oesophageal|brachiocephalic/i,
  'inguinal-nodes': /inguinal|popliteal|tibial|fibular/i,
};
const used = new Set();
const region = m => Object.keys(REGIONS).find(id => REGIONS[id].test(m.name)) ?? 'abdominal-nodes';
const nodes = body.filter(m => /node/i.test(m.name) && m.name !== 'Lymph_node'); // that one is a sample lying at the feet
for (const id of ['neck-nodes', 'axillary-nodes', 'chest-nodes', 'abdominal-nodes', 'inguinal-nodes']) {
  const list = nodes.filter(m => region(m) === id);
  // error limit 0.4 mm: the simplifier must not prune a whole small node
  out.push(merge(id, list.map(m => simplify(m, tris(m) * 0.45, 0.04 / Math.max(...size(m).toArray())))));
  list.forEach(m => used.add(m));
}
console.log('node meshes', used.size, 'of', nodes.length, '| spleen', mid(out[0]).toArray().map(v => v.toFixed(1)).join(), size(out[0]).toArray().map(v => v.toFixed(2)).join());

// ---- the node inset ----
const hub = await read('tools/atlas/src/hubmap/3d-nih-f-lymph-node.glb');
const get = re => hub.find(m => re.test(m.name));
const centroid = m => { const s = new V(); for (let i = 0; i < m.pos.length; i += 3) s.add(new V().fromArray(m.pos, i)); return s.multiplyScalar(3 / m.pos.length); };
const c = mid(get(/capsule/)), x = new V(1, 0, 0);
const y = centroid(get(/follicles/)).sub(centroid(get(/medulla/))); // cortex up, hilum down
y.addScaledVector(x, -y.x).normalize();
const M = new THREE.Matrix4().makeBasis(x, y, new V().crossVectors(x, y)).transpose().multiply(new THREE.Matrix4().makeTranslation(c.clone().negate()));
for (const m of hub) m.pos = move(m, M).pos;
const shift = (m, z) => move(m, new THREE.Matrix4().makeTranslation(0, 0, z));

// capsule: back half of the shell, a pale floor on the cut plane, and a rim along the cut edge
const [shell, floor] = cut({ ...weld(get(/capsule/)), name: 'node-capsule' });
out.push(simplify(shell, 5000, 0.004), { ...shift(floor, -0.002), name: 'node-floor' });
const pts = [];
for (let i = 0; i < floor.pos.length; i += 3) pts.push(new V().fromArray(floor.pos, i));
const ring = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
const rim = new THREE.TubeGeometry(ring, 200, 0.022, 8, true);
out.push({ name: 'node-capsule|rim', pos: Array.from(rim.attributes.position.array), idx: Array.from(rim.index.array) });
// the insides, their cut faces stacked a little apart so none flickers through another
for (const [id, re, n, z] of [['node-paracortex', /paracortex/, 6000, 0], ['node-medulla', /medulla/, 22000, 0.004], ['node-follicles', /follicles/, 4000, 0.008]]) {
  const [open, face] = cut({ ...weld(get(re)), name: id });
  out.push(simplify(open, n, 0.006), { ...shift(face, z), name: id + '-cut' });
}
// blood vessels: kept up to 0.4 mm in front of the cut, so the capillaries show on the face
const [net] = cut(shift(weld(get(/blood/)), -0.04));
out.push({ ...simplify(shift(net, 0.04), 30000, 0.004), name: 'node-vessels' });
// an afferent piece that stops short of the capsule in the source would float: it is left out
const cap = shell, aff = weld(get(/afferent/)); // measured to the kept back half: a vessel that enters the removed front half would float too
const near = (a, b) => { let d = 1e9; for (let i = 0; i < a.length; i += 3) for (let j = 0; j < b.pos.length; j += 3) d = Math.min(d, (a[i] - b.pos[j]) ** 2 + (a[i + 1] - b.pos[j + 1]) ** 2 + (a[i + 2] - b.pos[j + 2]) ** 2); return Math.sqrt(d); };
const root = [...Array(aff.pos.length / 3).keys()], f = i => (root[i] === i ? i : (root[i] = f(root[i])));
for (let i = 0; i < aff.idx.length; i += 3) { root[f(aff.idx[i])] = f(aff.idx[i + 1]); root[f(aff.idx[i + 2])] = f(aff.idx[i + 1]); }
const joined = new Set([...new Set(root.map((_, i) => f(i)))].filter(r => {
  const d = near(root.flatMap((_, i) => (f(i) === r ? aff.pos.slice(i * 3, i * 3 + 3) : [])), cap);
  console.log('  afferent piece → capsule', d.toFixed(3), 'cm');
  return d < 0.02;
}));
const idx = [];
for (let i = 0; i < aff.idx.length; i += 3) if (joined.has(f(aff.idx[i]))) idx.push(...aff.idx.slice(i, i + 3));
console.log('  afferent triangles kept', idx.length / 3, 'of', aff.idx.length / 3, ', pieces', joined.size);
// several vessels enter a node: copies of the real one, moved along the capsule and set to the same depth in its surface
const one = simplify({ ...aff, idx }, 1000, 0.01), foot = mid(one);
const top = (x, z) => { let best = [1e9, 0]; for (let i = 0; i < shell.pos.length; i += 3) { const d = Math.hypot(shell.pos[i] - x, shell.pos[i + 2] - z); if (shell.pos[i + 1] > 0 && d < best[0]) best = [d, shell.pos[i + 1]]; } return best[1]; };
const copies = [-0.5, 0.42].map(dx => move(one, new THREE.Matrix4().makeTranslation(dx, top(foot.x + dx, foot.z) - top(foot.x, foot.z), 0)));
out.push({ ...merge('node-afferent', [one, ...copies]) }, { ...simplify(get(/efferent/), 3000, 0.01), name: 'node-efferent' });

console.log('  efferent → capsule', near(weld(get(/efferent/)).pos, weld(get(/capsule/))).toFixed(3), 'cm');
for (const m of out) console.log(m.name.padEnd(24), String(tris(m)).padStart(6), mid(m).toArray().map(v => v.toFixed(1)).join(), '|', size(m).toArray().map(v => v.toFixed(2)).join());
write('assets/lymph.glb', out, 'Z-Anatomy LymphoidOrgans (CC BY-SA 4.0); HuBMAP NIH female lymph node (CC BY 4.0)');
