// Builds assets/reproductive-inside.glb: the cut-open uterus, prostate, breast and the placenta for the Reproductive "Inside" view
// (HuBMAP Human Reference Atlas, CC BY 4.0). Every group is real size in cm around its own origin, seen from +z; the app magnifies it.
// Mesh names are id|organ|detail. Run from the project root: node tools/atlas/reproductive-inside.mjs
import { THREE, read, weld, move, box, cut, simplify, write } from './lib.mjs';
const load = f => read(`tools/atlas/src/hubmap/3d-vh-${f}.glb`), V = THREE.Vector3, out = [];
const picker = list => re => { const m = list.find(m => re.test(m.name)); if (!m) throw new Error('missing ' + re); return m; };
const centre = list => list.reduce((b, m) => b.union(box(m)), new THREE.Box3()).getCenter(new V());
const at = c => new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z);
const moved = (list, M) => list.map(m => move(m, M));
const add = (name, m, n) => out.push({ ...(n ? simplify(m, n, 0.004) : weld(m)), name });
// cut open: the back half plus its flat face (the face a hair proud so it never fights the shell's rim)
const open = (name, m, n) => { const [back, face] = cut(m); add(name, back, n); if (face.idx.length) add(name + '-cut', move(face, new THREE.Matrix4().makeTranslation(0, 0, 0.002))); };

