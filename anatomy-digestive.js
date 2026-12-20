import { tissue } from './realism.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const VILLUS_C = new THREE.Vector3(-76, 40, 0);

/**
 * Digestive system (1 unit = 1 cm). Real BodyParts3D meshes (CC BY 4.0, DBCLS) from assets/digestive-bp3d.glb, built by
 * tools/bp3d/build_digestive.py: oesophagus, stomach, duodenum, jejunum + ileum, colon (ascending, transverse, descending, rectum,
 * ileocaecal junction), appendix, liver (hepatic segments), gall bladder, bile ducts, pancreas, tongue, submandibular glands.
 * The landmarks, labels and food-path centrelines (LM) come from the same script, so labels and paths exist before the GLB arrives;
 * every id gets a placeholder mesh at once and the real geometry is swapped in when the file loads.
 * Procedural (no BodyParts3D mesh): pharynx, parotid and sublingual glands (sculpted, lobulated), the villus inset.
 * Teeth: the real body.glb meshes (own solid copies at level 2).
 * Zoom levels: 0 Body · 1 Digestive tract · 2 Mouth and teeth · 3 Intestinal villus inset (magnified ×100, schematic).
 */
const LM = {"cx":-1.64,"eso":[[-2.21,15.07,-1.38],[-2.16,11.41,-2.58],[-2.12,8.77,-3.24],[-2.15,5.52,-3.9],[-2.15,2.98,-4.18],[-2.22,-0.25,-3.95],[-1.95,-3.43,-3.48],[-1.82,-6.4,-2.62],[-1.77,-9.12,-1.23],[-0.76,-11.93,0.52]],"sto":[[-0.76,-11.93,0.52],[-0.44,-12.68,0.69],[1.6,-13.68,2.7],[1.22,-14.6,2.97],[0.58,-18.67,4.15],[0.42,-19.69,4.45]],"duo":[[0.1,-22.04,2.91],[-1.27,-21.88,2.98],[-2.43,-23.78,3.04],[-3.86,-25.29,2.79],[-5.9,-24.99,1.96],[-7.22,-24.43,1.26],[-7.88,-21.97,0.58],[-7.38,-19.21,0.77],[-5.95,-17.88,2.0],[-4.63,-17.41,3.67]],"sb":[[0.27,-23.02,2.83],[3.91,-23.53,2.51],[6.57,-23.5,3.23],[4.14,-24.4,4.32],[3.86,-25.35,5.31],[5.71,-25.5,4.01],[6.83,-25.66,3.44],[2.35,-26.58,4.68],[0.06,-25.84,6.71],[0.28,-27.64,5.97],[1.26,-27.5,5.36],[0.27,-25.84,6.25],[-0.25,-26.93,6.39],[0.58,-28.91,5.81],[0.78,-29.45,5.61],[2.44,-28.52,5.18],[2.44,-28.03,5.24],[3.76,-29.6,4.83],[4.0,-30.66,4.76],[6.42,-29.74,3.9],[7.6,-28.81,3.26],[6.02,-31.22,3.52],[6.23,-32.61,3.11],[3.91,-33.62,4.69],[4.64,-32.42,4.52],[1.94,-31.78,5.7],[-0.83,-32.66,5.99],[-1.91,-31.6,6.46],[-2.3,-29.8,5.62],[-2.79,-27.66,5.64],[-3.74,-26.98,5.71],[-5.8,-26.4,5.53],[-6.91,-25.84,5.33],[-3.52,-25.14,5.67],[-4.31,-27.42,5.99],[-7.28,-27.63,5.35],[-8.39,-27.02,5.51],[-8.7,-24.85,3.65],[-9.28,-24.16,2.81],[-9.1,-28.9,3.07],[-5.28,-30.73,6.28],[-2.34,-31.13,6.15],[-2.05,-29.04,5.68],[-4.52,-30.26,5.96],[-2.34,-32.31,6.64],[0.38,-32.37,6.18],[2.92,-33.55,5.35],[2.26,-35.01,5.32],[1.83,-35.77,5.56],[5.51,-35.25,4.1],[7.16,-34.78,4.0],[5.21,-38.05,3.97],[3.1,-34.01,5.32],[0.47,-34.51,6.14],[0.6,-34.7,5.83],[-1.3,-33.86,6.0],[-1.17,-33.62,5.92],[-3.26,-34.43,5.63],[-3.65,-33.26,6.1],[-5.85,-33.92,5.41],[-6.03,-34.51,4.9],[-7.04,-33.32,4.51],[-6.6,-32.44,4.79],[-8.36,-32.6,3.24],[-9.3,-33.38,2.59],[-7.32,-30.91,4.09],[-5.24,-35.43,5.82],[-3.37,-37.03,5.26],[-2.84,-37.58,5.45],[-0.43,-37.49,5.38],[-0.13,-37.98,5.39],[2.93,-38.25,5.0],[5.31,-38.92,3.71],[3.42,-39.47,4.02],[-0.77,-37.82,3.73],[-2.6,-39.5,3.6],[-4.0,-40.55,3.44],[-5.5,-38.6,3.99],[-4.61,-38.28,3.71],[-6.93,-38.11,4.11],[-7.85,-38.77,3.69],[-5.75,-36.06,4.83],[-4.03,-38.55,4.16],[-3.02,-39.97,3.62],[-2.65,-38.89,3.55],[-4.36,-40.16,3.61],[-4.92,-41.51,1.96],[-6.37,-40.5,1.87],[-8.45,-40.45,2.44],[-9.56,-38.49,2.69],[-9.8,-40.06,2.52],[-7.6,-41.18,2.3],[-6.05,-42.9,2.14],[-4.02,-41.34,1.51],[-3.75,-40.85,1.88],[-2.54,-43.08,1.46],[-2.94,-43.94,0.83],[-1.78,-42.57,1.53],[-2.06,-42.29,1.58],[0.69,-42.36,2.84],[2.56,-40.37,4.17],[-0.14,-40.37,3.79],[-1.85,-40.72,4.1],[-0.92,-39.28,3.68],[-5.01,-40.86,1.77],[-5.41,-42.54,1.83],[-7.69,-41.63,2.76],[-6.4,-40.53,2.31]],"jej":[-0.11,-28.29,5.04],"ile":[-2.86,-38.02,3.81],"lc":[[-12.71,-38.1,1.15],[-12.81,-36.41,0.72],[-11.57,-34.66,0.94],[-12.07,-32.53,0.68],[-12.5,-30.37,0.55],[-11.83,-28.28,0.46],[-11.66,-26.17,0.62],[-11.24,-23.85,0.65],[-11.12,-21.88,0.59],[-10.37,-19.94,0.82],[-10.73,-21.62,3.92],[-9.18,-21.8,4.07],[-7.39,-21.84,4.55],[-5.41,-22.4,5.7],[-3.28,-22.79,6.33],[-1.2,-22.73,6.39],[0.85,-22.78,5.71],[2.68,-21.93,4.82],[4.33,-21.19,3.31],[5.82,-20.14,2.36],[6.33,-19.88,0.2],[6.12,-22.42,0.83],[6.39,-25.43,0.72],[6.73,-28.55,0.45],[7.06,-31.66,0.28],[6.91,-34.6,0.7],[5.8,-37.63,0.96],[3.27,-39.8,0.56],[0.54,-41.25,-1.83],[-1.59,-41.93,-3.75],[-3.03,-38.93,-4.37],[-2.89,-39.53,-5.03],[-2.39,-40.45,-5.96],[-0.84,-41.23,-6.22],[-0.49,-42.42,-7.1],[-0.5,-43.6,-8.32],[-0.37,-44.99,-9.15],[-0.29,-46.47,-8.61],[-0.51,-48.07,-9.05],[-0.14,-49.09,-9.29]],"caecum":[-11.67,-38.47,0.82],"icj":[-9.26,-35.67,1.68],"hep":[-10.37,-19.94,0.82],"spl":[5.82,-20.14,2.36],"rectum":[-0.5,-43.6,-8.32],"trn":[-1.2,-22.73,6.39],"sigm":[-1.59,-41.93,-3.75],"appx_tip":[-6.77,-38.95,-0.27],"appx_mid":[-7.81,-38.12,-0.18],"liver":[-6.48,-12.65,2.01],"liv_box":[[-14.0,-21.97,-6.36],[7.06,-5.64,8.67]],"gb":[-7.25,-17.47,4.27],"pan":[-1.82,-20.01,1.35],"gb_neck":[-7.18,-18.41,3.76],"bile":[-5.12,-17.5,1.68],"tongue":[-2.14,20.82,2.93],"tongue_box":[[-4.06,19.47,0.68],[-0.31,23.01,6.45]],"tongue_back":[-2.08,20.41,0.85],"smL":[0.05,21.34,2.61],"smR":[-4.39,21.36,2.66],"eso_top":[-2.21,15.07,-1.38]};
const TEETH = [['incisor', 'incisors'], ['canine', 'canines'], ['premolar', 'premolars'], ['molar', 'molars']];
const SEG_COL = [0xe3b778, 0xe3b778, 0xc9a24a, 0xe0c25a, 0x8a5a2b];
// id -> [colour, material options]; one material per id (glow = material.emissive)
const ORGANS = {
  oesophagus: [0xa84a52, { bump: 0.45 }], stomach: [0xc1655a, { bump: 0.5, scale: 2.2 }], duodenum: [0xcf8a4e, { bump: 0.5 }],
  'small-intestine': [0xd4796f, { bump: 0.55, scale: 2.6 }], 'large-intestine': [0x9a5f42, { bump: 0.6, scale: 2 }], appendix: [0xd9a58a, {}],
  liver: [0x6a2019, { depthWrite: false, bump: 0.35, scale: 1.2 }], 'gall-bladder': [0x4a7f3a, { bump: 0.2 }], 'bile-duct': [0x3f8f45, {}],
  'pancreas-digestive': [0xd69a5c, { bump: 0.6, scale: 3 }], tongue: [0xd9707a, { bump: 0.7, scale: 4 }], 'submandibular-gland': [0xe6c06e, { bump: 0.6, scale: 3 }],
};

