import { tissue } from './realism.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const VILLUS_C = new THREE.Vector3(-76, 40, 0);

/**
 * Digestive system (1 unit = 1 cm). Real CT oesophagus, stomach, duodenum, small bowel, colon, liver, gall bladder and
 * pancreas (ct_body.glb, baked to world space and drawn solid over the CT's own faint ghosts); real teeth from body.glb
 * (re-materialled in place); tongue, salivary glands, pharynx, appendix and bile duct are small procedural meshes placed
 * from tooth / cricoid / colon / gall-bladder landmarks.
 * Zoom levels: 0 Body · 1 Digestive tract · 2 Mouth and teeth · 3 Intestinal villus inset (magnified ×100, schematic).
 * build(ctRoot, bodyRoot) once the CT is aligned. update() runs the food-path bolus (level 1) and the villus absorption (level 3).
 */
const TEETH = [['incisor', 'incisors'], ['canine', 'canines'], ['premolar', 'premolars'], ['molar', 'molars']];
const SEG_COL = [0xe3b778, 0xe3b778, 0xc9a24a, 0xe0c25a, 0x8a5a2b];

export function createDigestive() {
  const group = new THREE.Group(), tract = new THREE.Group(), mouth = new THREE.Group(), inset = new THREE.Group();
  inset.position.copy(VILLUS_C);
  group.add(tract, mouth, inset);
  const parts = {}, anchors = {}, notes = [], tractT = [], mouthT = [], insetT = [], teeth = [];
  const targetsAt = [tractT, tractT, mouthT, insetT];
  const mouthView = { target: new THREE.Vector3(-2.2, 22, 4) };
  const mat = (color, o = {}) => tissue(color, o);
  const reg = (id, mesh, parent, list) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = 0;
    (parts[id] ??= []).push(mesh);
    list.push(mesh);
    parent?.add(mesh);
    return mesh;
  };
  const at = (id, pos, left, levels = [1]) => (anchors[id] ??= []).push({ pos: pos.clone(), left, levels });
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
  const vertsOf = g => { const a = g.attributes.position; return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i)); };
  const pick = (vs, key) => vs.reduce((b, p) => (key(p) > key(b) ? p : b)); // vertex maximising key
  const nearest = (vs, p) => pick(vs, v => -v.distanceToSquared(p));
  const mean = vs => vs.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(Math.max(vs.length, 1));
  const dedupe = pts => pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.05);
  const curveOf = pts => new THREE.CatmullRomCurve3(dedupe(pts), false, 'centripetal');
  const firstMesh = o => { let m = null; o?.traverse(c => { if (!m && c.isMesh) m = c; }); return m; };
  const tube = (id, pts, r, color, list, o = {}) => reg(id, new THREE.Mesh(new THREE.TubeGeometry(curveOf(pts), 36, r, 12), mat(color, o)), tract, list);

  // ---- food path: one bolus + trail along pharynx → oesophagus → stomach → small → large intestine ----
  const segs = [];
  let total = 1, food = null, clock = 0;
  const TRAIL = 7, dummy = new THREE.Object3D(), col = new THREE.Color();
  const posAt = (time, out) => {
    let t = ((time % total) + total) % total;
    for (let i = 0; i < segs.length; i++) {
      if (t < segs[i].dur || i === segs.length - 1) { segs[i].curve.getPoint(Math.min(t / segs[i].dur, 1), out); return i; }
      t -= segs[i].dur;
    }
    return 0;
  };

  function build(ctRoot, bodyRoot) {
    const ct = n => ctRoot.getObjectByName(n);
    const need = ['esophagus', 'stomach', 'duodenum', 'small_bowel', 'colon', 'liver', 'gallbladder', 'pancreas'];
    if (need.some(n => !ct(n))) return console.error('digestive: CT meshes missing', need.filter(n => !ct(n)));
    bodyRoot.updateWorldMatrix(true, true);
    const cx = bodyRoot.position.x, V = {}; // V[name] = {g, vs, box, c}
    const real = (name, id, color, o = {}) => {
      const g = bake(ct(name)), vs = vertsOf(g), box = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
      reg(id, new THREE.Mesh(g, mat(color, { roughness: 0.5, ...o })), tract, tractT);
      return (V[name] = { vs, box, c: box.getCenter(new THREE.Vector3()) });
    };
    const eso = real('esophagus', 'oesophagus', 0xa84a52), sto = real('stomach', 'stomach', 0xc1655a), duo = real('duodenum', 'duodenum', 0xcf8a4e),
      sb = real('small_bowel', 'small-intestine', 0xd4796f), col_ = real('colon', 'large-intestine', 0x9a5f42), liv = real('liver', 'liver', 0x6a2019, { depthWrite: false }),
      gb = real('gallbladder', 'gall-bladder', 0x4a7f3a), pan = real('pancreas', 'pancreas-digestive', 0xd69a5c);

    // ---- teeth: real body.glb meshes, tagged here, solid ivory while the Mouth level is open ----
    const tmat = {}, tb = { upper: new THREE.Box3(), lower: new THREE.Box3(), all: new THREE.Box3() }, tbox = {};
    bodyRoot.traverse(o => {
      if (!o.isMesh) return;
      const n = o.name.toLowerCase(), hit = TEETH.find(([k]) => n.includes(k));
      if (!hit) return;
      const id = hit[1], box = new THREE.Box3().setFromObject(o); // the bones module already tags these meshes 'facial-bones': draw an own copy
      const c = new THREE.Mesh(o.geometry, tmat[id] ??= mat(0xf2ead2, { roughness: 0.35 }));
      c.matrixAutoUpdate = false;
      c.matrix.copy(o.matrixWorld);
      reg(id, c, mouth, mouthT);
      teeth.push(o);
      tb.all.union(box);
      tb[n.startsWith('upper') ? 'upper' : 'lower'].union(box);
      (tbox[id] ??= []).push({ box, upper: n.startsWith('upper') });
    });
    const hasTeeth = !tb.all.isEmpty();
    if (!hasTeeth) console.warn('digestive: no tooth meshes found');
    const tc = hasTeeth ? tb.all.getCenter(new THREE.Vector3()) : new THREE.Vector3(cx, 22, 6), tsz = hasTeeth ? tb.all.getSize(new THREE.Vector3()) : new THREE.Vector3(6, 2, 6);
    const front = hasTeeth ? tb.all.max.z : tc.z + 3, occ = hasTeeth ? (tb.upper.min.y + tb.lower.max.y) / 2 : tc.y, lowY = hasTeeth ? tb.lower.min.y : tc.y - 1;
    mouthView.target.set(cx, occ, front - 5);
    // one label per tooth type, spread over right/left and upper/lower so they do not pile up: [patient's right?, upper jaw?]
    const SPREAD = { incisors: [false, false], canines: [true, true], premolars: [true, false], molars: [true, true] };
    for (const [id, [right, upper]] of Object.entries(SPREAD)) {
      const all = tbox[id] ?? [], c = e => e.box.getCenter(new THREE.Vector3()).x < cx === right && e.upper === upper;
      const use = (all.filter(c).length ? all.filter(c) : all).map(e => e.box);
      if (use.length) at(id, use.reduce((a, b) => a.union(b), new THREE.Box3()).getCenter(new THREE.Vector3()), right, [2]);
    }

    // tongue, salivary glands, pharynx (placed from the teeth and the cricoid cartilage)
    const blob = (id, p, r, s, color) => { const m = reg(id, new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color)), mouth, mouthT); m.scale.set(...s); m.position.copy(p); return m; };
    blob('tongue', new THREE.Vector3(cx, occ - 0.7, front - 5.6), 1, [tsz.x * 0.4, 1.4, 4.4], 0xd9707a);
    at('tongue', new THREE.Vector3(cx, occ - 0.2, front - 4.2), false, [2]);
    for (const sx of [-1, 1]) {
      const sp = [[`parotid-gland`, [sx * (tsz.x / 2 + 3.4), occ - 0.6, front - 9.5], 1, [0.9, 1.7, 0.8], 0xe0b25a],
        ['submandibular-gland', [sx * 3.4, lowY - 1.0, front - 6.2], 1, [1.2, 0.8, 1.6], 0xe6c06e],
        ['sublingual-gland', [sx * 1.6, occ - 2.4, front - 3.4], 0.7, [1, 0.6, 1.7], 0xeed08a]];
      for (const [id, p, r, s, c] of sp) {
        const pos = new THREE.Vector3(cx + p[0], p[1], p[2]);
        blob(id, pos, r, s, c);
        if (sx < 0) at(id, pos, true, [2]);
      }
    }
    const cric = firstMesh(bodyRoot.getObjectByName('Cricoid_cartilage'));
    const cc = cric ? new THREE.Box3().setFromObject(cric).getCenter(new THREE.Vector3()) : new THREE.Vector3(cx, 4, 3);
    const phPts = [new THREE.Vector3(cx, occ - 0.5, front - 9.2), new THREE.Vector3(cx, occ - 3.6, front - 11.8), new THREE.Vector3(cx, cc.y + 0.8, cc.z - 1.4)];
    const ph = tube('pharynx-digestive', phPts, 1.5, 0xc98083, mouthT, { opacity: 0.8 });
    tractT.push(ph);
    at('pharynx-digestive', phPts[1].clone().add(new THREE.Vector3(0, 0, -1.2)), false, [1, 2]);

    // ---- landmarks on the CT organs ----
    const esoV = eso.vs, slices = [];
    const y0 = eso.box.max.y, y1 = eso.box.min.y, N = 9;
    for (let i = 0; i < N; i++) {
      const lo = y0 - ((y0 - y1) * (i + 1)) / N, hi = y0 - ((y0 - y1) * i) / N, s = esoV.filter(p => p.y <= hi && p.y > lo);
      if (s.length) slices.push(mean(s));
    }
    const esoTop = slices[0], esoBot = slices.at(-1);
    const cardia = nearest(sto.vs, esoBot), pylorus = nearest(sto.vs, duo.c), fundus = pick(sto.vs, p => p.y);
    const cardiaIn = cardia.clone().lerp(sto.c, 0.25), pylIn = pylorus.clone().lerp(sto.c, 0.2);
    const sbL = sb.vs.filter(p => p.x > cx && p.y > sb.c.y), sbR = sb.vs.filter(p => p.x < cx && p.y < sb.c.y);
    const jej = mean(sbL.length ? sbL : sb.vs), ile = mean(sbR.length ? sbR : sb.vs);
    const cv = col_.vs, cR = cv.filter(p => p.x < cx - 3), cL = cv.filter(p => p.x > cx + 3), cM = cv.filter(p => Math.abs(p.x - cx) < 8);
    const caecum = pick(cR.length ? cR : cv, p => -p.y), hep = pick(cR.length ? cR : cv, p => p.y), spl = pick(cL.length ? cL : cv, p => p.y);
    const sigLow = pick(cL.length ? cL : cv, p => -p.y), rectum = pick(cM.length ? cM : cv, p => -p.y);
    const trans = nearest(cv, new THREE.Vector3(cx, Math.min(hep.y, spl.y) - 3, col_.c.z));

    // appendix (procedural), bile duct (gall-bladder neck → duodenum)
    tube('appendix', [caecum.clone().add(new THREE.Vector3(0.6, -0.4, 0)), caecum.clone().add(new THREE.Vector3(1.8, -1.8, 0.6)), caecum.clone().add(new THREE.Vector3(3.2, -2.6, 1.3)),
      caecum.clone().add(new THREE.Vector3(3.8, -4.4, 1.5))], 0.38, 0xd9a58a, tractT);
    const neck = nearest(gb.vs, duo.c), dEnd = nearest(duo.vs, neck);
    tube('bile-duct', [neck, neck.clone().lerp(dEnd, 0.5).add(new THREE.Vector3(0, 0, 0.8)), dEnd], 0.4, 0x3f8f45, tractT);

    // ---- food-path segments ----
    const SI = Array.from({ length: 9 }, (_, i) => jej.clone().lerp(ile, i / 8).add(new THREE.Vector3((i % 2 ? 1 : -1) * 3, (i % 2 ? -1 : 1) * 1.5, 0)));
    const mid = (a, b) => nearest(cv, a.clone().lerp(b, 0.5));
    const list = [['pharynx', [...phPts, esoTop], 3], ['oesophagus', slices, 5], ['stomach', [esoBot, cardiaIn, sto.c, pylIn], 7],
      ['small intestine', [pylIn, duo.c, ...SI], 9], ['large intestine', [ile, caecum, mid(caecum, hep), hep, trans, spl, mid(spl, sigLow), sigLow, rectum], 8]];
    list.forEach(([name, pts, dur], i) => segs.push({ name, curve: curveOf(pts), dur, col: SEG_COL[i] }));
    total = segs.reduce((s, e) => s + e.dur, 0);
    food = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false }), TRAIL);
    food.frustumCulled = false;
    food.renderOrder = 10;
    for (let i = 0; i < TRAIL; i++) food.setColorAt(i, col.setHex(SEG_COL[0]));
    tract.add(food);

    // ---- labels (patient's right = screen left) ----
    const side = (id, p, levels) => at(id, p, p.x < cx, levels);
    at('digestive-system', new THREE.Vector3(cx + 4, (sto.c.y + sb.c.y) / 2, sb.c.z + 2), false, [0]); // on the abdomen, not out at the arm
    at('oesophagus', slices[Math.floor(slices.length * 0.4)], false);
    side('stomach', sto.c);
    at('cardiac-stomach', cardia, false); at('fundic-stomach', fundus, false); at('pyloric-stomach', pylorus, true);
    side('liver', liv.c.clone().add(new THREE.Vector3(-3, 1, 0)));
    side('gall-bladder', gb.c); side('bile-duct', neck.clone().lerp(dEnd, 0.5));
    side('pancreas-digestive', pan.c); side('duodenum', duo.c);
    side('small-intestine', sb.c); at('jejunum', jej, false); at('ileum', ile, true);
    side('large-intestine', trans);
    at('caecum', caecum, true); at('appendix', caecum.clone().add(new THREE.Vector3(3.8, -4.4, 1.5)), false); at('rectum', rectum, false);
    for (const id of ['oesophagus', 'stomach', 'liver', 'duodenum', 'small-intestine', 'large-intestine', 'gall-bladder', 'pancreas-digestive'])
      console.assert(parts[id]?.length, 'digestive: no mesh for', id);
  }

  // ---- level 3: intestinal villus inset (local coords, magnified ×100) ----
  const rnd = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(11);
  const R = 5.5, H = 14; // villus radius, height of the cylinder part
  const shellMat = mat(0xf0a8a0, { opacity: 0.34, depthWrite: false });
  const shell = reg('villus', new THREE.Mesh(new THREE.CapsuleGeometry(R, 26, 10, 28), shellMat), inset, insetT);
  shell.position.y = 1;
  shell.renderOrder = 2;
  const ghostMat = mat(0xf0c6bf, { opacity: 0.22, depthWrite: false });
  for (const sx of [-24, 24]) { const g = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.85, 20, 8, 20), ghostMat); g.position.set(sx, -3, -2); inset.add(g); }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(66, 6, 26), mat(0xd98c8c, { opacity: 0.8 }));
  floor.position.set(0, -19, 0);
  inset.add(floor);
  const lac = reg('lacteal', new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 24, 8, 16), mat(0xf2d27a, { opacity: 0.9 })), inset, insetT);
  lac.position.y = -1.5;
  const capPts = (sx, z) => [[sx * 3.4, -15, z], [sx * 3.5, -4, z], [sx * 3.4, 8, z], [sx * 2.4, 14, z]].map(a => new THREE.Vector3(...a));
  const capA = new THREE.CatmullRomCurve3([...capPts(1, 1.2), new THREE.Vector3(0, 17, 2), ...capPts(-1, 1.2).reverse()]);
  const capV = reg('villus-capillary', new THREE.Mesh(new THREE.TubeGeometry(capA, 60, 0.85, 12), mat(0xc0392b, { opacity: 0.85 })), inset, insetT);
  const capIn = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(-1, 1.2)), 24, 0.88, 12), mat(0x3b5e96, { opacity: 0.9 }));
  inset.add(capIn);
  parts['villus-capillary'].push(capIn);
  capIn.userData.id = 'villus-capillary';
  capIn.userData.baseEmissive = 0;
  insetT.push(capIn);
  // microvilli: brush border on the cylinder part and the dome
  const MV = 420, mv = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 6), mat(0xc96f68, { opacity: 0.95 }), MV);
  {
    const d = new THREE.Object3D(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < MV; i++) {
      const th = rnd() * Math.PI * 2, y = -12 + rnd() * (H + R + 12);
      if (y <= H) n.set(Math.cos(th), 0, Math.sin(th));
      else { const s = y - H, r = Math.sqrt(Math.max(R * R - s * s, 0)); n.set(r * Math.cos(th), s, r * Math.sin(th)).normalize(); }
      const base = y <= H ? new THREE.Vector3(R * n.x, y, R * n.z) : new THREE.Vector3(R * n.x, H + R * n.y, R * n.z);
      d.position.copy(base.addScaledVector(n, 0.7)).y += shell.position.y;
      d.quaternion.setFromUnitVectors(up, n);
      d.updateMatrix();
      mv.setMatrixAt(i, d.matrix);
    }
  }
  reg('microvilli', mv, inset, insetT);
  for (const [th, y] of [[0.5, 10], [2.2, 4], [3.6, -2], [5.0, -8], [1.3, -6]]) {
    const g = reg('goblet-cells', new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), mat(0x6f8fd9)), inset, insetT);
    g.scale.set(0.9, 1.5, 0.9);
    g.position.set((R - 0.1) * Math.cos(th), y, (R - 0.1) * Math.sin(th));
  }
  at('villus', new THREE.Vector3(-R - 0.5, 14, 0), true, [3]);
  at('microvilli', new THREE.Vector3(R + 1.2, 8, 2), false, [3]);
  at('lacteal', new THREE.Vector3(0.6, 6, 1.4), false, [3]);
  at('villus-capillary', new THREE.Vector3(-3.5, -8, 2), true, [3]);
  at('goblet-cells', new THREE.Vector3(R * Math.cos(5.0), -8, R * Math.sin(5.0)), false, [3]);
  for (const a of Object.values(anchors)) for (const e of a) if (e.levels?.includes(3)) e.pos.add(VILLUS_C); // inset anchors are local
  notes.push({ text: 'Intestinal villus · magnified ×100 · schematic', pos: new THREE.Vector3(0, 25, 0).add(VILLUS_C), levels: [3], cls: 'wide' },
    { text: 'Lumen (digested food)', pos: new THREE.Vector3(18, 12, 0).add(VILLUS_C), levels: [3], cls: 'wide' },
    { text: 'Mucosa', pos: new THREE.Vector3(-22, -19, 0).add(VILLUS_C), levels: [3], cls: '' });
  // nutrients (glucose, amino acids → capillary) and fat droplets (→ lacteal)
  const NUT = 22, FAT = 9;
  const mk = (n, color, r) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color }), n); m.frustumCulled = false; inset.add(m); return m; };
  const nut = mk(NUT, 0x1fb5a8, 0.55), fat = mk(FAT, 0xf2a000, 0.8);
  const pa = Array.from({ length: NUT + FAT }, () => ({ a: rnd() * Math.PI * 2, y: -8 + rnd() * 20, r: 9 + rnd() * 5, off: rnd() }));
  const p3 = new THREE.Vector3(), dm = new THREE.Object3D();
  function villusStep() {
    pa.forEach((q, i) => {
      const isFat = i >= NUT, f = (clock * 0.11 + q.off) % 1, ca = Math.cos(q.a), sa = Math.sin(q.a);
      const s0 = new THREE.Vector3(q.r * ca, q.y, q.r * sa), s1 = new THREE.Vector3((R + 0.3) * ca, q.y, (R + 0.3) * sa);
      const e = isFat ? new THREE.Vector3(0, Math.min(q.y, 12), 0) : new THREE.Vector3(Math.sign(ca || 1) * 3.4, q.y, 1.2);
      if (f < 0.4) p3.lerpVectors(s0, s1, f / 0.4);
      else if (f < 0.6) p3.lerpVectors(s1, e, (f - 0.4) / 0.2);
      else p3.set(e.x, THREE.MathUtils.lerp(e.y, -14, (f - 0.6) / 0.4), e.z);
      dm.position.copy(p3);
      dm.updateMatrix();
      (isFat ? fat : nut).setMatrixAt(isFat ? i - NUT : i, dm.matrix);
    });
    nut.instanceMatrix.needsUpdate = fat.instanceMatrix.needsUpdate = true;
  }

  let lastKey = '';
  function setDisplayState({ organ, level }) {
    const on = organ === 'digestive';
    tract.visible = on && level < 3;
    mouth.visible = on && level === 2;
    inset.visible = on && level === 3;
    const key = `${on}|${level}`;
    if (key === lastKey) return;
    lastKey = key;
    const solid = on && level === 2;
    for (const o of teeth) o.visible = !solid; // swap the ghost bone teeth for the solid copies in the mouth group
    for (const [id, ms] of Object.entries(parts)) for (const m of ms) if (m.parent === tract && m !== food) m.material.opacity = id === 'liver' ? (level === 0 ? 0.4 : 0.5) : level === 0 ? 0.5 : 0.92;
  }

  function update(dt, { on, active, level }) {
    if (!active) return { text: '' };
    clock += on ? dt : 0;
    food && (food.visible = level === 1);
    if (food?.visible) {
      let seg = 0;
      for (let i = 0; i < TRAIL; i++) {
        const k = posAt(clock - i * 0.5, p3);
        if (!i) seg = k;
        dummy.position.copy(p3);
        dummy.scale.setScalar(1.05 - i * 0.1);
        dummy.updateMatrix();
        food.setMatrixAt(i, dummy.matrix);
        food.setColorAt(i, col.setHex(segs[k].col));
      }
      food.instanceMatrix.needsUpdate = food.instanceColor.needsUpdate = true;
      food.userData.seg = seg;
    }
    if (level === 3) villusStep();
    return {
      text: level === 0 ? 'Alimentary canal ~8–9 m · tap the digestive system'
        : level === 1 ? `Food path · bolus in the ${segs[food?.userData.seg ?? 0]?.name ?? ''}${on ? '' : ' (paused)'}`
        : level === 2 ? 'Dental formula 2123/2123 = 32 teeth · tap a tooth, the tongue or a salivary gland'
        : 'Glucose + amino acids → capillaries · fats → lacteal (lymph)',
    };
  }

  return { group, parts, targetsAt, anchors, notes, mouthView, build, update, setDisplayState };
}
