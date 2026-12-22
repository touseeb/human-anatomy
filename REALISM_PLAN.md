# Realism plan: make every part real in shape, size, place and look

Written 2026-12-22 for a cheaper model to build. Read `ORGAN_GUIDE.md` and `PLAYBOOK.md` first. Nothing here is built yet.

## 0. Rules for the builder

1. Do **one step at a time, in order**. Finish its "Done when" list before starting the next step.
2. Work only in `~/Desktop/human anatomy`. Never the antigravity folder.
3. **Ask the user before**: downloading (section 3 lists every file), committing, pushing, deploying, deleting an asset.
4. The user has uncommitted Reproductive work (`git status`). Never `git checkout`, `reset`, `stash` or `clean` it away.
5. Every id in a `*-data.js` file must keep at least one mesh in `parts[id]`, with its own material, clickable, and a label. No `console.assert` may fire.
6. Every in-body mesh comes from the **one-body source** (section 1). Never nudge an organ by eye to make it look right. If it does not fit, the source or the matrix is wrong.
7. No CC BY-NC data. **Do not use Z-Anatomy's inner ear (cochlea etc.)**, it is reported as non-commercial.
8. After each step: run the checker (step 1), take screenshots at 1280×800 and 375×812, then update `ORGAN_GUIDE.md`, `ORGAN_LIST.md`, `assets/CREDITS.txt` and bump `?v=` in `index.html`.
9. If a step fails twice, stop and report what you saw. Do not invent a workaround.

| Model | Steps |
|---|---|
| Sonnet | 1, 2, 4, 5, 6, 7, 9, 10 |
| Opus, or Sonnet at high effort | 3 (lazy loading), 8 (shader and shading bake) |
| Haiku | only bulk reading, never building |

## 1. The main problem and the main fix

The app mixes **several different people**: skeleton and muscles from one man (Z-Anatomy), lungs/bladder/thyroid from a CT patient stretched to fit, female organs from a third person, plus hand-drawn shapes. That is why things overlap or float.

**Fix:** Z-Anatomy also publishes the organs of the *same man as the skeleton*. They land in the right place with the matrix `anatomy-body.js` already uses, with no fitting:

```
x' = 100x − 2.2     y' = 100y − 131.05     z' = 100z − 1.5      (metres → scene cm)
```

**Tested 2026-12-22** in a temporary browser copy: `ct_body.glb` was replaced by a file with the *same mesh names* but Z-Anatomy shapes. No organ module was changed and there were no errors.

| Check | Now | After the swap |
|---|---|---|
| Left ventricle inside left lung | 46% | 0% |
| Stomach inside left lung | 10% | 0% |
| Thymus inside left lung | 19% | 0% |
| Small bowel inside bladder | 28% | 1% |
| Left kidney inside colon | 7% | 0% |
| Thyroid off its true place | 6.0 cm | 0 cm |
| Bladder off its true place | 5.1 cm | 0.4 cm |
| Left kidney off its true place | 2.4 cm | 0.1 cm |
| Prostate to bladder gap | 3.7 cm | 0.4 cm |

Still wrong after the swap (fixed in step 4): thymus 2 to 3 cm too high, ureter–bladder gap 1.1 cm.

## 2. True sizes and places (use these as targets)

Centre and size in scene cm, measured from Z-Anatomy. x+ = patient's left, y+ = up, z+ = front, midline x = −2.2.

