Rebuild assets/vessels.glb (needs the dev server on :5174 and a temporary `window.__dbg = { ctRoot, bodyRoot, THREE }` in main.js):
1. Download partof_BP3D_4.0_obj_99.zip from https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/ , unzip into ./bp3d/, build bp3d/index.json (name + bounds from each OBJ header).
2. node dump.mjs scene_pts.json   (surface samples of our bones + CT vessels)
3. python3 fit.py                 (ICP per region → fits.json)
4. python3 export.py              (select by name table, blend fits, weld → vessels_raw.glb)
5. npx @gltf-transform/cli simplify vessels_raw.glb vs.glb --ratio 0.5 --error 0.002 && npx @gltf-transform/cli meshopt vs.glb vessels.glb --level high

## Extras (discs, eye placement)
`python3 export_extras.py` from the same scratch dir (needs `bp3d/` and `fits.json` from the vessel build), then `npx @gltf-transform/cli@4 meshopt extras_raw.glb ../../assets/extras.glb`.
