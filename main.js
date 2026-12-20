import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTour } from './tour.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STRUCTURES } from './heart-data.js';
import { LUNG_STRUCTURES } from './lungs-data.js';
import { createHumanBody } from './anatomy-body.js';
import { createHumanHeart } from './anatomy-heart.js';
import { createHumanLungs } from './anatomy-lungs.js';
import { createLungGraphs, CAPTIONS } from './lung-graphs.js';
import { BRAIN_STRUCTURES } from './brain-data.js';
import { createBrain } from './anatomy-brain.js';
import { createNeuron, NEURON_CENTER } from './anatomy-neuron.js';
import { createReflex, REFLEX_VIEW } from './anatomy-reflex.js';
import { KIDNEY_STRUCTURES } from './kidney-data.js';
import { createKidney, KIDNEY_INSET, NEPHRON_C } from './anatomy-kidney.js';
import { createMenu, NAMES } from './menu.js';
import { BONE_STRUCTURES } from './bones-data.js';
import { createBones, MUSCLE_C } from './anatomy-bones.js';
import { ENDO_STRUCTURES } from './endocrine-data.js';
import { createEndocrine, ISLET_C } from './anatomy-endocrine.js';
import { DIGESTIVE_STRUCTURES } from './digestive-data.js';
import { VESSEL_STRUCTURES } from './vessels-data.js';
import { createVessels } from './anatomy-vessels.js';
import { createDigestive, VILLUS_C } from './anatomy-digestive.js';
import { MUSCLE_STRUCTURES } from './muscles-data.js';
import { createMuscles } from './anatomy-muscles.js';
import { EYE_STRUCTURES } from './eyes-data.js';
import { createEyes, EYE_SECTION } from './anatomy-eyes.js';

const ALL = [...EYE_STRUCTURES.map(s => ({ ...s, organ: 'eyes' })), ...STRUCTURES.map(s => ({ ...s, organ: 'heart' })), ...LUNG_STRUCTURES.map(s => ({ ...s, organ: 'lungs' })),
  ...BRAIN_STRUCTURES.map(s => ({ ...s, organ: 'brain' })), ...KIDNEY_STRUCTURES.map(s => ({ ...s, organ: 'kidney' })),
  ...BONE_STRUCTURES.map(s => ({ ...s, organ: 'bone' })), ...ENDO_STRUCTURES.map(s => ({ ...s, organ: 'endo' })), ...DIGESTIVE_STRUCTURES.map(s => ({ ...s, organ: 'digestive' })), ...VESSEL_STRUCTURES.map(s => ({ ...s, organ: 'vessel' })),
  ...MUSCLE_STRUCTURES.map(s => ({ ...s, organ: 'muscle' }))];
const byId = Object.fromEntries(ALL.map(s => [s.id, s]));
const $ = id => document.getElementById(id);
const v = a => new THREE.Vector3(...a);

// ---------- scene (1 unit = 1 cm) ----------
const scene = new THREE.Scene();
// Studio backdrop: soft radial vignette (same colours as the phone loader in style.css, so the handoff is seamless)
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), grd = g.createRadialGradient(128, 110, 10, 128, 128, 190);
  grd.addColorStop(0, '#f5f6f8'); grd.addColorStop(0.55, '#e6e9ed'); grd.addColorStop(1, '#c7cdd4');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  scene.background = new THREE.CanvasTexture(c);
  scene.background.colorSpace = THREE.SRGBColorSpace;
}
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 900);
// Full 170 cm human body (crown ~+45.5, soles ~-124.5), heart at (0,0,0)
const BODY_VIEW = { target: v([-2.2, -34.5, 0]), dist: 265 };
camera.position.set(-2.2, -28.5, 265);

