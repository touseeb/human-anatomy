import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tissue } from './realism.js';
import { buildTaperedTube } from './geom-helpers.js';

/**
 * The cells of the blood side by side, all at one scale (Blood vessels, "Blood cells" tab): 1 µm = 0.5 units, so ×5 000.
 * Red cells follow the measured shape of Evans & Fung (1972); the white cells are models with the nucleus and granules that identify them.
 */
export const BLOOD_C = new THREE.Vector3(75, -10, 0);
const UM = 0.5;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const inBall = () => { let p; do p = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (p.lengthSq() > 1); return p; };

// a sphere pushed in and out by a few soft waves
function blob(r, amp, waves, detail = 24, squash = [1, 1, 1]) {
  const g = new THREE.SphereGeometry(r, detail * 2, detail), a = g.attributes.position, p = V(), k = Array.from({ length: 5 }, () => [inBall().normalize().multiplyScalar(waves * (0.6 + rnd() * 0.8)), rnd() * 6.3]);
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i).divideScalar(r);
    const n = k.reduce((s, [d, o]) => s + Math.sin(p.dot(d) + o), 0) / 5;
    p.multiplyScalar(r * (1 + amp * n)); a.setXYZ(i, p.x * squash[0], p.y * squash[1], p.z * squash[2]);
  }
  g.computeVertexNormals();
  return g;
}
// red cell: half thickness at the share t of its radius (Evans & Fung), as a lathe; `half` leaves out the front half and closes the cut
const R = 3.91 * UM, thick = t => 0.5 * Math.sqrt(Math.max(0, 1 - t * t)) * (0.81 + 7.83 * t * t - 4.39 * t ** 4) * UM;
function redCell(half) {
  const ts = Array.from({ length: 28 }, (_, i) => Math.sin((i / 27) * Math.PI / 2)), out = ts.map(t => new THREE.Vector2(t * R, thick(t)));
  const profile = [...out.map(p => new THREE.Vector2(p.x, -p.y)), ...out.slice(0, -1).reverse()];
  const g = new THREE.LatheGeometry(profile, half ? 40 : 64, Math.PI / 2, half ? Math.PI : Math.PI * 2);
  g.rotateX(Math.PI / 2); // dent faces the viewer
  if (!half) return [g];
  const s = new THREE.Shape([...profile, ...[...profile].reverse().map(p => new THREE.Vector2(-p.x, p.y))]), cut = new THREE.ShapeGeometry(s); // lies in the plane of the axis
  cut.rotateX(Math.PI / 2);
  return [g, cut];
}

