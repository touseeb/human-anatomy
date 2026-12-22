import { LOOK, tissue } from './realism.js';
import { bake, loadBP3D } from './load-bp3d.js';
import * as THREE from 'three';
import { createKidneyInset, KIDNEY_INSET } from './anatomy-kidney-inset.js';
import { createNephron, NEPHRON_C } from './anatomy-nephron.js';

export { KIDNEY_INSET, NEPHRON_C };

/**
 * Real-scale urinary system (1 unit = 1 cm), all real meshes in place: kidneys, adrenals, renal vessels and pelvis, ureters,
 * bladder and urethra from organs.glb; abdominal aorta and inferior vena cava from the Blood vessels organ (vessels.glb).
 * Zoom levels: 0 Body · 1 Kidneys + urinary tract · 2 Inside (sectioned kidney inset) · 3 Nephron inset.
 * Call build(ctRoot) once organs.glb is in place. Bladder fills and empties (micturition); urine drops run down the ureters.
 */
export function createKidney() {
  const group = new THREE.Group();
  const inset = createKidneyInset(), neph = createNephron();
  group.add(inset.group, neph.group);
  const parts = {}, anchors = {}, notes = [...neph.notes];
  const organTargets = [];
  const MID_X = -2.2;
  const add = (src, to) => { for (const [id, arr] of Object.entries(src)) (to[id] ??= []).push(...arr); };
  add(neph.parts, parts); add(neph.anchors, anchors);
  const targetsAt = [organTargets, organTargets, inset.targets, neph.targets];

  const organ = new THREE.Group(); // the real-scale part: shown at levels 0 and 1
  group.add(organ);
  let built = false, cond = 'healthy';
  const ctxMeshes = [], detail = []; // detail: ureters, vessels, hila (levels ≥ 1 of the kidney organ only)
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
  const centre = g => g.boundingBox.getCenter(new THREE.Vector3());
  const verts = g => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i));
  const mean = a => a.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(a.length);
  // Centre line of a tube-shaped mesh from its top end: the mean of each ring of vertices, ring by ring along the mesh edges
  const traceTube = g => {
    const v = verts(g), ix = g.index.array, next = v.map(() => new Set()), rings = [];
    for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { next[ix[i + a]].add(ix[i + b]); next[ix[i + b]].add(ix[i + a]); }
    let ring = [v.reduce((b, p, i) => (p.y > v[b].y ? i : b), 0)];
    for (const seen = new Set(ring); ring.length;) {
      rings.push(mean(ring.map(i => v[i])));
      ring = [...new Set(ring.flatMap(i => [...next[i]]))].filter(i => !seen.has(i));
      ring.forEach(i => seen.add(i));
    }
    console.assert(rings.length > 20, 'kidney: tube mesh is in pieces', rings.length);
    return new THREE.CatmullRomCurve3(rings.filter((_, i) => i % 3 === 0 || i === rings.length - 1));
  };
  // Only the part of a vessel below y (the abdomen)
  const below = (g, y) => {
    const p = g.attributes.position, ix = g.index.array, keep = [];
    for (let i = 0; i < ix.length; i += 3) if (Math.max(p.getY(ix[i]), p.getY(ix[i + 1]), p.getY(ix[i + 2])) < y) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(keep);
    return g;
  };

  // ---- state for the animation ----
  let bladder = null, ureters = [], dropsU, urethraCurve, dropsE, stones, time = 0, clock = 0, rightKidney = null;
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3();

  async function build(ctRoot) {
    const [trunks] = await Promise.all([loadBP3D('./assets/vessels.glb', /FJ(3427|3441|3659)$/), inset.build()]); // aorta; upper and lower vena cava
    add(inset.parts, parts); add(inset.anchors, anchors); notes.push(...inset.notes);
    const G = n => bake(ctRoot.getObjectByName(n));
    const need = ['left', 'right'].flatMap(s => ['kidney_', 'adrenal_gland_', 'ureter_', 'renal_pelvis_', 'renal_artery_', 'renal_vein_'].map(n => n + s)).concat('urinary_bladder', 'urethra').filter(n => !ctRoot.getObjectByName(n));
    if (need.length) return console.error('kidney: meshes missing in organs.glb', need);
    for (const n of ['kidney_left', 'kidney_right', 'urinary_bladder', 'adrenal_gland_left', 'adrenal_gland_right']) ctRoot.getObjectByName(n).visible = false; // the body's plain ghosts
    const part = (id, g, color, o, list) => {
      const m = reg(id, new THREE.Mesh(g, mat(color, o)));
      list.push(m);
      return m;
    };
    const DUCT = { roughness: 0.45 }, trunkV = {};
    for (const { name, geometry } of trunks) {
      const art = name.startsWith('descending-aorta');
      const m = part(art ? 'abdominal-aorta' : 'ivc-abd', below(geometry, -9), art ? 0xb83530 : 0x3b5e96, { roughness: 0.4, side: THREE.DoubleSide }, detail);
      (trunkV[m.userData.id] ??= []).push(...verts(geometry));
    }
    const trunkAt = (id, y) => mean(trunkV[id].filter(p => Math.abs(p.y - y) < 1));

    const kinfo = {}, ureterEnds = [];
    for (const side of ['right', 'left']) {
      const g = G('kidney_' + side), adrenal = G('adrenal_gland_' + side), ug = G('ureter_' + side), artery = G('renal_artery_' + side), vein = G('renal_vein_' + side);
      const mesh = part(side + '-kidney', g, LOOK.kidney.color, { ...LOOK.kidney }, ctxMeshes);
      if (side === 'right') rightKidney = mesh;
      part('adrenal', adrenal, 0xe2bb52, { roughness: 0.6 }, ctxMeshes);
      part('renal-artery', artery, 0xc0392b, DUCT, detail);
      part('renal-vein', vein, 0x3b5e96, DUCT, detail);
      part('renal-pelvis', G('renal_pelvis_' + side), 0xe9cf93, DUCT, detail);
      part('ureter', ug, 0xe9cf93, DUCT, detail);
      const curve = traceTube(ug), top = curve.getPoint(0);
      ureters.push(curve);
      ureterEnds.push(curve.getPoint(1));
      // hilum = the kidney's surface where the ureter leaves it
      const H = verts(g).reduce((b, p) => (p.distanceToSquared(top) < b.distanceToSquared(top) ? p : b));
      const hil = part('hilum', new THREE.SphereGeometry(0.85, 16, 12), 0xfff0c0, { opacity: 0.55, depthWrite: false }, detail);
      hil.position.copy(H);
      kinfo[side] = { box: g.boundingBox, c: centre(g), H, adrenal: centre(adrenal), artery: centre(artery), vein: centre(vein), ureterCurve: curve };
    }
    const urethra = G('urethra');
    part('urethra', urethra, 0xe9cf93, DUCT, detail);
    urethraCurve = traceTube(urethra);

    // bladder: the mesh is the full one; morph target 0 is the empty one. The wall at the ureters and the neck stays put, the dome sinks
    const bg = G('urinary_bladder'), bBox = bg.boundingBox.clone(), bCen = centre(bg), fixed = [...ureterEnds, urethraCurve.getPoint(0)], base = mean(fixed);
    const empty = new Float32Array(bg.attributes.position.count * 3);
    verts(bg).forEach((p, i) => p.lerp(base, 0.45 * THREE.MathUtils.smoothstep(Math.min(...fixed.map(f => f.distanceTo(p))), 0.5, 4)).toArray(empty, i * 3));
    bg.morphAttributes.position = [new THREE.BufferAttribute(empty, 3)];
    bladder = part('bladder', bg, 0xe7a894, { roughness: 0.55 }, ctxMeshes);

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
    for (const [pos, r] of [[kinfo.right.ureterCurve.getPointAt(0.34), 0.5], [kinfo.right.ureterCurve.getPointAt(0.03), 0.42]]) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), sm);
      m.position.copy(pos);
      stones.add(m);
    }
    organ.add(stones);

    // ---- label anchors (world) ----
    const L = kinfo.left, R = kinfo.right, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
    anchor('kidneys', v3((L.c.x + R.c.x) / 2, L.c.y, 5), false, [0]);
    anchor('right-kidney', v3(R.box.min.x - 0.2, R.c.y + 1.2, R.c.z + 3.8), true);
    anchor('left-kidney', v3(L.box.max.x + 0.2, L.c.y + 3, L.c.z + 3.8), false);
    anchor('adrenal', kinfo.right.adrenal.clone().add(v3(-1.0, 1.4, 1)), true);
    anchor('abdominal-aorta', trunkAt('abdominal-aorta', -27).add(v3(1.2, 0, 1.2)), false);
    anchor('ivc-abd', trunkAt('ivc-abd', -12).add(v3(-1.4, 0, 1.2)), true);
    anchor('renal-artery', L.artery.clone().add(v3(0, 0.8, 1)), false);
    anchor('renal-vein', R.vein.clone().add(v3(0, -0.8, 1.5)), true);
    anchor('hilum', L.H.clone().add(v3(0.6, -0.4, 1.5)), false);
    anchor('ureter', R.ureterCurve.getPointAt(0.6).add(v3(0, 0, 1)), true);
    anchor('bladder', v3(bCen.x + bBox.getSize(v3(0, 0, 0)).x / 2 + 0.3, bCen.y, bCen.z + 2), false);
    anchor('urethra', urethraCurve.getPointAt(0.6).add(v3(0.3, 0, 0.6)), false);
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
    bladder.morphTargetInfluences[0] = 1 - fill;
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
    if (!rightKidney) return;
    const k = c === 'calculi' ? 1.05 : 1; // swollen: grow about its own centre, so the ureter stays attached
    rightKidney.scale.setScalar(k);
    rightKidney.position.copy(centre(rightKidney.geometry)).multiplyScalar(1 - k);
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
