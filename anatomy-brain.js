import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { loadBP3D } from './load-bp3d.js';
import { createSpinalSection } from './anatomy-spinal-section.js';

/**
 * Brain + spinal cord, built procedurally and fitted to the body.glb skull and vertebral canal.
 * - Cerebral hemispheres: superellipsoid endocast (inner skull table minus ~3 mm) bounded below by
 *   the cranial floor (anterior fossa, middle fossa, tentorium); gyri carved along the zero-lines of
 *   band-limited noise, plus the lateral (Sylvian) and central sulci.
 * - Cerebellum (folia + arbor vitae), midbrain (corpora quadrigemina), pons, medulla.
 * - Spinal cord on the CT centreline, 31 pairs of spinal nerves, cauda equina.
 * Level 1: meninges peeled back in steps + a grey/white cut on the left hemisphere.
 * Level 2: mid-sagittal section (left hemisphere hidden, midline caps).
 */
const MX = -2.2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { smoothstep: ss, lerp } = THREE.MathUtils;

// ---------- 3D gradient noise (improved Perlin) ----------
const perm = new Uint8Array(512);
{
  const p = [...Array(256).keys()];
  let s = 1234567;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => {
  const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
};
function noise(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  const X = fx & 255, Y = fy & 255, Z = fz & 255;
  x -= fx; y -= fy; z -= fz;
  const u = fade(x), v = fade(y), w = fade(z);
  const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(perm[AA] & 15, x, y, z), grad(perm[BA] & 15, x - 1, y, z), u),
      lerp(grad(perm[AB] & 15, x, y - 1, z), grad(perm[BB] & 15, x - 1, y - 1, z), u), v),
    lerp(lerp(grad(perm[AA + 1] & 15, x, y, z - 1), grad(perm[BA + 1] & 15, x - 1, y, z - 1), u),
      lerp(grad(perm[AB + 1] & 15, x, y - 1, z - 1), grad(perm[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
}

// Vertex colours are read as linear: convert the sRGB values written below
const linear = arr => arr.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);

// ---------- cerebral hemisphere field (cm, measured from the body.glb skull) ----------
// Inner table: frontal pole z 6.5 (y 32.6), occipital pole z -11 (y 31), vertex y 39, width 13.5.
// Floor: anterior fossa y 29.5–30.6, middle fossa y 27.4 (|dx| 2–5), tentorium ~29.4 → 30.6.
function floorY(dx, z) {
  const front = 29.8 + 1.0 * ss(dx, 1, 3);
  const mid = lerp(30.4, 27.75, ss(dx, 1.4, 3.0)); // diencephalon above the brain stem → temporal lobes
  const tent = 29.65 + 0.14 * (z + 11) - 0.3 * dx * ss(z, -9, -3.5);
  return lerp(lerp(tent, mid, ss(z, -3.9, -1.9)), front, ss(z, 1.0, 2.6)); // petrous ridge ≈ z -3
}
function hemiField(x, y, z, s) {
  const dx = Math.abs(x - MX);
  const ax = (6.35 - 1.15 * ss(z, -1.5, 5) - 0.5 * ss(-z, 6.5, 11)) * (1 - 0.07 * ss(y, 32.5, 37.5)); // narrower at the pterion and vertex
  const uy = (y - 32.4) / (y > 32.4 ? 6.1 : 5.2);
  const uz = (z + 2.35) / (z > -2.35 ? 8.45 : 8.3);
  const p = 2.1;
  const dome = (Math.pow(Math.pow(dx / ax, p) + Math.pow(Math.abs(uy), p) + Math.pow(Math.abs(uz), p), 1 / p) - 1) * 6.2;
  const med = 0.12 - s * (x - MX); // flat medial surface; 2.4 mm longitudinal fissure
  return smax(smax(dome, floorY(dx, z) - y, 1.1), med, 0.7);
}
const SYLVIAN = [[2.4, 29.7], [-1.2, 31.0], [-3.6, 32.1], [-5.0, 33.6]]; // (z, y)
function segDist(z, y, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [az, ay] = pts[i], [bz, by] = pts[i + 1];
    const ez = bz - az, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((z - az) * ez + (y - ay) * ey) / (ez * ez + ey * ey)));
    best = Math.min(best, Math.hypot(z - az - t * ez, y - ay - t * ey));
  }
  return best;
}
// Sulcus depth (cm) at a surface point: sulci follow the zero-lines of two-octave noise
function grooveAt(x, y, z, s) {
  const dx = Math.abs(x - MX), f = 0.6, o = s * 31.7;
  const n = noise(x * f + o, y * f, z * f) + 0.5 * noise(x * f * 2.03 + o, y * f * 2.03 + 7.1, z * f * 2.03 - 3.3);
  const a = Math.abs(n);
  let g = 0.36 * (1 - ss(a, 0, 0.13)) + 0.14 * (1 - ss(a, 0, 0.42));
  g += 0.85 * Math.exp(-((segDist(z, y, SYLVIAN) / 0.28) ** 2)) * ss(dx, 3.6, 5.2); // lateral sulcus
  const zc = -1.1 - 0.6 * (y - 32.9) + 0.3 * Math.sin(y * 2.3); // central sulcus
  g += 0.6 * Math.exp(-((((z - zc) * 0.86) / 0.2) ** 2)) * ss(y, 32.6, 33.5) * ss(dx, 0.5, 1.3);
  return g;
}

