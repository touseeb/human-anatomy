import { LOOK, tissue } from './realism.js';
import * as THREE from 'three';
import { bake, loadBP3D } from './load-bp3d.js';
import { packedCell } from './geom-helpers.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const ISLET_C = new THREE.Vector3(72, 40, 0);

/**
 * Endocrine glands (1 unit = 1 cm), all real meshes at life size and in place: the glands in organs.glb, and the testes,
 * epididymides and ovaries of the Reproductive organ (reproductive-bp3d.glb).
 * Zoom levels: 0 Body · 1 Glands in place · 2 Islet of Langerhans inset (magnified ×2 000, model).
 * Call build(ctRoot) once organs.glb is in place. update() runs the hormone-flow particles and the islet cycle.
 */
export function createEndocrine() {
  const group = new THREE.Group(), organ = new THREE.Group(), inset = new THREE.Group();
  inset.position.copy(ISLET_C);
  group.add(organ, inset);
  const parts = {}, anchors = {}, notes = [], organTargets = [], insetTargets = [];
  const targetsAt = [organTargets, organTargets, insetTargets];
  const mat = (color, o = {}) => tissue(color, o);
  const reg = (id, mesh, parent, list) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = 0;
    (parts[id] ??= []).push(mesh);
    list.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const at = (id, pos, left, levels = [1]) => (anchors[id] ??= []).push({ pos: pos.clone(), left, levels });
  // organic blob: noisy icosphere (merged so the displacement is seamless), optional faceting; amp = relative bump, f = bump frequency
  const nz = (x, y, z, s) => Math.sin(x * 1.7 + s) * Math.cos(y * 2.1 - s * 1.3) + Math.sin(z * 1.9 + x * 0.8 + s * 2.1) * 0.8 + Math.sin((x + y + z) * 3.3 + s) * 0.35;
  const blob = (r, { detail = 3, amp = 0.12, f = 1.3, seed = 1, scale = [1, 1, 1] } = {}) => {
    let g = new THREE.IcosahedronGeometry(r, detail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-4);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + amp * nz(v.x * f / r, v.y * f / r, v.z * f / r, seed);
      p.setXYZ(i, v.x * k * scale[0], v.y * k * scale[1], v.z * k * scale[2]);
    }
    g.computeVertexNormals();
    return g;
  };
  // tube with varying radius + wobble (capillaries): pts = Vector3[], rad(u) -> radius
  const wTube = (pts, rad, seed = 1, wob = 0.15, seg = 48, rs = 12) => {
    const c = new THREE.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(seg, false), pos = [], idx = [], v = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg; c.getPoint(u, v);
      for (let j = 0; j <= rs; j++) {
        const a = (j / rs) * Math.PI * 2, r = rad(u) * (1 + wob * nz(u * 9, Math.cos(a) * 1.5, Math.sin(a) * 1.5, seed));
        const n = fr.normals[i], b = fr.binormals[i];
        pos.push(v.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, v.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r, v.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r);
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) { const a = i * (rs + 1) + j, b = a + rs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // organs.glb mesh -> [structure id, colour]
  const GLANDS = {
    thyroid_gland: ['thyroid', 0xb5566b], adrenal_gland_right: ['adrenal-gland', 0xe2bb52], adrenal_gland_left: ['adrenal-gland', 0xe2bb52], pancreas: ['pancreas', LOOK.pancreas.color],
    hypothalamus: ['hypothalamus-gland', 0x9b5ec2], adenohypophysis: ['adenohypophysis', 0xd9748f], neurohypophysis: ['neurohypophysis', 0xe8b45c], pineal_gland: ['pineal', 0x6a6fd0],
    thymus_right: ['thymus', 0xd7b9a0], thymus_left: ['thymus', 0xd7b9a0],
    ...Object.fromEntries([1, 2, 3, 4].map(i => ['parathyroid_' + i, ['parathyroid', 0xc99a3b]])),
  };
  const GONADS = { 'rep-testis': ['testis', 0xe2d3b4], 'rep-epididymis': ['testis', 0xc58d78], 'rep-ovary': ['ovary', 0xe9a3b3] };

  // ---- hormone flow: tropic hormones from the pituitary to thyroid, adrenals and gonads ----
  const FLOW_N = 7, PER = 6;
  let curves = [], flow = null, flowOn = false;
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const FLOW_COL = [0xd13b9a, 0xe0a100, 0xe0a100, 0x2a8fd6, 0x2a8fd6, 0x2a8fd6, 0x2a8fd6]; // TSH · ACTH · FSH/LH

  async function build(ctRoot) {
    const gonads = await loadBP3D('./assets/reproductive-bp3d.glb', /^rep-(testis|epididymis|ovary)\|/);
    const missing = Object.keys(GLANDS).filter(n => !ctRoot.getObjectByName(n));
    if (missing.length) return console.error('endocrine: meshes missing in organs.glb', missing);
    const box = {}; // mesh name -> its box
    const gland = (name, [id, color], g) => {
      reg(id, new THREE.Mesh(g, mat(color, id === 'pancreas' ? LOOK.pancreas : { roughness: 0.5 })), organ, organTargets);
      box[name] = g.boundingBox;
    };
    for (const [name, spec] of Object.entries(GLANDS)) gland(name, spec, bake(ctRoot.getObjectByName(name)));
    for (const { name, geometry } of gonads) gland(name, GONADS[name.split('|')[0]], geometry);
    const mid3 = name => box[name].getCenter(V3());
    const tb = box.thyroid_gland, tc = mid3('thyroid_gland'), pit = mid3('adenohypophysis');
    const pair = id => gonads.filter(r => r.name.startsWith(id + '|')).map(r => mid3(r.name)).sort((a, b) => a.x - b.x); // the patient's right first
    const tPos = pair('rep-testis'), oPos = pair('rep-ovary'), adrenals = [mid3('adrenal_gland_right'), mid3('adrenal_gland_left')];

    // ---- labels ----
    const side = (id, p, extra = {}) => at(id, p, p.x < tc.x, extra.levels);
    at('endocrine-system', tc.clone().add(V3(0, 6, 4)), false, [0]);
    at('hypothalamus-gland', mid3('hypothalamus'), true);
    at('adenohypophysis', pit.clone().add(V3(0, 0.1, 0.6)), false);
    at('neurohypophysis', mid3('neurohypophysis').add(V3(0, -0.6, -0.5)), true);
    at('pineal', mid3('pineal_gland'), true);
    at('thyroid', tc, false);
    at('parathyroid', mid3('parathyroid_2'), false);
    at('thymus', mid3('thymus_left').add(V3(1.5, 0, 1)), false);
    adrenals.forEach(p => side('adrenal-gland', p));
    side('pancreas', mid3('pancreas'));
    tPos.forEach(p => side('testis', p));
    oPos.forEach(p => side('ovary', p));

    // ---- hormone flow paths: pituitary → neck → target ----
    const mid = V3(tc.x, tc.y, tc.z - 1.8);
    const route = to => new THREE.CatmullRomCurve3([pit, V3(mid.x, tb.max.y + 3, mid.z + 0.5), V3(mid.x, (tc.y + to.y) / 2, mid.z), to], false, 'centripetal');
    curves = [tc, ...adrenals, ...oPos, ...tPos].map(route);
    flow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshBasicMaterial(), FLOW_N * PER);
    flow.frustumCulled = false;
    FLOW_COL.forEach((c, i) => { for (let k = 0; k < PER; k++) flow.setColorAt(i * PER + k, col.setHex(c)); });
    flow.visible = false;
    organ.add(flow);
    console.assert(curves.length === FLOW_N && [...Object.values(GLANDS), ...Object.values(GONADS)].every(([id]) => parts[id]?.length), 'endocrine: a gland has no mesh');
  }

  // ---- level 2: islet of Langerhans inset (local coords, magnified ×2 000) ----
  const rnd = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(7);
  const cellMat = { 'beta-cells': mat(0x1fa39a, { opacity: 0.8 }), 'alpha-cells': mat(0xe8923a, { opacity: 0.8 }), delta: mat(0x8a5db0, { opacity: 0.8 }) };
  const nucMat = mat(0x2b2a5a, { roughness: 0.5 });
  const cellPos = { 'beta-cells': [], 'alpha-cells': [] };
  {
    // capillaries first: the main vessel under the islet (hormone target) and branches weaving between the cells
    const P3 = a => a.map(q => new THREE.Vector3(...q)), capMat = mat(0xc0392b, { opacity: 0.62, depthWrite: false });
    const capPts = P3([[-34, -17, 2], [-14, -15, 6], [0, -15.5, 7], [14, -15, 6], [34, -17, 2]]);
    const branches = [
      [[-14, -15, 6], [-10, -8, 5], [-3, -5, 4.5], [-2, 2, 4], [-8, 7, 3], [-6, 13, 0]], [[14, -15, 6], [9, -8, 5], [7, -1, 4], [2, 3, 4.5], [5, 9, 3], [2, 14, 0]],
      [[-10, -8, 5], [-11, -1, 1], [-8, 7, 3]], [[7, -1, 4], [12, 3, 0], [5, 9, 3]], [[-3, -5, 4.5], [2, -8, 0], [9, -8, 5]], [[0, -14, 4], [3, -9, -6], [-4, 0, -8], [3, 9, -7], [2, 14, 0]],
    ].map(P3);
    inset.add(new THREE.Mesh(wTube(capPts, u => 2.5 + 0.35 * Math.sin(u * 17), 2, 0.12, 80, 14), capMat));
    inset.userData.cap = new THREE.CatmullRomCurve3(capPts);
    for (const [i, b] of branches.entries()) inset.add(new THREE.Mesh(wTube(b, () => 0.72, i, 0.18, 60, 10), capMat));
    const keepOff = branches.flatMap(b => new THREE.CatmullRomCurve3(b).getPoints(24));

    // cells: spread evenly inside the capsule, pushed off the capillaries, then flattened onto each other
    const all = Array.from({ length: 170 }, () => { const c = new THREE.Vector3(); do c.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (c.length() > 1); return { c: c.multiplyScalar(12), r: 2.35 + rnd() * 0.3, s: rnd() * 30 }; });
    const push = (c, from, min, k) => { const d = c.distanceTo(from); if (d < min && d > 1e-4) c.addScaledVector(c.clone().sub(from), ((min - d) / d) * k); };
    for (let step = 0; step < 60; step++) for (const a of all) {
      for (const o of all) if (o !== a) push(a.c, o.c, 4.1, 0.25);
      for (const q of keepOff) push(a.c, q, 2.7, 0.3);
      a.c.multiply(new THREE.Vector3(1, 1.04, 1.1)); // capsule is a little flat
      if (a.c.length() > 12.2) a.c.setLength(12.2);
      a.c.divide(new THREE.Vector3(1, 1.04, 1.1));
    }
    const kept = all.filter(a => a.c.z < 5); // the front is open, so the inside shows
    // ~60 % beta, ~30 % alpha, ~10 % delta, mixed; alpha and delta cells keep close to the capillaries, as in a human islet
    const nearCap = a => Math.min(...keepOff.map(q => q.distanceTo(a.c))) + rnd() * 3;
    const order = kept.map(a => [nearCap(a), a]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    const geos = { 'beta-cells': [], 'alpha-cells': [], delta: [] }, nuclei = { 'beta-cells': [], 'alpha-cells': [], delta: [] };
    order.forEach((a, i) => {
      const type = i % 10 === 9 ? 'delta' : i % 5 < (i < kept.length * 0.5 ? 2 : 1) ? 'alpha-cells' : 'beta-cells';
      geos[type].push(packedCell(a, kept, { detail: 5, gap: 0.05, rough: 0.05 }));
      const n = blob(0.8, { detail: 3, amp: 0.1, f: 1.5, seed: rnd() * 30, scale: [1, 0.9, 1.05] });
      nuclei[type].push(n.translate(a.c.x + rnd() * 0.6 - 0.3, a.c.y + rnd() * 0.6 - 0.3, a.c.z + rnd() * 0.6 - 0.3));
      cellPos[type]?.push(a.c);
    });
    for (const type of Object.keys(geos)) {
      const id = type === 'delta' ? 'islets' : type;
      reg(id, new THREE.Mesh(mergeGeometries(nuclei[type]), nucMat), inset, insetTargets);
      reg(id, new THREE.Mesh(mergeGeometries(geos[type]), cellMat[type]), inset, insetTargets);
    }
    // anchors: the cells that sit nearest the front (+z)
    const front = a => a.reduce((b, p) => (p.z > b.z ? p : b));
    at('beta-cells', front(cellPos['beta-cells']).clone().add(ISLET_C), true, [2]);
    at('alpha-cells', front(cellPos['alpha-cells']).clone().add(ISLET_C), false, [2]);
    const cap = reg('islets', new THREE.Mesh(blob(14.5, { detail: 4, amp: 0.05, f: 1.4, seed: 5, scale: [1, 0.95, 0.9] }), mat(0xf3c9c0, { opacity: 0.16, depthWrite: false })), inset, insetTargets);
    cap.renderOrder = 2;
    at('islets', new THREE.Vector3(-13, 11, 4).add(ISLET_C), true, [2]);
    // exocrine acini: balls of wedge-shaped cells round a tiny lumen, darker at the base, pale with enzyme granules at the tip
    const base = new THREE.Color(0xc98f6a), tip = new THREE.Color(0xf6e3b0), shade = new THREE.Color(), acMat = mat(0xffffff, { vertexColors: true }), acini = [], acNuc = [];
    for (const [cx, cy, cz, n] of [[26, 7, 0, 20], [32, -3, -2, 18], [24, -7.5, -3, 16], [22, 1, -9, 16]]) {
      const mid = new THREE.Vector3(cx, cy, cz), ball = Array.from({ length: n }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), t = i * 2.39996;
        return { c: new THREE.Vector3(Math.cos(t) * q, y, Math.sin(t) * q).multiplyScalar(2.7).add(mid), r: 2.4, s: i * 1.7 };
      });
      for (const a of ball) {
        const out = a.c.clone().sub(mid).normalize();
        acini.push(packedCell(a, ball, { detail: 5, gap: 0.05, tint: q => shade.lerpColors(tip, base, THREE.MathUtils.smoothstep(q.distanceTo(mid), 1.6, 4.4)) }));
        acNuc.push(blob(0.65, { detail: 2, amp: 0.1, seed: a.s }).translate(...a.c.clone().addScaledVector(out, 0.75).toArray()));
      }
    }
    acMat.opacity = 0.85; acMat.transparent = true;
    reg('pancreas', new THREE.Mesh(mergeGeometries(acNuc), nucMat), inset, insetTargets);
    reg('pancreas', new THREE.Mesh(mergeGeometries(acini), acMat), inset, insetTargets);
    notes.push({ text: 'Islet of Langerhans · magnified ×2 000, model · front cut away', pos: new THREE.Vector3(0, 21, 0).add(ISLET_C), levels: [2], cls: 'cap' },
      { text: 'Capillary', pos: new THREE.Vector3(-26, -20, 4).add(ISLET_C), levels: [2], cls: 'blue' },
      { text: 'Exocrine acini', pos: new THREE.Vector3(29, 13, 0).add(ISLET_C), levels: [2], cls: 'wide' });
  }
  // insulin / glucagon particles from their cells into the capillary
  const hormone = (type, color) => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color }), 20);
    m.frustumCulled = false;
    inset.add(m);
    return { m, src: Array.from({ length: 20 }, (_, i) => cellPos[type][i % cellPos[type].length]), u: Array.from({ length: 20 }, () => rnd()), off: Array.from({ length: 20 }, () => rnd()) };
  };
  const insulin = hormone('beta-cells', 0x0b6f68), glucagon = hormone('alpha-cells', 0xb05e00);
  const tmp = new THREE.Vector3(), end = new THREE.Vector3();
  let clock = 0;

  function update(dt, { on, active, level }) {
    if (!active) return { text: '' };
    clock += on ? dt : 0;
    flow && (flow.visible = on && level === 1);
    if (flow?.visible) {
      for (let i = 0; i < FLOW_N; i++) for (let k = 0; k < PER; k++) {
        curves[i].getPoint((clock * 0.12 + k / PER) % 1, tmp);
        dummy.position.copy(tmp);
        dummy.updateMatrix();
        flow.setMatrixAt(i * PER + k, dummy.matrix);
      }
      flow.instanceMatrix.needsUpdate = true;
    }
    const high = clock % 12 < 6; // 6 s after a meal (glucose high → insulin), 6 s between meals (glucose low → glucagon)
    for (const [h, show] of [[insulin, high], [glucagon, !high]]) {
      h.m.visible = on && show;
      for (let i = 0; i < 20; i++) {
        const u = (clock * 0.45 + h.off[i]) % 1;
        inset.userData.cap.getPoint(h.u[i] * 0.6 + 0.2, end);
        dummy.position.copy(h.src[i]).lerp(end, u * u * (3 - 2 * u));
        dummy.scale.setScalar(Math.sin(Math.PI * u) * 0.9 + 0.2);
        dummy.updateMatrix();
        h.m.setMatrixAt(i, dummy.matrix);
      }
      h.m.instanceMatrix.needsUpdate = true;
    }
    dummy.scale.setScalar(1);
    return {
      text: level === 2
        ? (high ? 'Blood glucose HIGH · β-cells release insulin → cells and liver take up glucose' : 'Blood glucose LOW · α-cells release glucagon → liver releases glucose')
        : level === 1 ? (on ? 'Hormone flow · TSH (pink) → thyroid · ACTH (gold) → adrenals · FSH/LH (blue) → gonads' : 'Paused · tap a gland')
        : '10 endocrine glands · hormones travel in the blood to target cells',
    };
  }

  function setDisplayState({ organ: o, level }) {
    const mine = o === 'endo';
    organ.visible = mine && level <= 1;
    inset.visible = mine && level === 2;
  }

  return { group, parts, targetsAt, anchors, notes, build, update, setDisplayState };
}
