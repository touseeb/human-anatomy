// Builds the lesson pages (learn/*.html, one per topic, made from the same cards as the app) and sitemap.xml.
// Search engines and link previews cannot see inside the 3D view; these pages are what they show.
//   node tools/pages.mjs                 after any change to a *-data.js file
//   node tools/pages.mjs shots [n/of]    pictures of the 3D views → learn/img (needs the preview on port 5173 and Playwright); 1/3, 2/3, 3/3 = run three at once
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { inNeet } from '../syllabus.js';
import { NAMES } from '../menu.js';
const SITE = 'https://touseeb.github.io/human-anatomy/'; // also in index.html
const ORGAN = { eyes: 'eyes', ear: 'ear', heart: 'heart', lungs: 'lungs', brain: 'brain', kidney: 'kidney', lymph: 'lymph', bones: 'bone', endocrine: 'endo', digestive: 'digestive', vessels: 'vessel', blood: 'vessel', muscles: 'muscle', nerves: 'nerves', reproductive: '', topics: '' };
const cards = new Map();
for (const [f, organ] of Object.entries(ORGAN)) for (const list of Object.values(await import(`../${f}-data.js`))) if (Array.isArray(list)) for (const s of list) if (s.id) cards.set(s.id, { ...s, organ: s.organ ?? organ });
const at = (organ, ...levels) => [...cards.values()].filter(s => s.organ === organ && s.levels.some(l => levels.includes(l))).map(s => s.id);
const kind = (organ, ...kinds) => [...cards.values()].filter(s => s.organ === organ && kinds.includes(s.kind)).map(s => s.id);
const w = s => s.trim().split(/\s+/);

