"""Build fitted-at-runtime knee tissues from the SPL Knee Atlas ZIP.

Usage: python3 tools/spl-knee/build.py /path/to/knee-2016-09.zip
Requires numpy. Source and license are recorded in assets/CREDITS.txt.
"""
import json
import re
import struct
import sys
import zipfile
import numpy as np

NAMES = {
    31: 'anterior-cruciate-ligament', 32: 'posterior-cruciate-ligament',
    33: 'fibular-collateral-ligament', 34: 'tibial-collateral-ligament',
    35: 'patellar-ligament', 81: 'lateral-meniscus', 82: 'medial-meniscus',
    83: 'femoral-cartilage', 84: 'lateral-tibial-cartilage',
    85: 'medial-tibial-cartilage', 86: 'patellar-cartilage',
}

def read_vtk(data):
    start = data.index(b'POINTS ')
    end = data.index(b'\n', start)
    count = int(data[start:end].split()[1])
    points = np.frombuffer(data, dtype='>f4', count=count * 3, offset=end + 1).reshape(-1, 3).astype(float)
    start = data.index(b'TRIANGLE_STRIPS ', end + 1)
    end = data.index(b'\n', start)
    size = int(data[start:end].split()[2])
    strips = np.frombuffer(data, dtype='>i4', count=size, offset=end + 1)
    faces = []
    i = 0
    while i < size:
        n = int(strips[i])
        strip = strips[i + 1:i + 1 + n]
        for j in range(n - 2):
            a, b, c = map(int, strip[j:j + 3])
            faces.append((b, a, c) if j % 2 else (a, b, c))
        i += n + 1
    return points, np.array(faces, dtype=np.uint32)

def write_glb(meshes, path):
    binary = bytearray()
    views, accessors, nodes, glmeshes = [], [], [], []
    for name, points, faces in meshes:
        points = np.ascontiguousarray(points, dtype='<f4')
        indices = np.ascontiguousarray(faces, dtype='<u4').reshape(-1)
        for arr, component, typ, target in [(points, 5126, 'VEC3', 34962), (indices, 5125, 'SCALAR', 34963)]:
            while len(binary) % 4: binary.append(0)
            offset = len(binary)
            binary.extend(arr.tobytes())
            views.append(dict(buffer=0, byteOffset=offset, byteLength=arr.nbytes, target=target))
            acc = dict(bufferView=len(views)-1, componentType=component, count=len(arr), type=typ)
            if typ == 'VEC3': acc.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
            accessors.append(acc)
        glmeshes.append(dict(primitives=[dict(attributes=dict(POSITION=len(accessors)-2), indices=len(accessors)-1)]))
        nodes.append(dict(name=name, mesh=len(glmeshes)-1))
    while len(binary) % 4: binary.append(0)
    doc = dict(asset=dict(version='2.0', generator='SPL knee atlas converter'), scene=0,
               scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=glmeshes,
               accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(binary))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546c67, 2, 28 + len(js) + len(binary)))
        f.write(struct.pack('<II', len(js), 0x4e4f534a)); f.write(js)
        f.write(struct.pack('<II', len(binary), 0x004e4942)); f.write(binary)

with zipfile.ZipFile(sys.argv[1]) as archive:
    files = {int(re.search(r'Model_(\d+)_', name)[1]): name
             for name in archive.namelist() if name.endswith('.vtk')}
    patella, _ = read_vtk(archive.read(files[98]))
    # Mirror the atlas knee to the right side of the viewer. Atlas axes
    # (R,A,S) become scene axes (right-side mirror, superior, anterior).
    orient = lambda p: p[:, [0, 2, 1]] / 10
    patella = orient(patella)
    center = (patella.min(0) + patella.max(0)) / 2
    size = patella.max(0) - patella.min(0)
    meshes, centers = [], {}
    for number, name in NAMES.items():
        points, faces = read_vtk(archive.read(files[number]))
        points = orient(points) - center
        centers[name] = ((points.min(0) + points.max(0)) / 2).tolist()
        # Spatial clustering reduces the segmentation mesh for interactive use.
        _, first, inverse = np.unique(np.round(points / 0.075).astype(int), axis=0,
                                      return_index=True, return_inverse=True)
        points = points[first]
        faces = inverse[faces][:, [0, 2, 1]]  # axis swap reverses winding
        faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])]
        meshes.append((name, points, faces))
    write_glb(meshes, 'assets/knee-spl.glb')
    with open('spl-knee-meta.js', 'w') as f:
        f.write('export const SPL_PATELLA_SIZE = ' + json.dumps(size.tolist()) + ';\n')
        f.write('export const SPL_KNEE_CENTERS = ' + json.dumps(centers) + ';\n')
print('Wrote assets/knee-spl.glb')
