import { tissue } from './realism.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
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
  // tube with varying radius + wobble (stalk, capillaries): pts = Vector3[], rad(u) -> radius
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
  // BodyParts3D mesh centroids (scene cm, see tools/bp3d/build_endocrine.py): anchors/paths are fixed so labels exist before the GLB arrives
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const C = { pit: V3(-2.2, 29, 0.2), hyp: V3(-2, 30.4, -0.2), pin: V3(-2.2, 30.5, -3.8), adrR: V3(-6.6, -17.9, -1.9), adrL: V3(2.6, -16, -3.4), pan: V3(-1.8, -20, 1.3), thyR: V3(-3.4, 5.8, 1.5), thyL: V3(-1.4, 5.2, 2.1) };
  const HEAD_SCALE = 1.6; // head glands drawn 1.6x life size (about the pituitary) so they can be tapped
  for (const k of ['hyp', 'pin']) C[k].sub(C.pit).multiplyScalar(HEAD_SCALE).add(C.pit);
  const slot = {}; // BP3D node name -> placeholder mesh whose geometry is swapped on load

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
    ['right', 'left'].forEach(s => { slot['adrenal-' + s[0]] = real(`adrenal_gland_${s}`, 'adrenal-gland', 0xe2bb52).m; }); // CT = fallback until the BP3D mesh loads
    slot.pancreas = real('pancreas', 'pancreas', 0xe6a46f).m;
    const bBox = new THREE.Box3().setFromBufferAttribute(bake(ct('urinary_bladder')).attributes.position), bc = bBox.getCenter(new THREE.Vector3());

    // head glands: placeholders at the BodyParts3D centroids, replaced by the real meshes in loadReal()
    const pit = C.pit, hyp = C.hyp, pin = C.pin;
    const ph = (name, id, r, color, c, sc) => (slot[name] = ball(r, color, c, id, sc));
    ph('adenohypophysis', 'adenohypophysis', 0.7, 0xd9748f, pit.clone().add(V3(0, 0, 0.5)), [1, 0.8, 0.85]);
    ph('neurohypophysis', 'neurohypophysis', 0.5, 0xe8b45c, pit.clone().add(V3(0, -0.05, -0.5)), [0.9, 0.8, 0.8]);
    ph('hypothalamus', 'hypothalamus-gland', 0.9, 0x9b5ec2, hyp, [1.1, 0.7, 1.0]);
    ph('pineal', 'pineal', 0.5, 0x6a6fd0, pin, [0.8, 1, 0.8]);
    // infundibulum: tapered, slightly wavy stalk from the hypothalamus floor to the pituitary
    reg('hypothalamus-gland', new THREE.Mesh(wTube([hyp.clone().add(V3(0, -1.2, 0.1)), pit.clone().lerp(hyp, 0.5).add(V3(0.08, 0, 0.12)), pit.clone().add(V3(0, 0.55, 0.05))], u => 0.34 - 0.16 * u, 3, 0.12, 16, 10), mat(0xb08ad0)), organ, organTargets);

    // parathyroids: 4 flattened, lobulated lentil-shaped glands on the back of the thyroid lobes
    for (const sx of [-1, 1]) for (const f of [0.3, 0.78])
      reg('parathyroid', new THREE.Mesh(blob(0.3, { detail: 2, amp: 0.14, f: 2, seed: sx * 3 + f * 7, scale: [0.9, 1.25, 0.55] }), mat(0xc99a3b)), organ, organTargets)
        .position.set(tc.x + sx * ts.x * 0.3, tb.min.y + ts.y * f, tb.min.z + 0.2);
    // thymus: placeholders until the real lobes load
    ph('thymus-r', 'thymus', 1, 0xd7b9a0, C.thyR, [1.3, 3.2, 0.9]);
    ph('thymus-l', 'thymus', 1, 0xd7b9a0, C.thyL, [1.3, 3.0, 0.9]);
    // gonads (not in BodyParts3D): sculpted from the pelvis (bladder) landmark
    const tPos = [-1, 1].map(sx => new THREE.Vector3(bc.x + sx * 2.3, bBox.min.y - 9, bc.z + 5.5));
    tPos.forEach((p, i) => {
      reg('testis', new THREE.Mesh(blob(1.6, { detail: 3, amp: 0.035, f: 1.2, seed: 10 + i, scale: [0.82, 1.3, 0.9] }), mat(0xe2d3b4, { roughness: 0.35 })), organ, organTargets).position.copy(p);
      // epididymis: comma-shaped lump hugging the back and top of the testis
      reg('testis', new THREE.Mesh(blob(0.7, { detail: 2, amp: 0.22, f: 2.2, seed: 20 + i, scale: [0.7, 1.9, 0.75] }), mat(0xc58d78)), organ, organTargets).position.copy(p).add(V3((i ? 1 : -1) * 0.35, 0.3, -1.05));
    });
    const oPos = [-1, 1].map(sx => new THREE.Vector3(bc.x + sx * 6.2, bBox.max.y + 1.2, bc.z - 2));
    oPos.forEach((p, i) => {
      const sx = i ? 1 : -1;
      reg('ovary', new THREE.Mesh(blob(1.5, { detail: 3, amp: 0.1, f: 1.8, seed: 30 + i, scale: [0.95, 0.75, 0.55] }), mat(0xe9a3b3, { roughness: 0.6 })), organ, organTargets).position.copy(p);
      // surface follicles and a corpus luteum bulging out of the cortex
      [[0.7, 0.2, 0.35, 0.45, 0xf4dfe6], [-0.6, 0.35, 0.3, 0.38, 0xf4dfe6], [0.1, -0.5, 0.33, 0.34, 0xf4dfe6], [-0.3, -0.2, -0.3, 0.42, 0xe0b840]].forEach(([x, y, z, r, c], k) =>
        reg('ovary', new THREE.Mesh(blob(r, { detail: 2, amp: 0.08, f: 1.5, seed: 40 + k + i }), mat(c, { roughness: 0.3 })), organ, organTargets).position.copy(p).add(V3(x * 1.3, y, z)));
      // fallopian tube fimbriae draping over the top
      reg('ovary', new THREE.Mesh(wTube([p.clone().add(V3(sx * 1.2, 0.9, 0.2)), p.clone().add(V3(sx * 0.3, 1.4, 0.5)), p.clone().add(V3(-sx * 0.8, 1.1, 0.5))], u => 0.18 + 0.2 * u, 50 + i, 0.3, 24, 8), mat(0xd9798f)), organ, organTargets);
    });

    // ---- labels ----
    const side = (id, p, extra = {}) => at(id, p, p.x < tc.x, extra.levels);
    at('endocrine-system', tc.clone().add(new THREE.Vector3(0, 6, 4)), false, [0]);
    at('hypothalamus-gland', hyp, true);
    at('adenohypophysis', pit.clone().add(new THREE.Vector3(0, 0.1, 1.2)), false);
    at('neurohypophysis', pit.clone().add(new THREE.Vector3(0, -1.2, -1.2)), true);
    at('pineal', pin, true);
    at('thyroid', tc, false);
    at('parathyroid', new THREE.Vector3(tc.x + ts.x * 0.3, tb.min.y + ts.y * 0.78, tb.min.z), false);
    at('thymus', C.thyL.clone().add(V3(1.5, 0, 1.5)), false);
    [C.adrR, C.adrL].forEach(p => side('adrenal-gland', p));
    side('pancreas', C.pan);
    tPos.forEach(p => side('testis', p));
    oPos.forEach(p => side('ovary', p));
    notes.push({ text: 'Head glands drawn ~1.6× life size', pos: pit.clone().add(new THREE.Vector3(0, -3.5, 0)), levels: [1], cls: 'wide' });

    // ---- hormone flow paths: pituitary → neck → target ----
    const mid = new THREE.Vector3(tc.x, tc.y, tc.z - 1.8);
    const route = to => new THREE.CatmullRomCurve3([pit, new THREE.Vector3(mid.x, tb.max.y + 3, mid.z + 0.5), new THREE.Vector3(mid.x, (tc.y + to.y) / 2, mid.z), to], false, 'centripetal');
    curves = [tc, C.adrR, C.adrL, oPos[0], oPos[1], tPos[0], tPos[1]].map(route);
    flow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshBasicMaterial(), FLOW_N * PER);
    flow.frustumCulled = false;
    FLOW_COL.forEach((c, i) => { for (let k = 0; k < PER; k++) flow.setColorAt(i * PER + k, col.setHex(c)); });
    flow.visible = false;
    organ.add(flow);
    loadReal();
    console.assert(['thyroid', 'adrenal-gland', 'pancreas', 'adenohypophysis', 'neurohypophysis', 'hypothalamus-gland', 'pineal', 'parathyroid', 'thymus', 'testis', 'ovary']
      .every(id => parts[id]?.length), 'endocrine: a gland has no mesh');
  }

  // swap placeholders / CT fallbacks for the BodyParts3D meshes (assets/endocrine-bp3d.glb, CC BY 4.0 DBCLS)
  function loadReal() {
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/endocrine-bp3d.glb').then(gltf => {
      gltf.scene.updateWorldMatrix(true, true);
      gltf.scene.traverse(o => {
        const m = slot[o.name];
        if (!o.isMesh || !m) return;
        const a = o.geometry.attributes.position, pos = new Float32Array(a.count * 3), v = new THREE.Vector3(), head = ['adenohypophysis', 'neurohypophysis', 'hypothalamus', 'pineal'].includes(o.name);
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
          if (head) v.sub(C.pit).multiplyScalar(HEAD_SCALE).add(C.pit);
          v.toArray(pos, i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setIndex(new THREE.BufferAttribute(Uint32Array.from(o.geometry.index.array), 1));
        g.computeVertexNormals();
        m.geometry.dispose();
        m.geometry = g;
        m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
      });
    }).catch(e => console.warn('endocrine: BP3D meshes not loaded, keeping placeholders', e));
  }

  // ---- level 2: islet of Langerhans inset (local coords, magnified ×100) ----
  const rnd = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(7);
  const cellMat = { 'beta-cells': mat(0x1fa39a, { opacity: 0.8 }), 'alpha-cells': mat(0xe8923a, { opacity: 0.8 }), delta: mat(0x8a5db0, { opacity: 0.8 }) };
  Object.values(cellMat).forEach(m => { m.flatShading = true; m.needsUpdate = true; }); // faceted, polyhedral packed cells
  const nucMat = mat(0x2b2a5a, { roughness: 0.5 });
  const cellPos = { 'beta-cells': [], 'alpha-cells': [] };
  {
    const placed = [];
    const put = (type, rMin, rMax, n) => {
      for (let tries = 0; tries < 6000 && n > 0; tries++) {
        const p = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(rMax), r = p.length();
        if (r < rMin || r > rMax || placed.some(q => q.distanceTo(p) < 3.5)) continue;
        placed.push(p);
        const id = type === 'delta' ? 'islets' : type, sc = [0.85 + rnd() * 0.3, 0.85 + rnd() * 0.3, 0.85 + rnd() * 0.3];
        const cell = reg(id, new THREE.Mesh(blob(1.95, { detail: 1, amp: 0.2, f: 1.6, seed: rnd() * 30, scale: sc }), cellMat[type]), inset, insetTargets);
        cell.position.copy(p); cell.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        reg(id, new THREE.Mesh(blob(0.75, { detail: 2, amp: 0.15, f: 1.5, seed: rnd() * 30, scale: [1, 0.85, 1.1] }), nucMat), inset, insetTargets)
          .position.copy(p).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7));
        cellPos[type]?.push(p);
        n--;
      }
    };
    put('beta-cells', 0, 9, 30); put('alpha-cells', 8.4, 12.2, 15); put('delta', 8.4, 12.2, 5);
    // anchors: the cells that sit nearest the front (+z)
    const front = a => a.reduce((b, p) => (p.z > b.z ? p : b));
    at('beta-cells', front(cellPos['beta-cells']).clone().add(ISLET_C), true, [2]);
    at('alpha-cells', front(cellPos['alpha-cells']).clone().add(ISLET_C), false, [2]);
    const cap = reg('islets', new THREE.Mesh(blob(14.5, { detail: 4, amp: 0.05, f: 1.4, seed: 5, scale: [1, 0.95, 0.9] }), mat(0xf3c9c0, { opacity: 0.16, depthWrite: false })), inset, insetTargets);
    cap.renderOrder = 2;
    at('islets', new THREE.Vector3(-13, 11, 4).add(ISLET_C), true, [2]);
    // fenestrated capillaries: the main vessel under the islet (hormone target) plus two branches weaving between the cells
    const P3 = a => a.map(q => new THREE.Vector3(...q)), capMat = mat(0xc0392b, { opacity: 0.5, depthWrite: false });
    const capPts = P3([[-34, -17, 2], [-14, -15, 6], [0, -15.5, 7], [14, -15, 6], [34, -17, 2]]);
    inset.add(new THREE.Mesh(wTube(capPts, u => 2.5 + 0.35 * Math.sin(u * 17), 2, 0.12, 80, 14), capMat));
    inset.userData.cap = new THREE.CatmullRomCurve3(capPts);
    inset.add(new THREE.Mesh(wTube(P3([[-14, -15, 6], [-17, -4, 9], [-11, 6, 12.5], [-2, 13.5, 11], [6, 15, 7]]), u => 1.2 - 0.5 * u, 4, 0.2, 60, 10), capMat));
    inset.add(new THREE.Mesh(wTube(P3([[14, -15, 6], [16, -5, 9], [12, 3, 11], [5, 10, 13.5], [-3, 13, 14]]), u => 1.1 - 0.4 * u, 6, 0.2, 60, 10), capMat));
    // exocrine acini: rings of wedge-shaped cells around a small lumen
    [[27, 6, 0xf0d9a0], [31, -3, 0xe9cf92], [26, -9, 0xf3dfaa]].forEach(([cx, cy, col], j) => {
      const m = mat(col); m.flatShading = true; m.needsUpdate = true;
      const n = 7 + (j & 1);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + rnd() * 0.3, w = reg('pancreas', new THREE.Mesh(blob(2.1, { detail: 1, amp: 0.16, f: 1.5, seed: rnd() * 30, scale: [0.85, 1.45, 0.9] }), m), inset, insetTargets);
        w.position.set(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, Math.sin(a * 2 + j) * 1.1);
        w.rotation.z = a - Math.PI / 2;
      }
      reg('pancreas', new THREE.Mesh(blob(0.9, { detail: 2, amp: 0.2, seed: j }), mat(0x8c6a3a)), inset, insetTargets).position.set(cx, cy, 0);
    });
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
