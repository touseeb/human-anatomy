"""BodyParts3D urinary meshes and a coronal kidney outline for the section."""
import sys, json
import numpy as np
sys.path.insert(0, 'tools/bp3d')
from bp3dlib import load, place, weld, write_glb
out = []
for name, fid in {'left-kidney':'3145','right-kidney':'3147','left-ureter':'3144',
                  'right-ureter':'3146','left-renal-artery':'2046','right-renal-artery':'2038',
                  'bladder':'3149','urethra':'3148'}.items():
    v, f = load('FJ' + fid)
    p, f = weld(place(v), f)
    out.append((name, p, f))
    if name == 'left-kidney':
        # Intersect the source surface with its central coronal plane.
        c = (p.min(0) + p.max(0)) / 2
        r = (p.max(0) - p.min(0))[:2] / 2
        seg = []
        for tri in p[f]:
            pts = []
            for a, b in ((0,1),(1,2),(2,0)):
                u, w = tri[a], tri[b]
                if (u[2]-c[2]) * (w[2]-c[2]) < 0:
                    q = u + (w-u) * ((c[2]-u[2])/(w[2]-u[2]))
                    pts.append((q[:2]-c[:2])/r)
            if len(pts) == 2: seg.append(pts)
        profile = []
        for t in np.arange(160) * 2*np.pi/160:
            d = np.array([np.cos(t), np.sin(t)])
            hits = []
            for a,b in seg:
                e = b-a
                cross = lambda u,v: u[0]*v[1]-u[1]*v[0]
                den = cross(d,e)
                if abs(den)<1e-9: continue
                dist, u = cross(a,e)/den, cross(a,d)/den
                if dist > 0 and 0 <= u <= 1: hits.append(dist)
            profile.append(round(min(hits) if hits else 1, 4))
        open('kidney-profile.js','w').write('export const KIDNEY_PROFILE = '+json.dumps(profile)+';\n')
write_glb(out, 'assets/kidneys-bp3d.glb')
