import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Neural and mechanical control of breathing:
 * brain stem with the respiratory rhythm centre (medulla), pneumotaxic centre (pons) and
 * chemosensitive area; carotid and aortic bodies; phrenic nerves carrying a pulse to the
 * diaphragm each inspiration; and the real rib cage + intercostal muscles from body.glb,
 * lifted and pushed forward on inspiration (pump-handle / bucket-handle motion).
 * Positions come from body.glb landmarks (the CT brain/cord drift ~2 cm at the head).
 */
export function buildRespControl({ bodyRoot, reg, anchor, mat, tubeGeo, group, parts, MX, diaphragmGeo }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const noRay = m => ((m.raycast = () => {}), m);
  const g = new THREE.Group(); // shown in lungs mode only
  group.add(g);
  const R = (id, mesh) => reg(id, mesh, g);

  // ---------- Brain stem (procedural, sits on the atlas at y ≈ 24.2) ----------
  const stemMat = mat(0xd8b7ae, { roughness: 0.6, opacity: 0.85, depthWrite: false });
  const medulla = new THREE.Mesh(tubeGeo([V(MX, 24.2, -3.15), V(MX, 25.6, -2.75), V(MX, 27.1, -2.3)], 0.6, 0.85, 12, 16), stemMat);
  R('rhythm-centre', medulla);
  const pons = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20).scale(1.5, 1.25, 1.15).translate(MX, 28.4, -1.75), mat(0xd9b2a8, { roughness: 0.6, opacity: 0.85, depthWrite: false }));
  R('pneumotaxic-centre', pons);
  // Context: midbrain above, cervical spinal cord below (not tappable)
  const ctx = mat(0xdcc4bc, { roughness: 0.6, opacity: 0.5, depthWrite: false });
  const cord = [V(MX, 24.3, -3.15), V(MX, 21, -3.55), V(MX, 18, -3.95), V(MX, 15, -4.3), V(MX, 12.5, -4.6)];
  g.add(noRay(new THREE.Mesh(tubeGeo([V(MX, 29.4, -1.9), V(MX, 30.4, -1.75), V(MX, 31.3, -1.6)], 0.95, 1.0, 6, 14), ctx)));
  g.add(noRay(new THREE.Mesh(tubeGeo(cord, 0.6, 0.55, 16, 12), ctx)));
  anchor('rhythm-centre', V(MX + 0.9, 25.5, -2.5), false);
  anchor('pneumotaxic-centre', V(MX + 1.6, 28.9, -1.5), false);

  // Glowing nuclei: rhythm centre (dorsal medulla) flashes with each inspiration
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
  const nuclei = noRay(new THREE.Mesh(mergeGeometries([-1, 1].map(s => new THREE.SphereGeometry(0.28, 12, 10).scale(1, 1.8, 1).translate(MX + 0.32 * s, 25.6, -2.95))), glowMat));
  g.add(nuclei);
  const pnMat = mat(0x6f8fd8, { roughness: 0.5 });
  R('pneumotaxic-centre', new THREE.Mesh(mergeGeometries([-1, 1].map(s => new THREE.SphereGeometry(0.26, 12, 10).translate(MX + 0.45 * s, 29.0, -2.35))), pnMat));
  // Chemosensitive area: patches on the ventro-lateral surface of the medulla
  const chemo = mergeGeometries([-1, 1].map(s => new THREE.SphereGeometry(0.32, 12, 10).scale(0.6, 1.3, 0.35).translate(MX + 0.5 * s, 25.2, -2.25)));
  R('chemosensitive-area', new THREE.Mesh(chemo, mat(0x2bb3a3, { roughness: 0.4 })));
  anchor('chemosensitive-area', V(MX - 0.8, 24.9, -2.1), true);

  // ---------- Peripheral chemoreceptors: carotid bodies at each carotid fork (C4), aortic bodies on the arch ----------
  const artMat = mat(0xc0392f, { roughness: 0.45, opacity: 0.8 });
  const bodyGeos = [];
  for (const s of [-1, 1]) {
    const fork = V(MX + 2.9 * s, 18.8, -1.0);
    g.add(noRay(new THREE.Mesh(tubeGeo([V(MX + 2.3 * s, 11.5, -0.6), V(MX + 2.7 * s, 15.5, -0.8), fork], 0.36, 0.33, 12, 10), artMat)));
    g.add(noRay(new THREE.Mesh(tubeGeo([fork, V(MX + 3.0 * s, 20.8, -1.6), V(MX + 3.1 * s, 22.8, -2.2)], 0.28, 0.25, 8, 10), artMat))); // internal carotid
    g.add(noRay(new THREE.Mesh(tubeGeo([fork, V(MX + 2.8 * s, 20.5, -0.4), V(MX + 2.6 * s, 22, 0.2)], 0.24, 0.2, 8, 10), artMat))); // external carotid
    bodyGeos.push(new THREE.SphereGeometry(0.27, 12, 10).translate(fork.x, fork.y + 0.05, fork.z - 0.32));
  }
  bodyGeos.push(new THREE.SphereGeometry(0.25, 12, 10).translate(-0.6, 7.25, -1.2), new THREE.SphereGeometry(0.22, 12, 10).translate(-1.4, 6.85, -0.4));
  R('chemoreceptors', new THREE.Mesh(mergeGeometries(bodyGeos), mat(0x9b59b6, { roughness: 0.4 })));
  anchor('chemoreceptors', V(MX + 3.4, 18.9, -1.0), false);

  // ---------- Phrenic nerves: C3–C5 → down the neck → beside the heart → diaphragm ----------
  const domeTop = (x, z) => {
    const p = diaphragmGeo.attributes.position;
    let best = null;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i) - x) < 1.2 && Math.abs(p.getZ(i) - z) < 1.2 && (!best || p.getY(i) > best.y)) best = V(p.getX(i), p.getY(i), p.getZ(i));
    }
    return best ?? V(x, -6, z);
  };
  const nerveMat = mat(0xf2c12e, { roughness: 0.4, emissive: 0x2a2000 });
  const nervePaths = [];
  for (const s of [-1, 1]) {
    const route = s < 0
      ? [V(MX - 1.8, 17.6, -3.2), V(MX - 3.0, 15, -1.6), V(MX - 3.6, 11, -0.6), V(-5.4, 6, 0.4), V(-6.3, 0, 1.0)]
      : [V(MX + 1.8, 17.6, -3.2), V(MX + 3.0, 15, -1.6), V(MX + 3.6, 11, -0.6), V(3.4, 6, 0.6), V(5.8, 0, 2.0)];
    const end = domeTop(route.at(-1).x, route.at(-1).z);
    const pts = [V(MX + 0.4 * s, 18.0, -3.9), ...route, end];
    R('phrenic-nerve', new THREE.Mesh(tubeGeo(pts, 0.12, 0.1, 40, 6), nerveMat));
    // The pulse starts in the rhythm centre and runs down the cord to C4, then out along the nerve
    nervePaths.push(new THREE.CatmullRomCurve3([V(MX, 25.6, -2.9), ...cord.slice(1, 3), ...pts]).getSpacedPoints(90));
  }
  anchor('phrenic-nerve', V(MX + 3.7, 12.5, -0.6), false);
  const pulse = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe066, depthTest: false, transparent: true }), 2);
  pulse.renderOrder = 11;
  pulse.frustumCulled = false;
  noRay(pulse);
  g.add(pulse);

  // ---------- Rib cage + intercostals (real body.glb meshes) ----------
  const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
  const cageRe = new RegExp(`^((${ORD.join('|')})_rib|Costal_cartilage_of_|Manubrium_of_sternum|Body_of_sternum|Xiphoid_process)`);
  const icRe = /^(External|Internal|Innermost)_intercostal_muscles/;
  const moving = [];
  bodyRoot.traverse(o => {
    if (!o.isMesh) return;
    const isCage = cageRe.test(o.name), isIC = icRe.test(o.name);
    if (!isCage && !isIC) return;
    moving.push(o);
    // Keep the body's own material (its opacity follows the thorax fade); register for labels/glow only
    const id = isCage ? 'rib-cage' : !o.name.startsWith('Innermost') ? 'intercostals' : null;
    if (!id) return;
    o.userData.id = id;
    o.userData.baseEmissive = 0;
    (parts[id] ??= []).push(o);
  });
  const cage = new THREE.Group();
  bodyRoot.add(cage);
  bodyRoot.updateMatrixWorld(true);
  for (const o of moving) cage.attach(o);
  cage.matrixAutoUpdate = false;
  const lateral = (id, filter, out) => {
    let best = null;
    for (const m of parts[id] ?? []) {
      const b = new THREE.Box3().setFromObject(m);
      if (filter(m, b) && (!best || Math.abs(b.max.x - MX) * out > Math.abs(best.x - MX) * out)) best = V(b.max.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
    }
    return best;
  };
  const rib5 = lateral('rib-cage', m => /^Fifth_rib/.test(m.name), 1);
  if (rib5) anchor('rib-cage', rib5.add(V(0.3, 1, 0)), false);
  // Intercostal label: most lateral point of the left external intercostals at mid-chest height
  let ic = null;
  for (const m of parts.intercostals ?? []) {
    if (!m.name.startsWith('External')) continue;
    const a = m.geometry.attributes.position, q = V(0, 0, 0);
    for (let i = 0; i < a.count; i++) {
      q.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
      if (Math.abs(q.y + 5) < 1 && (!ic || q.x > ic.x)) ic = q.clone();
    }
  }
  anchor('intercostals', (ic ?? V(14, -5, 0)).add(V(0.4, 0, 0)), false);

  const bodyW = bodyRoot.matrixWorld.clone(), bodyInv = bodyW.clone().invert();
  const W = new THREE.Matrix4();
  const ZS = -6.5; // costovertebral hinge plane (thoracic vertebral bodies)

  let glow = 0, pulseT = 1, wasInsp = false;
  const m4 = new THREE.Matrix4(), pp = new THREE.Vector3();
  function update(dt, v, insp, breathing, active) {
    // Inspiration lifts the ribs and sternum (ventral end up + forward) and widens the chest slightly
    const kx = 0.025 * v, ky = 0.06 * v, kz = 0.05 * v;
    W.set(1 + kx, 0, 0, -kx * MX, 0, 1, ky, -ky * ZS, 0, 0, 1 + kz, -kz * ZS, 0, 0, 0, 1);
    cage.matrix.multiplyMatrices(bodyInv, W).multiply(bodyW);
    cage.matrixWorldNeedsUpdate = true;

    if (insp && !wasInsp && breathing) pulseT = 0;
    wasInsp = insp;
    glow = breathing && insp ? 1 : Math.max(0, glow - dt * 1.6);
    glowMat.opacity = 0.25 + 0.75 * glow;
    pulseT = Math.min(1, pulseT + dt / 0.7);
    pulse.visible = active && pulseT < 1;
    if (pulse.visible) {
      nervePaths.forEach((P, i) => {
        pp.copy(P[Math.min(P.length - 1, Math.floor(pulseT * P.length))]);
        pulse.setMatrixAt(i, m4.makeTranslation(pp.x, pp.y, pp.z));
      });
      pulse.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    update,
    group: g,
  };
}
