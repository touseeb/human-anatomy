"""Endocrine glands from BodyParts3D (CC BY 4.0, DBCLS) -> /tmp raw glb. Thyroid/testis/ovary/parathyroid are not in BP3D (sculpted in JS)."""
import sys, numpy as np
sys.path.insert(0, '.'); from bp3dlib import find, load, place, weld, write_glb
SPEC = [('pituitary', r'^Pituitary gland$'), ('hypothalamus', r'^Hypothalamus$'), ('pineal', r'^Pineal body$'),
        ('adrenal-r', r'^Right adrenal gland$'), ('adrenal-l', r'^Left adrenal gland$'),
        ('thymus-r', r'^Right lobe of thymus$'), ('thymus-l', r'^Left lobe of thymus$'), ('pancreas', r'^Pancreas$')]
out = []
for nm, rx in SPEC:
    for fid, name in find(rx)[:1]:
        V, F = load(fid); P, F2 = weld(place(V), F)
        print(nm, fid, len(P), len(F2), P.mean(0).round(1), (P.max(0) - P.min(0)).round(1))
        if nm == 'pituitary':  # split front (adeno, +z) / back (neuro)
            c = P[F2].mean(1)[:, 2]; thr = np.percentile(P[:, 2], 100 - 25) if False else P[:, 2].min() + 0.65 * (P[:, 2].max() - P[:, 2].min())
            out += [('adenohypophysis', P, F2[c >= thr]), ('neurohypophysis', P, F2[c < thr])]
            out[-2:] = [('neurohypophysis', P, F2[c < thr]), ('adenohypophysis', P, F2[c >= thr])] if False else out[-2:]
        else: out.append((nm, P, F2))
write_glb(out, sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-1000/s/232118040972/scratchpad/endo_raw.glb')
