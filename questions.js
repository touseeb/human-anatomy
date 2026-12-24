// NEET-style questions in our own words: card id | question | right answer | three wrong ones | why. The page mixes the answers.
// The organ of a question is the organ of its card. Written by hand from the same facts as the cards, not checked by a teacher.
const Q = `
sa-node|Which part of the heart starts every normal heartbeat?|SA node|AV node|Bundle of His|Purkinje fibres|The SA node gives the most impulses, 70–75 a minute, so it sets the pace for the rest.
av-node|Why do the ventricles contract a moment after the atria?|The impulse is held back at the AV node|The SA node fires twice|The septum contracts first|The aortic valve opens late|The AV node delays the impulse by about 0.1 s, which gives the ventricles time to fill.
tricuspid-valve|Which valve lies between the right atrium and the right ventricle?|Tricuspid valve|Bicuspid valve|Pulmonary semilunar valve|Aortic semilunar valve|It has three flaps. The bicuspid (mitral) valve is on the left side.
bicuspid-valve|The first heart sound, “lubb”, comes from the closing of the|tricuspid and bicuspid valves|two semilunar valves|valves of the great veins|foramen between the atria|These valves shut when the ventricles start to contract. “Dupp” is the semilunar valves closing.
ecg|What does the QRS complex of an ECG show?|Depolarisation of the ventricles|Depolarisation of the atria|Repolarisation of the ventricles|Repolarisation of the SA node|The P wave belongs to the atria and the T wave to the ventricles returning to rest.
left-ventricle|Which chamber of the heart has the thickest wall?|Left ventricle|Right ventricle|Left atrium|Right atrium|It pumps blood to the whole body, against the highest pressure.
heart|The stroke volume is 70 mL and the heart beats 72 times a minute. The cardiac output is about|5 litres a minute|0.5 litres a minute|1 litre a minute|50 litres a minute|Cardiac output = stroke volume × heart rate = 70 × 72 = 5040 mL.
chordae-tendineae|What stops the flaps of the atrioventricular valves from turning inside out?|Chordae tendineae|Purkinje fibres|Interventricular septum|Semilunar valves|These cords tie the flaps to the papillary muscles, which pull on them during systole.
pulmonary-artery|Which of these arteries carries deoxygenated blood?|Pulmonary artery|Aorta|Coronary artery|Renal artery|It takes blood from the right ventricle to the lungs. An artery is named for leaving the heart, not for its oxygen.
coronary-artery-disease|In coronary artery disease the arteries of the heart get narrower because of deposits of|fat, cholesterol, calcium and fibrous tissue|uric acid crystals|glycogen and starch|bile pigments|It is also called atherosclerosis: the lumen narrows and the heart muscle gets less blood.
angina|Sudden chest pain when the heart muscle does not get enough oxygen is called|angina pectoris|cardiac arrest|hypertension|heart block|In cardiac arrest the heart stops beating; in heart failure it does not pump enough.
blood-groups|Red blood cells of which group carry neither the A nor the B antigen?|O|A|B|AB|That is why group O can be given to people of the other groups. AB has both antigens and no antibodies against them.
blood-groups|Erythroblastosis foetalis is a danger when|an Rh-negative mother carries a second Rh-positive baby|an Rh-positive mother carries an Rh-negative baby|both parents are Rh-negative|the mother has blood group AB|She can make antibodies after the first Rh-positive baby. They cross the placenta and break the red cells of the next one.
bl-neutrophil|Which white blood cells are the most common?|Neutrophils|Lymphocytes|Monocytes|Basophils|They make up 60–65 % of the white cells and eat bacteria. Basophils are the rarest, 0.5–1 %.
bl-basophil|Which white blood cells give out histamine, serotonin and heparin?|Basophils|Neutrophils|Monocytes|Lymphocytes|These substances take part in inflammation.
bl-rbc|How long does a red blood cell live on average?|120 days|12 days|60 days|1 year|Old red cells are broken down in the spleen, which is called their graveyard.
blood-clotting|Which enzyme turns fibrinogen into fibrin?|Thrombin|Prothrombin|Heparin|Pepsin|Thrombin is made from prothrombin by thrombokinase. The fibrin threads trap the blood cells.
blood-clotting|Which ion is needed for blood to clot?|Calcium|Chloride|Iodide|Potassium|Many steps of the clotting chain do not run without Ca²⁺.
blood-plasma|Which plasma protein does most to keep the osmotic balance of blood?|Albumin|Fibrinogen|Globulin|Myoglobin|Globulins mainly defend the body and fibrinogen is for clotting.
hepatic-portal-vein|The hepatic portal vein brings blood from the gut to the|liver|heart|kidneys|spleen|The liver takes up nutrients from the gut before the blood reaches the rest of the body.
double-circulation|Which path is the pulmonary circulation?|Right ventricle → lungs → left atrium|Left ventricle → body → right atrium|Right atrium → body → left ventricle|Left atrium → lungs → right ventricle|The other loop, left ventricle → body → right atrium, is the systemic circulation.
blood-pressure|A repeated blood pressure of 140/90 mm Hg or more is called|hypertension|hypotension|angina|normal|A normal reading is about 120/80 mm Hg. High pressure harms the heart, brain and kidneys.
vessel-wall|Which layer is much thinner in a vein than in an artery?|Tunica media|Tunica intima|Endothelium|Basement membrane|The tunica media is smooth muscle and elastic fibres. Veins carry blood at low pressure and need less of it.
pct|Where in the nephron is 70–80 % of the water and electrolytes taken back?|Proximal convoluted tubule|Loop of Henle|Distal convoluted tubule|Collecting duct|Its cells have a brush border that makes the surface very large. Nearly all glucose and amino acids return here too.
ascending-limb|Which part of the loop of Henle lets salts out but almost no water?|Ascending limb|Descending limb|Both limbs equally|Neither limb|The descending limb does the opposite: it lets water out. Together they make the medulla salty.
filtration|In a healthy person the kidneys filter about how much plasma each minute?|125 mL|12 mL|500 mL|1200 mL|That is 180 litres a day; about 99 % of it is taken back.
jga|When the filtration rate falls, the cells of the juxtaglomerular apparatus release|renin|ADH|ANF|aldosterone|Renin starts the chain that makes angiotensin II, which raises the blood pressure in the glomerulus.
adh|What does ADH do in the kidney?|It makes the last parts of the tubule take back more water|It stops the reabsorption of water|It lowers the blood pressure|It breaks down urea|With little ADH, a person passes a lot of dilute urine.
anf|ANF from the heart|widens blood vessels and lowers blood pressure|narrows blood vessels and raises blood pressure|makes the kidney release renin|raises blood sugar|It works against the renin–angiotensin mechanism.
raas|Angiotensin II makes the adrenal cortex release|aldosterone|adrenaline|thyroxine|insulin|Aldosterone makes the distal tubule take back Na⁺ and water, so blood pressure rises.
juxtamedullary-nephron|Juxtamedullary nephrons are different because their loop of Henle|is long and runs deep into the medulla|is missing|is very short|lies in the renal pelvis|They are the minority. The vasa recta beside their long loops help to make concentrated urine.
nitrogen-wastes|Humans get rid of nitrogen mainly as|urea|ammonia|uric acid|guanine|So we are ureotelic. Urea is made in the liver from ammonia.
countercurrent|How concentrated does the inner medulla of the human kidney become?|About 1200 mOsm/L|About 300 mOsm/L|About 600 mOsm/L|About 3000 mOsm/L|It rises from 300 in the cortex to 1200, so urine can be about four times as concentrated as the first filtrate.
haemodialysis|Why is heparin added to blood that goes into an artificial kidney?|To stop it clotting|To remove urea|To add oxygen|To kill bacteria|Anti-heparin is added before the cleaned blood goes back into the vein.
alveoli|Where does the exchange of gases in the lungs mainly happen?|Alveoli|Bronchi|Trachea|Pleura|Their walls are very thin and together they have a very large surface.
rhythm-centre|The centre that sets the rhythm of breathing lies in the|medulla|cerebellum|thalamus|cerebral cortex|The pneumotaxic centre in the pons can change this rhythm.
pneumotaxic-centre|A signal from the pneumotaxic centre in the pons|makes each breath in shorter|makes each breath in longer|stops the diaphragm for good|has no effect on the rate|Shorter breaths in mean more breaths in a minute.
chemosensitive-area|The chemosensitive area near the rhythm centre reacts strongly to|carbon dioxide and hydrogen ions|oxygen|nitrogen|carbon monoxide|Oxygen has little part in the control of the breathing rhythm.
diaphragm|What happens to the diaphragm when you breathe in?|It contracts and flattens|It relaxes and flattens|It contracts and domes up|It does not move|The chest gets longer from top to bottom, the pressure in the lungs falls and air flows in.
red-blood-cells|How is most oxygen carried in the blood?|As oxyhaemoglobin|Dissolved in plasma|As bicarbonate|As carbaminohaemoglobin|About 97 % is bound to haemoglobin in red cells and 3 % is dissolved in plasma.
red-blood-cells|How is most carbon dioxide carried in the blood?|As bicarbonate|As carbaminohaemoglobin|Dissolved in plasma|As carbon monoxide|About 70 % travels as bicarbonate, 20–25 % on haemoglobin and 7 % dissolved.
red-blood-cells|Which condition makes haemoglobin give up its oxygen more easily?|High CO₂, more H⁺ and more heat|Low CO₂ and less H⁺|High oxygen and less heat|Low temperature|These are the conditions in working tissues. The oxygen curve moves to the right.
emphysema|In emphysema|the walls of the alveoli are damaged|the bronchi are inflamed and narrow|the lungs fill with dust fibres|the pleura fills with air|There is less surface for gas exchange. Smoking is a main cause.
asthma|Wheezing in asthma is caused by|inflamed bronchi and bronchioles|broken walls of the alveoli|a torn diaphragm|a blocked nose|The narrowed airways make breathing out hard.
epiglottis|What keeps food out of the larynx when you swallow?|Epiglottis|Soft palate|Vocal cords|Thyroid cartilage|This flap of elastic cartilage covers the glottis.
cerebellum|Which part of the brain keeps balance and smooth movements?|Cerebellum|Thalamus|Hypothalamus|Corpus callosum|Its folded surface gives room for many more neurons.
hypothalamus|Body temperature, hunger and thirst are controlled by the|hypothalamus|thalamus|cerebellum|pons|It also makes hormones that control the pituitary.
corpus-callosum|What joins the left and right cerebral hemispheres?|Corpus callosum|Corpora quadrigemina|Pons|Limbic system|It is a broad band of nerve fibres. The corpora quadrigemina are part of the midbrain.
medulla|Which part of the brain controls breathing, heart reflexes and gastric juice?|Medulla oblongata|Cerebrum|Thalamus|Midbrain|It is the lowest part of the brain and goes on into the spinal cord.
thalamus|Which part passes most sensory and motor signals on to the cerebrum?|Thalamus|Medulla|Cerebellum|Pineal gland|The cerebrum wraps around it.
dura-mater|The outermost covering of the brain is the|dura mater|pia mater|arachnoid|white matter|From outside in: dura mater, arachnoid, pia mater. The pia touches the brain.
nerve-impulse|An impulse begins when the membrane suddenly lets in|sodium ions|potassium ions|chloride ions|calcium ions|Na⁺ rushes in and the inside becomes positive. Then K⁺ leaves and the resting state returns.
nerve-impulse|In a resting axon the outside of the membrane is|positive|negative|neutral|changing all the time|The pump sends out 3 Na⁺ for every 2 K⁺ it brings in, and the membrane leaks K⁺ much more than Na⁺.
node-of-ranvier|The gap between two neighbouring myelin sheaths is a|node of Ranvier|synaptic cleft|Nissl body|dendrite|The impulse jumps from node to node, so it travels faster.
chemical-synapse|Neurotransmitters wait in the axon end inside|synaptic vesicles|Nissl’s granules|the myelin sheath|the synaptic cleft|The impulse makes the vesicles join the membrane and empty into the cleft.
nissl-granules|Nissl’s granules are found in|the cell body and dendrites|the axon only|the synaptic knob|the myelin sheath|The axon has none.
sympathetic-parasympathetic|Which is an effect of the sympathetic nerves?|A faster heartbeat|More saliva|A narrower pupil|Faster movement of the gut|They prepare the body for effort. The other three come from the parasympathetic side.
pns-divisions|The somatic nervous system sends impulses to|skeletal muscles|smooth muscles only|the heart|glands|Involuntary organs and smooth muscles get theirs from the autonomic system.
cranial-nerves|How many pairs of cranial nerves do humans have?|12|10|31|33|31 is the number of pairs of spinal nerves.
nerve-fibres|Afferent nerve fibres carry impulses|from the organs to the CNS|from the CNS to the organs|between two muscles|inside the brain only|Efferent fibres carry them the other way.
spinal-roots|A spinal nerve is made when|a dorsal and a ventral root join|two dorsal roots join|two ventral roots join|a cranial nerve leaves the skull|The dorsal root is sensory and the ventral root is motor.
z-line|A sarcomere is the part of a myofibril between two|Z lines|M lines|H zones|A bands|It is the unit that shortens when a muscle contracts.
a-band|When a muscle contracts, which band keeps its length?|A band|I band|H zone|The whole sarcomere|The thin filaments slide over the thick ones, so the I band and the H zone get shorter.
troponin|To which protein does calcium bind to start a contraction?|Troponin|Myosin|Tropomyosin|Myoglobin|This moves tropomyosin away and uncovers the places on actin where myosin binds.
sarcoplasmic-reticulum|Where is calcium stored in a muscle fibre?|Sarcoplasmic reticulum|Mitochondria|Sarcolemma|Nucleus|A signal from the motor nerve lets it out; it is pumped back when the muscle relaxes.
red-white-fibres|Red muscle fibres are red because they are rich in|myoglobin|haemocyanin|melanin|glycogen|They also have many mitochondria and work for a long time without tiring.
pivot-joint|Which kind of joint lies between the atlas and the axis?|Pivot joint|Hinge joint|Saddle joint|Ball and socket joint|It lets you turn your head from side to side.
saddle-joint|The joint between the carpal and metacarpal of the thumb is a|saddle joint|gliding joint|pivot joint|hinge joint|It lets the thumb touch the other fingers.
cervical-vertebrae|How many cervical vertebrae does almost every mammal have, humans included?|7|5|12|33|A human has 12 thoracic and 5 lumbar vertebrae below them.
axial-skeleton|How many bones form the axial skeleton of an adult?|80|126|206|64|The other 126 bones belong to the appendicular skeleton.
true-ribs|Which ribs are the true ribs?|Pairs 1 to 7|Pairs 8 to 10|Pairs 11 and 12|All 12 pairs|Their own cartilage joins them to the sternum. Pairs 8–10 are false ribs and 11–12 are floating.
gout|Gout is caused by crystals of|uric acid|calcium oxalate|cholesterol|urea|They collect in the joints and make them swell and hurt.
osteoporosis|A common cause of osteoporosis in older women is less|oestrogen|insulin|thyroxine|adrenaline|Bone mass falls and bones break more easily.
myasthenia-gravis|Myasthenia gravis is an autoimmune disorder that affects the|neuromuscular junction|bone marrow|joint cartilage|Z lines|The skeletal muscles tire, get weak and may be paralysed.
tetany|Rapid muscle spasms in tetany come from low blood|calcium|sodium|glucose|iron|Low parathyroid hormone is one cause of low calcium.
muscle-external-intercostals|When the external intercostal muscles contract, the ribs and sternum|move up and outwards|move down and inwards|stay still|move only backwards|The chest gets wider and air flows into the lungs.
muscle-diaphragm|Which muscle parts the chest from the abdomen?|Diaphragm|Rectus abdominis|Psoas major|Serratus anterior|It does most of the work of quiet breathing.
muscular-system|Muscles make up about how much of the body weight of an adult?|40–50 %|10–15 %|20–25 %|70–80 %|Muscle tissue comes from the mesoderm.
biceps-brachii|Which muscle works against the biceps at the elbow?|Triceps brachii|Deltoid|Pectoralis major|Sartorius|The biceps bends the elbow and the triceps straightens it.
gastrocnemius|Which muscle lifts the heel when you stand on your toes?|Gastrocnemius|Tibialis anterior|Rectus femoris|Sartorius|It pulls on the heel bone through the Achilles tendon.
masseter|Which muscle closes the jaw when you chew?|Masseter|Buccinator|Platysma|Sternocleidomastoid|The temporalis helps it.
stomach|Which cells of the stomach make hydrochloric acid?|Parietal (oxyntic) cells|Chief (peptic) cells|Goblet cells|Kupffer cells|They also make the intrinsic factor, which is needed to absorb vitamin B₁₂.
digestive-enzymes|Which of these digestive juices contains no enzyme?|Bile|Saliva|Gastric juice|Pancreatic juice|Bile salts break fat into small drops and switch on lipases.
digestive-enzymes|Trypsinogen is switched on by|enterokinase|hydrochloric acid|bile salts|amylase|Enterokinase comes from the lining of the intestine. Trypsin then switches on the other pancreatic enzymes.
teeth-formula|What is the dental formula of an adult human?|2123/2123|2102/2102|3142/3143|2133/2133|2 incisors, 1 canine, 2 premolars and 3 molars in each half of a jaw: 32 teeth.
gall-bladder|Where is bile made?|Liver|Gall bladder|Pancreas|Duodenum|The gall bladder only stores it and makes it thicker.
lacteal|Digested fats leave the villus mainly through the|lacteal|capillary|goblet cell|crypt of Lieberkühn|They travel as chylomicrons in the lymph. Glucose and amino acids go into the blood.
duodenum|The hepato-pancreatic duct opens into the|duodenum|stomach|ileum|caecum|The sphincter of Oddi guards the opening.
gi-hormones|Which hormone makes the pancreas release water and bicarbonate?|Secretin|Gastrin|CCK|GIP|CCK makes the pancreas release enzymes and the gall bladder release bile.
pem|Kwashiorkor comes from food that has|enough energy but too little protein|too little of both|too much protein|no vitamins|Too little of both, in babies under one year, causes marasmus.
thyroid-hormones|Which element is needed to make thyroid hormones?|Iodine|Iron|Calcium|Zinc|Too little iodine in the food makes the gland swell: goitre.
pth|What does parathyroid hormone do?|It raises blood calcium|It lowers blood calcium|It raises blood sugar|It lowers blood sugar|It takes calcium from bone and saves it in the kidney. Calcitonin from the thyroid does the opposite.
beta-cells|Which cells of the pancreas make insulin?|β-cells|α-cells|Acinar cells|Goblet cells|The α-cells make glucagon, which raises blood sugar.
glucagon|Glucagon acts mainly on the|liver|kidneys|heart|spleen|It makes the liver break glycogen down into glucose.
melatonin|Which gland makes melatonin, the hormone of the daily rhythm?|Pineal gland|Thymus|Pituitary gland|Parathyroid gland|It helps to set the 24-hour rhythm of sleep and temperature.
posterior-pituitary-hormones|Where are oxytocin and vasopressin made?|Hypothalamus|Posterior pituitary|Anterior pituitary|Adrenal cortex|The posterior pituitary only stores them and lets them out.
hormone-action|Which hormones act mainly on receptors inside the cell?|Steroid hormones|Protein hormones|Peptide hormones|Adrenaline|They pass through the membrane and switch genes on or off. Protein hormones stay outside and use second messengers.
graves|Graves’ disease is a form of|hyperthyroidism|hypothyroidism|diabetes|adrenal failure|The thyroid grows and makes too much hormone; the eyes may stand out.
addisons|Addison’s disease comes from too little hormone from the|adrenal cortex|thyroid|pancreas|pineal gland|Weakness and tiredness follow. Too much cortisol causes Cushing’s syndrome.
diabetes-insipidus|A person with diabetes insipidus passes a lot of dilute urine because of too little|ADH|insulin|glucagon|cortisol|There is no sugar in this urine. Too little insulin causes diabetes mellitus.
thymosin|Thymosins help the development of|T-lymphocytes|red blood cells|platelets|neurons|The thymus shrinks with age, so the defence of old people is weaker.
rep-leydig-cell|Which cells of the testis make testosterone?|Leydig cells|Sertoli cells|Spermatogonia|Spermatids|They lie between the seminiferous tubules.
rep-sertoli-cell|What do Sertoli cells do?|Feed the developing sperms|Make testosterone|Store sperms|Move sperms to the epididymis|They line the seminiferous tubules with the germ cells.
rep-scrotum|Compared with the rest of the body, the testes are|2–2.5 °C cooler|2–2.5 °C warmer|10 °C cooler|just as warm|Sperms need this lower temperature to form.
rep-spermatogenesis|How many sperms come from one primary spermatocyte?|4|1|2|8|Two divisions of meiosis give four spermatids. In oogenesis only one ovum forms.
rep-menstrual-cycle|What triggers ovulation in the middle of the menstrual cycle?|A sudden rise in LH|A sudden fall in LH|A rise in progesterone|A rise in prolactin|This LH surge breaks the Graafian follicle, about day 14 of a 28-day cycle.
rep-corpus-luteum|After ovulation the corpus luteum makes a lot of|progesterone|testosterone|prolactin|oxytocin|Progesterone keeps the endometrium ready for an embryo.
rep-fertilisation|Where does fertilisation normally happen?|Ampulla of the uterine tube|Uterus|Cervix|Ovary|The embryo then travels to the uterus and settles there about a week later.
rep-oogenesis|When does the secondary oocyte finish its second meiotic division?|When a sperm enters it|Before birth|At puberty|When it leaves the ovary|This gives the ovum and the second polar body.
rep-implantation|At which stage does the embryo settle in the wall of the uterus?|Blastocyst|Zygote|Morula|Foetus|Its outer layer, the trophoblast, attaches to the endometrium.
rep-placenta|Which hormone is made only during pregnancy?|hCG|FSH|LH|GnRH|The placenta makes hCG and hPL. Pregnancy tests look for hCG.
rep-parturition|Which hormone causes strong contractions of the uterus at birth?|Oxytocin|Progesterone|Relaxin|hCG|The foetus and placenta start the first weak contractions, and these make the pituitary release oxytocin.
rep-lactation|The first milk, colostrum, protects the baby because it has a lot of|antibodies|haemoglobin|red blood cells|bile salts|They are mostly IgA and give passive immunity.
iud|How do copper-releasing IUDs work?|Copper ions make sperms move less and fertilise less|They stop ovulation|They block the vas deferens|They close the uterine tubes|They also make more phagocytes eat sperms inside the uterus.
contraceptive-pills|“Saheli” is special because it is|non-steroidal and taken once a week|steroidal and taken daily|an injection|a copper device|It was developed at CDRI in Lucknow.
ivf|In ZIFT, a zygote or early embryo is placed in the|uterine tube|uterus|ovary|cervix|Embryos with more than 8 cells go into the uterus instead (IUT).
sti|Which of these infections cannot be fully cured?|Genital herpes|Gonorrhoea|Syphilis|Chlamydiasis|Hepatitis B and HIV infection are the other two. The rest can be cured when found early.
amniocentesis|In India, amniocentesis is banned when it is used to|find the sex of the foetus|test for Down syndrome|test for haemophilia|test for sickle-cell anaemia|The ban is there to stop the killing of female foetuses.
lymphoid-organs|Which pair are the primary lymphoid organs?|Bone marrow and thymus|Spleen and tonsils|Lymph nodes and spleen|Appendix and tonsils|Lymphocytes form and mature there. In the secondary organs they meet antigens.
lymph-thymus|Where do T-lymphocytes mature?|Thymus|Spleen|Bone marrow|Lymph nodes|B-lymphocytes mature in the bone marrow.
spleen|Which organ filters the blood and stores many red cells?|Spleen|Thymus|Tonsil|Appendix|It is a large bean-shaped organ and traps microbes in the blood.
malt|About how much of the body’s lymphoid tissue is MALT?|50 %|5 %|20 %|90 %|It lies in the lining of the airways, the gut and the urinary and genital tracts.
lymph-fluid|How does lymph differ from blood?|It has no red blood cells|It has no lymphocytes|It has more proteins|It has no water|It is tissue fluid on its way back to the veins, with fewer proteins than plasma.
thoracic-duct|The thoracic duct empties lymph into veins at the|left side of the neck|right side of the neck|groin|liver|It drains both legs, the abdomen and the left side above. The right duct drains only the right side above.
eye-fovea|At the fovea the retina has|only cones|only rods|rods and cones equally|no light-sensitive cells|This is where the picture is the sharpest.
eye-optic-nerve|Why is there a blind spot?|There are no rods or cones where the optic nerve leaves|The lens blocks the light there|The cornea is thicker there|Only rods are found there|It lies on the nose side of the fovea.
eye-iris|What changes the size of the pupil?|Iris|Cornea|Sclera|Retina|Its muscle fibres make the pupil smaller in bright light.
eye-ciliary-body|What changes the shape of the lens when you look at something near?|Ciliary body|Sclera|Vitreous|Optic nerve|Its muscle contracts, the ligaments go slack and the lens gets rounder.
eye-retina|Which cells of the retina work in dim light?|Rods|Cones|Bipolar cells|Ganglion cells|They hold rhodopsin, which is made from vitamin A. Cones are for daylight and colour.
ear-stapes|Which ear bone fits into the oval window?|Stapes|Malleus|Incus|Hyoid|The malleus is attached to the ear drum and the incus lies between them.
ear-organ-of-corti|The hair cells that detect sound are in the|organ of Corti|semicircular canals|ear drum|Eustachian tube|It sits on the basilar membrane of the cochlea.
ear-eustachian-tube|What keeps the pressure on both sides of the ear drum the same?|Eustachian tube|Cochlea|Oval window|Pinna|It joins the middle ear to the pharynx. Swallowing opens it.
ear-semicircular-canals|Which part of the ear senses turning of the head?|Semicircular canals|Cochlea|Ear drum|Malleus|The three canals stand at right angles. The utricle and saccule sense the position of the head.
ear-cochlea|Which part of the inner ear is for hearing?|Cochlea|Utricle|Saccule|Semicircular canals|The other three keep the balance of the body.
ti-squamous|Which epithelium lines the blood vessels and the alveoli?|Simple squamous|Simple columnar|Ciliated|Compound|It is one layer of flat cells, thin enough for substances to pass.
ti-ciliated|Where is ciliated epithelium found?|Bronchioles and uterine tubes|Blood vessels and alveoli|Skin and mouth|Stomach and gall bladder|The cilia push mucus or the ovum in one direction.
ti-dense-regular|What does a tendon join?|Muscle to bone|Bone to bone|Muscle to muscle|Bone to skin|A ligament joins bone to bone. Both are dense regular tissue.
ti-cardiac|What joins heart muscle cells so that they beat together?|Intercalated discs|Tendons|Synapses|Desmosomes of the skin|They hold gap junctions that pass the signal from cell to cell.
ti-junctions|Which junctions let ions and small molecules pass between cells?|Gap junctions|Tight junctions|Adhering junctions|Z lines|Tight junctions stop leaks and adhering junctions hold cells together.
ti-smooth|Which muscle tissue has spindle-shaped fibres without bands?|Smooth muscle|Skeletal muscle|Cardiac muscle|All three|It works without your will, as in the walls of the gut and blood vessels.
ti-neuroglia|What do neuroglial cells do?|Protect and support neurons|Carry impulses over long distances|Contract|Make red blood cells|They make up more than half of the volume of nervous tissue.
`;
/** [{ key, id, q, right, wrong: [3], why }] */
export const QUESTIONS = Q.trim().split('\n').map(l => { const [id, q, right, a, b, c, why] = l.split('|'); return { key: id + ':' + q.length, id, q, right, wrong: [a, b, c], why }; });
