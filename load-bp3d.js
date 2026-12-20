import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Bake node transforms and quantized attributes into scene-space float geometry.
export async function loadBP3D(url) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const records = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const src = o.geometry, a = src.getAttribute('position');
    const p = new Float32Array(a.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).toArray(p, i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    if (src.index) g.setIndex(src.index.clone());
    g.computeVertexNormals(); g.computeBoundingBox();
    records.push({ name: o.name, geometry: g });
  });
  return records;
}
