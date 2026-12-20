import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { makeLungTexture } from './textures.js';
import { createAlveolusInset } from './anatomy-alveoli.js';
import { buildUpperAirway } from './anatomy-upper-airway.js';
import { buildRespControl } from './anatomy-resp-control.js';

/**
 * Real-scale respiratory system (1 unit = 1 cm), built from the real CT lobes in ct_body.glb and
 * the Z-Anatomy diaphragm/larynx in body.glb, both already fitted to the skeleton.
 * Adds a procedural trachea with C-rings, a bronchial tree grown into each real lobe,
 * pulmonary artery/vein branches, pleura, breathing and air-flow animation, and a magnified alveolus inset.
 * Call build(ctRoot, bodyRoot) once both GLBs are loaded and aligned.
 */
export function createHumanLungs() {
  const group = new THREE.Group();
  const parts = {};
  const targets = [];
  const anchors = {}; // id -> { pos: Vector3 (world), left: bool }
  const inset = createAlveolusInset();
  group.add(inset.group);
  Object.assign(parts, inset.parts);
  targets.push(...inset.targets);
  Object.assign(anchors, inset.anchors);

  const MIDLINE_X = -2.2;
  const lungGroups = {}; // 'right' | 'left' -> pivot group (scaled while breathing)
  const lobeMats = [];
  const treeMeshes = []; // shown at the Airways level
  let pleuraMat, diaphragmPivot, airDots, airPaths = [], lungsBuilt = false;
  let upper = null, control = null, condition = 'healthy';
  const lobeMeshes = [], asthmaMeshes = [];
  const lungTex = makeLungTexture();
  // Real BodyParts3D airway/vessel meshes (CC BY 4.0, DBCLS) replace the procedural tubes once loaded; tools/bp3d/build_lungs.py
  const realP = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/lungs-bp3d.glb').catch(e => (console.warn('lungs-bp3d.glb not loaded, keeping procedural airways', e), null));

  const reg = (id, mesh, parent = group) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    parent?.add(mesh); // null: mesh already sits in its own hierarchy
    return mesh;
  };
  const anchor = (id, p, left = p.x < MIDLINE_X) => (anchors[id] = { pos: p.clone(), left });

  // World-space float geometry from a (quantized) GLB mesh, welded so normals are smooth
  const bake = mesh => {
    mesh.updateWorldMatrix(true, false);
    const src = mesh.geometry.attributes.position;
    const pos = new Float32Array(src.count * 3);
    const p = new THREE.Vector3();
    for (let i = 0; i < src.count; i++) p.fromBufferAttribute(src, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (mesh.geometry.index) g.setIndex([...mesh.geometry.index.array]);
    g = mergeVertices(g, 1e-3);
    g.computeVertexNormals();
    return g;
  };
  const verts = g => {
    const a = g.attributes.position, out = [];
    for (let i = 0; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i));
    return out;
  };
  const centroid = pts => pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);

  // CT meshes have no UVs: project the lobular texture along each vertex's dominant normal axis
  const addBoxUV = g => {
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const [u, v] = ax > ay && ax > az ? [p.getZ(i), p.getY(i)] : ay > az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv[i * 2] = u * 0.06;
      uv[i * 2 + 1] = v * 0.06;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  };
  // Subtle mottling (real lungs are pink with grey patches) as vertex colours
  const addMottle = (g, base) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 0.9 + y * 0.4) * Math.sin(y * 0.7 - z * 0.8) * Math.sin(z * 1.1 + x * 0.3);
      c.setHex(base).offsetHSL(0, -0.06 * Math.max(0, n), 0.05 * n - 0.03 * Math.max(0, -y - 10) / 8);
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };

  // Occupational fibrosis: greyer, paler lungs with dark dust deposits (alternative colour set)
  const dusty = g => {
    const p = g.attributes.position, src = g.attributes.color, col = new Float32Array(p.count * 3), c = new THREE.Color(), dark = new THREE.Color(0x35302f);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 2.3 + z * 0.7) * Math.sin(y * 2.1 - x * 0.5) * Math.sin(z * 2.7 + y * 0.9);
      c.fromBufferAttribute(src, i).offsetHSL(0, -0.18, 0.02).lerp(dark, THREE.MathUtils.smoothstep(n, 0.2, 0.55) * 0.8);
      c.toArray(col, i * 3);
    }
    return new THREE.BufferAttribute(col, 3);
  };

  const LOBES = [
    ['lung_upper_lobe_right', 'right-upper-lobe', 'right', 0xdc9a9b],
    ['lung_middle_lobe_right', 'right-middle-lobe', 'right', 0xe2a6a4],
    ['lung_lower_lobe_right', 'right-lower-lobe', 'right', 0xd69092],
    ['lung_upper_lobe_left', 'left-upper-lobe', 'left', 0xdea0a0],
    ['lung_lower_lobe_left', 'left-lower-lobe', 'left', 0xd69496],
  ];

  // ---------- bronchial tree: grows toward clusters of real lobe vertices ----------
  function split2(pts) {
    const c = centroid(pts);
    let a = pts.reduce((m, p) => (p.distanceToSquared(c) > m.distanceToSquared(c) ? p : m));
    let b = pts.reduce((m, p) => (p.distanceToSquared(a) > m.distanceToSquared(a) ? p : m));
    let A = [], B = [];
    for (let it = 0; it < 3; it++) {
      A = []; B = [];
      for (const p of pts) (p.distanceToSquared(a) < p.distanceToSquared(b) ? A : B).push(p);
      if (!A.length || !B.length) break;
      a = centroid(A); b = centroid(B);
    }
    return [A, B].filter(x => x.length);
  }

  const MAX_DEPTH = 6;
  function grow(start, dir, r, pts, depth, parent, out) {
    if (depth > MAX_DEPTH || pts.length < 4) return;
    for (const C of split2(pts)) {
      const c = centroid(C);
      const toC = c.clone().sub(start);
      const end = start.clone().addScaledVector(toC, depth === 0 ? 0.42 : 0.5);
      const L = end.distanceTo(start);
      if (L < 0.25) continue;
      const mid = start.clone().addScaledVector(dir, L * 0.3).lerp(end, 0.35);
      const rEnd = Math.max(0.035, r * 0.79); // Murray's law: r_child ≈ r_parent / ∛2
      const seg = { pts: [start, mid, end], r0: r, r1: rEnd, depth, parent };
      out.push(seg);
      grow(end, end.clone().sub(mid).normalize(), rEnd, C, depth + 1, seg, out);
    }
  }

  const tubeGeo = (pts, r0, r1, tub = 6, rad = 7) => buildTaperedTube(pts.map(p => p.toArray()), u => THREE.MathUtils.lerp(r0, r1, u), tub, rad);

  // Vessel running beside an airway segment (arteries hug the bronchi; veins drawn on the other side)
  const sideOffset = (seg, k) => {
    const d = seg.pts[2].clone().sub(seg.pts[0]).normalize();
    const side = new THREE.Vector3().crossVectors(d, Math.abs(d.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize();
    return seg.pts.map((p, i) => p.clone().addScaledVector(side, k * [seg.r0, (seg.r0 + seg.r1) / 2, seg.r1][i] * 1.9));
  };

  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, transparent: true, ...o,
  });

  function build(ctRoot, bodyRoot) {
    if (lungsBuilt) return;
    lungsBuilt = true;

    // ---------- 1. Lobes (real CT) ----------
    const lobeGeos = {}, lungVerts = { right: [], left: [] };
    for (const [name, id, side, color] of LOBES) {
      const src = ctRoot.getObjectByName(name);
      if (!src) continue;
      const g = bake(src);
      addBoxUV(g);
      addMottle(g, color);
      lobeGeos[id] = g;
      lungVerts[side].push(...verts(g));
    }

    // Hilum = medial surface point at the lung root (posterior-middle band), carina from the CT trachea
    const tracheaSrc = ctRoot.getObjectByName('trachea');
    const tVerts = tracheaSrc ? verts(bake(tracheaSrc)) : [];
    const bins = new Map();
    for (const p of tVerts) {
      const k = Math.round(p.y);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(p);
    }
    // Trachea centreline: slices whose width < 3.4 cm (below that the CT mesh splits into the bronchi)
    const slices = [...bins.entries()].sort((a, b) => b[0] - a[0]).map(([, ps]) => {
      const xs = ps.map(p => p.x);
      return { c: centroid(ps), w: Math.max(...xs) - Math.min(...xs) };
    });
    const tubeSlices = [];
    for (const s of slices) { if (s.w > 3.4 && tubeSlices.length > 3) break; tubeSlices.push(s); }
    const carina = tubeSlices.length ? tubeSlices.at(-1).c.clone() : new THREE.Vector3(-2.2, -1, -2.5);
    const cric = bodyRoot.getObjectByName('Cricoid_cartilage');
    const cricBox = cric ? new THREE.Box3().setFromObject(cric) : null;
    const tracheaTop = cricBox ? new THREE.Vector3((cricBox.min.x + cricBox.max.x) / 2, cricBox.min.y + 0.2, (cricBox.min.z + cricBox.max.z) / 2 - 0.2) : tubeSlices[0].c;
    const tracheaPts = [tracheaTop, ...tubeSlices.filter(s => s.c.y < tracheaTop.y - 1.5).map(s => s.c)];
    // Smooth the centreline: keep every 2nd slice plus the carina
    const trachLine = tracheaPts.filter((_, i) => i === 0 || i % 2 === 0 || i === tracheaPts.length - 1);

    const hilum = side => {
      const vs = lungVerts[side].filter(p => p.y > carina.y - 5 && p.y < carina.y + 1.5 && p.z > carina.z - 4 && p.z < carina.z + 3);
      const sgn = side === 'right' ? 1 : -1;
      const medial = vs.length ? vs.reduce((m, p) => (p.x * sgn > m.x * sgn ? p : m)) : carina;
      return new THREE.Vector3(medial.x - sgn * 1.6, carina.y - (side === 'right' ? 1.2 : 1.8), carina.z + 0.2);
    };

    const lobeMat = color => {
      const m = mat(0xffffff, {
        vertexColors: true, map: lungTex.map, bumpMap: lungTex.bumpMap, bumpScale: 0.6,
        roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.22, sheen: 0.4, sheenColor: new THREE.Color(0xffd5d5),
        side: THREE.DoubleSide, depthWrite: false,
      });
      lobeMats.push(m);
      return m;
    };

    const trees = {};
    for (const side of ['right', 'left']) {
      const h = hilum(side);
      const pivot = new THREE.Group();
      pivot.position.copy(h);
      lungGroups[side] = pivot;
      group.add(pivot);
      const inv = h.clone().negate();

      // Primary bronchus: carina → hilum (right short, wide, steep; left long, narrow, oblique)
      const rMain = side === 'right' ? 0.78 : 0.62;
      const bend = carina.clone().lerp(h, 0.5).add(new THREE.Vector3(0, side === 'right' ? -0.2 : 0.4, 0));
      const mainSeg = { pts: [carina, bend, h], r0: 0.85, r1: rMain, depth: -1, parent: null };
      trees[side] = { main: mainSeg, segs: [], h };

      for (const [, id, s] of LOBES) {
        if (s !== side || !lobeGeos[id]) continue;
        const g = lobeGeos[id];
        const lobe = new THREE.Mesh(g.clone().translate(inv.x, inv.y, inv.z), lobeMat());
        lobe.renderOrder = 2;
        reg(id, lobe, pivot);
        lobeMeshes.push(lobe);
        lobe.geometry.userData.colors = { healthy: lobe.geometry.attributes.color, fibrosis: dusty(lobe.geometry) };
        (parts.lungs ??= []).push(lobe);

        // Label anchor: front surface near the centroid; lower lobes (mostly posterior) on their
        // lateral surface in the lower third so labels don't sit on the middle lobe / lingula
        const vs = verts(g), c = centroid(vs);
        if (id.endsWith('lower-lobe')) {
          const ys = vs.map(p => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const lat = vs.filter(p => p.y < y0 + (y1 - y0) / 3).reduce((m, p) => (Math.abs(p.x - MIDLINE_X) > Math.abs(m.x - MIDLINE_X) ? p : m));
          anchor(id, lat.clone().add(new THREE.Vector3(Math.sign(lat.x - MIDLINE_X) * 0.4, 0, 0)));
        } else {
          const front = vs.filter(p => Math.abs(p.x - c.x) < 2.5 && Math.abs(p.y - c.y) < 2.5).reduce((m, p) => (p.z > m.z ? p : m), c);
          anchor(id, front.clone().add(new THREE.Vector3(0, 0, 0.4)));
        }

        // Bronchial tree aimed at sampled lobe vertices pulled 30% toward the lobe centre (stays inside)
        const sample = vs.filter((_, i) => i % 6 === 0).map(p => p.clone().lerp(c, 0.3));
        const lobar = { pts: [h, h.clone().lerp(c, 0.15), h.clone().lerp(c, 0.3)], r0: rMain * 0.85, r1: rMain * 0.7, depth: 0, parent: mainSeg };
        trees[side].segs.push(lobar);
        grow(lobar.pts[2], c.clone().sub(h).normalize(), lobar.r1, sample, 1, lobar, trees[side].segs);
      }
    }
    anchor('lungs', new THREE.Vector3(MIDLINE_X - 9, 4, 8));

    // ---------- 2. Airway + vessel meshes ----------
    const cls = d => (d <= 0 ? 'secondary-bronchi' : d <= 2 ? 'tertiary-bronchi' : 'bronchioles');
    const airwayMat = {
      'secondary-bronchi': mat(0xe9e2d3, { roughness: 0.5 }),
      'tertiary-bronchi': mat(0xeddcd0, { roughness: 0.5 }),
      bronchioles: mat(0xf0c9c2, { roughness: 0.55 }),
    };
    for (const side of ['right', 'left']) {
      const { segs, h } = trees[side];
      const byCls = {}, art = [], vein = [];
      for (const s of segs) {
        const local = s.pts.map(p => p.clone().sub(h));
        (byCls[cls(s.depth)] ??= []).push(tubeGeo(local, s.r0, s.r1, s.depth < 2 ? 8 : 5, s.depth < 2 ? 10 : 6));
        if (s.depth <= 4) {
          const ls = { ...s, pts: local };
          art.push(tubeGeo(sideOffset(ls, 1), s.r0 * 0.8, s.r1 * 0.8, 5, 6));
          vein.push(tubeGeo(sideOffset(ls, -1).map(p => p.add(new THREE.Vector3(0, -0.25, 0.1))), s.r0 * 0.85, s.r1 * 0.85, 5, 6));
        }
      }
      // Asthma view: same tree, tertiary bronchi and bronchioles narrowed and inflamed
      const tight = segs.filter(s => s.depth >= 1).map(s => tubeGeo(s.pts.map(p => p.clone().sub(h)), s.r0 * (s.depth >= 3 ? 0.5 : 0.65), s.r1 * (s.depth >= 3 ? 0.5 : 0.65), 5, 6));
      const am = reg('asthma', new THREE.Mesh(mergeGeometries(tight), mat(0xa63a6a, { roughness: 0.45 })), lungGroups[side]); // raspberry: inflamed, kept apart from artery red
      am.visible = false;
      asthmaMeshes.push(am);
      for (const [id, geos] of Object.entries(byCls)) {
        treeMeshes.push(reg(id, new THREE.Mesh(mergeGeometries(geos), airwayMat[id]), lungGroups[side]));
      }
      treeMeshes.push(reg('lung-arteries', new THREE.Mesh(mergeGeometries(art), mat(0x46629f)), lungGroups[side]));
      treeMeshes.push(reg('lung-veins', new THREE.Mesh(mergeGeometries(vein), mat(0xc0392f)), lungGroups[side]));
    }
    for (const id of ['secondary-bronchi', 'tertiary-bronchi', 'bronchioles', 'lung-arteries', 'lung-veins']) {
      const p = parts[id][0].geometry.boundingBox ?? (parts[id][0].geometry.computeBoundingBox(), parts[id][0].geometry.boundingBox);
      anchor(id, p.getCenter(new THREE.Vector3()).add(lungGroups.right.position).add(new THREE.Vector3(id === 'bronchioles' ? -2 : 0, id === 'lung-veins' ? -3 : id === 'lung-arteries' ? 3 : 0, 3)));
    }

    // Trachea (C-rings open at the back) + primary bronchi
    const cartMat = mat(0xeee6d6, { roughness: 0.45, clearcoat: 0.5 });
    const trachea = reg('trachea', new THREE.Mesh(tubeGeo(trachLine, 0.95, 0.9, 24, 18), mat(0xe8c7bd, { roughness: 0.5 })));
    const ringGeo = new THREE.TorusGeometry(1, 0.13, 6, 24, Math.PI * 1.6).rotateZ(-Math.PI * 0.3).rotateX(Math.PI / 2);
    const tCurve = new THREE.CatmullRomCurve3(trachLine);
    const N_RINGS = 18;
    const rings = new THREE.InstancedMesh(ringGeo, cartMat, N_RINGS);
    const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N_RINGS; i++) {
      const u = 0.04 + (i / (N_RINGS - 1)) * 0.92;
      const tan = tCurve.getTangentAt(u).negate();
      q.setFromUnitVectors(up, tan);
      // Open side of each ring faces posteriorly (-z), where the oesophagus lies
      m4.compose(tCurve.getPointAt(u), q, new THREE.Vector3(1.0, 1, 1.0));
      rings.setMatrixAt(i, m4);
    }
    rings.userData.ringOf = 'trachea';
    reg('trachea', rings);
    anchor('trachea', tCurve.getPointAt(0.35).add(new THREE.Vector3(0, 0, 1.1)));

    const primGeos = [];
    for (const side of ['right', 'left']) primGeos.push(tubeGeo(trees[side].main.pts, 0.85, trees[side].main.r1, 10, 14));
    reg('primary-bronchi', new THREE.Mesh(mergeGeometries(primGeos), mat(0xe6d9c8, { roughness: 0.5 })));
    anchor('primary-bronchi', trees.left.main.pts[1].clone().add(new THREE.Vector3(0.5, 0, 1)), false);

    // Main pulmonary arteries from the pulmonary trunk bifurcation, veins to the left atrium
    const trunkTop = new THREE.Vector3(0.4, 4.2, 1.2);
    const la = { right: new THREE.Vector3(-3.2, -2.2, -3.2), left: new THREE.Vector3(1.2, -2.4, -3.4) };
    const pa = [], pv = [];
    for (const side of ['right', 'left']) {
      const h = trees[side].h;
      const aEnd = h.clone().add(new THREE.Vector3(0, 0.9, 0.9));
      pa.push(tubeGeo([trunkTop, trunkTop.clone().lerp(aEnd, 0.5).add(new THREE.Vector3(0, 0.8, -1.2)), aEnd], 1.05, 0.7, 14, 12));
      const vStart = h.clone().add(new THREE.Vector3(0, -1.4, 0.3));
      pv.push(tubeGeo([vStart, vStart.clone().lerp(la[side], 0.5).add(new THREE.Vector3(0, -0.3, 0)), la[side]], 0.55, 0.6, 10, 10));
    }
    treeMeshes.push(reg('lung-arteries', new THREE.Mesh(mergeGeometries(pa), mat(0x46629f))));
    treeMeshes.push(reg('lung-veins', new THREE.Mesh(mergeGeometries(pv), mat(0xc0392f))));

    // ---------- 3. Pleura: translucent shell 0.35 cm outside each lung (visceral = lung surface) ----------
    pleuraMat = mat(0xdfe9f2, { roughness: 0.2, clearcoat: 1, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    for (const side of ['right', 'left']) {
      const geos = LOBES.filter(l => l[2] === side && lobeGeos[l[1]]).map(l => {
        const g = lobeGeos[l[1]].clone();
        g.deleteAttribute('uv'); g.deleteAttribute('color');
        const p = g.attributes.position, n = g.attributes.normal;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.35, p.getY(i) + n.getY(i) * 0.35, p.getZ(i) + n.getZ(i) * 0.35);
        const h = lungGroups[side].position;
        return g.translate(-h.x, -h.y, -h.z);
      });
      const shell = new THREE.Mesh(mergeGeometries(geos), pleuraMat);
      shell.renderOrder = 3;
      reg('pleura', shell, lungGroups[side]);
    }
    const lBox = new THREE.Box3().setFromObject(lungGroups.left);
    anchor('pleura', new THREE.Vector3(lBox.max.x + 0.2, (lBox.min.y + lBox.max.y) / 2 + 2, 0), false);

    // ---------- 4. Diaphragm (real Z-Anatomy mesh): muscular periphery + pale central tendon ----------
    const dSrc = bodyRoot.getObjectByName('Diaphragm');
    let diaphragmWorld = null;
    if (dSrc) {
      const g = bake(dSrc);
      diaphragmWorld = g.clone();
      g.computeBoundingBox();
      const bb = g.boundingBox.clone(); // translate() below recomputes the geometry box in place
      const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const tendon = p.getY(i) > bb.max.y - 3.2 && Math.abs(p.getX(i) - MIDLINE_X) < 6.5 && p.getZ(i) > bb.min.z + 4;
        c.setHex(tendon ? 0xe9dcc6 : 0xa84c45).offsetHSL(0, 0, Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.3) * 0.025);
        c.toArray(col, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      diaphragmPivot = new THREE.Group();
      diaphragmPivot.position.set(MIDLINE_X, bb.min.y, 0);
      g.translate(-MIDLINE_X, -bb.min.y, 0);
      group.add(diaphragmPivot);
      reg('diaphragm', new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })), diaphragmPivot);
      anchor('diaphragm', new THREE.Vector3(MIDLINE_X + 3, bb.min.y + 7, bb.max.z - 1.5), false);
    }

    // ---------- 5. Larynx (real thyroid + cricoid cartilage) and a procedural epiglottis ----------
    const larynxMat = mat(0xe3dccb, { roughness: 0.45, clearcoat: 0.5 });
    for (const name of ['Thyroid_cartilage', 'Cricoid_cartilage']) {
      const s = bodyRoot.getObjectByName(name);
      if (s) reg('larynx', new THREE.Mesh(bake(s), larynxMat));
    }
    const thy = bodyRoot.getObjectByName('Thyroid_cartilage');
    if (thy) {
      const tb = new THREE.Box3().setFromObject(thy);
      const tc = tb.getCenter(new THREE.Vector3());
      anchor('larynx', new THREE.Vector3(tc.x, tc.y, tb.max.z + 0.3), false);
      // Leaf-shaped, curled epiglottis: narrow stalk, broad rounded tip, folded about its midline
      const NU = 14, NV = 12, ep = [], ei = [];
      for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
        const t = i / NU, v = (j / NV) * 2 - 1;
        let w = 0.28 + 0.72 * Math.sin(Math.min(t * 1.05, 1) * Math.PI * 0.62);
        if (t > 0.72) w *= Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) * 0.92 + 0.08;
        ep.push(v * w, -0.35 + 1.35 * t, -0.55 * v * v * w + 0.25 * t * t + 0.03 * Math.sin(t * 9 + v * 4));
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; ei.push(a, b, a + 1, b, b + 1, a + 1); }
      const epiG = new THREE.BufferGeometry();
      epiG.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); epiG.setIndex(ei); epiG.computeVertexNormals();
      const epi = new THREE.Mesh(epiG, mat(0xe8b9ae, { side: THREE.DoubleSide, roughness: 0.4 }));
      epi.scale.set(1.1, 1.9, 0.35);
      epi.rotation.x = -0.35;
      epi.position.set(tc.x, tb.max.y + 0.2, tc.z - 0.6);
      reg('epiglottis', epi);
      anchor('epiglottis', epi.position.clone().add(new THREE.Vector3(0, 1.2, 0.3)), true);
    }

    // ---------- 5b. Nose → pharynx → glottis, and breathing control (brain stem, nerves, rib cage) ----------
    const ctx = { bodyRoot, reg, anchor, bake, mat, tubeGeo, group, parts, MX: MIDLINE_X };
    upper = buildUpperAirway({ ...ctx, tracheaTop, larynxMeshes: parts.larynx ?? [] });
    group.add(upper.group);
    control = buildRespControl({ ...ctx, diaphragmGeo: diaphragmWorld });

    // Alveoli marker on the front of the lingula (left upper lobe, lower third)
    const lul = lobeGeos['left-upper-lobe'] ? verts(lobeGeos['left-upper-lobe']) : [new THREE.Vector3(6, -8, 4)];
    const ly = lul.map(p => p.y), ly0 = Math.min(...ly), ly1 = Math.max(...ly);
    const spot = lul.filter(p => p.y < ly0 + (ly1 - ly0) * 0.3).reduce((m, p) => (p.z > m.z ? p : m)).clone().add(new THREE.Vector3(0, 0, 0.4));
    anchors.alveoli = { pos: spot, left: false, inset: inset.anchors.alveoli.pos };
    const leader = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([spot, inset.center.clone().add(new THREE.Vector3(-7, -1, 0))]),
      new THREE.LineDashedMaterial({ color: 0x5f6368, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.7 }),
    );
    leader.computeLineDistances();
    group.add(leader);
    inset.leader = leader;

    // ---------- 6. Air-flow particles along trachea → bronchus → random leaf paths ----------
    const leafPaths = [];
    for (const side of ['right', 'left']) {
      const leaves = trees[side].segs.filter(s => !trees[side].segs.some(o => o.parent === s));
      for (let i = 0; i < leaves.length; i += Math.max(1, Math.floor(leaves.length / 24))) {
        const chain = [];
        for (let s = leaves[i]; s; s = s.parent) chain.unshift(s);
        const pts = [...upper.airPaths[leafPaths.length % 2], ...trachLine.slice(1)]; // alternate nostrils
        for (const s of chain) pts.push(s.pts[1], s.pts[2]);
        const curve = new THREE.CatmullRomCurve3(pts);
        leafPaths.push(curve.getSpacedPoints(150));
      }
    }
    airPaths = leafPaths;
    const N = 220;
    airDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false }), N);
    airDots.renderOrder = 10;
    airDots.frustumCulled = false;
    airDots.userData.state = Array.from({ length: N }, () => ({ path: Math.floor(Math.random() * leafPaths.length), u: Math.random(), jit: Math.random() }));
    group.add(airDots);

    realP.then(gltf => gltf && applyReal(gltf, { carina, tracheaTop, trachLine, trees })).catch(e => console.error('applyReal (lungs) failed:', e));
  }

  // ---------- breathing + display ----------
  // ---------- swap the procedural tubes for the real BodyParts3D meshes, fitted to the CT lungs ----------
  function applyReal(gltf, { carina, tracheaTop, trachLine, trees }) {
    gltf.scene.updateMatrixWorld(true);
    const G = n => { const m = gltf.scene.getObjectByName(n); return m ? bake(m) : null; };
    const trachG = G('trachea-M');
    if (!trachG) return;
    // Fit: BP3D trachea (carina → top) onto the CT carina → cricoid; y stretched ~1.2 above the carina (CT lungs are taller), ~1.03 below
    trachG.computeBoundingBox();
    const tb = trachG.boundingBox, ends = pred => centroid(verts(trachG).filter(pred));
    const bot = ends(p => p.y < tb.min.y + 0.4), top = ends(p => p.y > tb.max.y - 0.4);
    const yUp = (tracheaTop.y - carina.y) / (top.y - bot.y), yDn = 1.03, span = top.y - bot.y;
    const o0 = carina.clone().sub(bot), o1 = tracheaTop.clone().sub(top);
    const vessel = new Set(['art-L', 'art-R', 'vein-L', 'vein-R', 'trunk-M']);
    const fit = (g, soft) => {
      const a = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        const dy = v.y - bot.y, t = THREE.MathUtils.clamp(dy / span, 0, 1);
        // Vessels keep the heart-side end where it was (blend by distance from the midline)
        const w = soft ? THREE.MathUtils.smoothstep(Math.abs(v.x - MIDLINE_X), 1, 4) : 1;
        const y = carina.y + dy * (dy > 0 ? yUp : yDn);
        a.setXYZ(i, v.x + THREE.MathUtils.lerp(o0.x, o1.x, t) * w, THREE.MathUtils.lerp(v.y, y, w), v.z + THREE.MathUtils.lerp(o0.z, o1.z, t) * w);
      }
      g.computeVertexNormals();
      return g;
    };
    const swap = (mesh, g) => { if (!mesh) return; mesh.geometry.dispose(); mesh.geometry = g; };
    const subset = (g, keep) => {
      const idx = g.index.array, a = g.attributes.position, out = [], c = new THREE.Vector3(), t = new THREE.Vector3();
      for (let i = 0; i < idx.length; i += 3) {
        c.set(0, 0, 0);
        for (let k = 0; k < 3; k++) c.add(t.fromBufferAttribute(a, idx[i + k]));
        if (keep(c.divideScalar(3))) out.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      const r = g.clone(); r.setIndex(out);
      return r;
    };
    const on = (id, side) => parts[id]?.find(m => m.parent === (side ? lungGroups[side] : group));

    // Trachea (the real mesh carries the ring relief) and primary bronchi
    swap(on('trachea'), fit(trachG));
    for (const m of parts.trachea) if (m.isInstancedMesh) m.count = 0; // procedural C-rings no longer needed
    const mains = ['main-R', 'main-L'].map(G).filter(Boolean).map(g => fit(g));
    if (mains.length) swap(on('primary-bronchi'), mergeGeometries(mains.map(g => { g.deleteAttribute('uv'); return g; }), false));

    const airLeaves = [];
    for (const [side, S] of [['right', 'R'], ['left', 'L']]) {
      const piv = lungGroups[side], h = piv.position, local = g => g.translate(-h.x, -h.y, -h.z);
      const seg = G('seg-' + S), rest = ['branch-' + S, 'twig-' + S].map(G).filter(Boolean);
      if (seg) swap(on('secondary-bronchi', side), local(fit(seg)));
      if (rest.length) {
        const all = rest.map(g => fit(g)), merged = mergeGeometries(all, false);
        // proximal half of the finer branches = segmental/subsegmental (tertiary), the rest = bronchioles
        const d = p => p.distanceTo(h), ds = [];
        const a = merged.attributes.position, tmp = new THREE.Vector3();
        for (let i = 0; i < a.count; i += 5) ds.push(d(tmp.fromBufferAttribute(a, i)));
        ds.sort((x, y) => x - y);
        const cut = ds[Math.floor(ds.length * 0.5)];
        // leaf targets for the air particles: far ends of the distal branches, grouped spatially
        const far = verts(merged).filter(p => d(p) > ds[Math.floor(ds.length * 0.85)]);
        let clusters = [far];
        while (clusters.length < 14) clusters = clusters.flatMap(c => (c.length > 8 ? split2(c) : [c]));
        for (const c of clusters) airLeaves.push({ h, leaf: c.reduce((m, p) => (d(p) > d(m) ? p : m)) });
        swap(on('tertiary-bronchi', side), local(subset(merged, p => d(p) < cut)));
        const distal = subset(merged, p => d(p) >= cut);
        swap(on('bronchioles', side), local(distal.clone()));
        // Asthma: same distal tree, walls pushed inward so the lumen is narrower
        const tight = merged.clone(), ta = tight.attributes.position, tn = tight.attributes.normal;
        for (let i = 0; i < ta.count; i++) ta.setXYZ(i, ta.getX(i) - tn.getX(i) * 0.05, ta.getY(i) - tn.getY(i) * 0.05, ta.getZ(i) - tn.getZ(i) * 0.05);
        swap(on('asthma', side), local(subset(tight, p => d(p) >= cut)));
      }
      swap(on('lung-arteries', side), local(fit(G('art-' + S), true)));
      swap(on('lung-veins', side), local(fit(G('vein-' + S), true)));
    }
    swap(on('lung-arteries'), fit(G('trunk-M'), true));
    // The old trunk-to-atrium vein stubs are gone: the real veins now sit in each lung's own group
    const stub = on('lung-veins');
    if (stub) {
      stub.parent?.remove(stub);
      for (const arr of [parts['lung-veins'], targets, treeMeshes]) arr.splice(arr.indexOf(stub), 1);
    }

    // Air particles follow the real tree: nose → trachea → hilum → mid-branch → leaf
    const paths = [];
    airLeaves.forEach(({ h, leaf }, i) => {
      const mid = h.clone().lerp(leaf, 0.5).add(new THREE.Vector3(Math.sin(i * 7) * 0.4, Math.cos(i * 5) * 0.4, 0));
      const pts = [...upper.airPaths[i % 2], ...trachLine.slice(1), carina, h, mid, leaf];
      paths.push(new THREE.CatmullRomCurve3(pts).getSpacedPoints(150));
    });
    if (paths.length) {
      airPaths = paths;
      airDots.userData.state.forEach(s => (s.path = Math.floor(Math.random() * paths.length)));
    }
  }

  const BREATH = 5; // s per breath → 12/min (NCERT: 12–16/min); inspiration ~1/3, expiration ~2/3
  const AMP = { healthy: 1, asthma: 0.8, emphysema: 0.6, fibrosis: 0.45 };
  let breathT = 0, lastV = 0;
  const inhaled = new THREE.Color(0x56c5f0), exhaled = new THREE.Color(0x9a86c2);
  const pm = new THREE.Matrix4(), pp = new THREE.Vector3();

  function update(dt, { breathing, airflow, active }) {
    if (breathing) breathT += dt;
    const ph = (breathT % BREATH) / BREATH;
    const insp = ph < 0.34;
    // Disorders: stiff (fibrosis) or over-inflated, recoil-less (emphysema) lungs move less air
    const v = AMP[condition] * (insp ? 0.5 - 0.5 * Math.cos((Math.PI * ph) / 0.34) : 0.5 + 0.5 * Math.cos((Math.PI * (ph - 0.34)) / 0.66));
    const base = condition === 'emphysema' ? 0.04 : 0;
    // Lungs expand about each hilum, mostly downward/outward; diaphragm flattens ~1.5 cm
    for (const [side, g] of Object.entries(lungGroups)) {
      const sx = 1 + base + 0.035 * v;
      g.scale.set(sx, 1 + base + 0.06 * v, 1 + base + 0.045 * v);
      g.position.y = g.userData.y0 ?? (g.userData.y0 = g.position.y);
      g.position.y -= 0.5 * v;
      g.position.x = (g.userData.x0 ?? (g.userData.x0 = g.position.x)) + (side === 'right' ? -0.3 : 0.3) * v;
    }
    if (diaphragmPivot) diaphragmPivot.scale.y = (condition === 'emphysema' ? 0.94 : 1) - 0.072 * v;
    inset.update(dt, active, v);
    upper?.update(v);
    control?.update(dt, v, insp, breathing, active);

    if (airDots) {
      airDots.visible = airflow && active;
      if (airDots.visible) {
        const flow = (v - lastV) / Math.max(dt, 1e-4); // >0 inspiration
        airDots.material.color.copy(flow >= 0 ? inhaled : exhaled);
        airDots.userData.state.forEach((s, i) => {
          s.u += flow * (condition === 'asthma' ? 0.09 : 0.18) * dt * (0.7 + 0.6 * s.jit); // asthma: less air gets through
          if (s.u > 1) { s.u -= 1; s.path = Math.floor(Math.random() * airPaths.length); }
          if (s.u < 0) { s.u += 1; s.path = Math.floor(Math.random() * airPaths.length); }
          const P = airPaths[s.path], f = s.u * (P.length - 1), k = Math.min(P.length - 2, Math.floor(f));
          pp.lerpVectors(P[k], P[k + 1], f - k);
          airDots.setMatrixAt(i, pm.makeTranslation(pp.x, pp.y, pp.z));
        });
        airDots.instanceMatrix.needsUpdate = true;
      }
    }
    lastV = v;
    return { insp, v };
  }

  /**
   * organ: which organ the user is studying; level: zoom level; farT: body fade (heart mode);
   * airT: 0 at Lungs level → 1 at Airways level (lung tissue fades so the bronchial tree shows).
   */
  function setDisplayState({ organ, level, farT, airT, selected }) {
    const lungsMode = organ === 'lungs';
    const tissueOp = lungsMode ? THREE.MathUtils.lerp(0.94, 0.13, airT) : 0.32 * farT;
    for (const m of lobeMats) {
      m.opacity = tissueOp;
      m.depthWrite = tissueOp > 0.9;
    }
    for (const g of Object.values(lungGroups)) g.visible = tissueOp > 0.01 || lungsMode;
    const tight = id => condition === 'asthma' && (id === 'tertiary-bronchi' || id === 'bronchioles');
    for (const m of [...treeMeshes, ...asthmaMeshes]) {
      m.visible = lungsMode && airT > 0.05 && (m.userData.id === 'asthma' ? condition === 'asthma' : !tight(m.userData.id));
      m.material.opacity = Math.min(1, airT * 1.4);
    }
    if (pleuraMat) pleuraMat.opacity = lungsMode ? 0.16 * (1 - airT) : 0;
    for (const id of ['trachea', 'primary-bronchi', 'larynx', 'epiglottis', 'diaphragm']) {
      const ctx = id === 'trachea' || id === 'primary-bronchi'; // also faint context in the heart's body view
      for (const m of parts[id] ?? []) {
        m.visible = lungsMode || (ctx && farT > 0.01);
        m.material.opacity = !lungsMode ? 0.45 * farT : id === 'diaphragm' ? 0.9 - 0.45 * airT : 1;
        m.material.depthWrite = m.material.opacity > 0.9;
      }
    }
    for (const m of parts.pleura ?? []) m.visible = lungsMode && airT < 0.95;
    if (upper) {
      upper.group.visible = control.group.visible = lungsMode && level !== 3;
      upper.setLevel(level);
    }
    // Ribs + intercostals keep the body's faint thorax opacity; lift it (and draw over the lobes) while selected
    for (const id of ['rib-cage', 'intercostals']) for (const m of parts[id] ?? []) m.renderOrder = selected === id ? 3 : 0;
    if (lungsMode && (selected === 'rib-cage' || selected === 'intercostals')) {
      for (const m of parts[selected]) {
        m.material.opacity = Math.max(m.material.opacity, 0.5);
        m.material.visible = true;
      }
    }
    inset.group.visible = lungsMode && level >= 1;
    if (inset.leader) inset.leader.visible = lungsMode && level >= 1;
  }

  function setCondition(c) {
    condition = c;
    for (const m of lobeMeshes) m.geometry.setAttribute('color', m.geometry.userData.colors[c === 'fibrosis' ? 'fibrosis' : 'healthy']);
    inset.setCondition(c);
  }

  return { group, parts, targets, anchors, notes: inset.notes, build, update, setDisplayState, setCondition, insetCenter: inset.center };
}
