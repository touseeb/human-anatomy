import * as THREE from 'three';

// Level 3 of the bones organ: a magnified skeletal muscle fibre (top) and one sarcomere (bottom) whose
// thin filaments slide over the thick ones. 1 unit here ≈ 0.0625 µm in the sarcomere (16 units = 1 µm).
export const MUSCLE_C = new THREE.Vector3(-80, -100, 0);

const U = 16, THICK_HALF = 0.8 * U, THIN = 1.0 * U, L_REST = 2.5 * U, L_CONTRACT = 2.0 * U; // NCERT: A band stays 1.6 µm
const ROWS = { thick: [-9, -6, -3], thin: [-10.5, -7.5, -4.5, -1.5] }, FIBRE_Y = 22, CYCLE = 10;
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
  const aBand = slab('a-band', bandMat.a, -2.6), iL = slab('i-band', bandMat.i, -2.6), iR = slab('i-band', bandMat.i, -2.6), hZone = slab('h-zone', bandMat.h, -2.2);
  aBand.scale.x = 2 * THICK_HALF;

  const zMat = mat(0x3d3a45), zL = reg('z-line', new THREE.Mesh(new THREE.BoxGeometry(0.8, 15, 3.4), zMat)), zR = reg('z-line', new THREE.Mesh(new THREE.BoxGeometry(0.8, 15, 3.4), zMat));
  zL.position.y = zR.position.y = cy;
  const mLine = reg('m-line', new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.5, 2.4), mat(0x8a6d3b)));
  mLine.position.set(0, cy, 0);

  const myoMat = mat(0xc4453a), actMat = mat(0x4e7fc4), thinL = [], thinR = [];
  for (const y of ROWS.thick) { const r = reg('myosin', rod(0.8, 2 * THICK_HALF, myoMat)); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0); }
  for (const y of ROWS.thin) for (const arr of [thinL, thinR]) { const r = reg('actin', rod(0.36, THIN, actMat)); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0); arr.push(r); }

  // myosin heads (cross bridges): 3 rows × 2 directions × 2 halves × 7
  const XS = Array.from({ length: 7 }, (_, k) => 1.6 + 1.8 * k), heads = [];
  for (const y of ROWS.thick) for (const dir of [1, -1]) for (const half of [1, -1]) for (const x of XS) heads.push({ x: x * half, y, dir, half });
  const bridges = reg('cross-bridges', new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.6, 6), mat(0xf59a23, 1, { emissive: 0x000000 }), heads.length));
  bridges.frustumCulled = false;
  const hm = new THREE.Matrix4(), hq = new THREE.Quaternion(), hp = new THREE.Vector3(), hs = new THREE.Vector3(1, 1, 1), ax = new THREE.Vector3(0, 0, 1);

  // Ca²⁺ ions around the thin filaments
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const caPos = Array.from({ length: 40 }, () => [(rnd() - 0.5) * 36, cy - 6.5 + rnd() * 9, 1.4 + rnd()]);
  const ca = reg('calcium', new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), mat(0xf2d02f, 1, { emissive: 0x6b5a00 }), caPos.length));
  ca.frustumCulled = false;
  parts.calcium[0].userData.baseEmissive = 0x6b5a00;

  // ---- labels ----
  at('muscle-fibre', 33, FIBRE_Y); at('sarcolemma', -22, 29.4, true); at('nucleus', 8.5, 27.4); at('myofibril', -30, FIBRE_Y - 1, true); at('sarcoplasm', 12, 16.8);
  at('z-line', -18, 3.4, true); at('z-line', 18, 3.4); at('h-zone', -1.5, 3.4, true); at('m-line', 1.5, 3.4); at('myosin', 21.5, -9.5);
  at('actin', -11, 6.4, true); at('cross-bridges', 6, 6.4); at('i-band', -17, -14.8, true); at('a-band', 0, -14.8); at('calcium', 22.5, -3);
  at('sarcomere', -25, cy, true); at('sliding-filament', -4, -18.6);
  notes.push({ text: 'Muscle fibre · magnified ×1 000 · schematic', pos: new THREE.Vector3(0, 34.5, 0).add(MUSCLE_C), levels: [3], cls: 'wide' },
    { text: 'One sarcomere · magnified ×60 000 · schematic', pos: new THREE.Vector3(0, -22.2, 0).add(MUSCLE_C), levels: [3], cls: 'wide' });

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
    const iw = L / 2 - THICK_HALF;
    iL.scale.x = iR.scale.x = Math.max(iw, 0.01); iL.position.x = -(THICK_HALF + iw / 2); iR.position.x = THICK_HALF + iw / 2;
    hZone.scale.x = Math.max(L - 2 * THIN, 0.01); // gap between the thin-filament tips
    heads.forEach((h, i) => {
      hq.setFromAxisAngle(ax, h.dir === 1 ? h.half * tilt : Math.PI - h.half * tilt); // tip leans toward the centre (the pull stroke)
      hp.set(h.x, h.y + h.dir * 1.3, 0);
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
