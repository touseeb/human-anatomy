// Real human pyramidal neuron (NeuroMorpho 02b_pyramidal1aFI, Allman lab) -> neuron-tree.js: its dendrites as branches of [x, y, z, r] in µm,
// cell body at 0, main (apical) dendrite along +y, widest spread of the others along x. Run: node tools/atlas/neuron.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const P = new Map();
for (const l of readFileSync('tools/atlas/src/neuron/02b_pyramidal1aFI.swc', 'utf8').split('\n')) {
  const [id, type, x, y, z, r, parent] = l.trim().split(/\s+/).map(Number);
  if (l.trim() && l.trim()[0] !== '#') P.set(id, { id, type, p: [x, y, z], r, parent, kids: [] });
}
const soma = [...P.values()].find(n => n.parent === -1);
for (const n of P.values()) { n.p = n.p.map((v, i) => v - (n === soma ? 0 : soma.p[i])); P.get(n.parent)?.kids.push(n); }
soma.p = [0, 0, 0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a)), unit = a => a.map(v => v / len(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const up = unit([...P.values()].filter(n => n.type === 4).reduce((s, n) => s.map((v, i) => v + n.p[i]), [0, 0, 0]));
let best = [0];
for (let a = 0; a < 180; a += 5) { // turn about the main dendrite until the rest spreads widest
  const s = unit(cross(up, Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), t = cross(up, s), c = Math.cos(a * Math.PI / 180), q = Math.sin(a * Math.PI / 180);
  const side = s.map((v, i) => v * c + t[i] * q), w = [...P.values()].reduce((m, n) => m + dot(n.p, side) ** 2, 0);
  if (w > best[0]) best = [w, side];
}
const side = best[1], front = cross(side, up), out = [];
const at = n => [dot(n.p, side), dot(n.p, up), dot(n.p, front), n.r].map(v => +v.toFixed(1));
const walk = (from, n) => {
  const pts = [at(from)]; let last = from;
  while (n.kids.length === 1) { if (len(n.p.map((v, i) => v - last.p[i])) > 6) { pts.push(at(n)); last = n; } n = n.kids[0]; }
  pts.push(at(n)); out.push(pts.flat());
  for (const k of n.kids) walk(n, k);
};
for (const k of soma.kids) if (k.type !== 1 || k.kids.length) walk(soma, k);
writeFileSync('neuron-tree.js', `// Made by tools/atlas/neuron.mjs from NeuroMorpho.Org 02b_pyramidal1aFI (human, Allman lab), CC BY 4.0. µm: x, y, z, radius per point.\nexport const NEURON_TREE = ${JSON.stringify(out)};\n`);
console.log(out.length, 'branches', out.flat().length / 4, 'points, stems', soma.kids.length, 'max', Math.max(...out.flatMap(b => b.filter((_, i) => i % 4 === 1))));
