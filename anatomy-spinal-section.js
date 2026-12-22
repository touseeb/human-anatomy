import * as THREE from 'three';

// Transverse slice of the real cord with that level's roots (the `section|…` meshes of brain-inside.glb): dorsal up, faces the cord view.
export function createSpinalSection(records, center, k = 2) {
  const group = new THREE.Group(), meshes = [], anchors = {};
  group.position.copy(center);
  group.lookAt(center.clone().add(new THREE.Vector3(0.85, 0.05, 0.52)));
  group.scale.setScalar(k); // the mesh is ×3.5 already
  group.updateMatrixWorld(true);
  // id → [colour, side of the label, where on the part]
  const LOOK = {
    'cord-white-matter': [0xe9d9bb, -1, [-2, 1]], 'cord-grey-matter': [0x9a6454, -1, [-1, -0.5]], 'cord-central-canal': [0x69b9d3, 1, [0, 0]],
    'cord-dorsal-root': [0xd5a343, 1, [4, 0]], 'cord-ventral-root': [0xc98f2e, 1, [4, -2]], 'cord-dorsal-ganglion': [0xd19a4b, -1, [-6, -1.5]],
  };
  for (const { name, geometry } of records) {
    if (!name.startsWith('section|')) continue;
    const id = name.slice(8), [color, side, [u, v]] = LOOK[id];
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }));
    mesh.userData.id = id;
    group.add(mesh); meshes.push(mesh);
    const p = geometry.attributes.position, q = new THREE.Vector3(), best = new THREE.Vector3();
    let d = Infinity;
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      const e = (q.x - u) ** 2 + (q.y - v) ** 2 - q.z * 0.1; // on the front face
      if (e < d) { d = e; best.copy(q); }
    }
    anchors[id] = [{ pos: group.localToWorld(best), left: side < 0, levels: [3] }];
  }
  const notes = [{ text: `Spinal cord · slice of the 3D model at a neck segment, magnified ×${+(3.5 * k).toFixed(1)} · roots pressed flat`, pos: center.clone().add(new THREE.Vector3(0, 3.25 * k, 0)), levels: [3], cls: 'cap' }];
  return { group, meshes, anchors, notes };
}
