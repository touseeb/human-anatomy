# Organ roadmap: what each diagram should contain

Scope: the human physiology units of NCERT Class 11 (and Class 12 reproduction). Some topics were cut when NCERT rationalised the book in 2023 (marked ⚠). Before building one, check it against your current book or syllabus.
Status: ✅ done · 🟡 partly done · ⬜ not started. "Mesh" says which real 3D model we already have; anything else must be built in code.
How to build an organ: see [ORGAN_GUIDE.md](ORGAN_GUIDE.md).

## What every organ diagram should have
- [ ] Real position and size inside the 170 cm body (1 unit = 1 cm)
- [ ] Zoom levels: **Body → Organ → Inside (cutaway) → Micro** (magnified inset with a clear "magnified ×N · schematic" note)
- [ ] A label on every NCERT-named part. Tapping it opens a card with Function, How it works, NCERT key points, real measurements and Related parts
- [ ] Its function animated (heartbeat, breathing, filtration, nerve impulse, contraction…), with a phase readout and a pause button
- [ ] A flow toggle where it fits (blood, air, urine filtrate, impulse)
- [ ] Fixed colours: oxygenated blood red · deoxygenated blood blue · nerves yellow · lymph green · bone ivory · cartilage blue-white · fat yellow
- [ ] NCERT disorders mentioned in the cards
- [ ] Links to related organs (e.g. lungs ↔ heart's pulmonary vessels, kidney ↔ adrenal)

## 1. Heart: Body Fluids and Circulation ✅
Has 20 parts: 4 chambers, SVC, IVC, aorta, pulmonary artery and veins, 4 valves, 2 septa, SA node, AV node, bundle of His, Purkinje fibres. Also has blood-flow animation and the cardiac cycle.
- [ ] Pericardium (double layer + pericardial fluid)
- [ ] Chordae tendineae and papillary muscles as tappable parts (the meshes already exist)
- [ ] Coronary arteries as a tappable part (the meshes already exist)
- [ ] ECG trace (P, QRS, T) synced to the beat
- [ ] Double circulation loop (systemic + pulmonary) through the whole body
- [ ] Hepatic portal system
- [ ] Blood micro view: plasma, RBC, WBCs (neutrophil, eosinophil, basophil, lymphocyte, monocyte), platelets; ABO / Rh card
- [ ] Lymph and the lymphatic system
- [ ] Disorders: hypertension, coronary artery disease, angina, heart failure

## 2. Lungs: Breathing and Exchange of Gases ✅
Has the 5 lobes, larynx, epiglottis, trachea, bronchi down to bronchioles, pulmonary vessels, pleura, diaphragm, alveolus inset, diffusion membrane, breathing and air flow.
- [x] External nostrils, nasal chamber and pharynx (the airway above the larynx)
- [x] Glottis and vocal cords inside the larynx
- [x] External and internal intercostal muscles with ribs and sternum lifting on inspiration (meshes in body.glb)
- [x] Lung-volume graph (spirogram: TV, IRV, ERV, RV, VC, TLC) synced to breathing
- [x] Oxygen dissociation curve (sigmoid; the effect of pO₂, pCO₂, H⁺ and temperature)
- [x] Respiratory rhythm centre (medulla) and pneumotaxic centre (pons), linked to the brain
- [x] Disorder views: asthma (narrowed bronchioles), emphysema (damaged alveoli), occupational fibrosis

## 3. Kidneys and urinary system: Excretory Products and their Elimination ✅
Mesh: CT `kidney_left/right`, `urinary_bladder`, `adrenal_gland_*`, `aorta`, `inferior_vena_cava`. Build: ureters, urethra, renal artery and vein.
- Organ level: kidneys (T12–L3, right one lower), hilum, renal artery and vein, ureters, urinary bladder, urethra, adrenal glands on top
- Inside (coronal cut): capsule, cortex, medulla, medullary pyramids, renal columns (columns of Bertini), minor and major calyces, renal pelvis
- Micro, the nephron: glomerulus, Bowman's capsule (together the Malpighian body / renal corpuscle), afferent and efferent arterioles, PCT, Henle's loop (descending and ascending limbs), DCT, collecting duct, peritubular capillaries, vasa recta; cortical vs juxtamedullary nephron; JGA
- Animations:
  - filtration (GFR ~125 mL/min, ~180 L/day)
  - reabsorption (~99 %) and secretion along the tubule
  - counter-current mechanism (300 → 1200 mOsm/L)
  - urine output 1–1.5 L/day; micturition
- Cards: ADH, renin–angiotensin–aldosterone, ANF; role of lungs, liver and skin in excretion; disorders (uraemia, renal failure, haemodialysis, renal calculi, glomerulonephritis)

## 4. Brain, spinal cord and neurons: Neural Control and Coordination ✅
Mesh: CT `brain` (a single mesh, so it must be split into parts) and `spinal_cord`.
- Organ level: cerebrum (two hemispheres), corpus callosum, cerebral cortex (grey) and white matter, thalamus, hypothalamus, limbic system, midbrain, pons, cerebellum, medulla oblongata, brain stem, spinal cord, meninges (dura mater, arachnoid, pia mater), cranium
- Micro, a neuron: dendrites, cell body (Nissl's granules), axon, myelin sheath, Schwann cells, nodes of Ranvier, axon terminals, synaptic knobs; multipolar, bipolar and unipolar types; myelinated vs non-myelinated
- Animations:
  - nerve impulse (polarised → depolarised → repolarised; Na⁺/K⁺; saltatory conduction on myelinated fibres)
  - chemical synapse (vesicles, neurotransmitter, synaptic cleft, receptors) vs electrical synapse
  - reflex arc (knee jerk: receptor → afferent → spinal cord → efferent → effector)
- ⚠ Eye and ear (sensory reception): skip unless your syllabus has them. The ear ossicles (malleus, incus, stapes) are already in body.glb

## 5. Bones, joints and muscles: Locomotion and Movement ✅ (skeleton, joints, sarcomere done; see ORGAN_GUIDE for what is left)
Mesh: body.glb already has the full Z-Anatomy skeleton (~150 named bones) and muscles. Mostly this means making them tappable and writing cards.
- Axial skeleton (80 bones):
  - skull: 8 cranial + 14 facial bones, hyoid, 6 ear ossicles
  - vertebral column: 7 cervical, 12 thoracic, 5 lumbar, sacrum, coccyx (26 bones)
  - sternum
  - 12 pairs of ribs: true 1–7, false 8–10, floating 11–12
- Appendicular skeleton (126 bones):
  - pectoral girdle: clavicle, scapula (acromion, glenoid cavity)
  - arm: humerus, radius, ulna, 8 carpals, 5 metacarpals, 14 phalanges
  - pelvic girdle: coxal bone = ilium + ischium + pubis, acetabulum, pubic symphysis
  - leg: femur, patella, tibia, fibula, 7 tarsals, 5 metatarsals, 14 phalanges
- Joints, animated: fibrous (skull sutures), cartilaginous (between vertebrae), synovial (ball-and-socket: shoulder, hip; hinge: knee; pivot: atlas–axis; gliding: carpals; saddle: thumb)
- Muscle micro view: muscle → fascicle → fibre (sarcolemma, sarcoplasm, sarcoplasmic reticulum, many nuclei) → myofibril → sarcomere (A band, I band, H zone, Z line, M line; actin, myosin, troponin, tropomyosin)
- Animation: sliding filament theory (Ca²⁺ release, cross-bridges, ATP, sarcomere shortening)
- Cards: skeletal vs visceral vs cardiac muscle; red vs white fibres; amoeboid and ciliary movement; disorders (myasthenia gravis, tetany, muscular dystrophy, arthritis, osteoporosis, gout)

## 6. Endocrine glands: Chemical Coordination and Integration ✅ (glands, hormone flow, islet inset done; see ORGAN_GUIDE for what is left)
Mesh: CT `thyroid_gland`, `adrenal_gland_*`, `pancreas`, `brain` (for positions). Build: pituitary, pineal, parathyroids, thymus.
- Glands: hypothalamus, pituitary (adenohypophysis and neurohypophysis), pineal, thyroid, parathyroid (4), thymus, adrenal (cortex and medulla), pancreas (islets of Langerhans: α and β cells), testis (Leydig cells), ovary (follicles, corpus luteum)
- Also the hormones made by the heart (ANF), kidney (erythropoietin) and GI tract (gastrin, secretin, CCK, GIP)
- Animations:
  - a hormone travelling in the blood to its target
  - hypothalamus → pituitary → gland feedback loop
  - membrane-receptor vs intracellular-receptor action
- Cards: each hormone's function plus its disorder (dwarfism and gigantism, goitre, cretinism, Graves' disease, diabetes mellitus and insipidus, Addison's disease)

## 7. Digestive system ⚠ ✅
NCERT Class 11 dropped "Digestion and Absorption" in 2023. Build it only if your syllabus still has it.
Mesh: CT `esophagus`, `stomach`, `duodenum`, `small_bowel`, `colon`, `liver`, `gallbladder`, `pancreas`, `spleen`. That is most of it already.
- Mouth, teeth (thecodont, diphyodont, heterodont; dental formula 2123/2123), tongue, salivary glands, pharynx, oesophagus, stomach (cardiac, fundic, body, pyloric parts), small intestine (duodenum, jejunum, ileum), villi and microvilli, large intestine (caecum, appendix, colon, rectum, anus), liver, gall bladder, bile duct, pancreas
- Micro: villus (lacteal, capillaries) and the 4 layers of the gut wall (serosa, muscularis, submucosa, mucosa)
- Animations: peristalsis, enzyme action

## 8. Reproductive systems: Class 12, Human Reproduction ⬜
Mesh: none; everything must be built in code.
- Male: testes (seminiferous tubules, Sertoli and Leydig cells), epididymis, vas deferens, seminal vesicles, prostate, bulbourethral glands, urethra, penis
- Female: ovaries, fallopian tubes (infundibulum, fimbriae, ampulla, isthmus), uterus (perimetrium, myometrium, endometrium), cervix, vagina; mammary gland
- Micro and animations: spermatogenesis, oogenesis, sperm structure, menstrual cycle, fertilisation, implantation, placenta, embryo development

## 9. Animal tissues: Structural Organisation in Animals ⬜
These are small micro insets that the organs above can reuse:
- epithelial tissue (squamous, cuboidal, columnar, ciliated)
- connective tissue (areolar, adipose, cartilage, bone, blood)
- muscle tissue (skeletal, smooth, cardiac)
- neural tissue (neuron)

## App-wide features (ideas, not organs)
- [ ] Quiz mode: hide the labels, ask "tap the aortic valve", keep a score
- [ ] Search box for any part
- [ ] Systems on/off (show the skeleton with the heart, etc.)
- [ ] Hindi labels toggle