// Phones: no MSAA, lower pixel ratio, and the ratio drops further if frames stay slow (see the render loop)
const COARSE = matchMedia('(pointer: coarse)').matches;
let pixelRatio = Math.min(devicePixelRatio, COARSE ? 1.5 : 2);
const renderer = new THREE.WebGLRenderer({ antialias: !COARSE, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping; // ACES pushes tissue reds toward pink
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true;
$('app').appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.8;

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.className = 'labels';
$('app').appendChild(labelRenderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(BODY_VIEW.target);
controls.enableDamping = true;
controls.minDistance = 7;
controls.maxDistance = 340;

// Small screens: dragging/zooming the model folds the header + bottom buttons into one small button (#ui-fab); tap it to bring them back
const narrow = matchMedia('(max-width: 720px)');
let dragging = false;
controls.addEventListener('start', () => ((dragging = true), (fly = null))); // grabbing the camera cancels a fly-in (incl. the intro dive)
controls.addEventListener('end', () => (dragging = false));
controls.addEventListener('change', () => {
  if (dragging && narrow.matches && $('menu-btn').getAttribute('aria-expanded') !== 'true' && $('tour-box')?.hidden !== false) document.body.classList.add('ui-min');
});
$('ui-fab').onclick = () => document.body.classList.remove('ui-min');

scene.add(new THREE.HemisphereLight(0xfff6ee, 0x6d6a72, 0.75));
const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.4);
keyLight.position.set(35, 55, 75);
const rimLight = new THREE.DirectionalLight(0xffdfd2, 1.1);
rimLight.position.set(-55, 20, -55);
scene.add(keyLight, rimLight);
// Soft contact shadow under the feet (soles ≈ y −124.5): grounds the body instead of floating it
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(40,44,52,0.55)'); grd.addColorStop(0.45, 'rgba(40,44,52,0.22)'); grd.addColorStop(1, 'rgba(40,44,52,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(64, 34), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(-2.2, -124.9, -1.5);
  shadow.renderOrder = -1;
  scene.add(shadow);
}

// ---------- organs ----------
// Per-organ zoom levels: crumbs, the views they fly to, and select() fly distances by level
const FRONT_DIR = v([0, 0.04, 1]).normalize();
const ORGANS = {
  eyes: {
    title: 'Eyes', crumbs: ['Body', 'Eyes', 'Eye section'], dist: [80, 20, 46],
    views: [BODY_VIEW, { target: v([-2.2, 28, 5]), dist: 20, dir: v([0, 0.05, 1]).normalize() },
      { target: EYE_SECTION.clone(), get dist() { return 46 * Math.max(1, 1.15 / camera.aspect); }, dir: v([0.25, 0.65, 1]).normalize() }],
    tools: ['near-focus'],
  },
  heart: {
    title: 'Heart', crumbs: ['Body', 'Heart', 'Inside'], dist: [42, 30, 16.5],
    views: [BODY_VIEW, { target: v([0, 0.5, 0]), dist: 33 }, { target: v([0.2, 0.2, 0]), dist: 17.5 }],
    tools: ['flow'],
  },
  lungs: {
    title: 'Lungs', crumbs: ['Body', 'Lungs', 'Airways', 'Alveoli', 'Nose & throat'], dist: [80, 58, 36, 10, 30],
    views: [BODY_VIEW, { target: v([-2.2, 5, 0]), dist: 86 }, { target: v([-2.2, -1, -1]), dist: 42 }, null /* set below */,
      { target: v([-2.2, 21, -0.5]), dist: 36, dir: v([0.62, 0.12, 0.78]).normalize() }],
    tools: ['breath', 'air', 'graphs', 'cond'],
  },
  brain: {
    title: 'Brain & spinal cord', crumbs: ['Body', 'Brain', 'Inside', 'Spinal cord', 'Neuron', 'Reflex arc'], dist: [60, 46, 30, 100, 26, 128],
    views: [BODY_VIEW,
      { target: v([-2.2, 31.5, -2]), dist: 50, dir: v([0.55, 0.28, 0.79]).normalize() },
      { target: v([-2.2, 31, -2.2]), dist: 31, dir: v([1, 0.1, 0.06]).normalize() },
      { target: v([-2.2, -2, -6]), dist: 105, dir: v([0.85, 0.05, 0.52]).normalize() },
      { target: NEURON_CENTER.clone(), get dist() { return 70 * Math.max(1, 1.3 / camera.aspect); }, // wide inset: back off on portrait screens
        dir: v([0, 0.06, 1]).normalize() },
      REFLEX_VIEW],
    tools: ['signal'],
  },
  kidney: {
    title: 'Kidneys & urinary system', crumbs: ['Body', 'Kidneys', 'Inside', 'Nephron'], dist: [80, 30, 26, 28],
    views: [BODY_VIEW, { target: v([-2.2, -31, -1]), dist: 74, dir: v([0, 0.04, 1]).normalize() },
      { target: KIDNEY_INSET.clone(), dist: 58, dir: v([0, 0.04, 1]).normalize() },
      { target: NEPHRON_C.clone(), get dist() { return 92 * Math.max(1, 1.9 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: ['urine', 'kcond'],
  },
  bone: {
    title: 'Bones, joints & muscle', crumbs: ['Body', 'Skeleton', 'Joints', 'Muscle'], dist: [80, 60, 30, 30],
    views: [BODY_VIEW, { target: v([-2.2, -14, 0]), dist: 184 }, { target: v([-2.2, -14, 0]), dist: 184 },
      { target: MUSCLE_C.clone().add(v([0, 6, 0])), get dist() { return 84 * Math.max(1, 1.7 / camera.aspect); }, dir: v([0, 0.02, 1]).normalize() }],
    tools: ['regions', 'contract'],
    onCrumb: i => (jointsOn = i === 2), // Joints is a mode of the skeleton view, not a camera distance
  },
  muscle: {
    title: 'Muscular system', crumbs: ['Body', 'Muscles', 'Head & neck', 'Trunk', 'Arm', 'Leg'], dist: [80, 40, 30, 30, 30, 30],
    views: [BODY_VIEW, { target: v([-2.2, -34, 0]), dist: 178, dir: FRONT_DIR }, { target: v([-2.2, 28, 0]), dist: 52, dir: FRONT_DIR },
      { target: v([-2.2, -8, 0]), dist: 100, dir: FRONT_DIR }, { target: v([-26, -22, 0]), dist: 80, dir: FRONT_DIR }, { target: v([-12, -82, 0]), dist: 110, dir: FRONT_DIR }],
    tools: ['isolate'],
  },
  endo: {
    title: 'Endocrine glands', crumbs: ['Body', 'Glands', 'Islet'], dist: [80, 30, 40],
    views: [BODY_VIEW, { target: v([-2.2, -13, 0]), dist: 168, dir: v([0, 0.04, 1]).normalize() },
      { target: ISLET_C.clone(), get dist() { return 62 * Math.max(1, 1.3 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: ['hormone'],
  },
  vessel: {
    title: 'Blood vessels', crumbs: ['Body', 'Vessels', 'Head & neck', 'Arm', 'Trunk', 'Leg'], dist: [80, 40, 30, 30, 30, 30],
    views: [BODY_VIEW, { target: v([-2.2, -40, 0]), dist: 232, dir: FRONT_DIR }, { target: v([-2.2, 16, 0]), dist: 64, dir: FRONT_DIR },
      { target: v([-26, -18, 0]), dist: 92, dir: FRONT_DIR }, { target: v([-2.2, -14, 0]), dist: 104, dir: FRONT_DIR }, { target: v([-12, -86, 0]), dist: 128, dir: FRONT_DIR }],
    tools: ['vflow'],
  },
  digestive: {
    title: 'Digestive system', crumbs: ['Body', 'Digestive tract', 'Mouth', 'Villus'], dist: [80, 34, 22, 40],
    views: [BODY_VIEW, { target: v([-2.2, -14, 0]), dist: 150, dir: v([0, 0.04, 1]).normalize() },
      { target: v([-2.2, 22, 4]), dist: 34, dir: v([0.35, 0.08, 1]).normalize() },
      { target: VILLUS_C.clone(), get dist() { return 58 * Math.max(1, 1.3 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: ['food'],
  },
};
const FRONT = v([0, 0.05, 1]).normalize();
let organ = 'heart';

const tour = createTour();
$('help').onclick = tour.start;
let loadingLeft = 4; // body, CT organs, vessel meshes
const onAssetLoaded = () => {
  loadingLeft -= 1;
  if (loadingLeft > 0) return;
  $('loading').hidden = true;
  // Phones: the loader fades away while the camera dives from a wide 3/4 view of the real 3D body into the beating heart
  // (skin and muscle fade on the way in); the tutorial starts after the dive
  const intro = $('intro');
  if (!matchMedia('(max-width: 720px), (pointer: coarse)').matches) intro.remove(), tour.startIfNew();
  else setTimeout(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, hv = ORGANS.heart.views[1];
    if (!still) {
      controls.target.copy(BODY_VIEW.target);
      camera.position.copy(BODY_VIEW.target).addScaledVector(v([0.62, 0.22, 0.75]).normalize(), 300 * Math.max(1, 0.75 / camera.aspect));
      flyTo(hv.target, hv.dist, v([0.18, 0.06, 1]).normalize(), 3.6);
    }
    intro.classList.add('enter');
    setTimeout(() => (intro.remove(), tour.startIfNew()), still ? 600 : 3700);
  }, Math.max(0, 1200 - performance.now())); // let the loader show briefly even when cached
  // Self-check once models are in: every structure has geometry, a label and valid related links
  for (const s of ALL) {
    console.assert(s.id === 'heart' || s.card || partsOf(s.id).length, 'no mesh for', s.id);
    console.assert(!s.levels.length || labels.some(L => L.s.id === s.id), 'no label for', s.id); // disorders: no label
    for (const r of s.related ?? []) console.assert(byId[r], 'bad related link', s.id, '->', r);
  }
};

const lungs = createHumanLungs();
scene.add(lungs.group);
const INSET = lungs.insetCenter;
ORGANS.lungs.views[3] = { target: INSET.clone().add(v([0, -3.5, 0])), dist: 42 };

const brain = createBrain(), neuron = createNeuron(), reflex = createReflex();
scene.add(brain.group, neuron.group, reflex.group);
const kidney = createKidney();
scene.add(kidney.group);
const bones = createBones();
scene.add(bones.group);
const endo = createEndocrine();
scene.add(endo.group);
const muscles = createMuscles();
const eyes = createEyes();
scene.add(eyes.group);
const digestive = createDigestive();
scene.add(digestive.group);
const vessels = createVessels();
scene.add(vessels.group);

const bodyCtrl = createHumanBody(onAssetLoaded, (ctRoot, bodyRoot) => {
  lungs.build(ctRoot, bodyRoot);
  addLungLabels();
  brain.build(ctRoot, bodyRoot);
  reflex.build(bodyRoot, brain.zCanal);
  addBrainLabels();
  kidney.build(ctRoot);
  addKidneyLabels();
  bones.build(bodyRoot);
  addBoneLabels();
  eyes.build().then(addEyeLabels).catch(e => console.error('eyes', e)).finally(onAssetLoaded);
  endo.build(ctRoot, bodyRoot);
  addEndoLabels();
  muscles.build(bodyRoot);
  addMuscleLabels();
  vessels.build(ctRoot, bodyRoot, { register: bodyCtrl.register, parent: bodyCtrl.group }).then(addVesselLabels).catch(e => console.error('vessels', e)).finally(onAssetLoaded);
  digestive.build(ctRoot, bodyRoot);
  ORGANS.digestive.views[2].target = digestive.mouthView.target;
  addDigestiveLabels();
});
scene.add(bodyCtrl.group);

const { heart, parts, layer, dots, updateCycle, setDisplayState } = createHumanHeart(onAssetLoaded);
scene.add(heart);
const partsOf = id => eyes.parts[id] ?? parts[id] ?? lungs.parts[id] ?? brain.parts[id] ?? neuron.parts[id] ?? reflex.parts[id] ?? kidney.parts[id] ?? bones.parts[id] ?? endo.parts[id] ?? muscles.parts[id] ?? digestive.parts[id] ?? vessels.parts[id] ?? [];

let flowOn = false, breathOn = true, airOn = false;
const toggle = (id, on) => $(id).setAttribute('aria-pressed', on);
$('flow').onclick = () => {
  flowOn = !flowOn;
  toggle('flow', flowOn);
  $('legend').hidden = !flowOn;
  dots.forEach(d => (d.visible = flowOn));
};
$('breath').onclick = () => toggle('breath', (breathOn = !breathOn));
let nearFocus = false;
$('near-focus').onclick = () => toggle('near-focus', (nearFocus = !nearFocus));
let isolateOn = true, hormoneOn = true, foodOn = true, vflowOn = true, signalOn = true, urineOn = true, contractOn = true, regionsOn = false, jointsOn = false;
$('isolate').onclick = () => toggle('isolate', (isolateOn = !isolateOn));
$('hormone').onclick = () => toggle('hormone', (hormoneOn = !hormoneOn));
$('food').onclick = () => toggle('food', (foodOn = !foodOn));
$('vflow').onclick = () => toggle('vflow', (vflowOn = !vflowOn));
$('urine').onclick = () => toggle('urine', (urineOn = !urineOn));
$('kcond').onchange = e => (e.target.value === 'healthy' ? (kidney.setCondition('healthy'), closeCard()) : select(e.target.value));
$('contract').onclick = () => toggle('contract', (contractOn = !contractOn));
$('regions').onclick = () => { regionsOn = !regionsOn; toggle('regions', regionsOn); bones.setRegions(regionsOn); };
$('signal').onclick = () => toggle('signal', (signalOn = !signalOn));
$('air').onclick = () => {
  toggle('air', (airOn = !airOn));
  $('air-legend').hidden = !airOn;
};
// Spirogram / O₂ curve panel
const graphs = createLungGraphs($('graph'));
let graphsOn = false, graphMode = 'spiro';
$('graphs').onclick = () => {
  toggle('graphs', (graphsOn = !graphsOn));
  $('graph-panel').hidden = !graphsOn;
  $('hint').hidden = true;
};
const setGraph = m => {
  graphMode = m;
  document.querySelectorAll('#graph-panel nav button').forEach(b => b.classList.toggle('active', b.dataset.g === m));
  $('graph-cap').textContent = CAPTIONS[m];
};
document.querySelectorAll('#graph-panel nav button').forEach(b => (b.onclick = () => setGraph(b.dataset.g)));
setGraph('spiro');
// Disorder views: Condition menu swaps the lung visuals and opens the disorder's card
$('cond').onchange = e => (e.target.value === 'healthy' ? (lungs.setCondition('healthy'), closeCard()) : select(e.target.value));

// ---------- labels ----------
const labels = [];
function makeLabel(s, parent, pos, left, levels, cls = '') {
  const el = document.createElement('button');
  el.className = `label k-${s.kind.toLowerCase().replace(/ /g, '-')}${left ? ' left' : ''} ${cls}`;
  const span = document.createElement('span');
  span.textContent = s.short ?? s.name;
  el.append(span);
  if (s.id) el.onclick = () => select(s.id);
  else el.tabIndex = -1;
  const obj = new CSS2DObject(el);
  obj.position.copy(pos);
  parent.add(obj);
  labels.push({ s, el, obj, levels, organ: s.organ, facing: s.organ === 'heart' });
  return obj;
}
for (const s of ALL.filter(s => s.organ === 'heart')) makeLabel(s, heart, v(s.anchor), s.anchor[0] < -0.5, s.levels);

function addLungLabels() {
  for (const s of ALL.filter(s => s.organ === 'lungs')) {
    const a = lungs.anchors[s.id];
    if (!a) continue;
    if (s.id === 'alveoli') {
      makeLabel(s, scene, a.pos, a.left, [1, 2]);
      makeLabel(s, scene, a.inset, false, [3]);
    } else makeLabel(s, scene, a.pos, a.left, s.levels);
  }
  for (const n of lungs.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'lungs' }, scene, n.pos, false, [3], n.cls ?? '');
}
// Brain modules give each id a list of anchors, one per zoom level
function addBrainLabels() {
  const mods = [brain, neuron, reflex];
  for (const s of ALL.filter(s => s.organ === 'brain'))
    for (const a of mods.flatMap(m => m.anchors[s.id] ?? [])) makeLabel(s, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of mods.flatMap(m => m.notes)) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'brain' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addKidneyLabels() {
  for (const s of ALL.filter(s => s.organ === 'kidney'))
    for (const a of kidney.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of kidney.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'kidney' }, scene, n.pos, /\bleft\b/.test(n.cls ?? ''), n.levels, n.cls ?? '');
}

function addBoneLabels() {
  for (const s of ALL.filter(s => s.organ === 'bone'))
    for (const a of bones.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of bones.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'bone' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addMuscleLabels() {
  for (const s of ALL.filter(s => s.organ === 'muscle'))
    for (const a of muscles.anchors[s.id] ?? []) makeLabel({ ...s, maxD: s.major || s.id === 'muscular-system' ? 190 : 42 }, scene, a.pos, a.left, a.levels);
  for (const [id, d] of Object.entries(muscles.dist)) byId[id].dist = d; // fly-in distance from the muscle's size
}

const VES_FAR = ['descending-aorta', 'v-ivc', 'common-carotid-artery', 'subclavian-artery', 'brachial-artery', 'femoral-artery', 'femoral-vein', 'great-saphenous-vein',
  'internal-jugular-vein', 'hepatic-portal-vein', 'cephalic-vein', 'popliteal-artery', 'iliac-artery', 'iliac-vein', 'vascular-system'];
const VES_NEAR = ['palmar-arch', 'plantar-arch', 'dorsalis-pedis-artery', 'dorsal-venous-arch', 'circle-of-willis', 'basilar-artery', 'fibular-artery', 'small-saphenous-vein', 'median-cubital-vein', 'tibial-veins'];
function addVesselLabels() {
  for (const s of ALL.filter(s => s.organ === 'vessel'))
    for (const a of vessels.anchors[s.id] ?? []) makeLabel({ ...s, maxD: VES_FAR.includes(s.id) ? Infinity : VES_NEAR.includes(s.id) ? 75 : 140 }, scene, a.pos, a.left, a.levels);
}

const DIG_FAR = ['digestive-system', 'oesophagus', 'stomach', 'liver', 'gall-bladder', 'pancreas-digestive', 'duodenum', 'small-intestine', 'large-intestine', 'villus', 'microvilli', 'lacteal', 'villus-capillary', 'goblet-cells'];
function addDigestiveLabels() {
  for (const s of ALL.filter(s => s.organ === 'digestive'))
    for (const a of digestive.anchors[s.id] ?? []) makeLabel({ ...s, maxD: DIG_FAR.includes(s.id) || a.levels.includes(2) || a.levels.includes(3) ? Infinity : 80 }, scene, a.pos, a.left, a.levels);
  for (const n of digestive.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'digestive' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addEyeLabels() {
  for (const s of ALL.filter(s => s.organ === 'eyes'))
    for (const a of eyes.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
  for (const n of eyes.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'eyes' }, scene, n.pos, false, n.levels);
}

function addEndoLabels() {
  for (const s of ALL.filter(s => s.organ === 'endo'))
    for (const a of endo.anchors[s.id] ?? []) makeLabel({ ...s, maxD: ['hypothalamus-gland', 'thyroid', 'thymus', 'adrenal-gland', 'pancreas', 'testis', 'ovary', 'endocrine-system', 'islets', 'alpha-cells', 'beta-cells'].includes(s.id) ? Infinity : 70 }, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of endo.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'endo', maxD: n.levels.includes(2) ? Infinity : 70 }, scene, n.pos, false, n.levels, n.cls ?? '');
}

// ---------- selection + info card ----------
let selected = null;
function setGlow(id, active) {
  for (const m of partsOf(id)) {
    const base = m.userData.baseEmissive ?? 0;
    if (!active) m.material.emissive.setHex(base);
    else m.material.emissive.setHex(base ? 0x996b00 : 0x5a2400);
  }
}

function select(id) {
  const s = byId[id];
  if (s.organ !== organ) setOrgan(s.organ, false);
  if (selected) setGlow(selected, false);
  selected = id;
  if (id !== 'heart') setGlow(id, true);
  labels.forEach(L => L.el.classList.toggle('selected', L.s.id === id));

  $('c-kind').textContent = `${NAMES[s.organ][0]} › ${s.kind}`;
  $('c-name').textContent = s.name;
  $('c-specs').textContent = s.specs ?? '';
  $('c-specs').hidden = !s.specs;
  $('c-func').textContent = s.func;
  $('c-how').textContent = s.how;
  $('c-points').replaceChildren(...s.points.map(p => Object.assign(document.createElement('li'), { textContent: p })));
  $('c-related').replaceChildren(...(s.related ?? []).map(r =>
    Object.assign(document.createElement('button'), { textContent: byId[r].name, onclick: () => select(r) })));
  $('card').hidden = false;
  document.body.classList.add('card-open');
  $('card').scrollTop = 0;

  if (s.kind === 'Disorder' && s.organ === 'kidney') {
    const c = { 'renal-calculi': 'calculi', glomerulonephritis: 'glomerulonephritis' }[id];
    if (!c) return; // text-only card
    kidney.setCondition(c);
    $('kcond').value = id;
    return c === 'calculi' ? flyTo(v([-8, -30, -1]), 46, FRONT) : flyTo(ORGANS.kidney.views[3].target, ORGANS.kidney.views[3].dist, FRONT);
  }
  if (s.kind === 'Disorder' && s.organ === 'lungs') {
    $('cond').value = id;
    lungs.setCondition(id);
    const view = ORGANS.lungs.views[{ asthma: 2, emphysema: 3, fibrosis: 1 }[id]];
    return flyTo(view.target, view.dist);
  }

  // Fly to the structure: heart labels are heart-local; lung labels are world-space.
  // Alveolar structures live in the magnified inset (level 3).
  if (s.organ === 'bone' && s.levels.length) jointsOn = s.levels.includes(2);
  const lvl = s.organ === 'brain' || s.organ === 'kidney' || s.organ === 'bone' || s.organ === 'endo' || s.organ === 'muscle' || s.organ === 'digestive' || s.organ === 'vessel' || s.organ === 'eyes' ? (s.levels.includes(level) ? level : s.levels[0]) : s.levels.at(-1) === 3 ? 3 : s.levels[0];
  const L = labels.filter(L => L.s.id === id).find(L => L.levels.includes(lvl)) ?? labels.find(L => L.s.id === id);
  if (id === 'eyes-system') return flyTo(ORGANS.eyes.views[1].target, ORGANS.eyes.views[1].dist, FRONT);
  if (id === 'lungs') return flyTo(ORGANS.lungs.views[1].target, ORGANS.lungs.views[1].dist);
  if (id === 'alveoli') return flyTo(ORGANS.lungs.views[3].target, ORGANS.lungs.views[3].dist);
  if (id === 'kidneys') return flyTo(ORGANS.kidney.views[1].target, ORGANS.kidney.views[1].dist, ORGANS.kidney.views[1].dir);
  if (id === 'skeleton') return flyTo(ORGANS.bone.views[1].target, ORGANS.bone.views[1].dist);
  if (id === 'brain') return flyTo(ORGANS.brain.views[1].target, ORGANS.brain.views[1].dist, ORGANS.brain.views[1].dir);
  if (s.organ === 'brain' && lvl === 5) return level === 5 ? undefined : flyTo(REFLEX_VIEW.target, REFLEX_VIEW.dist, REFLEX_VIEW.dir);
  // Head and neck parts: approach from the front-side view unless already there; brain parts: that level's view
  const dir = s.view ? v(s.view).normalize()
    : s.organ === 'kidney' ? (lvl >= 2 ? FRONT : null)
    : s.organ === 'bone' ? (lvl === 3 ? FRONT : null)
    : s.organ === 'endo' || s.organ === 'digestive' || s.organ === 'vessel' || s.organ === 'eyes' ? FRONT
    : s.organ === 'muscle' ? FRONT
    : s.organ === 'brain' ? (lvl !== level ? ORGANS.brain.views[lvl]?.dir : null)
      : s.organ === 'lungs' && s.levels.includes(4) && level !== 4 ? ORGANS.lungs.views[4].dir : null;
  if (L) flyTo(L.obj.getWorldPosition(new THREE.Vector3()), s.dist ?? ORGANS[s.organ].dist[lvl], dir);
}

function closeCard() {
  $('card').hidden = true;
  document.body.classList.remove('card-open');
  if (selected) setGlow(selected, false);
  selected = null;
  labels.forEach(L => L.el.classList.remove('selected'));
}
$('close').onclick = closeCard;
addEventListener('keydown', e => e.key === 'Escape' && closeCard());

// Tap on a 3D part (not a drag) selects it
const ray = new THREE.Raycaster();
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
// Raycasting ignores clipping planes: drop hits on the clipped-away part of a mesh
// (clipIntersection: clipped only where every plane clips)
const unclipped = h => {
  const { clippingPlanes: pl = [], clipIntersection } = h.object.material, kept = p => p.distanceToPoint(h.point) >= 0;
  return !pl?.length || (clipIntersection ? pl.some(kept) : pl.every(kept));
};
const CORD_IDS = ['spinal-cord', 'spinal-nerves', 'cauda-equina'];
let down = null;
renderer.domElement.addEventListener('pointerdown', e => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) {
    down = null;
    return;
  }
  down = null;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);

  if (organ === 'lungs') {
    const hit = ray.intersectObjects(lungs.targets, false).find(h =>
      shown(h.object) && unclipped(h) && h.object.material.opacity > 0.2 && h.object.material.visible !== false);
    if (hit) select(level === 0 ? 'lungs' : hit.object.userData.id);
    return;
  }
  if (organ === 'kidney') {
    const hits = ray.intersectObjects(kidney.targetsAt[level] ?? [], false).filter(h => shown(h.object) && unclipped(h) &&
      h.object.material.visible !== false && (!h.object.material.transparent || h.object.material.opacity > 0.2));
    const hit = hits.find(h => h.object.userData.id !== 'bowmans-capsule') ?? hits[0]; // the see-through capsule yields to the tuft inside it
    if (hit) select(level === 0 ? 'kidneys' : hit.object.userData.id);
    return;
  }
  if (organ === 'muscle') {
    const hit = ray.intersectObjects(muscles.targets, false).find(h => shown(h.object) && h.object.material.visible !== false && (level === 0 || h.object.material.opacity > 0.15));
    if (hit) select(level === 0 ? 'muscular-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'vessel') {
    const hit = ray.intersectObjects(vessels.targets, false).find(h => shown(h.object) && unclipped(h) && h.object.material.visible !== false && h.object.material.opacity > 0.2);
    if (hit) select(level === 0 ? 'vascular-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'eyes') {
    const hit = ray.intersectObjects(eyes.targetsAt[level] ?? [], false).find(h => shown(h.object) && unclipped(h));
    if (hit) select(level === 0 ? 'eyes-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'digestive') {
    const hit = ray.intersectObjects(digestive.targetsAt[level] ?? [], false).find(h => shown(h.object) && h.object.material.visible !== false && (level === 0 || h.object.material.opacity > 0.2));
    if (hit) select(level === 0 ? 'digestive-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'endo') {
    const hit = ray.intersectObjects(endo.targetsAt[level] ?? [], false).find(h => shown(h.object) && h.object.material.visible !== false && h.object.material.opacity > 0.2);
    if (hit) select(level === 0 ? 'endocrine-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'bone') {
    const hit = ray.intersectObjects(bones.targetsAt[level] ?? [], false).find(h => shown(h.object) && h.object.material.visible !== false && h.object.material.opacity > 0.2);
    if (hit) select(level === 0 ? 'skeleton' : hit.object.userData.id);
    return;
  }
  if (organ === 'brain') {
    const hits = ray.intersectObjects([brain, brain, brain, brain, neuron, reflex][level]?.targets ?? [], false).filter(h => shown(h.object) && unclipped(h) &&
      h.object.material.visible !== false && (!h.object.material.transparent || h.object.material.opacity > 0.3));
    const hit = hits.find(h => h.object.userData.id !== 'effector') ?? hits[0]; // nerve paths inside the see-through quadriceps win
    if (!hit) return;
    const id = hit.object.userData.id, cord = CORD_IDS.includes(id);
    select(level === 0 ? (cord ? 'spinal-cord' : 'brain') : level === 3 && !cord ? 'brain' : id);
    return;
  }

  const targets = level === 2 ? [...layer.inner, ...layer.outer] : layer.outer;
  const hit = ray.intersectObjects(targets, false).find(h => {
    if (!h.object.visible || h.object.material.opacity <= 0.2) return false;
    // Ignore hits on the clipped-away anterior portion of chamber walls when zoomed Inside
    if (level === 2 && h.object.material.clippingPlanes?.length && heart.worldToLocal(h.point.clone()).z > 2.15) return false;
    return true;
  });
  if (hit) {
    let id = level === 0 ? 'heart' : hit.object.userData.id;
    if (level !== 0 && hit.object.userData.meshKey === 'ventricular-wall') {
      // Split BodyParts3D unified ventricular-wall into Right vs Left ventricle by septum X
      const p = heart.worldToLocal(hit.point.clone());
      const septumX = 0.75 - (p.y + 1.5) * 0.25;
      id = p.x < septumX ? 'right-ventricle' : 'left-ventricle';
    }
    select(id);
  }
});

// ---------- camera fly-to, organ switch + zoom-level breadcrumbs ----------
let fly = null;
function flyTo(target, dist, viewDir, dur = 0.9) {
  const dir = viewDir?.clone() ?? camera.position.clone().sub(controls.target).normalize();
  // Head-on views for the alveolus inset: approach from the front
  if (target.distanceTo(INSET) < 25) dir.set(0, 0.08, 1).normalize();
  fly = {
    t: 0,
    dur,
    fromT: controls.target.clone(),
    toT: target.clone(),
    fromP: camera.position.clone(),
    toP: target.clone().addScaledVector(dir, dist),
  };
}

let crumbs = [];
function setOrgan(o, flyThere = true) {
  organ = o;
  const cfg = ORGANS[o];
  menu.setCurrent(o);
  $('title-organ').textContent = cfg.title;
  crumbs = cfg.crumbs.map((name, i) => Object.assign(document.createElement('button'), {
    textContent: name,
    onclick: () => { cfg.onCrumb?.(i); flyTo(cfg.views[i].target, cfg.views[i].dist, cfg.views[i].dir); },
  }));
  $('crumbs').replaceChildren(...crumbs);
  for (const id of ['near-focus', 'flow', 'breath', 'air', 'graphs', 'cond', 'signal', 'urine', 'kcond', 'regions', 'contract', 'hormone', 'isolate', 'food', 'vflow']) $(id).hidden = !cfg.tools.includes(id);
  $('legend').hidden = !(o === 'heart' && flowOn);
  $('air-legend').hidden = !(o === 'lungs' && airOn);
  $('graph-panel').hidden = !(o === 'lungs' && graphsOn);
  dots.forEach(d => (d.visible = flowOn && o === 'heart'));
  closeCard();
  level = -1;
  if (flyThere) flyTo(cfg.views[1].target, cfg.views[1].dist, cfg.views[1].dir);
}

controls.addEventListener('start', () => {
  $('hint').hidden = true;
  fly = null;
});

// ---------- render loop ----------
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
const toCam = new THREE.Vector3();
let level = -1;
let lastPhaseLabel = '';
const smooth = THREE.MathUtils.smoothstep;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
new ResizeObserver(() => document.documentElement.style.setProperty('--hdr', document.querySelector('.bar').offsetHeight + 'px')).observe(document.querySelector('.bar'));
const menu = createMenu({ ORGANS, ALL, byId, onOrgan: o => setOrgan(o), onBody: () => { jointsOn = false; flyTo(BODY_VIEW.target, BODY_VIEW.dist); }, onSelect: select });
setOrgan('heart', false);

let slowN = 0, slowT = 0;
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  // Adaptive resolution: if 90 frames average > 30 ms, step the pixel ratio down (never back up)
  if (raw < 0.25 && $('loading').hidden) {
    slowT += raw;
    if (++slowN === 90) {
      if (slowT / 90 > 0.03 && pixelRatio > (COARSE ? 0.75 : 1)) {
        pixelRatio -= 0.25;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(innerWidth, innerHeight);
      }
      slowN = slowT = 0;
    }
  }
  const t = clock.elapsedTime;

  if (fly) {
    fly.t = Math.min(1, fly.t + dt / fly.dur);
    const e = ease(fly.t);
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    camera.position.lerpVectors(fly.fromP, fly.toP, e);
    if (fly.t === 1) fly = null;
  }
  controls.update();

  const d = camera.position.distanceTo(controls.target);
  let lv, far = 0;
  if (organ === 'heart') {
    // Zoom level from camera distance in cm: body > heart > inside cutaway
    const farT = smooth(d, 48, 88);
    const nearT = 1 - smooth(d, 19, 27);
    bodyCtrl.setOpacityFactor(farT);
    setDisplayState(nearT, flowOn);
    for (const m of layer.inner) {
      m.material.opacity = m.userData.id === 'interventricular-septum' ? nearT * 0.42 : nearT;
      m.visible = nearT > 0.02;
      m.material.depthWrite = nearT > 0.85;
    }
    lv = d > 62 ? 0 : d > 23 ? 1 : 2;
    far = farT;
    lungs.setDisplayState({ organ, level: lv, farT, airT: 0, selected });
  } else if (organ === 'lungs') {
    // Lungs: body > lungs (solid lobes) > airways (lobes fade, bronchial tree shows) > magnified alveoli;
    // Nose & throat (4) = zoomed in on the head and neck: skull fades to a ghost, larynx is cut open
    const nearInset = controls.target.distanceTo(INSET) < 25;
    const nearHead = !nearInset && controls.target.y > 11 && d < 60;
    const bodyT = smooth(d, 110, 200);
    far = bodyT;
    const airT = nearInset ? 0 : 1 - smooth(d, 42, 56);
    lv = nearInset ? 3 : nearHead ? 4 : d > 110 ? 0 : d >= 50 ? 1 : 2;
    bodyCtrl.setOpacityFactor(bodyT, nearInset ? bodyT : Math.max(bodyT, 0.55 * (1 - airT)), nearInset ? bodyT : nearHead ? 0.18 : Math.max(bodyT, 0.12));
    setDisplayState(0, airT > 0.3); // heart turns see-through when the airways are shown behind it
    for (const m of layer.inner) m.visible = false;
    heart.visible = !nearInset;
    lungs.setDisplayState({ organ, level: lv, farT: bodyT, airT, selected });
  } else if (organ === 'kidney') {
    // Kidneys: body > kidneys + urinary tract (skeleton ghosted) > sectioned kidney inset > nephron inset
    const nearNeph = controls.target.distanceTo(NEPHRON_C) < 38, nearIns = !nearNeph && controls.target.distanceTo(KIDNEY_INSET) < 24;
    lv = nearNeph ? 3 : nearIns ? 2 : d > 110 ? 0 : 1;
    const bodyT = smooth(d, 110, 200);
    far = bodyT;
    bodyCtrl.setOpacityFactor(...[[bodyT, bodyT, bodyT, undefined], [0.08, 0.05, 0, 0.5], [0, 0, 0, 0], [0, 0, 0, 0]][lv]);
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: bodyT, airT: 0, selected });
  } else if (organ === 'bone') {
    // Bones: body (muscle ghosted over the skeleton) > skeleton > joints (markers, bones ghosted) > muscle fibre + sarcomere inset
    const nearMus = controls.target.distanceTo(MUSCLE_C) < 45, mt = smooth(d, 175, 215);
    lv = nearMus ? 3 : d > 190 ? 0 : jointsOn ? 2 : 1;
    far = lv < 2 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: [1, 1, 0.45, 0][lv], muscle: lv < 2 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'muscle') {
    // Muscles: body (muscles ghosted) > every muscle solid with the skeleton ghosted; Isolate fades all but the selected muscle
    const mt = smooth(d, 175, 215);
    lv = d > 190 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: lv === 0 ? 1 : 0.3, muscle: lv === 0 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'endo') {
    // Endocrine: body > glands in place (body + skeleton ghosted) > magnified islet inset
    const nearIslet = controls.target.distanceTo(ISLET_C) < 40, mt = smooth(d, 165, 215);
    lv = nearIslet ? 2 : d > 190 ? 0 : 1;
    far = lv < 2 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, Math.max(far, lv === 1 ? 0.1 : 0), Math.max(far, lv === 1 ? 0.12 : 0), { bone: [1, 0.35, 0][lv], muscle: lv < 2 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'vessel') {
    // Vessels: body (vessels ghosted like everywhere) > every vessel solid, skeleton ghosted, heart kept as the source
    const mt = smooth(d, 238, 262);
    lv = d > 250 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: lv === 0 ? 1 : 0.3, muscle: lv === 0 ? 0.55 * mt : 0.12, vessel: lv === 0 ? undefined : 0.95 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = true;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'eyes') {
    const section = controls.target.distanceTo(EYE_SECTION) < 35, mt = smooth(d, 80, 110);
    lv = section ? 2 : d > 90 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, lv === 1 ? 0.12 : far, undefined,
      { bone: lv === 0 ? 1 : lv === 1 ? 0.07 : 0, muscle: lv === 0 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'digestive') {
    // Digestive: body > tract (body hidden, skeleton ghosted) > mouth (face + skull ghosted) > villus inset
    const nearVillus = controls.target.distanceTo(VILLUS_C) < 40, mouthView = !nearVillus && controls.target.y > 14 && d < 60, mt = smooth(d, 165, 215);
    lv = nearVillus ? 3 : mouthView ? 2 : d > 190 ? 0 : 1;
    far = lv < 2 ? mt : 0;
    bodyCtrl.setOpacityFactor(...[[far, far, far, far], [0, 0, 0, 0], [0, 0, 0.12, 0.1], [0, 0, 0, 0]][lv], { bone: [1, 0.3, 0.3, 0][lv], muscle: lv === 0 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else {
    // Brain: body > brain in the skull (meninges cut back) > mid-sagittal section > spinal cord + nerves;
    // Neuron = magnified inset beside the body; Reflex arc = looking at the right leg
    const tg = controls.target, head = tg.y > 18;
    const nearNeuron = tg.distanceTo(NEURON_CENTER) < 30;
    const legView = !nearNeuron && tg.x < -7 && tg.y < -36 && tg.y > -105 && d < 190; // right leg only, not the midline cord
    lv = nearNeuron ? 4 : legView ? 5 : head && d < 34 ? 2 : head && d < 110 ? 1 : d < 120 ? 3 : 0;
    const bodyT = smooth(d, 110, 200);
    far = bodyT;
    // body fade factors per level: [whole body, thorax, head + neck, vertebral column]
    const F = [[bodyT, bodyT, 0.3 * bodyT + 0.12, 0.35 * bodyT + 0.12], [0, 0, 0.16, 0.16], [0, 0, 0.07, 0.07], [0, 0.06, 0.1, 0.42],
      [0, 0, 0, 0], [0.45, 0.2, 0.2, 0.3]][lv];
    bodyCtrl.setOpacityFactor(...F);
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: bodyT, airT: 0, selected });
  }
  brain.setDisplayState({ organ, level: lv, selected });
  kidney.setDisplayState({ organ, level: lv, farT: far });
  bones.setDisplayState({ organ, level: lv });
  eyes.setDisplayState({ organ, level: lv });
  endo.setDisplayState({ organ, level: lv });
  muscles.setDisplayState({ organ, level: lv, selected, isolate: isolateOn });
  digestive.setDisplayState({ organ, level: lv });
  neuron.group.visible = organ === 'brain' && lv === 4;
  const neuronPhase = neuron.update(dt, { on: signalOn, selected });
  const reflexPhase = reflex.update(dt, { on: signalOn, active: organ === 'brain' && lv === 5, selected });
  if (organ === 'heart') heart.visible = true;

  if (lv !== level) {
    level = lv;
    crumbs.forEach((b, i) => b.classList.toggle('active', i === level));
  }

  // Show labels for this organ + zoom level, hiding heart ones on the far side of the heart
  toCam.copy(camera.position).sub(controls.target).normalize();
  for (const L of labels) {
    let facing = true;
    if (L.facing) {
      const pos = L.obj.getWorldPosition(tmp);
      const len = pos.length();
      facing = len < 0.1 || pos.divideScalar(len).dot(toCam) > -0.35;
    }
    const detailVisible = !L.s.kneeDetail || selected === L.s.id ||
      (!selected && ['medial-meniscus', 'anterior-cruciate-ligament'].includes(L.s.id));
    const on = L.organ === organ && L.levels.includes(level) && (level === 0 || facing) && d <= (L.s.maxD ?? Infinity) && detailVisible;
    L.el.classList.toggle('show', on);
    L.obj.visible = on; // CSS2DRenderer skips hidden objects: ~550 labels would otherwise be re-projected every frame
  }

  const phase = updateCycle(t, dt, flowOn && organ === 'heart');
  const kid = kidney.update(dt, { on: urineOn, active: organ === 'kidney' });
  const ves = vessels.update(dt, { on: vflowOn, active: organ === 'vessel', level });
  const eyePhase = eyes.update(dt, nearFocus);
  const dig = digestive.update(dt, { on: foodOn, active: organ === 'digestive', level });
  const end = endo.update(dt, { on: hormoneOn, active: organ === 'endo', level });
  const bon = bones.update(dt, { on: contractOn, active: organ === 'bone', level, t });
  const breath = lungs.update(dt, { breathing: breathOn, airflow: airOn, active: organ === 'lungs' });
  if (graphsOn && organ === 'lungs') graphs.draw(dt, breath.v, graphMode);
  const cond = $('cond').value === 'healthy' ? '' : `${$('cond').selectedOptions[0].text} · `;
  const kcond = $('kcond').value === 'healthy' ? '' : `${$('kcond').selectedOptions[0].text} · `;
  const phaseLabel = organ === 'eyes'
    ? (level === 2 ? eyePhase.text : 'Eyes · select a structure or open Eye section')
    : organ === 'vessel'
    ? ves.text
    : organ === 'digestive'
    ? dig.text
    : organ === 'muscle'
    ? (byId[selected]?.organ === 'muscle' && lv ? `${byId[selected].name} · ${byId[selected].kind.toLowerCase()}` : lv ? 'Muscles · tap one; Isolate fades the rest' : '~600 skeletal muscles · 40–50 % of body weight')
    : organ === 'endo'
    ? end.text
    : organ === 'bone'
    ? ['206 bones · axial 80 + appendicular 126 · tap the skeleton', 'Skeleton · muscles pull on bones, joints are the fulcrum',
      'Joints · fibrous (fixed) · cartilaginous (slight) · synovial (free) · right side shown', bon.text][level]
    : organ === 'kidney'
    ? kcond + [kid.text, kid.text, 'Urine path: papilla → minor calyx → major calyx → renal pelvis → ureter',
      'GFR 125 mL/min (180 L/day) · 99 % reabsorbed · 1–1.5 L urine/day'][level]
    : organ === 'brain'
    ? ['Central neural system = brain + spinal cord', 'Brain in the cranium · meninges cut back in steps',
      'Mid-sagittal section · forebrain, midbrain, hindbrain', 'Spinal cord · 31 pairs of spinal nerves', neuronPhase, reflexPhase][level]
    : organ === 'lungs'
    ? cond + (level === 3
      ? 'Gas exchange · O₂ in, CO₂ out by diffusion'
      : level === 4
        ? `Medulla fires each breath · ${!breathOn ? 'Paused' : breath.insp ? 'Glottis widens (inspiration)' : 'Glottis narrows (expiration)'}`
        : `12 breaths/min · ${!breathOn ? 'Paused' : breath.insp ? 'Inspiration (diaphragm + intercostals contract)' : 'Expiration (muscles relax)'}`)
    : phase < 0.125
      ? '72 bpm · Atrial systole'
      : phase < 0.5
        ? '72 bpm · Ventricular systole ("lub")'
        : '72 bpm · Joint diastole ("dub")';
  if (phaseLabel !== lastPhaseLabel) {
    lastPhaseLabel = phaseLabel;
    $('phase').textContent = phaseLabel;
  }

  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
});

