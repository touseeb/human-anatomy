"""Build real heart valve leaflets and papillary muscles in heart-local cm.
BP3D_DIR points to the BodyParts3D download. The transform is verified against
the existing heart_organui.glb atrium vertices (same source ordering).
"""
import sys
import numpy as np
sys.path.insert(0, 'tools/bp3d')
from bp3dlib import load, weld, write_glb

PARTS = {
    'tricuspid-valve': ['2421', '2433', '2436'],
    'bicuspid-valve': ['2420', '2432'],
    'pulmonary-semilunar': ['2417', '2427', '2434'],
    'aortic-semilunar': ['2426', '2431', '2435'],
    'papillary-r': ['2419', '2430', '2437'],
    'papillary-l': ['2418', '2429'],
}
out = []
for group, ids in PARTS.items():
    for fid in ids:
        v, f = load('FJ' + fid)
        p = np.stack((v[:, 0] * .02 - .4309, v[:, 2] * .02 - 24.9128,
                      -v[:, 1] * .02 - 2.2645), axis=1) * 5.4
        p, f = weld(p, f, .001)
        out.append((group + '|' + fid, p, f))
        print(group, fid, len(p), p.mean(0).round(2))
write_glb(out, sys.argv[1] if len(sys.argv) > 1 else 'assets/heart-interior-bp3d.glb')

# Short heart-adjacent vessel segments. These use the same verified source
# coordinates as the wall and valves. Trim distant branches at the scene bounds.
VESSELS = {
    'inferior-vena-cava': ['3441'],
    'pulmonary-veins': ['2925', '2933', '2944', '2950', '2955', '3020', '3040'],
    'aorta': ['1931', '3417', '3479', '3483'],
    'pulmonary-artery': ['2924', '3019'],
}
def clip_box(p, f, lo=(-8, -10.2, -7), hi=(8, 11.5, 7)):
    """Clip intersecting triangles at the bounds, retaining clean cut edges."""
    lo, hi = np.array(lo), np.array(hi)
    tri = p[f]
    inside = ((tri >= lo) & (tri <= hi)).all(2).all(1)
    possible = ~(((tri < lo).all(1) | (tri > hi).all(1)).any(1))
    vertices = [p]
    faces = [f[inside]]
    offset = len(p)
    for triangle in tri[possible & ~inside]:
        poly = list(triangle)
        for axis in range(3):
            for bound, sign in ((lo[axis], 1), (hi[axis], -1)):
                if not poly:
                    break
                clipped = []
                a = poly[-1]
                for b in poly:
                    da, db = sign * (a[axis] - bound), sign * (b[axis] - bound)
                    if (da >= 0) != (db >= 0):
                        clipped.append(a + (b - a) * (da / (da - db)))
                    if db >= 0:
                        clipped.append(b)
                    a = b
                poly = clipped
        if len(poly) >= 3:
            vertices.append(np.array(poly))
            faces.append(np.array([[offset, offset + j, offset + j + 1]
                                   for j in range(1, len(poly) - 1)]))
            offset += len(poly)
    p, f = np.concatenate(vertices), np.concatenate(faces)
    used, inv = np.unique(f, return_inverse=True)
    return weld(p[used], inv.reshape(-1, 3), .001)

vessels = []
for group, ids in VESSELS.items():
    for fid in ids:
        v, f = load('FJ' + fid)
        p = np.stack((v[:, 0] * .02 - .4309, v[:, 2] * .02 - 24.9128,
                      -v[:, 1] * .02 - 2.2645), axis=1) * 5.4
        p, f = clip_box(p, f)
        if len(f):
            vessels.append((group + '|' + fid, p, f))
write_glb(vessels, 'tools/atlas/src/heart-vessels-bp3d.glb')
