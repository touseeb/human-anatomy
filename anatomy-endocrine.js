import { tissue } from './realism.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const ISLET_C = new THREE.Vector3(72, 40, 0);

/**
 * Endocrine glands (1 unit = 1 cm). Real CT thyroid, adrenals and pancreas (ct_body.glb); pituitary placed in the real
 * sella turcica (body.glb); hypothalamus, pineal, parathyroids, thymus, testes and ovaries are small procedural meshes
 * placed from those landmarks (head glands drawn ~1.6× life size so they can be tapped).
 * Zoom levels: 0 Body · 1 Glands in place · 2 Islet of Langerhans inset (magnified ×100, schematic).
 * Call build(ctRoot, bodyRoot) once the CT is aligned. update() runs the hormone-flow particles and the islet cycle.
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
  const ball = (r, color, p, id, scale = [1, 1, 1]) => {
    const m = reg(id, new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color)), organ, organTargets);
    m.scale.set(...scale);
    m.position.copy(p);
    return m;
  };
  const bake = mesh => { // world-space copy of a CT mesh (quantized attributes: copy to Float32 first)
    mesh.updateWorldMatrix(true, false);
    const src = mesh.geometry.attributes.position, pos = new Float32Array(src.count * 3), q = new THREE.Vector3();
    for (let i = 0; i < src.count; i++) q.fromBufferAttribute(src, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (mesh.geometry.index) g.setIndex([...mesh.geometry.index.array]);
    g = mergeVertices(g, 1e-3);
    g.computeVertexNormals();
    return g;
  };
  const centre = o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

  // ---- hormone flow: tropic hormones from the pituitary to thyroid, adrenals and gonads ----
  const FLOW_N = 7, PER = 6;
  let curves = [], flow = null, flowOn = false;
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const FLOW_COL = [0xd13b9a, 0xe0a100, 0xe0a100, 0x2a8fd6, 0x2a8fd6, 0x2a8fd6, 0x2a8fd6]; // TSH · ACTH · FSH/LH

  function build(ctRoot, bodyRoot) {
    const ct = n => ctRoot.getObjectByName(n);
    const need = ['thyroid_gland', 'adrenal_gland_left', 'adrenal_gland_right', 'pancreas', 'urinary_bladder'];
    if (need.some(n => !ct(n))) return console.error('endocrine: CT meshes missing', need.filter(n => !ct(n)));
    const real = (name, id, color) => {
      const g = bake(ct(name)), m = reg(id, new THREE.Mesh(g, mat(color, { roughness: 0.5 })), organ, organTargets);
      return { m, box: new THREE.Box3().setFromBufferAttribute(g.attributes.position) };
    };
    // thyroid, adrenals, pancreas: the real CT meshes
    const T = real('thyroid_gland', 'thyroid', 0xb5566b), tb = T.box, tc = tb.getCenter(new THREE.Vector3()), ts = tb.getSize(new THREE.Vector3());
    const adr = ['right', 'left'].map(s => real(`adrenal_gland_${s}`, 'adrenal-gland', 0xe2bb52));
    const P = real('pancreas', 'pancreas', 0xe6a46f);
    const bBox = new THREE.Box3().setFromBufferAttribute(bake(ct('urinary_bladder')).attributes.position), bc = bBox.getCenter(new THREE.Vector3());

    // pituitary in the sella turcica (real bone landmark)
    bodyRoot.updateWorldMatrix(true, true);
    let sella = null; // the named node may be a group: take its first mesh
    bodyRoot.getObjectByName('Sella_turcica')?.traverse(o => { if (!sella && o.isMesh) sella = o; });
    if (!sella) console.warn('endocrine: Sella turcica mesh not found, using fallback');
    const pit = sella ? centre(sella) : new THREE.Vector3(-2.2, 27, 2);
    ball(0.7, 0xd9748f, pit.clone().add(new THREE.Vector3(0, 0, 0.55)), 'adenohypophysis', [1, 0.8, 0.85]);
    ball(0.5, 0xe8b45c, pit.clone().add(new THREE.Vector3(0, -0.05, -0.55)), 'neurohypophysis', [0.9, 0.8, 0.8]);
    const hyp = pit.clone().add(new THREE.Vector3(0, 2.1, -0.2));
    ball(0.95, 0x9b5ec2, hyp, 'hypothalamus-gland', [1.1, 0.7, 1.0]);
    const stalk = reg('hypothalamus-gland', new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 12), mat(0xb08ad0)), organ, organTargets);
    stalk.position.copy(pit.clone().add(new THREE.Vector3(0, 1.0, 0)));
    const pin = pit.clone().add(new THREE.Vector3(0, 2.5, -3.6));
    ball(0.5, 0x6a6fd0, pin, 'pineal', [0.8, 1, 0.8]);

    // parathyroids: 4 on the back of the thyroid lobes; thymus: 2 lobes behind the upper sternum
    for (const sx of [-1, 1]) for (const f of [0.3, 0.78])
      ball(0.3, 0xc99a3b, new THREE.Vector3(tc.x + sx * ts.x * 0.3, tb.min.y + ts.y * f, tb.min.z + 0.2), 'parathyroid', [0.8, 1, 0.6]);
    for (const sx of [-1, 1]) {
      const m = ball(1, 0xd7b9a0, new THREE.Vector3(tc.x + sx * 2.3, tb.min.y - 5.2, tc.z + 0.6), 'thymus', [1.8, 3.6, 1.0]);
      m.rotation.z = sx * 0.12;
    }
    // gonads from the pelvis (bladder) landmark
    const tPos = [-1, 1].map(sx => new THREE.Vector3(bc.x + sx * 2.3, bBox.min.y - 9, bc.z + 5.5));
    tPos.forEach(p => ball(1.6, 0xd8c4a0, p, 'testis', [0.85, 1.35, 0.85]));
    const oPos = [-1, 1].map(sx => new THREE.Vector3(bc.x + sx * 6.2, bBox.max.y + 1.2, bc.z - 2));
    oPos.forEach(p => ball(1.5, 0xe58fa8, p, 'ovary', [1.3, 0.8, 0.7]));

    // ---- labels ----
    const side = (id, p, extra = {}) => at(id, p, p.x < tc.x, extra.levels);
    at('endocrine-system', tc.clone().add(new THREE.Vector3(0, 6, 4)), false, [0]);
    at('hypothalamus-gland', hyp, true);
    at('adenohypophysis', pit.clone().add(new THREE.Vector3(0, 0.1, 1.2)), false);
    at('neurohypophysis', pit.clone().add(new THREE.Vector3(0, -1.2, -1.2)), true);
    at('pineal', pin, true);
    at('thyroid', tc, false);
    at('parathyroid', new THREE.Vector3(tc.x + ts.x * 0.3, tb.min.y + ts.y * 0.78, tb.min.z), false);
    at('thymus', new THREE.Vector3(tc.x + 2.3, tb.min.y - 5.2, tc.z + 1.5), false);
    adr.forEach(a => side('adrenal-gland', centre(a.m)));
    side('pancreas', centre(P.m));
    tPos.forEach(p => side('testis', p));
    oPos.forEach(p => side('ovary', p));
    notes.push({ text: 'Head glands drawn ~1.6× life size', pos: pit.clone().add(new THREE.Vector3(0, -3.5, 0)), levels: [1], cls: 'wide' });

    // ---- hormone flow paths: pituitary → neck → target ----
    const mid = new THREE.Vector3(tc.x, tc.y, tc.z - 1.8);
    const route = to => new THREE.CatmullRomCurve3([pit, new THREE.Vector3(mid.x, tb.max.y + 3, mid.z + 0.5), new THREE.Vector3(mid.x, (tc.y + to.y) / 2, mid.z), to], false, 'centripetal');
    curves = [tc, centre(adr[0].m), centre(adr[1].m), oPos[0], oPos[1], tPos[0], tPos[1]].map(route);
    flow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshBasicMaterial(), FLOW_N * PER);
    flow.frustumCulled = false;
    FLOW_COL.forEach((c, i) => { for (let k = 0; k < PER; k++) flow.setColorAt(i * PER + k, col.setHex(c)); });
    flow.visible = false;
    organ.add(flow);
    console.assert(['thyroid', 'adrenal-gland', 'pancreas', 'adenohypophysis', 'neurohypophysis', 'hypothalamus-gland', 'pineal', 'parathyroid', 'thymus', 'testis', 'ovary']
      .every(id => parts[id]?.length), 'endocrine: a gland has no mesh');
  }

  // ---- level 2: islet of Langerhans inset (local coords, magnified ×100) ----
  const rnd = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(7);
  const cellMat = { 'beta-cells': mat(0x1fa39a), 'alpha-cells': mat(0xe8923a), delta: mat(0x8a5db0) };
  const cellPos = { 'beta-cells': [], 'alpha-cells': [] };
  {
    const placed = [], sphere = new THREE.SphereGeometry(1.9, 20, 14);
    const put = (type, rMin, rMax, n) => {
      for (let tries = 0; tries < 4000 && n > 0; tries++) {
        const p = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(rMax), r = p.length();
        if (r < rMin || r > rMax || placed.some(q => q.distanceTo(p) < 3.7)) continue;
        placed.push(p);
        const id = type === 'delta' ? 'islets' : type;
        reg(id, new THREE.Mesh(sphere, cellMat[type]), inset, insetTargets).position.copy(p);
        cellPos[type]?.push(p);
        n--;
      }
    };
    put('beta-cells', 0, 9, 30); put('alpha-cells', 8.4, 12.2, 15); put('delta', 8.4, 12.2, 5);
    // anchors: the cells that sit nearest the front (+z)
    const front = a => a.reduce((b, p) => (p.z > b.z ? p : b));
    at('beta-cells', front(cellPos['beta-cells']).clone().add(ISLET_C), true, [2]);
    at('alpha-cells', front(cellPos['alpha-cells']).clone().add(ISLET_C), false, [2]);
    const cap = reg('islets', new THREE.Mesh(new THREE.SphereGeometry(14.5, 40, 28), mat(0xf3c9c0, { opacity: 0.16, depthWrite: false })), inset, insetTargets);
    cap.renderOrder = 2;
    at('islets', new THREE.Vector3(-13, 11, 4).add(ISLET_C), true, [2]);
    // capillary under the islet + exocrine acini on the right
    const capC = new THREE.CatmullRomCurve3([[-34, -17, 2], [-14, -15, 6], [0, -15.5, 7], [14, -15, 6], [34, -17, 2]].map(a => new THREE.Vector3(...a)));
    inset.add(new THREE.Mesh(new THREE.TubeGeometry(capC, 40, 2.6, 14), mat(0xc0392b, { opacity: 0.5, depthWrite: false })));
    inset.userData.cap = capC;
    for (const [cx, cy] of [[27, 6], [31, -3], [26, -9]]) for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      reg('pancreas', new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 10), mat(0xf0d9a0)), inset, insetTargets).position.set(cx + Math.cos(a) * 3.2, cy + Math.sin(a) * 3.2, Math.sin(a * 2) * 1.2);
    }
    notes.push({ text: 'Islet of Langerhans · magnified ×100 · schematic', pos: new THREE.Vector3(0, 21, 0).add(ISLET_C), levels: [2], cls: 'wide' },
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
