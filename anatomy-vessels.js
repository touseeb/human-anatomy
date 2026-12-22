import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { loadShaded } from './load-bp3d.js';

/**
 * Blood vessels (1 unit = 1 cm).
 * Real geometry: assets/vessels.glb holds ~210 artery and vein meshes from BodyParts3D (CC BY 4.0, DBCLS), already fitted
 * to this skeleton (per-region affine ICP on bone surfaces, blended across joints) and named `group|A or V|file`.
 * The CT trunk vessels in ct_body.glb (aorta, carotids, subclavians, iliacs, IVC, brachiocephalic veins, portal) stay as the trunk.
 * BodyParts3D has no axillary, external carotid, femoral/popliteal/tibial/saphenous veins, hand/foot arches or digital vessels:
 * those are tubes routed along the real neighbouring meshes and bones (centrelines), starting exactly where the real mesh ends.
 * All meshes are registered with the body's material manager (`register`), so they ghost in every organ's Body view;
 * the Vessels organ draws them solid (layers.vessel). Arteries (red) are drawn away from the heart, veins (blue) toward it.
 */
const CT_IDS = [[/^aorta$/, 'descending-aorta'], [/^brachiocephalic_trunk$/, 'brachiocephalic-trunk'], [/^common_carotid_artery_/, 'common-carotid-artery'],
  [/^subclavian_artery_/, 'subclavian-artery'], [/^iliac_artery_/, 'iliac-artery'], [/^inferior_vena_cava$/, 'v-ivc'],
  [/^brachiocephalic_vein_/, 'brachiocephalic-vein'], [/^portal_vein_and_splenic_vein$/, 'hepatic-portal-vein'], [/^iliac_vena_/, 'iliac-vein']];
const VG = { bump: 0.2, scale: 2.2, mottle: 0.06, sss: 0.3 }; // wet vessel wall: clear coat over faint grain
const ART = { color: 0xa8302d, roughness: 0.36, clearcoat: 0.6, grain: VG }, VEIN = { color: 0x41579b, roughness: 0.4, clearcoat: 0.6, grain: VG };
const clean = n => n.toLowerCase().replace(/_/g, ' ').replace(/\d{3}$/, '').trim();