| Structure | Centre x, y, z | Size x × y × z |
|---|---|---|
| Thyroid | −2.2, 16.1, 0.1 | 4.9 × 3.4 × 4.2 |
| Trachea (without bronchi) | −2.2, 9.7, −1.7 | 2.7 × 10.5 × 3.9 |
| Left upper / lower lobe | 4.4, 1.5, 0.1 / 5.2, −4.7, −0.7 | 11.4×21.1×17.1 / 11.1×19.3×18.2 |
| Right upper / middle / lower lobe | −8.5, 5.0, −0.9 / −8.7, −4.3, 1.2 / −8.9, −5.0, −1.0 | 11.0×13.7×15.6 / 11.8×10.4×15.0 / 12.8×18.0×17.6 |
| Oesophagus | −1.7, 2.4, −2.3 | 2.7 × 28.1 × 5.2 |
| Liver | −3.4, −13.6, 0.8 | 20.6 × 16.6 × 15.3 |
| Stomach | 1.6, −14.4, 2.1 | 13.4 × 12.5 × 10.5 |
| Gall bladder | −6.7, −17.3, 4.1 | 3.6 × 4.3 × 4.8 |
| Spleen | 6.3, −14.9, −1.9 | 5.8 × 7.0 × 9.5 |
| Pancreas | −0.8, −19.4, 0.7 | 11.8 × 7.4 × 5.3 |
| Duodenum | −3.9, −21.6, 1.7 | 9.8 × 9.8 × 5.2 |
| Left / right kidney | 4.0, −19.8, −3.3 / −8.1, −21.7, −2.5 | 5.8×10.6×4.1 / 5.7×10.4×4.7 |
| Left / right adrenal | 2.9, −15.0, −4.0 / −6.9, −16.9, −2.4 | 4.8 × 4.4 × 2.0 / 3.2 × 4.2 × 2.7 |
| Thymus (both lobes) | −0.4, 3.1, 3.6 | 5.0 × 6.2 × 3.4 |
| Bladder | −2.2, −45.6, −1.5 | 7.4 × 5.1 × 8.3 |
| Pineal | −2.2, 30.5, −3.8 | 0.6 × 0.7 × 1.1 |
| Pituitary (front / back part) | −2.2, 29.1, 0.2 / −2.2, 29.1, 0.0 | 1.2×1.2×0.8 / 1.2×1.2×0.6 |
| Parathyroids (4) | y 15 to 17, behind the thyroid | 0.2 to 0.4 each |

General rule for anything not listed: read its box from the Z-Anatomy file with the matrix above. Do not guess.

## 3. Downloads to approve (all free)

Put them in `tools/atlas/src/` and add that folder to `.gitignore`. Only the small cut-down GLBs go in `assets/`.

**A. Z-Anatomy, ready as GLB, CC BY-SA 4.0** (`body.glb` already has this licence).
Base: `https://raw.githubusercontent.com/pernelluvsya/atlas-proto/HEAD/`

| File | Size | Used for |
|---|---|---|
| VisceralSystem100.glb | 3.0 MB | all chest, belly and neck organs |
| CardioVascular41.glb | 8.0 MB | all vessels, valves, coronaries |
| LymphoidOrgans100.glb | 0.6 MB | spleen, thymus, tonsils, lymph nodes |
| NervousSystem100.glb | 9.4 MB | nerves, cord, ventricles, dura |
| Joints100.glb | 2.2 MB | ligaments, menisci, discs, capsules |

**B. HuBMAP Human Reference Atlas, CC BY 4.0**, for cut-open detail.
Base: `https://cdn.humanatlas.io/digital-objects/ref-organ/`