function buildHemisphere(s, detail) {
  const geo = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'));
  const pos = geo.attributes.position.array, n = pos.length / 3;
  const base = new Float32Array(n * 3), nrm = new Float32Array(n * 3), grv = new Float32Array(n), col = new Float32Array(n * 3);
  const F = (x, y, z) => hemiField(x, y, z, s);
  // Rays start on a short axis-aligned "spine" inside the hemisphere so vertices spread evenly
  const cx = MX + 3.3 * s, cy = 32.6, cz = -2.4, e = 0.015;
  for (let i = 0; i < n; i++) {
    const dx = pos[3 * i], dy = pos[3 * i + 1], dz = pos[3 * i + 2];
    const ox = cx, oy = cy + 1.5 * dy, oz = cz + 4.6 * dz;
    let lo = 0, hi = 11;
    for (let k = 0; k < 17; k++) {
      const m = (lo + hi) / 2;
      if (F(ox + dx * m, oy + dy * m, oz + dz * m) < 0) lo = m;
      else hi = m;
    }
    const x = ox + dx * lo, y = oy + dy * lo, z = oz + dz * lo;
    let gx = F(x + e, y, z) - F(x - e, y, z), gy = F(x, y + e, z) - F(x, y - e, z), gz = F(x, y, z + e) - F(x, y, z - e);
    const L = Math.hypot(gx, gy, gz) || 1;
    gx /= L; gy /= L; gz /= L;
    const g = grooveAt(x, y, z, s);
    base[3 * i] = x; base[3 * i + 1] = y; base[3 * i + 2] = z;
    nrm[3 * i] = gx; nrm[3 * i + 1] = gy; nrm[3 * i + 2] = gz;
    grv[i] = g;
    pos[3 * i] = x - gx * g; pos[3 * i + 1] = y - gy * g; pos[3 * i + 2] = z - gz * g;
    const k = Math.min(1, g / 0.42), v = 0.035 * noise(x * 1.7, y * 1.7, z * 1.7);
    col[3 * i] = lerp(0.82, 0.44, k) + v;
    col[3 * i + 1] = lerp(0.62, 0.26, k) + v;
    col[3 * i + 2] = lerp(0.58, 0.26, k) + v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(linear(col), 3));
  geo.computeVertexNormals();
  return { geo, base, nrm, grv };
}

