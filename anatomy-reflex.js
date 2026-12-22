import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';

/**
 * Knee-jerk reflex arc on the right leg of body.glb.
 * Hammer taps the patellar ligament → muscle spindle in the quadriceps (receptor) → afferent neuron up the
 * femoral nerve → dorsal root ganglion at the L3/L4 foramen → dorsal root up the canal → cord segments L3–L4
 * (vertebral level T11–T12) → synapse → efferent neuron back out → quadriceps contracts → leg kicks.
 * A magnified spinal-cord cross-section shows the monosynaptic arc in the grey matter.
 */
const MX = -2.2;
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep: ss } = THREE.MathUtils;
const CYCLE = 4;
const KNEE = V(-11, -87.5, -3); // knee axis (femoral condyles)
const QUADS = /^(Rectus_femoris_muscle|Vastus_(lateralis|medialis|intermedius)_muscle)/;
export const REFLEX_VIEW = { target: V(-19, -70, 1), dist: 150, dir: V(-0.42, 0.12, 0.9).normalize() };

export function createReflex() {
  const group = new THREE.Group();
  group.visible = false;
  const parts = {}, targets = [], anchors = {}, notes = [];
  const reg = (id, mesh, parent = group) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    parent?.add(mesh);
    return mesh;
  };
  const anchor = (id, pos, left = false) => (anchors[id] ??= []).push({ pos, left, levels: [5] });
  const note = (text, pos, cls = '') => notes.push({ text, pos, levels: [5], cls });
  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, ...o });
  const tube = (pts, r, seg = 64, rad = 8) => buildTaperedTube(pts.map(p => p.toArray()), () => r, seg, rad);
  const glow = c => mat(c, { emissive: c, emissiveIntensity: 1.3 });
  const AFF = 0x2f6fd0, EFF = 0xd23f3a;

  let kick = [], quads = [], shin, hammer, affCurve, effCurve, insetAff, insetEff, pulse, insetPulse, synFlash, built = false;
  let lastAngle = 0;

  function build(bodyRoot, zCanal) {
    if (built || !bodyRoot || !zCanal) return;
    built = true;
    bodyRoot.updateWorldMatrix(true, true);
    const box = new THREE.Box3(), c = V(0, 0, 0);
    bodyRoot.traverse(o => {
      if (!o.isMesh) return;
      box.setFromObject(o).getCenter(c);
      if (c.x >= MX) return;
      if (QUADS.test(o.name)) quads.push(o);
      else if (c.y < -88 && c.y > -130) {
        o.userData.m0 = o.matrix.clone();
        o.userData.pw = o.parent.matrixWorld.clone();
        o.userData.pwInv = o.parent.matrixWorld.clone().invert();
        kick.push(o);
      }
    });
    console.assert(quads.length === 4 && kick.length > 20, 'reflex: quadriceps / lower-leg meshes not found', quads.length, kick.length);
    for (const o of quads) {
      o.userData.id = 'effector';
      o.userData.baseEmissive = 0;
      targets.push(o);
    }
    parts.effector = quads;

    // Patellar ligament (no mesh in body.glb): patella apex → tibial tuberosity; rides with the shin
    shin = new THREE.Group();
    shin.matrixAutoUpdate = false;
    group.add(shin);
    const lig = tube([V(-10.6, -88.3, -0.35), V(-10.55, -90.2, -0.55), V(-10.45, -92.1, -1.25)], 0.55, 12, 12);
    lig.scale(1.6, 1, 0.55);
    lig.translate(-10.55 * (1 - 1.6), 0, -0.7 * (1 - 0.55));
    reg('reflex-arc', new THREE.Mesh(lig, mat(0xe9e1cf, { roughness: 0.4 })), shin);

    // Reflex hammer (Taylor): pivots at the hand, head swings down onto the ligament
    const HP = V(-10.5, -90, 13);
    hammer = new THREE.Group();
    hammer.position.copy(HP);
    group.add(hammer);
    const head = new THREE.CylinderGeometry(1.0, 1.0, 1.7, 3).rotateX(Math.PI).rotateZ(Math.PI / 2).translate(0, -0.35, -12.0);
    reg('reflex-arc', new THREE.Mesh(head, mat(0xd9534f, { roughness: 0.6 })), hammer);
    reg('reflex-arc', new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 11, 10).rotateX(Math.PI / 2).translate(0, -0.2, -5.6), mat(0xb8bcc2, { metalness: 0.8, roughness: 0.3 })), hammer);

    // Muscle spindle (stretch receptor) in rectus femoris, wrapped by the afferent ending
    const SP = V(-12.5, -61.5, 2.7);
    reg('receptor', new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.35, 2.2, 0.35).translate(SP.x, SP.y, SP.z), mat(0x8e44ad)));
    const coil = [];
    for (let i = 0; i <= 60; i++) { const a = i * 0.7; coil.push(V(SP.x + Math.cos(a) * 0.42, SP.y - 1.1 + i * 0.037, SP.z + Math.sin(a) * 0.42)); }
    reg('receptor', new THREE.Mesh(tube(coil, 0.07, 120, 6), mat(AFF)));

    // Afferent: spindle → femoral nerve → DRG at the L3/L4 foramen → dorsal root up the canal → cord (dorsal)
    const zc = zCanal, yF = -28.1, ySeg = -15.2;
    const DRG = V(MX - 2.1, yF, zc(yF) + 0.5);
    const femoral = [V(-11.6, -55, 3.2), V(-10.5, -48, 3.3), V(-9.4, -42, 2.8), V(-8.0, -37.5, 1.4), V(-6.4, -33, -0.6), V(-5.0, -29.6, -2.2)];
    const aff = [SP.clone().setY(SP.y + 1.1), ...femoral, DRG, V(MX - 0.9, yF + 0.5, zc(yF + 0.5)),
      ...[-24, -20, -17].map(y => V(MX - 0.75, y, zc(y) - 0.25)), V(MX - 0.32, ySeg, zc(ySeg) - 0.42)];
    const off = (p, dx, dz) => p.clone().add(V(dx, 0, dz));
    const eff = [V(MX - 0.32, ySeg - 0.2, zc(ySeg - 0.2) + 0.42), ...[-17, -20, -24].map(y => V(MX - 0.6, y, zc(y) + 0.3)), V(MX - 1.0, yF + 0.4, zc(yF + 0.4) + 0.4),
      off(DRG, -0.2, 0.7), ...femoral.slice().reverse().map(p => off(p, -0.45, 0.25)), V(-12.0, -57.5, 3.3)];
    affCurve = new THREE.CatmullRomCurve3(aff);
    effCurve = new THREE.CatmullRomCurve3(eff);
    reg('afferent-neuron', new THREE.Mesh(buildTaperedTube(affCurve.getSpacedPoints(220).map(p => p.toArray()), () => 0.26, 220, 8), mat(AFF)));
    reg('afferent-neuron', new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.45, 0.6, 0.45).translate(DRG.x, DRG.y, DRG.z), mat(0xe6b84c))); // DRG
    reg('efferent-neuron', new THREE.Mesh(buildTaperedTube(effCurve.getSpacedPoints(220).map(p => p.toArray()), () => 0.26, 220, 8), mat(EFF)));
    reg('efferent-neuron', new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8).scale(1.4, 0.5, 1).translate(-12.0, -57.5, 3.3), mat(EFF))); // motor end plate
    pulse = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), glow(0xffd24a));
    group.add(pulse);

    // ---------- magnified cross-section of the cord at L3–L4 (faces the reflex view) ----------
    const inset = new THREE.Group();
    inset.position.set(-58, -44, 3);
    inset.lookAt(inset.position.clone().add(REFLEX_VIEW.dir));
    inset.scale.setScalar(1.3);
    group.add(inset);
    const flat = (shape, color, z, o = {}) => new THREE.Mesh(new THREE.ShapeGeometry(shape, 48).translate(0, 0, z), mat(color, { roughness: 0.8, clearcoat: 0, side: THREE.DoubleSide, ...o }));
    const ell = (rx, ry, cx = 0, cy = 0) => new THREE.Shape().absellipse(cx, cy, rx, ry, 0, Math.PI * 2);
    inset.add(flat(ell(5.7, 4.5), 0xd9cfc2, -0.02)); // pia rim
    inset.add(flat(ell(5.55, 4.35), 0xf3ecdf, 0)); // white matter
    const half = [[0.35, 0.7], [0.9, 1.3], [1.5, 2.6], [1.85, 3.75], [2.3, 3.6], [2.0, 2.3], [1.9, 1.0], [2.6, 0.2], [3.1, -0.8], [3.2, -1.9], [2.7, -2.85], [1.6, -3.05], [1.0, -2.3], [0.5, -1.1], [0, -0.95]];
    const H = new THREE.Shape([...half, ...half.slice(0, -1).reverse().map(([u, v]) => [-u, v])].map(([u, v]) => new THREE.Vector2(u, v)));
    inset.add(flat(H, 0x9c8682, 0.02)); // grey matter
    inset.add(flat(ell(0.18, 0.18, 0, -0.1), 0x5a4a48, 0.04)); // central canal
    inset.add(flat(new THREE.Shape([[-0.12, -4.4], [0.12, -4.4], [0.05, -3.4], [-0.05, -3.4]].map(([u, v]) => new THREE.Vector2(u, v))), 0x8a7a72, 0.03)); // anterior median fissure
    const rootMat = mat(0xf2c94c, { roughness: 0.5, transparent: true, opacity: 0.42, depthWrite: false }); // sheath: fibres show through
    const P2 = (u, v, z = 0.08) => V(u, v, z);
    inset.add(new THREE.Mesh(tube([P2(1.9, 3.7), P2(3.4, 4.8), P2(5.0, 5.0), P2(6.5, 3.8), P2(7.6, 1.5), P2(10.2, 0.4)], 0.42, 48, 10), rootMat)); // dorsal root → spinal nerve
    inset.add(new THREE.Mesh(tube([P2(2.5, -3.2), P2(4.6, -3.1), P2(6.6, -1.2), P2(7.6, 1.2)], 0.42, 32, 10), rootMat)); // ventral root
    inset.add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(1.05, 0.75, 0.5).translate(5.1, 4.9, 0.1), rootMat)); // DRG
    const iAff = [P2(10.2, 0.75, 0.3), P2(7.7, 1.85, 0.3), P2(6.3, 4.1, 0.3), P2(5.1, 4.75, 0.3), P2(3.4, 4.75, 0.3), P2(1.9, 3.5, 0.3), P2(1.7, 1.6, 0.3), P2(2.0, -0.6, 0.3), P2(2.15, -1.55, 0.3)];
    const iEff = [P2(2.35, -2.05, 0.3), P2(2.8, -3.15, 0.3), P2(4.6, -2.75, 0.3), P2(6.6, -0.9, 0.3), P2(7.5, 1.0, 0.3), P2(10.2, 0.05, 0.3)];
    insetAff = new THREE.CatmullRomCurve3(iAff);
    insetEff = new THREE.CatmullRomCurve3(iEff);
    reg('afferent-neuron', new THREE.Mesh(tube(insetAff.getSpacedPoints(80), 0.13, 80, 6), mat(AFF)), inset);
    reg('afferent-neuron', new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10).translate(5.1, 5.15, 0.3), mat(AFF)), inset); // cell body in the DRG
        reg('efferent-neuron', new THREE.Mesh(tube(insetEff.getSpacedPoints(60), 0.13, 60, 6), mat(EFF)), inset);
    const mn = [new THREE.SphereGeometry(0.38, 14, 10).translate(2.3, -2.0, 0.35)];
    for (const a of [0.6, 1.9, 3.0, 4.2]) mn.push(tube([P2(2.3, -2.0, 0.35), P2(2.3 + Math.cos(a) * 0.85, -2.0 + Math.sin(a) * 0.75, 0.32)], 0.1, 4, 6));
    reg('efferent-neuron', new THREE.Mesh(mergeGeometries(mn), mat(EFF)), inset); // motor neuron in the ventral horn
    synFlash = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8).translate(2.2, -1.65, 0.45), glow(0xffd24a));
    insetPulse = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), glow(0xffd24a));
    inset.add(synFlash, insetPulse);
    // Leader from the section to the real cord segment
    const W = p => inset.localToWorld(p.clone());
    inset.updateMatrixWorld(true);
    const leader = new THREE.Line(new THREE.BufferGeometry().setFromPoints([W(P2(-1.5, 4.6)), V(MX - 0.6, ySeg, zc(ySeg))]), new THREE.LineDashedMaterial({ color: 0x5f6368, dashSize: 1, gapSize: 0.7 }));
    leader.computeLineDistances();
    group.add(leader);

    // ---------- labels ----------
    anchor('reflex-arc', V(-17.5, -90.5, 3), true);
    anchor('receptor', V(SP.x - 0.4, SP.y - 1.4, SP.z + 0.4), true);
    anchor('afferent-neuron', V(-10.2, -46.5, 3.6), false);
    anchor('efferent-neuron', V(-11.3, -52, 3.6), true);
    anchor('effector', V(-16.2, -72, 2.6), true);
    anchor('afferent-neuron', W(P2(9.4, 1.05, 0.4)), false);
    anchor('efferent-neuron', W(P2(5.6, -2.0, 0.4)), false);
    note('Spinal cord (L2–L4 segments) · cross-section, magnified', W(P2(1.5, -5.6)));
    note('Grey matter', W(P2(-1.9, 0.3, 0.2)));
    note('White matter', W(P2(-3.6, -2.6, 0.2)));
    note('Dorsal root ganglion', W(P2(5.1, 6.3, 0.3)));
    note('Synapse', W(P2(0.8, -1.5, 0.5)));
    note('Patellar ligament', V(-6.6, -91.5, 1));
    note('Hammer tap (stimulus)', V(-6.3, -84.0, 8));
  }

  // ---------- animation ----------
  const R = new THREE.Matrix4(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), M = new THREE.Matrix4();
  function setKick(a) {
    if (a === lastAngle) return;
    lastAngle = a;
    R.makeTranslation(KNEE.x, KNEE.y, KNEE.z).multiply(T1.makeRotationX(a)).multiply(T2.makeTranslation(-KNEE.x, -KNEE.y, -KNEE.z));
    for (const o of kick) {
      o.matrixAutoUpdate = a === 0;
      o.matrix.copy(a === 0 ? o.userData.m0 : M.copy(o.userData.pwInv).multiply(R).multiply(o.userData.pw).multiply(o.userData.m0));
      if (a === 0) o.matrix.decompose(o.position, o.quaternion, o.scale);
      o.matrixWorldNeedsUpdate = true;
    }
    shin.matrix.copy(R);
    shin.matrixWorldNeedsUpdate = true;
  }

  let time = 0;
  function update(dt, { on, active, selected }) {
    group.visible = active;
    if (!built) return '';
    if (!active) {
      setKick(0);
      if (selected !== 'effector') for (const o of quads) (o.userData.baseMat ?? o.material).emissive.setHex(0); // baseMat: the Muscles organ may have its own material on
      return '';
    }
    if (on) time += dt;
    const tc = on ? time % CYCLE : 3.9;
    hammer.rotation.x = tc < 0.25 ? 0.55 * (1 - (tc / 0.25) ** 2) : 0.55 * ss(tc, 0.25, 0.7);
    const a = (tc - 0.25) / 0.95, e = (tc - 1.4) / 0.95;
    pulse.visible = (a >= 0 && a < 1) || (e >= 0 && e < 1);
    insetPulse.visible = pulse.visible;
    if (a >= 0 && a < 1) {
      pulse.position.copy(affCurve.getPointAt(a));
      insetPulse.position.copy(insetAff.getPointAt(ss(a, 0.55, 1)));
    } else if (e >= 0 && e < 1) {
      pulse.position.copy(effCurve.getPointAt(e));
      insetPulse.position.copy(insetEff.getPointAt(ss(e, 0, 0.45)));
    }
    synFlash.visible = tc > 1.15 && tc < 1.5;
    const contract = ss(tc, 2.3, 2.5) * (1 - ss(tc, 2.9, 3.4));
    setKick(-0.22 * contract);
    for (const o of quads) {
      o.material.opacity = Math.max(o.material.opacity, 0.42);
      o.material.visible = true;
      if (selected !== 'effector') o.material.emissive.setRGB(0.55 * contract, 0.08 * contract, 0.02 * contract);
    }
    if (!on) return 'Knee-jerk reflex arc · turn on Impulses to animate';
    return tc < 0.25 ? 'Hammer taps the patellar ligament → quadriceps stretched'
      : tc < 1.15 ? 'Receptor fires → afferent (sensory) neuron → dorsal root → spinal cord'
        : tc < 1.4 ? 'Synapse in the grey matter (monosynaptic) · brain not needed'
          : tc < 2.35 ? 'Efferent (motor) neuron → ventral root → quadriceps'
            : tc < 3.4 ? 'Effector: quadriceps contracts → leg kicks forward'
              : 'Knee-jerk: stimulus + response = reflex arc';
  }

  return { group, parts, targets, anchors, notes, build, update };
}
