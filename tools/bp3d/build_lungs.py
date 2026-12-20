"""Build assets/lungs-bp3d.glb from BodyParts3D (CC BY 4.0, DBCLS): trachea, main bronchi, segmental bronchial trees, pulmonary vessels.
Run: python3 -I tools/bp3d/build_lungs.py ; then simplify + meshopt (see repo notes). Node names: <group>-<R|L|M>."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bp3dlib import find, load, place, weld, write_glb
out = {}
def add(grp, fid):
    V, F = load(fid)
    if len(F) == 0: return
    P = place(V); side = 'M' if grp in ('trachea', 'trunk') else ('R' if P[:, 0].mean() < -2.2 else 'L')
    out.setdefault(f'{grp}-{side}', []).append((P, F))
for fid, n in find(r'^trachea$'): add('trachea', fid)
for fid, n in find(r'main bronchus'): add('main', fid)
for fid, n in find(r'bronchial tree'):
    V, F = load(fid)
    k = int(fid[2:])
    add('seg' if k <= 2459 else ('twig' if len(F) < 100 else 'branch'), fid)
for fid, n in find(r'^pulmonary trunk$'): add('trunk', fid)
for fid, n in find(r'^(left|right) pulmonary artery$'): add('art', fid)
for fid, n in find(r'pulmonary vein'): add('vein', fid)
meshes = []
for k, parts in out.items():
    Ps, Fs, o = [], [], 0
    for P, F in parts: Ps.append(P); Fs.append(F + o); o += len(P)
    P, F = weld(np.concatenate(Ps), np.concatenate(Fs)); meshes.append((k, P, F)); print(k, len(P), len(F))
write_glb(meshes, os.environ.get('RAW', '/tmp/claude-1000/s/232118040972/scratchpad/lungs_raw.glb'))
