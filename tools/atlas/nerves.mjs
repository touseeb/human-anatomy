// Peripheral nerves from Z-Anatomy (CC BY-SA 4.0) → assets/nerves.glb, meshes named `id|side`. Run from the project root.
import { read, merge, weld, simplify, tris, write, box, THREE, Z_ANATOMY } from './lib.mjs';

// first match wins; names have l/r as the side suffix
const GROUPS = [
  ['cns', /^(White_matter_of_spinal_cord|Medulla_oblongata|Pons[lr]|Midbrain[lr])/, 7000],
  ['spinal-roots', /_root_of_spinal_nerve|^Spinal_ganglion|^Cauda_equina/, 2],
  ['sympathetic-trunk', /[Ss]ympathetic/, 4],
  ['vagus-nerve', /^Vagus_nerve/, 3],
  ['brachial-plexus', /brachial_plexus|pectoral_nerve|^Long_thoracic|^Suprascapular|^Dorsal_scapular|^Subclavian_nerve|subscapular_nerve|^Thoracodorsal|^Medial_(brachial|antebrachial)_cutaneous|branch_of_medial_antebrachial/, 2],
  ['musculocutaneous-nerve', /^Musculocutaneous|^Lateral_antebrachial_cutaneous/, 0.5],
  ['axillary-nerve', /(^|_)axillary_nerve|^Axillary_nerve|^Superior_lateral_brachial_cutaneous/, 2],
  ['median-nerve', /median_nerve|^Anterior_interosseous/i, 3],
  ['ulnar-nerve', /ulnar_nerve/i, 3],
  ['radial-nerve', /radial_nerve|Posterior_interosseous|Posterior_antebrachial_cutaneous|Inferior_lateral_brachial/i, 3],
  ['intercostal-nerves', /^(Intercostal|Subcostal)_nerve/, 6],
  ['femoral-nerve', /^Femoral_nerve|cutaneous_branches_of_femoral_nerve|saphenous_nerve/i, 3],
  ['tibial-nerve', /^Tibial_nerve|plantar|^Sural_nerve|^Medial_sural/, 3],
  ['fibular-nerve', /fibular_nerve|dorsal_cutaneous_nerve_of_foot/, 3],
  ['sciatic-nerve', /^Sciatic_nerve/, 2],
  ['lumbosacral-plexus', /Iliohypogastric|Ilio-inguinal|enitofemoral|^Lateral_femoral_cutaneous|obturator_nerve|^Obturator_nerve|gluteal_nerve|piriformis|quadratus_femoris|posterior_femoral_cutaneous|^Posterior_femoral_cutaneous|^Pudendal/i, 2],
  ['cranial-nerves', /nerve|Chorda_tympani/i, 3],
];
const SHARE = 2; // triangle budget
const MIN_R = 0.09; // cm: thinner tubes are fattened to this so they show on a phone

const src = await read('tools/atlas/src/NervousSystem100.glb', Z_ANATOMY);
const out = new Map(), used = new Map();
for (const m of src) {
  if (/nucleus|nuclei|_muscle[lr]?$/i.test(m.name) && !/^Nerve_to|branches/i.test(m.name)) continue;
  const g = GROUPS.find(([, re]) => re.test(m.name));
  if (!g) continue;
  const [id, , k] = g;
  let s = weld(m, 1e-3);
  s = id === 'cns' ? simplify(s, k / 3, 0.01) : simplify(s, tris(s) / (k * SHARE), 0.1 / box(s).getSize(new THREE.Vector3()).length()); // ≤ 0.1 cm off
  if (id !== 'cns') s = fatten(s);
  const x = s.pos.filter((_, i) => i % 3 === 0).reduce((a, b) => a + b, 0) / (s.pos.length / 3);
  const key = `${id}|${id === 'cns' ? 'mid' : /([lr])(_\d)?$/.exec(m.name)?.[1] ?? (x > -2.25 && x < -2.15 ? 'mid' : x > -2.2 ? 'l' : 'r')}`;
  (out.get(key) ?? out.set(key, []).get(key)).push(s);
  (used.get(id) ?? used.set(id, []).get(id)).push(m.name);
}

// Push the surface out along its normals when the mean tube radius (2·volume / area) is under MIN_R
function fatten(m) {
  const n = new Float64Array(m.pos.length);
  let area = 0, vol = 0;
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = m.idx.slice(i, i + 3), [a, b, c] = t.map(j => m.pos.slice(j * 3, j * 3 + 3));
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    area += Math.hypot(...f) / 2;
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (const j of t) for (let k = 0; k < 3; k++) n[j * 3 + k] += f[k];
  }
  const d = (MIN_R - 2 * Math.abs(vol) / area) * Math.sign(vol);
  if (Math.abs(2 * vol / area) >= MIN_R) return m;
  return { ...m, pos: m.pos.map((v, i) => v + d * n[i] / (Math.hypot(...n.slice(i - (i % 3), i - (i % 3) + 3)) || 1)) };
}

for (const [id, names] of used) console.log(id, names.length, names.filter(n => !/[r](_1)?$/.test(n)).join(' '));
console.log('unused nerves:', src.map(m => m.name).filter(n => /nerve|plexus|ganglion/i.test(n) && ![...used.values()].flat().includes(n)).join(' '));
write('assets/nerves.glb', [...out].map(([name, list]) => merge(name, list)), 'Z-Anatomy NervousSystem (CC BY-SA 4.0), tools/atlas/nerves.mjs');
