"""BodyParts3D digestive organs -> scene cm GLB (raw) + landmarks/centrelines JSON.  python3 -I build_digestive.py OUT_DIR
Then: npx @gltf-transform/cli@4 simplify raw.glb s.glb --ratio 0.5 --error 0.002 && npx @gltf-transform/cli@4 meshopt s.glb assets/digestive-bp3d.glb
Names are `id|part`: the app registers each mesh under the id before the `|`. Data: BodyParts3D, DBCLS, CC BY 4.0."""
import sys, json, heapq, re, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from bp3dlib import find, load, place, weld, write_glb, ROWS

out = sys.argv[1]
nm = {r[0]: r[1] for r in ROWS}

def get(fid):
    V, F = load(fid); return weld(place(V), F)

def loop(P, F):
    """one Loop subdivision step (boundary vertices fixed, boundary edges split at the midpoint)"""
    P = P.astype(np.float64); n = len(P); E = {}
    for fi, f in enumerate(F):
        for i in range(3):
            a, b = int(f[i]), int(f[(i + 1) % 3]); E.setdefault((min(a, b), max(a, b)), []).append(int(f[(i + 2) % 3]))
    nb = [set() for _ in range(n)]; bnd = np.zeros(n, bool)
    for (a, b), o in E.items():
        nb[a].add(b); nb[b].add(a)
        if len(o) != 2: bnd[a] = bnd[b] = True
    newP = P.copy()
    for v in range(n):
        if bnd[v] or not nb[v]: continue
        k = len(nb[v]); beta = 3 / 16 if k == 3 else 3 / (8 * k)
        newP[v] = (1 - k * beta) * P[v] + beta * P[list(nb[v])].sum(0)
    idx = {}; add = []
    for (a, b), o in E.items():
        idx[(a, b)] = n + len(add)
        add.append(0.5 * (P[a] + P[b]) if len(o) != 2 else 3 / 8 * (P[a] + P[b]) + 1 / 8 * (P[o[0]] + P[o[1]]))
    G = []
    for f in F:
        a, b, c = map(int, f); m = lambda x, y: idx[(min(x, y), max(x, y))]
        ab, bc, ca = m(a, b), m(b, c), m(c, a)
        G += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
    return np.vstack([newP, np.array(add)]).astype(np.float32), np.array(G, np.uint32)

def sub(P, F, k=1):
    for _ in range(k): P, F = loop(P, F)
    return P, F

def merge(parts):
    Ps, Fs, o = [], [], 0
    for P, F in parts: Ps.append(P); Fs.append(F + o); o += len(P)
    return np.vstack(Ps), np.vstack(Fs)

def dijkstra(P, F, src):
    adj = {}
    for f in F:
        for i in range(3):
            a, b = int(f[i]), int(f[(i + 1) % 3]); w = float(np.linalg.norm(P[a] - P[b])); adj.setdefault(a, []).append((b, w)); adj.setdefault(b, []).append((a, w))
    d = {src: 0.0}; h = [(0.0, src)]
    while h:
        dd, u = heapq.heappop(h)
        if dd > d.get(u, 1e18): continue
        for v, w in adj.get(u, []):
            if dd + w < d.get(v, 1e18): d[v] = dd + w; heapq.heappush(h, (dd + w, v))
    return d

def centre(P, F, near=None, n=12):
    """geodesic centreline of a tube-like mesh: slice by geodesic distance from one end, mean per slice. near: start at the end closest to it"""
    d0 = dijkstra(P, F, int(F[0][0])); a = max(d0, key=d0.get)
    da = dijkstra(P, F, a); b = max(da, key=da.get)
    if near is not None and np.linalg.norm(P[b] - near) < np.linalg.norm(P[a] - near): a, b = b, a; da = dijkstra(P, F, a)
    ks = np.array(list(da)); dv = np.array([da[k] for k in ks]); edges = np.linspace(0, dv.max() + 1e-6, n + 1)
    return [P[ks[(dv >= edges[i]) & (dv < edges[i + 1])]].mean(0) for i in range(n) if ((dv >= edges[i]) & (dv < edges[i + 1])).any()]

M = []   # (name, P, F)
meta = {}
def add(name, P, F): M.append((name, P.astype(np.float32), F.astype(np.uint32)))
def r2(a): return np.round(np.asarray(a, float), 2).tolist()

eso = get('FJ2563'); sto = get('FJ2564'); duo = get('FJ2573'); appx = get('FJ2565')
asc, trn, dsc, rec, icj = get('FJ2566'), get('FJ2572'), get('FJ2567'), get('FJ2571'), get('FJ2599')
gb = get('FJ2817'); pan = get('FJ1895'); pduct = get('FJ1896'); tng = get('FJ2761')
add('oesophagus|0', *sub(*eso)); add('stomach|0', *sub(*sto)); add('duodenum|0', *sub(*duo)); add('appendix|0', *sub(*appx, 2))
for k, P in (('asc', asc), ('trn', trn), ('dsc', dsc), ('rec', rec), ('icj', icj)): add(f'large-intestine|{k}', *sub(*P))
add('gall-bladder|0', *sub(*gb)); add('pancreas-digestive|0', *sub(*pan))
add('tongue|0', *sub(*tng, 2))
for s in 'LR': add(f'submandibular-gland|{s}', *sub(*get('FJ2766' if s == 'L' else 'FJ2768'), 2))

