import * as THREE from 'three';
import { KIDNEY_PROFILE } from './kidney-profile.js';
import { buildTaperedTube } from './geom-helpers.js';

/**
 * Sectioned kidney (coronal cut of the LEFT kidney, hilum facing the viewer's left), magnified ×2.5 and placed
 * beside the body: capsule, cortex, 7 medullary pyramids, renal columns, calyces, pelvis, ureter and the vessels
 * that run in the columns. Built from extruded outlines so the cut face shows the textbook layout.
 * Local frame: x right, y up, z towards the viewer; the cut face is z = 0.
 */
export const KIDNEY_INSET = new THREE.Vector3(62, -34, 0);

const A = 7.5, B = 13.5; // outer half-width / half-height (×2.5 of a real ~6 × 11 cm kidney)
const NOTCH = 7.0, NOTCH_W = 0.4; // hilum notch: depth (cm) and angular width (rad)
const CORTEX_T = 1.7;
const SINUS = { c: new THREE.Vector2(-0.5, 0), rx: 3.4, ry: 5.2 };
const PYR = [125, 85, 45, 0, -45, -85, -125]; // degrees: 0 = lateral, 90 = top, 180 = hilum
const rad = d => (d * Math.PI) / 180;

// Point on the bean outline at angle th (a, b = half axes); the notch pulls the hilum side inwards
const bean = (th, a, b) => {
  const t = ((th / (2 * Math.PI)) % 1 + 1) % 1 * KIDNEY_PROFILE.length;
  const i = Math.floor(t), f = t - i;
  const r = THREE.MathUtils.lerp(KIDNEY_PROFILE[i], KIDNEY_PROFILE[(i + 1) % KIDNEY_PROFILE.length], f);
  return new THREE.Vector2(a * Math.cos(th) * r, b * Math.sin(th) * r);
};
const sinusPt = th => new THREE.Vector2(SINUS.c.x + SINUS.rx * Math.cos(th), SINUS.c.y + SINUS.ry * Math.sin(th));
const beanPts = (a, b, n = 160) => Array.from({ length: n }, (_, i) => bean((i / n) * Math.PI * 2, a, b));