// ---- small procedural-geometry kit: value noise, a lofted skin around a curve, lobulated glands ----
const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
const sm = t => t * t * (3 - 2 * t);
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi), L = THREE.MathUtils.lerp;
  const c = (a, b, d) => hash(xi + a, yi + b, zi + d);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.3 + 5, y * 2.3, z * 2.3) * 0.28 + vnoise(x * 5.1, y * 5.1 + 9, z * 5.1) * 0.12;

/** tube-like skin around a curve; rfn(u, theta) = radius, cf(u) = colour (optional vertex colours). ring 0 is along `ref`. */
function skin(curve, rfn, nu, nth, { ref = new THREE.Vector3(1, 0, 0), cf } = {}) {
  const pos = [], idx = [], cols = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    curve.getPointAt(u, p); curve.getTangentAt(u, T);
    N.copy(ref).addScaledVector(T, -ref.dot(T)).normalize();
    B.crossVectors(N, T);
    for (let j = 0; j < nth; j++) {
      const th = (j / nth) * Math.PI * 2, r = rfn(u, th);
      pos.push(p.x + (N.x * Math.cos(th) + B.x * Math.sin(th)) * r, p.y + (N.y * Math.cos(th) + B.y * Math.sin(th)) * r, p.z + (N.z * Math.cos(th) + B.z * Math.sin(th)) * r);
      if (cf) { cf(u, c); cols.push(c.r, c.g, c.b); }
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nth; j++) {
    const a = i * nth + j, b = (i + 1) * nth + j, d = i * nth + (j + 1) % nth, e = (i + 1) * nth + (j + 1) % nth;
    idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (cf) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** lobulated gland: noisy ellipsoid (big lobes + small lobules) */
function gland(sx, sy, sz, seed, lobe = 0.3) {
  let g = mergeVertices(new THREE.IcosahedronGeometry(1, 5));
  const a = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const k = 1 + lobe * (fbm(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) - 0.5) * 2 + 0.07 * (vnoise(v.x * 7 + seed, v.y * 7, v.z * 7) - 0.5);
    a.setXYZ(i, v.x * k * sx, v.y * k * sy, v.z * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

export function createDigestive() {
  const group = new THREE.Group(), tract = new THREE.Group(), mouth = new THREE.Group(), inset = new THREE.Group();
  inset.position.copy(VILLUS_C);
  group.add(tract, mouth, inset);
  const parts = {}, anchors = {}, notes = [], tractT = [], mouthT = [], insetT = [], teeth = [];
  const targetsAt = [tractT, tractT, mouthT, insetT];
  const mouthView = { target: new THREE.Vector3(-2.2, 22, 4) };
  const mat = (color, o = {}) => tissue(color, o);
  const reg = (id, mesh, parent, list) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = 0;
    (parts[id] ??= []).push(mesh);
    list.push(mesh);
    parent?.add(mesh);
    return mesh;
  };
  const at = (id, pos, left, levels = [1]) => (anchors[id] ??= []).push({ pos: pos.clone(), left, levels });
  const V3 = a => new THREE.Vector3(...a);
  const dedupe = pts => pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.05);
  const curveOf = pts => new THREE.CatmullRomCurve3(dedupe(pts), false, 'centripetal');

  // ---- food path: one bolus + trail along pharynx → oesophagus → stomach → small → large intestine ----
  const segs = [];
  let total = 1, food = null, clock = 0;
  const TRAIL = 7, dummy = new THREE.Object3D(), col = new THREE.Color();
  const posAt = (time, out) => {
    let t = ((time % total) + total) % total;
    for (let i = 0; i < segs.length; i++) {
      if (t < segs[i].dur || i === segs.length - 1) { segs[i].curve.getPoint(Math.min(t / segs[i].dur, 1), out); return i; }
      t -= segs[i].dur;
    }
    return 0;
  };

  function build(ctRoot, bodyRoot) {
    bodyRoot.updateWorldMatrix(true, true);
    const cx = bodyRoot.position.x, lm = Object.fromEntries(Object.entries(LM).filter(([, v]) => typeof v !== 'number').map(([k, v]) => [k, Array.isArray(v[0]) ? v.map(V3) : V3(v)]));

    // ---- placeholders: every structure owns a mesh (and material) now; the BodyParts3D geometry is swapped in on load ----
    const empty = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); return g; };
    const holder = {}, mats = {};
    for (const [id, [color, o]] of Object.entries(ORGANS)) {
      mats[id] = mat(color, { roughness: 0.5, ...o });
      const inMouth = id === 'tongue' || id === 'submandibular-gland';
      holder[id] = reg(id, new THREE.Mesh(empty(), mats[id]), inMouth ? mouth : tract, inMouth ? mouthT : tractT);
      holder[id].visible = false; // until its geometry arrives
    }
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/digestive-bp3d.glb').then(gltf => {
      const used = {};
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const id = o.name.split('|')[0], base = holder[id];
        if (!base) return console.warn('digestive: unexpected mesh', o.name);
        let g = o.geometry;
        // meshopt-quantised attributes: copy to Float32 before welding and smoothing
        const src = g.attributes.position, f = new Float32Array(src.count * 3), q = new THREE.Vector3();
        for (let i = 0; i < src.count; i++) q.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld).toArray(f, i * 3); // node transform holds the quantisation scale
        g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(f, 3));
        g.setIndex(o.geometry.index);
        g = mergeVertices(g, 1e-3);
        if (id === 'tongue') { const c = new THREE.Vector3(...LM.tongue); g.translate(-c.x, -c.y, -c.z); g.scale(1.3, 1.05, 1.12); g.translate(c.x, c.y, c.z); } // fill the tooth arch of body.glb
        g.computeVertexNormals();
        const m = used[id] ? reg(id, new THREE.Mesh(g, mats[id]), base.parent, base.parent === mouth ? mouthT : tractT) : base;
        m.geometry = g; m.visible = true; used[id] = true;
        m.renderOrder = id === 'liver' ? 1 : 0;
      });
      for (const id of Object.keys(holder)) if (!used[id]) console.warn('digestive: no BodyParts3D mesh for', id);
    }).catch(e => console.error('digestive glb', e));

    // ---- teeth: real body.glb meshes, tagged here, solid ivory while the Mouth level is open ----
    const tmat = {}, tb = { upper: new THREE.Box3(), lower: new THREE.Box3(), all: new THREE.Box3() }, tbox = {};
    bodyRoot.traverse(o => {
      if (!o.isMesh) return;
      const n = o.name.toLowerCase(), hit = TEETH.find(([k]) => n.includes(k));
      if (!hit) return;
      const id = hit[1], box = new THREE.Box3().setFromObject(o); // the bones module already tags these meshes 'facial-bones': draw an own copy
      const c = new THREE.Mesh(o.geometry, tmat[id] ??= mat(0xf2ead2, { roughness: 0.35 }));
      c.matrixAutoUpdate = false;
      c.matrix.copy(o.matrixWorld);
      reg(id, c, mouth, mouthT);
      teeth.push(o);
      tb.all.union(box);
      tb[n.startsWith('upper') ? 'upper' : 'lower'].union(box);
      (tbox[id] ??= []).push({ box, upper: n.startsWith('upper') });
    });
    const hasTeeth = !tb.all.isEmpty();
    if (!hasTeeth) console.warn('digestive: no tooth meshes found');
    const tc = hasTeeth ? tb.all.getCenter(new THREE.Vector3()) : new THREE.Vector3(cx, 22, 6), tsz = hasTeeth ? tb.all.getSize(new THREE.Vector3()) : new THREE.Vector3(6, 2, 6);
    const front = hasTeeth ? tb.all.max.z : tc.z + 3, occ = hasTeeth ? (tb.upper.min.y + tb.lower.max.y) / 2 : tc.y;
    mouthView.target.set(cx, occ, front - 5);
    // one label per tooth type, spread over right/left and upper/lower so they do not pile up: [patient's right?, upper jaw?]
    const SPREAD = { incisors: [false, false], canines: [true, true], premolars: [true, false], molars: [true, true] };
    for (const [id, [right, upper]] of Object.entries(SPREAD)) {
      const all = tbox[id] ?? [], c = e => e.box.getCenter(new THREE.Vector3()).x < cx === right && e.upper === upper;
      const use = (all.filter(c).length ? all.filter(c) : all).map(e => e.box);
      if (use.length) at(id, use.reduce((a, b) => a.union(b), new THREE.Box3()).getCenter(new THREE.Vector3()), right, [2]);
    }

    // ---- salivary glands without a BodyParts3D mesh: sculpted lobulated parotid and sublingual, placed beside the real tongue / submandibular glands ----
    const tg = lm.tongue, sms = [lm.smR, lm.smL];
    at('tongue', tg.clone().add(V3([0, 0.6, 0.6])), false, [2]);
    at('submandibular-gland', lm.smR.clone().add(V3([0, -0.6, 0])), true, [2]);
    [-1, 1].forEach((sx, k) => {
      const mid = tg.x, s = sms[k];
      const pg = new THREE.Mesh(gland(0.9, 1.9, 1.2, 3 + k * 7, 0.38), mats.parotid ??= mat(0xd9ac78, { bump: 0.7, scale: 3.5 }));
      pg.position.set(mid + sx * (Math.abs(s.x - mid) + 3.3), s.y + 2.6, s.z - 3.1);
      pg.rotation.set(0.15, sx * 0.25, sx * -0.12);
      reg('parotid-gland', pg, mouth, mouthT);
      const sl = new THREE.Mesh(gland(0.55, 0.5, 1.6, 21 + k * 5, 0.3), mats.sublingual ??= mat(0xeed08a, { bump: 0.7, scale: 4 }));
      sl.position.set(mid + sx * 1.5, tg.y - 0.9, tg.z + 1.5);
      sl.rotation.y = sx * 0.3;
      reg('sublingual-gland', sl, mouth, mouthT);
      if (sx < 0) { at('parotid-gland', pg.position, true, [2]); at('sublingual-gland', sl.position, true, [2]); }
    });

    // ---- pharynx: sculpted funnel (wide lateral, flat front-to-back, ridged constrictor folds) from the nasopharynx to the oesophagus ----
    const phPts = [V3([cx, 24.5, -0.3]), V3([cx, 21.2, 0.0]), V3([cx, 18.2, -0.5]), lm.eso_top.clone()];
    const phC = curveOf(phPts), ph = new THREE.Mesh(skin(phC, (u, th) => {
      const rx = THREE.MathUtils.lerp(2.5, 1.35, sm(u)), rz = THREE.MathUtils.lerp(1.5, 0.9, sm(u)), e = rx * rz / Math.hypot(rz * Math.cos(th), rx * Math.sin(th));
      return e * (1 + 0.1 * Math.sin(u * 23 + th * 2) + 0.18 * (fbm(Math.cos(th) * 1.5, u * 6, Math.sin(th) * 1.5) - 0.5)) * (u > 0.97 ? 0.85 : 1);
    }, 60, 28), mat(0xc98083, { opacity: 0.82, bump: 0.8, scale: 3 }));
    reg('pharynx-digestive', ph, tract, mouthT);
    tractT.push(ph);
    at('pharynx-digestive', phC.getPointAt(0.5).add(V3([0, 0, -1.4])), false, [1, 2]);

    // ---- food-path segments (centrelines of the real meshes) ----
    const list = [['pharynx', [...phPts.slice(0, 3), lm.eso_top], 3], ['oesophagus', lm.eso, 5], ['stomach', lm.sto, 7],
      ['small intestine', [lm.sto.at(-1), ...lm.duo, ...lm.sb], 9], ['large intestine', [lm.sb.at(-1), lm.icj, ...lm.lc], 8]];
    list.forEach(([name, pts, dur], i) => segs.push({ name, curve: curveOf(pts), dur, col: SEG_COL[i] }));
    total = segs.reduce((s, e) => s + e.dur, 0);
    food = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false }), TRAIL);
    food.frustumCulled = false;
    food.renderOrder = 10;
    for (let i = 0; i < TRAIL; i++) food.setColorAt(i, col.setHex(SEG_COL[0]));
    tract.add(food);

    // ---- labels (patient's right = screen left) ----
    const side = (id, p, levels) => at(id, p, p.x < cx, levels);
    at('digestive-system', new THREE.Vector3(cx + 4, -27, 7), false, [0]);
    at('oesophagus', lm.eso[3], false);
    side('stomach', lm.sto[3]);
    at('cardiac-stomach', lm.sto[1], false); at('fundic-stomach', lm.sto[2], false); at('pyloric-stomach', lm.sto[4], true);
    side('liver', lm.liver.clone().add(V3([-3, 1, 0])));
    side('gall-bladder', lm.gb); side('bile-duct', lm.bile);
    side('pancreas-digestive', lm.pan); side('duodenum', lm.duo[4]);
    side('small-intestine', lm.sb[Math.floor(lm.sb.length * 0.4)]); at('jejunum', lm.jej, false); at('ileum', lm.ile, true);
    side('large-intestine', lm.trn);
    at('caecum', lm.caecum, true); at('appendix', lm.appx_tip, false); at('rectum', lm.rectum, false);
  }

  // ---- level 3: intestinal villus inset (local coords, magnified ×100): wavy finger-like villus, crypts, brush border, capillary net, lacteal ----
  const rnd = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(11);
  const Y0 = -16, Y1 = 19.5, R = 5.4;
  /** radius of a villus at height y, angle th: flared base, undulating shaft, domed tip, ridged surface */
  const vr = (y, th, ph = 0, k = 1) => {
    const s = Math.max(0, (y - 14) / (Y1 - 14)), tip = Math.sqrt(Math.max(0, 1 - s * s));
    const shaft = 1 + 0.22 * Math.exp(-(((y - Y0) / 2.6) ** 2)) + 0.07 * Math.sin(y * 0.42 + 1 + ph) + 0.05 * Math.sin(y * 0.93 + 2 + ph * 2);
    const ang = 1 + 0.07 * Math.sin(2 * th + 0.5 + 0.08 * y + ph) + 0.045 * Math.sin(5 * th + 0.3 * y + ph) + 0.03 * (vnoise(Math.cos(th) * 2 + ph, y * 0.35, Math.sin(th) * 2) - 0.5) * 2;
    return R * k * shaft * ang * tip;
  };
  const up = (y0, y1, bend = 0) => new THREE.CatmullRomCurve3([new THREE.Vector3(0, y0, 0), new THREE.Vector3(bend, (y0 + y1) / 2, 0), new THREE.Vector3(bend * 0.4, y1, 0)]);
  const shellMat = mat(0xf0a8a0, { opacity: 0.36, depthWrite: false, bump: 0.6, scale: 5 });
  const shell = reg('villus', new THREE.Mesh(skin(up(Y0, Y1), (u, th) => vr(Y0 + u * (Y1 - Y0), th), 90, 44), shellMat), inset, insetT);
  shell.renderOrder = 2;
  const ghostMat = mat(0xf0c6bf, { opacity: 0.24, depthWrite: false, bump: 0.5, scale: 5 });
  [[-24, -2, 0.84, 1.3, 3, 0.9], [24, -3, 0.78, -1.2, 7, 0.78]].forEach(([x, z, k, bend, ph, hk]) => {
    const g = new THREE.Mesh(skin(up(Y0, Y0 + (Y1 - Y0) * hk, bend), (u, th) => vr(Y0 + u * (Y1 - Y0) * 0.9 * (hk > 0.8 ? 1 : 0.95), th, ph, k), 70, 36), ghostMat);
    g.position.set(x, 0, z);
    inset.add(g);
  });
  // mucosa floor: heightfield with crypts of Lieberkühn between the villi, box underneath as the cut face
  const floorG = new THREE.PlaneGeometry(70, 30, 120, 52);
  floorG.rotateX(-Math.PI / 2);
  {
    const a = floorG.attributes.position, crypts = [[-12, 3, 1.6], [12, 4, 1.6], [-36, 0, 1.7], [36, 2, 1.6], [-12, -8, 1.4], [13, -9, 1.5], [-31, -7, 1.4], [30, -7, 1.5], [0, 10, 1.3], [-22, 9, 1.4], [24, 9, 1.3], [0, -11, 1.3]];
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), z = a.getZ(i);
      let h = Y0 + (fbm(x * 0.22, 0, z * 0.22) - 0.5) * 1.3 + 0.35 * Math.sin(x * 0.7 + z * 0.4);
      for (const [cx_, cz, w] of crypts) h -= 4.2 * Math.exp(-(((x - cx_) ** 2 + (z - cz) ** 2) / (w * w * 1.6)));
      for (const vx of [-24, 0, 24]) h += 1.4 * Math.exp(-((x - vx) ** 2 + (z + (vx ? 2.5 : 0)) ** 2) / 70); // swell into each villus base
      a.setY(i, h);
    }
    floorG.computeVertexNormals();
  }
  const floorMat = mat(0xd98c8c, { opacity: 0.88, bump: 0.7, scale: 3.5, side: THREE.DoubleSide });
  const floor = new THREE.Mesh(floorG, floorMat);
  inset.add(floor);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(70, 7, 30), mat(0xc77878, { opacity: 0.85, bump: 0.5, scale: 3 }));
  slab.position.set(0, Y0 - 5.2, 0);
  inset.add(slab);
  // lacteal: blind-ended, beaded lymph capillary up the axis
  const lacC = new THREE.CatmullRomCurve3([[0, -15, 0], [0.5, -6, 0.2], [-0.4, 3, -0.2], [0.2, 11.5, 0]].map(a => new THREE.Vector3(...a)));
  const lac = reg('lacteal', new THREE.Mesh(skin(lacC, (u, th) => { const e = u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) : 1; return (1.25 + 0.2 * Math.sin(u * 17) + 0.1 * Math.sin(th * 3 + u * 9)) * Math.max(e, 0.001); }, 50, 18), mat(0xf2d27a, { opacity: 0.9, bump: 0.4, scale: 6 })), inset, insetT);
  lac.renderOrder = 1;
  // capillary net: ascending arteriole (right) → hairpin at the tip → descending venule (left), plus capillary loops that wander around the inside of the wall
  const capGeoms = [], red = new THREE.Color(0xc0392b), blue = new THREE.Color(0x3b5e96), mixc = (t, c) => c.copy(red).lerp(blue, t);
  const trunk = (pts, r0, r1, tc0, tc1) => capGeoms.push(skin(new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))), (u, th) => (r0 + (r1 - r0) * u) * (1 + 0.12 * Math.sin(u * 30 + th)), 60, 10, { cf: (u, c) => mixc(tc0 + (tc1 - tc0) * u, c) }));
  const wob = (x, z) => (y => [x + 0.35 * Math.sin(y * 0.5), y, z + 0.2 * Math.cos(y * 0.4)]);
  trunk([...[-15, -8, -1, 6, 11, 14].map(y => wob(3.4, 1.2)(y)), [2.4, 16.3, 1.5], [0, 17.6, 1.7], [-2.4, 16.3, 1.5], ...[14, 11, 6, -1, -8, -15].map(y => wob(-3.4, 1.2)(y))], 0.9, 0.9, 0, 1);
  const ang0 = Math.atan2(1.2, 3.4);
  for (let i = 0; i < 16; i++) { // capillary arcs from the arteriole to the venule, front (z > 0) or back
    const front = i % 2 === 0, y0 = -11 + i * 1.5 + rnd() * 0.8, pts = [], n = 12;
    for (let j = 0; j <= n; j++) {
      const t = j / n, th = front ? THREE.MathUtils.lerp(ang0, Math.PI - ang0, t) : -THREE.MathUtils.lerp(ang0, Math.PI - ang0, t) * 1;
      const y = y0 + 1.1 * Math.sin(t * Math.PI * 1.5 + i) + 0.9 * (t - 0.5), r = Math.min(vr(y, th) * 0.74, 4.0);
      pts.push([r * Math.cos(th), Math.min(y, 13.5), r * Math.sin(th)]);
    }
    pts[0] = wob(3.4, 1.2)(pts[0][1]); pts[n] = wob(-3.4, 1.2)(pts[n][1]);
    capGeoms.push(skin(new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))), (u, th) => 0.3 * (1 + 0.25 * Math.sin(u * 14 + th)) * (0.7 + 0.5 * Math.sin(u * Math.PI)), 40, 6, { cf: (u, c) => mixc(u, c) }));
  }
  const cap = reg('villus-capillary', new THREE.Mesh(mergeGeometries(capGeoms), mat(0xffffff, { opacity: 0.92, vertexColors: true, bump: 0.3, scale: 6 })), inset, insetT);
  cap.renderOrder = 1;
  // microvilli (brush border): thin tapered rods, random length and lean, standing on the wavy surface
  const surf = (y, th) => new THREE.Vector3(vr(y, th) * Math.cos(th), y, vr(y, th) * Math.sin(th));
  const normalAt = (y, th) => new THREE.Vector3().crossVectors(surf(y + 0.05, th).sub(surf(y - 0.05, th)), surf(y, th + 0.02).sub(surf(y, th - 0.02))).normalize();
  const MV = 3600, mvG = new THREE.CylinderGeometry(0.07, 0.14, 1, 5, 1, true);
  mvG.translate(0, 0.5, 0);
  const mv = new THREE.InstancedMesh(mvG, mat(0xc96f68, { opacity: 0.95, bump: 0.2, scale: 8 }), MV);
  {
    const d = new THREE.Object3D(), upv = new THREE.Vector3(0, 1, 0), lean = new THREE.Quaternion(), ax = new THREE.Vector3();
    for (let i = 0; i < MV; i++) {
      const th = rnd() * Math.PI * 2, y = THREE.MathUtils.lerp(-13, 19, Math.sqrt(rnd())), n = normalAt(y, th);
      d.position.copy(surf(y, th)).addScaledVector(n, -0.15);
      d.quaternion.setFromUnitVectors(upv, n);
      ax.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      d.quaternion.multiply(lean.setFromAxisAngle(ax, (rnd() - 0.5) * 0.45));
      d.scale.set(1, 0.4 + rnd() * 0.6, 1);
      d.updateMatrix();
      mv.setMatrixAt(i, d.matrix);
    }
  }
  reg('microvilli', mv, inset, insetT);
  // goblet cells: wine-glass shaped, mucus bead at the lumen end
  const gobG = new THREE.LatheGeometry([[0, 0], [0.35, 0.05], [0.5, 0.6], [0.95, 1.5], [1.25, 2.3], [1.1, 3.1], [0.75, 3.5], [0.55, 3.7], [0.6, 3.95]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const gobMat = mat(0x6f8fd9, { bump: 0.4, scale: 6 });
  for (const [th, y] of [[0.5, 10], [2.2, 4], [3.6, -2], [5.0, -8], [1.3, -6], [4.2, 6]]) {
    const g = reg('goblet-cells', new THREE.Mesh(gobG, gobMat), inset, insetT), n = normalAt(y, th);
    g.position.copy(surf(y, th)).addScaledVector(n, -1.9);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    g.scale.setScalar(0.8);
  }
  at('villus', new THREE.Vector3(-R - 0.5, 14, 0), true, [3]);
  at('microvilli', new THREE.Vector3(R + 1.2, 8, 2), false, [3]);
  at('lacteal', new THREE.Vector3(0.6, 6, 1.4), false, [3]);
  at('villus-capillary', new THREE.Vector3(-3.5, -8, 2), true, [3]);
  at('goblet-cells', new THREE.Vector3(R * Math.cos(5.0), -8, R * Math.sin(5.0)), false, [3]);
  for (const a of Object.values(anchors)) for (const e of a) if (e.levels?.includes(3)) e.pos.add(VILLUS_C); // inset anchors are local
  notes.push({ text: 'Intestinal villus · magnified ×100 · schematic', pos: new THREE.Vector3(0, 25, 0).add(VILLUS_C), levels: [3], cls: 'wide' },
    { text: 'Lumen (digested food)', pos: new THREE.Vector3(18, 12, 0).add(VILLUS_C), levels: [3], cls: 'wide' },
    { text: 'Mucosa', pos: new THREE.Vector3(-22, -22, 0).add(VILLUS_C), levels: [3], cls: '' },
    { text: 'Crypt of Lieberkühn', pos: new THREE.Vector3(-12, -18, 7).add(VILLUS_C), levels: [3], cls: 'wide' });
  // nutrients (glucose, amino acids → capillary) and fat droplets (→ lacteal)
  const NUT = 22, FAT = 9;
  const mk = (n, color, r) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color }), n); m.frustumCulled = false; inset.add(m); return m; };
  const nut = mk(NUT, 0x1fb5a8, 0.55), fat = mk(FAT, 0xf2a000, 0.8);
  const pa = Array.from({ length: NUT + FAT }, () => ({ a: rnd() * Math.PI * 2, y: -8 + rnd() * 20, r: 9 + rnd() * 5, off: rnd() }));
  const p3 = new THREE.Vector3(), dm = new THREE.Object3D();
  function villusStep() {
    pa.forEach((q, i) => {
      const isFat = i >= NUT, f = (clock * 0.11 + q.off) % 1, ca = Math.cos(q.a), sa = Math.sin(q.a), rs = vr(Math.min(q.y, 13), q.a) + 0.4;
      const s0 = new THREE.Vector3(q.r * ca, q.y, q.r * sa), s1 = new THREE.Vector3(rs * ca, q.y, rs * sa);
      const e = isFat ? new THREE.Vector3(0, Math.min(q.y, 12), 0) : new THREE.Vector3(Math.sign(ca || 1) * 3.4, q.y, 1.2);
      if (f < 0.4) p3.lerpVectors(s0, s1, f / 0.4);
      else if (f < 0.6) p3.lerpVectors(s1, e, (f - 0.4) / 0.2);
      else p3.set(e.x, THREE.MathUtils.lerp(e.y, -14, (f - 0.6) / 0.4), e.z);
      dm.position.copy(p3);
      dm.updateMatrix();
      (isFat ? fat : nut).setMatrixAt(isFat ? i - NUT : i, dm.matrix);
    });
    nut.instanceMatrix.needsUpdate = fat.instanceMatrix.needsUpdate = true;
  }

  let lastKey = '';
  function setDisplayState({ organ, level }) {
    const on = organ === 'digestive';
    tract.visible = on && level < 3;
    mouth.visible = on && level === 2;
    inset.visible = on && level === 3;
    const key = `${on}|${level}`;
    if (key === lastKey) return;
    lastKey = key;
    const solid = on && level === 2;
    for (const o of teeth) o.visible = !solid; // swap the ghost bone teeth for the solid copies in the mouth group
    for (const [id, ms] of Object.entries(parts)) for (const m of ms) if (m.parent === tract && m !== food) m.material.opacity = id === 'liver' ? (level === 0 ? 0.4 : 0.5) : level === 0 ? 0.5 : 0.92;
  }

  function update(dt, { on, active, level }) {
    if (!active) return { text: '' };
    clock += on ? dt : 0;
    food && (food.visible = level === 1);
    if (food?.visible) {
      let seg = 0;
      for (let i = 0; i < TRAIL; i++) {
        const k = posAt(clock - i * 0.5, p3);
        if (!i) seg = k;
        dummy.position.copy(p3);
        dummy.scale.setScalar(1.05 - i * 0.1);
        dummy.updateMatrix();
        food.setMatrixAt(i, dummy.matrix);
        food.setColorAt(i, col.setHex(segs[k].col));
      }
      food.instanceMatrix.needsUpdate = food.instanceColor.needsUpdate = true;
      food.userData.seg = seg;
    }
    if (level === 3) villusStep();
    return {
      text: level === 0 ? 'Alimentary canal ~8–9 m · tap the digestive system'
        : level === 1 ? `Food path · bolus in the ${segs[food?.userData.seg ?? 0]?.name ?? ''}${on ? '' : ' (paused)'}`
        : level === 2 ? 'Dental formula 2123/2123 = 32 teeth · tap a tooth, the tongue or a salivary gland'
        : 'Glucose + amino acids → capillaries · fats → lacteal (lymph)',
    };
  }

  return { group, parts, targetsAt, anchors, notes, mouthView, build, update, setDisplayState };
}
