import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';

// Level 3 of the bones organ: a magnified skeletal muscle fibre (top) and one sarcomere (bottom) whose
// thin filaments slide over the thick ones. 1 unit here ≈ 0.0625 µm in the sarcomere (16 units = 1 µm).
export const MUSCLE_C = new THREE.Vector3(-80, -100, 0);

const U = 16, THICK_HALF = 0.8 * U, THIN = 1.0 * U, L_REST = 2.5 * U, L_CONTRACT = 2.0 * U; // NCERT: A band stays 1.6 µm
const ROWS = { thick: [-9, -6, -3], thin: [-10.5, -7.5, -4.5, -1.5] }, D = 3 / Math.sqrt(3), FIBRE_Y = 22, CYCLE = 10;
const sm = THREE.MathUtils.smoothstep;

export function createMuscle() {
  const group = new THREE.Group();
  group.position.copy(MUSCLE_C);
  const parts = {}, targets = [], anchors = {}, notes = [];
  const mat = (color, opacity = 1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: opacity < 1, opacity, ...extra });
  const reg = (id, mesh) => {
    mesh.userData.id = id;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    group.add(mesh);
    return mesh;
  };
  const at = (id, x, y, left = false) => (anchors[id] ??= []).push({ pos: new THREE.Vector3(x, y, 0).add(MUSCLE_C), left, levels: [3] });

  // ---- fibre (cut open at the front) ----
  const R = 7, LEN = 64, cut = { thetaStart: 0.25 * Math.PI, thetaLength: 1.5 * Math.PI }; // closed shell at the back, opening faces +z
  const along = m => { m.rotation.z = Math.PI / 2; m.position.y = FIBRE_Y; return m; };
  const shell = (r, id, m) => reg(id, along(new THREE.Mesh(new THREE.CylinderGeometry(r, r, LEN, 48, 1, true, cut.thetaStart, cut.thetaLength), m)));
  const sarcolemma = shell(R, 'sarcolemma', mat(0xd9a07f, 0.42, { side: THREE.DoubleSide, depthWrite: false }));
  parts['muscle-fibre'] = [sarcolemma];
  shell(R - 0.5, 'sarcoplasm', mat(0xf0b9ad, 0.5, { side: THREE.DoubleSide, depthWrite: false }));

  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f3dcd6'; g.fillRect(0, 0, 8, 64); // I band
  g.fillStyle = '#b8554a'; g.fillRect(0, 14, 8, 36); // A band
  g.fillStyle = '#d98f84'; g.fillRect(0, 30, 8, 4); // H zone
  g.fillStyle = '#3a2a28'; g.fillRect(0, 0, 8, 2); // Z line
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, LEN / (L_REST / 6)); // one stripe set per sarcomere (display scale)
  const fibrilMat = mat(0xffffff, 1);
  fibrilMat.map = tex;
  [[0, 0], ...Array.from({ length: 6 }, (_, i) => [3.3 * Math.sin((i * Math.PI) / 3), 3.3 * Math.cos((i * Math.PI) / 3)])].forEach(([y, z]) => {
    const f = along(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, LEN - 1, 14), fibrilMat));
    f.position.y = FIBRE_Y + y; f.position.z = z;
    reg('myofibril', f);
  });
  // A fascicle cross-section and its connective-tissue coverings.
  const fasc = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.25, 10, 48), mat(0xe4c6a4));
  fasc.position.set(-38, FIBRE_Y, 0); reg('perimysium', fasc);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI / 3, r = i === 6 ? 0 : 2.25;
    const x = -38 + r * Math.cos(a), y = FIBRE_Y + r * Math.sin(a);
    const fibre = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12).scale(1, 1, 0.55), mat(0xc46c61));
    fibre.position.set(x, y, 0); reg('muscle-fibre', fibre);
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.065, 8, 24), mat(0xe8cfb4));
    wrap.position.set(x, y, 0); reg('endomysium', wrap);
  }
  const tube = (pts, r) => buildTaperedTube(pts, () => r, Math.max(16, pts.length * 2), 7);
  const sr = [], ttubes = [];
  const fibrils = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [3.3 * Math.sin(i * Math.PI / 3), 3.3 * Math.cos(i * Math.PI / 3)])];
  for (const [y, z] of fibrils) {
    for (const phase of [0, Math.PI]) {
      const pts = Array.from({ length: 65 }, (_, i) => {
        const x = -30 + 60 * i / 64, t = i / 64 * Math.PI * 12 + phase;
        return [x, FIBRE_Y + y + 1.27 * Math.sin(t), z + 1.27 * Math.cos(t)];
      });
      sr.push(tube(pts, 0.075));
    }
    for (const x of [-20, 0, 20]) {
      const pts = Array.from({ length: 17 }, (_, i) => {
        const a = i / 16 * Math.PI * 2;
        return [x, FIBRE_Y + y + 1.4 * Math.sin(a), z + 1.4 * Math.cos(a)];
      });
      ttubes.push(tube(pts, 0.11));
    }
  }
  reg('sarcoplasmic-reticulum', new THREE.Mesh(mergeGeometries(sr), mat(0x79a9a0)));
  reg('t-tubule', new THREE.Mesh(mergeGeometries(ttubes), mat(0x8d9ec5)));
  const mitochondria = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), mat(0xc18347), 18);
  const mi = new THREE.Matrix4();
  for (let i = 0; i < 18; i++) {
    const x = -27 + (i % 9) * 6.5, y = FIBRE_Y + (i < 9 ? 1.65 : -1.65);
    mi.makeScale(1.25, 0.32, 0.38); mi.setPosition(x, y, 2.3); mitochondria.setMatrixAt(i, mi);
  }
  reg('mitochondria', mitochondria);

  const nucMat = mat(0x4b3f8f, 0.95);
  [[-22, 0.8], [-8, 1.15], [7, 0.7], [21, 1.0]].forEach(([x, a]) => {
    const th = Math.PI - a, n = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), nucMat);
    n.scale.set(2.8, 1.2, 0.8);
    n.position.set(x, FIBRE_Y + 5.6 * Math.sin(th), 5.6 * Math.cos(th));
    n.lookAt(x, FIBRE_Y, 0); // flat side faces the sarcolemma
    reg('nucleus', n);
  });

  // ---- sarcomere ----
  const cy = -6, rod = (r, len, m) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m);
  const bandMat = { a: mat(0xf0a050, 0.26, { depthWrite: false }), i: mat(0x7fb2e8, 0.28, { depthWrite: false }), h: mat(0xe85d75, 0.45, { depthWrite: false }) };
  const slab = (id, m, z) => { const s = reg(id, new THREE.Mesh(new THREE.BoxGeometry(1, 15.5, 0.4), m)); s.position.set(0, cy, z); return s; };
  const aBand = slab('a-band', bandMat.a, -5.4), iL = slab('i-band', bandMat.i, -5.4), iR = slab('i-band', bandMat.i, -5.4), hZone = slab('h-zone', bandMat.h, -5);
  aBand.scale.x = 2 * THICK_HALF;

  const zMat = mat(0x3d3a45), zL = reg('z-line', new THREE.Mesh(new THREE.BoxGeometry(0.8, 15, 3.4), zMat)), zR = reg('z-line', new THREE.Mesh(new THREE.BoxGeometry(0.8, 15, 3.4), zMat));
  for (const z of [zL, zR]) { z.position.set(0, cy, -1.6); z.scale.z = 1.8; }
  const mLine = reg('m-line', new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.5, 2.4), mat(0x8a6d3b)));
  mLine.position.set(0, cy, -1.2); mLine.scale.z = 2;

  const myoMat = mat(0xc4453a), actMat = mat(0x4e7fc4), thinL = [], thinR = [];
  // Honeycomb packing: a second row of thick filaments sits behind the gaps of the front one, and six thin ones surround each thick one
  const thick = [...ROWS.thick.map(y => [y, 0]), ...[-7.5, -4.5].map(y => [y, -1.5 * D])];
  const thin = [...ROWS.thin.map(y => [y, -D / 2]), ...ROWS.thick.flatMap(y => [[y, -D], [y, -2 * D]]), ...[-7.5, -4.5].map(y => [y, -2.5 * D])];
  for (const [y, z] of thick) { const r = reg('myosin', rod(0.8, 2 * THICK_HALF, myoMat)); r.rotation.z = Math.PI / 2; r.position.set(0, y, z); }
  const strands = [0, Math.PI].map(phase => tube(Array.from({ length: 33 }, (_, i) => {
    const t = i / 32 * Math.PI * 5 + phase;
    return [0.2 * Math.cos(t), (i / 32 - 0.5) * THIN, 0.2 * Math.sin(t)];
  }), 0.16));
  const actinGeo = mergeGeometries(strands);
  for (const [y, z] of thin) for (const arr of [thinL, thinR]) { const r = reg('actin', new THREE.Mesh(actinGeo, actMat)); r.rotation.z = Math.PI / 2; r.position.set(0, y, z); arr.push(r); }
  // Regulatory proteins travel with each thin filament. Their small rotation
  // illustrates the exposure of the myosin-binding sites after calcium binds.
  const regulatorGeo = mergeGeometries([0, Math.PI].map(phase => tube(Array.from({ length: 41 }, (_, i) => {
    const t = i / 40 * Math.PI * 4 + phase;
    return [0.39 * Math.cos(t), (i / 40 - 0.5) * THIN, 0.39 * Math.sin(t)];
  }), 0.075)));
  const troponinGeo = mergeGeometries(Array.from({ length: 8 }, (_, i) => {
    const t = i / 8 * Math.PI * 4;
    return new THREE.SphereGeometry(1, 10, 8).scale(0.23, 0.32, 0.23)
      .translate(0.41 * Math.cos(t), (i / 8 - 0.5) * THIN, 0.41 * Math.sin(t));
  }));
  const regulators = [];
  for (const r of [...thinL, ...thinR].filter(r => r.position.z > -D)) { // the front ones; the rest are hidden behind
    const band = reg('tropomyosin', new THREE.Mesh(regulatorGeo, mat(0x754b9c)));
    const bead = reg('troponin', new THREE.Mesh(troponinGeo, mat(0xe3bd55)));
    r.add(band, bead);
    regulators.push(band, bead);
  }

  // myosin heads (cross bridges): 3 rows × 2 directions × 2 halves × 7
  const XS = Array.from({ length: 7 }, (_, k) => 1.6 + 1.8 * k), heads = [];
  for (const y of ROWS.thick) for (const dir of [1, -1]) for (const half of [1, -1]) for (const x of XS) heads.push({ x: x * half, y, dir, half });
  const headGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.13, 0.19, 1.2, 10).rotateZ(-0.2),
    new THREE.SphereGeometry(1, 12, 8).scale(0.34, 0.48, 0.3).translate(0.17, 0.48, 0),
  ]);
  const bridges = reg('cross-bridges', new THREE.InstancedMesh(headGeo, mat(0xf59a23, 1, { emissive: 0x000000 }), heads.length));
  bridges.frustumCulled = false;
  const hm = new THREE.Matrix4(), hq = new THREE.Quaternion(), hp = new THREE.Vector3(), hs = new THREE.Vector3(1, 1, 1), ax = new THREE.Vector3(0, 0, 1);

  // Ca²⁺ ions around the thin filaments
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const caPos = Array.from({ length: 40 }, () => [(rnd() - 0.5) * 36, cy - 6.5 + rnd() * 9, 1.4 + rnd()]);
  const ca = reg('calcium', new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), mat(0xf2d02f, 1, { emissive: 0x6b5a00 }), caPos.length));
  ca.frustumCulled = false;
  parts.calcium[0].userData.baseEmissive = 0x6b5a00;

  // ---- labels ----
  at('perimysium', -40, 27, true); at('endomysium', -35, 18, true);
  at('sarcoplasmic-reticulum', -12, 25, true); at('t-tubule', 20, 24);
  at('mitochondria', 8, 19);
  at('muscle-fibre', 33, FIBRE_Y); at('sarcolemma', -22, 29.4, true); at('nucleus', 8.5, 27.4); at('myofibril', -30, FIBRE_Y - 1, true); at('sarcoplasm', 12, 16.8);
  at('z-line', -18, 3.4, true); at('z-line', 18, 3.4); at('h-zone', -1.5, 3.4, true); at('m-line', 1.5, 3.4); at('myosin', 21.5, -9.5);
  at('actin', -11, 6.4, true); at('cross-bridges', 6, 6.4); at('i-band', -17, -14.8, true); at('a-band', 0, -14.8); at('calcium', 22.5, -3);
  at('troponin', -9, -12.7, true); at('tropomyosin', 10, -12.7);
  at('sarcomere', -25, cy, true); at('sliding-filament', -4, -18.6);
  notes.push({ text: 'Muscle fibre · magnified ×2 000, model', pos: new THREE.Vector3(0, 34.5, 0).add(MUSCLE_C), levels: [3], cls: 'cap' },
    { text: 'One sarcomere · magnified ×160 000, model', pos: new THREE.Vector3(0, -22.2, 0).add(MUSCLE_C), levels: [3], cls: 'cap' });

  // ---- animation ----
  let tt = 0, text = '';
  function update(dt, { on = true, active = false } = {}) {
    group.visible = active;
    if (!active) return { text };
    if (on) tt = (tt + dt) % CYCLE;
    const caT = sm(tt, 2, 3) * (1 - sm(tt, 8, 9.5)), L = L_REST - (L_REST - L_CONTRACT) * (sm(tt, 3, 6) - sm(tt, 7.5, 9.5));
    const pulling = tt > 3 && tt < 6, tilt = pulling ? 0.1 + 0.5 * (0.5 + 0.5 * Math.sin(tt * Math.PI * 5)) : tt >= 6 && tt < 7.5 ? 0.12 : 0.05;
    zL.position.x = -L / 2; zR.position.x = L / 2;
    thinL.forEach(r => (r.position.x = -L / 2 + THIN / 2)); thinR.forEach(r => (r.position.x = L / 2 - THIN / 2));
    regulators.forEach(r => { r.rotation.y = caT * 0.65; });
    const iw = L / 2 - THICK_HALF;
    iL.scale.x = iR.scale.x = Math.max(iw, 0.01); iL.position.x = -(THICK_HALF + iw / 2); iR.position.x = THICK_HALF + iw / 2;
    hZone.scale.x = Math.max(L - 2 * THIN, 0.01); // gap between the thin-filament tips
    heads.forEach((h, i) => {
      hq.setFromAxisAngle(ax, h.dir === 1 ? h.half * tilt : Math.PI - h.half * tilt); // tip leans toward the centre (the pull stroke)
      hp.set(h.x, h.y + h.dir * 1.2, -0.45);
      bridges.setMatrixAt(i, hm.compose(hp, hq, hs));
    });
    bridges.instanceMatrix.needsUpdate = true;
    caPos.forEach(([x, y, z], i) => {
      hp.set(x, y + Math.sin(tt * 2 + i) * 0.25, z);
      ca.setMatrixAt(i, hm.compose(hp, hq.identity(), hs.setScalar(Math.max(caT, 0.001))));
    });
    hs.set(1, 1, 1);
    ca.instanceMatrix.needsUpdate = true;
    text = tt < 2 ? 'Relaxed · Ca²⁺ stored in the sarcoplasmic reticulum'
      : tt < 3 ? 'Nerve signal → Ca²⁺ released, binds troponin on actin'
      : tt < 6 ? 'Myosin heads pull actin inwards · Z lines approach, I band + H zone shrink'
      : tt < 7.5 ? 'Contracted · A band keeps its length'
      : tt < 9.5 ? 'Ca²⁺ pumped back · cross bridges release · muscle relaxes' : 'Relaxed';
    return { text };
  }

  return { group, parts, targets, anchors, notes, update };
}