# liver = hepatovenous segments I (caudate) + II..VIII
live = ['FJ2816', 'FJ2818', 'FJ2819', 'FJ2820', 'FJ2821', 'FJ2822', 'FJ2823', 'FJ2824', 'FJ2409']
LP = [get(f) for f in live]
for f, (P, F) in zip(live, LP): add(f'liver|{f}', *sub(P, F, 0 if len(P) > 6000 else 1))
liv = merge(LP)
# bile ducts: common hepatic, cystic, right/left hepatic + every intrahepatic tributary
bd = [get(f) for f, n in find(r'hepatic duct|cystic duct|hepatic biliary tree|biliary tree')]
bd = [x for x in bd if len(x[0])]
add('bile-duct|0', *merge(bd))

# ---- landmarks ----
def mean(P): return P.mean(0)
def ext(P, ax, hi=True): return P[np.argmax(P[:, ax] if hi else -P[:, ax])]
def nearest(P, q): return P[np.argmin(((P - q) ** 2).sum(1))]
cxm = float(mean(eso[0])[0])
meta['cx'] = round(cxm, 2)
eso_c = centre(*eso, near=np.array([cxm, 16, 0]), n=10)         # top -> bottom
meta['eso'] = r2(eso_c)
cardia = nearest(sto[0], eso_c[-1]); duo_start = nearest(duo[0], mean(sto[0]) + np.array([4, 0, 0]))
duo_c = centre(*duo, near=duo_start, n=10)                        # pylorus -> duodenojejunal flexure
pylorus = nearest(sto[0], duo_c[0]); fundus = ext(sto[0], 1)
meta['sto'] = r2([eso_c[-1], cardia * .8 + mean(sto[0]) * .2, mean(sto[0]) * .85 + fundus * .15, mean(sto[0]), pylorus * .8 + mean(sto[0]) * .2, pylorus])
meta['duo'] = r2(duo_c)
# small bowel chunks
sb = {}
for f, n in find(r'(proximal|middle|distal) part of (jejunum|ileum)'):
    mt = re.search(r'(proximal|middle|distal) part of (jejunum|ileum)', n, re.I); sb.setdefault((mt.group(2).lower(), mt.group(1).lower()), []).append(get(f))
order = [('jejunum', k) for k in ('proximal', 'middle', 'distal')] + [('ileum', k) for k in ('proximal', 'middle', 'distal')]
for (kind, _), lst in sb.items():
    pass
cur = duo_c[-1]; path = []; bounds = {'jejunum': [], 'ileum': []}
for key in order:
    left = [(P, F) for P, F in sb.get(key, []) if len(P) > 4]
    while left:
        best = None
        for i, (P, F) in enumerate(left):
            c = centre(P, F, near=cur, n=4)
            dd = np.linalg.norm(c[0] - cur)
            if best is None or dd < best[0]: best = (dd, i, c)
        _, i, c = best; left.pop(i); path += c; cur = c[-1]
        bounds[key[0]].append(c)
meta['sb'] = r2(path)
jej = np.array([p for c in bounds['jejunum'] for p in c]); ile = np.array([p for c in bounds['ileum'] for p in c])
meta['jej'] = r2(mean(jej)); meta['ile'] = r2(mean(ile))
for kind in ('jejunum', 'ileum'):
    allv = merge([P for key, lst in sb.items() if key[0] == kind for P in lst])
    add(f'small-intestine|{kind}', *sub(*allv))
# large intestine chain: caecum -> asc -> trn -> dsc -> rectum
cur = mean(icj[0]); lc = []; seg = {}
for k, (P, F) in (('asc', asc), ('trn', trn), ('dsc', dsc), ('rec', rec)):
    c = centre(P, F, near=cur, n=10); lc += c; cur = c[-1]; seg[k] = c
meta['lc'] = r2(lc)
meta['caecum'] = r2(nearest(asc[0], np.array([asc[0][:, 0].mean(), asc[0][:, 1].min(), asc[0][:, 2].mean()])))
meta['icj'] = r2(mean(icj[0]))
meta['hep'] = r2(seg['asc'][-1]); meta['spl'] = r2(seg['trn'][-1]); meta['rectum'] = r2(seg['rec'][len(seg['rec']) // 2])
meta['trn'] = r2(seg['trn'][len(seg['trn']) // 2])
meta['sigm'] = r2(seg['dsc'][-1])
meta['appx_tip'] = r2(ext(appx[0], 1, False)); meta['appx_mid'] = r2(mean(appx[0]))
meta['liver'] = r2(mean(liv[0])); meta['liv_box'] = r2([liv[0].min(0), liv[0].max(0)])
meta['gb'] = r2(mean(gb[0])); meta['pan'] = r2(mean(pan[0]))
gbn = nearest(gb[0], mean(duo[0])); meta['gb_neck'] = r2(gbn)
meta['bile'] = r2(mean(merge([get(f) for f, n in find(r'^common hepatic duct|^cystic duct')])[0]))
tg = tng[0]; meta['tongue'] = r2(mean(tg)); meta['tongue_box'] = r2([tg.min(0), tg.max(0)])
meta['tongue_back'] = r2(mean(tg[tg[:, 2] < tg[:, 2].min() + 0.4]))
for s, f in (('L', 'FJ2766'), ('R', 'FJ2768')): meta['sm' + s] = r2(mean(get(f)[0]))
meta['eso_top'] = r2(eso_c[0])
write_glb(M, f'{out}/raw.glb')
json.dump(meta, open(f'{out}/meta.json', 'w'))
print({k: v for k, v in meta.items() if k not in ('sb', 'lc', 'eso', 'sto', 'duo')}, 'meshes', len(M), 'sb pts', len(path), 'lc pts', len(lc))
