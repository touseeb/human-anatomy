import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';

/**
 * Magnified (~×150, schematic) alveolus inset placed beside the body, since a real alveolus
 * (~0.2 mm) cannot be seen at 1:1 cm scale. Shows a terminal bronchiole → alveolar duct →
 * alveolar sacs wrapped in capillaries, one alveolus cut open (type II cells, surfactant,
 * macrophage), and below it a further-magnified diffusion membrane with O₂/CO₂ and RBCs.
 */
export const INSET_CENTER = new THREE.Vector3(60, -2, 0);

export function createAlveolusInset() {
  const group = new THREE.Group();
  group.position.copy(INSET_CENTER);
  const parts = {};
  const targets = [];
  const anchors = {};
  const notes = []; // plain text call-outs: { text, pos (world) }
  const W = p => p.clone().add(INSET_CENTER);

  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.45, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35, transparent: true, ...o,
  });
  const reg = (id, mesh, parent = group) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const tube = (pts, r0, r1, tub = 24, rad = 12) => buildTaperedTube(pts, u => THREE.MathUtils.lerp(r0, r1, u), tub, rad);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- airway: terminal bronchiole → respiratory bronchiole → alveolar ducts ----------
  const sacs = new THREE.Group(); // breathes
  group.add(sacs);
  const DUCT = V(-3, 0.8, 0);
  const bronchiole = reg('bronchioles', new THREE.Mesh(tube([[-10, 3.6, 0], [-6.5, 2.4, 0.1], [-3, 0.8, 0]], 0.85, 0.62), mat(0xf0c9c2)), sacs);
  const SAC_CENTERS = [V(0.6, 2.4, -0.6), V(1.3, -1.7, -0.4), V(-1.2, -0.4, -2.9)];
  reg('alveoli', new THREE.Mesh(mergeGeometries(SAC_CENTERS.map(c => tube([DUCT.toArray(), DUCT.clone().lerp(c, 0.5).toArray(), c.toArray()], 0.55, 0.45, 10, 10))), mat(0xf1b8b5)), sacs);

  // ---------- alveolar sacs: grape-like clusters ----------
  const alvMat = mat(0xf2b3b0, { roughness: 0.5, clearcoat: 0.45, sheen: 0.5, sheenColor: new THREE.Color(0xffe0e0) });
  const alvGeos = [], alvCenters = [];
  const fib = (i, n) => {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996;
    return V(Math.cos(th) * r, y, Math.sin(th) * r);
  };
  SAC_CENTERS.forEach((c, si) => {
    const back = DUCT.clone().sub(c).normalize();
    for (let i = 0; i < 12; i++) {
      const d = fib(i, 12);
      if (d.dot(back) > 0.55) continue; // leave the duct opening free
      const r = 1.0 + ((i * 7 + si * 3) % 5) * 0.08;
      const p = c.clone().addScaledVector(d, 1.35);
      alvCenters.push([p, r]);
      alvGeos.push(new THREE.SphereGeometry(r, 22, 16).translate(p.x, p.y, p.z));
    }
  });
  const alvCluster = reg('alveoli', new THREE.Mesh(mergeGeometries(alvGeos), alvMat), sacs);

  // ---------- one alveolus cut open toward the viewer ----------
  const CUT = V(2.6, 0.2, 2.5), CUT_R = 2.1;
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), INSET_CENTER.z + CUT.z + 0.15);
  reg('alveoli', new THREE.Mesh(new THREE.SphereGeometry(CUT_R, 40, 28).translate(CUT.x, CUT.y, CUT.z),
    mat(0xf2b3b0, { side: THREE.DoubleSide, clippingPlanes: [cutPlane], roughness: 0.5, clearcoat: 0.4 })), sacs);
  // Rim of the cut so the wall thickness reads clearly
  const rim = reg('alveoli', new THREE.Mesh(new THREE.TorusGeometry(CUT_R, 0.07, 8, 64).translate(CUT.x, CUT.y, CUT.z + 0.15), mat(0xe39592)), sacs);
  // Surfactant film lining the inside (golden, translucent)
  reg('type-ii-cells', new THREE.Mesh(new THREE.SphereGeometry(CUT_R - 0.1, 32, 22).translate(CUT.x, CUT.y, CUT.z),
    mat(0xf3d77a, { side: THREE.BackSide, opacity: 0.35, depthWrite: false, clippingPlanes: [cutPlane] })), sacs);
  // Type II cells: cuboidal bumps on the inner wall (back hemisphere)
  const t2 = [];
  for (const d of [V(-0.5, 0.6, -0.6), V(0.6, -0.3, -0.75), V(-0.2, -0.75, -0.6), V(0.7, 0.55, -0.45), V(-0.8, -0.1, -0.55)]) {
    const p = CUT.clone().addScaledVector(d.normalize(), CUT_R - 0.18);
    t2.push(new THREE.SphereGeometry(0.34, 14, 10).scale(1, 1, 0.7).translate(p.x, p.y, p.z));
  }
  reg('type-ii-cells', new THREE.Mesh(mergeGeometries(t2), mat(0xe0b04f, { roughness: 0.6 })), sacs);
  anchors['type-ii-cells'] = { pos: W(CUT.clone().add(V(0.9, 1.0, -0.8))), left: false };

  // Alveolar macrophage resting on the floor of the cut alveolus
  const mac = [new THREE.SphereGeometry(0.5, 18, 14)];
  for (const d of [V(1, 0.2, 0), V(-0.8, 0.3, 0.4), V(0.2, 0.1, 1), V(0.1, -0.2, -1), V(-0.4, 0.6, -0.5)]) {
    const p = d.normalize().multiplyScalar(0.48);
    mac.push(new THREE.SphereGeometry(0.17, 10, 8).scale(1.6, 0.8, 0.8).translate(p.x, p.y, p.z));
  }
  const macMesh = new THREE.Mesh(mergeGeometries(mac), mat(0x9b7fb3, { roughness: 0.7 }));
  macMesh.position.copy(CUT).add(V(-0.4, -1.45, -0.5));
  reg('macrophage', macMesh, sacs);
  anchors.macrophage = { pos: W(macMesh.position.clone().add(V(-0.6, -0.2, 0.3))), left: true };

  // ---------- capillary net (blue arteriole end → red venule end) ----------
  const BLUE = new THREE.Color(0x4a5fae), RED = new THREE.Color(0xd23a33);
  const vesselCol = (g, f) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) c.lerpColors(BLUE, RED, f(p.getX(i), p.getY(i))).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const oxy = (x, y) => THREE.MathUtils.smoothstep(y + 0.25 * x, -2.5, 3);
  const caps = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [c, r] of [...alvCenters, [CUT, CUT_R]]) {
    for (let k = 0; k < 3; k++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI));
      const pts = Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2;
        return V(Math.cos(a), Math.sin(a), 0.12 * Math.sin(a * 5)).normalize().multiplyScalar(r + 0.06).applyQuaternion(q).add(c);
      });
      caps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.055, 5, true));
    }
  }
  const capGeo = mergeGeometries(caps.map(g => g.toNonIndexed()));
  vesselCol(capGeo, oxy);
  const capMat = mat(0xffffff, { vertexColors: true, roughness: 0.4, clippingPlanes: [cutPlane] });
  const capNet = reg('alveolar-capillaries', new THREE.Mesh(capGeo, capMat), sacs);
  reg('lung-arteries', new THREE.Mesh(vesselCol(tube([[-10, 1.4, -1.4], [-4, -1.6, -1.2], [0.5, -3.4, -1.2], [3.5, -2.5, -0.8]], 0.32, 0.18), () => 0), mat(0xffffff, { vertexColors: true })), sacs);
  reg('lung-veins', new THREE.Mesh(vesselCol(tube([[3.2, 3.6, -1.5], [0, 4.0, -1.6], [-4, 3.2, -1.4], [-10, 5.2, -1.4]], 0.18, 0.32), () => 1), mat(0xffffff, { vertexColors: true })), sacs);
  anchors['alveolar-capillaries'] = { pos: W(V(-1.2, 3.9, 0.2)), left: true };

  anchors.alveoli = { pos: W(V(1.2, 3.6, 1.4)), left: false };
  notes.push({ text: 'Terminal bronchiole', pos: W(V(-8.5, 4.6, 0)) });
  notes.push({ text: 'Arteriole (deoxygenated)', pos: W(V(-8.6, 0.6, -1.4)) });
  notes.push({ text: 'Venule (oxygenated)', pos: W(V(-8.6, 5.9, -1.4)) });
  notes.push({ text: 'Alveolar sac · magnified ~×150 · schematic', pos: W(V(-1, 6.6, 0)) });

  // ---------- diffusion membrane cross-section (further magnified) ----------
  const M = V(0, -10.5, 0);
  const slab = new THREE.Group();
  slab.position.copy(M);
  group.add(slab);
  const layer = (y0, y1, color, o) => new THREE.Mesh(new THREE.BoxGeometry(12, y1 - y0, 4).translate(0, (y0 + y1) / 2, 0), mat(color, o));
  const epi = reg('respiratory-membrane', layer(0.55, 0.85, 0xf1bcbc, { roughness: 0.5 }), slab); // alveolar squamous epithelium
  const basement = reg('respiratory-membrane', layer(0.3, 0.55, 0xe3d39f, { roughness: 0.7 }), slab); // basement substance
  reg('respiratory-membrane', layer(0.0, 0.3, 0xd99090, { roughness: 0.5 }), slab); // capillary endothelium
  reg('alveolar-capillaries', layer(-3.0, -2.7, 0xd99090, { roughness: 0.5 }), slab); // far wall of the capillary
  const plasma = layer(-2.7, 0.0, 0xe89a8a, { opacity: 0.18, depthWrite: false, roughness: 0.3 });
  plasma.raycast = () => {};
  slab.add(plasma);
  const air = layer(0.85, 3.6, 0xbfe6f7, { opacity: 0.1, depthWrite: false, roughness: 0.2 });
  air.raycast = () => {};
  slab.add(air);
  anchors['respiratory-membrane'] = { pos: W(M.clone().add(V(6.2, 0.45, 2))), left: false };
  notes.push({ text: 'Membrane cross-section · magnified ~×10 000 · schematic', pos: W(M.clone().add(V(-1.5, 4.3, 2))), lift: true });
  notes.push({ text: '① Alveolar epithelium', pos: W(M.clone().add(V(-6.3, 0.75, 2))), lift: true });
  notes.push({ text: '② Basement substance', pos: W(M.clone().add(V(-6.3, 0.42, 2))) });
  notes.push({ text: '③ Capillary endothelium', pos: W(M.clone().add(V(-6.3, 0.12, 2))) });
  notes.push({ text: 'Alveolar air · pO₂ 104 · pCO₂ 40 mmHg', pos: W(M.clone().add(V(-1.5, 3.4, 2))), lift: true });
  notes.push({ text: 'Blood in · pO₂ 40 · pCO₂ 45', pos: W(M.clone().add(V(-6, -3.4, 2))) });
  notes.push({ text: 'Blood out · pO₂ 95 · pCO₂ 40', pos: W(M.clone().add(V(4, -3.4, 2))) });

  // RBCs (biconcave discs) streaming left → right, reddening as they load O₂
  const prof = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, r = 0.85 * t;
    prof.push(new THREE.Vector2(r, 0.13 + 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 2 * (t > 0.4 ? 1 : t / 0.4)));
  }
  for (let i = 12; i >= 0; i--) prof.push(new THREE.Vector2(prof[i].x, -prof[i].y));
  const N_RBC = 9;
  const rbc = new THREE.InstancedMesh(new THREE.LatheGeometry(prof, 24), mat(0xffffff, { roughness: 0.4, clearcoat: 0.2 }), N_RBC);
  rbc.frustumCulled = false;
  const rbcState = Array.from({ length: N_RBC }, (_, i) => ({ x: -6 + (12 * i) / N_RBC, y: -1.35 + (i % 3 - 1) * 0.5, z: (i % 2 ? 0.6 : -0.6), spin: i }));
  reg('red-blood-cells', rbc, slab);
  anchors['red-blood-cells'] = { pos: W(M.clone().add(V(1.5, -1.0, 2))), left: false };
  const DEOXY = new THREE.Color(0x7d2a48), OXY = new THREE.Color(0xd42a2a);

  // Gas molecules: O₂ (cyan) diffuses down into the blood, CO₂ (grey) diffuses up into the air
  const gas = (n, color) => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.3 }), n);
    m.frustumCulled = false;
    m.raycast = () => {};
    slab.add(m);
    return m;
  };
  const o2 = gas(46, 0x2fb8e6), co2 = gas(26, 0x5c5f66);
  let lift = 0; // fibrosis thickens the membrane by this much (cm, inset scale)
  const spawn = (s, up) => {
    s.x = (Math.random() - 0.5) * 11;
    s.z = (Math.random() - 0.5) * 3.4;
    s.y = up ? -2.5 + Math.random() * 0.6 : 3.4 + lift - Math.random() * 0.4;
    s.v = 0.7 + Math.random() * 0.6;
  };
  const o2s = Array.from({ length: 46 }, () => { const s = {}; spawn(s, false); s.y = -2.5 + Math.random() * 5.9; return s; });
  const co2s = Array.from({ length: 26 }, () => { const s = {}; spawn(s, true); s.y = -2.5 + Math.random() * 5.9; return s; });
  notes.push({ text: '● O₂', pos: W(M.clone().add(V(6.6, 2.6, 2))), cls: 'o2', lift: true });
  notes.push({ text: '● CO₂', pos: W(M.clone().add(V(6.6, 2.0, 2))), cls: 'co2', lift: true });

  // ---------- disorder views (Condition menu); each hides the healthy meshes it replaces ----------
  const views = { asthma: [], emphysema: [], fibrosis: [] };
  const replaces = { asthma: [bronchiole], emphysema: [alvCluster, capNet], fibrosis: [rim] };
  const show = (id, mesh) => (views[id].push(reg(id, mesh, sacs)), (mesh.visible = false), mesh);
  // Asthma: inflamed, swollen wall and a narrowed lumen
  const bPath = [[-10, 3.6, 0], [-6.5, 2.4, 0.1], [-3, 0.8, 0]];
  show('asthma', new THREE.Mesh(tube(bPath, 0.42, 0.3), mat(0xc9524f)));
  show('asthma', new THREE.Mesh(tube(bPath, 1.0, 0.78), mat(0xe58a86, { opacity: 0.35, depthWrite: false })));
  // Emphysema: walls between alveoli broken down → a few large, torn air spaces, fewer capillaries
  const big = [], capE = [];
  SAC_CENTERS.forEach((c, i) => {
    for (const [o, r] of [[V(0.5, 0.3, 0.2), 2.2], [V(-0.7, -0.5, -0.3), 1.7]]) {
      const p = c.clone().add(o);
      big.push(new THREE.SphereGeometry(r, 30, 20, i + r, Math.PI * 1.55).translate(p.x, p.y, p.z));
      const pts = Array.from({ length: 32 }, (_, k) => V(Math.cos((k / 32) * Math.PI * 2) * (r + 0.06), 0, Math.sin((k / 32) * Math.PI * 2) * (r + 0.06)).applyAxisAngle(V(1, 0, 0), 0.6 + i).add(p));
      capE.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, 0.055, 5, true).toNonIndexed());
    }
  });
  show('emphysema', new THREE.Mesh(mergeGeometries(big), mat(0xecb4b1, { side: THREE.DoubleSide, roughness: 0.5 })));
  show('emphysema', new THREE.Mesh(vesselCol(mergeGeometries(capE), oxy), mat(0xffffff, { vertexColors: true, roughness: 0.4 })));
  // Fibrosis: thick fibrous alveolar walls, dust deposits, scar-tissue strands
  show('fibrosis', new THREE.Mesh(new THREE.TorusGeometry(CUT_R, 0.3, 10, 64).translate(CUT.x, CUT.y, CUT.z + 0.15), mat(0xd8ccba, { roughness: 0.8 })));
  const dust = [];
  for (let i = 0; i < 80; i++) {
    const [c, r] = alvCenters[Math.floor(rnd() * alvCenters.length)];
    const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    dust.push(new THREE.SphereGeometry(0.06 + rnd() * 0.06, 6, 5).translate(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r));
  }
  show('fibrosis', new THREE.Mesh(mergeGeometries(dust), mat(0x2e2a2a, { roughness: 0.9 })));
  const strands = [];
  for (let k = 0; k < 7; k++) {
    const pts = Array.from({ length: 5 }, () => V((rnd() - 0.5) * 7, (rnd() - 0.5) * 7, (rnd() - 0.5) * 5 - 0.5));
    strands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.07, 5).toNonIndexed());
  }
  show('fibrosis', new THREE.Mesh(mergeGeometries(strands), mat(0xeae2d2, { roughness: 0.85 })));
  views.fibrosis.push(basement); // its glow marks the thickened layer

  function setCondition(c) {
    for (const [id, ms] of Object.entries(views)) for (const m of ms) if (m !== basement) m.visible = id === c;
    for (const [id, ms] of Object.entries(replaces)) for (const m of ms) m.visible = id !== c;
    // Fibrosis: interstitium (basement layer) ~5× thicker; epithelium, alveolar air and call-outs move up
    lift = c === 'fibrosis' ? 1.0 : 0;
    basement.scale.y = lift ? 5 : 1;
    basement.position.y = lift ? 0.3 * (1 - 5) : 0;
    epi.position.y = air.position.y = lift;
    for (const n of notes) if (n.lift && n.obj) n.obj.position.y = n.pos.y + lift;
    macMesh.material.color.set(c === 'fibrosis' ? 0x6e5a70 : 0x9b7fb3); // dust-laden macrophage
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), c = new THREE.Color();
  function update(dt, active, v) {
    sacs.scale.setScalar(1 + 0.05 * v);
    if (!active) return;
    rbcState.forEach((s, i) => {
      s.x += dt * 0.9;
      if (s.x > 6.2) s.x = -6.2;
      s.spin += dt * 0.6;
      e.set(Math.PI / 2 + 0.3 * Math.sin(s.spin), s.spin * 0.4, 0.2);
      rbc.setMatrixAt(i, m4.compose(p.set(s.x, s.y, s.z), q.setFromEuler(e), one));
      rbc.setColorAt(i, c.lerpColors(DEOXY, OXY, THREE.MathUtils.smoothstep(s.x, -5, 1)));
    });
    rbc.instanceMatrix.needsUpdate = true;
    rbc.instanceColor.needsUpdate = true;
    const move = (arr, mesh, dir) => {
      arr.forEach((s, i) => {
        s.y += dir * s.v * dt * (s.y > -0.1 && s.y < 0.95 + lift ? (lift ? 0.18 : 0.45) : 1); // slows while crossing the membrane (more when thickened)
        s.x += (Math.random() - 0.5) * dt * 1.2;
        s.z += (Math.random() - 0.5) * dt * 1.2;
        if (dir < 0 && s.y < -2.5) spawn(s, false);
        if (dir > 0 && s.y > 3.4 + lift) spawn(s, true);
        mesh.setMatrixAt(i, m4.makeTranslation(s.x, s.y, s.z));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    move(o2s, o2, -1);
    move(co2s, co2, 1);
  }

  return { group, parts, targets, anchors, notes, update, setCondition, center: INSET_CENTER.clone() };
}
