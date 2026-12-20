import { chromium } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ headless: true, args: ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 540, height: 700 } });
await p.goto('http://localhost:5174/');
await p.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 120000 });
await p.waitForFunction(() => window.__dbg, null, { timeout: 60000 });
const out = await p.evaluate(() => {
  const { bodyRoot, ctRoot, THREE } = window.__dbg; bodyRoot.updateWorldMatrix(true, true); ctRoot.updateWorldMatrix(true, true);
  const cl = n => n.toLowerCase().replace(/_/g, ' ').replace(/\d{3}$/, '').trim();
  const res = {};
  const take = (m, key, max) => { m.updateWorldMatrix(true, false); const g = m.geometry, a = g.attributes.position, ix = g.index, nt = ix ? ix.count / 3 : a.count / 3, arr = res[key] ??= [];
    const P = (i, o) => o.fromBufferAttribute(a, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), area = new Float64Array(nt); let tot = 0;
    for (let t = 0; t < nt; t++) { P(3 * t, A); P(3 * t + 1, B); P(3 * t + 2, C); area[t] = B.clone().sub(A).cross(C.clone().sub(A)).length(); tot += area[t]; }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const cum = new Float64Array(nt); let c = 0; for (let t = 0; t < nt; t++) { c += area[t]; cum[t] = c; }
    for (let k = 0; k < max; k++) { const r = rnd() * tot; let lo = 0, hi = nt - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      P(3 * lo, A); P(3 * lo + 1, B); P(3 * lo + 2, C); let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      arr.push(+(A.x * w + B.x * u + C.x * v).toFixed(2), +(A.y * w + B.y * u + C.y * v).toFixed(2), +(A.z * w + B.z * u + C.z * v).toFixed(2)); } };
  bodyRoot.traverse(m => { if (!m.isMesh) return; const n = cl(m.name);
    if (/^(femur|humerus|tibia|fibula|radius|ulna|mandible|clavicle|scapula|hip bone|talus|calcaneus|sacrum|cranium|frontal bone|occipital bone|parietal bone|first rib|second rib|sternum|vertebra c1|vertebra c7|vertebra t12|vertebra l5)$/.test(n)) {
      const bb = new THREE.Box3().setFromObject(m), side = n.startsWith('vertebra') || /sacrum|sternum|mandible|cranium|frontal|occipital/.test(n) ? '' : (bb.getCenter(new THREE.Vector3()).x < -2.2 ? 'R ' : 'L '); take(m, 'bone:' + side + n, 2500); } });
  ctRoot.traverse(m => { if (m.isMesh && /aorta|iliac|vena_cava|subclavian|carotid|brachiocephalic|portal/.test(m.name)) take(m, 'ct:' + m.name, 2500); });
  return res;
});
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log(Object.keys(out).length, 'groups');
await b.close();
