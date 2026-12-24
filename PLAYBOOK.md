# Playbook: upgrade organs, add organs, make videos, deploy

One file with everything needed to continue this project without re-reading old chats.
Code map lives in `ORGAN_GUIDE.md` (read it before touching any organ). This file is the *process*.

---

## 0. Project facts (quick)

- Static Three.js site (r170 in `vendor/three/`), no build step. Only `learn/` is generated (`node tools/pages.mjs`). **1 unit = 1 cm**, 170 cm body, heart at the origin.
- Work only in `~/Desktop/human anatomy`. The `human anatomy antigravity` folder is the user's experiment copy: copy from it, never edit it.
- Local preview: `python3 serve.py 5173` (no-cache server). In Claude Code use `preview_start {name:"heart"}` (port 5173) or `anatomy-5174` (port 5174), from `.claude/launch.json`.
- Live site: **https://touseeb.github.io/human-anatomy/** (GitHub Pages, branch `main`, folder `/`). Repo: `github.com/touseeb/human-anatomy`.
- Models: `assets/body.glb` (Z-Anatomy skeleton + muscles, CC BY-SA 4.0), `assets/organs.glb` (Z-Anatomy organs, CC BY-SA 4.0; its brain and hypothalamus are BodyParts3D's, from `brain-bp3d.glb`), `assets/*-bp3d.glb` and `vessels.glb` / `extras.glb` (BodyParts3D, CC BY 4.0). Credits in `assets/CREDITS.txt`.

---

## 1. Status of the "realistic organs" upgrade (Dec 2026)

Goal: replace code-made tubes / spheres ("plastic pipes") with real anatomical meshes from **BodyParts3D**; where no scan exists (cells, nephron, sarcomere), re-sculpt organically.

| Organ | Status | Files |
|---|---|---|
| Lungs & airways | **Done**: real trachea, bronchial trees, pulmonary vessels; alveolus inset re-sculpted | `anatomy-lungs.js`, `anatomy-alveoli.js`, `anatomy-upper-airway.js`, `assets/lungs-bp3d.glb`, `tools/bp3d/build_lungs.py` |
| Blood vessels | **Done**: real aorta, IVC, iliacs, carotids, subclavians, portal; leftover procedural tubes made organic | `anatomy-vessels.js`, `tools/vessels/export.py`, `assets/vessels.glb` |
| Endocrine | **Done**: real pituitary, hypothalamus, pineal, pancreas, adrenals, thymus; parathyroids, thyroid, gonads; islet inset re-sculpted. All from `organs.glb` + `reproductive-bp3d.glb` (`endocrine-bp3d.glb` was deleted) | `anatomy-endocrine.js`, `tools/atlas/pull.mjs` |
| Digestive | **Done (Body, tract, mouth and villus checked)**: real tract + glands | `anatomy-digestive.js`, `assets/digestive-bp3d.glb`, `tools/bp3d/build_digestive.py` |
| Heart | **Done**: source valve leaflets, papillary muscles and adjacent vessels; coronary arteries selectable | `anatomy-heart.js`, `tools/bp3d/build_heart.py` |
| Kidneys | **Upgraded**: source urinary meshes and coronal outline; schematic nephron now has branching glomerular capillary loops | `anatomy-kidney.js`, `anatomy-kidney-inset.js`, `anatomy-nephron.js` |
| Brain, cord, nerves | **Upgraded**: source cortex, cerebellum, stem and hippocampi; fitted cord, distinct procedural dorsal/ventral rootlets and selectable schematic transverse section | `anatomy-brain.js`, `anatomy-spinal-section.js`, `anatomy-neuron.js`, `anatomy-reflex.js` |
| Bones, joints, muscle inset | **Upgraded**: fitted SPL MRI knee cartilage, menisci and ligaments; other joints schematic; expanded muscle fibre and sarcomere details | `anatomy-bones.js`, `anatomy-muscle.js` (`anatomy-muscles.js` meshes are already real) |

Earlier token estimates were 115k–175k per organ with Sonnet. Actual usage varies.

### Implementation notes
- **Heart**: completed using the source coordinate transform recovered from matching atrium vertices in `assets/heart_organui.glb`. Valve leaflets and papillary muscles use source meshes, adjacent vessels replace procedural stubs, and coronary arteries, papillary muscles and chordae have selectable cards. Valve motion and chordae remain approximations. Keep the beat cycle, blood-flow cells and Inside clip plane.
- **Kidneys**: real kidneys, ureters, bladder, urethra, renal artery/vein, done from `organs.glb` (`kidneys-bp3d.glb` was deleted; aorta/IVC come from `vessels.glb`: don't duplicate). Sectioned inset: slice the real BP3D kidney, organic pyramids/calyces. Nephron: tubules of varying diameter, glomerular tuft in a cup-shaped capsule. Last attempt crashed in `anatomy-kidney-inset.js` (`buildTaperedTube` got a curve with too few points): guard every tube against < 2 points.
- **Brain**: fitted BodyParts3D cortex, cerebellum, brainstem and hippocampi. The cord follows the CT canal and uses procedural rootlets and a transverse section. Meninges, Inside cut, neuron and reflex views remain available.
- **Bones**: the right knee uses fitted, mirrored SPL atlas tissues. Other joint surfaces remain schematic. The muscle inset includes fascicle coverings, myofibrils, SR, T-tubules, mitochondria, myosin heads, actin, troponin and tropomyosin.

---

## 2. BodyParts3D pipeline (how real meshes get in)

1. **Download** (65 MB, CC BY 4.0) into a scratch dir (it is *not* kept in the repo):
   ```bash
   mkdir -p ~/bp3d_work && cd ~/bp3d_work
   curl -sSfL -o partof.zip https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip
   mkdir -p bp3d && unzip -q partof.zip -d bp3d
   ```
2. **Index** names + bounds → `bp3d/index.json` and `names.txt` (fid TAB English name). Small python loop over the OBJ headers (`# English name :`, `# Bounds(mm): (..)-(..)`). Search names with `grep -i "valve" names.txt`.
3. **Fit to our skeleton** (once): needs the dev server on **5174** and a *temporary* line in `main.js` inside the `createHumanBody(..., (ctRoot, bodyRoot) => {` callback: `window.__dbg = { ctRoot, bodyRoot, THREE };`
   ```bash
   cd ~/bp3d_work
   node "/home/touseeb/Desktop/human anatomy/tools/vessels/dump.mjs" scene_pts.json
   python3 -I "/home/touseeb/Desktop/human anatomy/tools/vessels/fit.py"      # writes fits.json (expect median 0.2–0.5 cm)
   ```
   **Remove the `__dbg` line afterwards.** (`dump.mjs` uses Playwright from `~/Desktop/motion-reel-kit/node_modules`.)
4. **Build an organ GLB** with `tools/bp3d/bp3dlib.py` (`find`, `load`, `place`, `weld`, `write_glb`). Set `BP3D_DIR=~/bp3d_work`. Self-check: `python3 tools/bp3d/bp3dlib.py` prints `ok Cerebellum ...`. Copy one of `tools/bp3d/build_*.py` as the template.
5. **Compress** (budget ≤ 1.5–2 MB per organ, phones must stay smooth):
   ```bash
   npx @gltf-transform/cli@4 simplify raw.glb s.glb --ratio 0.5 --error 0.002
   npx @gltf-transform/cli@4 meshopt s.glb assets/<organ>-bp3d.glb
   ```
6. **Load** in the organ module like `anatomy-vessels.js`: `new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)`, then `computeVertexNormals()` (positions only). Pattern used by lungs/endocrine: build the old procedural mesh first, swap in the real geometry when the GLB loads (fallback if it fails).
7. **Materials**: `realism.js` → `tissue(color, o)` (wet organ), `grain(mat, o)` (bump + mottling + rim subsurface), `fibre(mat, mesh)` (muscle).
8. Add the new asset to `assets/CREDITS.txt`, and a row to `ORGAN_GUIDE.md`.

---

## 3. Running the upgrade with parallel agents (what worked, what didn't)

- One Sonnet agent per organ, all at once, worked: each finished in 3–7 min.
- **File ownership rule**: each agent edits only its organ's files + its own `tools/bp3d/build_<organ>.py` + `assets/<organ>-bp3d.glb`. Shared files (`main.js`, `index.html`, `style.css`, `realism.js`, `anatomy-body.js`, `menu.js`, `ORGAN_GUIDE.md`) are lead-only; agents report needed changes instead.
- No commits from agents. Agents verify in **their own browser tab** (tabs_create), never drive other tabs.
- **Stopping agents mid-way leaves half-done files.** After a stop: run `git status`, syntax-check each JS (`cp f.js /tmp/x.mjs && node --check /tmp/x.mjs`), load the app and read console errors, then `git checkout -- <files>` for any organ that is broken or unfinished, and delete its new asset/script.
- Brief template (fill in organ, files, BP3D parts, what to keep):
  > Upgrade ONE organ of the Three.js anatomy app at `~/Desktop/human anatomy` (1 unit = 1 cm). Replace procedural tubes/primitives with real BodyParts3D meshes; re-sculpt organically where no scan exists. Organ: X. Your files: … Shared data: `BP3D_DIR` (bp3d/, index.json, fits.json, names.txt, scene_pts.json) + `tools/bp3d/bp3dlib.py`. Compress with gltf-transform, budget ≤ N MB, load like anatomy-vessels.js. Read ORGAN_GUIDE.md first; grep + offset/limit. Keep the contract: every data id owns meshes in `parts[id]` (own material, glow via `emissive`), stays raycastable, labels/anchors, animations, levels; main.js self-check asserts stay silent. Edit only your files; no commits; own browser tab. Report: replaced vs procedural, asset size, files, shared-file changes, open problems.

---

## 4. Adding a brand-new organ

Follow `ORGAN_GUIDE.md` ("How the heart was built" + "Multi-organ wiring"). Checklist:
1. `xxx-data.js`: `XXX_STRUCTURES[]` cards `{id, name, kind, levels, anchor?, specs, func, how, points, related, short?}`. Ids must not clash with other data files.
2. `anatomy-xxx.js`: `createXxx()` returning `{ group, parts, targets, anchors, notes, build?, update, setDisplayState }`. Use real BP3D meshes from the start (section 2).
3. `main.js`: import, add to `ALL`, add an `ORGANS.xxx` entry (title, crumbs, views, dist, tools), add its build and labels to `BUILD` and its module to `MODS` (it then loads when opened), add the render-loop branch (level + fades), raycast targets.
4. `menu.js`: add to `NAMES`. `index.html`: any new tool buttons. `style.css`: label colour `.k-<kind>`.
5. Bump `main.js?v=N` in `index.html` (cache bust for the live site).
6. Verify at every zoom level, plus phone size (`resize_window` preset mobile, reload), console clean, and `node tools/check.mjs page` says `all good` (it includes `?check`).
7. Update `ORGAN_GUIDE.md` and `ORGAN_LIST.md`; credits if new assets.

---

## 5. Making videos (reels)

Everything is in `video/` (git-ignored: big files stay local). Vertical 1080×1920, 30 fps.
1. **Voice-over**: write the script, generate `video/vo.mp3` (ElevenLabs was used; e.g. a documentary narrator voice).
2. **Record shots** from the live app with Playwright + CDP screencast: `video/capture.mjs` (helpers: `organ(n)`, `crumb(i)`, `label(text)`, `tool(id)`, `drag`, `zoom`). Needs the dev server on 5173. Run `node video/capture.mjs [shotName]` → `video/clips/sN_*.mp4`.
3. **Edit**: `video/build.py` cuts the clips to the voice-over beats (`parts` table), burns ASS captions (`seg` table, highlight colour `{\c&H3C45E8&}`), mixes audio, writes the final MP4 (`human-anatomy-reel.mp4`). Needs `ffmpeg`. Later reels copy this pattern: `video/reel2/` (bones), `reel3/`, `reel4/` (each has its own `build*.py` / `capture*.mjs`).
4. Check a frame sheet (`final_sheet.png`) before posting.
5. **Post**: Instagram / TikTok / LinkedIn / YouTube Shorts. Posting is manual or via a connected social tool, and always needs the user's OK first.

---

## 6. Deploying

The site is plain static files, so deploying = pushing to `main`. First, if a card changed, rebuild the lesson pages, then test (preview running on port 5173, about 20 s):
```bash
cd ~/Desktop/human\ anatomy
node tools/pages.mjs
node tools/check.mjs page
git add -A && git commit -m "Describe the change"
git push origin main
```
GitHub Pages rebuilds in ~1 min → https://touseeb.github.io/human-anatomy/
- Bump `main.js?v=N` in `index.html` (two places) whenever JS changes, and `style.css?v=N` with the CSS, or returning visitors may get stale files.
- Keep each GLB small (GitHub limit 100 MB per file; for phones aim ≤ 2 MB per organ).
- `video/`, `node_modules/` and `.claude/` are git-ignored on purpose.
- Alternatives if Pages is ever not enough: Vercel or Netlify (drop-in for a static folder, no build command, output dir `/`).

## Eyes
The optional eye organ uses the head fit in `tools/bp3d/build_eyes.py`. Simplify with `gltf-transform simplify`, then `gltf-transform meshopt`. The ×8 section adds schematic retina, optic nerve and focus rays.