// [file name, title, one sentence, where "Open in 3D" goes (and the picture), its cards]. A card that is listed twice stays on its first page.
const PAGES = [
  ['heart-conduction-ecg', 'Conducting system of the heart and the ECG', 'How the SA node starts every beat, how the signal reaches the ventricles, and what the P, QRS and T waves of an ECG show.', 'sa-node', w('sa-node av-node av-bundle purkinje-fibres ecg')],
  ['heart-chambers-valves', 'Chambers and valves of the heart', 'The four chambers, the valves between them, the septa and the cords that hold the valves shut.', 'heart/inside', [...w('right-atrium right-ventricle left-atrium left-ventricle'), ...at('heart', 2)]],
  ['heart-disorders', 'Disorders of the circulatory system', 'High blood pressure, coronary artery disease, angina, heart failure and varicose veins, explained simply.', 'left-coronary', w('hypertension coronary-artery-disease angina heart-failure left-coronary right-coronary varicose-veins')],
  ['human-heart', 'Human heart: structure and great vessels', 'The outside of the heart: its covering, and the large arteries and veins that enter and leave it.', '', at('heart', 0, 1)],
  ['double-circulation', 'Double circulation of blood', 'The path of blood through the lungs and through the body, step by step, and the hepatic portal system.', 'vessel/double-circulation', [...w('double-circulation portal-system'), ...at('vessel', 3)]],
  ['blood-cells', 'Blood: plasma, blood cells, blood groups and clotting', 'What blood is made of, what each kind of blood cell does, how ABO and Rh groups work, and how blood clots.', 'vessel/blood-cells', w('blood-plasma bl-rbc bl-neutrophil bl-eosinophil bl-basophil bl-lymphocyte bl-monocyte bl-platelets blood-groups blood-clotting')],
  ['blood-vessels', 'Arteries, veins and capillaries', 'How arteries, veins and capillaries differ, what their walls are made of, and what blood pressure means.', 'vessel/vessels', w('vascular-system artery-vs-vein capillaries vessel-wall blood-pressure')],
  ['main-arteries', 'Main arteries of the human body', 'The named arteries from the aorta to the hands and feet, and what each one supplies.', 'descending-aorta', kind('vessel', 'Artery')],
  ['main-veins', 'Main veins of the human body', 'The named veins that bring blood back to the heart, and where each one runs.', 'v-ivc', kind('vessel', 'Vein')],

  ['control-of-breathing', 'Control of breathing', 'The breathing centres in the brain stem and the sensors that watch carbon dioxide, acid and oxygen.', 'rhythm-centre', w('rhythm-centre pneumotaxic-centre chemosensitive-area chemoreceptors')],
  ['lung-disorders', 'Disorders of the respiratory system', 'Asthma, emphysema and occupational lung disease: what goes wrong and why breathing gets hard.', 'emphysema', w('asthma emphysema fibrosis')],
  ['nose-throat-larynx', 'Nose, pharynx and larynx', 'The way air takes before it reaches the lungs: nostrils, nasal chamber, pharynx, epiglottis and larynx.', 'lungs/nose-throat', w('nostrils nasal-chamber pharynx glottis epiglottis larynx')],
  ['bronchial-tree', 'Trachea, bronchi and bronchioles', 'How the windpipe branches again and again until it reaches the air sacs.', 'lungs/airways', w('trachea primary-bronchi secondary-bronchi tertiary-bronchi bronchioles')],
  ['alveoli-gas-exchange', 'Alveoli and exchange of gases', 'Where oxygen enters the blood and carbon dioxide leaves it, and how thin the wall between them is.', 'lungs/alveoli', [...at('lungs', 3), ...w('lung-arteries lung-veins')]],
  ['human-lungs', 'Human lungs and the muscles of breathing', 'The lobes of the lungs, the pleura, and how the diaphragm and the ribs pull air in and push it out.', 'lungs/lungs', at('lungs', 0, 1)],

  ['neuron-structure', 'Structure of a neuron', 'Cell body, dendrites, axon and myelin sheath, and the kinds of neurons.', 'brain/neuron', w('neuron cell-body nissl-granules dendrites axon myelin-sheath schwann-cell node-of-ranvier non-myelinated multipolar bipolar unipolar')],
  ['nerve-impulse-synapse', 'Nerve impulse and synapse', 'How a signal runs along an axon and how it crosses to the next cell.', 'chemical-synapse', w('nerve-impulse synaptic-knob chemical-synapse electrical-synapse')],
  ['reflex-arc', 'Reflex action and the reflex arc', 'Why you pull your hand away before you feel the pain: the five parts of a reflex arc.', 'brain/reflex-arc', at('brain', 5)],
  ['spinal-cord', 'Spinal cord', 'Grey matter, white matter, roots and ganglia of the spinal cord, and the bones that protect it.', 'brain/spinal-cord', ['spinal-cord', ...at('brain', 3).filter(i => i !== 'dura-mater')]],
  ['inside-the-brain', 'Inside the brain: forebrain, midbrain and hindbrain', 'The brain cut in half: thalamus, hypothalamus, limbic system, brain stem and ventricles.', 'brain/inside', at('brain', 2)],
  ['human-brain', 'Human brain: main parts and coverings', 'The cerebrum and its cortex, and the three coverings that protect the brain.', 'brain/brain', at('brain', 0, 1)],
  ['peripheral-nervous-system', 'Peripheral nervous system', 'Cranial and spinal nerves, somatic and autonomic parts, and sympathetic against parasympathetic action.', 'nerves/nerves', w('nerves-system pns-divisions sympathetic-parasympathetic nerve-fibres cranial-nerves vagus-nerve spinal-roots sympathetic-trunk intercostal-nerves')],
  ['nerves-of-arm-and-leg', 'Nerves of the arm and leg', 'The large nerves of the limbs, from the brachial and lumbosacral plexus to the hand and foot.', 'nerves/leg', kind('nerves', 'Nerve')],

  ['nephron', 'Nephron: structure and parts', 'The working unit of the kidney, from Bowman’s capsule to the collecting duct, with its blood vessels.', 'kidney/nephron', ['nephron', ...at('kidney', 3).filter(i => !/^(cortex|renal-medulla|filtration|reabsorption|secretion|countercurrent|jga)$/.test(i))]],
  ['urine-formation', 'How urine is formed', 'Filtration, reabsorption, secretion and the countercurrent mechanism, and the wastes the body removes.', 'filtration', w('filtration reabsorption secretion countercurrent urine micturition nitrogen-wastes other-organs')],
  ['kidney-regulation', 'Regulation of kidney function', 'How ADH, the renin–angiotensin system, aldosterone and ANF keep water, salt and blood pressure steady.', 'jga', w('jga adh raas aldosterone-link anf')],
  ['kidney-disorders', 'Disorders of the kidney, dialysis and transplant', 'Uraemia, kidney stones and glomerulonephritis, and how haemodialysis and a transplant help.', 'renal-calculi', kind('kidney', 'Disorder')],
  ['kidney-structure', 'Internal structure of the kidney', 'A kidney cut open: cortex, medulla, renal columns, calyces and pelvis.', 'kidney/inside', [...w('capsule cortex renal-medulla renal-columns calyces renal-pelvis hilum renal-artery renal-vein')]],
  ['urinary-system', 'Human urinary system', 'Kidneys, ureters, bladder and urethra: where they lie and what each one does.', 'kidney/kidneys', at('kidney', 0, 1)],

  ['axial-skeleton', 'Axial skeleton: skull, vertebral column, sternum and ribs', 'The 80 bones along the middle of the body.', 'axial-skeleton', w('skeleton axial-skeleton cranium facial-bones ear-ossicles hyoid cervical-vertebrae thoracic-vertebrae lumbar-vertebrae sacrum coccyx sternum true-ribs false-ribs floating-ribs')],
  ['appendicular-skeleton', 'Appendicular skeleton: limbs and girdles', 'The 126 bones of the shoulder girdle, arms, hip and legs.', 'appendicular-skeleton', w('appendicular-skeleton clavicle scapula humerus radius ulna carpals metacarpals phalanges-hand hip-bone femur patella tibia fibula tarsals metatarsals phalanges-foot')],
  ['joints', 'Types of joints', 'Fibrous, cartilaginous and synovial joints, with a real example of each in the body.', 'bone/joints', kind('bone', 'Joint')],
  ['knee-joint', 'Knee joint: ligaments, menisci and cartilage', 'The parts that hold the largest joint of the body together and keep it smooth.', 'medial-meniscus', kind('bone', 'Knee tissue')],
  ['muscle-contraction', 'Muscle contraction: the sliding filament theory', 'How calcium, actin and myosin shorten a muscle, and how red and white fibres differ.', 'bone/muscle', w('sliding-filament calcium cross-bridges troponin tropomyosin actin myosin movement-types muscle-types red-white-fibres')],
  ['muscle-fibre-sarcomere', 'Muscle fibre and sarcomere', 'A muscle fibre cut open: myofibrils, the bands and lines of a sarcomere, and its membranes.', 'bone/muscle', at('bone', 3)],
  ['bone-muscle-disorders', 'Disorders of muscles and bones', 'Myasthenia gravis, muscular dystrophy, tetany, arthritis, osteoporosis and gout.', 'femoral-cartilage', kind('bone', 'Disorder')],
  ['muscles-head-neck', 'Muscles of the head, face and neck', 'The muscles that move the face, eyes, jaw, tongue, throat and neck, with the action of each.', 'muscle/head-neck', kind('muscle', 'Face', 'Eye', 'Tongue and throat', 'Neck')],
  ['muscles-trunk', 'Muscles of the back, chest and abdomen', 'The muscles that hold you upright, move the ribs and support the belly, with the action of each.', 'muscle/trunk', kind('muscle', 'Back', 'Chest', 'Abdomen')],
  ['muscles-arm', 'Muscles of the shoulder, arm and hand', 'The muscles from the shoulder to the fingers, with the action of each.', 'muscle/arm', kind('muscle', 'Shoulder', 'Arm', 'Forearm', 'Hand')],
  ['muscles-leg', 'Muscles of the hip, thigh, leg and foot', 'The muscles you stand, walk and run with, and the action of each.', 'muscle/leg', kind('muscle', 'Hip and thigh', 'Leg', 'Foot')],
  ['muscular-system', 'Human muscular system', 'What muscles have in common, and how they pull on the skeleton.', 'muscle/muscles', w('muscular-system')],

  ['adrenal-gland', 'Adrenal gland: cortex, medulla and their hormones', 'The layers of the adrenal gland and what cortisol, aldosterone and adrenaline do.', 'endo/adrenal-gland', [...w('adrenal-gland adrenal-cortex-hormones adrenaline'), ...at('endo', 3)]],
  ['pancreas-insulin-glucagon', 'Pancreas, insulin and glucagon', 'The islets of Langerhans, how two hormones keep blood sugar steady, and what happens in diabetes.', 'endo/islet', w('pancreas islets alpha-cells beta-cells insulin glucagon diabetes-mellitus')],
  ['pituitary-hypothalamus', 'Hypothalamus and pituitary gland', 'How the hypothalamus controls the pituitary, and what the hormones of both pituitary lobes do.', 'adenohypophysis', w('hypothalamus-gland adenohypophysis anterior-pituitary-hormones neurohypophysis posterior-pituitary-hormones feedback-loop gigantism-dwarfism diabetes-insipidus')],
  ['hormones', 'Hormones and how they act', 'The main human hormones, where they come from, and how they change a cell.', 'endo/glands', w('hormone-action thyroid-hormones pth thymosin melatonin testosterone oestrogen-progesterone other-hormones')],
  ['endocrine-disorders', 'Disorders of the endocrine glands', 'Goitre, cretinism, Graves’ disease, Addison’s disease and Cushing’s syndrome: too little or too much of a hormone.', 'thyroid', w('goitre cretinism graves addisons cushings tetany-endo')],
  ['endocrine-glands', 'Human endocrine glands', 'Where the ductless glands lie in the body and what each one makes.', 'endo/glands', at('endo', 0, 1)],

  ['teeth-tongue-salivary-glands', 'Teeth, tongue and salivary glands', 'The four kinds of teeth, the dental formula, the tongue and the glands that make saliva.', 'digestive/mouth', at('digestive', 2).concat('teeth-formula')],
  ['villus-absorption', 'Villus and absorption of food', 'How the finger-like villi of the small intestine take up digested food.', 'digestive/villus', at('digestive', 3).concat('absorption')],
  ['digestion-of-food', 'Digestion of food: enzymes, hormones and the gut wall', 'Which enzyme works where, how the gut wall is built, and how hormones control digestion.', 'stomach', w('gut-wall peristalsis digestive-enzymes gi-hormones')],
  ['digestive-disorders', 'Disorders of the digestive system', 'Jaundice, vomiting, diarrhoea, constipation, indigestion and malnutrition.', 'liver', kind('digestive', 'Disorder')],
  ['digestive-system', 'Human digestive system', 'The path of food from the mouth to the rectum, with the liver, gall bladder and pancreas.', 'digestive/digestive-tract', at('digestive', 0, 1)],

  ['human-eye', 'Structure of the human eye', 'The layers of the eyeball, the lens and the retina, and how the eye makes a picture.', 'eyes/eye-section', at('eyes', 0, 1, 2)],
  ['human-ear', 'Structure of the human ear and how we hear', 'Outer, middle and inner ear, the organ of Corti, and the parts that keep your balance.', 'ear/close-up', [...at('ear', 0, 1, 2), ...w('ear-organ-of-corti ear-hearing')]],
  ['lymph-node', 'Structure of a lymph node', 'A lymph node cut open: where lymph enters, where it is filtered, and where it leaves.', 'lymph/lymph-node', at('lymph', 2)],
  ['lymphatic-system', 'Lymphatic system and lymphoid organs', 'Lymph, lymph vessels, spleen, thymus and tonsils, and their work in immunity.', 'lymph/lymph-organs', [...at('lymph', 0, 1), ...w('lymph-fluid malt lymphoid-organs')]],

  ['epithelial-tissue', 'Epithelial tissue: types and where they are found', 'Squamous, cuboidal, columnar, ciliated, glandular and compound epithelium, and the junctions between cells.', 'tissues/epithelial', ['tissue-system', ...kind('tissues', 'Epithelial tissue')]],
  ['connective-tissue', 'Connective tissue: types and examples', 'Areolar, adipose, dense, cartilage, bone and blood: what they are made of and what they do.', 'tissues/connective', kind('tissues', 'Connective tissue')],
  ['muscle-and-neural-tissue', 'Muscle tissue and neural tissue', 'Skeletal, smooth and cardiac muscle side by side, and the cells of neural tissue.', 'tissues/muscle-neural', kind('tissues', 'Muscle tissue', 'Neural tissue')],

  ['pregnancy-placenta', 'Pregnancy, placenta and birth', 'Implantation, the growing embryo, the placenta and cord, birth and milk.', 'reproductive/pregnancy', [...w('rep-implantation rep-cleavage rep-embryo-development'), ...at('reproductive', 5), ...w('rep-placenta rep-umbilical-cord rep-parturition rep-lactation')]],
  ['menstrual-cycle', 'Menstrual cycle and fertilisation', 'The phases of the 28-day cycle, the hormones behind them, and how egg and sperm meet.', 'rep-endometrium', w('rep-menstrual-cycle rep-menarche rep-fertilisation rep-endometrium rep-myometrium rep-perimetrium')],
  ['gametogenesis', 'Spermatogenesis and oogenesis', 'How sperms and eggs are made, with the testis and the ovary cut open.', 'reproductive/ovary-testis', [...w('rep-spermatogenesis rep-oogenesis rep-seminiferous-tubule rep-sertoli-cell rep-leydig-cell rep-sperm rep-oocyte rep-ovarian-follicle rep-corpus-luteum'), ...at('reproductive', 4)]],
  ['contraception', 'Contraception: methods and how they work', 'Natural, barrier, IUD, pill, implant and surgical methods, and the medical termination of pregnancy.', 'reproductive/birth-control', [...w('contraception iud contraceptive-pills mtp'), ...at('reproductive', 6)]],
  ['infertility-ivf-sti', 'Infertility, IVF, amniocentesis and STIs', 'Assisted reproduction (IVF, GIFT, ICSI), the test on the fluid around the foetus, and infections passed on by sex.', 'rep-uterine-tube', w('infertility ivf gift-icsi amniocentesis sti')],
  ['female-reproductive-system', 'Female reproductive system', 'Ovaries, uterine tubes, uterus, cervix, vagina and mammary glands.', 'reproductive/female-system', w('rep-female-system rep-ovary rep-uterine-tube rep-fimbriae rep-uterus rep-cervix rep-vagina rep-uterine-ligament rep-mammary-gland rep-mammary-lobe rep-lactiferous-duct rep-lactiferous-ampulla')],
  ['male-reproductive-system', 'Male reproductive system', 'Testes, ducts, accessory glands and penis, and the way a sperm takes.', 'reproductive/male-system', [...w('rep-male-system'), ...at('reproductive', 1), ...w('rep-peripheral-zone rep-central-zone rep-transition-zone rep-ejaculatory-duct')]],
];
const pageOf = new Map(); // card → its page
for (const p of PAGES) { p[4] = [...new Set(p[4])].filter(id => { if (!cards.has(id)) throw new Error(`${p[0]}: no card "${id}"`); return !pageOf.has(id) && pageOf.set(id, p[0]); }); if (!p[4].length) throw new Error('empty page ' + p[0]); }
const left = [...cards.keys()].filter(id => !pageOf.has(id));
if (left.length) throw new Error('cards on no page: ' + left.join(' '));
const dir = new URL('../learn/', import.meta.url).pathname.replace(/%20/g, ' ');
fs.mkdirSync(dir + 'img', { recursive: true });

