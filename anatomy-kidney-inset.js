import * as THREE from 'three';
import { buildTaperedTube } from './geom-helpers.js';
import { loadBP3D } from './load-bp3d.js';
import { tissue, fibre } from './realism.js';

/**
 * Sectioned LEFT kidney, hilum facing the viewer's left, magnified ×1.5 and placed beside the body. Real meshes (HuBMAP Visible Human
 * male, CC BY 4.0) from assets/kidney-section.glb, built by tools/atlas/kidney-section.mjs: capsule, cortex and columns are cut on one plane
 * through the hilum and closed there; the 9 pyramids, papillae, calyces and pelvis are whole. Drawn: the vessels and the stones.
 * Local frame (cm of the real kidney): x right, y up, z towards the viewer; the cut face is z = 0.
 */
export const KIDNEY_INSET = new THREE.Vector3(62, -34, 0);
const MAG = 1.5;

export function createKidneyInset() {
  const group = new THREE.Group();
  group.position.copy(KIDNEY_INSET);
  group.scale.setScalar(MAG);
  const parts = {}, targets = [], anchors = {}, notes = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const world = p => p.clone().multiplyScalar(MAG).add(KIDNEY_INSET);
  const anchor = (id, p, left = false) => (anchors[id] ??= []).push({ pos: world(p), left, levels: [2] });
  const reg = (id, mesh) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive.getHex();
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    group.add(mesh);
    return mesh;
  };
  const mkTube = (id, pts, r0, r1, m) => reg(id, new THREE.Mesh(buildTaperedTube(pts, u => THREE.MathUtils.lerp(r0, r1, u), 32, 12), m));

  const stones = new THREE.Group();
  stones.visible = false;
  group.add(stones);
  let flows = null, urine = [], time = 0, cond = 'healthy', swell = 0;
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3();

  async function build() {
    group.updateWorldMatrix(true, false); // fibre() reads world positions
    const SOLID = { opacity: 1, transparent: false, side: THREE.DoubleSide };
    const LOOK = {
      capsule: ['capsule', () => tissue(0xf1d9cc, SOLID)],
      cortex: ['cortex', () => tissue(0x96402f, { ...SOLID, mottle: 0.2 })],
      'cortex-cut': ['cortex', () => tissue(0xa34a38, { ...SOLID, mottle: 0.25, scale: 5, bump: 0.12, clearcoat: 0.25 })],
      'renal-columns': ['renal-columns', () => tissue(0xa5503f, SOLID)],
      'renal-columns-cut': ['renal-columns', () => tissue(0xb8644f, { ...SOLID, mottle: 0.2, scale: 5, bump: 0.12, clearcoat: 0.25 })],
      sinus: ['hilum', () => tissue(0xe3cf92, SOLID)],
      medulla: ['medulla', mesh => fibre(tissue(0x74211f, SOLID), mesh, { tendon: 0x74211f })],
      papilla: ['medulla', () => tissue(0x9a4438, SOLID)],
      'renal-pelvis': ['renal-pelvis'], 'calyx-major': ['calyces'], 'calyx-minor': ['calyces'], ureter: ['ureter'],
    };
    LOOK['capsule-cut'] = LOOK.capsule;
    const URINE = () => tissue(0xf0dfa6, SOLID), at = {}, box = {};
    for (const { name, geometry: g } of await loadBP3D('./assets/kidney-section.glb')) {
      const [kind, n] = name.split('|'), [id, look] = LOOK[kind];
      const mesh = new THREE.Mesh(g, URINE());
      if (look) mesh.material = look(mesh); // fibre() needs the finished mesh
      if (!look) { // urine side: morph target 0 = swollen by 0.12 cm (blockage), so every part stays on its papilla
        const nor = g.attributes.normal, d = new Float32Array(nor.count * 3);
        for (let i = 0; i < d.length; i++) d[i] = g.attributes.position.array[i] + nor.array[i] * 0.12;
        g.morphAttributes.position = [new THREE.BufferAttribute(d, 3)];
        mesh.updateMorphTargets();
        urine.push(mesh);
      }
      reg(id, mesh);
      (at[kind] ??= {})[n ?? ''] = g.boundingBox.getCenter(V());
      (box[kind] ??= {})[n ?? ''] = g.boundingBox;
      if (kind === 'ureter') at.ureterEnds = [topOf(g, 1), topOf(g, -1)];
    }

    // urine: papilla → minor calyx → its major calyx → pelvis → ureter
    const [uTop, uEnd] = at.ureterEnds, pelvis = at['renal-pelvis'].L, near = (p, set) => Object.values(set).reduce((a, b) => (b.distanceTo(p) < a.distanceTo(p) ? b : a));
    const urinePaths = Object.entries(at['calyx-minor']).map(([k, p]) => new THREE.CatmullRomCurve3([at.papilla[k], p, near(p, at['calyx-major']), pelvis, uTop, uEnd]));

    // vessels, drawn: in through the hilum, then one branch in each column between two neighbouring pyramids, just in front of the cut
    const artM = tissue(0xc0392b, SOLID), veinM = tissue(0x3b5e96, SOLID), gate = V(box.cortex[''].min.x - 0.2, pelvis.y + 0.6, 0);
    const root = { a: V(gate.x + 0.6, gate.y + 0.9, 0.55), v: V(gate.x + 0.6, gate.y + 0.2, 0.45) };
    mkTube('renal-artery', [V(gate.x - 4, gate.y + 2, 0.6), V(gate.x - 1.8, gate.y + 1.3, 0.6), root.a], 0.3, 0.24, artM);
    mkTube('renal-vein', [V(gate.x - 4, gate.y + 0.4, 0.5), V(gate.x - 1.8, gate.y + 0.3, 0.5), root.v], 0.4, 0.3, veinM);
    const ring = Object.values(at.medulla).sort((a, b) => Math.atan2(b.y, b.x + 1.2) - Math.atan2(a.y, a.x + 1.2)), arteryPaths = [], veinPaths = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const m = ring[i].clone().add(ring[i + 1]).multiplyScalar(0.5).setZ(0), out = m.clone().sub(V(-1.2, 0, 0)).normalize(), side = V(-out.y, out.x, 0);
      for (const [k, off, mat, id, list] of [['a', 0.09, artM, 'renal-artery', arteryPaths], ['v', -0.09, veinM, 'renal-vein', veinPaths]]) {
        const pts = [root[k], root[k].clone().lerp(m, 0.5).addScaledVector(side, off).setZ(0.35), m.clone().addScaledVector(side, off).setZ(0.08), m.clone().addScaledVector(out, 0.9).addScaledVector(side, off).setZ(0.04)];
        if (k === 'v') pts.reverse(); // blood returns towards the hilum
        mkTube(id, pts, k === 'v' ? 0.06 : 0.1, k === 'v' ? 0.12 : 0.05, mat);
        list.push(new THREE.CatmullRomCurve3(pts));
      }
    }

    // calculi (shown by the Condition menu): in the pelvis, two calyces and the ureter's start
    const stoneM = tissue(0xcdbb86, { ...SOLID, roughness: 0.95, clearcoat: 0 }), major = Object.values(at['calyx-major']);
    [[pelvis, 0.42], [major[0], 0.26], [major[2], 0.24], [uTop, 0.22]].forEach(([p, r], i) => {
      const g = new THREE.IcosahedronGeometry(r, 1), q = g.attributes.position;
      for (let k = 0; k < q.count; k++) q.setXYZ(k, q.getX(k) * (1 + 0.18 * Math.sin(k * 12.9 + i)), q.getY(k) * (1 + 0.15 * Math.cos(k * 7.3)), q.getZ(k));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, stoneM);
      m.position.copy(p).z += 0.55;
      stones.add(m);
    });

    const sph = new THREE.SphereGeometry(1, 8, 6);
    const mkFlow = (curves, per, color, size, speed, lift) => {
      const inst = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color }), curves.length * per);
      inst.frustumCulled = false;
      group.add(inst);
      return { inst, curves, per, size, speed, lift };
    };
    flows = {
      urine: mkFlow(urinePaths, 4, 0xf2c200, 0.08, 0.07, 0.5), // lifted in front of the closed ducts so the drops can be seen
      artery: mkFlow(arteryPaths, 3, 0xe03a2f, 0.07, 0.12, 0.1),
      vein: mkFlow(veinPaths, 3, 0x4a74c9, 0.07, 0.12, 0.1),
    };

    // labels sit on their parts
    const side = Object.values(at.medulla).reduce((a, b) => (b.x > a.x ? b : a)), top = box.capsule[''];
    anchor('capsule', V(at.capsule[''].x + 1.6, top.max.y - 0.9, 0));
    anchor('cortex', V(top.max.x - 0.35, 0.6, 0));
    anchor('medulla', side.clone().setZ(side.z + 0.8));
    anchor('renal-columns', seen('renal-columns'));
    anchor('calyces', seen('calyces'));
    anchor('renal-pelvis', seen('renal-pelvis'), true);
    anchor('hilum', V(gate.x + 0.5, pelvis.y + 2.2, 0), true);
    anchor('renal-artery', V(gate.x - 3, gate.y + 1.7, 0.6), true);
    anchor('renal-vein', V(gate.x - 3, gate.y + 0.35, 0.5), true);
    anchor('ureter', uEnd.clone().lerp(uTop, 0.3), true);
    notes.push({ text: 'Left kidney · cut open · 3D reference model, magnified ×1.5 · vessels drawn', pos: world(V(0, top.max.y + 1, 0)), levels: [2], cls: 'cap' });
  }

  // The point of a part that shows best from the front: of its vertices that nothing covers, the one with the most others within 0.5 cm
  function seen(id) {
    const ray = new THREE.Raycaster(), pts = [];
    group.updateMatrixWorld(true);
    for (const m of parts[id]) {
      const p = m.geometry.attributes.position, step = Math.ceil(p.count / 60);
      for (let i = 0; i < p.count; i += step) {
        const q = V().fromBufferAttribute(p, i);
        ray.set(world(q).setZ(KIDNEY_INSET.z + 20), V(0, 0, -1));
        if (ray.intersectObjects(targets, false)[0]?.object.userData.id === id) pts.push(q);
      }
    }
    console.assert(pts.length, 'kidney section: hidden part', id);
    const near = a => pts.filter(b => b.distanceTo(a) < 0.5).length;
    return pts.reduce((a, b) => (near(b) > near(a) ? b : a), pts[0] ?? V());
  }
  // mean of the 12 highest (dir 1) or lowest (dir −1) vertices
  function topOf(g, dir) {
    const p = g.attributes.position, v = Array.from({ length: p.count }, (_, i) => V().fromBufferAttribute(p, i)).sort((a, b) => dir * (b.y - a.y)).slice(0, 12);
    return v.reduce((s, q) => s.add(q), V()).divideScalar(v.length);
  }

  function update(dt, on) {
    if (on) time += dt;
    if (!group.visible || !flows) return;
    const calculi = cond === 'calculi';
    for (const [k, f] of Object.entries(flows)) {
      let i = 0;
      f.curves.forEach((c, ci) => {
        for (let j = 0; j < f.per; j++, i++) {
          let u = (time * f.speed + j / f.per + ci * 0.13) % 1;
          if (k === 'urine' && calculi) u = Math.min(u, 0.42 + 0.025 * ((ci + j) % 4)); // blocked: urine piles up behind the stone
          c.getPointAt(u, tmp);
          dummy.position.copy(tmp).z += f.lift;
          dummy.scale.setScalar(f.size);
          dummy.updateMatrix();
          f.inst.setMatrixAt(i, dummy.matrix);
        }
      });
      f.inst.instanceMatrix.needsUpdate = true;
    }
    swell = THREE.MathUtils.lerp(swell, calculi ? 1 : 0, Math.min(1, dt * 3)); // hydronephrosis
    for (const m of urine) m.morphTargetInfluences[0] = swell;
  }
  function setCondition(c) {
    cond = c;
    stones.visible = c === 'calculi';
  }

  return { group, parts, targets, anchors, notes, build, update, setCondition, center: KIDNEY_INSET };
}