export function createKidneyInset() {
  const group = new THREE.Group();
  group.position.copy(KIDNEY_INSET);
  const parts = {}, targets = [], anchors = {}, notes = [];
  const W = (x, y, z = 2) => new THREE.Vector3(x, y, z).add(KIDNEY_INSET);
  const anchor = (id, x, y, left = false, levels = [2]) => (anchors[id] ??= []).push({ pos: W(x, y), left, levels });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const reg = (id, mesh, parent = group) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });
  const extrude = (pts, depth, { holes = [], bevel = 0 } = {}) => {
    const s = new THREE.Shape(pts);
    for (const h of holes) s.holes.push(new THREE.Path(h));
    const g = new THREE.ExtrudeGeometry(s, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12,
    });
    return g;
  };
  // vertex colours from a function of position (stripes in the medulla, mottling in the cortex)
  const tint = (g, fn) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      fn(c, p.getX(i), p.getY(i), p.getZ(i));
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  const tube = (pts, r0, r1, tub = 32) => buildTaperedTube(pts, u => THREE.MathUtils.lerp(r0, r1, u), tub, 12);
  const mkTube = (id, pts, r0, r1, m, parent = group) => reg(id, new THREE.Mesh(tube(pts, r0, r1), m), parent);

  // ---------- cortex (solid bean, rounded edges, cut face at z = 0) ----------
  const BEV = 0.9, DEPTH = 4;
  const cortexG = extrude(beanPts(A - BEV, B - BEV), DEPTH, { bevel: BEV });
  cortexG.translate(0, 0, -(DEPTH + BEV));
  tint(cortexG, (c, x, y) => c.setHex(0xc9644f).offsetHSL(0, 0.03 * Math.sin(x * 2.6) * Math.sin(y * 2.9), 0.025 * Math.sin(x * 1.3 + y * 1.7)));
  reg('cortex', new THREE.Mesh(cortexG, mat(0xffffff, { vertexColors: true, roughness: 0.6 })));

  // ---------- capsule: thin pale ring around the outline ----------
  const capG = extrude(beanPts(A + 0.4, B + 0.4), DEPTH + 0.6, { holes: [beanPts(A - 0.05, B - 0.05).reverse()] });
  capG.translate(0, 0, -(DEPTH + 0.6) - 0.25);
  reg('capsule', new THREE.Mesh(capG, mat(0xf1d9cc, { roughness: 0.45 })));

  // ---------- renal sinus (fat) ----------
  const sinusPts = Array.from({ length: 64 }, (_, i) => sinusPt((i / 64) * Math.PI * 2));
  const sinusG = extrude(sinusPts, 0.25);
  const sinusM = mat(0xe8d79a, { roughness: 0.8 });
  const sinus = new THREE.Mesh(sinusG, sinusM);
  group.add(sinus); // plain fill: no card of its own

  // ---------- medullary pyramids + renal columns ----------
  const DELTA = rad(17);
  const baseIn = th => bean(th, A - CORTEX_T, B - CORTEX_T);
  const pyrs = PYR.map(d => {
    const th = rad(d);
    const base = [-1, -0.5, 0, 0.5, 1].map(k => baseIn(th + k * DELTA));
    const apex = sinusPt(th);
    const out = apex.clone().sub(SINUS.c).normalize(), tang = new THREE.Vector2(-out.y, out.x).multiplyScalar(0.55);
    return { th, base, apexL: apex.clone().sub(tang), apexR: apex.clone().add(tang), apex };
  });
  const pyrMat = mat(0xffffff, { vertexColors: true, roughness: 0.62 });
  for (const p of pyrs) {
    const g = extrude([...p.base, p.apexR, p.apexL], 0.45);
    tint(g, (c, x, y) => c.setHex(0x8e302d).multiplyScalar(0.9 + 0.12 * Math.sin(Math.atan2(y - p.apex.y, x - p.apex.x) * 46)));
    reg('medulla', new THREE.Mesh(g, pyrMat));
  }
  // columns of Bertini: cortex tissue between neighbouring pyramids
  const colM = mat(0xd47560, { roughness: 0.6 });
  for (let i = 0; i < pyrs.length - 1; i++) {
    const a = pyrs[i], b = pyrs[i + 1];
    // pyramids run from 125° down to -125°: a's -θ side faces b's +θ side
    const g = extrude([a.base[0], a.apexL, b.apexR, b.base.at(-1)].map(p => p.clone()), 0.32);
    reg('renal-columns', new THREE.Mesh(g, colM));
  }

  // ---------- urine-collecting system: calyces → pelvis → ureter (a group that swells in a blockage) ----------
  const urine = new THREE.Group();
  urine.position.set(SINUS.c.x, SINUS.c.y, 0);
  group.add(urine);
  const U = (x, y, z) => V(x - SINUS.c.x, y - SINUS.c.y, z);
  const calM = mat(0xf4e6b0, { roughness: 0.35, transparent: true, opacity: 0.92 });
  const Z = 1.0;
  const minorEnds = [];
  for (const p of pyrs) {
    const out = p.apex.clone().sub(SINUS.c).normalize();
    const tip = p.apex.clone().addScaledVector(out, 0.35), end = p.apex.clone().addScaledVector(out, -1.9);
    minorEnds.push(end);
    mkTube('calyces', [U(tip.x, tip.y, Z), U((tip.x + end.x) / 2, (tip.y + end.y) / 2, Z), U(end.x, end.y, Z)], 0.62, 0.34, calM, urine);
  }
  const PC = new THREE.Vector2(-2.6, 0); // pelvis centre
  const groups = [[0, 1], [2, 3, 4], [5, 6]]; // pyramids → 3 major calyces
  const majors = groups.map(ids => {
    const m = ids.reduce((s, i) => s.add(minorEnds[i]), new THREE.Vector2()).divideScalar(ids.length).lerp(PC, 0.45);
    for (const i of ids) mkTube('calyces', [U(minorEnds[i].x, minorEnds[i].y, Z), U((minorEnds[i].x + m.x) / 2, (minorEnds[i].y + m.y) / 2, Z), U(m.x, m.y, Z)], 0.38, 0.5, calM, urine);
    mkTube('calyces', [U(m.x, m.y, Z), U((m.x + PC.x) / 2, (m.y + PC.y) / 2, Z), U(PC.x, PC.y, Z)], 0.55, 0.95, calM, urine);
    return m;
  });
  const pelvisPts = [[PC.x, PC.y], [-5.1, -0.4], [-7.4, -1.3]].map(([x, y]) => U(x, y, Z));
  mkTube('renal-pelvis', pelvisPts, 1.35, 0.62, calM, urine);
  const ureterPts = [[-7.4, -1.3], [-9.6, -3.2], [-11.2, -7], [-11.8, -12]].map(([x, y]) => U(x, y, Z));
  mkTube('ureter', ureterPts, 0.58, 0.5, calM, urine);

  // ---------- vessels: renal artery (red) and vein (blue) with interlobar branches in the columns ----------
  const artM = mat(0xc0392b, { roughness: 0.4 }), veinM = mat(0x3b5e96, { roughness: 0.4 });
  mkTube('renal-artery', [V(-15.5, 5.2, 1.4), V(-10, 3.4, 1.4), V(-5.5, 2.2, 1.4), V(-3, 1.8, 1.4)], 0.55, 0.42, artM);
  mkTube('renal-vein', [V(-15.5, -5.6, 0.7), V(-10.5, -3.8, 0.7), V(-6, -2.6, 0.7), V(-3.4, -2.0, 0.7)], 0.7, 0.5, veinM);
  const arteryPaths = [], veinPaths = [];
  for (let i = 0; i < pyrs.length - 1; i++) {
    const psi = (pyrs[i].th + pyrs[i + 1].th) / 2;
    const sp = sinusPt(psi), cp = bean(psi, A - CORTEX_T + 0.3, B - CORTEX_T + 0.3);
    const dir = cp.clone().sub(sp).normalize(), nrm = new THREE.Vector2(-dir.y, dir.x);
    for (const [isArt, off, z, m, list] of [[true, 0.22, 1.15, artM, arteryPaths], [false, -0.22, 0.7, veinM, veinPaths]]) {
      const o = nrm.clone().multiplyScalar(off), e = isArt ? V(-3, 1.8, z) : V(-3.4, -2.0, z);
      const pts = [e, V(sp.x * 0.5 + e.x * 0.5 + o.x, sp.y * 0.5 + e.y * 0.5 + o.y, z), V(sp.x + o.x, sp.y + o.y, z), V(cp.x + o.x, cp.y + o.y, z)];
      if (!isArt) pts.reverse(); // blood returns towards the hilum
      mkTube(isArt ? 'renal-artery' : 'renal-vein', pts, 0.16, 0.12, m);
      list.push(new THREE.CatmullRomCurve3(pts));
    }
  }

  // ---------- calculi (shown by the Condition menu) ----------
  const stones = new THREE.Group();
  stones.visible = false;
  const stoneM = mat(0xcdbb86, { roughness: 0.95 });
  const stoneAt = [[-2.9, 0.4, 0.72], [-4.6, -0.5, 0.6], [-1.1, 2.8, 0.5], [-0.3, -3.1, 0.45], [-7.4, -1.4, 0.4]];
  stoneAt.forEach(([x, y, r], i) => {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (1 + 0.18 * Math.sin(k * 12.9 + i)), p.getY(k) * (1 + 0.15 * Math.cos(k * 7.3)), p.getZ(k));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, stoneM);
    m.position.set(x, y, Z + 0.1);
    stones.add(m);
  });
  group.add(stones);

  // ---------- flow particles ----------
  const sph = new THREE.SphereGeometry(1, 8, 6);
  const mkFlow = (curves, per, color, size, speed) => {
    const inst = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color }), curves.length * per);
    inst.frustumCulled = false;
    group.add(inst);
    return { inst, curves, per, size, speed };
  };
  const urinePaths = pyrs.map((p, i) => {
    const out = p.apex.clone().sub(SINUS.c).normalize(), tip = p.apex.clone().addScaledVector(out, 0.3), end = minorEnds[i];
    const m = majors[groups.findIndex(g => g.includes(i))];
    return new THREE.CatmullRomCurve3([V(tip.x, tip.y, Z), V(end.x, end.y, Z), V(m.x, m.y, Z), V(PC.x, PC.y, Z), ...pelvisPts.slice(1).map(q => q.clone().add(V(SINUS.c.x, SINUS.c.y, 0))), ...ureterPts.slice(1).map(q => q.clone().add(V(SINUS.c.x, SINUS.c.y, 0)))]);
  });
  const flows = {
    urine: mkFlow(urinePaths, 4, 0xf2c200, 0.24, 0.07),
    artery: mkFlow(arteryPaths, 3, 0xe03a2f, 0.16, 0.12),
    vein: mkFlow(veinPaths, 3, 0x4a74c9, 0.16, 0.12),
  };
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3();
  let time = 0, cond = 'healthy';
  function update(dt, on, active) {
    if (on) time += dt;
    if (!group.visible) return;
    const calculi = cond === 'calculi';
    for (const [k, f] of Object.entries(flows)) {
      let i = 0;
      f.curves.forEach((c, ci) => {
        for (let j = 0; j < f.per; j++, i++) {
          let u = (time * f.speed + j / f.per + ci * 0.13) % 1;
          if (k === 'urine' && calculi) u = Math.min(u, 0.52 + 0.025 * ((ci + j) % 4)); // blocked: urine piles up behind the stone
          c.getPointAt(u, tmp);
          dummy.position.copy(tmp);
          dummy.scale.setScalar(f.size);
          dummy.updateMatrix();
          f.inst.setMatrixAt(i, dummy.matrix);
        }
      });
      f.inst.instanceMatrix.needsUpdate = true;
    }
    // hydronephrosis: the pelvis and calyces swell behind a stone
    const s = THREE.MathUtils.lerp(urine.scale.x, calculi ? 1.28 : 1, Math.min(1, dt * 3));
    urine.scale.set(s, s, 1);
  }
  function setCondition(c) {
    cond = c;
    stones.visible = c === 'calculi';
  }

  // ---------- labels ----------
  anchor('capsule', 6.3, 12.4, false);
  anchor('cortex', 6.2, 7.4, false);
  anchor('medulla', 4.3, 0, false);
  anchor('renal-columns', 4.7, -3.1, false);
  anchor('calyces', 1.0, -3.4, false);
  anchor('renal-pelvis', -4.6, -0.2, true);
  anchor('hilum', -4.4, 5.4, true);
  anchor('renal-artery', -13, 4.6, true, [2]);
  anchor('renal-vein', -13, -4.9, true, [2]);
  anchor('ureter', -11.8, -10.5, true, [2]);
  notes.push({ text: 'Left kidney · coronal section · magnified ×2.5 · schematic', pos: W(0, -17.5, 2), levels: [2], cls: 'wide' });

  return { group, parts, targets, anchors, notes, update, setCondition, center: KIDNEY_INSET };
}