if (process.argv[2] === 'shots') {
  const { chromium } = createRequire('/home/touseeb/Desktop/motion-reel-kit/')('playwright'); // shortcut: Playwright lives in another project of this computer; elsewhere, npm i playwright and change this line
  const [n, of] = (process.argv[3] ?? '1/1').split('/').map(Number);
  const b = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto('http://localhost:5173/#brain/body');
  await p.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('intro'));
  await p.addStyleTag({ content: '.bar, .hud, .card, #ui-fab, .tour-box, .tour-ring { visibility: hidden !important }' });
  for (const [file, , , link] of PAGES.filter((_, i) => i % of === n - 1)) {
    await p.evaluate(l => { location.hash = l; dispatchEvent(new Event('hashchange')); }, link || 'heart/heart'); // the event also when the address is the same already
    await p.waitForTimeout(150);
    await p.waitForFunction(() => document.getElementById('loading').hidden);
    await p.waitForTimeout(1100);
    await p.evaluate(() => document.getElementById('close').click()); // no single part lit up, picture in the middle
    await p.waitForTimeout(1100);
    await p.screenshot({ path: `${dir}img/${file}.jpg`, type: 'jpeg', quality: 72 });
  }
  await b.close();
  process.exit();
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const head = (title, about, path, img) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<link rel="canonical" href="${SITE}learn/${path}">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}learn/${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:image" content="${SITE}learn/img/${img}.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../pages.css">
</head>
<body>
<main>
`;
const foot = `<p class="small">Free study aid in our own words, not connected to NCERT or NTA, and not medical advice. 3D models: Z-Anatomy (CC BY-SA 4.0), BodyParts3D © DBCLS (CC BY 4.0), HuBMAP (CC BY 4.0) and others. <a href="../about.html">Credits, licences and privacy</a> · <a href="../about.html#mistakes">Report a mistake</a></p>
</main>
</body>
</html>
`;
const section = id => {
  const s = cards.get(id), see = (s.related ?? []).filter(r => cards.has(r) && r !== id);
  return `<section id="${id}">
<h2>${esc(s.name)}</h2>
${s.specs ? `<p class="small">${esc(s.specs)}</p>\n` : ''}<p>${esc(s.func)}</p>
${s.how ? `<p>${esc(s.how)}</p>\n` : ''}${s.points.length ? `<ul>\n${s.points.map(x => `<li>${esc(x)}</li>`).join('\n')}\n</ul>\n` : ''}<p class="small"><a href="../#${id}">See it in 3D</a>${see.length ? ` · Linked: ${see.map(r => `<a href="${pageOf.get(r) === pageOf.get(id) ? '' : pageOf.get(r) + '.html'}#${r}">${esc(cards.get(r).name)}</a>`).join(', ')}` : ''}</p>
</section>
`;
};
const organOf = p => cards.get(p[4][0]).organ;
for (const p of PAGES) {
  const [file, title, about, link, ids] = p, same = PAGES.filter(q => q !== p && organOf(q) === organOf(p)), exam = ids.filter(i => inNeet(cards.get(i))).length;
  fs.writeFileSync(`${dir}${file}.html`, head(`${title} · Class 11–12 and NEET biology`, about, file + '.html', file)
    + `<p class="small"><a href="../">3D human body</a> › <a href="./">All lessons</a> › ${esc(NAMES[organOf(p)][0])}</p>
<h1>${esc(title)}</h1>
<p>${esc(about)}</p>
<p class="small">${exam === ids.length ? 'In the NEET 2026 syllabus.' : exam ? 'Partly in the NEET 2026 syllabus; the rest is extra.' : 'Extra: beyond the NEET 2026 syllabus.'}</p>
<a href="../${link && '#' + link}"><img class="shot" src="img/${file}.jpg" width="1200" height="630" alt="${esc(title)}: labelled 3D model"></a>
<p><a class="open" href="../${link && '#' + link}">Open in 3D</a></p>
${ids.map(section).join('')}${same.length ? `<h2>More about this topic</h2>\n<ul>\n${same.map(q => `<li><a href="${q[0]}.html">${esc(q[1])}</a></li>`).join('\n')}\n</ul>\n` : ''}${foot}`);
}
const organs = [...new Set(PAGES.map(organOf))];
fs.writeFileSync(dir + 'index.html', head('All lessons: human anatomy and physiology for Class 11–12 and NEET', `${PAGES.length} short illustrated lessons on the human body, each linked to a 3D model you can turn. Free, no login.`, '', 'human-heart')
  + `<p class="small"><a href="../">3D human body</a> › All lessons</p>\n<h1>All lessons</h1>\n<p>${PAGES.length} short lessons on the human body. Each one opens the same part in the 3D model.</p>\n`
  + organs.map(o => `<h2>${esc(NAMES[o][0])}</h2>\n<ul>\n${PAGES.filter(p => organOf(p) === o).reverse().map(p => `<li><a href="${p[0]}.html">${esc(p[1])}</a></li>`).join('\n')}\n</ul>\n`).join('') + foot);
fs.writeFileSync(dir + '../sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'about.html', 'learn/', ...PAGES.map(p => `learn/${p[0]}.html`)].map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
for (const f of fs.readdirSync(dir)) if (f.endsWith('.html') && f !== 'index.html' && !PAGES.some(p => p[0] + '.html' === f)) console.warn('old page, not in the list any more:', f);
const noShot = PAGES.filter(p => !fs.existsSync(`${dir}img/${p[0]}.jpg`));
console.log(`${PAGES.length} lessons, ${cards.size} cards, longest description ${Math.max(...PAGES.map(p => p[2].length))} letters${noShot.length ? `; no picture yet: ${noShot.map(p => p[0]).join(' ')}` : ''}`);
