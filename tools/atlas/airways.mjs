// Builds assets/airways.glb: trachea, bronchi down to the segments, pleura and epiglottis (Z-Anatomy, in place),
// larynx cartilages and C-shaped tracheal rings (HuBMAP, fitted by computation). Run from the project root: node tools/atlas/airways.mjs
import { THREE, read, weld, merge, box, simplify, write, Z_ANATOMY } from './lib.mjs';
const src = 'tools/atlas/src/', V = THREE.Vector3, MX = -2.2;
const vis = await read(src + 'VisceralSystem100.glb', Z_ANATOMY), skel = await read(src + 'SkeletalSystem100.glb', Z_ANATOMY);
const lar = await read(src + 'hubmap/3d-vh-m-larynx.glb'), tra = await read(src + 'hubmap/3d-vh-m-trachea.glb');
const all = (list, re) => { const m = list.filter(o => re.test(o.name)); console.assert(m.length, 'missing', re); return merge('', m); };
const named = (name, m, n) => (n ? simplify({ ...m, name }, n, 0.01) : weld({ ...m, name }));
const out = [];

// ---------- airway tree and epiglottis, native placement ----------
const wall = named('trachea|wall', all(vis, /^Trachea(_\d)?$/));
out.push(wall, named('primary-bronchi|R', all(vis, /^Right_main_bronchus/)), named('primary-bronchi|L', all(vis, /^Left_main_bronchus/)));
for (const [d, re] of [['R-upper', /^Right_superior_lobar/], ['R-middle', /^Middle_lobar_bronchus/], ['R-intermediate', /^Intermediate_bronchus/], ['R-lower', /^Right_inferior_lobar/], ['L-upper', /^Left_superior_lobar/], ['L-lower', /^Left_inferior_lobar/]])
  out.push(named('secondary-bronchi|' + d, all(vis, re)));
const segs = vis.filter(m => /segmental_bronchus|basal_segmental_bronchus/i.test(m.name));
console.assert(segs.length === 20, 'segment bronchi', segs.length);
for (const m of segs) out.push(named(`tertiary-bronchi|${/right/i.test(m.name) ? 'R' : 'L'}-${m.name.match(/\((B[IVX+]+)\)/)?.[1] ?? 'AMB'}`, m));
out.push(named('epiglottis|z', all(vis, /^Epiglottis/)));

// ---------- pleura: the atlas has two walls with two faces each; keep the outermost shell of each side, so it breathes with its lung ----------
const pl = named('', all(vis, /^Pleura/));
const up = [...Array(pl.pos.length / 3).keys()], root = i => (up[i] === i ? i : (up[i] = root(up[i])));
for (let i = 0; i < pl.idx.length; i += 3) { up[root(pl.idx[i])] = root(pl.idx[i + 1]); up[root(pl.idx[i + 2])] = root(pl.idx[i + 1]); }
const shells = {};
for (let i = 0; i < pl.idx.length; i += 3) {
  const t = pl.idx.slice(i, i + 3), [a, b, c] = t.map(j => new V().fromArray(pl.pos, j * 3)), s = (shells[root(t[0])] ??= { idx: [], vol: 0, x: a.x });
  s.idx.push(...t);
  s.vol += a.dot(b.cross(c)) / 6;
}
for (const [side, left] of [['R', false], ['L', true]]) {
  const best = Object.values(shells).filter(s => (s.x > MX) === left).sort((a, b) => b.vol - a.vol)[0];
  out.push(weld({ name: 'pleura|' + side, pos: pl.pos, idx: best.idx }));
}

