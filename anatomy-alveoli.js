import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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

  // ---------- sculpting helpers: smooth pseudo-noise, wobbly tubes, displaced blobs ----------
  const noise = (x, y, z, s = 0) => 0.45 * Math.sin(x * 2.3 + s) * Math.sin(y * 2.9 + s * 1.7 + 1) + 0.35 * Math.sin(y * 3.7 + z * 3.1 + s * 0.6) + 0.3 * Math.sin(z * 4.9 + x * 4.3 + s * 2.1);
  const wobTube = (pts, r0, r1, wob = 0.1, s = 0, tub = 40, rad = 12) => buildTaperedTube(pts,
    u => THREE.MathUtils.lerp(r0, r1, u) * (1 + wob * Math.sin(u * 19 + s) + wob * 0.6 * Math.sin(u * 7.3 + s * 2)), tub, rad);
  // Push every vertex along its normal by amp * noise (organic, irregular surface); optionally tint by the same noise
  const wobble = (g, amp, freq = 1, s = 0) => {
    g = g.index ? g : mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const k = amp * noise(p.getX(i) * freq, p.getY(i) * freq, p.getZ(i) * freq, s);
      p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
    }
    g.computeVertexNormals();
    g.deleteAttribute('uv');
    return g;
  };

  // ---------- airway: terminal bronchiole → respiratory bronchiole → alveolar ducts ----------
  const sacs = new THREE.Group(); // breathes
  group.add(sacs);
  const DUCT = V(-3, 0.8, 0);
  const bPath = [[-10, 3.6, 0], [-6.5, 2.4, 0.1], [-3, 0.8, 0]];
  const bronchiole = reg('bronchioles', new THREE.Mesh(wobble(wobTube(bPath, 0.85, 0.62, 0.09, 1), 0.04, 3.1, 2), mat(0xf0c9c2)), sacs);
  const SAC_CENTERS = [V(0.6, 2.4, -0.6), V(1.3, -1.7, -0.4), V(-1.2, -0.4, -2.9)];
  reg('alveoli', new THREE.Mesh(mergeGeometries(SAC_CENTERS.map((c, i) => wobble(wobTube([DUCT.toArray(), DUCT.clone().lerp(c, 0.5).toArray(), c.toArray()], 0.55, 0.45, 0.12, i * 2, 14, 10), 0.03, 4, i))), mat(0xf1b8b5)), sacs);

  // ---------- alveolar sacs: clustered polyhedral alveoli sharing thin septa (foam / grape cluster) ----------
  // Each alveolus = irregular sphere whose faces are flattened onto the septum planes it shares with its neighbours.
  const fib = (i, n) => {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996;
    return V(Math.cos(th) * r, y, Math.sin(th) * r);
  };
  const SEPTUM = 0.04;
  const cells = [];
  SAC_CENTERS.forEach((c, si) => {
    const back = DUCT.clone().sub(c).normalize();
    for (let i = 0; i < 14; i++) {
      const d = fib(i, 14);
      if (d.dot(back) > 0.55) continue; // leave the duct opening free
      cells.push({ c: c.clone().addScaledVector(d, 1.45), r: 1.05 + ((i * 7 + si * 3) % 5) * 0.09, s: i + si * 5, sac: si });
    }
  });
  const dirV = V(0, 0, 0);
  function cellPoint(cell, dir, all, bulge = 0.07) {
    const r = cell.r * (1 + bulge * noise(dir.x * 1.6, dir.y * 1.6, dir.z * 1.6, cell.s));
    const p = cell.c.clone().addScaledVector(dir, r);
    for (const o of all) {
      if (o === cell) continue;
      const d = dirV.copy(o.c).sub(cell.c), L = d.length();
      if (L > cell.r + o.r || L < Math.abs(cell.r - o.r)) continue;
      const n = d.divideScalar(L), a = (L * L + cell.r * cell.r - o.r * o.r) / (2 * L) - SEPTUM;
      const t = p.clone().sub(cell.c).dot(n);
      if (t > a) p.addScaledVector(n, a - t);
    }
    return p;
  }
  const ico = (detail) => new THREE.IcosahedronGeometry(1, detail);
  const CELL_TINT = [new THREE.Color(0xf3b9b5), new THREE.Color(0xe9a29f), new THREE.Color(0xf7cdc6)];
  function cellGeo(cell, all, detail = 3, bulge = 0.07) {
    const g = ico(detail), p = g.attributes.position, col = new Float32Array(p.count * 3), v = V(0, 0, 0), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const q = cellPoint(cell, v, all, bulge);
      p.setXYZ(i, q.x, q.y, q.z);
      // mottled tint: rosier near the septa (more capillary blood), paler across the open faces
      const k = 0.5 + 0.5 * noise(q.x * 2.2, q.y * 2.2, q.z * 2.2, cell.s);
      c.lerpColors(CELL_TINT[0], k > 0.5 ? CELL_TINT[2] : CELL_TINT[1], Math.abs(k - 0.5) * 1.2).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const m = mergeVertices(g, 1e-4);
    m.computeVertexNormals();
    return m;
  }
  const alvMat = mat(0xffffff, { vertexColors: true, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2, sheen: 0.8, sheenColor: new THREE.Color(0xffe6e6), opacity: 0.86 });
  const alvCenters = cells.map(k => [k.c, k.r]);
  const alvCluster = reg('alveoli', new THREE.Mesh(mergeGeometries(cells.map(k => cellGeo(k, cells))), alvMat), sacs);

  // ---------- one alveolus cut open toward the viewer ----------
  const CUT = V(2.6, 0.2, 2.5), CUT_R = 2.1;
  const cutCell = { c: CUT, r: CUT_R, s: 11 };
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), INSET_CENTER.z + CUT.z + 0.15);
  reg('alveoli', new THREE.Mesh(cellGeo(cutCell, [], 4, 0.05), mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide, clippingPlanes: [cutPlane], roughness: 0.4, clearcoat: 0.5, opacity: 0.92 })), sacs);
  // Rim of the cut: a wavy, thin torn edge rather than a perfect ring
  const rimGeo = new THREE.TorusGeometry(CUT_R * 0.985, 0.07, 8, 96);
  { const p = rimGeo.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + 0.045 * noise(Math.cos(a) * 2, Math.sin(a) * 2, 0, 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i)); } }
  const rim = reg('alveoli', new THREE.Mesh(rimGeo.translate(CUT.x, CUT.y, CUT.z + 0.15), mat(0xe39592)), sacs);
  // Surfactant film lining the inside (golden, translucent)
  reg('type-ii-cells', new THREE.Mesh(wobble(new THREE.SphereGeometry(CUT_R - 0.1, 48, 32).translate(CUT.x, CUT.y, CUT.z), 0.025, 2.4, 5),
    mat(0xf3d77a, { side: THREE.BackSide, opacity: 0.3, depthWrite: false, clippingPlanes: [cutPlane], clearcoat: 1, roughness: 0.15 })), sacs);
  // Type II cells: lumpy cuboidal domes bulging from the inner wall (back hemisphere)
  const t2 = [];
  [V(-0.5, 0.6, -0.6), V(0.6, -0.3, -0.75), V(-0.2, -0.75, -0.6), V(0.7, 0.55, -0.45), V(-0.8, -0.1, -0.55)].forEach((d, i) => {
    d = d.normalize();
    const p = CUT.clone().addScaledVector(d, CUT_R - 0.16);
    const dome = new THREE.SphereGeometry(0.36, 22, 16).scale(1.1, 1.1, 0.75);
    dome.lookAt?.(d); // (no-op on geometry; orientation below)
    dome.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().negate()));
    t2.push(wobble(dome, 0.05, 5, i).translate(p.x, p.y, p.z));
  });
  reg('type-ii-cells', new THREE.Mesh(mergeGeometries(t2), mat(0xe0b04f, { roughness: 0.5, clearcoat: 0.5 })), sacs);
  anchors['type-ii-cells'] = { pos: W(CUT.clone().add(V(0.9, 1.0, -0.8))), left: false };

  // Alveolar macrophage: ruffled cell body with pseudopods reaching along the wall
  const mac = [wobble(new THREE.SphereGeometry(0.5, 32, 24), 0.07, 5, 3)];
  for (const [d, len] of [[V(1, 0.2, 0), 1.9], [V(-0.8, 0.3, 0.4), 1.6], [V(0.2, 0.1, 1), 2.2], [V(0.1, -0.2, -1), 1.5], [V(-0.4, 0.6, -0.5), 1.4]]) {
    const dn = d.clone().normalize(), a = dn.clone().multiplyScalar(0.4), b = dn.clone().multiplyScalar(0.4 + 0.45 * len).add(V(0, -0.05, 0.08));
    mac.push(wobble(wobTube([a.toArray(), a.clone().lerp(b, 0.5).add(V(0.04, 0.06, 0)).toArray(), b.toArray()], 0.2, 0.06, 0.18, len, 10, 8), 0.02, 6, len));
  }
  const macMesh = new THREE.Mesh(mergeGeometries(mac.map(g => { g.deleteAttribute('uv'); return g; })), mat(0x9b7fb3, { roughness: 0.6, clearcoat: 0.3 }));
  macMesh.position.copy(CUT).add(V(-0.4, -1.45, -0.5));
  reg('macrophage', macMesh, sacs);
  anchors.macrophage = { pos: W(macMesh.position.clone().add(V(-0.6, -0.2, 0.3))), left: true };

  // ---------- capillary net wrapped over every alveolus (blue arteriole end → red venule end) ----------
  const BLUE = new THREE.Color(0x4a5fae), RED = new THREE.Color(0xd23a33);
  const vesselCol = (g, f) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) c.lerpColors(BLUE, RED, f(p.getX(i), p.getY(i))).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const oxy = (x, y) => THREE.MathUtils.smoothstep(y + 0.25 * x, -2.5, 3);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Chicken-wire of vessels: random edges of a coarse icosphere, each bent onto the polyhedral wall (capillaries run in the septa)
  const coarse = ico(1), cp = coarse.attributes.position;
  const edges = new Map();
  for (let i = 0; i < cp.count; i += 3) for (let k = 0; k < 3; k++) {
    const a = V(0, 0, 0).fromBufferAttribute(cp, i + k).normalize(), b = V(0, 0, 0).fromBufferAttribute(cp, i + (k + 1) % 3).normalize();
    const key = [a, b].map(v => v.toArray().map(x => x.toFixed(3)).join(',')).sort().join('|');
    edges.set(key, [a, b]);
  }
  function capillaryNet(cell, all, keep, rad = 0.05) {
    const out = [];
    for (const [a, b] of edges.values()) {
      if (rnd() > keep) continue;
      const mid = a.clone().add(b).normalize(), pts = [a, mid, b].map(d => {
        const p = cellPoint(cell, d, all, 0.07), n = p.clone().sub(cell.c).normalize();
        return p.addScaledVector(n, rad * 0.9);
      });
      out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 5, rad * (0.8 + 0.4 * rnd()), 5, false).toNonIndexed());
    }
    return out;
  }
  const caps = [];
  for (const k of cells) caps.push(...capillaryNet(k, cells, 0.78));
  caps.push(...capillaryNet(cutCell, [], 0.9, 0.055));
  const capGeo = mergeGeometries(caps);
  vesselCol(capGeo, oxy);
  const capMat = mat(0xffffff, { vertexColors: true, roughness: 0.35, clearcoat: 0.5, clippingPlanes: [cutPlane] });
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
  // Undulating layers: every vertex shifts by a wave that depends only on its original height, so layers stay in contact
  const layer = (y0, y1, color, o) => {
    const g = new THREE.BoxGeometry(12, y1 - y0, 4, 48, 1, 12).translate(0, (y0 + y1) / 2, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), k = THREE.MathUtils.clamp((p.getY(i) + 3) / 3.85, 0, 1);
      p.setY(i, p.getY(i) + k * (0.1 * Math.sin(x * 1.3 + z * 0.9) + 0.06 * Math.sin(x * 3.1 - z * 1.7)));
    }
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat(color, o));
  };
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
  show('asthma', new THREE.Mesh(wobble(wobTube(bPath, 0.42, 0.3, 0.15, 4), 0.03, 4, 6), mat(0xc9524f)));
  show('asthma', new THREE.Mesh(wobble(wobTube(bPath, 1.0, 0.78, 0.2, 5), 0.07, 3, 7), mat(0xe58a86, { opacity: 0.35, depthWrite: false })));
  // Emphysema: walls between alveoli broken down → a few large, torn air spaces, fewer capillaries
  const big = [], capE = [];
  SAC_CENTERS.forEach((c, i) => {
    for (const [o, r] of [[V(0.5, 0.3, 0.2), 2.2], [V(-0.7, -0.5, -0.3), 1.7]]) {
      const p = c.clone().add(o);
      big.push(wobble(new THREE.SphereGeometry(r, 36, 24, i + r, Math.PI * 1.55), 0.14, 1.4, i + r).translate(p.x, p.y, p.z));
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
