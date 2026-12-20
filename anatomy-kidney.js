import { tissue } from './realism.js';
import { loadBP3D } from './load-bp3d.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { createKidneyInset, KIDNEY_INSET } from './anatomy-kidney-inset.js';
import { createNephron, NEPHRON_C } from './anatomy-nephron.js';

export { KIDNEY_INSET, NEPHRON_C };

/**
 * Real-scale urinary system (1 unit = 1 cm): the real CT kidneys, adrenals and bladder from ct_body.glb (already fitted
 * to the skeleton), plus procedural renal arteries/veins, ureters, urethra and abdominal aorta/IVC segments.
 * Zoom levels: 0 Body · 1 Kidneys + urinary tract · 2 Inside (sectioned kidney inset) · 3 Nephron inset.
 * Call build(ctRoot) once the CT is aligned. Bladder fills and empties (micturition); urine drops run down the ureters.
 */
export function createKidney() {
  const group = new THREE.Group();
  const inset = createKidneyInset(), neph = createNephron();
  group.add(inset.group, neph.group);
  const parts = {}, anchors = {}, notes = [...inset.notes, ...neph.notes];
  const organTargets = [];
  const MID_X = -2.2;
  const add = (src, to) => { for (const [id, arr] of Object.entries(src)) (to[id] ??= []).push(...arr); };
  add(inset.parts, parts); add(neph.parts, parts);
  for (const m of [inset.anchors, neph.anchors]) for (const [id, a] of Object.entries(m)) (anchors[id] ??= []).push(...a);
  const targetsAt = [organTargets, organTargets, inset.targets, neph.targets];

  const organ = new THREE.Group(); // the real-scale part: shown at levels 0 and 1
  group.add(organ);
  let built = false, cond = 'healthy';
  const kidneyMats = [], ctxMeshes = [], detail = []; // detail: ureters, vessels, hila (levels ≥ 1 of the kidney organ only)
  const reg = (id, mesh, parent = organ) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    organTargets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const anchor = (id, p, left = p.x < MID_X, levels = [1]) => (anchors[id] ??= []).push({ pos: p.clone(), left, levels });
  const mat = (color, o = {}) => tissue(color, o);
  const bake = mesh => {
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
  const verts = g => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i));
  const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  // Centre line + radius of a vessel mesh from horizontal slices (the CT aorta / IVC)
  const centreLine = (verts_, y0, y1, step) => {
    const out = [];
    for (let y = y0; y >= y1; y -= step) {
      const s = verts_.filter(p => Math.abs(p.y - y) < 0.7);
      if (s.length < 6) continue;
      const c = s.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(s.length);
      out.push({ c: new THREE.Vector3(c.x, y, c.z), r: median(s.map(p => Math.hypot(p.x - c.x, p.z - c.z))) });
    }
    return out;
  };
  const tubeMesh = (pts, r0, r1, tub = 32, rad = 12) => new THREE.Mesh(buildTaperedTube(pts.map(p => [p.x, p.y, p.z]), u => THREE.MathUtils.lerp(r0, r1, u), tub, rad));

  // ---- state for the animation ----
  let bladderPivot = null, ureters = [], dropsU, urethraCurve, dropsE, stones, time = 0, clock = 0, rightKidney = null;
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3();

  function build(ctRoot) {
    const ct = n => ctRoot.getObjectByName(n);
    const need = ['kidney_left', 'kidney_right', 'urinary_bladder', 'aorta', 'inferior_vena_cava'];
    if (need.some(n => !ct(n))) return console.error('kidney: CT meshes missing', need.filter(n => !ct(n)));

    // kidneys
    const kinfo = {}, sourceTargets = [];
    for (const [name, id, side] of [['kidney_right', 'right-kidney', 'right'], ['kidney_left', 'left-kidney', 'left']]) {
      const g = bake(ct(name)), v = verts(g), box = new THREE.Box3().setFromBufferAttribute(g.attributes.position), c = box.getCenter(new THREE.Vector3());
      const m = mat(0xa5483b, { roughness: 0.5 });
      kidneyMats.push(m);
      const mesh = reg(id, new THREE.Mesh(g, m));
      ctxMeshes.push(mesh);
      kinfo[side] = { v, box, c, mesh };
      sourceTargets.push([side + '-kidney', mesh]);
      if (side === 'right') rightKidney = mesh;
    }
    // adrenals
    for (const side of ['right', 'left']) {
      const mesh = reg('adrenal', new THREE.Mesh(bake(ct(`adrenal_gland_${side}`)), mat(0xe2bb52, { roughness: 0.6 })));
      ctxMeshes.push(mesh);
      kinfo[side].adrenal = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    }
    // abdominal aorta + IVC rebuilt as tubes between the diaphragm and the bifurcation
    const aoV = verts(bake(ct('aorta'))), ivV = verts(bake(ct('inferior_vena_cava')));
    const ao = centreLine(aoV, -9, -27, 1.5), iv = centreLine(ivV, -9, -27, 1.5);
    const mk = (line, id, color) => {
      const m = reg(id, tubeMesh(line.map(s => s.c), median(line.map(s => s.r)), median(line.map(s => s.r)), 40, 16));
      m.material = mat(color, { roughness: 0.4, opacity: 0.9 });
      detail.push(m);
    };
    mk(ao, 'abdominal-aorta', 0xb83530); mk(iv, 'ivc-abd', 0x3b5e96);
    const at = (line, y) => line.reduce((b, s) => (Math.abs(s.c.y - y) < Math.abs(b.c.y - y) ? s : b));

    // hilum = kidney vertex nearest the great vessel at kidney height; vessels, ureters from there
    const bg = bake(ct('urinary_bladder')), bBox = new THREE.Box3().setFromBufferAttribute(bg.attributes.position), bCen = bBox.getCenter(new THREE.Vector3());
    for (const side of ['right', 'left']) {
      const k = kinfo[side], sgn = side === 'left' ? 1 : -1;
      const target = (side === 'left' ? at(ao, k.c.y) : at(iv, k.c.y)).c;
      const H = k.v.filter(p => Math.abs(p.y - k.c.y) < 2.2).reduce((b, p) => (p.distanceToSquared(target) < b.distanceToSquared(target) ? p : b));
      k.H = H;
      const mk2 = (id, pts, r0, r1, color) => {
        const m = reg(id, tubeMesh(pts, r0, r1, 30, 10));
        m.material = mat(color, { roughness: 0.45, opacity: 0.95 });
        detail.push(m);
        if (id === 'ureter') sourceTargets.push([side + '-ureter', m]);
        if (id === 'renal-artery') sourceTargets.push([side + '-renal-artery', m]);
        return m;
      };
      // renal artery (behind) and vein (in front)
      const aSrc = at(ao, H.y + 0.7), vSrc = at(iv, H.y - 0.6);
      const toward = (s, to) => s.c.clone().add(new THREE.Vector3(to.x - s.c.x, 0, to.z - s.c.z).setLength(s.r * 0.8));
      const A = toward(aSrc, H), Vn = toward(vSrc, H);
      const Ha = H.clone().add(new THREE.Vector3(0, 0.5, -0.5)), Hv = H.clone().add(new THREE.Vector3(0, -0.6, 0.7));
      mk2('renal-artery', [A, A.clone().lerp(Ha, 0.5).add(new THREE.Vector3(0, 0.3, -0.5)), Ha], 0.3, 0.26, 0xc0392b);
      mk2('renal-vein', [Vn, Vn.clone().lerp(Hv, 0.5).add(new THREE.Vector3(0, -0.2, 0.5)), Hv], 0.42, 0.36, 0x3b5e96);
      const hil = reg('hilum', new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), mat(0xfff0c0, { opacity: 0.55, depthWrite: false })));
      hil.position.copy(H);
      detail.push(hil);
      // ureter: pelvis exit → down the psoas → bladder base
      const B = bCen.clone().add(new THREE.Vector3(sgn * 3.4, -2.3, -2.6));
      const P0 = H.clone().add(new THREE.Vector3(0, -0.9, -0.7));
      const mid = (t, dx, dz) => P0.clone().lerp(B, t).add(new THREE.Vector3(dx, 0, dz));
      const upts = [P0, mid(0.22, sgn * 0.9, -0.9), mid(0.5, sgn * 1.2, -1.2), mid(0.78, sgn * 0.6, -0.3), B];
      const um = mk2('ureter', upts, 0.3, 0.27, 0xe9cf93);
      const curve = new THREE.CatmullRomCurve3(upts);
      ureters.push(curve);
      k.ureterCurve = curve;
    }
    // bladder: pivot at its base so it can fill and empty
    const pivot = new THREE.Vector3(bCen.x, bBox.min.y, bCen.z);
    bladderPivot = new THREE.Group();
    bladderPivot.position.copy(pivot);
    organ.add(bladderPivot);
    bg.translate(-pivot.x, -pivot.y, -pivot.z);
    const bm = reg('bladder', new THREE.Mesh(bg, mat(0xe7a894, { roughness: 0.55 })), bladderPivot);
    ctxMeshes.push(bm);
    sourceTargets.push(['bladder', bm]);
    // urethra stub from the bladder neck
    const U0 = new THREE.Vector3(bCen.x, bBox.min.y + 0.8, bCen.z + 0.4);
    const upt = [U0, U0.clone().add(new THREE.Vector3(0, -2.3, 0.9)), U0.clone().add(new THREE.Vector3(0, -4.6, 2.6)), U0.clone().add(new THREE.Vector3(0, -6.4, 4.8))];
    urethraCurve = new THREE.CatmullRomCurve3(upt);
    const um2 = reg('urethra', tubeMesh(upt, 0.42, 0.38, 24, 12));
    um2.material = mat(0xe9cf93, { roughness: 0.45 });
    detail.push(um2);
    sourceTargets.push(['urethra', um2]);

    // urine drops: down each ureter (stall behind a stone), out of the urethra when voiding
    const sph = new THREE.SphereGeometry(1, 8, 6);
    dropsU = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color: 0xf2c200 }), 12);
    dropsE = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color: 0xf2c200 }), 8);
    dropsU.frustumCulled = dropsE.frustumCulled = false;
    organ.add(dropsU, dropsE);
    // stones (renal calculi): one in the right ureter, one in the pelvis
    stones = new THREE.Group();
    stones.visible = false;
    const sm = mat(0xcdbb86, { roughness: 0.95, opacity: 1 });
    for (const [pos, r] of [[kinfo.right.ureterCurve.getPointAt(0.34), 0.5], [kinfo.right.H.clone().add(new THREE.Vector3(1.0, -0.6, -0.9)), 0.42]]) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), sm);
      m.position.copy(pos);
      stones.add(m);
    }
    organ.add(stones);

    // ---- label anchors (world) ----
    const L = kinfo.left, R = kinfo.right, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    anchor('kidneys', v3((L.c.x + R.c.x) / 2, L.c.y, 5), false, [0]);
    anchor('right-kidney', v3(R.box.min.x - 0.2, R.c.y + 1.2, R.c.z + 3.8), true);
    anchor('left-kidney', v3(L.box.max.x + 0.2, L.c.y + 1.2, L.c.z + 3.8), false);
    anchor('adrenal', kinfo.right.adrenal.clone().add(v3(-1.0, 1.4, 1)), true);
    anchor('abdominal-aorta', at(ao, -27).c.clone().add(v3(1.6, 0, 1.2)), false);
    anchor('ivc-abd', at(iv, -12).c.clone().add(v3(-1.7, 0, 1.2)), true);
    anchor('renal-artery', L.H.clone().lerp(at(ao, L.H.y).c, 0.5).add(v3(0, 1.8, -1)), false);
    anchor('renal-vein', R.H.clone().lerp(at(iv, R.H.y).c, 0.5).add(v3(0, -1.6, 1)), true);
    anchor('hilum', L.H.clone().add(v3(0.6, -0.4, 1.5)), false);
    anchor('ureter', R.ureterCurve.getPointAt(0.6).add(v3(0, 0, 1)), true);
    anchor('bladder', v3(bCen.x + bBox.getSize(v3(0, 0, 0)).x / 2 + 0.3, bCen.y, bCen.z + 2), false);
    anchor('urethra', upt[2].clone().add(v3(0.4, 0, 1.4)), false);
    // Fit the atlas surfaces to the existing CT landmarks, retaining the
    // original animation pivots and selectable meshes.
    loadBP3D('./assets/kidneys-bp3d.glb').then(records => {
      for (const [name, mesh] of sourceTargets) {
        const source = records.find(r => r.name === name)?.geometry;
        if (!source) continue;
        mesh.geometry.computeBoundingBox();
        const dst = mesh.geometry.boundingBox, src = source.boundingBox;
        const size = dst.getSize(new THREE.Vector3()), ss = src.getSize(new THREE.Vector3());
        const g = source.clone().translate(-src.min.x, -src.min.y, -src.min.z)
          .scale(size.x / ss.x, size.y / ss.y, size.z / ss.z)
          .translate(dst.min.x, dst.min.y, dst.min.z);
        mesh.geometry = g;
      }
    }).catch(e => console.warn('Using CT and sculpted urinary structures', e));
    built = true;
  }

  // ---- animation: urine drops, bladder cycle (fill 22 s → void 5 s) ----
  const FILL = 22, VOID = 5;
  let voiding = false, fill = 0;
  function update(dt, { on, active }) {
    if (on) { time += dt; clock = (clock + dt) % (FILL + VOID); }
    if (active) {
      inset.update(dt, on, active);
      neph.update(dt, on);
    }
    if (!built) return { text: '', fill: 0 };
    voiding = clock > FILL;
    fill = voiding ? 1 - (clock - FILL) / VOID : clock / FILL;
    const s = THREE.MathUtils.lerp(0.74, 1.12, fill);
    bladderPivot.scale.set(s, s * (0.92 + 0.12 * fill), s);
    const calculi = cond === 'calculi';
    let i = 0;
    ureters.forEach((c, ci) => {
      for (let j = 0; j < 6; j++, i++) {
        let u = (time * 0.22 + j / 6 + ci * 0.17) % 1;
        if (calculi && ci === 0) u = Math.min(u, 0.3 + 0.012 * j); // right ureter blocked: drops pile up above the stone
        c.getPointAt(u, tmp);
        dummy.position.copy(tmp);
        dummy.scale.setScalar(0.2);
        dummy.updateMatrix();
        dropsU.setMatrixAt(i, dummy.matrix);
      }
    });
    dropsU.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < dropsE.count; k++) {
      const u = voiding ? ((clock - FILL) * 0.9 + k / dropsE.count) % 1 : 0;
      urethraCurve.getPointAt(u, tmp);
      dummy.position.copy(tmp);
      dummy.scale.setScalar(voiding ? 0.24 : 0);
      dummy.updateMatrix();
      dropsE.setMatrixAt(k, dummy.matrix);
    }
    dropsE.instanceMatrix.needsUpdate = true;
    const pct = Math.round(fill * 100);
    return { text: voiding ? 'Micturition · bladder contracts, urethral sphincter relaxes' : `Urine 1–1.5 L/day · ureters push drops by peristalsis · bladder ${pct} % full`, fill };
  }

  function setCondition(c) {
    cond = c;
    inset.setCondition(c);
    neph.setCondition(c);
    if (rightKidney) rightKidney.scale.setScalar(c === 'calculi' ? 1.05 : 1);
  }

  function setDisplayState({ organ: o, level, farT }) {
    const mine = o === 'kidney';
    organ.visible = mine ? level <= 1 : farT > 0.01;
    for (const m of ctxMeshes) {
      m.material.opacity = mine ? (level === 0 ? 0.92 : 1) : 0.16 * farT;
      m.material.depthWrite = mine;
    }
    for (const m of detail) m.visible = mine && level === 1;
    if (stones) stones.visible = mine && level === 1 && cond === 'calculi';
    if (dropsU) dropsU.visible = dropsE.visible = mine && level === 1;
    inset.group.visible = mine && level === 2;
    neph.group.visible = mine && level === 3;
  }

  return { group, parts, targetsAt, anchors, notes, build, update, setCondition, setDisplayState, insetCenter: KIDNEY_INSET, nephronCenter: NEPHRON_C };
}