// ---------- larynx: HuBMAP cartilages as ONE piece onto the Z-Anatomy thyroid + cricoid box ----------
const tgt = box(all(skel, /^(Thyroid_cartilage|Cricoid_cartilage)/)), from = box(all(lar, /_(thyroid|cricoid)_cartilage/));
const a = from.getSize(new V()), b = tgt.getSize(new V()), k = a.dot(b) / a.dot(a); // least-squares uniform scale
const shift = tgt.getCenter(new V()).addScaledVector(from.getCenter(new V()), -k);
const larynx = {};
for (const [d, re] of [['thyroid', /thyroid/], ['cricoid', /cricoid/], ['arytenoid-R', /arytenoid_cartilage_R/], ['arytenoid-L', /arytenoid_cartilage_L/], ['corniculate-R', /corniculate_cartilage_R/], ['corniculate-L', /corniculate_cartilage_L/]]) {
  const m = all(lar, re);
  m.pos = m.pos.map((c, i) => c * k + shift.getComponent(i % 3));
  out.push((larynx[d] = named('larynx|' + d, m)));
}
console.log('larynx scale', k.toFixed(3), 'shift', shift.toArray().map(v => v.toFixed(2)).join());
for (const [d, re] of [['thyroid', /^Thyroid_cartilage/], ['cricoid', /^Cricoid_cartilage/]]) {
  const A = box(larynx[d]), B = box(all(skel, re));
  console.log(`  ${d}: centre off ${A.getCenter(new V()).distanceTo(B.getCenter(new V())).toFixed(2)} cm, size ${A.getSize(new V()).toArray().map(v => v.toFixed(1))} vs ${B.getSize(new V()).toArray().map(v => v.toFixed(1))}`);
}

// ---------- tracheal rings: donor C-rings re-wrapped round the Z-Anatomy wall ----------
const dWall = weld(all(tra, /^VH_M_trachea$/)), rings = simplify(all(tra, /tracheal_cartilage/), 9000, 0.01);
const dR = box(rings), zW = box(wall);
const yTop = box(larynx.cricoid).min.y, yBot = zW.min.y + 0.6; // below the cricoid down to just above the carina
const zy = y => yBot + ((y - dR.min.y) / (dR.max.y - dR.min.y)) * (yTop - yBot);
// centre of a tube in the horizontal slice at y
const centre = m => y => {
  const s = new THREE.Box3(), p = new V();
  for (let h = 0.4; s.isEmpty(); h *= 1.5) for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 1] - y) < h) s.expandByPoint(p.fromArray(m.pos, i));
  return s.getCenter(new V());
};
const dc = centre(dWall), zc = centre(wall), ray = new THREE.Ray(), hit = new V();
// outer radius of the Z wall from its centre, horizontally, towards angle t
const radius = (y, t) => {
  const c = zc(y); c.y = THREE.MathUtils.clamp(y, zW.min.y + 0.3, zW.max.y - 0.3);
  ray.set(c, new V(Math.sin(t), 0, Math.cos(t)));
  let r = 0;
  for (let i = 0; i < wall.idx.length; i += 3) {
    const [A, B, C] = wall.idx.slice(i, i + 3).map(j => new V().fromArray(wall.pos, j * 3));
    if (ray.intersectTriangle(A, B, C, false, hit)) r = Math.max(r, hit.distanceTo(c));
  }
  return r || 0.9;
};
const polar = i => { const y = rings.pos[i + 1], c = dc(y), x = rings.pos[i] - c.x, z = rings.pos[i + 2] - c.z; return { y, r: Math.hypot(x, z), t: Math.atan2(x, z) }; };
const P = []; for (let i = 0; i < rings.pos.length; i += 3) P.push(polar(i));
const sector = t => Math.floor(((t + Math.PI) / (2 * Math.PI)) * 24) % 24;
const outer = Array.from({ length: 24 }, (_, s) => { const r = P.filter(p => sector(p.t) === s).map(p => p.r).sort((x, y) => x - y); return r[Math.floor(r.length * 0.9)]; });
console.log('ring vertices per 15° (first = back):', Array.from({ length: 24 }, (_, s) => P.filter(p => sector(p.t) === s).length).join());
const fallback = outer.filter(Boolean).reduce((s, r) => s + r, 0) / outer.filter(Boolean).length;
let worst = 0;
rings.pos = P.flatMap(p => {
  const y = zy(p.y), off = 0.1 + (p.r - (outer[sector(p.t)] ?? fallback)); // the ring's outer face stands 1 mm proud of the wall
  const r = radius(y, p.t) + Math.max(off, -0.25), c = zc(y);
  worst = Math.max(worst, Math.abs(Math.max(off, -0.25)));
  return [c.x + r * Math.sin(p.t), y, c.z + r * Math.cos(p.t)];
});
out.push({ ...rings, name: 'trachea|rings' });
console.log(`rings y ${yBot.toFixed(1)}..${yTop.toFixed(1)}, at most ${worst.toFixed(2)} cm off the wall surface`);
write('assets/airways.glb', out, 'Z-Anatomy (CC BY-SA 4.0) airways and pleura; HuBMAP Human Reference Atlas larynx and tracheal cartilages (CC BY 4.0)');