// ---- uterus: frontal plane of the organ (its long axis leans 58° forward), seen from the front with the front wall taken off ----
{
  const all = await load('f-uterus'), tubes = [...await load('f-fallopian-tube-l'), ...await load('f-fallopian-tube-r')];
  const M = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-58 * Math.PI / 180)).multiply(at(centre(all)));
  const get = picker(moved(all, M));
  const wall = get(/posterior_wall/), fundus = get(/fundus/), cervix = get(/VH_F_cervix$/), lus = get(/lower_uterine/);

  // The section as one outline, read row by row from the real cut faces: outer edge L..R, cavity a..b. Short gaps between parts are bridged.
  const H = 0.02, tri = m => { const f = cut(m)[1]; return Array.from({ length: f.idx.length / 3 }, (_, t) => [0, 1, 2].map(k => [f.pos[f.idx[t * 3 + k] * 3], f.pos[f.idx[t * 3 + k] * 3 + 1]])); };
  const wallT = tri(wall), wallTop = Math.max(...wallT.flat().map(p => p[1]));
  // the fundus patch also has an inner face that the flat closing would fill into the cavity: only its dome above the wall is used
  const T = [...wallT, ...tri(cervix), ...tri(fundus).filter(t => t.every(p => p[1] > wallTop - 0.1))];
  const ys = T.flat().map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), rows = [];
  for (let y = y1 - H / 2; y > y0; y -= H) {
    const spans = [];
    for (const t of T) {
      const xs = [];
      for (let i = 0; i < 3; i++) { const [a, b] = [t[i], t[(i + 1) % 3]]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
      if (xs.length === 2) spans.push(xs.sort((p, q) => p - q));
    }
    if (!spans.length) continue;
    spans.sort((p, q) => p[0] - q[0]);
    const joined = [spans[0]];
    for (const s of spans.slice(1)) { const last = joined.at(-1); if (s[0] - last[1] < 0.03) last[1] = Math.max(last[1], s[1]); else joined.push([...s]); }
    const row = { y, L: joined[0][0], R: joined.at(-1)[1] };
    for (let i = 1; i < joined.length; i++) if (!(row.b - row.a > joined[i][0] - joined[i - 1][1])) [row.a, row.b] = [joined[i - 1][1], joined[i][0]];
    rows.push(row);
  }
  // in the lower two thirds a row without a canal is only the tip of one lip: bridge over it instead
  for (let i = rows.length - 1; i >= 0; i--) if (rows[i].y < y0 + (y1 - y0) * 0.6 && rows[i].a === undefined) rows.splice(i, 1);
  for (let i = rows.length - 1; i > 0; i--) { // bridge the rows with no tissue (between wall and cervix)
    const a = rows[i - 1], b = rows[i], n = Math.round((a.y - b.y) / H);
    if (n > 1) rows.splice(i, 0, ...Array.from({ length: n - 1 }, (_, k) => { const t = (k + 1) / n, r = {}; for (const q of ['y', 'L', 'R', 'a', 'b']) r[q] = a[q] + (b[q] - a[q]) * t; return r; }));
  }
  const soft = (list, q) => list.map((r, i) => { const s = list.slice(Math.max(0, i - 5), i + 6).map(o => o[q]); return [s.reduce((p, v) => p + v, 0) / s.length, r.y]; });
  const cav = rows.filter(r => r.a !== undefined && r.y < wallTop - 0.8); // higher "gaps" are slivers between wall and dome
  const outer = [...soft(rows, 'L'), ...soft(rows, 'R').reverse()], hole = [...soft(cav, 'a'), ...soft(cav, 'b').reverse()];
  // signed distance to an outline, positive inside
  const sd = (poly, x, y) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t));
      if ((ay > y) !== (by > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
    }
    return inside ? d : -d;
  };
  // Layers: the scan has no separate meshes for them, so they are bands by depth (cm) from the cavity and from the outside.
  add('rep-uterus|uterus|horns', get(/cornua/));
  const isthmus = box(lus).getCenter(new V()).y, ENDO = 0.3, PERI = 0.12;
  const LAYERS = {
    'rep-endometrium': [p => p.y - isthmus, p => -p.c, p => p.c + ENDO, p => p.o],
    'rep-myometrium': [p => p.y - isthmus, p => -p.c - ENDO, p => p.o - PERI],
    'rep-perimetrium': [p => p.y - isthmus, p => -p.c - ENDO, p => p.o, p => PERI - p.o],
    'rep-cervix': [p => isthmus - p.y, p => -p.c, p => p.o],
  };
  const G = 0.06, x0 = Math.min(...rows.map(r => r.L)), x1 = Math.max(...rows.map(r => r.R)), nx = Math.ceil((x1 - x0) / G), ny = Math.ceil((y1 - y0) / G), grid = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * G, y = y0 + j * G; grid.push({ x, y, o: sd(outer, x, y), c: sd(hole, x, y) }); }
  const clip = (poly, f) => poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b), keep = fa >= 0 ? [a] : [];
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb), p = {}; for (const q of ['x', 'y', 'o', 'c']) p[q] = a[q] + (b[q] - a[q]) * t; keep.push(p); }
    return keep;
  });
  for (const [id, fields] of Object.entries(LAYERS)) {
    const pos = [], idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i, q = [grid[k], grid[k + 1], grid[k + nx + 2], grid[k + nx + 1]];
      for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
        const poly = fields.reduce(clip, t), base = pos.length / 3;
        for (const p of poly) pos.push(p.x, p.y, 0.002);
        for (let n = 1; n + 1 < poly.length; n++) idx.push(base, base + n, base + n + 1);
      }
    }
    add(`${id}|uterus|layer`, { pos, idx });
  }
  add('rep-uterus|uterus|back', cut(wall)[0], 5000);
  add('rep-uterus|uterus|dome', cut(fundus)[0], 2000);
  add('rep-uterus|uterus|neck', cut(lus)[0]);
  add('rep-cervix|uterus|back', cut(cervix)[0], 2500);
  for (const m of moved(tubes, M)) add(`${/fibria|infundibulum/.test(m.name) ? 'rep-fimbriae' : 'rep-uterine-tube'}|uterus|${m.name}`, m, 1500);
}

