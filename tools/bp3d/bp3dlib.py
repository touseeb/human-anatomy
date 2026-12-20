"""Shared BodyParts3D -> scene helpers (same fit as tools/vessels/export.py). 1 unit = 1 cm, scene axes (x patient-left, y up, z anterior).
Set BP3D_DIR to the folder holding bp3d/ (OBJ files + index.json) and fits.json. Usage:
    from bp3dlib import find, load, place, weld, write_glb
    for fid, name in find(r'^left lung'): V, F = load(fid); P = place(V); P, F = weld(P, F); meshes.append(('left-lung', P, F))
    write_glb(meshes, 'out_raw.glb')   # then: npx @gltf-transform/cli@4 simplify ... && meshopt ...
"""
import os, re, json, struct, numpy as np
D = os.environ.get('BP3D_DIR', '/tmp/claude-1000/s/232118040972/scratchpad/bp3d_dl')
ROWS = json.load(open(f'{D}/bp3d/index.json'))  # [fid, name, lo_mm, hi_mm, bytes]
FITS = {k: np.array(v) for k, v in json.load(open(f'{D}/fits.json')).items()}

def find(rx):
    """(fid, name) for every BP3D part whose English name matches rx (case-insensitive)."""
    return [(r[0], r[1]) for r in ROWS if re.search(rx, r[1], re.I)]

def load(fid):
    V = []; F = []
    for l in open(f'{D}/bp3d/partof_BP3D_4.0_obj_99/{fid}.obj', errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): F.append([int(t.split('/')[0]) - 1 for t in l.split()[1:4]])
    return np.array(V), np.array(F)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def place(V, side=None):
    """BP3D mm -> scene cm, blending the leg/arm/head/trunk affine fits by body region (same as the vessels)."""
    if side is None: side = 1 if V[:, 0].mean() > 0 else -1
    P = np.stack([V[:, 0] * 0.1, V[:, 2] * 0.1, -V[:, 1] * 0.1], 1); x = np.abs(V[:, 0]); z = V[:, 2]
    wl = (1 - ss(780, 900, z)) * (1 - ss(130, 170, x)); wh = ss(1330, 1420, z) * (1 - ss(110, 160, x)); wa = ss(100, 150, x) * ss(700, 780, z)
    s = wl + wh + wa; sc = np.where(s > 1, 1 / np.maximum(s, 1e-9), 1); wl *= sc; wh *= sc; wa *= sc; wt = np.maximum(0, 1 - wl - wh - wa)
    sn = 'L' if side > 0 else 'R'; H = np.c_[P, np.ones(len(P))]; f = lambda T: (H @ T.T)[:, :3]
    return wl[:, None] * f(FITS['leg' + sn]) + wh[:, None] * f(FITS['head']) + wa[:, None] * f(FITS['arm' + sn]) + wt[:, None] * f(FITS['trunk'])

def weld(P, F, tol=0.005):
    q = np.round(P / tol).astype(np.int64); _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1); P2 = P[idx].astype(np.float32); f2 = inv[F]
    ok = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    return P2, f2[ok].astype(np.uint32)

def write_glb(meshes, path):
    """meshes: [(name, P float32 Nx3 scene cm, F uint32 Mx3)] -> plain GLB, positions only (call computeVertexNormals after loading)."""
    bin_ = bytearray(); bv = []; acc = []; nodes = []; mesh = []
    def pad():
        while len(bin_) % 4: bin_.append(0)
    for i, (nm, P, F) in enumerate(meshes):
        P = np.ascontiguousarray(P, np.float32); I = np.ascontiguousarray(F, np.uint32).reshape(-1)
        pad(); o = len(bin_); bin_ += P.tobytes(); bv.append({'buffer': 0, 'byteOffset': o, 'byteLength': P.nbytes, 'target': 34962})
        acc.append({'bufferView': len(bv) - 1, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()})
        pad(); o = len(bin_); bin_ += I.tobytes(); bv.append({'buffer': 0, 'byteOffset': o, 'byteLength': I.nbytes, 'target': 34963})
        acc.append({'bufferView': len(bv) - 1, 'componentType': 5125, 'count': len(I), 'type': 'SCALAR'})
        mesh.append({'primitives': [{'attributes': {'POSITION': len(acc) - 2}, 'indices': len(acc) - 1, 'mode': 4}]}); nodes.append({'name': nm, 'mesh': i})
    pad()
    j = {'asset': {'version': '2.0', 'generator': 'bp3dlib'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': mesh, 'accessors': acc, 'bufferViews': bv, 'buffers': [{'byteLength': len(bin_)}]}
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
    open(path, 'wb').write(out)

if __name__ == '__main__':  # self-check: a known part lands inside the body
    fid, name = find(r'^cerebellum$')[0]; V, F = load(fid); P, F2 = weld(place(V), F)
    c = P.mean(0); assert 15 < c[1] < 45 and abs(c[0] + 2.2) < 4, c; print('ok', name, c.round(1), len(P), 'verts')
