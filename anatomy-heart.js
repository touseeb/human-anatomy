import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildParametricSurface, buildTaperedTube, v3 } from './geom-helpers.js';
import { makeTissueTextures, makeValveTexture } from './textures.js';
import { grain, LOOK, tissue } from './realism.js';
import { loadBP3D, loadShaded } from './load-bp3d.js';

/**
 * Builds an anatomically proportioned real-scale adult human heart (1 unit = 1 cm).
 * Uses the real BodyParts3D segmented heart mesh (assets/heart_organui.glb) with
 * coronal cutaway clipping for the "Inside" zoom level, paired with sculpted organic
 * valves, chordae tendineae, papillary muscles, trabeculae, septa, and conducting tissue.
 */
// Fitted to the Z-Anatomy skeleton: at 91% the heart rests on the diaphragm's central tendon,
// the aortic arch tops out ~2.5 cm below the jugular notch, and it fits between sternum and spine.
export const HEART_SCALE = 0.91;

export function createHumanHeart() {
  const loads = []; // the three model files, fetched by build()
  const heart = new THREE.Group();
  heart.scale.setScalar(HEART_SCALE);
  const parts = {};
  const layer = { outer: [], inner: [] };

  const atriaGroup = new THREE.Group();
  const ventGroup = new THREE.Group();
  const rootGroup = new THREE.Group();
  const realHeartGroup = new THREE.Group();
  heart.add(rootGroup, atriaGroup, ventGroup, realHeartGroup);

  const realLeaflets = [];
  const originalInterior = [];
  const avLeaflets = [];
  const slLeaflets = [];
  const nodesById = {};
  const clippableMats = [];
  const coronaryMats = [];
  const cavityMeshes = [];

  // Coronal section plane in heart-local space (normal points posteriorly: -Z)
  // Unclipped when constant >= 9 cm; sliced open when constant ~ 2.2 cm.
  const cutPlane = new THREE.Plane(new THREE.Vector3(0.08, -0.04, -1).normalize(), 9.0);

  // light maps: the material colour decides the hue, these only add fibres
  const redTex = makeTissueTextures('#f4dfdb', '#a85c58', 7);
  const blueTex = makeTissueTextures('#e6e8f2', '#8389a8', 13);
  const cutTex = makeTissueTextures('#efd2cd', '#96504c', 21);
  const valveMap = makeValveTexture();

  const makeMat = (color, { tex = null, roughness = 0.36, clearcoat = 0.42, bumpScale = 0.1, emissive = 0, clip = false } = {}) =>
    new THREE.MeshPhysicalMaterial({
      color,
      map: tex?.map ?? null,
      bumpMap: tex?.bumpMap ?? null,
      bumpScale: tex ? bumpScale : 0,
      roughness,
      metalness: 0.02,
      clearcoat,
      clearcoatRoughness: 0.28,
      emissive,
      transparent: true,
      side: THREE.DoubleSide,
      clippingPlanes: clip ? [cutPlane] : [],
      clipShadows: clip,
    });

  function reg(id, mesh, kind, parent = rootGroup) {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive ? mesh.material.emissive.getHex() : 0;
    (parts[id] ??= []).push(mesh);
    if (kind) layer[kind].push(mesh);
    parent.add(mesh);
    return mesh;
  }

  const OPEN_ANGLE = 0.48; // how far a real leaflet swings, radians

  // ---------- 1. Load Real BodyParts3D Segmented Heart (assets/heart_organui.glb) ----------
  const SCALE = 5.4; // Converts BodyParts3D normalized units -> real cm (~12 cm heart body)
  let organLoaded = false;

  loads.push(() => loadShaded(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), './assets/heart_organui.glb').then(
    gltf => {
      const model = gltf.scene;
      model.scale.setScalar(SCALE);

      model.traverse(obj => {
        if (!obj.isMesh) return;
        const name = obj.name;

        // Solid cavity filler meshes: hide when zoomed Inside so the sliced real wall cavities show!
        if (name === 'right-ventricle' || name === 'left-ventricle') {
          obj.visible = false;
          cavityMeshes.push(obj);
          return;
        }

        let id = name;
        let color = 0xa6312d;
        let tex = redTex;
        let shouldClip = false;

        if (name === 'right-atrium') {
          id = 'right-atrium';
          color = 0x873b4e;
          tex = blueTex;
          shouldClip = true;
        } else if (name === 'left-atrium') {
          id = 'left-atrium';
          color = 0xb84640;
          tex = redTex;
          shouldClip = true;
        } else if (name === 'ventricular-wall') {
          id = 'left-ventricle'; // Raycaster splits RV vs LV dynamically by IV septum X!
          color = LOOK.heart.color;
          tex = cutTex;
          shouldClip = true;
        } else if (name === 'ascending-aorta' || name === 'aortic-arch') {
          id = 'aorta';
          color = 0xc63a32;
          tex = redTex;
        } else if (name === 'pulmonary-trunk') {
          id = 'pulmonary-artery';
          color = 0x4568a8;
          tex = blueTex;
        } else if (name === 'superior-vena-cava') {
          id = 'superior-vena-cava';
          color = 0x40619e;
          tex = blueTex;
        } else if (name === 'left-coronary' || name === 'right-coronary') {
          id = name;
          color = 0xd4312a;
          tex = null;
        }

        // grain: world-space mottling + micro bump + rim subsurface, like the other organs (realism.js)
        const mat = grain(makeMat(color, {
          tex,
          roughness: name.includes('coronary') ? 0.3 : 0.36,
          clearcoat: 0.45,
          bumpScale: 0.08,
          clip: shouldClip,
        }), { bump: 0.22, scale: 1.8, mottle: 0.1, sss: 0.32, ...(/atrium|wall/.test(name) && { pattern: LOOK.heart.pattern, second: LOOK.heart.second }) });
        obj.material = mat;
        if (shouldClip) clippableMats.push(mat);
        if (name.includes('coronary')) coronaryMats.push(mat);

        obj.userData.id = id;
        obj.userData.meshKey = name;
        obj.userData.baseEmissive = 0;
        (parts[id] ??= []).push(obj);
        if (name === 'ventricular-wall') {
          // Allow highlighting ventricular-wall when either ventricle is selected
          (parts['right-ventricle'] ??= []).push(obj);
        }
        layer.outer.push(obj);
      });

      realHeartGroup.add(model);
      organLoaded = true;
    },
  ).catch(err => console.error('Failed to load assets/heart_organui.glb:', err)));

  // ---------- 2. Complementary Vessels omitted in BodyParts3D subset (IVC, Pulmonary Veins, Arch Branches) ----------
  const vesselFallback = [];
  const addVessel = (id, color, pts, rStart, rEnd = rStart) => {
    const geo = buildTaperedTube(pts, u => rStart + (rEnd - rStart) * u, 28, 16);
    const mesh = reg(id, new THREE.Mesh(geo, makeMat(color, { tex: color === 0x40619e ? blueTex : redTex, roughness: 0.36 })), 'outer', rootGroup);
    vesselFallback.push(mesh);
    return mesh;
  };
  // Inferior Vena Cava entering lower-posterior right atrium
  addVessel('inferior-vena-cava', 0x40619e, [[-3.7, -3.0, -0.5], [-3.8, -5.8, -0.9], [-3.8, -9.2, -1.2]], 1.15, 1.1);
  // 4 Pulmonary Veins entering posterior left atrium
  for (const pts of [
    [[-4.8, 0.6, -2.1], [-2.5, 0.2, -2.2], [-0.5, -0.2, -2.1]],
    [[-4.6, -1.0, -2.3], [-2.4, -1.0, -2.3], [-0.5, -1.0, -2.2]],
    [[5.0, 0.8, -1.8], [3.4, 0.3, -2.0], [1.6, -0.2, -2.1]],
    [[4.8, -0.9, -2.1], [3.2, -1.0, -2.2], [1.6, -1.0, -2.2]],
  ]) addVessel('pulmonary-veins', 0xc6413b, pts, 0.54, 0.6);
  // Aortic Arch branches (Brachiocephalic, Left Common Carotid, Left Subclavian)
  addVessel('aorta', 0xc63a32, [[-1.0, 6.2, -0.4], [-2.0, 8.6, -0.6], [-2.7, 10.6, -0.7]], 0.56, 0.46);
  addVessel('aorta', 0xc63a32, [[-0.5, 6.8, -1.3], [-0.4, 9.2, -1.3], [-0.3, 11.0, -1.2]], 0.42, 0.35);
  addVessel('aorta', 0xc63a32, [[-0.2, 6.6, -2.4], [0.6, 9.0, -2.1], [1.3, 10.6, -1.7]], 0.46, 0.4);
  // Descending thoracic aorta continuation
  addVessel('aorta', 0xc63a32, [[0.1, 4.4, -5.6], [0.4, 0.5, -5.4], [0.5, -5.8, -5.1], [1.0, -9.6, -4.8]], 1.12, 1.02);
  // Left & Right Pulmonary Artery bifurcation branches
  addVessel('pulmonary-artery', 0x4568a8, [[0.9, 4.4, 1.6], [3.2, 4.3, 0.4], [5.8, 3.8, -0.8]], 0.88, 0.82);
  addVessel('pulmonary-artery', 0x4568a8, [[0.9, 4.4, 1.6], [-1.5, 4.2, 0.1], [-4.2, 4.0, -1.0], [-6.2, 3.7, -1.4]], 0.88, 0.82);

  // Real great vessels with their ends joined to the body's (tools/atlas/heart-joins.mjs). They sit in the still
  // `heart` group, not a beating one, so no join to the body opens during the cycle.
  const VESSEL_COLORS = { aorta: 0xc63a32, 'pulmonary-veins': 0xc63a32, 'pulmonary-artery': 0x4568a8, 'superior-vena-cava': 0x40619e, 'inferior-vena-cava': 0x40619e };
  const replaced = ['ascending-aorta', 'aortic-arch', 'superior-vena-cava']; // organ meshes the joined file contains, cut and re-ended
  let joined = false;
  loads.push(() => loadBP3D('./assets/heart-joins.glb').then(records => {
    for (const { name, geometry } of records) {
      const id = name.split('|')[0], color = VESSEL_COLORS[id];
      const mat = grain(makeMat(color, { tex: color === 0xc63a32 ? redTex : blueTex }), { bump: 0.14, scale: 1.8, mottle: 0.09, sss: 0.3 });
      reg(id, new THREE.Mesh(geometry, mat), 'outer', heart);
    }
    for (const mesh of vesselFallback) mesh.visible = false;
    joined = true;
  }).catch(err => console.warn('Using sculpted heart vessels', err)));

  function dropReplaced() {
    if (!joined) return;
    for (const mesh of layer.outer.filter(m => replaced.includes(m.userData.meshKey))) {
      mesh.removeFromParent();
      for (const list of [layer.outer, parts[mesh.userData.id]]) list.splice(list.indexOf(mesh), 1);
    }
  }

  // ---------- Pericardium: a sac that follows the real chambers at a small gap, opened at the front to show the heart ----------
  const sac = new THREE.Group();
  sac.visible = false; // main.js shows it in the Heart view only
  heart.add(sac);
  function addPericardium() {
    const p = new THREE.Vector3(), pts = [], box = new THREE.Box3(), toHeart = new THREE.Matrix4();
    heart.updateWorldMatrix(true, true);
    for (const m of layer.outer.filter(m => /atrium|wall/.test(m.userData.meshKey ?? ''))) {
      const a = m.geometry.attributes.position; toHeart.copy(heart.matrixWorld).invert().multiply(m.matrixWorld);
      for (let i = 0; i < a.count; i += 2) { pts.push(p.fromBufferAttribute(a, i).applyMatrix4(toHeart).clone()); box.expandByPoint(p); }
    }
    if (!pts.length) return;
    // reach of the heart by direction: rows = angle away from the front, columns = around that axis
    const c = box.getCenter(new THREE.Vector3()), R = 36, C = 72, row = u => (u * Math.PI) / R, idx = (i, j) => i * C + ((j + C) % C);
    let r = new Float32Array((R + 1) * C);
    for (const q of pts) {
      q.sub(c); const l = q.length(), i = Math.round(Math.acos(q.z / l) / Math.PI * R), j = Math.round((Math.atan2(q.y, q.x) / (2 * Math.PI)) * C);
      for (let y = Math.max(0, i - 1); y <= Math.min(R, i + 1); y++) for (let x = -1; x <= 1; x++) { const k = idx(y, j + x + C); r[k] = Math.max(r[k], l); }
    }
    for (const y of [0, R]) r.fill(Math.max(...r.subarray(y * C, y * C + C)), y * C, y * C + C);
    const need = r.slice();
    for (let n = 0; n < 14; n++) { // smooth, but never into the heart
      const s = new Float32Array(r.length);
      for (let i = 0; i <= R; i++) for (let j = 0; j < C; j++) s[idx(i, j)] = Math.max(need[idx(i, j)], (r[idx(i, j)] * 2 + r[idx(i, j - 1)] + r[idx(i, j + 1)] + r[idx(Math.max(0, i - 1), j)] + r[idx(Math.min(R, i + 1), j)]) / 6);
      r = s;
    }
    const at = (i, j) => { const th = row(i), ph = (j / C) * 2 * Math.PI, l = r[idx(i, j)] + 0.25; return [c.x + Math.sin(th) * Math.cos(ph) * l, c.y + Math.sin(th) * Math.sin(ph) * l, c.z + Math.cos(th) * l]; };
    const open = 14, pos = [], tri = [];
    for (let i = open; i <= R; i++) for (let j = 0; j < C; j++) pos.push(...at(i, j));
    for (let i = 0; i < R - open; i++) for (let j = 0; j < C; j++) { const a = idx(i, j), b = idx(i, j + 1), d = idx(i + 1, j), e = idx(i + 1, j + 1); tri.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals();
    const shell = new THREE.Mesh(g, tissue(0xe6c9a8, { opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, bump: 0.15 })); shell.renderOrder = 3;
    const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: C }, (_, j) => new THREE.Vector3(...at(open, j))), true), 200, 0.09, 8, true), tissue(0xe9cfae));
    for (const m of [shell, rim]) { m.userData.id = 'pericardium'; m.userData.baseEmissive = 0; (parts.pericardium ??= []).push(m); sac.add(m); }
  }

  // ---------- 3. Sculpted Organic Internal Anatomy (Level 2 "Inside") ----------

  /**
   * Builds a sculpted concave fibrous AV valve leaflet anchored at pivot (x = 0 -> annulus).
   */
  function buildSculptedAVLeaflet(r, arcSpan) {
    const anchorR = r * 0.92;
    return buildParametricSurface(
      14,
      16,
      (u, thRaw) => {
        const s = (thRaw / (Math.PI * 2)) * 2 - 1; // -1..1
        const ang = s * arcSpan * 0.5;
        const edgePinch = 1 - u * 0.28;
        const rad = r * (0.94 - u * 0.84 * (1 - 0.18 * s * s));
        const billow = Math.sin(u * Math.PI * 0.85) * r * 0.22;
        const pleat = Math.cos(s * Math.PI * 2.5) * 0.03 * u;
        const z = u * r * 0.48 + billow + pleat;
        const thick = (1 - u * 0.7) * 0.04;
        return [
          rad * Math.cos(ang * edgePinch) - anchorR,
          rad * Math.sin(ang * edgePinch) + thick * 0.2,
          z,
        ];
      },
      { capBottom: false, capTop: false, weldSeam: false },
    );
  }

  /**
   * Builds a realistic watch-pocket semilunar cusp anchored at pivot (x = 0 -> annulus).
   */
  function buildSemilunarPocket(r, arcSpan) {
    const anchorR = r * 0.92;
    return buildParametricSurface(
      14,
      16,
      (u, thRaw) => {
        const s = (thRaw / (Math.PI * 2)) * 2 - 1;
        const ang = s * arcSpan * 0.5;
        const wallZ = (1 - s * s) * r * 0.52;
        const rad = r * (0.95 - u * 0.88 * (1 - s * s * 0.65));
        const pocketDepth = Math.sin(u * Math.PI) * r * 0.24 * (1 - s * s);
        const nodule = u > 0.82 && Math.abs(s) < 0.2 ? 0.05 : 0;
        return [
          rad * Math.cos(ang) - anchorR,
          rad * Math.sin(ang),
          wallZ * (1 - u) + u * r * 0.65 - pocketDepth + nodule,
        ];
      },
      { capBottom: false, capTop: false, weldSeam: false },
    );
  }

  /**
   * Builds a fluted organic papillary muscle cone rooted into the ventricular wall.
   */
  function buildPapillaryMuscle(base, tip, rBase = 0.36, rTip = 0.14) {
    const bV = v3(base);
    const tV = v3(tip);
    const axis = tV.clone().sub(bV).normalize();
    const ref = Math.abs(axis.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const uVec = new THREE.Vector3().crossVectors(axis, ref).normalize();
    const wVec = new THREE.Vector3().crossVectors(axis, uVec).normalize();

    return buildParametricSurface(16, 16, (u, th) => {
      const c = new THREE.Vector3().lerpVectors(bV, tV, u);
      const flare = u < 0.25 ? (1 - u / 0.25) * 0.18 : 0;
      const flute = 1 + 0.14 * Math.sin(5 * th + u * 2.5);
      const rad = (rBase * (1 - u) + rTip * u + flare) * flute;
      return [
        c.x + rad * (Math.cos(th) * uVec.x + Math.sin(th) * wVec.x),
        c.y + rad * (Math.cos(th) * uVec.y + Math.sin(th) * wVec.y),
        c.z + rad * (Math.cos(th) * uVec.z + Math.sin(th) * wVec.z),
      ];
    });
  }

  function buildAnatomicalValve(id, pos, toward, r, cusps, isAV, parentGroup) {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.lookAt(v3(pos).add(v3(toward)));

    // Saddle-shaped scalloped fibrous annulus (no rigid flat torus)
    const ringPts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ringPts.push([Math.cos(a) * r, Math.sin(a) * r, Math.cos(a * 2) * r * 0.08]);
    }
    const annulusGeo = buildTaperedTube(ringPts, () => r * 0.065, 32, 8);
    const annulusMat = makeMat(0xe5d7be, { map: valveMap, roughness: 0.42, clearcoat: 0.25 });
    reg(id, new THREE.Mesh(annulusGeo, annulusMat), 'inner', g);

    const span = (Math.PI * 2) / cusps;
    for (let i = 0; i < cusps; i++) {
      const a = i * span + (cusps === 2 ? Math.PI * 0.45 : 0.25);
      const seat = new THREE.Group();
      seat.rotation.z = a;

      const pivot = new THREE.Group();
      pivot.position.set(r * 0.92, 0, 0);
      const cuspGeo = isAV ? buildSculptedAVLeaflet(r, span * 0.92) : buildSemilunarPocket(r, span * 0.92);
      const cuspMat = makeMat(0xf2e6cf, { roughness: 0.32, clearcoat: 0.45 });
      cuspMat.map = valveMap;
      const cusp = reg(id, new THREE.Mesh(cuspGeo, cuspMat), 'inner', pivot);
      originalInterior.push(cusp);

      seat.add(pivot);
      g.add(seat);
      (isAV ? avLeaflets : slLeaflets).push({ pivot, r });
    }

    parentGroup.add(g);
    return g;
  }

  // Exact BodyParts3D valve positions (cm)
  buildAnatomicalValve('tricuspid-valve', [-2.55, -1.55, 1.85], [1.6, -2.5, 1.4], 1.35, 3, true, ventGroup);
  buildAnatomicalValve('bicuspid-valve', [0.55, -1.4, -0.55], [1.4, -2.6, 1.2], 1.22, 2, true, ventGroup);
  buildAnatomicalValve('pulmonary-semilunar', [0.75, 1.35, 3.2], [0.1, 1.0, -0.45], 1.02, 3, false, rootGroup);
  buildAnatomicalValve('aortic-semilunar', [-0.6, -0.35, 0.6], [-0.25, 1.0, 0.15], 1.08, 3, false, rootGroup);

  // Fluted papillary muscles + delicate fanning chordae tendineae
  const chordMat = makeMat(0xf3ece0, { roughness: 0.42, clearcoat: 0.25 });
  const papSpecs = [
    // RV papillary muscles -> Tricuspid valve cusps
    {
      id: 'tricuspid-valve',
      base: [-0.2, -5.3, 3.2],
      tip: [-1.1, -3.5, 2.7],
      targets: [[-2.0, -2.1, 2.3], [-2.5, -2.3, 1.8], [-2.9, -2.0, 2.2]],
    },
    {
      id: 'tricuspid-valve',
      base: [-2.7, -4.6, 1.8],
      tip: [-2.6, -3.2, 1.8],
      targets: [[-3.1, -2.0, 1.5], [-2.5, -2.1, 1.4], [-2.2, -2.2, 2.1]],
    },
    // LV anterior & posterior papillary muscles -> Mitral valve cusps
    {
      id: 'bicuspid-valve',
      base: [3.2, -5.2, 1.4],
      tip: [2.1, -3.4, 0.6],
      targets: [[1.2, -2.0, 0.1], [0.8, -2.2, -0.3], [1.1, -2.1, -0.8]],
    },
    {
      id: 'bicuspid-valve',
      base: [2.3, -5.0, -0.6],
      tip: [1.5, -3.4, -0.8],
      targets: [[0.4, -2.2, -1.0], [0.8, -2.1, -0.9], [0.3, -2.0, -0.3]],
    },
  ];
  for (const p of papSpecs) {
    originalInterior.push(reg('papillary-muscles', new THREE.Mesh(buildPapillaryMuscle(p.base, p.tip), makeMat(0x882427, { tex: cutTex })), 'inner', ventGroup));
    for (const tgt of p.targets) {
      const mid = [
        (p.tip[0] + tgt[0]) * 0.5 + 0.04,
        (p.tip[1] + tgt[1]) * 0.5,
        (p.tip[2] + tgt[2]) * 0.5 + 0.04,
      ];
      const chordGeo = buildTaperedTube([p.tip, mid, tgt], u => 0.032 * (1 - u * 0.25), 10, 6);
      originalInterior.push(reg('chordae-tendineae', new THREE.Mesh(chordGeo, chordMat), 'inner', ventGroup));
    }
  }

  // The BodyParts3D AV leaflet meshes carry their own branching chordae tendineae. CORD_START = depth along the
  // valve normal (cm) where each leaflet sheet ends and only strands are left (measured by slicing the file).
  const CORD_START = { 2421: 2.47, 2433: 2.23, 2436: 1.89, 2420: 2.66, 2432: 2.93 };
  const cords = [];
  // Splits a leaflet into sheet and cords. The cords are morphed (valve shut / open) so their top stays on the
  // swinging leaflet and their ends stay in the beating papillary muscle.
  function splitCords(geo, start, normal, papillary, anchor, axis) {
    const pos = geo.getAttribute('position'), index = geo.index.array, sheet = [], strands = [];
    const P = i => new THREE.Vector3().fromBufferAttribute(pos, i);
    const muscle = papillary.flatMap(g => {
      const a = g.getAttribute('position');
      return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i));
    });
    const nearest = (p, list) => Math.sqrt(list.reduce((best, m) => Math.min(best, m.distanceToSquared(p)), Infinity));
    const gaps = Array.from({ length: pos.count }, (_, i) => nearest(P(i), muscle)); // to the papillary muscles
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]];
      // the second test catches the strands that reach a muscle sitting higher than the others
      const leaf = tri.reduce((sum, v) => sum + P(v).dot(normal), 0) / 3 < start && tri.every(v => gaps[v] > 0.8);
      (leaf ? sheet : strands).push(...tri);
    }
    const onSheet = new Set(sheet), used = [...new Set(strands)], at = new Map(used.map((v, i) => [v, i]));
    const junction = used.filter(v => onSheet.has(v)).map(P);
    const q = new THREE.Quaternion().setFromAxisAngle(axis, OPEN_ANGLE), shut = [], open = [];
    for (const v of used) {
      const p = P(v), up = nearest(p, junction);
      const w = onSheet.has(v) ? 1 : gaps[v] / (gaps[v] + up || 1); // 1 = moves with the leaflet, 0 = with the muscle
      shut.push(...p.clone().multiplyScalar(THREE.MathUtils.lerp(0.955, 1.013, w)).toArray()); // the two groups' scales in systole
      open.push(...p.clone().lerp(p.clone().sub(anchor).applyQuaternion(q).add(anchor), w).toArray());
    }
    const cordGeo = new THREE.BufferGeometry();
    cordGeo.setAttribute('position', new THREE.Float32BufferAttribute(shut, 3));
    cordGeo.setIndex(strands.map(v => at.get(v)));
    cordGeo.computeVertexNormals();
    cordGeo.morphAttributes.position = [new THREE.Float32BufferAttribute(open, 3)];
    const sheetGeo = geo.clone().setIndex(sheet);
    console.assert(sheet.length && strands.length, 'heart: a leaflet was not split into sheet and chordae');
    return { sheetGeo, cordGeo };
  }

  // Source leaflets and papillary muscles share the exact coordinate system of
  // heart_organui.glb. Keep the sculpted version available if the asset fails.
  const valveNormals = {
    'tricuspid-valve': [1.6, -2.5, 1.4],
    'bicuspid-valve': [1.4, -2.6, 1.2],
    'pulmonary-semilunar': [0.1, 1.0, -0.45],
    'aortic-semilunar': [-0.25, 1.0, 0.15],
  };
  loads.push(() => loadShaded(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), './assets/heart-interior-bp3d.glb').then(gltf => {
    const meshes = [];
    gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const groups = {};
    for (const o of meshes) {
      const key = o.name.split('|')[0];
      o.geometry.name = o.name.split('|')[1];
      (groups[key] ??= []).push(o.geometry);
    }
    if (!Object.keys(valveNormals).every(id => groups[id]?.length)) {
      console.warn('Incomplete heart interior asset; keeping sculpted anatomy');
      return;
    }
    const papillaries = { 'tricuspid-valve': groups['papillary-r'] ?? [], 'bicuspid-valve': groups['papillary-l'] ?? [] };
    for (const [id, direction] of Object.entries(valveNormals)) {
      const geometries = groups[id];
      const centre = new THREE.Vector3();
      const boxes = geometries.map(geo => {
        geo.computeVertexNormals();
        geo.computeBoundingBox();
        const c = geo.boundingBox.getCenter(new THREE.Vector3());
        centre.add(c);
        return c;
      });
      centre.multiplyScalar(1 / boxes.length);
      const normal = new THREE.Vector3(...direction).normalize();
      geometries.forEach((geo, i) => {
        const radial = boxes[i].clone().sub(centre);
        radial.addScaledVector(normal, -radial.dot(normal)).normalize();
        if (radial.lengthSq() < 0.01) radial.set(1, 0, 0);
        const axis = new THREE.Vector3().crossVectors(normal, radial).normalize();
        const pivot = new THREE.Group();
        const anchor = boxes[i].clone().addScaledVector(radial, 0.45);
        pivot.position.copy(anchor);
        rootGroup.add(pivot);
        const av = id === 'tricuspid-valve' || id === 'bicuspid-valve';
        let sheet = geo;
        if (av) {
          const { sheetGeo, cordGeo } = splitCords(geo, CORD_START[geo.name], normal, papillaries[id], anchor, axis);
          sheet = sheetGeo;
          cords.push(reg('chordae-tendineae', new THREE.Mesh(cordGeo, chordMat.clone()), 'inner', heart));
        }
        const mesh = new THREE.Mesh(sheet, makeMat(0xf2e6cf, { roughness: 0.32, clearcoat: 0.45 }));
        mesh.material.map = valveMap;
        mesh.position.copy(anchor).multiplyScalar(-1);
        reg(id, mesh, 'inner', pivot);
        realLeaflets.push({ pivot, axis, av });
      });
    }
    for (const side of ['r', 'l']) {
      const id = side === 'r' ? 'tricuspid-valve' : 'bicuspid-valve';
      for (const geo of groups['papillary-' + side] ?? []) {
        geo.computeVertexNormals();
        reg('papillary-muscles', new THREE.Mesh(geo, grain(makeMat(0x882427, { tex: cutTex }),
          { bump: 0.14, scale: 2, mottle: 0.08, sss: 0.3 })), 'inner', ventGroup);
      }
    }
    for (const mesh of originalInterior) mesh.visible = false;
  }).catch(err => console.warn('Using sculpted heart interior', err)));

  // Trabeculae carneae (organic muscular ridges inside RV & LV cavities)
  const trabeculae = [
    { id: 'right-ventricle', pts: [[2.1, -6.2, 2.9], [0.8, -5.5, 2.6], [-0.4, -4.4, 2.3]] },
    { id: 'right-ventricle', pts: [[1.4, -5.8, 3.6], [0.1, -4.6, 3.3], [-1.1, -3.4, 2.9]] },
    { id: 'left-ventricle', pts: [[3.4, -5.9, 1.6], [3.6, -4.2, 0.8], [2.9, -2.5, 0.2]] },
    { id: 'left-ventricle', pts: [[2.9, -5.6, -0.2], [3.2, -3.8, -0.8], [2.4, -2.2, -1.2]] },
  ];
  for (const tb of trabeculae) {
    const geo = buildTaperedTube(tb.pts, u => 0.14 + 0.07 * Math.sin(u * Math.PI * 3), 18, 8);
    reg(tb.id, new THREE.Mesh(geo, makeMat(0x8a2528, { tex: cutTex })), 'inner', ventGroup);
  }

  // Organic Interatrial Septum with depressed Fossa Ovalis (no rectangular BoxGeometry!)
  const iasGeo = buildParametricSurface(20, 24, (u, th) => {
    const r = u * 1.45;
    const lx = r * Math.cos(th);
    const ly = r * Math.sin(th) * 1.1;
    // Thin oval central fossa ovalis (u < 0.45), thicker raised muscular limbus around it
    const fossaDip = u < 0.48 ? 0.07 : 0.16 + 0.08 * Math.sin(((u - 0.48) / 0.52) * Math.PI);
    const lz = fossaDip * Math.sin(th * 0.5 + u); // slight organic saddle
    // Rotate into interatrial septum plane between RA and LA around [-2.1, -0.9, -0.4]
    return [
      -2.1 + lx * 0.55 + lz * 0.82,
      -0.9 + ly,
      -0.4 - lx * 0.82 + lz * 0.55,
    ];
  });
  reg('interatrial-septum', new THREE.Mesh(iasGeo, makeMat(0x94383f, { tex: cutTex })), 'inner', atriaGroup);

  // Interventricular Septum subendocardial highlight strip (overlays the real BodyParts3D IV septum)
  const ivsGeo = buildParametricSurface(18, 16, (u, th) => {
    const c = new THREE.Vector3().lerpVectors(v3([2.2, -5.8, 2.3]), v3([-0.1, -0.5, 1.5]), u);
    const w = 1.2 + Math.sin(u * Math.PI * 0.8) * 0.6;
    const thick = 0.48;
    const lx = thick * Math.cos(th);
    const lz = w * Math.sin(th);
    return [c.x + lx * 0.82 + lz * 0.56, c.y, c.z - lx * 0.56 + lz * 0.82];
  });
  const ivsMat = makeMat(0x992a2c, { tex: cutTex, roughness: 0.42 });
  ivsMat.opacity = 0.4;
  reg('interventricular-septum', new THREE.Mesh(ivsGeo, ivsMat), 'inner', ventGroup);

  // ---------- 4. Flush Subendocardial Conducting System ----------
  const condMat = () => makeMat(0xe8b923, { roughness: 0.34, clearcoat: 0.3, emissive: 0x5c4200 });
  const makeNodePatch = (id, pos, scale, rot, parent) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 12), condMat());
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    nodesById[id] = m;
    return reg(id, m, 'inner', parent);
  };
  makeNodePatch('sa-node', [-3.7, 2.6, 0.3], [0.55, 1.4, 0.45], [0, 0.3, -0.2], atriaGroup);
  makeNodePatch('av-node', [-2.0, -1.2, 0.4], [0.75, 0.6, 0.4], [0, 0.5, 0], atriaGroup);

  const hisRoot = [-0.15, -1.1, 1.35];
  nodesById['av-bundle'] = [];
  nodesById['purkinje-fibres'] = [];
  const addCondStrand = (id, pts, rStart, rEnd, parent) => {
    const m = reg(id, new THREE.Mesh(buildTaperedTube(pts, u => rStart + (rEnd - rStart) * u, 22, 8), condMat()), 'inner', parent);
    nodesById[id].push(m);
    return m;
  };
  addCondStrand('av-bundle', [[-2.0, -1.2, 0.4], [-1.0, -1.15, 0.9], hisRoot], 0.085, 0.075, rootGroup);
  addCondStrand('av-bundle', [hisRoot, [0.95, -2.7, 1.65], [2.2, -5.2, 1.9]], 0.075, 0.045, ventGroup);
  addCondStrand('av-bundle', [hisRoot, [0.45, -2.9, 2.25], [1.5, -5.4, 2.8]], 0.075, 0.045, ventGroup);

  for (const pts of [
    [[2.2, -5.2, 1.9], [3.6, -5.4, 1.6], [4.0, -3.5, 0.9], [3.3, -1.6, 0.1]],
    [[2.2, -5.2, 1.9], [3.0, -5.0, 0.2], [2.8, -3.1, -0.9], [2.1, -1.6, -1.3]],
    [[1.5, -5.4, 2.8], [0.1, -5.1, 3.2], [-1.3, -3.6, 2.9], [-1.9, -2.0, 2.1]],
    [[1.5, -5.4, 2.8], [-0.4, -4.6, 2.2], [-1.6, -3.0, 1.7]],
  ]) addCondStrand('purkinje-fibres', pts, 0.045, 0.022, ventGroup);

  // ---------- 5. Blood flow: red blood cells streaming through the real chambers ----------
  // Each path runs vein → atrium → AV valve → ventricle → semilunar valve → artery.
  // Speeds follow Doppler waveforms (aorta / pulmonary artery peak ≈ 60 cm/s in systole and
  // near-still in diastole; venae cavae continuous with systolic + diastolic waves; ventricles
  // fill in an early (E) wave and an atrial kick (A)), slowed by FLOW_TIME so cells can be
  // followed by eye. Cells in the centre of the lumen move faster than at the wall (laminar flow).
  const RIGHT_PATH = [
    [-2.55, -1.55, 1.85], // tricuspid valve
    [-1.0, -4.3, 2.8],
    [0.5, -3.2, 3.4],
    [0.75, 1.35, 3.2], // pulmonary valve
    [0.9, 4.4, 1.6],
  ];
  const TRICUSPID = RIGHT_PATH[0], PULMONARY = RIGHT_PATH[3];
  const MITRAL = [0.55, -1.4, -0.55], AORTIC = [-0.6, -0.35, 0.6];
  // radii: lumen radius (cm) of the inflow vessel, the chambers, the outflow vessel
  const FLOWS = [
    { oxy: false, radii: [0.75, 1.0, 0.6], av: TRICUSPID, sl: PULMONARY, pts: [[-3.9, 6.2, 0.2], [-3.85, 2.8, 0.3], [-3.7, -0.8, 1.1], ...RIGHT_PATH, [3.2, 4.3, 0.4], [5.8, 3.8, -0.8]] },
    { oxy: false, radii: [0.8, 1.0, 0.6], av: TRICUSPID, sl: PULMONARY, pts: [[-4.0, -8.6, -0.1], [-4.0, -6.6, 0.2], [-3.7, -1.4, 0.9], ...RIGHT_PATH, [-1.5, 4.2, 0.1], [-6.2, 3.7, -1.4]] },
    { oxy: true, radii: [0.38, 1.0, 0.75], av: MITRAL, sl: AORTIC, pts: [[5.0, 0.8, -1.8], [2.4, -0.1, -2.0], [0.4, -0.7, -1.5], MITRAL, [2.3, -4.2, 0.6], [2.6, -5.2, 1.1], [1.1, -2.6, 0.6], AORTIC, [-1.1, 2.4, 0.9], [-0.9, 5.2, -0.4], [-0.3, 5.4, -2.8], [-0.2, 0.5, -5.6], [-0.8, -6.9, -3.9], [-1.2, -8.9, -2.9]] },
    { oxy: true, radii: [0.38, 1.0, 0.4], av: MITRAL, sl: AORTIC, pts: [[-4.8, 0.6, -2.1], [-1.5, 0.0, -2.0], [0.2, -0.7, -1.5], MITRAL, [2.0, -4.1, 0.5], [0.9, -2.3, 0.6], AORTIC, [-1.1, 2.4, 0.9], [-1.0, 5.8, -0.4], [-1.3, 7.8, -0.2], [-1.8, 9.5, -0.1]] },
  ];
  const SAMPLES = 240;
  const flows = FLOWS.map(f => {
    const curve = new THREE.CatmullRomCurve3(f.pts.map(v3));
    const frames = curve.computeFrenetFrames(SAMPLES, false);
    const pts = Array.from({ length: SAMPLES + 1 }, (_, i) => curve.getPointAt(i / SAMPLES));
    const nearestU = (target, from = 0) => {
      const p = v3(target);
      let best = from;
      let bestD = Infinity;
      for (let i = Math.ceil(from * SAMPLES); i <= SAMPLES; i++) {
        const d = pts[i].distanceToSquared(p);
        if (d < bestD) { bestD = d; best = i / SAMPLES; }
      }
      return best;
    };
    const uAV = nearestU(f.av);
    return { ...f, frames, pts, len: curve.getLength(), uAV, uSL: nearestU(f.sl, uAV) };
  });
  const smooth = THREE.MathUtils.smoothstep;
  const lumen = (f, u) => {
    const r = THREE.MathUtils.lerp(f.radii[0], f.radii[1], smooth(u, f.uAV - 0.14, f.uAV - 0.03));
    return THREE.MathUtils.lerp(r, f.radii[2], smooth(u, f.uSL - 0.02, f.uSL + 0.04));
  };

  // Biconcave disc (Evans–Fung red-cell profile), drawn ~400× life size so it is visible
  const CELL_R = 0.17;
  const rbcProfile = [];
  const halfThick = p => CELL_R * Math.sqrt(Math.max(0, 1 - p * p)) * (0.207 + 2.003 * p * p - 1.123 * p ** 4);
  for (let i = 0; i <= 12; i++) rbcProfile.push(new THREE.Vector2((CELL_R * i) / 12, halfThick(i / 12)));
  for (let i = 12; i >= 0; i--) rbcProfile.push(new THREE.Vector2((CELL_R * i) / 12, -halfThick(i / 12)));

  const cells = [];
  for (const f of flows) {
    const n = Math.round(f.len * 7);
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(Math.random()); // uniform over the lumen cross-section
      const a = Math.random() * Math.PI * 2;
      cells.push({
        f,
        u: Math.random(),
        ox: Math.cos(a) * rr,
        oy: Math.sin(a) * rr,
        laminar: Math.max(0.25, 2 * (1 - rr * rr)) * (0.9 + Math.random() * 0.2), // Poiseuille: centre ≈ 2× mean
        axis: new THREE.Vector3().randomDirection(),
        spin: (0.6 + Math.random() * 1.6) * (Math.random() < 0.5 ? -1 : 1),
        angle: Math.random() * Math.PI * 2,
      });
    }
  }
  const cellMesh = new THREE.InstancedMesh(
    new THREE.LatheGeometry(rbcProfile, 16),
    new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, emissive: 0x0c0c0c }),
    cells.length,
  );
  const OXY = new THREE.Color(0xd42a2a), DEOXY = new THREE.Color(0x34408f);
  cells.forEach((c, i) => cellMesh.setColorAt(i, (c.f.oxy ? OXY : DEOXY).clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.1)));
  cellMesh.frustumCulled = false; // instances move far from the geometry's own bounds
  cellMesh.visible = false;
  heart.add(cellMesh);
  const dots = [cellMesh];

  const FLOW_TIME = 0.16; // slow motion: real speeds would cross the heart in a fraction of a second
  const cellM = new THREE.Matrix4();
  const cellQ = new THREE.Quaternion();
  const cellP = new THREE.Vector3();
  const ONE = new THREE.Vector3(1, 1, 1);
  function moveCells(dt, phase, atrialC, ventC) {
    // Cardiac cycle: 0–0.125 atrial systole, 0.125–0.5 ventricular systole, 0.5–1 diastole
    const eWave = phase >= 0.5 && phase < 0.72 ? Math.sin(((phase - 0.5) / 0.22) * Math.PI) : 0;
    const venous = 14 + 14 * ventC + 10 * eWave - 10 * atrialC; // cm/s, S and D forward waves
    const filling = 6 + 60 * eWave + 40 * atrialC; // AV inflow: E wave + atrial kick
    const ejection = 4 + 62 * ventC; // ventricle → artery
    const arterial = 3 + 63 * ventC; // peak ≈ 66 cm/s in systole
    cells.forEach((c, i) => {
      const { f } = c;
      const v = c.u < f.uAV ? venous : c.u < f.uSL ? Math.max(filling, ejection) : arterial;
      c.u = (c.u + (v * c.laminar * FLOW_TIME * dt) / f.len) % 1;
      const s = c.u * SAMPLES;
      const i0 = Math.min(SAMPLES - 1, Math.floor(s));
      const r = lumen(f, c.u);
      cellP.lerpVectors(f.pts[i0], f.pts[i0 + 1], s - i0)
        .addScaledVector(f.frames.normals[i0], c.ox * r)
        .addScaledVector(f.frames.binormals[i0], c.oy * r);
      c.angle += c.spin * dt * (1 + v / 30);
      cellQ.setFromAxisAngle(c.axis, c.angle);
      cellMesh.setMatrixAt(i, cellM.compose(cellP, cellQ, ONE));
    });
    cellMesh.instanceMatrix.needsUpdate = true;
  }

  function updateCycle(t, dt, flowOn) {
    const phase = (t % 0.8) / 0.8;
    const atrialC = phase < 0.13 ? Math.sin((phase / 0.13) * Math.PI) : 0;
    atriaGroup.scale.setScalar(1 - 0.036 * atrialC);

    const ventC = phase >= 0.125 && phase < 0.5
      ? Math.sin(((phase - 0.125) / 0.375) * Math.PI)
      : 0;
    ventGroup.scale.setScalar(1 - 0.048 * ventC);
    rootGroup.scale.setScalar(1 + 0.014 * ventC);
    realHeartGroup.scale.setScalar(1 - 0.032 * ventC);

    // Valve kinematics: AV open in diastole/atrial systole; SL open in ventricular systole
    const avOpen = 1 - Math.min(1, ventC * 1.45);
    for (const { pivot } of avLeaflets) pivot.rotation.y = -0.05 + 0.48 * avOpen;
    const slOpen = Math.min(1, ventC * 1.4);
    for (const { pivot } of slLeaflets) pivot.rotation.y = -0.1 + 0.52 * slOpen;

    for (const { pivot, axis, av } of realLeaflets) {
      pivot.quaternion.setFromAxisAngle(axis, (av ? avOpen : slOpen) * OPEN_ANGLE);
    }
    for (const m of cords) m.morphTargetInfluences[0] = avOpen;

    // Conducting wave glow
    const saGlow = phase < 0.12 ? 0.5 + 0.5 * Math.sin((phase / 0.12) * Math.PI) : 0;
    const avGlow = phase >= 0.08 && phase < 0.22 ? Math.sin(((phase - 0.08) / 0.14) * Math.PI) : 0;
    const purkGlow = phase >= 0.15 && phase < 0.32 ? Math.sin(((phase - 0.15) / 0.17) * Math.PI) : 0;
    if (nodesById['sa-node']) nodesById['sa-node'].material.emissiveIntensity = 1 + saGlow * 2.2;
    if (nodesById['av-node']) nodesById['av-node'].material.emissiveIntensity = 1 + avGlow * 2.2;
    for (const m of nodesById['av-bundle'] ?? []) m.material.emissiveIntensity = 1 + avGlow * 2.0;
    for (const m of nodesById['purkinje-fibres'] ?? []) m.material.emissiveIntensity = 1 + purkGlow * 2.4;

    if (flowOn) moveCells(dt, phase, atrialC, ventC);
    return phase;
  }

  /**
   * Updates coronal slice plane and opacities as the camera zooms from Body -> Heart -> Inside.
   */
  function setDisplayState(nearT, flowOn) {
    // Sweep coronal cut plane from +9.0 cm (intact heart) -> +2.1 cm (sliced chambers open)
    // Clipping planes are world-space, so scale the heart-local constant
    cutPlane.constant = THREE.MathUtils.lerp(9.0, 2.1, nearT) * HEART_SCALE;

    // Coronary vessels fade away during cutaway so they don't float over the slice
    const corOp = flowOn ? 0.28 : Math.max(0, 1 - nearT * 1.3);
    for (const m of coronaryMats) {
      m.opacity = corOp;
      m.depthWrite = corOp > 0.9;
    }

    // Outer vessels/walls stay opaque unless blood flow X-ray is active;
    // pulmonary trunk fades slightly at Inside so semilunar valves remain unobstructed.
    for (const m of layer.outer) {
      if (coronaryMats.includes(m.material)) continue;
      if (clippableMats.includes(m.material)) {
        m.material.opacity = flowOn ? 0.28 : 1;
        m.material.depthWrite = !flowOn;
      } else if (m.userData.id === 'pulmonary-artery') {
        const paOp = flowOn ? 0.24 : 1 - 0.68 * nearT;
        m.material.opacity = paOp;
        m.material.depthWrite = paOp > 0.9;
      } else {
        const vesselOp = flowOn ? 0.26 : 1 - 0.25 * nearT;
        m.material.opacity = vesselOp;
        m.material.depthWrite = vesselOp > 0.9;
      }
    }

    // Hide solid cavity placeholders (used only if GLB still loading)
    if (organLoaded) {
      for (const c of cavityMeshes) c.visible = false;
    }
  }

  return { heart, parts, layer, dots, sac, build: () => Promise.all(loads.map(load => load())).then(dropReplaced).then(addPericardium), updateCycle, setDisplayState };
}