export function createVessels() {
  const group = new THREE.Group();
  const parts = {}, anchors = {}, targets = [], paths = [];
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const at = (id, pos, left, levels = [1], force = false) => { if (force) anchors[id] = []; else if (anchors[id]?.length) return; (anchors[id] ??= []).push({ pos: pos.clone(), left, levels }); }; // one label per id: first wins, or `force`
  const tag = (id, mesh) => { mesh.userData.id = id; mesh.userData.baseEmissive = 0; (parts[id] ??= []).push(mesh); targets.push(mesh); };
  const mean = vs => vs.reduce((s, p) => s.add(p), V3()).divideScalar(Math.max(vs.length, 1));
  const toVecs = (arr, step = 1) => { const o = []; for (let i = 0; i < arr.length; i += 3 * step) o.push(V3(arr[i], arr[i + 1], arr[i + 2])); return o; };
  const worldVerts = (mesh, max = 5000) => {
    mesh.updateWorldMatrix(true, false);
    const a = mesh.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / max)), out = [];
    for (let i = 0; i < a.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld));
    return out;
  };
  const endOf = (vs, key, band = 0.9) => { const m = Math.max(...vs.map(key)); return mean(vs.filter(p => key(p) > m - band)); };
  const dedupe = pts => pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.05);
  const poly = (c, t) => { const f = THREE.MathUtils.clamp(t, 0, 1) * (c.length - 1), i = Math.min(Math.floor(f), c.length - 2); return c[i].clone().lerp(c[i + 1], f - i); };
  const smoothPath = (pts, n = 40) => new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(n);
  // principal-axis centreline: bin the vertices along their longest direction and take bin centroids (top first)
  const centre = (vs, n = 14) => {
    if (vs.length < 6) return vs.slice();
    const c = mean(vs); let a = V3(0, 1, 0);
    for (let k = 0; k < 8; k++) { const s = V3(); for (const p of vs) { const d = p.clone().sub(c); s.addScaledVector(d, d.dot(a)); } if (s.lengthSq() < 1e-12) break; a = s.normalize(); }
    if (a.y < 0) a.negate();
    const t = vs.map(p => p.clone().sub(c).dot(a)), t0 = Math.min(...t), t1 = Math.max(...t), out = [];
    for (let i = n - 1; i >= 0; i--) {
      const lo = t0 + ((t1 - t0) * i) / n, hi = t0 + ((t1 - t0) * (i + 1)) / n, s = vs.filter((_, j) => t[j] >= lo && t[j] <= hi);
      if (s.length) out.push(mean(s));
    }
    return out;
  };

  // ---- blood-flow particles ----
  let artM = null, veinM = null, clock = 0;
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3();
  const HEART = V3(-0.2, -4, 1.5);

  function build(ctRoot, bodyRoot, { register, parent }) {
    const cx = bodyRoot.position.x;
    bodyRoot.updateWorldMatrix(true, true);
    at('vascular-system', V3(cx + 3, -8, 10), false, [0]);

    // ---- skeleton landmarks (body.glb) ----
    const bone = rx => { const o = { R: [], L: [] }; bodyRoot.traverse(m => { if (!m.isMesh || !rx.test(clean(m.name))) return; const vs = worldVerts(m, 2500); o[mean(vs).x < cx ? 'R' : 'L'].push(...vs); }); return o; };
    const B = { hum: bone(/^humerus$/), tib: bone(/^tibia$/), fib: bone(/^fibula$/), fem: bone(/^femur$/), mc: bone(/metacarpal bone$/), hand: bone(/phalanx of .*of hand$/),
      mt: bone(/metatarsal bone$/), toes: bone(/phalanx of .*of foot$/), mand: bone(/^mandible$/) };

    // ---- CT trunk vessels: tag them, take their ends and centrelines ----
    const ctv = {};
    ctRoot.traverse(o => {
      if (!o.isMesh) return;
      const hit = CT_IDS.find(([rx]) => rx.test(o.name));
      if (!hit) return;
      o.visible = false; ctv[o.name] = worldVerts(o); // low-detail CT tube: kept only for its ends/labels; the real BodyParts3D vessel (same id) replaces it
    });
    for (const [name, vs] of Object.entries(ctv)) {
      const id = CT_IDS.find(([rx]) => rx.test(name))[1], c = mean(vs), s = name.endsWith('_left') ? 1 : name.endsWith('_right') ? -1 : 0;
      if (s <= 0) at(id, c.clone().add(id === 'iliac-vein' ? V3(0, -5, 0) : id === 'subclavian-artery' ? V3(-4, 1, 0) : V3()), c.x < cx + 1);
    }
    const E = {};
    for (const [S, side, sx] of [['R', 'right', -1], ['L', 'left', 1]]) {
      const g = n => ctv[`${n}_${side}`], en = (n, key, band) => g(n) && endOf(g(n), key, band);
      E[S] = { Ec: en('common_carotid_artery', p => p.y), Ea: en('iliac_artery', p => -p.y, 1), Ev: en('iliac_vena', p => -p.y, 1), Es: en('subclavian_artery', p => sx * p.x, 1), Ebv: en('brachiocephalic_vein', p => sx * p.x, 1) };
    }

    // ---- tube helper (procedural pieces) ----
    const wob = (pts, amp, seed = 1) => pts.map((p, i) => { if (i === 0 || i === pts.length - 1) return p; const f = Math.sin(i * 1.7 + seed) * amp; return p.clone().add(V3(Math.sin(i * 2.3 + seed * 3) * amp * 0.6, f * 0.5, Math.cos(i * 1.3 + seed) * amp * 0.6)); });
    const tube = (id, pts, r0, r1, art, o = {}) => {
      pts = dedupe(pts); if (!o.still) pts = wob(pts, Math.min(0.12, 0.05 + r0 * 0.25), id.length + pts.length);
      if (pts.length < 2 || pts.some(p => !isFinite(p.x + p.y + p.z))) return console.warn('vessels: bad path', id);
      const sm = smoothPath(pts, Math.max(8, Math.round(pts.reduce((s, p, i) => s + (i ? p.distanceTo(pts[i - 1]) : 0), 0) * 1.2)));
      const tp = u => (o.cap && u > 0.93 ? 0.3 + (0.7 * (1 - u)) / 0.07 : 1) * (o.cap === 'both' && u < 0.07 ? 0.3 + (0.7 * u) / 0.07 : 1); // blind ends taper instead of showing an open tube
      const g = buildTaperedTube(sm, u => Math.max(0.04, THREE.MathUtils.lerp(r0, r1, u) * tp(u) * (1 + 0.07 * Math.sin(u * 17 + id.length) + 0.04 * Math.sin(u * 41 + pts.length))), sm.length * 2, 8);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
      parent.add(m); register(m, { ...(art ? ART : VEIN), baseOpacity: 0.42, vessel: true }); tag(id, m);
      if (o.flow !== false) paths.push({ pts: sm, art, r: (r0 + r1) / 2, id });
      if (o.label) at(id, poly(sm, o.t ?? 0.5), pts[0].x < cx + 1, [1], true);
      return m;
    };

    // =============== real meshes from BodyParts3D ===============
    const G = {}; // group → [{ kind, geo, verts, side, len }]
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    return loadShaded(loader, './assets/vessels.glb').then(gltf => {
      gltf.scene.updateWorldMatrix(true, true);
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const [id, kind] = o.name.split('|');
        const a = o.geometry.attributes.position, pos = new Float32Array(a.count * 3), v = new THREE.Vector3();
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(o.geometry.index.array), 1));
        if (o.geometry.attributes.occ) geo.setAttribute('occ', o.geometry.attributes.occ);
        geo.computeVertexNormals(); geo.computeBoundingBox();
        const verts = toVecs(pos, Math.max(1, Math.floor(a.count / 1500))), c = geo.boundingBox.getCenter(V3());
        (G[id] ??= []).push({ kind, geo, verts, side: c.x < cx ? 'R' : 'L', len: geo.boundingBox.getSize(V3()).length() });
      });
      for (const [id, list] of Object.entries(G)) {
        const art = list[0].kind === 'A', m = new THREE.Mesh(mergeGeometries(list.map(l => l.geo), false), new THREE.MeshStandardMaterial());
        parent.add(m); register(m, { ...(art ? ART : VEIN), baseOpacity: 0.42, vessel: true, ...(id === 'descending-aorta' && { clip: [new THREE.Plane(V3(0, -1, 0), -7.5)] }) }); tag(id, m); // the heart model draws the aorta above y -7.5
      }
      // longest mesh of a group on a side = its main trunk
      const trunk = (id, S) => (G[id] ?? []).filter(l => l.side === S).sort((a, b) => b.len - a.len)[0];
      const line = (id, S, n = 14) => { const t = trunk(id, S); return t ? centre(t.verts, n) : null; };
      const flowReal = (id, art, r) => { for (const S of ['R', 'L']) { const l = line(id, S, 14); if (l && l.length > 2) paths.push({ pts: smoothPath(l, 30), art, r, id }); } };
      for (const [id, art, r] of [['brachial-artery', true, 0.22], ['radial-artery', true, 0.14], ['ulnar-artery', true, 0.15], ['femoral-artery', true, 0.4], ['popliteal-artery', true, 0.3], ['anterior-tibial-artery', true, 0.17],
        ['posterior-tibial-artery', true, 0.2], ['dorsalis-pedis-artery', true, 0.12], ['internal-carotid-artery', true, 0.25], ['vertebral-artery', true, 0.17], ['internal-iliac-artery', true, 0.3], ['celiac-trunk', true, 0.3],
        ['superior-mesenteric-artery', true, 0.35], ['inferior-mesenteric-artery', true, 0.2], ['splenic-artery', true, 0.22], ['hepatic-artery', true, 0.2], ['cephalic-vein', false, 0.2], ['basilic-vein', false, 0.2],
        ['brachial-vein', false, 0.22], ['internal-jugular-vein', false, 0.5], ['subclavian-vein', false, 0.45], ['azygos-vein', false, 0.3], ['hepatic-veins', false, 0.45], ['iliac-vein', false, 0.4]]) flowReal(id, art, r);

      // trunk ends from the real meshes (so the procedural continuations start exactly on them); CT ends remain the fallback
      for (const [S, sx] of [['R', -1], ['L', 1]]) {
        const tv = id => trunk(id, S)?.verts, all = id => (G[id] ?? []).filter(l => l.side === S).flatMap(l => l.verts), e = E[S];
        if (tv('common-carotid-artery')) e.Ec = endOf(tv('common-carotid-artery'), p => p.y);
        if (all('iliac-artery').length) e.Ea = endOf(all('iliac-artery'), p => -p.y, 1);
        if (all('iliac-vein').length) e.Ev = endOf(all('iliac-vein'), p => -p.y, 1);
        if (tv('subclavian-artery')) e.Es = endOf(tv('subclavian-artery'), p => sx * p.x, 1);
        if (tv('brachiocephalic-vein')) e.Ebv = endOf(tv('brachiocephalic-vein'), p => sx * p.x, 1);
      }
      // trunk vessels: flow along the real mesh (all pieces of a side merged: common + external iliac etc.)
      const lineAll = (id, S, n) => { const vs = (G[id] ?? []).filter(l => l.side === S).flatMap(l => l.verts); return vs.length > 20 ? centre(vs, n) : null; };
      for (const [id, art, r] of [['descending-aorta', true, 0.7], ['v-ivc', false, 0.6], ['common-carotid-artery', true, 0.3], ['iliac-artery', true, 0.45], ['subclavian-artery', true, 0.4], ['brachiocephalic-vein', false, 0.45], ['iliac-vein', false, 0.5], ['hepatic-portal-vein', false, 0.3]])
        for (const S of ['R', 'L']) { const l = lineAll(id, S, 12); if (l && l.length > 2) paths.push({ pts: smoothPath(l, 30), art, r, id }); }

      // ---- anchors on the patient's right side (or the midline vessel) ----
      for (const id of Object.keys(G)) {
        const S = G[id].some(l => l.side === 'R') ? 'R' : 'L', l = line(id, S, 8);
        if (l?.length) at(id, poly(l, id === 'azygos-vein' || id === 'hepatic-veins' ? 0.3 : 0.45), S === 'R');
      }

      // =============== fills along the real neighbours ===============
      for (const [S, sx] of [['R', -1], ['L', 1]]) {
        const O = (med, ant, up = 0) => V3(-sx * med, up, ant);              // medial (toward the midline) and anterior offsets
        const sidePts = (id, n) => line(id, S, n);
        const ends = E[S];

        // axillary artery and vein: bridge the CT subclavian / real subclavian vein to the real brachial / medial brachial vein
        const bra = sidePts('brachial-artery', 10), bv = sidePts('brachial-vein', 10), sv = trunk('subclavian-vein', S);
        if (bra && ends.Es) {
          const top = bra[0], mid = ends.Es.clone().lerp(top, 0.5).add(V3(0, 0.7, 0.5));
          tube('axillary-artery', [ends.Es, mid, top], 0.42, 0.34, true, { label: S === 'R', t: 0.5 });
        }
        if (bv && sv) {
          const svEnd = endOf(G['subclavian-vein'].filter(l => l.side === S).flatMap(l => l.verts), p => sx * p.x, 1) /* the vein itself, not its long chest branch */, top = bv[0], mid = svEnd.clone().lerp(top, 0.5).add(V3(0, -0.5, -0.4));
          tube('axillary-vein', [top, mid, svEnd], 0.4, 0.48, false, { label: S === 'R', t: 0.5 });
        }
        // median cubital vein: oblique link between the cephalic and basilic veins at the elbow
        const ce = trunk('cephalic-vein', S), ba = trunk('basilic-vein', S);
        if (ce && ba && B.hum[S].length) {
          const elbowY = Math.min(...B.hum[S].map(p => p.y)) + 2.5;
          const pick = (vs, dy) => vs.filter(p => Math.abs(p.y - (elbowY + dy)) < 1.2);
          const a = pick(ce.verts, -1), b = pick(ba.verts, 2.0);
          if (a.length && b.length) tube('median-cubital-vein', [mean(a), mean(a).lerp(mean(b), 0.5).add(V3(0, 0.3, 0.5)), mean(b)], 0.2, 0.2, false, { label: S === 'R' });
        }
        // hand: superficial palmar arch + digital arteries (the five finger tips from the real phalanges)
        const hand = B.hand[S], mc = B.mc[S], ul = trunk('ulnar-artery', S), ra = trunk('radial-artery', S);
        if (hand.length && mc.length && ul && ra) {
          const mcC = mean(mc), uEnd = endOf(ul.verts, p => -p.y, 0.8), rEnd = endOf(ra.verts, p => -p.y, 0.8), palmZ = Math.max(...mc.map(p => p.z)) + 0.4;
          tube('palmar-arch', [rEnd, V3(rEnd.x + (uEnd.x - rEnd.x) * 0.25, mcC.y + 1.6, palmZ), V3(mcC.x, mcC.y + 1.1, palmZ), V3(uEnd.x - (uEnd.x - rEnd.x) * 0.2, mcC.y + 1.5, palmZ), uEnd], 0.14, 0.12, true, { label: S === 'R', t: 0.5 });
          digits(hand, mcC.y + 0.6, palmZ, 'palmar-arch');
        }
        // leg: veins ride beside the real arteries
        const fa = sidePts('femoral-artery', 12), pa = sidePts('popliteal-artery', 8), at_ = sidePts('anterior-tibial-artery', 10), pt = sidePts('posterior-tibial-artery', 10);
        if (fa && pa && ends.Ev) {
          const off = (t, med, post) => O(med * (1 - t) + 0.2, -post * t - 0.35 * (1 - t));
          const fv = fa.map((p, i) => p.clone().add(off(i / (fa.length - 1), 0.9, 0.9))), pv = pa.map(p => p.clone().add(O(0.2, -0.9)));
          tube('femoral-vein', [ends.Ev, ...fv, pv[0]], 0.55, 0.45, false, { label: S === 'R', t: 0.45 });
          tube('popliteal-vein', pv, 0.45, 0.38, false, { label: S === 'R', t: 0.5 });
          if (ends.Ea) tube('femoral-artery', [ends.Ea, ends.Ea.clone().lerp(fa[0], 0.5), fa[0]], 0.55, 0.5, true, { flow: false }); // CT iliac artery → real femoral
        }
        const pair = ln => ln && [-1, 1].map(k => ln.map((p, i, a) => { const d = a[Math.min(i + 1, a.length - 1)].clone().sub(a[Math.max(i - 1, 0)]).normalize(); return p.clone().add(V3(d.z, 0, -d.x).normalize().multiplyScalar(0.34 * k)); }));
        const lowerHalf = a => a && a.slice(Math.floor(a.length * 0.4));
        for (const [ln, cap] of [[lowerHalf(at_), 'both'], [pt, 'end']]) { const pr = pair(ln); if (pr) pr.forEach(pp => tube('tibial-veins', pp, 0.18, 0.24, false, { flow: false, cap })); }
        if (pt) at('tibial-veins', poly(pt, 0.5), S === 'R', [1], true);
        const fi = B.fib[S].length && centre(B.fib[S], 8); // fibular artery runs on the back of the fibula
        if (fi && pt) tube('fibular-artery', [pt[0].clone().add(O(0, -0.3)), ...fi.slice(1, -1).map(p => p.clone().add(O(-0.1, -1.2))), fi.at(-1).clone().add(O(0, -1.3))], 0.2, 0.12, true, { label: S === 'R', t: 0.5, cap: 'end' });
        // dorsal venous arch + great / small saphenous veins from the real bones
        const T = B.tib[S].length && centre(B.tib[S], 8), F = B.fem[S].length && centre(B.fem[S], 8), mt = B.mt[S];
        if (T && F && mt.length && fa && pa) {
          const mtC = mean(mt), top = mtC.y + 2, dorsal = Math.max(...mt.map(p => p.z)) + 0.35;
          const Pt = (c, t, med, ant) => poly(c, t).add(O(med, ant)), ankle = Pt(T, 1, 3.4, 0.2), fvTop = fa[1].clone().add(O(1.6, 0.9));
          const arch0 = V3(mtC.x + sx * 2.6, top, dorsal), arch1 = V3(mtC.x - sx * 2.6, top, dorsal);
          tube('dorsal-venous-arch', [arch0, V3(mtC.x, top + 0.5, dorsal + 0.3), arch1], 0.14, 0.17, false, { label: S === 'R', flow: false, cap: 'both' });
          tube('great-saphenous-vein', wob([arch1, ankle, Pt(T, 0.7, 3.9, 0.2), Pt(T, 0.3, 4.2, -0.6), Pt(F, 1, 5.2, -1.3), Pt(F, 0.7, 5.8, 0.2), Pt(F, 0.4, 5.2, 2.0), Pt(F, 0.18, 3.6, 3.4), fvTop], 0.15, S === 'R' ? 1 : 2), 0.17, 0.42, false, { label: S === 'R', t: 0.55 });
          tube('small-saphenous-vein', wob([arch0.clone().add(V3(0, -3.5, -5)), Pt(T, 0.85, -0.6, -4.8), Pt(T, 0.65, -0.6, -6.1), Pt(T, 0.3, 0.1, -5.0), Pt(T, 0.12, 0.2, -5.6), ...[[1.6, 8.2, -12.1], [0.1, 5, -11.6], [-0.7, 3, -8.6]].map(([m, y, z]) => pa[0].clone().add(O(m, 0)).add(V3(0, y, z))), pa[0].clone().add(O(0.2, -0.9))], 0.12, S === 'R' ? 3 : 4), 0.15, 0.3, false, { label: S === 'R', t: 0.5 });
          digits(B.toes[S], mtC.y + 1.2, Math.max(...mt.map(p => p.z)) + 0.1, 'dorsalis-pedis-artery', 0.05);
        }
      }
      // five digital arteries from a row of bones (fingers or toes): one tube per x-cluster of phalanges
      function digits(bones, baseY, z, id, r = 0.07) {
        if (bones.length < 20) return;
        const xs = bones.map(p => p.x).sort((a, b) => a - b), cl = [0, 1, 2, 3, 4].map(i => xs[Math.floor(((i + 0.5) / 5) * (xs.length - 1))]);
        const near = p => { let bi = 0; for (let j = 1; j < 5; j++) if (Math.abs(p.x - cl[j]) < Math.abs(p.x - cl[bi])) bi = j; return bi; };
        for (let it = 0; it < 6; it++) { const s = cl.map(() => [0, 0]); for (const p of bones) { const k = near(p); s[k][0] += p.x; s[k][1]++; } s.forEach((q, k) => { if (q[1]) cl[k] = q[0] / q[1]; }); }
        cl.forEach((cxk, k) => {
          const vs = bones.filter(p => near(p) === k);
          if (vs.length < 6) return;
          tube(id, [V3(cxk, baseY, z), ...centre(vs, 5).map(p => V3(p.x, p.y, z + 0.1))], r, r * 0.5, true, { flow: false, cap: 'end' });
        });
      }

      // =============== head and neck fills ===============
      for (const [S, sx] of [['R', -1], ['L', 1]]) {
        const Ec = E[S].Ec, ijv = line('internal-jugular-vein', S, 8), mandSide = [...B.mand.R, ...B.mand.L].filter(p => sx * (p.x - cx) > 3), mand = mandSide.length && endOf(mandSide, p => p.y, 1.0); // the mandible is one midline mesh
        if (Ec && mand) {
          const ear = mand.clone().add(V3(sx * 0.3, 0.9, -0.9)), jaw = mand.clone().add(V3(sx * 0.5, -3.0, 2.6)), fork = mand.clone().add(V3(sx * 0.2, -2.6, -1.4));
          tube('external-carotid-artery', [Ec, Ec.clone().add(V3(sx * 0.9, 2.0, 0.6)), fork, ear.clone().add(V3(0, -0.9, 0))], 0.3, 0.2, true, { label: S === 'R', t: 0.5 });
          tube('external-carotid-artery', [fork, jaw.clone().add(V3(0, 0.4, -1.4)), jaw, jaw.clone().add(V3(-sx * 2.4, 3.8, 2.2)), jaw.clone().add(V3(-sx * 3.6, 7.0, 2.4))], 0.14, 0.06, true, { flow: false, cap: 'end' }); // facial
          tube('external-carotid-artery', [ear.clone().add(V3(0, -0.9, 0)), ear.clone().add(V3(sx * 0.2, 2.6, 0.3)), ear.clone().add(V3(sx * 0.6, 6.0, 0.8)), ear.clone().add(V3(sx * 0.4, 9.2, 0.2))], 0.12, 0.05, true, { flow: false, cap: 'end' }); // superficial temporal
          tube('external-carotid-artery', [fork, ear.clone().add(V3(sx * 0.4, 1.0, -3.4)), ear.clone().add(V3(sx * 0.2, 4.2, -5.6))], 0.1, 0.05, true, { flow: false, cap: 'end' }); // occipital
        }
        if (ijv && mand && E[S].Ebv) {
          tube('external-jugular-vein', [mand.clone().add(V3(sx * 0.5, -0.6, -0.2)), mand.clone().add(V3(sx * 1.2, -4.8, 0.3)), ijv[Math.floor(ijv.length / 2)].clone().add(V3(sx * 2.4, -0.4, 1.8)), (line('subclavian-vein', S, 6) ? poly(line('subclavian-vein', S, 6), 0.55) : E[S].Ebv.clone().add(V3(sx * 3.4, -0.5, 1.4)))], 0.16, 0.26, false, { label: S === 'R', t: 0.5, cap: 'end' });
        }
      }

      // ---- particles ----
      const mk = (n, color) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }), Math.max(n, 1)); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; group.add(m); return m; };
      for (const p of paths) {
        const d0 = p.pts[0].distanceTo(HEART), d1 = p.pts.at(-1).distanceTo(HEART);
        if (p.art ? d0 > d1 : d0 < d1) p.pts = p.pts.slice().reverse();
        p.curve = new THREE.CatmullRomCurve3(p.pts, false, 'centripetal'); p.len = p.curve.getLength(); p.n = Math.max(1, Math.round(p.len / 10));
      }
      artM = mk(paths.filter(p => p.art).reduce((s, p) => s + p.n, 0), 0xff9a8a); veinM = mk(paths.filter(p => !p.art).reduce((s, p) => s + p.n, 0), 0x9dbdff);
      console.assert(['femoral-artery', 'femoral-vein', 'brachial-artery', 'great-saphenous-vein', 'radial-artery', 'dorsalis-pedis-artery'].every(id => parts[id]?.length), 'vessels: a main vessel was not built');
      return true;
    });
  }

  function update(dt, { on, active, level }) {
    const show = active && level === 1 && artM;
    if (artM) artM.visible = veinM.visible = !!show;
    if (!active) return { text: '' };
    clock += on ? dt : 0;
    if (show) {
      let ia = 0, iv = 0;
      for (const p of paths) {
        const m = p.art ? artM : veinM, speed = p.art ? 16 : 9; // cm per second along the vessel (visual, not physiological)
        for (let k = 0; k < p.n; k++) {
          p.curve.getPointAt((clock * speed / p.len + k / p.n) % 1, tmp);
          dummy.position.copy(tmp); dummy.scale.setScalar(Math.min(0.22, Math.max(0.05, p.r * 0.4))); dummy.updateMatrix();
          m.setMatrixAt(p.art ? ia++ : iv++, dummy.matrix);
        }
      }
      artM.count = ia; veinM.count = iv; artM.instanceMatrix.needsUpdate = veinM.instanceMatrix.needsUpdate = true;
    }
    return { text: level === 0 ? 'Closed circulation · arteries (red) away from the heart · veins (blue) back to it' : `Blood flow · ${on ? 'red = oxygenated, away from the heart · blue = deoxygenated, back to it' : 'paused'}` };
  }

  return { group, parts, targets, anchors, build, update };
}