// ---- prostate: coronal cut through the seminal colliculus (male donor frame: shown only here, never in the body) ----
{
  const all = (await load('m-prostate')).filter(m => !/vas_deferens|seminal_vesicle|apex_of|base_of/.test(m.name));
  const c = centre(all); c.z = box(picker(all)(/seminal_colliculus/)).getCenter(new V()).z - 0.1;
  for (const m of moved(all, at(c))) {
    const side = m.name.slice(-1), zone = /(peripheral|transition|central)_zone/.exec(m.name)?.[1];
    if (zone) open(`rep-${zone}-zone|prostate|${side}`, m, 3000);
    else if (/stroma/.test(m.name)) continue; // lies wholly in front of the cut
    else if (/ejaculatory/.test(m.name)) add('rep-ejaculatory-duct|prostate|duct', m, 3000);
    else if (/prostate_duct/.test(m.name)) add(`rep-prostate|prostate|ducts-${side}`, m, 800);
    else add(`rep-urethra|prostate|${m.name}`, m, 800);
  }
}

// ---- left breast: cut front to back through the nipple; lobes and ducts left whole. Nipple to the right. ----
{
  const all = await load('f-mammary-gland-l'), nip = box(picker(all)(/nipple/)).getCenter(new V());
  const turned = moved(all, new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(at(nip)));
  const c = centre(turned); c.z = 0;
  const get = picker(moved(turned, at(c)));
  open('rep-mammary-gland|breast|fat', get(/fat/), 8000);
  open('rep-mammary-gland|breast|areola', get(/areola_/), 2500);
  open('rep-mammary-gland|breast|nipple', get(/nipple/), 1500);
  add('rep-mammary-lobe|breast|lobes', get(/mammary_lobes/), 24000);
  add('rep-lactiferous-duct|breast|ducts', get(/lactiferous_ducts/), 16000);
  add('rep-lactiferous-ampulla|breast|sinuses', get(/lactiferous_sinuses/), 3000);
}

// ---- full-term placenta, fetal side to the viewer, tipped 30° so the cord is not end-on. The amnion is left off: it covers everything. ----
{
  const all = (await load('f-placenta-full-term')).filter(m => !/amnion/.test(m.name));
  const M = new THREE.Matrix4().makeRotationX(30 * Math.PI / 180).multiply(at(centre(all)));
  for (const m of moved(all, M)) {
    const cord = /umbilical/.test(m.name);
    add(`${cord ? 'rep-umbilical-cord' : 'rep-placenta'}|placenta|${m.name.replace('VH_F_', '')}`, m, /placenta_vessels/.test(m.name) ? 24000 : /plate/.test(m.name) ? 7000 : /cord/.test(m.name) ? 5000 : 2500);
  }
}

for (const organ of ['uterus', 'prostate', 'breast', 'placenta']) {
  const b = out.filter(m => m.name.split('|')[1] === organ).reduce((b, m) => b.union(box(m)), new THREE.Box3());
  console.log(organ, 'x', b.min.x.toFixed(1), b.max.x.toFixed(1), 'y', b.min.y.toFixed(1), b.max.y.toFixed(1), 'z', b.min.z.toFixed(1), b.max.z.toFixed(1));
}
// joins: closest distance between parts that must touch
const near = (a, b) => { const pts = re => out.filter(m => re.test(m.name)).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos.slice(i * 3, i * 3 + 3))), B = pts(b); let d = Infinity; for (const p of pts(a)) for (const q of B) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); return d; };
for (const [a, b] of [[/tube.*_L$/, /horns/], [/tube.*_R$/, /horns/], [/horns/, /(myometrium|perimetrium|uterus\|back|dome)/], [/fimbriae.*_L$/, /tube.*_L$/], [/fimbriae.*_R$/, /tube.*_R$/], [/rep-cervix/, /rep-myometrium/],
  [/duct\|/, /ampulla/], [/duct\|/, /lobe\|/], [/ampulla/, /nipple/], [/areola/, /fat/], [/nipple/, /areola/], [/ejaculatory/, /colliculus/], [/rep-umbilical-cord/, /rep-placenta\|/]])
  console.log('gap', a.source, '→', b.source, near(a, b).toFixed(2), 'cm');
write('assets/reproductive-inside.glb', out.map(m => ({ name: m.name, pos: m.pos, idx: m.idx })), 'HuBMAP Human Reference Atlas, Visible Human: uterus, uterine tubes, prostate, left mammary gland, full-term placenta (CC BY 4.0)');
