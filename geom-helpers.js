import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const v3 = a => new THREE.Vector3(...a);

/**
 * Builds a smooth closed or capped parametric surface mesh from pointFn(u, theta).
 * u goes 0 -> 1 (bottom to top), theta goes 0 -> 2*PI (x = r cos theta, z = r sin theta).
 */
export function buildParametricSurface(uSegs, vSegs, pointFn, { capBottom = true, capTop = true, weldSeam = true } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs;
      const theta = v * Math.PI * 2;
      const [x, y, z] = pointFn(u, theta);
      positions.push(x, y, z);
      uvs.push(v, u);
    }
  }

  const stride = vSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + (j + 1);
      const d = (i + 1) * stride + (j + 1);
      indices.push(a, b, c, b, d, c);
    }
  }

  const addCap = (ringStart, uVal, flip) => {
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < vSegs; j++) {
      const idx = (ringStart + j) * 3;
      cx += positions[idx];
      cy += positions[idx + 1];
      cz += positions[idx + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / vSegs, cy / vSegs, cz / vSegs);
    uvs.push(0.5, uVal);
    for (let j = 0; j < vSegs; j++) {
      const p1 = ringStart + j;
      const p2 = ringStart + j + 1;
      if (flip) indices.push(centerIdx, p2, p1);
      else indices.push(centerIdx, p1, p2);
    }
  };

  if (capBottom) addCap(0, 0, false);
  if (capTop) addCap(uSegs * stride, 1, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (weldSeam) weldSeamNormals(geo, uSegs, vSegs);
  return geo;
}

/** Averages normals across the theta = 0 / 2*PI seam for seamless shading. */
function weldSeamNormals(geo, uSegs, vSegs) {
  const nAttr = geo.getAttribute('normal');
  const stride = vSegs + 1;
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  for (let i = 0; i <= uSegs; i++) {
    const a = i * stride;
    const b = i * stride + vSegs;
    n0.fromBufferAttribute(nAttr, a);
    n1.fromBufferAttribute(nAttr, b);
    n0.add(n1).normalize();
    nAttr.setXYZ(a, n0.x, n0.y, n0.z);
    nAttr.setXYZ(b, n0.x, n0.y, n0.z);
  }
  nAttr.needsUpdate = true;
}

/**
 * Builds a thick-walled cutaway chamber geometry over theta in [thetaStart, thetaEnd].
 * Returns { wallGeo, cutGeo } so the outer/inner epicardial/endocardial surface and
 * the sliced myocardial cross-section rim can use distinct materials.
 */
export function buildCutawayChamber(uSegs, vSegs, thetaStart, thetaEnd, outerFn, innerFn) {
  const wallPos = [];
  const wallUv = [];
  const wallIdx = [];
  const stride = vSegs + 1;

  const pushSurface = (fn, invert) => {
    const base = wallPos.length / 3;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      for (let j = 0; j <= vSegs; j++) {
        const v = j / vSegs;
        const theta = thetaStart + v * (thetaEnd - thetaStart);
        const [x, y, z] = fn(u, theta);
        wallPos.push(x, y, z);
        wallUv.push(v, u);
      }
    }
    for (let i = 0; i < uSegs; i++) {
      for (let j = 0; j < vSegs; j++) {
        const a = base + i * stride + j;
        const b = base + (i + 1) * stride + j;
        const c = base + i * stride + (j + 1);
        const d = base + (i + 1) * stride + (j + 1);
        if (invert) wallIdx.push(a, c, b, b, c, d);
        else wallIdx.push(a, b, c, b, d, c);
      }
    }
  };

  pushSurface(outerFn, false);
  pushSurface(innerFn, true);

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();

  // Cross-section cut faces along thetaStart, thetaEnd, and top/bottom rims
  const cutPos = [];
  const cutUv = [];
  const cutIdx = [];

  const addBridgeStrip = (steps, sampleA, sampleB, flip) => {
    const base = cutPos.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pA = sampleA(t);
      const pB = sampleB(t);
      cutPos.push(pA[0], pA[1], pA[2], pB[0], pB[1], pB[2]);
      cutUv.push(t, 0, t, 1);
    }
    for (let i = 0; i < steps; i++) {
      const a = base + i * 2;
      const b = base + i * 2 + 1;
      const c = base + (i + 1) * 2;
      const d = base + (i + 1) * 2 + 1;
      if (flip) cutIdx.push(a, c, b, b, c, d);
      else cutIdx.push(a, b, c, b, d, c);
    }
  };

  // Cut edge at thetaStart (u from 0 to 1)
  addBridgeStrip(uSegs, u => outerFn(u, thetaStart), u => innerFn(u, thetaStart), true);
  // Cut edge at thetaEnd (u from 0 to 1)
  addBridgeStrip(uSegs, u => outerFn(u, thetaEnd), u => innerFn(u, thetaEnd), false);
  // Top rim at u = 1 (v from 0 to 1)
  addBridgeStrip(
    vSegs,
    v => outerFn(1, thetaStart + v * (thetaEnd - thetaStart)),
    v => innerFn(1, thetaStart + v * (thetaEnd - thetaStart)),
    true,
  );
  // Bottom rim at u = 0 (v from 0 to 1)
  addBridgeStrip(
    vSegs,
    v => outerFn(0, thetaStart + v * (thetaEnd - thetaStart)),
    v => innerFn(0, thetaStart + v * (thetaEnd - thetaStart)),
    false,
  );

  const cutGeo = new THREE.BufferGeometry();
  cutGeo.setAttribute('position', new THREE.Float32BufferAttribute(cutPos, 3));
  cutGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cutUv, 2));
  cutGeo.setIndex(cutIdx);
  cutGeo.computeVertexNormals();

  return { wallGeo, cutGeo };
}

