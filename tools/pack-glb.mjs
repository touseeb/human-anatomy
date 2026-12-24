// Shrinks a model for the web without touching what the app relies on: same meshes, same vertex order (assets/ao/*.occ still fits), float positions.
// Drops hidden texts (extras, except `type`: anatomy-body.js tells muscle from bone by it) and unused texture coordinates, rounds positions to a fine grid, compresses with meshopt.
// node tools/pack-glb.mjs in.glb out.glb [grid = 1/N of the file's own unit, default 256]
import { readdirSync, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
const npx = homedir() + '/.npm/_npx', dir = readdirSync(npx).map(d => `${npx}/${d}/node_modules`).find(d => existsSync(d + '/@gltf-transform/functions')); // put there by: npx @gltf-transform/cli@4
const load = f => import(`${dir}/${f}`);
const { NodeIO } = await load('@gltf-transform/core/dist/index.js'), { ALL_EXTENSIONS, EXTMeshoptCompression, KHRDracoMeshCompression } = await load('@gltf-transform/extensions/dist/index.js');
const { MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer/index.js'), draco = (await load('draco3dgltf/draco3dgltf.js')).default;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const [src, out, grid = 256] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco.createDecoderModule() });
const doc = await io.read(src), root = doc.getRoot(), done = new Set();
for (const list of [root.listNodes(), root.listMeshes(), root.listMaterials(), root.listScenes()]) for (const x of list) { const { type } = x.getExtras(); x.setExtras(type ? { type } : {}); }
let worst = 0, verts = 0;
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  p.setExtras({});
  for (const s of p.listSemantics()) if (/TEXCOORD|TANGENT|COLOR/.test(s)) p.setAttribute(s, null);
  const a = p.getAttribute('POSITION');
  if (done.has(a)) continue;
  done.add(a); verts += a.getCount();
  a.setArray(Float32Array.from(a.getArray(), v => { const r = Math.round(v * grid) / grid; worst = Math.max(worst, Math.abs(r - v)); return r; }));
}
for (const a of root.listAccessors()) if (!a.listParents().some(x => x !== root)) a.dispose();
for (const e of root.listExtensionsUsed()) if (e.extensionName === KHRDracoMeshCompression.EXTENSION_NAME) e.dispose();
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(out, doc);
console.log(`${src} -> ${out}: ${(statSync(src).size / 1e6).toFixed(2)} -> ${(statSync(out).size / 1e6).toFixed(2)} MB, ${verts} vertices, positions moved by at most ${worst.toFixed(5)} units`);
