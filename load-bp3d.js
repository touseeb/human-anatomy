import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/*
 * Baked shading (tools/atlas/bake-ao.mjs): one byte per vertex saying how closed-in it is, attached as the attribute `occ` and darkened here
 * in every standard/physical material. A mesh without the attribute reads 0 = open, so nothing else has to know about it.
 */
const C = THREE.ShaderChunk;
C.uv_pars_vertex += '\n#ifdef STANDARD\n attribute float occ; varying float vOcc;\n#endif';
C.uv_pars_fragment += '\n#ifdef STANDARD\n varying float vOcc;\n#endif';
C.begin_vertex += '\n#ifdef STANDARD\n vOcc = occ;\n#endif';
C.aomap_fragment += `
#ifdef STANDARD
  { vec3 shut = mix(vec3(1.0), vec3(0.42, 0.33, 0.31), vOcc); // grooves keep a little warm light
    reflectedLight.directDiffuse *= mix(vec3(1.0), shut, 0.8); reflectedLight.indirectDiffuse *= shut;
    reflectedLight.directSpecular *= shut.g; reflectedLight.indirectSpecular *= shut.g * shut.g;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularDirect *= shut.g; clearcoatSpecularIndirect *= shut.g * shut.g;
    #endif
  }
#endif`;
const shading = async file => {
  const res = await fetch(`./assets/ao/${file}.occ`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
const twice = f => f().catch(() => new Promise(r => setTimeout(r, 1500)).then(f)); // phones drop a request now and then
// loader.loadAsync(url) with the shading attached; without it the model still loads, only flatter
export async function loadShaded(loader, url) {
  const file = url.match(/([^/]+)\.glb/)[1], model = twice(() => loader.loadAsync(url)), meshes = [];
  model.catch(() => globalThis.trouble?.('Some of the 3D parts could not load. Check your internet connection and try again.'));
  const [gltf, b] = await Promise.all([model, twice(() => shading(file)).catch(e => e)]);
  gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o.geometry); });
  const n = b instanceof Error ? 0 : new Uint32Array(b, 0, 1)[0], counts = n && new Uint32Array(b, 4, n);
  if (n !== meshes.length || meshes.some((g, i) => g.attributes.position.count !== counts[i])) return console.warn(`shading of ${file}:`, b.message ?? 'does not fit the model, run bake-ao.mjs again'), gltf;
  let at = 4 + 4 * n;
  meshes.forEach((g, i) => { g.setAttribute('occ', new THREE.BufferAttribute(new Uint8Array(b, at, counts[i]), 1, true)); at += counts[i]; });
  return gltf;
}
// Shading for a geometry rebuilt from `src`: `f` = the copied positions before welding, `g` = the welded result
export function carryOcc(src, f, g) {
  if (!src.attributes.occ) return g;
  const at = new Map(), key = (a, i) => a[i * 3] + ',' + a[i * 3 + 1] + ',' + a[i * 3 + 2], p = g.attributes.position;
  for (let i = 0; i < f.length / 3; i++) at.set(key(f, i), src.attributes.occ.array[i]);
  g.setAttribute('occ', new THREE.BufferAttribute(Uint8Array.from({ length: p.count }, (_, i) => at.get(key(p.array, i)) ?? 0), 1, true));
  return g;
}

// World-space float copy of a mesh's geometry (the files store quantized positions and no normals).
export function bake(mesh) {
  mesh.updateWorldMatrix(true, false);
  const a = mesh.geometry.getAttribute('position'), p = new Float32Array(a.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld).toArray(p, i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
  if (mesh.geometry.attributes.occ) g.setAttribute('occ', mesh.geometry.attributes.occ);
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}

// All meshes of a file (or only those whose name matches `keep`) as { name, geometry } in scene cm.
export async function loadBP3D(url, keep = /./) {
  const gltf = await loadShaded(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), url);
  const records = [];
  gltf.scene.traverse(o => { if (o.isMesh && keep.test(o.name)) records.push({ name: o.name, geometry: bake(o) }); });
  return records;
}