| File | Size | Used for |
|---|---|---|
| kidney-male-left/v1.3/assets/3d-vh-m-kidney-l.glb | 1.5 MB | capsule, cortex, columns, pyramids, papillae |
| ureter-male-left/v1.2/assets/3d-vh-m-ureter-l.glb | 0.7 MB | minor and major calyces, renal pelvis |
| urinary-bladder-male/v1.2/assets/3d-vh-m-urinary-bladder.glb | 0.2 MB | trigone, neck, openings |
| prostate-male/v1.2/assets/3d-vh-m-prostate.glb | 4.1 MB | zones, ejaculatory duct |
| uterus-female/v1.2/assets/3d-vh-f-uterus.glb | 1.0 MB | walls, cervix, os |
| fallopian-tube-female-left and -right/v1.2/assets/3d-vh-f-fallopian-tube-l.glb, -r.glb | 0.3 MB each | infundibulum, ampulla, isthmus, fimbriae |
| ovary-female-left and -right/v1.3/assets/3d-vh-f-ovary-l.glb, -r.glb | tiny | ovaries (low detail, smooth them) |
| pelvis-female/v1.3/assets/3d-vh-f-pelvis.glb | 1.6 MB | female pelvis for the female view |
| urinary-bladder-female/v1.2/assets/3d-vh-f-urinary-bladder.glb | 0.8 MB | female bladder |
| mammary-gland-female-left/v1.1/assets/3d-vh-f-mammary-gland-l.glb | 13.7 MB | lobes, ducts, nipple |
| placenta-full-term-female/v1.1/assets/3d-vh-f-placenta-full-term.glb | 4.9 MB | placenta, cord |
| lymph-node-female/v1.4/assets/3d-nih-f-lymph-node.glb | 4.5 MB | lymph node section |
| spleen-male/v1.3/assets/3d-vh-m-spleen.glb | 0.5 MB | detailed spleen surface |
| larynx-male/v1.1/assets/3d-vh-m-larynx.glb, trachea-male/v1.1/assets/3d-vh-m-trachea.glb | 0.3, 1.2 MB | cartilage rings |
| eye-male-left/v1.3/assets/3d-vh-m-eye-l.glb | 27.5 MB | retina, fovea, ciliary body |

**C. Others**

