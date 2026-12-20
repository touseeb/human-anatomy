"""Brain from BodyParts3D (CC BY 4.0, DBCLS) -> raw glb. Run: BP3D_DIR=... python3 -I tools/bp3d/build_brain.py raw.glb
Then: npx @gltf-transform/cli@4 simplify raw.glb s.glb --ratio 0.7 --error 0.002 && npx @gltf-transform/cli@4 meshopt s.glb assets/brain-bp3d.glb
Not in BP3D (sculpted in JS): thalamus, corpus callosum, fornix, amygdala, mammillary bodies, spinal cord, spinal nerves."""
import sys, numpy as np
sys.path.insert(0, '.'); sys.path.insert(0, 'tools/bp3d')
from bp3dlib import load, place, weld, write_glb
MX = -2.2
def mesh(ids):
    Ps = []; Fs = []; n = 0
    for f in ids:
        V, F = load(f); Ps.append(place(V)); Fs.append(F + n); n += len(V)
    return weld(np.concatenate(Ps), np.concatenate(Fs))
def sub(P, F, keep):
    F = F[keep]; u, inv = np.unique(F, return_inverse=True); return P[u], inv.reshape(-1, 3).astype(np.uint32)
def planar(P, F, tol=0.05): ex = P[:, 0].max() if P[:, 0].mean() < MX else P[:, 0].min(); return (np.abs(P[F][:, :, 0] - ex) < tol).all(1)
out = []
# cerebrum (L = x >= midline)
CX = dict(L='1833 1787 1744 1800 1797 1841 1732 1835 1791 1789 1746 1783 1748', R='1834 1788 1745 1801 1798 1842 1733 1836 1792 1790 1747 1784 1749')
LIMB = dict(L='1739 1785', R='1740 1786'); HIP = dict(L='1759', R='1807'); WM = dict(L='1758', R='1806'); LAT = dict(L='1767', R='1814')
for s in 'LR':
    for nm, d in (('ctx', CX), ('limb', LIMB), ('hip', HIP), ('wm', WM), ('lat', LAT)):
        P, F = mesh(['FJ' + i for i in d[s].split()]); out.append((f'{nm}|{s}', P, F))
# smooth envelope of the left hemisphere (meninges): max radius per direction from a centre, max-filtered then blurred
P, F = mesh(['FJ' + i for i in (CX['L'] + ' ' + WM['L'] + ' ' + LIMB['L']).split()])
c = np.array([0.4, 32.6, -2.4]); d = P - c; r = np.linalg.norm(d, axis=1); u = d / r[:, None]
NA, NP = 96, 48
az = (np.arctan2(u[:, 2], u[:, 0]) / (2 * np.pi) + 0.5) * NA; po = np.arccos(np.clip(u[:, 1], -1, 1)) / np.pi * NP
G = np.zeros((NP + 1, NA)); np.maximum.at(G, (np.round(po).astype(int), np.round(az).astype(int) % NA), r)
for _ in range(2):  # fill empty bins + max filter
    pad = np.pad(G, 1, mode='wrap'); G = np.max([pad[i:i + NP + 1, j:j + NA] for i in range(3) for j in range(3)], 0)
for _ in range(3): G = (G + np.roll(G, 1, 1) + np.roll(G, -1, 1)) / 3; G[1:-1] = (G[1:-1] * 2 + G[:-2] + G[2:]) / 4
th = np.arange(NA) / NA * 2 * np.pi - np.pi; ph = np.arange(NP + 1) / NP * np.pi
dirs = np.stack([np.sin(ph)[:, None] * np.cos(th)[None], np.cos(ph)[:, None] * np.ones(NA)[None], np.sin(ph)[:, None] * np.sin(th)[None]], -1)
EP = (c + dirs * (G[..., None] + 0.04)).reshape(-1, 3).astype(np.float32); idx = np.arange((NP + 1) * NA).reshape(NP + 1, NA); EF = []
for i in range(NP):
    for j in range(NA):
        a, b, cc, dd = idx[i, j], idx[i, (j + 1) % NA], idx[i + 1, j], idx[i + 1, (j + 1) % NA]; EF += [[a, cc, b], [b, cc, dd]]
out.append(('env|L', EP, np.array(EF, np.uint32)))
# section masks of the midline ventricles
SEC = {}
def section(P, F):
    a = P[F]; s = a[:, :, 0] - MX; segs = []
    for t in range(len(F)):
        pts = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            if s[t, i] * s[t, j] < 0:
                w = s[t, i] / (s[t, i] - s[t, j]); q = a[t, i] + w * (a[t, j] - a[t, i]); pts.append(q[[2, 1]])
        if len(pts) == 2: segs.append(pts)
    return np.array(segs)
def inside(segs, pts):
    x0, y0 = segs[:, 0, 0], segs[:, 0, 1]; x1, y1 = segs[:, 1, 0], segs[:, 1, 1]; res = np.zeros(len(pts), bool)
    for k in range(len(segs)):
        cond = (y0[k] > pts[:, 1]) != (y1[k] > pts[:, 1])
        xi = x0[k] + (pts[:, 1] - y0[k]) * (x1[k] - x0[k]) / (y1[k] - y0[k] + 1e-12); res ^= cond & (pts[:, 0] < xi)
    return res
vent = {}
for nm, i in (('v3', '1730'), ('v4', '1731'), ('aq', '1738')):
    P, F = mesh(['FJ' + i]); vent[nm] = section(P, F)
    if nm != 'aq': out.append((nm, P, F))
out.append(('aq', *mesh(['FJ1738'])))
# brain stem, cerebellum, hypothalamus: L / R halves (planar midline face removed) + R cut face (minus ventricle holes)
for nm, i in (('cb', ('1781', '1830')), ('mid', ('1770', '1817')), ('pons', ('1775', '1822')), ('med', ('1769', '1831')), ('hyp', ('1760', '1808'))):
    for s, f in zip('LR', i):
        P, F = mesh(['FJ' + f]); pl = planar(P, F)
        out.append((f'{nm}|{s}', *sub(P, F, ~pl)))
        if s == 'R' or nm in ('hyp',) and False:
            Q, G2 = sub(P, F, pl); cen = Q[G2].mean(1)[:, [2, 1]]; hole = np.zeros(len(cen), bool)
            for k, sg in vent.items():
                if len(sg): hole |= inside(sg, cen)
            out.append((f'{nm}|cut', *sub(Q, G2, ~hole)))
out.append(('pit', *mesh(['FJ1796']))); out.append(('pin', *mesh(['FJ1795'])))
print([(n, len(f)) for n, p, f in out if len(f) == 0]); out = [o for o in out if len(o[2])]
write_glb(out, sys.argv[1])
print({n: (len(p), len(f)) for n, p, f in out}, sum(len(f) for _, _, f in out), 'tris')
