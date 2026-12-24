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
- [x] Pericardium: see-through sac made from the heart's own shape, opened at the front
- [x] Chordae tendineae and papillary muscles as tappable parts
- [x] Coronary arteries as tappable parts
- [x] ECG trace (P, QRS, T) synced to the beat, in its card
- [x] Double circulation (scheme with moving blood; Blood vessels, tab "Double circulation")
- [x] Hepatic portal system
- [x] Blood cells view (Blood vessels, tab "Blood cells"): plasma, RBC, WBCs (neutrophil, eosinophil, basophil, lymphocyte, monocyte), platelets; ABO / Rh card
- [x] Vessel ends joined to the body's vessels; real branching chordae tendineae
- [x] Lymph and the lymphatic system (own viewer, section 10)
- [x] Disorders: hypertension, coronary artery disease, angina, heart failure

## 2. Lungs: Breathing and Exchange of Gases ✅
Has the 5 lobes, larynx, epiglottis, trachea, bronchi down to bronchioles, pulmonary vessels, pleura, diaphragm, alveolus inset, diffusion membrane, breathing and air flow.
- [x] External nostrils, nasal chamber and pharynx (the airway above the larynx)
- [x] Glottis and vocal cords inside the larynx; real larynx cartilages, tracheal rings, segment bronchi and pleura
- [x] External and internal intercostal muscles with ribs and sternum lifting on inspiration (meshes in body.glb)
- [x] Lung-volume graph (spirogram: TV, IRV, ERV, RV, VC, TLC) synced to breathing
- [x] Oxygen dissociation curve (sigmoid; the effect of pO₂, pCO₂, H⁺ and temperature)
- [x] Respiratory rhythm centre (medulla) and pneumotaxic centre (pons), linked to the brain
- [x] Disorder views: asthma (narrowed bronchioles), emphysema (damaged alveoli), occupational fibrosis

