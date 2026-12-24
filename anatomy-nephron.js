import * as THREE from 'three';
import { buildTaperedTube } from './geom-helpers.js';

/**
 * Magnified (schematic) nephron inset beside the body. Two nephrons share one collecting duct:
 * a juxtamedullary nephron (long loop of Henle + vasa recta, left) and a cortical nephron (short loop, right,
 * drawn smaller). Shows Malpighian body, afferent/efferent arterioles, PCT, loop of Henle, DCT, JG apparatus,
 * collecting duct, peritubular capillaries, the cortex-to-medulla osmolarity gradient, and animates
 * filtration, reabsorption, secretion and urine flow. Local frame: x right, y up, z towards the viewer.
 */
export const NEPHRON_C = new THREE.Vector3(-72, -48, 0);
const SHIFT = new THREE.Vector3(-5.5, 5, 0); // centres the drawing (x −33…44, y −36…26) on NEPHRON_C
const CD_X = 18;

export function createNephron() {
  const group = new THREE.Group();
  group.position.copy(NEPHRON_C).add(SHIFT);
  const parts = {}, targets = [], anchors = {}, notes = [];
  const W = (x, y, z = 2.2) => new THREE.Vector3(x, y, z).add(group.position);
  const anchor = (id, x, y, left = false) => (anchors[id] ??= []).push({ pos: W(x, y), left, levels: [3] });
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...o });
  const reg = (id, mesh) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    group.add(mesh);
    return mesh;
  };
  const tube = (id, pts, r, m, tub = 40) => reg(id, new THREE.Mesh(buildTaperedTube(pts, u => r * (1 + 0.055 * Math.sin(19 * u) + 0.025 * Math.sin(43 * u)), tub, 12), m));

  // ---------- background: cortex / medulla with the osmolarity gradient ----------
  const bg = new THREE.Group();
  group.add(bg);
  const cortexBg = new THREE.Mesh(new THREE.PlaneGeometry(77, 26), new THREE.MeshBasicMaterial({ color: 0xe8a894, transparent: true, opacity: 0.32, depthWrite: false }));
  cortexBg.position.set(5.5, 13, -3);
  const medG = new THREE.PlaneGeometry(77, 36, 1, 12), medC = new Float32Array(medG.attributes.position.count * 3), cc = new THREE.Color();
  for (let i = 0; i < medG.attributes.position.count; i++) {
    const t = 1 - (medG.attributes.position.getY(i) + 18) / 36; // 0 at the cortex border, 1 at the papilla
    cc.set(0xf4dcc4).lerp(new THREE.Color(0xb8651f), t).toArray(medC, i * 3);
  }
  medG.setAttribute('color', new THREE.BufferAttribute(medC, 3));
  const medBg = new THREE.Mesh(medG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
  medBg.position.set(5.5, -18, -3);
  const border = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(-33, 0, -2.9), V(44, 0, -2.9)]), new THREE.LineDashedMaterial({ color: 0x7a5a4a, dashSize: 1.2, gapSize: 0.8 }));
  border.computeLineDistances();
  bg.add(cortexBg, medBg, border);
  for (const [txt, y] of [['300', -1.2], ['600', -12], ['900', -23], ['1200 mOsm/L', -33.5]])
    notes.push({ text: txt, pos: W(-31.5, y, -2), levels: [3], cls: 'osm' });
  notes.push({ text: 'Osmolarity of the medulla ↓', pos: W(-24, -7, -2), levels: [3], cls: 'osm' });
  notes.push({ text: 'Nephron · magnified ×330, model · tubules drawn shorter', pos: W(-10, -39.5, 2), levels: [3], cls: 'cap' });

  // ---------- materials ----------
  const M = {
    afferent: mat(0xd23a2d), efferent: mat(0xa3302b), glom: mat(0xc4372c, { roughness: 0.4 }),
    capsule: new THREE.MeshPhysicalMaterial({ color: 0xcfe7f0, roughness: 0.15, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 0.5 }),
    pct: mat(0xe0a82e), thin: mat(0xf3dc8a), asc: mat(0xe9b872), thick: mat(0xd9822b), dct: mat(0xc4673a),
    cd: mat(0x9a6b3a), cap: mat(0x8c4a96), vasa: mat(0x7d4aa6), vein: mat(0x3b5e96),
    jga: mat(0xff8fa6, { transparent: true, opacity: 0.6, depthWrite: false }),
  };

  // helix of capillary around a centre line (peritubular capillaries wrap the tubule)
  const helix = (curve, turns, r, n = 120) => {
    const fr = curve.computeFrenetFrames(n, false), pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = curve.getPointAt(u), a = u * turns * Math.PI * 2;
      pts.push(p.clone().addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r));
    }
    return pts;
  };
  const winding = (p0, p1, turns, amp, zAmp, n = 14) => {
    const d = p1.clone().sub(p0), nrm = new THREE.Vector3(-d.y, d.x, 0).normalize(), pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = u * turns * Math.PI * 2, end = u === 0 || u === 1 ? 0 : 1; // ends sit on the axis
      pts.push(p0.clone().addScaledVector(d, u).addScaledVector(nrm, Math.sin(a) * amp * end * (0.85 + 0.25 * Math.sin(i * 1.3))).add(V(0, 0, Math.cos(a) * zAmp * end * (0.9 + 0.2 * Math.sin(i * 0.9)))));
    }
    return pts;
  };

  const filtrateSegs = {}; // name -> curve for the first nephron, used by the animation
  const nephrons = [];

  /** Build one nephron. T maps drawing coordinates to this nephron's placement; S scales sizes. */
  function nephron({ T, S, cdY, vasa, label }) {
    const P = (x, y, z = 0) => { const q = T(x, y); return V(q[0], q[1], z); };
    const pl = pts => pts.map(p => P(...p));
    const out = { G: P(-14, 11) };
    // Malpighian body
    const capR = 3.3 * S;
    const outer = new THREE.Mesh(new THREE.SphereGeometry(capR, 32, 20), M.capsule);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(capR - 0.5 * S, 28, 18), M.capsule);
    outer.position.copy(out.G); inner.position.copy(out.G);
    reg('bowmans-capsule', outer); reg('bowmans-capsule', inner);
    const tuft = new THREE.Group();
    tuft.position.copy(out.G);
    // Capillary loops branch from a common vascular pole and return to it.
    // The paths are local to the renal corpuscle and scale with each nephron.
    for (let j = 0; j < 7; j++) {
      const a = j * Math.PI * 2 / 7, pts = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16, spread = Math.sin(Math.PI * u);
        const theta = a + 0.65 * Math.sin(2 * Math.PI * u);
        pts.push(new THREE.Vector3(
          S * (1.65 * spread * Math.cos(theta)),
          S * (1.9 - 3.6 * spread + 0.22 * spread * Math.sin(4 * Math.PI * u)),
          S * (1.55 * spread * Math.sin(theta))
        ));
      }
      const k = new THREE.Mesh(buildTaperedTube(pts, u => S * (0.21 + 0.035 * Math.sin(Math.PI * u)), 72, 10), M.glom);
      reg('glomerulus', k);
      tuft.add(k);
    }
    group.add(tuft);
    out.tuft = tuft;
    // arterioles
    const aff = pl([[-25.6, 19.6], [-20, 18.9], [-16.4, 16.6], [-15.2, 13.9]]);
    tube('afferent-arteriole', aff, 0.55 * S, M.afferent, 24);
    const eff = pl([[-12.8, 13.9], [-12, 16.4], [-9.5, 18], [-5, 18.5], [-2, 17.3]]);
    tube('efferent-arteriole', eff, 0.38 * S, M.efferent, 24);
    // PCT: convoluted, in the cortex
    const pct0 = P(-14, 7.7), pct1 = P(2, 3.5, 0);
    const pctPts = winding(pct0, pct1, 6, 2.2 * S, 1.9 * S, 54);
    const pctCurve = new THREE.CatmullRomCurve3(pctPts);
    tube('pct', pctPts, 0.62 * S, M.pct, 240);
    const pctEnd = P(2, 1.0);
    // loop of Henle
    const desc = [P(2, 1.0), P(2, -26)];
    tube('descending-limb', desc, 0.3 * S, M.thin, 20);
    const bendPts = [Math.PI, 1.25 * Math.PI, 1.5 * Math.PI, 1.75 * Math.PI, 2 * Math.PI].map(a => P(4.5 + 2.5 * Math.cos(a), -26 + 2.5 * Math.sin(a)));
    tube('henles-loop', bendPts, 0.3 * S, M.thin, 20);
    const ascThin = [P(7, -26), P(7, -14)], ascThick = [P(7, -14), P(7, 0.5)];
    tube('ascending-limb', ascThin, 0.3 * S, M.asc, 16);
    tube('ascending-limb', ascThick, 0.55 * S, M.thick, 24);
    // DCT: up to the JG apparatus (touching the arterioles), then on to the collecting duct
    const dctA = pl([[7, 0.5], [8.4, 8], [9, 15], [6, 20.2], [-3, 21.2], [-10, 20.6], [-14, 19.2], [-14, 16.8]]).map(p => p.setZ(0.5));
    tube('dct', dctA, 0.5 * S, M.dct, 60);
    const conn0 = P(-14, 16.8, 0.5), conn1 = P(14, 22.5, 0.9);
    const dctB = [conn0, P(-12.6, 19.8, 0.9), ...winding(P(-9, 23.0, 1), conn1, 4, 0.8 * S, 0.5 * S, 24), P(CD_X, cdY, 0.3)];
    tube('dct', dctB, 0.5 * S, M.dct, 90);
    // JG apparatus marker
    const jga = new THREE.Mesh(new THREE.SphereGeometry(1.15 * S, 16, 12), M.jga);
    jga.position.copy(P(-14, 16.8, 0.5));
    reg('jga', jga);
    // peritubular capillaries: wrap the PCT, then drain to a venule
    const capCurve = new THREE.CatmullRomCurve3([...pctPts].reverse());
    const hp = helix(capCurve, 14, 1.15 * S, 160);
    const capPts = [...pl([[-2, 17.3], [4, 14.5], [5.4, 8]]).map(p => p.setZ(0.3)), ...hp, ...pl([[-20, 4.5], [-24, 5.5], [-30, 6]]).map(p => p.setZ(0.3))];
    tube('peritubular-capillaries', capPts, 0.17 * S, M.cap, 320);
    out.bloodPath = new THREE.CatmullRomCurve3([
      ...pl([[-26.5, 24], [-26.5, 19.6]]), ...aff.slice(1),
      V(out.G.x, out.G.y + 1.7 * S, 0), V(out.G.x + 1.4 * S, out.G.y - 0.2 * S, 0.9), V(out.G.x - 0.3 * S, out.G.y - 1.6 * S, -0.6), V(out.G.x - 1.5 * S, out.G.y + 0.6 * S, -0.4), V(out.G.x + 0.4 * S, out.G.y + 1.7 * S, 0.3),
      ...eff, ...capPts.filter((_, i) => i > 2 && i % 6 === 0), ...pl([[-30, 6], [-30, 22]]),
    ]);
    // filtrate path: capsule → PCT → loop → DCT → collecting duct (segment ranges used by the animation)
    const L = (a, b) => new THREE.LineCurve3(a, b);
    const segs = [
      ['capsule', L(out.G.clone(), pct0)], ['pct', pctCurve], ['pctEnd', L(pct1, pctEnd)],
      ['desc', L(desc[0], desc[1])], ['bend', new THREE.CatmullRomCurve3(bendPts)], ['ascThin', L(ascThin[0], ascThin[1])],
      ['ascThick', L(ascThick[0], ascThick[1])], ['dct', new THREE.CatmullRomCurve3([...dctA, ...dctB.slice(1)])],
      ['cd', L(P(CD_X, cdY), V(CD_X, -33.5))],
    ];
    const cp = new THREE.CurvePath();
    segs.forEach(([, c]) => cp.add(c));
    const lens = cp.getCurveLengths(), total = lens.at(-1), range = {};
    segs.forEach(([n], i) => (range[n] = [(lens[i - 1] ?? 0) / total, lens[i] / total]));
    out.filtrate = cp; out.range = range; out.S = S;
    if (vasa) {
      // vasa recta: a U-shaped capillary running parallel to the loop of Henle (counter-current partner)
      tube('vasa-recta', pl([[-0.6, 1], [-0.6, -26], [1.4, -29.6], [4.5, -30.6], [8, -29.6], [9.4, -26], [9.4, 1]]), 0.17 * S, M.vasa, 80);
    }
    if (label) {
      anchor('renal-corpuscle', -19.4, 8.6, true);
      anchor('bowmans-capsule', -17.2, 13.8, true);
      anchor('glomerulus', -11.4, 12.4);
      anchor('afferent-arteriole', -23.5, 22.4, true);
      anchor('efferent-arteriole', -6.5, 18.6);
      anchor('jga', -14.8, 18.0, true);
      anchor('pct', -4, 3.2);
      anchor('descending-limb', 2, -14, true);
      anchor('ascending-limb', 7, -7);
      anchor('henles-loop', 4.5, -29.2);
      anchor('dct', 9.2, 13);
      anchor('peritubular-capillaries', -22, 3.2, true);
      anchor('vasa-recta', 9.4, -18.5);
      anchor('juxtamedullary-nephron', 4.5, -32, false);
      anchor('filtration', -22, 11.4, true);
      anchor('reabsorption', -5, 8.6);
      anchor('secretion', 6.6, 17);
    }
    return out;
  }

  const N1 = nephron({ T: (x, y) => [x, y], S: 1, cdY: 21, vasa: true, label: true });
  const N2 = nephron({ T: (x, y) => [CD_X + (CD_X - x) * 0.5, y < 0 ? 3 + y * 0.42 : 3 + y * 0.85], S: 0.62, cdY: 12, vasa: false, label: false });
  nephrons.push(N1, N2);
  anchor('nephron', 21, -23.5);
  anchor('collecting-duct', CD_X, -13, false);
  anchor('cortical-nephron', 25.5, -11.5);
  anchor('cortex', 41, 20);
  anchor('renal-medulla', 41, -6);
  anchor('countercurrent', -31, -20, false);

  // collecting duct, shared; interlobular artery / vein stubs
  tube('collecting-duct', [V(CD_X, 24.5), V(CD_X, -33.5)], 1.0, M.cd, 40);
  const ilArt = new THREE.Mesh(buildTaperedTube([V(-26.5, 25.5), V(-26.5, 0)], () => 0.9, 20, 10), M.afferent);
  const ilVein = new THREE.Mesh(buildTaperedTube([V(-30, 0), V(-30, 25.5)], () => 0.9, 20, 10), M.vein);
  group.add(ilArt, ilVein);
  notes.push({ text: 'to renal pelvis ↓', pos: W(CD_X, -36.4, 2), levels: [3], cls: 'osm' });
  notes.push({ text: 'Interlobular artery', pos: W(-26.5, 27, 2), levels: [3], cls: 'o2' });
  notes.push({ text: 'Interlobular vein', pos: W(-31, 27, 2), levels: [3], cls: 'blue left' });

  // ---------- particles ----------
  const sph = new THREE.SphereGeometry(1, 8, 6);
  const mkInst = (n, color = 0xffffff) => {
    const inst = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color }), n);
    inst.frustumCulled = false;
    inst.setColorAt(0, new THREE.Color(1, 1, 1));
    group.add(inst);
    return inst;
  };
  const blood = mkInst(44), filt = mkInst(84), filtr = mkInst(18), reabs = mkInst(34), water = mkInst(26), salt = mkInst(26), secr = mkInst(10);
  const col = { red: new THREE.Color(0xe03a2f), purple: new THREE.Color(0x8c4a96), blue: new THREE.Color(0x4a74c9), pale: new THREE.Color(0xfff0a0), amber: new THREE.Color(0xe0a000), white: new THREE.Color(0xffffff), rbc: new THREE.Color(0xd0221f) };
  const dummy = new THREE.Object3D(), c = new THREE.Color(), p = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3();
  const fract = x => x - Math.floor(x);
  const hash = (i, k) => fract(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453);
  const place = (inst, i, pos, s, color) => {
    dummy.position.copy(pos);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    if (color) inst.setColorAt(i, color);
  };
  // transfer particles: leave / enter the tubule at a random point of one segment
  const transfer = (inst, N, segNames, dist, rate, size, color, inward, time) => {
    for (let i = 0; i < inst.count; i++) {
      const cyc = time * rate + hash(i, 1);
      const k = Math.floor(cyc), ph = cyc - k;
      const [a, b] = N.range[segNames[Math.floor(hash(i, k + 3) * segNames.length)]];
      const u = a + (b - a) * (0.08 + 0.84 * hash(i, k + 7));
      N.filtrate.getPointAt(u, p);
      N.filtrate.getTangentAt(u, t);
      n.set(-t.y, t.x, 0).normalize().multiplyScalar(hash(i, k + 11) < 0.5 ? 1 : -1);
      const f = inward ? 1 - ph : ph;
      p.addScaledVector(n, dist * N.S * f);
      const s = size * N.S * (ph < 0.8 ? 1 : (1 - ph) / 0.2);
      place(inst, i, p, s, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  };

  const COL_REABS = new THREE.Color(0x2fbf6a), COL_WATER = new THREE.Color(0x4fc3f7), COL_SALT = new THREE.Color(0xa3d940), COL_SECR = new THREE.Color(0xff8a30);
  const GLOM_OK = new THREE.Color(0xc4372c), GLOM_GN = new THREE.Color(0x8e1d4a);
  let time = 0, cond = 'healthy';
  const gl = N1.tuft;
  function update(dt, on) {
    if (on) time += dt;
    if (!group.visible) return;
    const gn = cond === 'glomerulonephritis';
    // blood: red through the afferent arteriole and glomerulus, purple in the peritubular capillaries, blue in the vein
    for (let i = 0; i < blood.count; i++) {
      const u = (time * 0.03 + i / blood.count) % 1;
      N1.bloodPath.getPointAt(u, p);
      c.copy(col.red).lerp(col.purple, THREE.MathUtils.smoothstep(u, 0.2, 0.5)).lerp(col.blue, THREE.MathUtils.smoothstep(u, 0.78, 0.92));
      place(blood, i, p, 0.42, c);
    }
    blood.instanceMatrix.needsUpdate = true; blood.instanceColor.needsUpdate = true;
    // filtrate: pale in the capsule, goldening as water is removed; in glomerulonephritis blood cells and protein leak through
    for (let i = 0; i < filt.count; i++) {
      const second = i >= 60, N = second ? N2 : N1;
      const u = (time * 0.02 + (second ? (i - 60) / 24 : i / 60) + (second ? 0.37 : 0)) % 1;
      N.filtrate.getPointAt(u, p);
      p.z += 0.15 * Math.sin(i * 4.1);
      c.copy(col.pale).lerp(col.amber, THREE.MathUtils.smoothstep(u, 0.3, 0.95));
      let s = 0.36 * N.S;
      if (gn && !second && i % 4 === 0) { c.copy(col.rbc); s *= 1.5; } else if (gn && !second && i % 5 === 0) c.copy(col.white);
      place(filt, i, p, s, c);
    }
    filt.instanceMatrix.needsUpdate = true; filt.instanceColor.needsUpdate = true;
    // filtration: small particles squeezed out of the glomerulus into the capsule
    for (let i = 0; i < filtr.count; i++) {
      const cyc = time * 0.7 + hash(i, 2), k = Math.floor(cyc), ph = cyc - k;
      n.set(hash(i, k + 5) - 0.5, hash(i, k + 9) - 0.5, hash(i, k + 13) - 0.5).normalize();
      p.copy(N1.G).addScaledVector(n, THREE.MathUtils.lerp(1.5, 3.0, ph));
      place(filtr, i, p, 0.24 * (1 - 0.5 * ph), col.pale);
    }
    filtr.instanceMatrix.needsUpdate = true;
    // reabsorption (PCT, green), water out of the descending limb and collecting duct (cyan), NaCl out of the ascending limb, secretion in the DCT (orange)
    transfer(reabs, N1, ['pct'], 1.5, 0.5, 0.3, COL_REABS, false, time);
    transfer(water, N1, ['desc', 'cd'], 2.6, 0.45, 0.27, COL_WATER, false, time);
    transfer(salt, N1, ['ascThick', 'ascThin'], 2.4, 0.45, 0.3, COL_SALT, false, time);
    transfer(secr, N1, ['dct'], 1.6, 0.5, 0.3, COL_SECR, true, time);
    // glomerulonephritis: swollen, inflamed glomerulus
    const s = THREE.MathUtils.lerp(gl.scale.x, gn ? 1.18 : 1, Math.min(1, dt * 4));
    gl.scale.setScalar(s);
    M.glom.color.lerp(gn ? GLOM_GN : GLOM_OK, Math.min(1, dt * 4));
  }
  function setCondition(cd) { cond = cd; }

  return { group, parts, targets, anchors, notes, update, setCondition, center: NEPHRON_C };
}