// Geometry sharing `src`'s index with positions written by fn(out)
function derived(src, fn) {
  const g = new THREE.BufferGeometry();
  g.setIndex(src.index);
  const p = new Float32Array(src.attributes.position.count * 3);
  fn(p);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

// Plane section of an indexed closed mesh → closed loops of [x, y, z]
function sliceLoops(pos, index, axis, value) {
  const pts = new Map(), adj = new Map();
  const key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  const P = (a, b) => {
    const k = key(a, b);
    if (!pts.has(k)) {
      const da = pos[a * 3 + axis] - value, db = pos[b * 3 + axis] - value, t = da / (da - db);
      pts.set(k, [0, 1, 2].map(c => pos[a * 3 + c] + (pos[b * 3 + c] - pos[a * 3 + c]) * t));
    }
    return k;
  };
  const link = (p, q) => {
    if (!adj.has(p)) adj.set(p, []);
    if (!adj.has(q)) adj.set(q, []);
    adj.get(p).push(q);
    adj.get(q).push(p);
  };
  for (let i = 0; i < index.length; i += 3) {
    const v = [index[i], index[i + 1], index[i + 2]];
    const up = v.map(j => pos[j * 3 + axis] > value);
    if (up[0] === up[1] && up[1] === up[2]) continue;
    const ks = [];
    for (let e = 0; e < 3; e++) if (up[e] !== up[(e + 1) % 3]) ks.push(P(v[e], v[(e + 1) % 3]));
    link(ks[0], ks[1]);
  }
  const loops = [], seen = new Set();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let prev = -1, cur = start;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pts.get(cur));
      const nb = adj.get(cur);
      const next = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur;
      cur = next;
    }
    if (loop.length > 8) loops.push(loop);
  }
  return loops;
}
// Flat cap geometry on plane axis=value from 3D loops (faces +x, +y or +z)
function capGeo(loops, axis, value) {
  const to2 = axis === 0 ? p => new THREE.Vector2(-p[2], p[1]) : axis === 1 ? p => new THREE.Vector2(p[0], -p[2]) : p => new THREE.Vector2(p[0], p[1]);
  const g = new THREE.ShapeGeometry(loops.map(l => new THREE.Shape(l.map(to2))));
  if (axis === 0) g.rotateY(Math.PI / 2);
  else if (axis === 1) g.rotateX(-Math.PI / 2);
  return g.translate(axis === 0 ? value : 0, axis === 1 ? value : 0, axis === 2 ? value : 0);
}
// Shape on the mid-sagittal plane from (z, y) points, facing +x
const sagGeo = (pts, x) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)))).rotateY(Math.PI / 2).translate(x, 0, 0);
// Band polygon around a (z, y) centre line with width w(u)
function band(center, w, n = 64) {
  const curve = new THREE.CatmullRomCurve3(center.map(([z, y]) => V(0, y, z)));
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u), h = w(u) / 2;
    L.push([p.z - t.y * h, p.y + t.z * h]);
    R.push([p.z + t.y * h, p.y - t.z * h]);
  }
  return [...L, ...R.reverse()];
}
const ellipse = (cz, cy, rz, ry, n = 48) => Array.from({ length: n }, (_, i) => [cz + rz * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);

const plane = (nx, ny, nz, c) => new THREE.Plane(new THREE.Vector3(nx, ny, nz), c);
const EPS = 0.0013;
const SAGITTAL = [plane(-1, 0, 0, MX + EPS)]; // keep x ≤ MX (the right half)
// Stepped cutaway on the left hemisphere: each layer removed where x > X, y > Y, z > Z
const CUT = { dura: [MX + 1.2, 32.6, -6.2], arach: [MX + 1.9, 33.4, -5.2], pia: [MX + 2.6, 34.2, -4.2], brain: [MX + 3.3, 35.0, -3.2] };
const corner = ([X, Y, Z]) => [plane(-1, 0, 0, X), plane(0, -1, 0, Y), plane(0, 0, -1, Z)];

export function createBrain() {
  const group = new THREE.Group();
  group.visible = false;
  const parts = {}, targets = [], anchors = {}, notes = [];
  const reg = (id, mesh, parent = group, ray = true) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    if (ray) targets.push(mesh);
    parent?.add(mesh);
    return mesh;
  };
  const anchor = (id, pos, left = false, levels) => (anchors[id] ??= []).push({ pos, left, levels });
  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4, ...o });
  const tube = (pts, r0, r1, tub = 24, rad = 14) => buildTaperedTube(pts.map(p => p.toArray()), u => lerp(r0, r1, u), tub, rad);
  const noRay = m => ((m.raycast = () => {}), m);

  const midline = []; // meshes cut by the mid-sagittal plane at level 2
  const sagCaps = []; // shown only at level 2
  const windowCaps = []; // grey/white caps of the level-1 cut
  const meninges = [];
  const bodyLabelOnly = []; // body.glb meshes registered for labels/glow (cranium, vertebrae, quadriceps)
  let ctCNS = [], hemiL, hemiR, hemiLMat, hemiRMat, cingulate, built = false;
  const deep = []; // limbic, thalamus, hypothalamus 3D (revealed when the hemisphere turns see-through)

  function build(ctRoot, bodyRoot) {
    if (built) return;
    built = true;
    const t0 = performance.now();

    // ---------- 1. Cerebral hemispheres ----------
    const R = buildHemisphere(-1, 96), Lh = buildHemisphere(1, 96);
    hemiRMat = mat(0xffffff, { vertexColors: true, roughness: 0.5, clearcoat: 0.3 });
    hemiLMat = hemiRMat.clone();
    hemiLMat.clipIntersection = true;
    hemiR = reg('cerebrum', new THREE.Mesh(R.geo, hemiRMat));
    hemiL = reg('cerebrum', new THREE.Mesh(Lh.geo, hemiLMat));

    // Meninges over the left hemisphere (offsets kept small on the medial face, where the falx lies)
    const n = Lh.grv.length, vn = Lh.geo.attributes.normal.array, lp = Lh.geo.attributes.position.array;
    const shell = d => derived(Lh.geo, p => {
      for (let i = 0; i < n; i++) {
        const k = d * (1 - 0.8 * Math.max(0, -Lh.nrm[3 * i]));
        for (let c = 0; c < 3; c++) p[3 * i + c] = Lh.base[3 * i + c] + Lh.nrm[3 * i + c] * k;
      }
    });
    const piaGeo = derived(Lh.geo, p => {
      for (let i = 0; i < 3 * n; i++) p[i] = lp[i] + vn[i] * 0.035;
    });
    const pc = new Float32Array(3 * n); // pia: fine blood vessels on a thin pink film
    for (let i = 0; i < n; i++) {
      const x = lp[3 * i], y = lp[3 * i + 1], z = lp[3 * i + 2];
      const v = Math.max(1 - Math.abs(noise(x * 0.9 + 40, y * 0.9, z * 0.9)) / 0.03, 1 - Math.abs(noise(x * 2.2, y * 2.2 + 9, z * 2.2)) / 0.02, 0);
      pc.set([lerp(0.95, 0.66, v), lerp(0.7, 0.1, v), lerp(0.68, 0.12, v)], 3 * i);
    }
    piaGeo.setAttribute('color', new THREE.BufferAttribute(linear(pc), 3));
    const layers = [
      ['pia-mater', piaGeo, mat(0xffffff, { vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false, roughness: 0.4 }), CUT.pia],
      ['arachnoid', shell(0.14), mat(0xeef0f6, { transparent: true, opacity: 0.26, depthWrite: false, roughness: 0.35, clearcoat: 0.6 }), CUT.arach],
      ['dura-mater', shell(0.3), mat(0xd5dbe2, { transparent: true, opacity: 0.4, depthWrite: false, roughness: 0.7 }), CUT.dura],
    ];
    layers.forEach(([id, geo, m, cut], i) => {
      m.clippingPlanes = corner(cut);
      m.clipIntersection = true;
      const mesh = reg(id, new THREE.Mesh(geo, m));
      mesh.renderOrder = i + 1; // pia → arachnoid → dura, outermost drawn last
      meninges.push(mesh);
    });

    // Grey / white matter caps of the left-hemisphere cut (sections of the pial and white surfaces)
    const whitePos = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) whitePos[3 * i + c] = Lh.base[3 * i + c] - Lh.nrm[3 * i + c] * (Lh.grv[i] + 0.28);
    const greyMat = mat(0x8d7b7b, { roughness: 0.75, clearcoat: 0.1, side: THREE.DoubleSide });
    const whiteMat = mat(0xf3ede3, { roughness: 0.7, clearcoat: 0.1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const [X, Y, Z] = CUT.brain;
    const keep = { 0: [plane(0, 1, 0, -Y), plane(0, 0, 1, -Z)], 1: [plane(1, 0, 0, -X), plane(0, 0, 1, -Z)], 2: [plane(1, 0, 0, -X), plane(0, 1, 0, -Y)] };
    [X, Y, Z].forEach((val, axis) => {
      const g = greyMat.clone(), w = whiteMat.clone();
      g.clippingPlanes = w.clippingPlanes = keep[axis];
      windowCaps.push(reg('cerebral-cortex', new THREE.Mesh(capGeo(sliceLoops(lp, Lh.geo.index.array, axis, val), axis, val), g)));
      windowCaps.push(reg('white-matter', new THREE.Mesh(capGeo(sliceLoops(whitePos, Lh.geo.index.array, axis, val), axis, val), w)));
    });

    // ---------- 2. Cerebellum: folia + arbor vitae (white tree) ----------
    {
      const Nu = 660, Nv = 100, P0 = V(MX, 27.3, -5.2), E = V(MX, 27.32, -6.35), A = V(4.9, 2.05, 2.75);
      const Nf = 66, Lw = (2 * Math.PI) / 11; // 11 lobules × 6 folia in the sagittal outline
      const cnt = Nu * (Nv + 1);
      const pos = new Float32Array(cnt * 3), wpos = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3);
      const o = P0.clone().sub(E).divide(A), d = V(0, 0, 0), dd = V(0, 0, 0);
      for (let i = 0; i < Nu; i++) {
        const th = (i / Nu) * 2 * Math.PI - Math.PI; // sagittal angle: 0 posterior, +π/2 up, ±π anterior
        for (let j = 0; j <= Nv; j++) {
          const ph = (j / Nv) * Math.PI, sp = Math.sin(ph);
          d.set(Math.cos(ph), sp * Math.sin(th), -sp * Math.cos(th));
          dd.copy(d).divide(A);
          const a = dd.dot(dd), b = 2 * o.dot(dd), c = o.dot(o) - 1;
          const te = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a), lat = te * Math.abs(d.x);
          const Rb = te - 1.15 * Math.exp(-((lat / 1.5) ** 2)) * ss(d.z, 0.05, 0.6) - 0.5 * Math.exp(-((lat / 0.9) ** 2)) * ss(-d.z, 0.3, 0.9) * ss(-d.y, -0.3, 0.5);
          // Folia: transverse ridges, sagittal angle about a centre that moves forward laterally,
          // so on the side of the hemisphere they sweep round and converge at the peduncle
          const lf = Math.min(1, Math.abs(d.x * Rb) / 4.9);
          const te2 = Math.atan2(d.y * Rb + P0.y - 27.3, -(d.z * Rb + P0.z - (-5.2 + 2.4 * lf * lf)));
          const fol = 0.5 + 0.5 * Math.cos(Nf * te2), q = te2 / Lw - Math.round(te2 / Lw);
          const fadeG = ss(sp, 0.05, 0.25) * (1 - ss(d.z, 0.25, 0.7));
          const gF = (0.2 * fol ** 6 + 0.7 * Math.exp(-(((q * Lw) / 0.035) ** 2))) * fadeG;
          const rs = Rb - gF;
          const lobe = (0.5 - 0.5 * Math.cos(2 * Math.PI * q)) ** 0.7;
          const rw = Math.min(rs - 0.15, 0.4 * Rb + (rs - 0.24 - 0.4 * Rb) * lobe * (0.72 + 0.28 * (1 - fol)));
          const k = (i * (Nv + 1) + j) * 3;
          pos[k] = P0.x + d.x * rs; pos[k + 1] = P0.y + d.y * rs; pos[k + 2] = P0.z + d.z * rs;
          wpos[k] = P0.x + d.x * rw; wpos[k + 1] = P0.y + d.y * rw; wpos[k + 2] = P0.z + d.z * rw;
          const sh = Math.min(1, gF / 0.25);
          col[k] = lerp(0.8, 0.45, sh); col[k + 1] = lerp(0.62, 0.3, sh); col[k + 2] = lerp(0.58, 0.3, sh);
        }
      }
      const idx = [];
      for (let i = 0; i < Nu; i++) for (let j = 0; j < Nv; j++) {
        const a = i * (Nv + 1) + j, b = ((i + 1) % Nu) * (Nv + 1) + j;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(linear(col), 3));
      geo.computeVertexNormals();
      const cb = reg('cerebellum', new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.55 })));
      midline.push(cb);
      const ia = geo.index.array;
      sagCaps.push(reg('cerebellum', new THREE.Mesh(capGeo(sliceLoops(pos, ia, 0, MX + EPS), 0, MX + EPS), mat(0x8a7474, { roughness: 0.75 }))));
      sagCaps.push(reg('cerebellum', new THREE.Mesh(capGeo(sliceLoops(wpos, ia, 0, MX + EPS), 0, MX + EPS),
        mat(0xf3ede3, { roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))));
    }

    // ---------- 3. Brain stem: midbrain, pons, medulla (behind the clivus, measured) ----------
    const MED = [V(MX, 23.9, -3.62), V(MX, 25.0, -3.52), V(MX, 26.0, -3.32), V(MX, 26.95, -3.05)];
    const MID = [V(MX, 28.75, -2.95), V(MX, 29.8, -2.8), V(MX, 30.9, -2.6)];
    const stem = c => mat(c, { roughness: 0.6 });
    const medulla = reg('medulla', new THREE.Mesh(tube(MED, 0.62, 0.95, 24, 24), stem(0xdcb9b0)));
    const ponsGeo = new THREE.SphereGeometry(1, 48, 32).scale(1.8, 1.3, 1.1).translate(MX, 27.85, -2.6);
    { // transverse fibres show as faint horizontal striations
      const p = ponsGeo.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const v = 0.04 * Math.sin(p.getY(i) * 22) + 0.03 * Math.exp(-(((p.getX(i) - MX) / 0.25) ** 2));
        c.set([0.86 - v, 0.71 - v, 0.68 - v], 3 * i);
      }
      ponsGeo.setAttribute('color', new THREE.BufferAttribute(linear(c), 3));
    }
    const pons = reg('pons', new THREE.Mesh(ponsGeo, mat(0xffffff, { vertexColors: true, roughness: 0.6 })));
    const midGeo = mergeGeometries([
      tube(MID, 0.95, 1.15, 16, 24),
      ...[[30.45, 0.55], [29.6, 0.5]].flatMap(([y, x]) => [-1, 1].map(s => new THREE.SphereGeometry(0.36, 16, 12).translate(MX + x * s, y, -3.72))),
    ]);
    const midbrain = reg('midbrain', new THREE.Mesh(midGeo, stem(0xd9b4ab)));
    midline.push(medulla, pons, midbrain);
    parts['brain-stem'] = [medulla, pons, midbrain];

    // ---------- 4. Diencephalon, pituitary, limbic system (3D; deep inside the hemispheres) ----------
    const ell = (c, s, m) => new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20).scale(...s).translate(...c), m);
    const thalMat = mat(0xc8a39d, { roughness: 0.6 }), hypoMat = mat(0xd98d6f, { roughness: 0.5 }), limbMat = mat(0xd9a441, { roughness: 0.5 });
    for (const s of [-1, 1]) {
      deep.push(reg('thalamus', ell([MX + 1.05 * s, 31.55, -2.5], [0.95, 0.95, 1.6], thalMat)));
      deep.push(reg('hypothalamus', ell([MX + 0.45 * s, 30.1, -0.7], [0.5, 0.5, 0.85], hypoMat)));
      deep.push(reg('limbic-system', new THREE.Mesh(tube([V(MX + 2.7 * s, 28.75, 0.3), V(MX + 2.95 * s, 28.7, -1.6), V(MX + 2.6 * s, 29.55, -3.7), V(MX + 1.6 * s, 31.2, -4.9), V(MX + 0.6 * s, 32.5, -5.2)], 0.5, 0.2, 40, 14), limbMat)));
      deep.push(reg('limbic-system', ell([MX + 2.45 * s, 28.95, 1.25], [0.65, 0.55, 0.75], limbMat)));
      deep.push(reg('limbic-system', ell([MX + 0.35 * s, 29.75, -1.35], [0.3, 0.3, 0.3], limbMat)));
    }
    deep.forEach(m => (m.visible = false));
    midline.push(...deep);
    const pitMat = mat(0xc77b8a, { roughness: 0.45 });
    reg('pituitary', ell([MX, 28.82, 0.08], [0.62, 0.38, 0.48], pitMat));
    reg('pituitary', new THREE.Mesh(tube([V(MX, 29.95, -0.25), V(MX, 29.5, -0.1), V(MX, 29.15, 0.0)], 0.13, 0.1, 8, 10), pitMat));

    // ---------- 5. Mid-sagittal section caps (level 2) ----------
    const xs = MX + 0.03;
    const sag = (id, pts, m, ray = true) => {
      const mesh = reg(id, new THREE.Mesh(sagGeo(pts, xs), m), group, ray);
      sagCaps.push(mesh);
      return mesh;
    };
    const flat = (c, o = {}) => mat(c, { roughness: 0.7, clearcoat: 0.1, ...o });
    const CC = [[1.55, 31.55], [2.35, 31.95], [2.7, 32.75], [2.25, 33.7], [0.8, 34.2], [-1.5, 34.35], [-3.6, 34.15], [-5.2, 33.65], [-6.05, 32.95]];
    const ccW = u => (u < 0.22 ? lerp(0.32, 0.95, u / 0.22) : u < 0.45 ? lerp(0.95, 0.6, (u - 0.22) / 0.23) : u < 0.8 ? 0.6 : lerp(0.6, 1.2, (u - 0.8) / 0.2));
    sag('corpus-callosum', band(CC, ccW), flat(0xf1ebe0));
    sag('limbic-system', band([[-5.5, 32.55], [-4.2, 33.0], [-2.2, 33.15], [-0.4, 32.95], [0.35, 32.35], [0.3, 31.4], [-0.15, 30.55]], () => 0.42), flat(0xeadfcf));
    sag(null, [[2.1, 32.6], [1.2, 33.75], [-1.5, 33.95], [-3.8, 33.75], [-4.3, 33.2], [-2.2, 33.42], [-0.3, 33.2], [0.55, 32.5], [1.0, 31.9]], flat(0xe3d3cc, { transparent: true, opacity: 0.9 }), false); // septum pellucidum
    sag('thalamus', ellipse(-2.35, 31.6, 1.65, 0.9), flat(0xc59f98));
    sag('hypothalamus', [[0.35, 30.75], [-0.6, 30.85], [-1.5, 30.55], [-1.75, 29.95], [-1.25, 29.62], [-0.55, 29.78], [-0.1, 29.55], [0.25, 29.8], [0.55, 30.2]], flat(0xd98d6f));
    sag('limbic-system', ellipse(-1.45, 29.75, 0.28, 0.28, 20), flat(0xd9a441)); // mammillary body
    const ventricle = flat(0x6b5558);
    sag(null, [[-3.5, 28.75], [-3.72, 27.85], [-3.95, 27.0], [-4.15, 26.25], [-4.5, 26.7], [-4.85, 27.45], [-4.3, 28.2], [-3.75, 28.8]], ventricle, false); // 4th ventricle
    sag(null, band([[-3.15, 30.9], [-3.25, 30.0], [-3.45, 29.0]], () => 0.13, 16), ventricle, false); // cerebral aqueduct
    const bandOf = (pts, r0, r1) => band(pts.map(p => [p.z, p.y]), u => 2 * lerp(r0, r1, u));
    sag('medulla', bandOf(MED, 0.62, 0.95), flat(0xdcbcb1));
    sag('pons', ellipse(-2.5, 27.85, 1.2, 1.3), flat(0xc99f93));
    sag('midbrain', bandOf(MID, 0.95, 1.15), flat(0xe0c4ba));
    cingulate = sag('limbic-system', band([[1.0, 31.5], [3.3, 32.4], [3.4, 33.6], [2.4, 34.9], [0.4, 35.3], [-1.8, 35.45], [-4.2, 35.2], [-6.2, 34.4], [-7.0, 33.1], [-6.4, 32.0]], () => 0.9), flat(0xd9a441, { transparent: true, opacity: 0.5, depthWrite: false }));

    // ---------- 6. Spinal cord on the CT centreline + 31 pairs of spinal nerves ----------
    // Above y 13 the CT drifts (~2 cm near the head): use the canal measured from the cervical vertebrae.
    const TOP = [[24.0, -3.62], [22.5, -3.68], [21, -3.75], [18, -3.95], [15.5, -4.35], [13, -4.95]];
    const EST = [[10.9, -6.05], [6.5, -7.65], [0.4, -8.35], [-5.9, -7.8], [-11.3, -6.7], [-17.2, -5.0], [-20.7, -4.3]];
    const LOW = [[-23.5, -3.8], [-26.7, -3.7], [-29.5, -3.8], [-32.7, -4.4], [-36, -5.6], [-40, -7.6], [-43.5, -9.3]];
    let ctPath = [];
    const conusY = -22;
    const ctCord = ctRoot?.getObjectByName('spinal_cord');
    if (ctCord?.isMesh) {
      ctCord.updateWorldMatrix(true, false);
      const a = ctCord.geometry.attributes.position, p = new THREE.Vector3(), bins = new Map();
      let minY = 1e9;
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i).applyMatrix4(ctCord.matrixWorld);
        minY = Math.min(minY, p.y);
        const b = Math.round(p.y / 1.5);
        const s = bins.get(b) ?? [0, 0, 0];
        s[0] += p.x; s[1] += p.z; s[2]++;
        bins.set(b, s);
      }
      ctPath = [...bins].filter(([b, s]) => b * 1.5 < 11.5 && s[2] > 6).sort((u, v) => v[0] - u[0]).map(([b, s]) => [b * 1.5, s[1] / s[2], s[0] / s[2]]);
      // shortcut: the CT patient's cord runs past L3 (taller patient); use the textbook end, the L1/L2 disc
      console.info('[brain] CT cord centreline (y, z, x):', ctPath.map(r => r.map(v => +v.toFixed(2)).join(',')).join(' | '), 'lowest CT cord y', minY.toFixed(1));
    }
    const ctOk = ctPath.length > 10 && ctPath.every(([y, z, x]) => Math.abs(x - MX) < 1.5 && z < -2 && z > -11);
    const cordRows = [...TOP, ...(ctOk ? ctPath.map(([y, z]) => [y, z]) : EST)].filter(([y]) => y > conusY);
    const canal = [...cordRows, ...LOW].sort((u, v) => v[0] - u[0]);
    const zCanal = y => {
      for (let i = 0; i < canal.length - 1; i++) if (y <= canal[i][0] && y >= canal[i + 1][0]) return lerp(canal[i][1], canal[i + 1][1], (canal[i][0] - y) / (canal[i][0] - canal[i + 1][0]));
      return y > canal[0][0] ? canal[0][1] : canal.at(-1)[1];
    };
    api.zCanal = zCanal; // used by the reflex arc
    const cordPts = [...cordRows.map(([y]) => y).filter((y, i, a) => i === 0 || a[i - 1] - y > 1.2), conusY].map(y => V(MX, y, zCanal(y)));
    const cordR = y => (y > 18.5 ? lerp(0.62, 0.55, ss(y, 18.5, 23)) : y > 11.5 ? 0.62 : y > -9 ? lerp(0.45, 0.62, ss(y, 9, 11.5)) : y > conusY + 4 ? lerp(0.45, 0.55, ss(-y, 9, 12)) : lerp(0.14, 0.55, ss(y, conusY, conusY + 4)));
    const cordCurve = new THREE.CatmullRomCurve3(cordPts);
    const cordGeo = buildTaperedTube(cordPts.map(p => p.toArray()), u => cordR(cordCurve.getPointAt(u).y), 260, 18);
    const cordMat = mat(0xe8d3c8, { roughness: 0.55 });
    const cord = reg('spinal-cord', new THREE.Mesh(cordGeo, cordMat));
    // Fit the CT cord surface to the vertebral canal, retaining its cross-section.
    if (ctCord?.isMesh) {
      ctCord.updateWorldMatrix(true, false);
      const src = ctCord.geometry, a = src.attributes.position, p = V(0, 0, 0);
      const points = [], bins = new Map();
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i).applyMatrix4(ctCord.matrixWorld);
        points.push(p.clone());
        const k = Math.round(p.y), b = bins.get(k) ?? { sum: V(0, 0, 0), n: 0 };
        b.sum.add(p); b.n++; bins.set(k, b);
      }
      const out = new Float32Array(a.count * 3);
      for (let i = 0; i < points.length; i++) {
        const q = points[i], b = bins.get(Math.round(q.y)), c = b.sum.clone().divideScalar(b.n);
        const y = THREE.MathUtils.clamp(q.y, conusY, 24);
        out.set([MX + q.x - c.x, y, zCanal(y) + q.z - c.z], i * 3);
      }
      const idx = src.index ? Array.from(src.index.array) : Array.from({ length: a.count }, (_, i) => i);
      const keep = [];
      for (let i = 0; i + 2 < idx.length; i += 3) {
        const y = (points[idx[i]].y + points[idx[i+1]].y + points[idx[i+2]].y) / 3;
        if (y >= conusY && y <= 24) keep.push(idx[i], idx[i+1], idx[i+2]);
      }
      if (keep.length > 30) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setIndex(keep); g.computeVertexNormals();
        cord.geometry = g;
      }
    }
    reg('spinal-cord', new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8).translate(MX, conusY, zCanal(conusY)), cordMat));
    reg('spinal-cord', new THREE.Mesh(tube([V(MX, conusY, zCanal(conusY)), ...[-28, -34, -39, -43.6].map(y => V(MX, y, zCanal(y) - 0.3))], 0.05, 0.04, 40, 6), cordMat)); // filum terminale
    midline.push(...parts['spinal-cord']);
    sagCaps.push(reg('spinal-cord', new THREE.Mesh(sagGeo(band(cordPts.filter(p => p.y > 18).map(p => [p.z, p.y]), u => 2 * cordR(lerp(24, 18, u))), MX + EPS), mat(0xf0e2d8, { roughness: 0.7 }))));

    // Foramina between vertebral centres (body.glb): C1–C8 above/below cervical vertebrae, T1–L5 below each vertebra
    const VC = [24.4, 23.2, 21.9, 19.6, 18.3, 16.9, 15.6, 14.1, 12.7, 10.9, 8.8, 6.5, 3.7, 0.4, -2.4, -5.9, -8.2, -11.3, -14.1, -17.2, -20.7, -23.5, -26.7, -29.5, -32.7, -35.6];
    const foramina = VC.slice(0, -1).map((y, i) => (y + VC[i + 1]) / 2); // 25: C1 … L5/S1
    foramina.push(-37.4, -39.6, -41.6, -43.3, -44.6, -45.6); // S1–S4 sacral foramina, S5, coccygeal
    const segY = k => (k < 8 ? lerp(23.6, 13.0, k / 7) : k < 20 ? lerp(12.0, -11.5, (k - 8) / 11) : k < 25 ? lerp(-12.3, -16.6, (k - 20) / 4) : lerp(-17.4, conusY + 0.2, (k - 25) / 5));
    const nerveGeos = [], caudaGeos = [];
    for (let k = 0; k < 31; k++) {
      const yc = segY(k), yf = foramina[k], r = k >= 20 ? 0.16 : k >= 4 && k < 9 ? 0.15 : 0.11, sacral = k >= 25;
      for (const s of [-1, 1]) {
        const out = [V(MX + 0.9 * s, yf + 0.4, zCanal(yf + 0.4)), V(MX + (sacral ? 1.7 : 2.1) * s, yf, zCanal(yf) + (sacral ? 1.9 : 0.5)), V(MX + (sacral ? 3.2 : 3.9) * s, yf - 0.8, zCanal(yf) + (sacral ? 3.4 : 1.3))];
        const start = V(MX + cordR(yc) * 0.9 * s, yc, zCanal(yc));
        // Posterior rootlets pass through the dorsal ganglion. Anterior
        // rootlets bypass it and join the mixed nerve distal to the ganglion.
        for (const dz of [-1, 1]) for (const dy of [-0.42, 0, 0.42]) {
          const y0 = yc + dy, z0 = zCanal(y0) + dz * cordR(y0) * 0.72;
          const p0 = V(MX + s * cordR(y0) * 0.65, y0, z0);
          const end = dz < 0 ? out[1].clone() : out[1].clone().lerp(out[2], 0.35);
          const p1 = p0.clone().lerp(end, 0.55);
          p1.z += dz * 0.3;
          nerveGeos.push(tube([p0, p1, end], 0.045, 0.075, 10, 6));
        }
        const ganglion = new THREE.SphereGeometry(1, 14, 10).scale(0.36, 0.19, 0.22);
        ganglion.translate(out[1].x, out[1].y + 0.12, out[1].z);
        nerveGeos.push(ganglion);
        if (yc - yf < 1.6) nerveGeos.push(tube([start, ...out.slice(1)], r * 0.9, r, 10, 6));
        else {
          const inCanal = [start, V(MX + 0.55 * s, yc - 1.2, zCanal(yc - 1.2)), V(MX + 0.7 * s, (yc + yf) / 2, zCanal((yc + yf) / 2) + 0.1), out[0]];
          (k >= 21 ? caudaGeos : nerveGeos).push(tube(inCanal, r * 0.8, r, 24, 6));
          nerveGeos.push(tube(out, r, r, 10, 6));
        }
      }
    }
    console.assert(foramina.length === 31, '31 pairs of spinal nerves');
    const nerveMat = mat(0xf2c94c, { roughness: 0.45 });
    reg('spinal-nerves', new THREE.Mesh(mergeGeometries(nerveGeos), nerveMat));
    reg('cauda-equina', new THREE.Mesh(mergeGeometries(caudaGeos), mat(0xf2c94c, { roughness: 0.45 })));
    midline.push(...parts['spinal-nerves'], ...parts['cauda-equina']);

    const spinalSection = createSpinalSection(V(MX + 15, -2, zCanal(-2) + 4));
    group.add(spinalSection.group);
    api.spinalSection = spinalSection;
    for (const m of spinalSection.meshes) {
      const id = m.userData.id;
      (parts[id] ??= []).push(m); targets.push(m);
      m.userData.baseEmissive = 0;
    }
    Object.assign(anchors, spinalSection.anchors);
    notes.push(...spinalSection.notes);

    // ---------- 7. Real bones as label-only context (cranium, vertebral column) ----------
    const crRe = /^(Frontal|Parietal|Occipital|Temporal|Sphenoid|Ethmoid)_bone/, vcRe = /^(Vertebra_|Atlas|Axis|Sacrum|Coccy)/;
    bodyRoot?.traverse(o => {
      if (!o.isMesh) return;
      const id = crRe.test(o.name) ? 'cranium' : vcRe.test(o.name) ? 'vertebral-column' : null;
      if (!id) return;
      o.userData.id = id;
      o.userData.baseEmissive = 0;
      (parts[id] ??= []).push(o);
      bodyLabelOnly.push(o);
    });
    ctCNS = ['brain', 'spinal_cord'].map(nm => ctRoot?.getObjectByName(nm)).filter(Boolean);

    // Whole-brain id for the Body level
    parts.brain = [hemiR, hemiL, ...parts.cerebellum, medulla, pons, midbrain];

    // ---------- 8. Labels ----------
    const S = (id, x, y, z, left, levels) => anchor(id, V(x, y, z), left, levels);
    S('brain', MX + 6.6, 36.5, -1, false, [0]);
    S('spinal-cord', MX + 0.8, -2, zCanal(-2), false, [0]);
    // level 1 (viewed from front-left)
    S('cerebrum', MX + 5.2, 31.0, -3.5, true, [1]);
    S('cerebral-cortex', CUT.brain[0] + 0.02, 37.2, 1.2, false, [1]);
    S('white-matter', CUT.brain[0] + 0.02, 35.9, 2.2, false, [1]);
    S('dura-mater', MX + 5.6, 33.0, -7.6, false, [1]);
    S('arachnoid', MX + 3.4, 37.6, -5.7, false, [1]);
    S('pia-mater', MX + 6.0, 34.6, -4.6, false, [1]);
    S('cranium', MX + 1.0, 40.1, -2.5, false, [1]);
    S('cerebellum', MX + 4.6, 26.6, -8.0, false, [1]);
    S('pons', MX + 1.7, 27.7, -1.7, false, [1]);
    S('medulla', MX + 0.9, 25.2, -2.9, false, [1]);
    S('spinal-cord', MX + 0.6, 21.5, zCanal(21.5), false, [1]);
    S('pituitary', MX + 0.6, 28.75, 0.5, false, [1]);
    // level 2: mid-sagittal (viewed from +x: anterior = screen left)
    const sx = MX + 0.05;
    S('cerebrum', sx, 37.0, -3.0, false, [2]);
    S('corpus-callosum', sx, 34.35, -1.0, false, [2]);
    S('limbic-system', sx, 33.05, -3.6, false, [2]);
    S('thalamus', sx, 31.6, -2.6, false, [2]);
    S('hypothalamus', sx, 30.2, -0.4, true, [2]);
    S('pituitary', sx, 28.8, 0.2, true, [2]);
    S('midbrain', sx, 30.0, -3.1, false, [2]);
    S('pons', sx, 27.6, -2.2, true, [2]);
    S('medulla', sx, 25.3, -3.4, true, [2]);
    S('cerebellum', sx, 27.6, -7.6, false, [2]);
    S('spinal-cord', sx, 22.3, zCanal(22.3), true, [2]);
    S('brain-stem', sx, 26.4, -1.4, true, [2]);
    // level 3: cord + nerves (viewed from the left side)
    S('spinal-cord', MX + 0.6, 6, zCanal(6), false, [3]);
    S('spinal-nerves', MX + 3.9, foramina[16] - 0.8, zCanal(foramina[16]) + 1.3, false, [3]);
    S('cauda-equina', MX + 0.8, -30, zCanal(-30), false, [3]);
    S('vertebral-column', MX + 3.0, -27, zCanal(-27) + 3.5, false, [3]);
    S('brain', MX + 5.5, 35, -2, false, [3]);
    notes.push({ text: 'Mid-sagittal section · left hemisphere removed', pos: V(MX, 40.2, -2.2), levels: [2] });
    notes.push({ text: 'Meninges peeled back in steps · cut shows grey and white matter', pos: V(MX + 2, 41, 1), levels: [1] });

    // Replace the sculpted surfaces with the fitted BodyParts3D anatomy.
    // The original meshes remain usable while the asset loads or if it fails.
    loadBP3D('./assets/brain-bp3d.glb').then(records => {
      const get = name => records.find(r => r.name === name)?.geometry;
      const colour = (g, hex) => {
        const c = new THREE.Color(hex), n = g.attributes.position.count;
        const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) c.toArray(a, i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        return g;
      };
      const join = names => mergeGeometries(names.map(n => get(n).clone()));
      const hemisphere = side => mergeGeometries([
        colour(get('ctx|' + side).clone(), 0xd59c92),
        colour(get('limb|' + side).clone(), 0xd59c92),
        colour(get('wm|' + side).clone(), 0xeee2d2),
      ]);
      const right = hemisphere('R'), left = hemisphere('L');
      hemiR.geometry = right; hemiL.geometry = left;
      const centre = V(MX, 32.6, -2.4);
      for (let j = 0; j < meninges.length; j++) {
        const g = (j === 0 ? left : get('env|L')).clone();
        g.translate(-centre.x, -centre.y, -centre.z);
        const k = 1.004 + j * 0.012;
        g.scale(k, k, k).translate(centre.x, centre.y, centre.z);
        meninges[j].geometry = g;
        if (j !== 0) g.deleteAttribute('color');
      }
      // Rebuild the section caps on the source cortex and white matter.
      const caps = [left, get('wm|L')];
      const vals = CUT.brain;
      for (let axis = 0; axis < 3; axis++) for (let k = 0; k < 2; k++) {
        const g = caps[k], loops = sliceLoops(g.attributes.position.array, g.index.array, axis, vals[axis]);
        windowCaps[axis * 2 + k].geometry = capGeo(loops, axis, vals[axis]);
      }
      parts.cerebellum[0].geometry = join(['cb|L', 'cb|R']);
      parts.cerebellum[0].material.vertexColors = false;
      parts.cerebellum[0].material.color.setHex(0xc99d91);
      parts.cerebellum[0].material.side = THREE.DoubleSide;
      sagCaps[0].geometry = get('cb|cut').clone();
      sagCaps[1].geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
      for (const [id, key, mesh] of [['medulla','med',medulla], ['pons','pons',pons], ['midbrain','mid',midbrain]]) {
        mesh.geometry = join([key + '|L', key + '|R']);
        mesh.material.vertexColors = false;
        mesh.material.color.setHex(0xd9b4ab);
        for (const cap of sagCaps) if (cap.userData.id === id) cap.geometry = get(key + '|cut').clone();
      }
      const hyp = join(['hyp|L', 'hyp|R']);
      const hm = deep.find(m => m.userData.id === 'hypothalamus');
      if (hm) {
        hm.geometry = hyp;
        for (const m of deep) if (m !== hm && m.userData.id === 'hypothalamus') m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
      }
      const pit = parts.pituitary[0];
      pit.geometry = get('pit').clone();
      const hip = join(['hip|L', 'hip|R']);
      const hm2 = reg('limbic-system', new THREE.Mesh(hip, stem(0xd9a441)));
      deep.push(hm2); midline.push(hm2);
    }).catch(e => console.warn('Using sculpted brain surfaces', e));

    // ---------- 9. Self-checks ----------
    if (bodyRoot) {
      const skull = [];
      bodyRoot.traverse(o => o.isMesh && crRe.test(o.name) && skull.push(o));
      const ray = new THREE.Raycaster(), O = V(MX, 32.4, -2.4), p = V(0, 0, 0);
      let near = 0, tested = 0;
      const pokes = [];
      for (const h of [R, Lh]) {
        const a = h.geo.attributes.position;
        for (let i = 0; i < a.count; i += 397) {
          p.fromBufferAttribute(a, i);
          const dist = p.distanceTo(O);
          ray.set(O, p.clone().sub(O).normalize());
          const hit = ray.intersectObjects(skull, false)[0];
          if (!hit) continue;
          tested++;
          if (hit.distance < dist + 0.15) near++, pokes.push(`(${(p.x - MX).toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)})`);
        }
      }
      console.info(`[brain] built in ${(performance.now() - t0).toFixed(0)} ms; ${near}/${tested} sampled cortex points within 1.5 mm of (or through) the skull`);
      console.assert(near <= tested * 0.04, 'brain pokes through the skull', near, tested, 'at (dx,y,z):', pokes.join(' '));
    }
  }

  // ---------- display state per zoom level ----------
  let lastKey = '';
  function setDisplayState({ organ, level, selected }) {
    const on = organ === 'brain';
    group.visible = on;
    for (const m of ctCNS) m.visible = !on;
    if (!built) return;
    if (api.spinalSection) api.spinalSection.group.visible = on && level === 3;
    const key = `${on}|${level}`;
    if (key !== lastKey) {
      lastKey = key;
      const inside = on && level === 2;
      hemiL.visible = !inside;
      hemiLMat.clippingPlanes = level === 1 ? corner(CUT.brain) : [];
      for (const m of meninges) m.visible = level === 1;
      for (const m of windowCaps) m.visible = level === 1;
      for (const m of midline) m.material.clippingPlanes = inside ? SAGITTAL : [];
      for (const m of sagCaps) m.visible = inside;
    }
    // Deep structures: the right hemisphere turns see-through when one is selected (or the whole brain is, at level 2)
    const reveal = on && ['limbic-system', 'thalamus', 'hypothalamus'].includes(selected);
    if (hemiRMat.transparent !== reveal) {
      hemiRMat.transparent = reveal;
      hemiRMat.opacity = reveal ? 0.28 : 1;
      hemiRMat.depthWrite = !reveal;
      hemiRMat.needsUpdate = true;
    }
    for (const m of deep) m.visible = reveal;
    cingulate.visible = reveal && level === 2;
    // Label-only body bones: lift them while selected
    for (const o of bodyLabelOnly) o.renderOrder = 0;
    if (on && (selected === 'cranium' || selected === 'vertebral-column')) {
      for (const o of parts[selected]) {
        o.material.opacity = Math.max(o.material.opacity, 0.55);
        o.material.visible = true;
        o.renderOrder = 3;
      }
    }
  }

  const api = { group, parts, targets, anchors, notes, build, setDisplayState, zCanal: null };
  return api;
}