| Source | Licence | Used for |
|---|---|---|
| [NIH 3D 3DPX-002432](https://3d.nih.gov/entries/3DPX-002432) | CC BY | inner ear from MRI |
| [NeuroMorpho.Org](https://neuromorpho.org/useterm.jsp) (one human pyramidal cell, SWC) | CC BY 4.0 | real neuron shape |
| [Visible Human photos](https://www.nlm.nih.gov/research/visible/getting_data.html) | free, NLM terms | reading real tissue colours |
| npm `three-mesh-bvh`, `three-subdivide` | MIT | build tools only, never shipped |

Install the npm tools in `tools/atlas/`, not in the app root. The app stays "no build step".

**Do not use:** HuBMAP `mouth-*` (54 to 104 MB), HuBMAP brain (licence needs checking), Human Organ Atlas (licence not confirmed), Three.js `MeshSSSNodeMaterial` (WebGPU only), live screen-space AO such as `GTAOPass` (the see-through body would cast false shadows and it is slow on phones).

## 4. Steps

### Step 1. Add the checker

Create `tools/check-placement.js` with this code. It was run on the live app on 2026-12-22.

```js
// Paste into the browser console on the running app, then call checkPlacement(SPEC).
window.checkPlacement = async ({ pairs = [], gaps = [], boxes = [] } = {}) => {
  const T = await import('three'), P0 = T.Object3D.prototype, orig = P0.updateMatrixWorld; let scene;
  P0.updateMatrixWorld = function (f) { if (this.isScene) scene = this; return orig.call(this, f); };
  for (let i = 0; i < 100 && !scene; i++) await new Promise(r => setTimeout(r, 50));
  P0.updateMatrixWorld = orig;
  if (!scene) throw Error('no frame drawn: bring the tab to the front');
  const by = {}, v = new T.Vector3();
  scene.traverse(o => { // insets sit more than 22 cm from the midline: skip them
    if (!o.isMesh || !o.userData.id || o.isInstancedMesh) return;
    o.updateWorldMatrix(true, false);
    if (Math.abs(new T.Box3().setFromObject(o).getCenter(v).x + 2.2) > 22) return;
    (by[o.userData.id] ??= []).push(o);
  });
  const mesh = id => { // the biggest mesh of that id
    const o = (by[id] ?? []).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
    if (!o) throw Error('no in-body mesh for ' + id);
    const p = o.geometry.attributes.position, P = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
    return { P, I: o.geometry.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i) };
  };
  // winding number: works on meshes with holes, a ray test does not
  const winding = ({ P, I }, x, y, z) => { let w = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    w += 2 * Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb); }
    return Math.abs(w) / (4 * Math.PI); };
  const out = {};
  for (const [a, b, max] of pairs) { const A = mesh(a), B = mesh(b), st = Math.max(1, Math.floor(A.P.length / 3 / 70)) * 3; let k = 0, m = 0;
    for (let i = 0; i < A.P.length; i += st) { m++; if (winding(B, A.P[i], A.P[i + 1], A.P[i + 2]) > 0.5) k++; }
    const pc = Math.round(100 * k / m); out[a + ' inside ' + b] = pc + '% ' + (pc <= max ? 'OK' : 'FAIL (max ' + max + '%)'); }
  for (const [a, b, max] of gaps) { const s = M => { const o = [], st = Math.max(1, Math.floor(M.P.length / 3 / 1200)) * 3; for (let i = 0; i < M.P.length; i += st) o.push([M.P[i], M.P[i + 1], M.P[i + 2]]); return o; };
    let d = 1e9; const B = s(mesh(b)); for (const p of s(mesh(a))) for (const q of B) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    out[a + ' to ' + b] = d.toFixed(1) + ' cm ' + (d <= max ? 'OK' : 'FAIL (max ' + max + ')'); }
  for (const [id, c, tol] of boxes) { const b = new T.Box3().setFromArray(mesh(id).P), q = b.getCenter(new T.Vector3()), d = q.distanceTo(new T.Vector3(...c));
    out[id] = q.toArray().map(x => x.toFixed(1)) + ' off by ' + d.toFixed(1) + ' cm ' + (d <= tol ? 'OK' : 'FAIL'); }
  return out;
};
window.SPEC = {
  pairs: [['left-ventricle', 'left-upper-lobe', 3], ['left-ventricle', 'left-lower-lobe', 3], ['right-atrium', 'right-middle-lobe', 3], ['thymus', 'left-upper-lobe', 3], ['stomach', 'left-lower-lobe', 3], ['small-intestine', 'bladder', 3], ['left-kidney', 'large-intestine', 3], ['thyroid', 'trachea', 3], ['liver', 'right-lower-lobe', 3], ['rep-uterus', 'large-intestine', 3], ['rep-vagina', 'large-intestine', 3]],
  gaps: [['rep-prostate', 'bladder', 0.5], ['ureter', 'bladder', 0.5], ['oesophagus', 'stomach', 0.3], ['rep-uterus', 'rep-cervix', 0.3], ['rep-cervix', 'rep-vagina', 0.3]],
  boxes: [['thyroid', [-2.2, 16.1, 0.1], 0.5], ['bladder', [-2.2, -45.6, -1.5], 0.5], ['left-kidney', [4, -19.8, -3.3], 0.5], ['right-kidney', [-8.1, -21.7, -2.5], 0.5], ['left-upper-lobe', [4.4, 1.5, 0.1], 1], ['pineal', [-2.2, 30.5, -3.8], 0.3]],
};
```

Limits to know: it checks only the biggest mesh of each id, and samples about 70 points, so ±3% is noise. The moving bladder changes size by about 0.5 cm. Some pairs will FAIL until step 5; that is expected.

**Done when:** it runs without an exception and shows today's failures (thyroid about 6 cm off, left ventricle about 46%). Save that output in `tools/check-baseline.txt`.

### Step 2. The one-file organ swap (biggest gain, do this first)

1. Create `tools/atlas/pull.mjs`. Copy the reader (`collect`) and GLB writer from `tools/bp3d/build_reproductive.mjs`. Same matrix, offset `[0,0,0]`. Merge all matches of one key into **one** mesh named with the key. Exit with an error if any key finds nothing.
2. Use this map (GLB names lose their dots, so `Kidney.l` is `Kidneyl`). Tested, all found:

```js
const MAP = {
  lung_upper_lobe_left: /^Superior_lobe_of_left_lung/, lung_lower_lobe_left: /^Inferior_lobe_of_left_lung/,
  lung_upper_lobe_right: /^Superior_lobe_of_right_lung/, lung_middle_lobe_right: /^Middle_lobe_of_right_lung/, lung_lower_lobe_right: /^Inferior_lobe_of_right_lung/,
  trachea: /^(Trachea$|(Left|Right)_main_bronchus)/,
  kidney_left: /^Kidneyl$/, kidney_right: /^Kidneyr$/, adrenal_gland_left: /^Suprarenal_glandl$/, adrenal_gland_right: /^Suprarenal_glandr$/,
  urinary_bladder: /^Urinary_bladder$/, thyroid_gland: /^Thyroid_gland$/, pancreas: /^Pancreas/, liver: /^Liver/, spleen: /^Spleen$/,
  stomach: /^Stomach$/, duodenum: /^Duodenum/, small_bowel: /^(Jejunum|Ileum)/, colon: /^(Ascending|Transverse|Descending|Sigmoid)_colon/,
  esophagus: /^Oesophagus$/, gallbladder: /^Gallbladder$/,
  aorta: /^(Thoracic_aorta|Abdominal_aorta)/, inferior_vena_cava: /^Inferior_vena_cava/, brachiocephalic_trunk: /^Brachiocephalic_trunk/,
  common_carotid_artery_left: /^Left_common_carotid/, common_carotid_artery_right: /^Right_common_carotid/,
  subclavian_artery_left: /^Left_subclavian_artery/, subclavian_artery_right: /^Right_subclavian_artery/,
  brachiocephalic_vein_left: /^Left_brachiocephalic_vein/, brachiocephalic_vein_right: /^Right_brachiocephalic_vein/,
  iliac_artery_left: /^(Common|External)_iliac_arteryl/, iliac_artery_right: /^(Common|External)_iliac_arteryr/,
  iliac_vena_left: /^(Common|External)_iliac_veinl/, iliac_vena_right: /^(Common|External)_iliac_veinr/,
  portal_vein_and_splenic_vein: /^(Hepatic_portal_vein|Splenic_vein)/,
}; // sources: VisceralSystem100, CardioVascular41, LymphoidOrgans100
```

3. Compress with the meshopt command in `PLAYBOOK.md` section 2 and save as `assets/organs.glb`.
4. In `anatomy-body.js`: load `organs.glb` instead of `ct_body.glb`, call `computeVertexNormals()` on each mesh, and make `alignCTToBody` skip the fit, because the file is already in place:

```js
if (!bodyRoot || !ctRoot) return;
group.updateMatrixWorld(true);
try { onAligned?.(ctRoot, bodyRoot); } catch (e) { console.error('onAligned (organ build) failed:', e); }
```

5. Delete the code this leaves unused in that file (`boneKey`, `boneCenters`, `fitAffine`, the hidden CT bone names). Leave `ct_body.glb` on disk until the user agrees to delete it.

**Done when:** no console errors or asserts; the checker matches the "After the swap" column in section 1; the left lung has a clear notch for the heart; the left kidney sits higher than the right. Open every organ and tab once. Look closely at the brain's spinal cord and the airway tubes: the test did not cover their look.

### Step 3. Load each organ only when it is opened

Now 1,967 meshes and 3.9 million triangles load at start. New detail will not fit on a phone without this.

1. In `main.js`, move each `X.build(...)` + `addXLabels()` pair from the `createHumanBody` callback into `const BUILD = { lungs: () => …, brain: () => …, … }`.
2. Add `ensure(organ)`: runs that build once and remembers the promise. `setOrgan`, `select` and tour steps wait for it. Show the existing loader while waiting.
3. At start build only the body and the open organ. On desktop build the rest one by one when idle. With `COARSE` (phones) build only what is opened.
4. Order matters: `reflex.build` needs `brain.zCanal`, so brain comes first. `vessels.build` registers meshes into `bodyCtrl`. Files fetched inside `createX()` (heart, knee) must move into the build too.
5. The start-up self-check assumes everything is loaded. Run it after `Promise.all` of every `ensure()`, only when the URL has `?check`.

**Done when:** on a 375 px screen the first load fetches under 14 MB (the skeleton alone is 8.2 MB) and draws under 1 million triangles; every organ opens; a related link into an unopened organ works; `?check` prints no asserts.

### Step 4. One organ, one mesh (remove the duplicates)

Each organ exists once. Other viewers reuse the same geometry with their own material. Extend `pull.mjs` where a mesh is missing.

| Organ | Remove | Keep |
|---|---|---|
| Testes, epididymis | drawn ones in `anatomy-endocrine.js` | Z-Anatomy, from the reproductive file |
| Ovaries | drawn blobs in endocrine | HuBMAP ovaries (step 5 position) |
| Parathyroids | drawn, 0.6 to 0.8 cm | Z-Anatomy, 4 meshes |
| Thymus | current, 2 to 3 cm too high | Z-Anatomy `*_lobe_of_thymus` |
| Pineal | current, 2× too big, 2.3 cm too far back | Z-Anatomy `Pineal_gland` |
| Pituitary, hypothalamus | two versions each | Z-Anatomy `Adenohypophysis`, `Neurohypophysis`, `Hypothalamus`; brain uses the same |
| Adrenals | kidney's and endocrine's different pairs | Z-Anatomy `Suprarenal_gland*` |
| Pancreas | second copy | Z-Anatomy, with real `Pancreatic_duct` |
| Ureters, urethra | drawn tubes in `anatomy-kidney.js` | Z-Anatomy `Ureter*`, `Urethra`, `Renal_pelvis*` |
| Aorta, vena cava | drawn tubes in kidney | the vessels organ's mesh |

**Done when:** the checker shows pineal OK and ureter–bladder under 0.5 cm; the thymus box matches section 2; searching the code finds no `blob(` or `ball(` for any organ in this table.

### Step 5. Female body

The female organs now sit about **5 cm too high and 3 cm too far back**. Measured by lining up the two pelvises.

1. In `build_reproductive.mjs` change the HuBMAP female offset from `[1.25, 89.6, 3.8]` to **`[0.9, 84.55, 6.8]`**. Cross-check: this puts the female bladder at y −46.1, and the male one is at −45.6.
2. In the female view hide the male hip bones and sacrum, and show the HuBMAP female pelvis with the same offset. It is wider (31.7 cm against 27.0 cm), which is a real sex difference students should see.
3. Use the HuBMAP female bladder in that view.
4. Breasts: keep the gland on the front of the chest muscle over ribs 2 to 6. Check from the side that it touches the muscle and does not sink in.

This offset lines up box centres, so allow ±1 cm. If the uterus still cuts the rectum or bladder, shift all female parts together, never one alone.

**Done when:** uterus–cervix and cervix–vagina gaps are under 0.3 cm, and uterus and vagina are under 3% inside the bowel.

### Step 6. Real insides (cut-open views)

**6a. Kidney "Inside" (broken now, do this first).** The cortex and capsule float about 3.5 cm from the pyramids, because `kidney-profile.js` measures its outline from the edge and not the centre. Do not repair the outline. Replace the drawn section in `anatomy-kidney-inset.js` with HuBMAP `kidney-male-left` + `ureter-male-left`:
- Both files share one frame: scale by 100, then move both by the *same* vector to the inset centre.
- Cut the capsule, `outer_cortex` and `renal_column` with one clipping plane through the hilum, long axis vertical. Leave pyramids, papillae and calyces whole. Cap the cut using the approach already used for the heart section.
- Magnify 1.5× at most and say so in the caption.

**6b. The rest**

| Organ | Real parts to use |
|---|---|
| Heart | keep the current surface, valves, papillary muscles and coronaries: they are already real meshes. Fix the joins only: run vessel ends into the real vessels, so no flat cut tubes and no seam in the aorta. The valve cords are real too: the BodyParts3D valve files already contain them |
| Lungs | all segment bronchi and pleura (Z-Anatomy) replace the drawn airway tree down to segments |
| Larynx, trachea | HuBMAP cartilages and C-shaped rings, scaled to the Z-Anatomy larynx box |
| Brain | keep the current surface. Add Z-Anatomy ventricles, falx, dura, thalamus, corpus callosum; cord grey-matter horns and nerve roots replace the drawn ones |
| Nerves | vagus, phrenic, sympathetic trunk, sciatic and the arm and leg plexuses. This also fills the missing "PNS" topic |
| Eye | HuBMAP eye reduced to 2 MB or less, for the section only. The in-body eyes stay as they are |
| Digestive | bile ducts, pancreatic ducts, salivary glands with ducts, appendix, colon bands (taeniae), omentum as an off-by-default layer |
| Joints | Z-Anatomy ligaments, menisci, labrum, discs and capsules replace the drawn joint markers. The knee keeps the current better scan |
| Uterus, tubes, breast, prostate | HuBMAP inner parts from section 3 |
| Spleen, tonsils, lymph nodes, lymph vessels | new, real; this is the missing lymph topic |
| Ear | NIH inner ear + Z-Anatomy `Tympanic_membrane`; malleus, incus and stapes only if present in `SkeletalSystem100.glb` |
| Placenta | HuBMAP, shown as an inset. Do not place it inside the body: its frame is different |

Low-detail meshes (prostate about 470 triangles, spleen and testis about 1,300, bladder about 2,300) look faceted. Run one or two rounds of `three-subdivide` in the build script. Afterwards the size must stay within 2% of the section 2 table, because smoothing shrinks shapes.

**Budget per organ:** GLB 2 MB or less, 250k triangles or less. Reduce with the `simplify` command in `PLAYBOOK.md`.

**Done when**, for each row: no floating pieces, every label touches its part, the checker still passes.

### Step 7. Microscopic views

No free scans exist for these, so they stay modelled. Make them true to scale and organic. Write "magnified ×N, model" in each caption.

| View | True proportions to match |
|---|---|
| Alveoli | 0.2 to 0.3 mm each, sharing thin walls (packed like foam, not separate balls), wrapped by a dense capillary net 7 to 10 µm wide |
| Nephron | corpuscle 0.2 mm; proximal tubule longer and more coiled than distal; thin Henle limb clearly thinner; vasa recta alongside |
| Neuron | real NeuroMorpho cell for soma and dendrites; myelin segments with short bare nodes between them |
| Muscle fibre | sarcomere 2.0 to 2.5 µm; six thin filaments around each thick one |
| Villus | 0.5 to 1 mm tall, finger-shaped, one lacteal in the middle, goblet cells scattered |
| Islet | 0.1 to 0.2 mm, beta cells in the majority (about 60%), mixed with alpha cells as in humans |
| Sperm, egg | sperm about 55 µm long with a 5 µm head; egg about 120 µm. Same scale if shown together |
| Blood cells (new) | red 7.5 µm with a dent on both sides, no nucleus; platelets 2 to 3 µm; neutrophil 12 µm; monocyte 15 to 20 µm |

Use the noise-shaped helpers in `geom-helpers.js`, never plain spheres or cylinders. Each part needs small size and shape differences so nothing looks stamped.

### Step 8. Make it look like real tissue

Free, no image files needed.

1. **Baked shading (biggest visual gain).** `tools/atlas/bake-ao.mjs` with `three-mesh-bvh`: for each vertex shoot 64 rays over the outward half-sphere, up to 1.5 cm. Store `0.45 + 0.55 × open share` as a one-byte vertex colour. Bake each organ against itself, plus its neighbours only if they are always shown together. `loadBP3D` must pass the `color` attribute on; set `vertexColors: true` only when it exists. The lungs already use vertex colours (`addMottle`), so multiply there.
2. **Tissue patterns** in `realism.js`. Add an optional second colour and a pattern to `grain()`, switched by a uniform, so there is still one shader. Starting values; check each against Visible Human photos or a dissection atlas:

| Tissue | Base / second colour | Rough / wet coat | Pattern |
|---|---|---|---|
| Liver | 7a3428 / 5c241c | 0.38 / 0.55 | faint 1 to 2 mm lobules |
| Lung | d9a09a / 8b7f86 | 0.55 / 0.30 | 1 to 2 cm polygons with grey edges |
| Kidney | 8a3a30 / 6e2a24 | 0.35 / 0.55 | very smooth, faint star-shaped veins |
| Heart muscle | 8e3a34 / fat e3c27a in the grooves | 0.42 / 0.50 | fine slanted fibres, yellow fat along the coronaries |
| Stomach, bowel | d3a08f / b8746a | 0.40 / 0.60 | thin branching vessels |
| Spleen | 5e2a35 / 4a1f2b | 0.40 / 0.50 | almost even |
| Pancreas | d9b07c / c29562 | 0.55 / 0.30 | 3 to 5 mm bumpy lobules |
| Brain | d8b7a6 / b98a80 | 0.45 / 0.55 | darker in the grooves (from the shading), red surface veins |
| Fat | e6c56f / d4ad55 | 0.50 / 0.40 | 3 to 5 mm lobules |
| Bone | e3d8c0 / cbb893 | 0.70 / 0 | fine pits, darker at the ends |
| Artery / vein | b0413a / 53607f | 0.38 / 0.50 | faint lengthwise lines |

3. **Fewer plastic highlights.** Vary roughness by ±0.12 with the existing noise. The even shine is what looks like plastic now.
4. **Light.** Replace `RoomEnvironment` with a small custom scene (one large soft panel above, one weak warm panel, dark floor) passed to the same `pmrem.fromScene`. No download.
5. **Ghost organs.** In a close-up, hide the see-through organs that cover the chosen one instead of drawing them over it. This is what makes Digestive look muddy.
6. **Skin.** Optional body layer from HuBMAP `skin-male` or the Z-Anatomy region surface, off by default, reduced to 1 MB or less.

**Done when:** before and after screenshots of all organs show clear depth in the grooves and no white plastic shine; frame time on the phone-size view is at most 15% worse than before.

### Step 9. Missing NCERT topics that now have real parts

Do these only after steps 1 to 8, and only the ones the user picks: pericardium, double-circulation view, lymph system, nerves of the body, adrenal section, testis section, follicle stages, tube parts, breast section, foetus with placenta, vasectomy and tubectomy, blood cells, ECG.

### Step 10. Final pass

Checker all OK. Every organ and tab opened on desktop and phone size. No console errors. `CREDITS.txt` lists: Z-Anatomy (CC BY-SA 4.0), BodyParts3D (CC BY 4.0, "BodyParts3D, © The Database Center for Life Science"), HuBMAP HRA (CC BY 4.0), and NIH 3D, NeuroMorpho and Visible Human if used. Files changed from Z-Anatomy stay under CC BY-SA 4.0. Remove assets nothing loads any more, after asking (`assets/heart.glb`, 7.5 MB, already looks unused).

## 5. What this plan cannot do for free

- Photo-scanned surfaces of real organs: no free, complete, openly licensed set was found. Step 8 gets close, not identical.
- Microscopic views stay models, because no free 3D scans cover them.
- Two sexes means two donors. Female organs are real, but from a different person than the skeleton, so ±1 cm.
