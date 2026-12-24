import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { makeLungTexture } from './textures.js';
import { grain, LOOK } from './realism.js';
import { carryOcc, loadBP3D } from './load-bp3d.js';
import { createAlveolusInset } from './anatomy-alveoli.js';
import { buildUpperAirway } from './anatomy-upper-airway.js';
import { buildRespControl } from './anatomy-resp-control.js';

/**
 * Real-scale respiratory system (1 unit = 1 cm): Z-Anatomy lobes (organs.glb) and diaphragm (body.glb),
 * airways down to the segment bronchi, pleura, larynx cartilages and tracheal rings (assets/airways.glb,
 * tools/atlas/airways.mjs), BodyParts3D pulmonary vessels. Adds bronchioles grown from the real bronchus tips,
 * breathing and air-flow animation, and a magnified alveolus inset.
 * Call build(ctRoot, bodyRoot) once both GLBs are loaded and aligned.
 */
export function createHumanLungs() {
  const all = new THREE.Group(), group = new THREE.Group(); // group = the lungs in the body, without the alveoli view beside it
  const parts = {};
  const targets = [];
  const anchors = {}; // id -> { pos: Vector3 (world), left: bool }
  const inset = createAlveolusInset();
  all.add(group, inset.group);
  Object.assign(parts, inset.parts);
  targets.push(...inset.targets);
  Object.assign(anchors, inset.anchors);

  const MIDLINE_X = -2.2;
  const lungGroups = {}; // 'right' | 'left' -> pivot group (scaled while breathing)
  const lobeMats = [];
  const treeMeshes = []; // shown at the Airways level
  let pleuraMat, diaphragmPivot, airDots, airPaths = [], built = null;
  let upper = null, control = null, condition = 'healthy';
  const lobeMeshes = [], asthmaMeshes = [];
  const lungTex = makeLungTexture();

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
    g = carryOcc(mesh.geometry, pos, mergeVertices(g, 1e-3));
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

  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, transparent: true, ...o,
  });

  // ---------- the real airway tree as one graph: branch tips, and the way down to each from the top of the trachea ----------
  function airwayGraph(records) {
    const pts = [], near = [], info = [], cells = new Map(), H = 0.15;
    const link = (a, b) => { const d = pts[a].distanceTo(pts[b]); near[a].push([b, d]); near[b].push([a, d]); };
    const key = (p, i = 0, j = 0, k = 0) => `${Math.floor(p.x / H) + i},${Math.floor(p.y / H) + j},${Math.floor(p.z / H) + k}`;
    for (const { name, geometry } of records) {
      const base = pts.length, idx = geometry.index.array;
      for (const p of verts(geometry)) { pts.push(p); near.push([]); info.push(name.split('|')[0]); }
      for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) link(base + idx[i + k], base + idx[i + ((k + 1) % 3)]);
    }
    // the atlas tubes are separate shells that touch (≤ 0.11 cm): bridge them
    pts.forEach((p, a) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++)
        for (const b of cells.get(key(p, i, j, k)) ?? []) if (p.distanceTo(pts[b]) < H) link(a, b);
      (cells.get(key(p)) ?? cells.set(key(p), []).get(key(p))).push(a);
    });
    const dist = new Float64Array(pts.length).fill(Infinity), prev = new Int32Array(pts.length).fill(-1), heap = [];
    const push = (d, v) => { let i = heap.push([d, v]) - 1; for (let u; i && heap[(u = (i - 1) >> 1)][0] > d; i = u) [heap[i], heap[u]] = [heap[u], heap[i]]; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (heap[c + 1]?.[0] < heap[c][0]) c++;
          if (heap[c][0] >= heap[i][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]]; i = c;
        }
      }
      return top;
    };
    const yTop = Math.max(...pts.map(p => p.y));
    pts.forEach((p, i) => { if (p.y > yTop - 0.3) push((dist[i] = 0), i); });
    while (heap.length) {
      const [d, a] = pop();
      if (d > dist[a]) continue;
      for (const [b, w] of near[a]) if (d + w < dist[b]) { prev[b] = a; push((dist[b] = d + w), b); }
    }
    // tips: segment-bronchus vertices with nothing farther down the tree within 0.9 cm
    const order = pts.map((_, i) => i).filter(i => info[i] === 'tertiary-bronchi' && dist[i] < Infinity).sort((a, b) => dist[b] - dist[a]);
    const block = new Map(), B = p => [p.x, p.y, p.z].map(k => Math.floor(k / 0.9)); // 0.9 cm blocks: only the 27 around a point can hold one that near
    pts.forEach((p, i) => { if (dist[i] < Infinity) { const k = B(p).join(); (block.get(k) ?? block.set(k, []).get(k)).push(i); } });
    const around = p => { const [x, y, z] = B(p), out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) out.push(block.get(`${x + i},${y + j},${z + k}`) ?? []); return out; };
    const tips = order.filter(a => !around(pts[a]).some(l => l.some(b => dist[b] > dist[a] && pts[b].distanceToSquared(pts[a]) < 0.81)));
    // centreline from the trachea to a tip: centroid of the ring of surface around each step of the surface path
    const path = tip => {
      const chain = [];
      for (let a = tip, last = Infinity; a >= 0; a = prev[a]) if (last - dist[a] > 0.7 || prev[a] < 0) { chain.unshift(a); last = dist[a]; }
      return chain.map(a => {
        const R = info[a] === 'trachea' || info[a] === 'primary-bronchi' ? 2 : 0.7;
        return centroid(pts.filter((p, b) => Math.abs(dist[b] - dist[a]) < 0.3 && p.distanceTo(pts[a]) < R));
      });
    };
    return tips.map(path);
  }

  function build(ctRoot, bodyRoot) {
    return (built ??= Promise.all([loadBP3D('./assets/airways.glb'), loadBP3D('./assets/lungs-bp3d.glb')])
      .then(([air, vessels]) => assemble(ctRoot, bodyRoot, air, vessels)));
  }

  function assemble(ctRoot, bodyRoot, air, vessels) {
    // ---------- 1. Lobes (real CT) ----------
    const lobeGeos = {}, lungVerts = { right: [], left: [] };
    for (const [name, id, side, color] of LOBES) {
      const src = ctRoot.getObjectByName(name);
      if (!src) continue;
      src.visible = false; // the body's plain ghost of this lobe
      const g = bake(src);
      addBoxUV(g);
      addMottle(g, color);
      lobeGeos[id] = g;
      lungVerts[side].push(...verts(g));
    }

    // carina and trachea top from the body's trachea: only the BodyParts3D vessel fit uses them
    const tracheaSrc = ctRoot.getObjectByName('trachea');
    const tVerts = tracheaSrc ? verts(bake(tracheaSrc)) : [];
    if (tracheaSrc) tracheaSrc.visible = false;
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
    const fitTop = cricBox ? new THREE.Vector3((cricBox.min.x + cricBox.max.x) / 2, cricBox.min.y + 0.2, (cricBox.min.z + cricBox.max.z) / 2 - 0.2) : tubeSlices[0].c;

    const lobeMat = color => {
      const m = mat(0xffffff, {
        vertexColors: true, map: lungTex.map, bumpMap: lungTex.bumpMap, bumpScale: 0.6,
        roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.22, sheen: 0.4, sheenColor: new THREE.Color(0xffd5d5),
        side: THREE.DoubleSide, depthWrite: false,
      });
      grain(m, { bump: 0.12, mottle: 0.08, pattern: LOOK.lung.pattern, second: LOOK.lung.second, size: LOOK.lung.size });
      lobeMats.push(m);
      return m;
    };

    const real = (re, src = air) => src.filter(r => re.test(r.name)).map(r => r.geometry);
    const one = (re, src) => { const g = real(re, src); return g.length > 1 ? mergeGeometries(g) : g[0]; };
    // Each lung breathes about the point where its main bronchus forks, so that joint never opens
    const fork = S => {
      const main = verts(one(new RegExp(`^primary-bronchi\\|${S}`)));
      return centroid(verts(one(new RegExp(`^secondary-bronchi\\|${S}-`))).filter(p => main.some(q => q.distanceToSquared(p) < 0.16)));
    };

    const trees = {};
    for (const side of ['right', 'left']) {
      const S = side === 'right' ? 'R' : 'L', h = fork(S);
      const pivot = new THREE.Group();
      pivot.position.copy(h);
      lungGroups[side] = pivot;
      group.add(pivot);
      const inv = h.clone().negate();

      trees[side] = { h, S, segs: [], sample: [] };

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

        // bronchiole targets: lobe vertices pulled 30% toward the lobe centre (stays inside)
        trees[side].sample.push(...vs.filter((_, i) => i % 6 === 0).map(p => p.clone().lerp(c, 0.3)));
      }
    }
    const nearest = (pts, q) => pts.reduce((m, p) => (p.distanceToSquared(q) < m.distanceToSquared(q) ? p : m));
    anchor('lungs', nearest(lungVerts.right, new THREE.Vector3(MIDLINE_X - 9, 4, 8)));
    // ---------- 2. Airways: real down to the segment bronchi, bronchioles grown from their tips ----------
    const paths = airwayGraph(air.filter(r => /^(trachea\|wall|.*bronchi\|)/.test(r.name)));
    for (const path of paths) {
      const tip = path.at(-1), side = tip.x < MIDLINE_X ? 'right' : 'left';
      trees[side].segs.push({ tip, path, pts: [] });
    }
    for (const t of Object.values(trees)) {
      // every lobe point goes to its nearest bronchus tip
      for (const p of t.sample) t.segs.reduce((m, s) => (p.distanceToSquared(s.tip) < p.distanceToSquared(m.tip) ? s : m)).pts.push(p);
      t.twigs = [];
      for (const s of t.segs) {
        const root = { pts: [null, null, s.tip], path: s.path, parent: null };
        grow(s.tip, s.tip.clone().sub(s.path.at(-2)).normalize(), 0.1, s.pts, 4, root, t.twigs);
      }
    }

    const airwayMat = (color, roughness = 0.5) => mat(color, { roughness });
    const tube = (s, h, k) => tubeGeo(s.pts.map(p => p.clone().sub(h)), s.r0 * k, s.r1 * k, 5, 6);
    const add = (id, g, color, parent) => reg(id, new THREE.Mesh(g, airwayMat(color)), parent);
    const front = (g, keep = () => true) => verts(g).filter(keep).reduce((m, p) => (p.z > m.z ? p : m), new THREE.Vector3(0, 0, -1e9));
    for (const side of ['right', 'left']) {
      const { h, S, twigs } = trees[side], pivot = lungGroups[side];
      const local = g => g.clone().translate(-h.x, -h.y, -h.z);
      const lobar = one(new RegExp(`^secondary-bronchi\\|${S}-`)), segmental = one(new RegExp(`^tertiary-bronchi\\|${S}-`));
      treeMeshes.push(add('secondary-bronchi', local(lobar), 0xe9e2d3, pivot));
      treeMeshes.push(add('tertiary-bronchi', local(segmental), 0xeddcd0, pivot));
      treeMeshes.push(add('bronchioles', mergeGeometries(twigs.map(s => tube(s, h, 1))), 0xf0c9c2, pivot));
      // Asthma view: the same tree with the walls pushed inward (narrower) and inflamed
      const tight = local(segmental), a = tight.attributes.position, n = tight.attributes.normal;
      for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) - n.getX(i) * 0.06, a.getY(i) - n.getY(i) * 0.06, a.getZ(i) - n.getZ(i) * 0.06);
      const am = reg('asthma', new THREE.Mesh(mergeGeometries([tight, mergeGeometries(twigs.map(s => tube(s, h, 0.5)))].map(g => { g.deleteAttribute('uv'); g.deleteAttribute('occ'); return g; })), mat(0xa63a6a, { roughness: 0.45 })), pivot); // raspberry: kept apart from artery red
      am.visible = false;
      asthmaMeshes.push(am);
      if (side === 'right') {
        anchor('secondary-bronchi', front(lobar), true);
        anchor('tertiary-bronchi', front(segmental), true);
        anchor('bronchioles', front(parts.bronchioles.at(-1).geometry).add(h), true);
      }
    }

    // Trachea: real wall plus C-shaped cartilage rings (open at the back, against the oesophagus)
    const wall = one(/^trachea\|wall/);
    add('trachea', wall, 0xe8c7bd);
    reg('trachea', new THREE.Mesh(one(/^trachea\|rings/), mat(0xeee6d6, { roughness: 0.45, clearcoat: 0.5 })));
    anchor('trachea', front(wall, p => Math.abs(p.y - 11) < 1));
    add('primary-bronchi', one(/^primary-bronchi/), 0xe6d9c8);
    anchor('primary-bronchi', front(one(/^primary-bronchi\|L/)), false);
    const wv = verts(wall), top = Math.max(...wv.map(p => p.y));
    const tracheaTop = centroid(wv.filter(p => p.y > top - 0.4));

    // ---------- 2b. Pulmonary arteries and veins (BodyParts3D, CC BY 4.0, tools/bp3d/build_lungs.py), fitted to the lungs ----------
    // Fit: BP3D trachea (carina → top) onto the body's carina → cricoid; y stretched above the carina (these lungs are taller), ~1.03 below
    const trachG = one(/^trachea-M/, vessels), tb = trachG.boundingBox, ends = pred => centroid(verts(trachG).filter(pred));
    const bot = ends(p => p.y < tb.min.y + 0.4), topB = ends(p => p.y > tb.max.y - 0.4);
    const span = topB.y - bot.y, yUp = (fitTop.y - carina.y) / span, yDn = 1.03;
    const o0 = carina.clone().sub(bot), o1 = fitTop.clone().sub(topB);
    const fit = name => {
      const g = mergeVertices(one(new RegExp(`^${name}`), vessels), 1e-3), a = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        const dy = v.y - bot.y, t = THREE.MathUtils.clamp(dy / span, 0, 1);
        // Vessels keep the heart-side end where it was (blend by distance from the midline)
        const w = THREE.MathUtils.smoothstep(Math.abs(v.x - MIDLINE_X), 1, 4);
        const y = carina.y + dy * (dy > 0 ? yUp : yDn);
        a.setXYZ(i, v.x + THREE.MathUtils.lerp(o0.x, o1.x, t) * w, THREE.MathUtils.lerp(v.y, y, w), v.z + THREE.MathUtils.lerp(o0.z, o1.z, t) * w);
      }
      g.computeVertexNormals();
      return g;
    };
    for (const [side, S] of [['right', 'R'], ['left', 'L']]) {
      const h = trees[side].h;
      for (const [id, name, color] of [['lung-arteries', 'art-', 0x46629f], ['lung-veins', 'vein-', 0xc0392f]]) {
        const g = fit(name + S);
        if ((side === 'left') === (id === 'lung-arteries')) anchor(id, front(g), side === 'right');
        treeMeshes.push(add(id, g.translate(-h.x, -h.y, -h.z), color, lungGroups[side]));
      }
    }
    treeMeshes.push(add('lung-arteries', fit('trunk-M'), 0x46629f));

    // ---------- 3. Pleura (real): each side breathes with its lung ----------
    pleuraMat = mat(0xdfe9f2, { roughness: 0.2, clearcoat: 1, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    for (const [side, S] of [['right', 'R'], ['left', 'L']]) {
      const h = trees[side].h, g = one(new RegExp(`^pleura\\|${S}`));
      if (side === 'left') {
        const y = trees[side].sample.reduce((t, p) => t + p.y, 0) / trees[side].sample.length + 2;
        anchor('pleura', verts(g).filter(p => Math.abs(p.y - y) < 1).reduce((m, p) => (p.x > m.x ? p : m)), false);
      }
      const shell = new THREE.Mesh(g.clone().translate(-h.x, -h.y, -h.z), pleuraMat);
      shell.renderOrder = 3;
      reg('pleura', shell, lungGroups[side]);
    }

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
      anchor('diaphragm', nearest(verts(diaphragmWorld), new THREE.Vector3(MIDLINE_X + 3, bb.min.y + 7, bb.max.z - 1.5)), false);
    }

    // ---------- 5. Larynx cartilages (HuBMAP, fitted as one piece) and epiglottis (Z-Anatomy) ----------
    const larynxMat = mat(0xe3dccb, { roughness: 0.45, clearcoat: 0.5 });
    const larynx = Object.fromEntries(air.filter(r => r.name.startsWith('larynx|')).map(r => [r.name.slice(7), r.geometry]));
    for (const g of Object.values(larynx)) reg('larynx', new THREE.Mesh(g, larynxMat));
    anchor('larynx', front(larynx.thyroid, p => Math.abs(p.x - MIDLINE_X) < 0.5), false);
    const epi = one(/^epiglottis/);
    add('epiglottis', epi, 0xe8b9ae);
    anchor('epiglottis', verts(epi).reduce((m, p) => (p.y > m.y ? p : m)), true);

    // ---------- 5b. Nose → pharynx → glottis, and breathing control (brain stem, nerves, rib cage) ----------
    const ctx = { bodyRoot, reg, anchor, bake, mat, tubeGeo, group, parts, MX: MIDLINE_X };
    upper = buildUpperAirway({ ...ctx, tracheaTop, larynx, larynxMeshes: parts.larynx });
    group.add(upper.group);
    control = buildRespControl({ ...ctx, diaphragmGeo: diaphragmWorld });

    // Alveoli marker on the front of the lingula (left upper lobe, lower third)
    const lul = lobeGeos['left-upper-lobe'] ? verts(lobeGeos['left-upper-lobe']) : [new THREE.Vector3(6, -8, 4)];
    const ly = lul.map(p => p.y), ly0 = Math.min(...ly), ly1 = Math.max(...ly);
    const spot = lul.filter(p => p.y < ly0 + (ly1 - ly0) * 0.3).reduce((m, p) => (p.z > m.z ? p : m)).clone().add(new THREE.Vector3(0, 0, 0.4));
    anchors.alveoli = { pos: spot, left: false, inset: inset.anchors.alveoli.pos };

    // ---------- 6. Air-flow particles: nose → trachea → main → lobar → segment bronchus → bronchiole ----------
    const leaves = Object.values(trees).flatMap(t => t.twigs.filter(s => !t.twigs.some(o => o.parent === s)));
    airPaths = [];
    for (let i = 0; i < leaves.length; i += Math.max(1, Math.floor(leaves.length / 48))) {
      const chain = [];
      let s = leaves[i];
      for (; s.parent; s = s.parent) chain.unshift(s.pts[1], s.pts[2]);
      const pts = [...upper.airPaths[airPaths.length % 2], ...s.path, ...chain]; // alternate nostrils
      airPaths.push(new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(150));
    }
    const N = 220;
    airDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false }), N);
    airDots.renderOrder = 10;
    airDots.frustumCulled = false;
    airDots.userData.state = Array.from({ length: N }, () => ({ path: Math.floor(Math.random() * airPaths.length), u: Math.random(), jit: Math.random() }));
    group.add(airDots);
  }

  // ---------- breathing + display ----------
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
    // Lungs expand about the bronchial fork of each side, mostly downward; diaphragm flattens ~1.5 cm
    for (const g of Object.values(lungGroups)) g.scale.set(1 + base + 0.045 * v, 1 + base + 0.085 * v, 1 + base + 0.05 * v);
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
    inset.group.visible = lungsMode && level === 3; // elsewhere it would stand in the way when the lungs are turned
    group.visible = !inset.group.visible;
  }

  function setCondition(c) {
    condition = c;
    for (const m of lobeMeshes) m.geometry.setAttribute('color', m.geometry.userData.colors[c === 'fibrosis' ? 'fibrosis' : 'healthy']);
    inset.setCondition(c);
  }

  return { group: all, parts, targets, anchors, notes: inset.notes, build, update, setDisplayState, setCondition, insetCenter: inset.center };
}