## 3. Kidneys and urinary system: Excretory Products and their Elimination ✅
Mesh: organs.glb `kidney_left/right`, `urinary_bladder`, `adrenal_gland_*`, `ureter_*`, `urethra`, `renal_pelvis_*`, `renal_artery_*`, `renal_vein_*`; vessels.glb aorta and vena cava. All real.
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
Source: BodyParts3D brain surfaces; Z-Anatomy ventricles, dura folds, deep parts, spinal cord, roots and cord section.
- Organ level: cerebrum (two hemispheres), corpus callosum, cerebral cortex (grey) and white matter, thalamus, hypothalamus, limbic system, midbrain, pons, cerebellum, medulla oblongata, brain stem, spinal cord, meninges (dura mater, arachnoid, pia mater), cranium
- Micro, a neuron: dendrites, cell body (Nissl's granules), axon, myelin sheath, Schwann cells, nodes of Ranvier, axon terminals, synaptic knobs; multipolar, bipolar and unipolar types; myelinated vs non-myelinated
- Animations:
  - nerve impulse (polarised → depolarised → repolarised; Na⁺/K⁺; saltatory conduction on myelinated fibres)
  - chemical synapse (vesicles, neurotransmitter, synaptic cleft, receptors) vs electrical synapse
  - reflex arc (knee jerk: receptor → afferent → spinal cord → efferent → effector)
- [x] Eye (optional sensory reception): fitted globes, ×8 section, lens accommodation, retina and optic nerve. Ciliary body and yellow spot/fovea added.
- [x] Ear (own viewer): eardrum, ossicles, Eustachian tube, auditory nerve, cochlea, semicircular canals, vestibule. Outer ear and organ of Corti: text only, no mesh.
- [x] Peripheral nerves (own viewer, PNS): cranial nerves, vagus, sympathetic trunk, arm and leg plexuses, sciatic. Phrenic: drawn only (lungs).

## 5. Bones, joints and muscles: Locomotion and Movement ✅ (skeleton, real joint ligaments/menisci/labrum/discs/capsules, muscle inset; see ORGAN_GUIDE for limitations)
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
Mesh: organs.glb `thyroid_gland`, `adrenal_gland_*`, `pancreas`, `thymus_*`, `pineal_gland`, `adenohypophysis`, `neurohypophysis`, `hypothalamus`, `parathyroid_1..4`; reproductive-bp3d.glb testes and ovaries. All real.
- Glands: hypothalamus, pituitary (adenohypophysis and neurohypophysis), pineal, thyroid, parathyroid (4), thymus, adrenal (cortex and medulla), pancreas (islets of Langerhans: α and β cells), testis (Leydig cells), ovary (follicles, corpus luteum)
- Also the hormones made by the heart (ANF), kidney (erythropoietin) and GI tract (gastrin, secretin, CCK, GIP)
- Animations:
  - a hormone travelling in the blood to its target
  - hypothalamus → pituitary → gland feedback loop
  - membrane-receptor vs intracellular-receptor action
- Cards: each hormone's function plus its disorder (dwarfism and gigantism, goitre, cretinism, Graves' disease, diabetes mellitus and insipidus, Addison's disease)

## 7. Digestive system ⚠ ✅
NCERT Class 11 dropped "Digestion and Absorption" in 2023. Build it only if your syllabus still has it.
Mesh: organs.glb `esophagus`, `stomach`, `duodenum`, `small_bowel`, `colon`, `liver`, `gallbladder`, `pancreas`, `pancreatic_duct`, `spleen`. That is most of it already.
- [x] Real bile and pancreatic ducts, salivary glands with ducts, appendix, taeniae coli, omentum (off by default)
- Mouth, teeth (thecodont, diphyodont, heterodont; dental formula 2123/2123), tongue, salivary glands, pharynx, oesophagus, stomach (cardiac, fundic, body, pyloric parts), small intestine (duodenum, jejunum, ileum), villi and microvilli, large intestine (caecum, appendix, colon, rectum, anus), liver, gall bladder, bile duct, pancreas
- Micro: villus (lacteal, capillaries) and the 4 layers of the gut wall (serosa, muscularis, submucosa, mucosa)
- Animations: peristalsis, enzyme action

## 8. Reproductive systems: Class 12, Human Reproduction ✅ (fitted real meshes + micro inset)
Mesh: reproductive-bp3d.glb (male Z-Anatomy; female HuBMAP organs, pelvis and bladder). reproductive-inside.glb: uterus and tubes, prostate zones, breast lobes and ducts, placenta cut open (inset). Drawn: scrotum, gland around the milk ducts in the body, bulbourethral glands, micro details.
- Male: testes (seminiferous tubules, Sertoli and Leydig cells), epididymis, vas deferens, seminal vesicles, prostate, bulbourethral glands, urethra, penis
- Female: ovaries, fallopian tubes (infundibulum, fimbriae, ampulla, isthmus), uterus (perimetrium, myometrium, endometrium), cervix, vagina; mammary gland
- Micro and animations: spermatogenesis, oogenesis, sperm structure, menstrual cycle, fertilisation, implantation, placenta, embryo development
- Implemented: separate fitted male and female reproductive views using source meshes, mammary ducts, magnified organ copies and uterine wall/seminiferous tubule/sperm/ovarian follicle/corpus luteum teaching details, plus linked process cards. Reproductive processes remain explanatory cards; they are not animated.
- Extra views: ovary with every follicle stage and testis with lobules, both cut open; pregnancy (foetus, placenta, cord, amniotic sac); vasectomy, tubectomy and the parts of the uterine tube

## 9. Animal tissues: Structural Organisation in Animals ✅
These are small micro insets that the organs above can reuse:
- epithelial tissue (squamous, cuboidal, columnar, ciliated)
- connective tissue (areolar, adipose, cartilage, bone, blood)
- muscle tissue (skeletal, smooth, cardiac)
- neural tissue (neuron)

## 10. Lymphatic system ✅
Real spleen, tonsils, thymus, lymph node groups and a cut-open node (lymph.glb). Lymph vessels and thoracic duct: text only, no free mesh found.

## App-wide features (ideas, not organs)
- [x] Quiz mode: hide the labels, ask "tap the aortic valve", keep a score
- [x] Search box for any part
- [x] Voice control: tap the microphone, say "show me the heart"; while it listens, call it: "bio teach, show me the kidney"
- [x] Systems on/off (show the skeleton with the heart, etc.)
- [x] Hindi labels toggle
- [x] Four-answer questions by organ, missed ones come back first
- [x] Links to a part or a view, a plain lesson page for every topic, works offline
