# Adding a new organ — read this first (saves re-reading the code)

Project: NCERT Class 11 3D anatomy viewer. Three.js from CDN, **1 unit = 1 cm**, 170 cm body.
Edit only this folder. Never edit `human anatomy antigravity` (user's experiments; copy from it if asked).
Preview: `preview_start {name:"heart"}` runs `serve.py` (port 5173, sends `Cache-Control: no-cache`, so a plain reload picks up edited modules).

## File map
| File | Role |
|---|---|
| `index.html` | Header bar, zoom crumbs (Body/Heart/Inside), tools row, info card (`#c-*` ids) |
| `style.css` | UI + label colours `.k-<kind>` (kind lower-cased, spaces→`-`) |
| `main.js` | Scene (Neutral tone mapping: ACES turned tissue reds pink; RoomEnvironment 0.8 + warm key/hemi lights; radial-vignette canvas backdrop matching the phone loader; soft contact-shadow plane under the feet), camera fly-to (`flyTo(target, dist, dir, dur=0.9)`, a controls drag cancels it), labels, selection + info card, raycast, zoom levels, render loop. Phone intro: text+bar loader, then a 3.6 s 3D dive from a wide 3/4 body view into the heart (skipped under reduced motion; desktop removes the intro) |
| `menu.js` | Organ menu (`#menu`): Organ ▾ → organs (+Body) → structures grouped by `kind` → preview (path, specs, function, linked parts, Show in 3D). Built from `ALL` + `ORGANS`, so a new organ only needs an entry in `NAMES` (menu.js). Hover on desktop; on touch/narrow it steps Organs → Structures → Preview |
| `tour.js` | First-visit tutorial (6 steps, `STEPS` array: optional `el` selector gets a spotlight ring). Shown once (`localStorage` `anatomy-tour-done`), replay with the header `?` button (`#help`). Add a step by adding an entry |
| `anatomy-eyes.js`, `eyes-data.js` | Eyes in the fitted head and a ×8 schematic cutaway. Loads `assets/eyes-bp3d.glb`; source sclera, cornea, iris, lens, choroid, vitreous and lacrimal glands. Retina, optic nerve, pupil and light rays are schematic. Near focus changes lens shape. |
| `heart-data.js` | `STRUCTURES[]` content (card text) for every tappable structure |
| `anatomy-body.js` | Loads `assets/body.glb` (skeleton+muscle, metres→×100) and `assets/ct_body.glb` (CT organs). Fits CT onto skeleton with a least-squares affine (`ctRoot.matrix`, may shear: never reparent/`attach` CT meshes) |
| `anatomy-heart.js` | Heart module: real `assets/heart_organui.glb` ×5.4 (GLB materials run through `grain()` from realism.js), `HEART_SCALE` 0.91, BodyParts3D valve leaflets and papillary muscles with animated pivots, procedural chordae/nodes/vessels, `updateCycle`, `setDisplayState` |
| `geom-helpers.js` | `buildParametricSurface`, `buildCutawayChamber`, `buildTaperedTube(pts, radiusFn, tubSegs, radSegs)`, `v3` |
| `lungs-data.js` | `LUNG_STRUCTURES[]` (same schema + optional `dist` fly distance; no anchors, they are computed) |
| `anatomy-lungs.js` | Lungs module: `build(ctRoot, bodyRoot)` (called from body's `onAligned`), bakes CT lobes to world geometry, bronchial tree, vessels, pleura, diaphragm, larynx, breathing, air flow |
| `anatomy-upper-airway.js` | Nostrils, nasal chamber, pharynx, glottis + vocal cords (open on inspiration), nose→trachea air paths, larynx cut plane at level 4 |
| `anatomy-resp-control.js` | Medulla rhythm centre, pons pneumotaxic centre, chemosensitive area, carotid/aortic bodies, phrenic nerves + pulse, rib cage + intercostals moved by one shear matrix |
| `lung-graphs.js` | 2D canvas: live spirogram (NCERT volumes) + O₂ dissociation curve (Hill equation, self-check assert) |
| `anatomy-alveoli.js` | Magnified alveolus inset at `INSET_CENTER` (60,-2,0) + diffusion-membrane slab, O₂/CO₂ particles, RBCs, text `notes` |
| `brain-data.js` | `BRAIN_STRUCTURES[]`: organ ids (levels 0–3), neuron ids (level 4), reflex ids (level 5) |
| `anatomy-brain.js` | Procedural brain (SDF hemispheres + Perlin gyri, fitted inside the skull), meninges cut back in steps (`clipIntersection`), cerebellum folia + arbor vitae, brainstem, deep forebrain parts, mid-sagittal caps, spinal cord on the CT centreline, 31 spinal nerve pairs from the vertebral foramina, label-only cranium/vertebrae. Exposes `zCanal(y)` |
| `anatomy-neuron.js` | Magnified neuron inset at `NEURON_CENTER` (-75,4,0): myelinated multipolar neuron + saltatory ring, non-myelinated fibre (±, Na⁺/K⁺), chemical vs electrical synapse, 3 neuron types. `update()` returns the phase text |
| `anatomy-reflex.js` | Knee-jerk arc on the right leg: hammer, patellar ligament, spindle, afferent/efferent paths, cord cross-section inset, real quadriceps as effector, lower leg kicked by per-mesh matrices |
| `kidney-data.js` | `KIDNEY_STRUCTURES[]` (51 cards). `card: true` = no mesh of its own (label/text only, skipped by the mesh self-check); `levels: []` = text card reached via Related links or the Condition menu |
| `anatomy-kidney.js` | Kidney module: bakes real CT kidneys/adrenals/bladder (hidden in anatomy-body.js, rebuilt here), aorta/IVC rebuilt as tubes from CT slice centroids (y −9…−27), renal artery/vein to the hilum (kidney vertex nearest the great vessel), ureters, urethra stub, bladder fill/void cycle (22 s + 5 s), ureter urine drops, stones. Merges the two insets' parts/anchors/notes; exposes `targetsAt[level]` |
| `anatomy-kidney-inset.js` | Level 2: sectioned LEFT kidney at `KIDNEY_INSET` (62,−34,0), ×2.5, built from extruded bean outlines (cortex, capsule ring, sinus, 7 pyramids, columns, calyces, pelvis, ureter, interlobar vessels), urine/blood particles |
| `anatomy-nephron.js` | Level 3: nephron inset at `NEPHRON_C` (−72,−48,0): juxtamedullary nephron (left) + cortical nephron (right, mirrored ×0.5 about the shared collecting duct), glomerulus, JGA, peritubular helix, vasa recta, osmolarity gradient, filtration/reabsorption/secretion particles |
| `bones-data.js` | `BONE_STRUCTURES[]` (65 cards): skeleton regions/bones (level 1), joint types (level 2), muscle fibre + sarcomere parts (level 3), muscle/joint/bone disorders as text cards. `maxD` = hide the label when the camera is farther than this (small hand/foot/ear bones) |
| `anatomy-bones.js` | Bones module: groups the existing body.glb bone meshes into NCERT structures by name (`boneId`, regex table), no new bone geometry. Labels on the patient's right side, joint markers (level 2, pulsing spheres found from bone landmarks), Regions colouring (axial ivory / appendicular blue), hosts the muscle inset |
| `anatomy-muscle.js` | Level 3 inset at `MUSCLE_C` (−80,−100,0): cut-open muscle fibre (sarcolemma, sarcoplasm, banded myofibrils, nuclei) + one sarcomere (Z/M lines, A/I bands, H zone, actin, myosin, 84 instanced heads, Ca²⁺ ions) running a 10 s sliding-filament cycle |
| `endocrine-data.js` | `ENDO_STRUCTURES[]` (39 cards): glands (level 1), islet + α/β cells (level 2), hormone, process and disorder text cards (`card: true`, `levels: []`). `view` = fly-in direction for head glands. Ids avoid brain-data clashes (`hypothalamus-gland`, not `hypothalamus`) |
| `anatomy-endocrine.js` | Endocrine module: real CT thyroid/adrenals/pancreas, pituitary in the real sella turcica (body.glb), procedural hypothalamus, pineal, 4 parathyroids, thymus, testes, ovaries (placed from thyroid/bladder landmarks), TSH/ACTH/FSH-LH particles along CatmullRom paths from the pituitary, islet inset at `ISLET_C` (72,40,0) with insulin/glucagon particles on a 12 s glucose cycle |
| `muscles-data.js` | GENERATED by `python3 gen_muscles.py` (edit the table in that script, not this file): `MUSCLE_STRUCTURES[]` (1 body card + 184 muscle cards + 4 text cards for diaphragm/intercostals) and `MUSCLE_KEYS` (cleaned body.glb mesh name → card id; heads/parts share a card). The script fails if a body.glb muscle mesh has no card |
| `anatomy-muscles.js` | Muscles module: tags every named body.glb muscle mesh with its id, gives each id its own solid material (swapped in at level ≥ 1, ghost material restored otherwise), computes a right-side label anchor + fly distance from the mesh box, Isolate fades all but the selected muscle |
| `digestive-data.js` | `DIGESTIVE_STRUCTURES[]` (44 cards): teeth types + tongue + salivary glands (level 2), tract + glands (level 1), villus parts (level 3), text cards (`card: true`: dental formula, gut wall, peristalsis, enzymes, GI hormones, absorption, 6 disorders). Id `pharynx-digestive` (not `pharynx`, which is in lungs-data) |
| `anatomy-digestive.js` | Digestive module: bakes CT oesophagus, stomach, duodenum, small bowel, colon, liver, gall bladder, pancreas (solid copies over the CT's own ghosts, which stay), real teeth (own copies, originals hidden at level 2), procedural tongue/salivary glands/pharynx/appendix/bile duct from landmarks, food-path bolus (pharynx → oesophagus → stomach → small → large intestine, 32 s loop, `depthTest:false`), villus inset at `VILLUS_C` (-76,40,0) with microvilli, lacteal, capillary loop, goblet cells, nutrient + fat particles |
| `vessels-data.js` | `VESSEL_STRUCTURES[]` (58 cards): 9 CT trunk vessels, head/neck, arm, trunk-branch and leg arteries and veins (level 1), 9 text cards (artery vs vein, capillaries, wall layers, double circulation, portal system, BP, hypertension, CAD, varicose veins). Compact helpers `V(...)` / `T(...)`. Ids clashing with heart/kidney/lungs avoided (`descending-aorta`, `v-ivc`) |
| `realism.js` | Procedural tissue shading, world-space (1 unit = 1 cm), fades out beyond ~60–170 cm from the camera: `fibre(mat, mesh)` muscle fibre bundles along the mesh's long axis + tendon ends; `grain(mat, o)` bump + mottling for bone/organs; `tissue(color, o)` wet organ material (physical, clear coat). Used by the body ghost (`registerMat` opts `fibre` / `grain`), the Muscles organ (one material per mesh) and the `mat` helper of digestive/endocrine/kidney. Bump perturbs only the base normal so the clear coat stays glossy. Every patched material also gets a fake-subsurface rim (`sss` option, emissive, works at any distance). `registerMat` opts `clearcoat` switches to MeshPhysicalMaterial (vessels, cartilage, discs, eyes) |
| `assets/extras.glb` | 23 intervertebral discs + 2 corneas from BodyParts3D (local data, built by `tools/vessels/export_extras.py`, same fit as vessels.glb, no normals: call `computeVertexNormals`). Loaded by `loadExtras()` in anatomy-body.js after body.glb: discs are `bone`+`spine`; corneas are hidden and only place the procedural eyeballs (sphere + canvas iris texture, flagged `bone` so they fade with the skeleton) |
| `anatomy-vessels.js` | Vessels module. Loads `assets/vessels.glb` (≈210 real artery/vein meshes from BodyParts3D, CC BY 4.0, named `group|A or V|FJid`, already fitted to our skeleton and baked in scene cm) and merges them per group id. Keeps the CT trunk vessels (tagged). Procedural tubes only where BodyParts3D has none (axillary a/v bridges, femoral/popliteal/tibial/saphenous veins, fibular artery, palmar/dorsal venous arches, digital arteries, external carotid + facial/temporal/occipital, external jugular), routed along the real neighbouring meshes via principal-axis `centre()`. `build()` returns a Promise (main waits for it: `loadingLeft = 3`). Flow particles along every centreline |
| `assets/heart-vessels-bp3d.glb` | Source IVC, pulmonary veins and arteries, descending aorta and arch branches cropped to the heart view; generated by `tools/bp3d/build_heart.py`. Procedural vessels remain as a fallback. |
| `assets/heart-interior-bp3d.glb` | Real valve leaflets and papillary muscles in heart-local cm, generated by `tools/bp3d/build_heart.py`. The sculpted interior remains as a fallback if loading fails. Leaflet motion uses local pivots; chordae remain procedural. |
| `tools/bp3d/` | `bp3dlib.py` (find/load/place/weld/write_glb: BodyParts3D → scene cm with the vessel skeleton fit) + `build_lungs/digestive/endocrine.py` → `assets/*-bp3d.glb`. Needs the BP3D zip + fits.json in a scratch dir (`BP3D_DIR`) |
| `textures.js` | Procedural canvas textures: `makeTissueTextures`, `makeLungTexture`, `makeValveTexture` (CT meshes have **no UVs**: use vertex colours/colour only) |

## How the heart was built (the pattern to copy)
1. Module `createHumanX(onLoaded)` returns `{ group, parts, layer, ..., update(t,dt), setDisplayState(...) }`.
2. Every mesh registered with `reg(id, mesh, kind)` → `mesh.userData.id`, `parts[id]=[meshes]`, `layer.outer/inner` (raycast targets).
3. Content per structure in a `*-data.js` array, same schema as `STRUCTURES`:
   `{id, name, kind, levels:[0|1|2], anchor:[x,y,z], specs, func, how, points:[...], related:[ids], short?}`.
4. `main.js` makes a `CSS2DObject` label per structure, `select(id)` fills the card, glows `parts[id]`, flies camera.
5. Animation: `updateCycle(t,dt)` (heart 0.8 s cycle, 72 bpm) scales groups; blood flow = instanced RBCs along tube frames.
6. Zoom levels by camera distance `d`: Body (>62) → Organ (23–62) → Inside (<23, cutaway clip plane + inner layer fades in via `nearT`).
7. Self-check `console.assert` in `onAssetLoaded`: each structure has a mesh; every `related` id exists.

## Multi-organ wiring (main.js)
- `ORGANS = { heart, lungs, brain }`: per organ `title`, `crumbs` (zoom-level names), `views` (crumb fly targets), `dist` (select fly distance per level), `tools` (button ids shown).
- `ALL` = every data array tagged with `organ`; `byId`, labels and the self-check run over `ALL`. `partsOf(id)` looks up heart parts then lungs parts.
- `setOrgan(o)` rebuilds crumbs, swaps tools, closes the card. `select()` switches organ automatically.
- Render loop has one branch per organ computing `lv` (level) + fades; each organ module exposes `setDisplayState(...)` and `update(dt, ...)`.
- Organ module contract (lungs is the template): returns `{ group, parts, targets (raycast meshes), anchors {id:{pos, left}}, notes, build?, update, setDisplayState }`. Each id must own its material (glow uses `material.emissive`).
- Lungs levels: 0 Body (d>110) · 1 Lungs (50–110) · 2 Airways (<50, lobes fade via `airT`, heart goes see-through) · 3 Alveoli (target within 25 cm of inset) · 4 Nose & throat (target y > 11 and d < 60; head fades via `headT`).
- Brain levels: 0 Body · 1 Brain (target y > 18, d < 110) · 2 Inside (d < 34, mid-sagittal) · 3 Spinal cord (d < 120) · 4 Neuron (target within 30 cm of `NEURON_CENTER`) · 5 Reflex arc (target x < −7, y −105…−36, d < 190). Brain raycast uses only the module for the current level (`[brain×4, neuron, reflex][level]`); non-`effector` hits beat the see-through quadriceps. 'Impulses' tool (`signal`) pauses neuron + reflex animation.
- Kidney levels: 0 Body (d>110) · 1 Kidneys + urinary tract (skeleton ghosted) · 2 Inside (target within 24 cm of `KIDNEY_INSET`) · 3 Nephron (target within 38 cm of `NEPHRON_C`). Raycast uses `kidney.targetsAt[level]`; the see-through Bowman's capsule yields to the glomerulus inside it. Tools: `urine` (pause all kidney animation), `kcond` select (healthy / renal-calculi / glomerulonephritis → `kidney.setCondition('calculi'|'glomerulonephritis')`). Other disorders (uraemia, haemodialysis, transplant) are text-only cards.
- Bones levels (set by a mode, not only distance): 0 Body (d>190, muscle ghosted over the skeleton) · 1 Skeleton · 2 Joints (`jointsOn`, set by the Joints crumb via `ORGANS.bone.onCrumb` or by selecting a joint card; bones ghost, markers show) · 3 Muscle (target within 45 cm of `MUSCLE_C`). Tools: `regions` (colour axial vs appendicular), `contract` (pause the sliding-filament cycle). Raycast uses `bones.targetsAt[level]`; at level 0 any bone tap selects `skeleton`.
- Data extras: `levels: []` = no label (disorders, opened from the Condition menu); `view: [x,y,z]` = fly-in direction for that card.
- Body fades: `bodyCtrl.setOpacityFactor(t, thoraxT, headT)`; meshes get `thorax` (ribs, sternum, intercostals) or `head` (centre y > 13 near midline) flags in anatomy-body.js.
- Disorders: `lungs.setCondition(id)` swaps meshes (asthma tree, emphysema/fibrosis inset meshes), lobe colour sets and breathing amplitude (`AMP`).
- `bodyCtrl.setOpacityFactor(t, thoraxT, headT, spineT)`: ribs/sternum use `thoraxT`, head meshes `headT`, vertebrae `spineT` (only when passed).

## Gotchas
- Mobile perf (main.js): `COARSE` (pointer: coarse) = no MSAA + pixel ratio ≤1.5; the render loop steps the ratio down when 90 frames average >30 ms. Labels set `obj.visible` so CSS2DRenderer skips (and never attaches) the ~550 hidden ones: keep that when adding label code. Coarse pointers also drop `backdrop-filter` (style.css).
- `bodyCtrl.setOpacityFactor(farT)` hides the whole body group below ~48 cm and fades CT organs. Organs you want visible when zoomed must be pulled out of `managed` (own materials/visibility).
- Heart is at world origin, scaled 0.91; heart label anchors are heart-local. Other organs: use world coords, or add labels as children of the mesh.
- Body placed at `(-2.2,-131.05,-1.5)`, scale 100. Crown ≈ +45.5, soles ≈ -124.5. Patient's left = +x.
- Quantized GLB attributes: never `applyMatrix4` on them; copy to Float32 first (`bake()` in anatomy-lungs.js), then `mergeVertices` + `computeVertexNormals`.
- `BufferGeometry.translate()` recomputes `geometry.boundingBox` in place: clone the box first if you still need it.
- Three's Raycaster ignores `visible`: main.js checks visibility up the parent chain (`shown()`).
- Always serve with `serve.py` (no-cache). Plain `python -m http.server` lets the browser keep stale ES modules.
- Raycasting ignores clipping planes: lung hits pass through `unclipped(h)` in main.js; use the same filter for any cutaway.
- Label anchors: check a screenshot for overlaps (lobe anchors are hand-tuned: front surface, or lateral lower third for the lower lobes).
- CT lung/trachea meshes are hidden in anatomy-body.js; anatomy-lungs.js rebuilds them as selectable structures.
- CT is ~2 cm off around the head: place head/neck parts from body.glb landmarks (nasal cartilages, cricoid), not CT.
- Moving body.glb bones: never move single ribs (the one-mesh-per-side intercostals tear). `attach()` them to one group and set one matrix (`bodyInv · W · bodyW`) per frame, see anatomy-resp-control.js. Those meshes keep body materials, so they are label-only (not raycast targets).
- `reg(id, mesh, null)` registers a mesh that already has a parent (e.g. a pivot).
- CT mesh names (ct_body.glb): `lung_upper_lobe_left/right`, `lung_middle_lobe_right`, `lung_lower_lobe_left/right`, `trachea`, `liver`, `stomach`, `kidney_*`, `spleen`, `pancreas`, `esophagus`, `colon`, `small_bowel`, `brain`, vessels (`aorta`, `inferior_vena_cava`, …). Quantized+meshopt: positions come out in metres after GLTFLoader.
- body.glb (Z-Anatomy) has: `Diaphragm`, intercostal muscles, `Thyroid cartilage`, `Cricoid cartilage`, `Hyoid bone`, nasal cartilages/bones.
- Vertex colours are linear: convert sRGB picks with `linear()` (anatomy-brain.js) or they look washed out.
- Stepped cutaways use `clipIntersection = true` (a box corner removed); `unclipped(h)` in main.js handles both modes.
- CT `spinal_cord` runs past L3 (different patient): cord end is hard-coded `conusY = -22` (L1/L2).
- Brain self-check: sampled cortex points raycast to the skull, assert ≤ 4 % poke through.
- Animating body.glb meshes (reflex kick): store `matrix`, parent world and its inverse at build, set `matrixAutoUpdate = false` and `matrix = parentInv · R · parentW · m0`; restore when leaving the level.
- Wide insets on phones: a view's `dist` can be a getter on `camera.aspect` (neuron view) when the level does not depend on camera distance.
- Alveoli (~0.02 cm) cannot be 1:1: show a clearly labelled **magnified** inset.

- Kidney anchors are arrays per id (`[{pos, left, levels}]`, like the brain) because renal artery/vein/ureter/hilum appear at two levels.
- `buildTaperedTube` takes arrays or Vector3 (spread), but a CatmullRom through two identical consecutive points gives NaN: drop duplicates when joining paths.
- The tab throttles `requestAnimationFrame` when hidden: camera flights only advance while the Browser pane is shown (take a screenshot to wake it when testing).
- Insets are far from the body (x ±60–75): gate their visibility by level (`setDisplayState`) so they don't clutter other views.

- `bodyCtrl.setOpacityFactor(t, thoraxT, headT, spineT, {bone, muscle})`: the 5th argument fades skeleton and muscle independently (bones then ignore their ghosted base opacity and are 0.85 solid). Meshes carry `bone` / `muscle` flags from anatomy-body.js.
- GLTFLoader turns mesh names' spaces into `_` and drops `.`, so Z-Anatomy names arrive as `Fifth_rib001`: `clean()` in anatomy-bones.js undoes that. Test name mapping against the raw GLB JSON, not the loaded scene.
- Port 5173 may be held by another project (`graphico claude`): `.claude/launch.json` also has `anatomy-5174` (serve.py on 5174; the preview tool reports 5175 but the server is on 5174, so `navigate` to http://localhost:5174/).

- Endocrine levels: 0 Body (d>190) · 1 Glands (body + skeleton ghosted, skull ghosted to show head glands) · 2 Islet inset (target within 40 cm of `ISLET_C`). Raycast uses `endo.targetsAt[level]`; level-0 tap selects `endocrine-system`. Tool: `hormone` (pauses flow + islet cycle). Label `maxD` hides the small head glands in the whole-body view (set in `addEndoLabels`).
- Landmark lookup: a named body.glb node can be a group with no geometry (`Sella_turcica` is): traverse to its first mesh, and call `bodyRoot.updateWorldMatrix(true, true)` before `Box3.setFromObject`.
- Cards with `kind: 'Disorder'` only open the lung/kidney condition views for those organs (guarded by `s.organ` in `select()`); other organs' disorders are text cards.

- Muscles levels: 0 Body (d>190, muscles ghosted as in every other organ) · 1 Muscles (all solid, skeleton ghosted). Crumbs Head & neck / Trunk / Arm / Leg are camera shortcuts, not levels. Raycast uses `muscles.targets` (skips claimed meshes: the lungs module owns the diaphragm and external/internal intercostals; those only have text cards). Tool: `isolate`. Labels: ~19 `major` muscles show from far, the rest only within 42 cm (`maxD` in `addMuscleLabels`).
- Muscle mesh names: Z-Anatomy duplicates carry `.001`-style suffixes and L/R are separate meshes; `clean()` in anatomy-muscles.js and `norm()` in gen_muscles.py must stay identical.

- Digestive levels: 0 Body (d>190) · 1 Tract (body hidden, skeleton 0.3) · 2 Mouth (target y>14, d<60; face/skull ghosted) · 3 Villus (target within 40 cm of `VILLUS_C`). Raycast uses `digestive.targetsAt[level]`; level-0 tap selects `digestive-system`. Tool: `food` (pauses bolus + villus particles). `ORGANS.digestive.views[2].target` is set after build from the teeth.
- The bones module already tags every tooth mesh `userData.id = 'facial-bones'`: never retag, draw copies (`new Mesh(o.geometry, mat)` with `matrix = o.matrixWorld`, `matrixAutoUpdate=false`) and hide the original while the Mouth level is open.
- CT organs rebuilt by a module do not need hiding in anatomy-body.js if the module's copy is only visible for its own organ: the body's faint ghost stays under it.

- Vessels levels: 0 Body (d>250, vessels ghosted) · 1 Vessels (all solid via `setOpacityFactor(..., {vessel: 0.95})`, skeleton 0.3, heart visible as the source). Crumbs Head & neck / Arm / Trunk / Leg are camera shortcuts. Raycast uses `vessels.targets` (CT meshes + tubes). Tool: `vflow`. `bodyCtrl.register(mesh, opts)` adds a managed mesh to the body's fade list; `opts.vessel` opts it into `layers.vessel`.
- Flow direction is fixed at build time by distance to `HEART` (arteries start nearest it, veins end nearest it). Labels: one per id, first wins (CT anchors, then mesh groups, then `force` from procedural tubes).
- `assets/vessels.glb` is regenerated by `tools/vessels/` (see its README; paths inside are scratch-relative) (ICP fit of BodyParts3D bones to body.glb bones per region: leg R/L, arm R/L, head, trunk; vertex blend across joints by BodyParts3D z/x; selection regex table maps names → card ids; mirror right-only veins to the left; gltf-transform simplify 0.5 + meshopt). If you ever need more vessels, re-export with that table. BodyParts3D has no femoral/popliteal/saphenous veins, axillary or external carotid: those stay procedural.
- Credit lines live in `assets/CREDITS.txt`.
- CT vessels end near y −44 (iliacs), x ±7/−12 (subclavians); that is where the leg and arm extensions start.

## Checklist for a new organ
1. Reuse real mesh (CT/body GLB) before sculpting. Check names/vertex counts/UVs first.
2. New `anatomy-<organ>.js` + `<organ>-data.js` (NCERT wording + real measurements in `specs`).
3. Add the organ to `NAMES` in `menu.js` (menu name + chapter), then wire into `main.js`: merge into `byId`/labels/`parts`/raycast targets; make zoom levels + select distances per organ.
4. Add `.k-<kind>` colours in `style.css`.
5. Verify in preview: console clean, click every structure at every level, screenshot each level.
6. Update this guide (file map + gotchas).

## Organs done (full roadmap: ORGAN_LIST.md)
- Heart (`anatomy-heart.js`) — BodyParts3D valve leaflets and papillary muscles, animated valve pivots, procedural chordae and conduction system. Source coordinates match the existing heart mesh. Adjacent vessels are loaded from `assets/heart-vessels-bp3d.glb` with clipped boundaries; coronary arteries, papillary muscles and chordae have selectable cards.
- Lungs (`anatomy-lungs.js`, `anatomy-alveoli.js`, `lungs-data.js`): 5 real CT lobes, larynx (real cartilages) + epiglottis, trachea with 18 C-rings, primary/secondary/tertiary bronchi + bronchioles (tree grown toward lobe vertices, Murray's law radii), pulmonary artery/vein branches, pleura, real diaphragm (tendon coloured), breathing 12/min (I:E ≈ 1:2), air-flow particles, magnified alveolus + diffusion membrane with O₂/CO₂ and RBCs.
- Lungs extras: nostrils → nasal chamber → pharynx → glottis (cords open on inspiration; larynx cut open at level 4), ribs/sternum/intercostals lift on inspiration, brain-stem centres + chemoreceptors + phrenic nerve pulse, Graphs panel (spirogram, O₂ curve), Condition menu (asthma, emphysema, occupational fibrosis).
- Not built yet: bronchopulmonary segment colouring, forced breathing / exercise mode.
- Brain & spinal cord (`anatomy-brain.js`, `anatomy-neuron.js`, `anatomy-reflex.js`, `brain-data.js`): fitted source brain surfaces, schematic cord section and roots, neuron inset with impulse/synapse animations, knee-jerk reflex arc with leg kick. Not built: sulci named individually, cranial nerves, ventricles in 3D (only on the sagittal cut), and a dedicated ear view. The eye has its own viewer.
- Kidneys & urinary system (`anatomy-kidney*.js`, `anatomy-nephron.js`, `kidney-data.js`): real CT kidneys/adrenals/bladder, renal vessels, ureters, urethra, micturition cycle, sectioned kidney (cortex, medulla/pyramids, columns, calyces, pelvis), nephron with filtration/reabsorption/secretion + counter-current gradient, 51 NCERT cards (ADH, RAAS, ANF, micturition, disorders), stones + glomerulonephritis views. Not built: haemodialysis machine view, male/female urethra length, arcuate/interlobular arteries, 3D (non-section) kidney interior.
- Endocrine (`anatomy-endocrine.js`, `endocrine-data.js`): all NCERT glands in place (hypothalamus, anterior/posterior pituitary, pineal, thyroid, 4 parathyroids, thymus, adrenals, pancreas, testes, ovaries), hormone-flow tool, islet of Langerhans inset with insulin/glucagon cycle, 39 cards (hormones, receptor action, feedback loop, 9 disorders). Not built: adrenal cortex/medulla section, thyroid follicle, male/female body switch for gonads, ADH/oxytocin target animation, individual hormone-to-receptor animation.
- Muscular system (`anatomy-muscles.js`, `muscles-data.js`): all 221 named muscle meshes of the real body.glb grouped into 184 tappable muscles (both sides), each with region, action and a card; Isolate tool; region shortcuts. Not built: origin/insertion/nerve supply per muscle, muscle-by-muscle movement animation, superficial/deep layer peeling.
- Digestive system (`anatomy-digestive.js`, `digestive-data.js`): real CT tract + glands, real teeth, tongue, salivary glands, food-path animation, intestinal villus inset with absorption, 44 NCERT cards. Not built: stomach rugae/gastric gland section, liver lobule, peristalsis wave in the wall, bile/pancreatic enzyme animation, 4-layer gut wall 3D.
- Blood vessels (`anatomy-vessels.js`, `vessels-data.js`): real BodyParts3D meshes (~210, with branches) + procedural gap fillers, 58 NCERT cards. Not built: capillary beds, coronary/pulmonary/renal vessels (heart, lungs, kidney organs), intercostal arteries, facial veins, lymphatics.
- Bones, joints & muscle (`anatomy-bones.js`, `anatomy-muscle.js`, `bones-data.js`): all 206 NCERT bones as tappable groups on the real Z-Anatomy skeleton (ribs split true/false/floating, cartilage blue-white), Regions colouring, SPL MRI-derived right knee cartilage, menisci and ligaments, schematic surfaces for other joint types, fascicle and muscle fibre cutaways and animated sarcomere (sliding filament, Ca²⁺, cross bridges), 65 cards incl. muscle types, red/white fibres, disorders. Not built: bones moving at the joints, amoeboid/ciliary movement animation, joint markers on both sides.

## Organ upgrade status
Kidneys load fitted BodyParts3D urinary meshes and use a source-derived coronal outline. Brain loads fitted BodyParts3D cortex, cerebellum, brainstem and hippocampi. The cord follows the spinal canal and includes rootlets and a selectable schematic transverse section. The right knee uses fitted, mirrored SPL MRI-derived tissues. Other joint surfaces remain schematic. The muscle inset includes connective-tissue coverings, sarcoplasmic reticulum, T-tubules, mitochondria, double-helix actin, myosin heads, troponin and tropomyosin. The spinal section, rootlets and muscle and nephron microstructures are procedural approximations. The glomerulus uses branching capillary loops. Brain, cord, knee, nephron, muscle and digestive views were checked in the preview.

The knee atlas is built with `python3 tools/spl-knee/build.py /path/to/knee-2016-09.zip`. Source and license details are in `assets/CREDITS.txt` and `assets/SPL-KNEE-LICENSE.txt`.