export function createBlood() {
  const group = new THREE.Group(), parts = {}, targets = [], anchors = {}, notes = [];
  group.position.copy(BLOOD_C);
  group.visible = false;
  const add = (id, geo, mat, at, ray = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(at); m.userData.id = id; m.userData.baseEmissive = 0;
    (parts[id] ??= []).push(m); if (ray) targets.push(m); group.add(m);
    return m;
  };
  const solid = (color, o = {}) => tissue(color, { transparent: false, bump: 0.12, scale: 1.2, mottle: 0.05, ...o });
  const label = (id, at, dx, dy) => { anchors[id] = [{ pos: BLOOD_C.clone().add(at).add(V(dx, dy, 0)), left: dx < 0, levels: [2] }]; };

  function build() {
    if (targets.length) return;
    // ---- white cells: see-through cell body, solid nucleus, granules ----
    const white = (id, r, at, body, nucleus, nucleusColor, grain) => {
      const mat = tissue(body, { opacity: 0.34, depthWrite: false, bump: 0.25, scale: 1.6, mottle: 0.05, sss: 0.5, side: THREE.FrontSide });
      const skin = add(id, blob(r, 0.05, 7, 40), mat, at); skin.renderOrder = 2;
      const nuc = add(id, nucleus, solid(nucleusColor, { roughness: 0.6, clearcoat: 0.2, bump: 0.4, scale: 2.5, mottle: 0.25 }), at, false);
      if (!grain) return;
      const probe = new THREE.Mesh(nucleus, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), one = new THREE.SphereGeometry(1, 10, 8), spots = [];
      const inside = p => { ray.set(p, V(0.31, 0.93, 0.2).normalize()); return ray.intersectObject(probe).length % 2 === 1; };
      for (let tries = 0; spots.length < grain.n && tries < grain.n * 30; tries++) {
        const p = inBall().multiplyScalar(r * 0.88 - grain.r);
        if (!inside(p) && spots.every(q => q.distanceTo(p) > grain.r * 1.7)) spots.push(p);
      }
      const inst = new THREE.InstancedMesh(one, solid(grain.color, { clearcoat: 0.6 }), spots.length), m4 = new THREE.Matrix4();
      spots.forEach((p, i) => inst.setMatrixAt(i, m4.makeScale(grain.r, grain.r, grain.r).setPosition(p)));
      inst.position.copy(at); inst.userData.id = id; inst.userData.baseEmissive = 0; inst.raycast = () => {};
      parts[id].push(inst); group.add(inst);
    };
    const lobes = (list, joins, link) => mergeGeometries([
      ...list.map(([x, y, z, r, sq]) => blob(r * UM, 0.07, 5, 18, sq).translate(x * UM, y * UM, z * UM)),
      ...joins.map(([a, b]) => buildTaperedTube([list[a], list[b]].map(l => l.slice(0, 3).map(k => k * UM)).flatMap((p, i, q) => (i ? [p] : [p, p.map((k, j) => (k + q[1][j]) / 2 + (j === 1 ? 0.12 : 0))])), () => link * UM, 10, 10)),
    ].map(g => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }));
    const bean = pts => { const g = buildTaperedTube(pts.map(p => p.map(k => k * UM)), u => (2.1 + 0.9 * Math.abs(u - 0.5) * 2) * UM * Math.sqrt(Math.max(0.02, 1 - Math.abs(2 * u - 1) ** 6)), 40, 24); return g; };

    const N = V(-8.4, 9.6, 0), E = V(0.3, 9.6, 0), B = V(8.6, 9.4, 0), L = V(-7.6, 0.6, 0), M = V(4.6, 0.2, 0), RB = V(-5.4, -9.6, 0), P = V(6.6, -9.4, 0);
    white('bl-neutrophil', 6.5 * UM, N, 0xe9d3dc, lobes([[-3, 1.2, 0.4, 1.75], [-1.5, -2, 0.9, 1.7], [1.4, -2.2, -0.6, 1.65], [3, 0.6, 0.2, 1.75], [1, 2.6, -0.4, 1.5]], [[0, 1], [1, 2], [2, 3], [3, 4]], 0.45), 0x5f3b8c, { n: 260, r: 0.2 * UM, color: 0xcfa3b4 });
    white('bl-eosinophil', 6.9 * UM, E, 0xf3d9cf, lobes([[-2.3, 1, 0, 2.4, [0.9, 1.15, 1]], [2.3, 0.6, 0.2, 2.4, [0.9, 1.1, 1]]], [[0, 1]], 0.7), 0x5f3b8c, { n: 230, r: 0.5 * UM, color: 0xe0592f });
    white('bl-basophil', 6 * UM, B, 0xdcd3ea, lobes([[-1.9, 1, -0.4, 2.1], [1.2, -0.9, 0.2, 2.2], [2, 1.7, -0.6, 1.5]], [[0, 1], [1, 2]], 1.1), 0x7f64ad, { n: 90, r: 0.62 * UM, color: 0x2e2a72 });
    white('bl-lymphocyte', 4.5 * UM, L, 0xcfe0f0, blob(3.6 * UM, 0.05, 4, 32), 0x4d3482);
    white('bl-monocyte', 8.7 * UM, M, 0xd6dbe6, bean([[-3.6, -2.2, 0.4], [-3.4, 1.2, 0.8], [0, 3, 0.6], [3.4, 1.2, 0.2], [3.7, -2.2, 0]]), 0x6c4f9c, { n: 110, r: 0.18 * UM, color: 0xb79ac4 });

    // ---- red cells: one cut in half in front, the others tumbling as in flowing blood; no two touch ----
    const rbc = solid(0xb3261f, { roughness: 0.32, clearcoat: 0.6, bump: 0.05, side: THREE.DoubleSide, sss: 0.5 }), pale = solid(0xd9665a, { roughness: 0.6, clearcoat: 0.1, side: THREE.DoubleSide });
    for (const [x, y, z, rx, ry, rz] of [[-5.2, 1.4, -0.4, 0.15, 0.25, 0], [-1.0, 2.6, -1.6, 0.9, 0.3, 0.3], [-3.4, -2.3, 0.4, 1.35, 0.1, 0.35], [3.2, 2.2, -0.6, 0.25, -0.75, 0.2], [0.2, -0.6, -4.2, 0.5, 0.6, 0]]) {
      const g = redCell(false)[0]; g.rotateX(rx).rotateY(ry).rotateZ(rz); add('bl-rbc', g, rbc, RB.clone().add(V(x, y, z)));
    }
    const [half, cut] = redCell(true);
    for (const [g, m] of [[half, rbc], [cut, pale]]) add('bl-rbc', g.rotateX(0.5).rotateY(-0.35), m, RB.clone().add(V(1.7, -2.0, 1.2)));

    // ---- platelets: flat, uneven discs, two of them active with little arms ----
    const plt = solid(0xb9a2d6, { bump: 0.3, scale: 3 });
    [[-2.6, 1.4, 0.3], [0.1, 2.2, -0.8], [2.5, 1.0, 0.4], [-1.2, -0.9, 0.7], [1.3, -1.6, -0.3], [3.6, -1.4, -0.9]].forEach(([x, y, z], i) => {
      const flat = blob(1.3 * UM, 0.12, 6, 16, [1, 1, 0.42]), arms = i % 3 !== 1 ? [] : Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * 6.283 + rnd() * 0.5, l = (1.9 + rnd() * 0.7) * UM, d = V(Math.cos(a), Math.sin(a), rnd() * 0.5 - 0.25);
        return buildTaperedTube([0.9 * UM, (0.9 * UM + l) / 2, l].map(t => d.clone().multiplyScalar(t).toArray()), u => (0.24 - 0.16 * u) * UM, 8, 8);
      });
      const g = mergeGeometries([flat, ...arms].map(q => { for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q.index ? q.toNonIndexed() : q; }));
      add('bl-platelets', g.rotateX(rnd() * 1.6 - 0.8).rotateY(rnd() * 1.6 - 0.8), plt, P.clone().add(V(x, y, z)));
    });

    label('bl-neutrophil', N, -2.6, 2.4); label('bl-eosinophil', E, 0.4, 3.5); label('bl-basophil', B, 2.4, 2.1);
    label('bl-lymphocyte', L, -1.9, 1.4); label('bl-monocyte', M, 3.9, 2.0); label('bl-rbc', RB, -5.4, 1.2); label('bl-platelets', P, 2.6, 1.0);
    notes.push({ text: 'Blood cells, all at one scale · magnified ×5 000, model', pos: BLOOD_C.clone().add(V(0, 16.6, 0)), levels: [2], cls: 'cap' });
  }
  return { group, parts, targets, anchors, notes, build };
}