/**
 * Builds a tapered organic tube along a CatmullRomCurve3 with variable radius.
 */
export function buildTaperedTube(pts, radiusFn, tubularSegs = 48, radialSegs = 18) {
  const curve = new THREE.CatmullRomCurve3(pts.map(v3));
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pos = [];
  const uv = [];
  const idx = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radiusFn(u);
    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const th = v * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      n.copy(N).multiplyScalar(c).addScaledVector(B, s);
      pos.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
      uv.push(v, u);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + (j + 1);
      const d = (i + 1) * stride + (j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  weldSeamNormals(geo, tubularSegs, radialSegs);
  return geo;
}

/**
 * Cells packed like soap bubbles: how far the wall of `cell` ({c: Vector3, r}) lies from its centre along the unit vector d.
 * The wall flattens where it meets a neighbour, edges stay rounded. `rough` = small wobble of the free wall.
 */
export function packedReach(cell, all, d, gap = 0.04, rough = 0.05) {
  const s = cell.s ?? 0, r = cell.r * (1 + rough * (Math.sin(d.x * 3.1 + s) * Math.sin(d.y * 2.7 + s * 1.7) + 0.6 * Math.sin(d.z * 4.3 + d.x * 2 + s * 0.6)));
  let sum = r ** -12;
  for (const o of cell.near ??= all.filter(o => o !== cell && o.c.distanceTo(cell.c) < o.r + cell.r)) {
    const x = o.c.x - cell.c.x, y = o.c.y - cell.c.y, z = o.c.z - cell.c.z, L = Math.hypot(x, y, z), along = (d.x * x + d.y * y + d.z * z) / L;
    if (along > 0.05) sum += (((L * L + cell.r ** 2 - o.r ** 2) / (2 * L) - gap) / along) ** -12;
  }
  return sum ** (-1 / 12);
}

/** Mesh geometry of one packed cell; tint(point, d, vertexNumber) may return a THREE.Color per vertex. */
export function packedCell(cell, all, { detail = 5, gap, rough, tint } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, d = new THREE.Vector3(), col = tint && new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const q = d.clone().multiplyScalar(packedReach(cell, all, d, gap, rough)).add(cell.c);
    p.setXYZ(i, q.x, q.y, q.z);
    if (tint) tint(q, d, i).toArray(col, i * 3);
  }
  if (tint) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * What shows from the front: returns (x, y) => the mesh whose surface has the highest z there, or undefined.
 * Same answer as a Raycaster shot along −z (one-sided materials seen from behind do not count), but built for thousands of shots:
 * the triangles are sorted into an N × N grid once, and a shot only looks at its own square.
 */
export function frontView(meshes, N = 128) {
  const P = [], own = [], v = new THREE.Vector3();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of meshes) {
    const p = m.geometry.attributes.position, idx = m.geometry.index, at = new Float64Array(p.count * 3), mirror = m.matrixWorld.determinant() < 0 ? -1 : 1;
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(at, i * 3);
    for (let i = 0, n = idx ? idx.count : p.count; i + 2 < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => (idx ? idx.getX(i + k) : i + k) * 3), ax = at[a], ay = at[a + 1], bx = at[b], by = at[b + 1], cx = at[c], cy = at[c + 1];
      const area = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * mirror, side = m.material.side;
      if (!area || (side === THREE.FrontSide && area < 0) || (side === THREE.BackSide && area > 0)) continue;
      P.push(ax, ay, at[a + 2], bx, by, at[b + 2], cx, cy, at[c + 2]); own.push(m);
      x0 = Math.min(x0, ax, bx, cx); x1 = Math.max(x1, ax, bx, cx); y0 = Math.min(y0, ay, by, cy); y1 = Math.max(y1, ay, by, cy);
    }
  }
  const cell = Array.from({ length: N * N }, () => []), col = x => Math.min(N - 1, Math.floor(((x - x0) / (x1 - x0)) * N)), row = y => Math.min(N - 1, Math.floor(((y - y0) / (y1 - y0)) * N));
  for (let t = 0; t < own.length; t++) {
    const [ax, ay, , bx, by, , cx, cy] = P.slice(t * 9, t * 9 + 9);
    for (let j = row(Math.min(ay, by, cy)); j <= row(Math.max(ay, by, cy)); j++) for (let i = col(Math.min(ax, bx, cx)); i <= col(Math.max(ax, bx, cx)); i++) cell[j * N + i].push(t);
  }
  return (x, y) => {
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return undefined;
    let best = -Infinity, hit;
    for (const t of cell[row(y) * N + col(x)]) {
      const o = t * 9, ax = P[o], ay = P[o + 1], bx = P[o + 3] - ax, by = P[o + 4] - ay, cx = P[o + 6] - ax, cy = P[o + 7] - ay, d = bx * cy - by * cx;
      const u = ((x - ax) * cy - (y - ay) * cx) / d, w = (bx * (y - ay) - by * (x - ax)) / d;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const z = P[o + 2] + u * (P[o + 5] - P[o + 2]) + w * (P[o + 8] - P[o + 2]);
      if (z > best) { best = z; hit = own[t]; }
    }
    return hit;
  };
}
