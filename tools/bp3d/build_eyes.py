"""Build eye meshes in scene centimetres using the existing BodyParts3D head fit."""
import sys
import numpy as np
sys.path.insert(0, 'tools/bp3d')
from bp3dlib import load, place, weld, write_glb

PARTS = {
    'left': {'sclera': ['1317'], 'choroid': ['1285', '1286'], 'cornea': ['1289'],
             'iris': ['1297'], 'lens': ['1305'], 'vitreous': ['1331'], 'lacrimal': ['1299']},
    'right': {'sclera': ['1368'], 'choroid': ['1336', '1337'], 'cornea': ['1340'],
              'iris': ['1348'], 'lens': ['1356'], 'vitreous': ['1382'], 'lacrimal': ['1350']},
}
out = []
for side, parts in PARTS.items():
    for name, ids in parts.items():
        for fid in ids:
            v, f = load('FJ' + fid)
            # Some source objects include disconnected pieces on the opposite side.
            x = v[f].mean(1)[:, 0]
            f = f[x > 0 if side == 'left' else x < 0]
            used, inv = np.unique(f, return_inverse=True)
            p, f = weld(place(v[used], side=1 if side == 'left' else -1), inv.reshape(-1, 3), .001)
            out.append((name + '|' + side + '|' + fid, p, f))
write_glb(out, 'assets/eyes-bp3d.glb')
