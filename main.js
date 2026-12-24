import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTour } from './tour.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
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
import { createFinder, createSearch, words } from './find.js';
import { createVoice } from './voice.js';
import { createQuiz } from './quiz.js';
import { createExam } from './exam.js';
import { HINDI } from './hindi.js';
import { inNeet } from './syllabus.js';
import { BONE_STRUCTURES } from './bones-data.js';
import { createBones, MUSCLE_C } from './anatomy-bones.js';
import { ENDO_STRUCTURES } from './endocrine-data.js';
import { createEndocrine, ISLET_C } from './anatomy-endocrine.js';
import { DIGESTIVE_STRUCTURES } from './digestive-data.js';
import { VESSEL_STRUCTURES } from './vessels-data.js';
import { createVessels } from './anatomy-vessels.js';
import { BLOOD_STRUCTURES } from './blood-data.js';
import { BLOOD_C, createBlood } from './anatomy-blood.js';
import { createLabelLayout } from './label-layout.js';
import { createDigestive, VILLUS_C } from './anatomy-digestive.js';
import { MUSCLE_STRUCTURES } from './muscles-data.js';
import { createMuscles } from './anatomy-muscles.js';
import { EYE_STRUCTURES } from './eyes-data.js';
import { createEyes, EYE_SECTION } from './anatomy-eyes.js';
import { EAR_STRUCTURES } from './ear-data.js';
import { createEar, EAR_C } from './anatomy-ear.js';
import { NERVE_STRUCTURES } from './nerves-data.js';
import { createNerves, nerveLevel } from './anatomy-nerves.js';
import { LYMPH_STRUCTURES } from './lymph-data.js';
import { createLymph, NODE_C } from './anatomy-lymph.js';
import { REPRODUCTIVE_STRUCTURES } from './reproductive-data.js';
import { TOPIC_STRUCTURES } from './topics-data.js';
import { createTopics, topicSources } from './anatomy-topics.js';
import { createReproductive, REPRODUCTIVE_VIEWS } from './anatomy-reproductive.js?v=46';

const ALL = [...EYE_STRUCTURES.map(s => ({ ...s, organ: 'eyes' })), ...EAR_STRUCTURES.map(s => ({ ...s, organ: 'ear' })), ...STRUCTURES.map(s => ({ ...s, organ: 'heart' })), ...LUNG_STRUCTURES.map(s => ({ ...s, organ: 'lungs' })),
  ...BRAIN_STRUCTURES.map(s => ({ ...s, organ: 'brain' })), ...KIDNEY_STRUCTURES.map(s => ({ ...s, organ: 'kidney' })), ...LYMPH_STRUCTURES.map(s => ({ ...s, organ: 'lymph' })), // order: which of two equal names the search offers first
  ...BONE_STRUCTURES.map(s => ({ ...s, organ: 'bone' })), ...ENDO_STRUCTURES.map(s => ({ ...s, organ: 'endo' })), ...DIGESTIVE_STRUCTURES.map(s => ({ ...s, organ: 'digestive' })), ...[...VESSEL_STRUCTURES, ...BLOOD_STRUCTURES].map(s => ({ ...s, organ: 'vessel' })),
  ...MUSCLE_STRUCTURES.map(s => ({ ...s, organ: 'muscle' })), ...REPRODUCTIVE_STRUCTURES, ...TOPIC_STRUCTURES, ...NERVE_STRUCTURES.map(s => ({ ...s, organ: 'nerves' }))];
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
// Hidden things (other organs, hundreds of labels) keep their place until they show again: no need to recompute it every frame
const place = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) { if (this.visible || force) place.call(this, force); };
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 900);
// Full 170 cm human body (crown ~+45.5, soles ~-124.5), heart at (0,0,0)
const BODY_VIEW = { target: v([-2.2, -34.5, 0]), dist: 265 };
camera.position.set(-2.2, -28.5, 265);

// Phones: no MSAA, lower pixel ratio, and the ratio drops further if frames stay slow (see the render loop)
const COARSE = matchMedia('(pointer: coarse)').matches;
let pixelRatio = Math.min(devicePixelRatio, COARSE ? 1.5 : 2);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: !COARSE, powerPreference: 'high-performance' }); } catch (e) {
  trouble('This browser cannot show 3D here (WebGL is off or not supported). Try another browser such as Chrome, Edge, Firefox or Safari, or another device.', true);
  window.started = true; // keep that message: the error below would replace it
  throw e;
}
renderer.domElement.addEventListener('webglcontextlost', () => trouble('The 3D view stopped, often because the device ran out of memory. Close other tabs or apps, then try again.'));
renderer.domElement.addEventListener('webglcontextrestored', () => ($('trouble').hidden = true));
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping; // ACES pushes tissue reds toward pink
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true;
renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('check'); // the check waits for the graphics card
$('app').appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
// Soft studio light: a warm dome, one big light above, a weaker one on each side and a dim floor
{
  const room = new THREE.Scene(), panel = (w, h, light, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.93).multiplyScalar(light), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); room.add(m); };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(mix(vec3(0.30, 0.27, 0.27), vec3(0.95, 0.93, 0.92), smoothstep(-0.7, 0.8, h)), 1.0); }' }));
  room.add(dome);
  panel(14, 10, 5, [2, 13, 6]); panel(6, 12, 3, [-14, 3, 5]); panel(5, 10, 2, [14, 2, 2]); panel(10, 4, 1.6, [0, 4, -15]);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
}
scene.environmentIntensity = 0.8;

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.className = 'labels';
$('app').appendChild(labelRenderer.domElement);
const layoutLabels = createLabelLayout(camera);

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

// The top bar and the buttons cover part of the picture, so every view is fitted into the free part between them (camera.aspect = that part's).
// The picture keeps its size while the bars are folded away; on phones an open card only moves it up.
const free = { y: 0, h: 0 }, bars = { top: 0, bottom: innerHeight };
function fitFree(dt) {
  const W = innerWidth, H = innerHeight, bar = document.querySelector('.bar').getBoundingClientRect(), hud = $('hud').getBoundingClientRect(), sheet = $('card').getBoundingClientRect();
  if (bar.height) bars.top = bar.bottom;
  if (hud.height) bars.bottom = hud.top;
  let { top, bottom } = bars;
  const guide = $('tour-box'), g = guide.getBoundingClientRect(); // phones: the guided tour takes a strip too
  if (narrow.matches && g.height) guide.classList.contains('top') ? (top = Math.max(top, g.bottom)) : (bottom = Math.min(bottom, g.top));
  const h = Math.max(H * 0.5, bottom - top), y = (top + (narrow.matches && sheet.height && sheet.top > top ? sheet.top : bottom) - h) / 2;
  const off = Math.abs(y - free.y) + Math.abs(h - free.h), k = !free.h || off < 1 ? 1 : 1 - Math.exp(-dt * 9);
  if (!off && free.w === W && free.H === H) return;
  free.y += (y - free.y) * k; free.h += (h - free.h) * k; free.w = W; free.H = H;
  camera.setViewOffset(W, free.h, 0, -free.y, W, H);
}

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
  shadow.name = 'floor-shadow';
  scene.add(shadow);
}

// ---------- organs ----------
// Per-organ zoom levels: crumbs, the views they fly to, and select() fly distances by level
const FRONT_DIR = v([0, 0.04, 1]).normalize();
const ORGANS = {
  eyes: {
    title: 'Eyes', crumbs: ['Body', 'Eyes', 'Eye section'], dist: [80, 20, 46],
    views: [BODY_VIEW, { target: v([-2.2, 28, 5]), get dist() { return 20 * Math.max(1, 0.95 / camera.aspect); }, dir: v([0, 0.05, 1]).normalize() },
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
      { target: v(innerWidth / innerHeight < 0.7 ? [2.3, -2, -13.4] : [-2.2, -2, -6]), dist: 105, dir: v([0.85, 0.05, 0.52]).normalize() },
      { target: NEURON_CENTER.clone(), get dist() { return 70 * Math.max(1, 1.3 / camera.aspect); }, // wide inset: back off on portrait screens
        dir: v([0, 0.06, 1]).normalize() },
      { target: REFLEX_VIEW.target, get dist() { return REFLEX_VIEW.dist * Math.max(1, 1.05 / camera.aspect); }, dir: REFLEX_VIEW.dir }],
    tools: ['signal'],
  },
  kidney: {
    title: 'Kidneys & urinary system', crumbs: ['Body', 'Kidneys', 'Inside', 'Nephron'], dist: [80, 30, 26, 28],
    views: [BODY_VIEW, { target: v([-2.2, -31, -1]), dist: 74, dir: v([0, 0.04, 1]).normalize() },
      { target: KIDNEY_INSET.clone(), get dist() { return 38 * Math.max(1, 0.64 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() },
      { target: NEPHRON_C.clone(), get dist() { return 92 * Math.max(1, 1.9 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: ['urine', 'kcond'],
  },
  bone: {
    title: 'Bones, joints & muscle', crumbs: ['Body', 'Skeleton', 'Joints', 'Muscle'], dist: [80, 60, 30, 30],
    views: [BODY_VIEW, { target: v([-2.2, -39, 0]), dist: 234 }, { target: v([-2.2, -39, 0]), dist: 234 },
      { target: MUSCLE_C.clone().add(v([0, 6, 0])), get dist() { return 84 * Math.max(1, 1.7 / camera.aspect); }, dir: v([0, 0.02, 1]).normalize() }],
    tools: ['regions', 'contract'],
    onCrumb: i => (jointsOn = i === 2), // Joints is a mode of the skeleton view, not a camera distance
  },
  muscle: {
    title: 'Muscular system', regions: [1, 2, 3, 4, 5], // tabs of one level: the one nearest to the camera is lit
    crumbs: ['Body', 'Muscles', 'Head & neck', 'Trunk', 'Arm', 'Leg'], dist: [80, 40, 30, 30, 30, 30],
    views: [BODY_VIEW, { target: v([-2.2, -39, 0]), dist: 234, dir: FRONT_DIR }, { target: v([-2.2, 28, 0]), dist: 52, dir: FRONT_DIR },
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
    title: 'Blood vessels', regions: [1, 2, 3, 4, 5], crumbs: ['Body', 'Vessels', 'Head & neck', 'Arm', 'Trunk', 'Leg', 'Blood cells'], tabs: [0, 1, 6], dist: [80, 40, 17], // tabs: level -> its button
    views: [BODY_VIEW, { target: v([-2.2, -40, 0]), dist: 232, dir: FRONT_DIR }, { target: v([-2.2, 16, 0]), dist: 64, dir: FRONT_DIR },
      { target: v([-26, -18, 0]), dist: 92, dir: FRONT_DIR }, { target: v([-2.2, -14, 0]), dist: 104, dir: FRONT_DIR }, { target: v([-12, -86, 0]), dist: 128, dir: FRONT_DIR },
      { target: BLOOD_C.clone(), get dist() { return 48 * Math.max(1, 0.86 / camera.aspect); }, dir: FRONT_DIR }],
    tools: ['vflow'],
  },
  nerves: {
    title: 'Nerves (PNS)', crumbs: ['Body', 'Nerves', 'Head & neck', 'Arm', 'Trunk', 'Leg'], dist: [80, 90, 40, 45, 50, 60],
    views: [BODY_VIEW, { target: v([-2.2, -36, 0]), dist: 232, dir: FRONT_DIR }, { target: v([-2.2, 20, 0]), dist: 64, dir: FRONT_DIR },
      { target: v([-24, -18, 0]), dist: 92, dir: FRONT_DIR }, { target: v([-2.2, -10, 0]), dist: 104, dir: FRONT_DIR }, { target: v([-9, -82, 0]), dist: 128, dir: FRONT_DIR }],
    tools: [],
  },
  tissues: { title: 'Animal tissues', crumbs: ['Body'], dist: [80], views: [BODY_VIEW], tools: [] }, // its views come from anatomy-topics.js
  lymph: {
    title: 'Lymphatic system', crumbs: ['Body', 'Lymph organs', 'Lymph node'], dist: [80, 40, 30],
    views: [BODY_VIEW, { target: v([-2.2, -14, 0]), get dist() { return 135 * Math.max(1, 0.5 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() },
      { target: NODE_C.clone(), get dist() { return 42 * Math.max(1, 1.75 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: [],
  },
  ear: {
    title: 'Ear', crumbs: ['Body', 'Ear in place', 'Close-up'], dist: [80, 16, 45],
    views: [BODY_VIEW, { target: v([-2.2, 27, -1.5]), get dist() { return 28 * Math.max(1, 0.9 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() },
      { target: EAR_C.clone(), get dist() { return 68 * Math.max(1, 0.78 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: [],
  },
  digestive: {
    title: 'Digestive system', crumbs: ['Body', 'Digestive tract', 'Mouth', 'Villus'], dist: [80, 34, 22, 40],
    views: [BODY_VIEW, { target: v([-2.2, -14, 0]), dist: 150, dir: v([0, 0.04, 1]).normalize() },
      { target: v([-2.2, 22, 4]), dist: 34, dir: v([0.35, 0.08, 1]).normalize() },
      { target: VILLUS_C.clone(), get dist() { return 58 * Math.max(1, 1.3 / camera.aspect); }, dir: v([0, 0.04, 1]).normalize() }],
    tools: ['food', 'omentum'],
  },
  reproductive: {
    title: 'Reproductive system', crumbs: ['Body', 'Male system', 'Female system', 'Inside'], dist: [80, 58, 48, 60],
    views: [BODY_VIEW, { target: REPRODUCTIVE_VIEWS[1].clone(), dist: 58, dir: FRONT_DIR },
      { target: REPRODUCTIVE_VIEWS[2].clone(), get dist() { return 48 * Math.max(1, 0.58 / camera.aspect); }, dir: FRONT_DIR },
      { target: REPRODUCTIVE_VIEWS[3].clone(), get dist() { return 82 * (innerWidth / innerHeight < 0.7 ? 1.72 : Math.max(1, 1.07 / camera.aspect)); }, dir: FRONT_DIR }],
    onCrumb: i => { if (i === 1 || i === 2) femaleView = i === 2; },
    tools: [],
  },
};
const FRONT = v([0, 0.05, 1]).normalize();
// Extra teaching views beside the body: each is one more tab of its organ
const topics = createTopics();
for (const T of topics) {
  const o = ORGANS[T.organ], n = o.crumbs.push(T.name) - 1;
  if (n !== T.level) (o.tabs ??= [...o.crumbs.keys()].slice(0, T.level))[T.level] = n;
  (o.dist ??= [])[T.level] ??= 40;
  o.views.push({ target: T.center.clone(), get dist() { return Math.max(T.size[1], T.size[0] / camera.aspect) * 1.55; }, dir: FRONT }); // the whole view fits
}
let organ = 'heart';
let femaleView = false; // Reproductive: the two pelvises overlap, so the camera target cannot tell which view is open

const tour = createTour({ here: () => here(), open: to => openLink(to), condition: c => { lungs.setCondition(c); $('cond').value = c; } });
$('help').onclick = tour.start;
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
ORGANS.digestive.views[2].target = digestive.mouthView.target;
const vessels = createVessels(), blood = createBlood();
scene.add(vessels.group, blood.group);
const nerves = createNerves();
scene.add(nerves.group);
const reproductive = createReproductive();
scene.add(reproductive.group);
const ear = createEar();
scene.add(ear.group);
const lymph = createLymph();
scene.add(lymph.group);
for (const T of topics) scene.add(T.group);
const { heart, parts, layer, dots, sac, build: buildHeart, updateCycle, setDisplayState } = createHumanHeart();
scene.add(heart);

let roots = null, bodyDone; // [organs.glb, body.glb] scenes, in place
const bodyReady = new Promise(r => (bodyDone = r));
const bodyCtrl = createHumanBody(bodyDone, (ctRoot, bodyRoot) => (roots = [ctRoot, bodyRoot]));
scene.add(bodyCtrl.group);

// A structure's meshes come from its own organ: an id can have meshes in another organ's module too
const MODS = { eyes: [eyes], nerves: [nerves], ear: [ear], lymph: [lymph], heart: [{ parts }], lungs: [lungs], brain: [brain, neuron, reflex], kidney: [kidney], bone: [bones], endo: [endo],
  muscle: [muscles], digestive: [digestive], vessel: [vessels, blood], reproductive: [reproductive], tissues: [] };
for (const T of topics) MODS[T.organ].push(T);
const partsOf = id => MODS[byId[id].organ].map(m => m.parts[id]).find(Boolean) ?? [];

// ---------- an organ's files and meshes are built the first time it is opened ----------
const withLabels = (done, addLabels) => (addLabels(), done);
const BUILD = {
  heart: buildHeart,
  lungs: () => lungs.build(...roots).then(addLungLabels),
  brain: () => {
    const done = brain.build(...roots);
    reflex.build(roots[1], brain.zCanal); // needs the brain's spinal canal
    return done.then(addBrainLabels);
  },
  kidney: () => kidney.build(roots[0]).then(addKidneyLabels),
  bone: () => bones.build(roots[1]).then(addBoneLabels), // the knee atlas (2.6 MB) follows on its own: bones.kneeLoaded
  eyes: () => eyes.build().then(addEyeLabels),
  endo: () => endo.build(roots[0]).then(addEndoLabels),
  muscle: () => withLabels(muscles.build(roots[1]), addMuscleLabels),
  vessel: () => vessels.build(...roots, { register: bodyCtrl.register, parent: bodyCtrl.group }).then(() => blood.build()).then(addVesselLabels),
  digestive: () => digestive.build(...roots).then(addDigestiveLabels),
  reproductive: () => reproductive.build(...roots).then(addReproductiveLabels),
  ear: () => ear.build(...roots).then(addEarLabels),
  nerves: () => nerves.build().then(addNerveLabels),
  lymph: () => lymph.build(...roots).then(addLymphLabels),
  tissues: async () => {},
};
async function addTopics(o) { // the views of this organ, once the organ itself is there
  for (const T of topics.filter(T => T.organ === o)) {
    await T.build(topicSources(roots, reproductive));
    for (const s of TOPIC_STRUCTURES) for (const a of T.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
    for (const n of T.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: o }, scene, n.pos, false, n.levels, n.cls);
  }
}
const built = {}, ready = new Set(); // organ -> promise of its one build; organs that are finished
let building = 0, asked = 0;
// Shaders are prepared off the main thread. Nothing is drawn meanwhile: drawing one that is not ready would freeze the page
let hold = 1; // 1 = the first load (start() lets go)
const nothing = new THREE.Scene(), pixel = new THREE.WebGLRenderTarget(1, 1);
const prepare = async () => {
  hold++;
  try {
    // three.js prepares every shader with the cutting planes of whatever it drew last: draw an empty scene first, or all come out wrong and are made twice
    renderer.setRenderTarget(pixel);
    renderer.render(nothing, camera);
    renderer.setRenderTarget(null);
    await renderer.compileAsync(scene, camera);
  } finally { hold--; }
};
const ensure = o => (built[o] ??= (async () => {
  building++;
  try {
    if (o !== 'heart') {
      await bodyReady;
      await new Promise(r => setTimeout(r, 40)); // let the loader paint: a build blocks the page for a moment
      // Builds measure the shared body meshes: undo the knee jerk and show the hidden teeth first (the next frame re-applies both)
      reflex.update(0, { on: false, active: false, selected });
      digestive.setDisplayState({ organ: '', level: 0 });
    }
    await BUILD[o]();
    await addTopics(o);
    await prepare();
    ready.add(o);
  } finally { building--; }
})());

const showLoading = text => { $('loading').textContent = text; $('loading').hidden = !text; };
// Waits for an organ with the loader up. False: it failed, or the user has asked for something else since
async function opened(o) {
  const n = ++asked;
  if (!ready.has(o)) {
    showLoading(`Loading ${NAMES[o][0].toLowerCase()}…`);
    try { await ensure(o); } catch (e) {
      console.error(o, e);
      if (n !== asked) return false;
      showLoading('');
      trouble(`Could not load ${NAMES[o][0].toLowerCase()}. Check your internet connection and try again.`);
      return false;
    }
    if (n !== asked) return false;
  }
  showLoading('');
  return true;
}

// Open the page with ?check: builds everything, then every structure must have geometry, a label and valid related links
async function selfCheck() {
  await Promise.all(Object.keys(BUILD).map(o => ensure(o).catch(e => console.error(o, e))));
  await bones.kneeLoaded;
  for (const s of ALL) {
    console.assert(byId[s.id] === s, 'id used twice:', s.id);
    console.assert(s.id === 'heart' || s.card || partsOf(s.id).length, 'no mesh for', s.id);
    console.assert(!s.levels.length || labels.some(L => L.s.id === s.id), 'no label for', s.id); // disorders: no label
    for (const r of s.related ?? []) console.assert(byId[r], 'bad related link', s.id, '->', r);
  }
  console.info(`[check] done: ${ALL.length} structures, ${ready.size} of ${Object.keys(BUILD).length} organs built`);
}

async function start() {
  await Promise.all([bodyReady, ensure('heart').catch(e => console.error('heart', e))]);
  await prepare().catch(e => console.error('shaders', e));
  hold--;
  window.started = true;
  if (!asked) showLoading('');
  // Phones: the loader fades away while the camera dives from a wide 3/4 view of the real 3D body into the beating heart
  // (skin and muscle fade on the way in); the tutorial starts after the dive
  const intro = $('intro');
  const begin = async () => {
    intro.remove();
    if (!asked && linkTo(LINK) && await openLink(LINK)) $('hint').hidden = true; // came for one part: no guide in front of it
    else tour.startIfNew();
    linked = true;
    if (new URLSearchParams(location.search).has('check')) selfCheck();
  };
  if (linkTo(LINK) || !matchMedia('(max-width: 720px), (pointer: coarse)').matches) begin();
  else setTimeout(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, hv = ORGANS.heart.views[1];
    if (!still) {
      controls.target.copy(BODY_VIEW.target);
      camera.position.copy(BODY_VIEW.target).addScaledVector(v([0.62, 0.22, 0.75]).normalize(), 300 * Math.max(1, 0.75 / camera.aspect));
      flyTo(hv.target, hv.dist, v([0.18, 0.06, 1]).normalize(), 3.6);
    }
    intro.classList.add('enter');
    setTimeout(begin, still ? 600 : 3700);
  }, Math.max(0, 1200 - performance.now())); // let the loader show briefly even when cached
}

// ---------- the address names the open part (#femur) or view (#kidney/nephron): to share, bookmark or reload it ----------
const LINK = location.hash.slice(1), TITLE = document.title;
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
let linked = false, addr = 0; // linked: the link the page was opened with has been followed
/** What is open, as openLink() takes it */
const here = () => selected ?? `${organ}/${slug(ORGANS[organ].crumbs[tab] ?? 'body')}`;
function showAddress() {
  clearTimeout(addr);
  addr = setTimeout(() => { // only once the camera rests: browsers limit how often this may change
    if (!linked) return;
    history.replaceState(null, '', here() === 'heart/heart' ? location.pathname + location.search : '#' + here());
    document.title = selected ? `${byId[selected].name} · ${NAMES[byId[selected].organ][0]} in 3D` : TITLE;
  }, 500);
}
/** "femur" or "kidney/nephron" → [organ, view number] or [organ, -1, part]; undefined: there is no such part or view */
function linkTo(to) {
  const [o, view] = to.split('/'), i = view === undefined || !Object.hasOwn(ORGANS, o) ? -1 : ORGANS[o].crumbs.findIndex(c => slug(c) === view);
  return i >= 0 ? [o, i] : view === undefined && Object.hasOwn(byId, o) ? [byId[o].organ, -1, o] : undefined;
}
async function openLink(to) {
  const [o, i, part] = linkTo(to) ?? [];
  if (!o) return false;
  if (part) return await select(part), true;
  if (o !== organ) await setOrgan(o);
  if (o === organ) { closeCard(); crumbs[i].click(); }
  return true;
}
addEventListener('hashchange', () => openLink(location.hash.slice(1)));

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
let omentumOn = false, isolateOn = true, hormoneOn = true, foodOn = true, vflowOn = true, signalOn = true, urineOn = true, contractOn = true, regionsOn = false, jointsOn = false;
$('isolate').onclick = () => toggle('isolate', (isolateOn = !isolateOn));
$('hormone').onclick = () => toggle('hormone', (hormoneOn = !hormoneOn));
$('food').onclick = () => toggle('food', (foodOn = !foodOn));
$('omentum').onclick = () => toggle('omentum', (omentumOn = !omentumOn));
$('vflow').onclick = () => toggle('vflow', (vflowOn = !vflowOn));
$('urine').onclick = () => toggle('urine', (urineOn = !urineOn));
$('kcond').onchange = e => (e.target.value === 'healthy' ? (kidney.setCondition('healthy'), closeCard()) : select(e.target.value));
$('contract').onclick = () => toggle('contract', (contractOn = !contractOn));
$('regions').onclick = () => { regionsOn = !regionsOn; toggle('regions', regionsOn); bones.setRegions(regionsOn); };
$('signal').onclick = () => toggle('signal', (signalOn = !signalOn));
$('air').onclick = () => {
  toggle('air', (airOn = !airOn));
  $('air-legend').hidden = !(organ === 'lungs' && airOn);
};
// Spirogram / O₂ curve panel
const graphs = createLungGraphs($('graph'));
let graphsOn = false, graphMode = 'spiro';
$('graphs').onclick = () => {
  toggle('graphs', (graphsOn = !graphsOn));
  $('graph-panel').hidden = !(organ === 'lungs' && graphsOn);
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
let hindi = false;
const nameOf = s => (hindi && HINDI[s.id]) || (s.short ?? s.name);
function makeLabel(s, parent, pos, left, levels, cls = '') {
  const el = document.createElement('button');
  el.className = `label k-${s.kind.toLowerCase().replace(/ /g, '-')} ${cls}`;
  const span = document.createElement('span'), line = s.id && document.createElement('i');
  span.textContent = nameOf(s);
  if (line) { line.className = 'line'; el.append(line, Object.assign(document.createElement('i'), { className: 'dot' })); }
  el.append(span);
  if (s.id) el.onclick = () => select(s.id);
  else el.tabIndex = -1;
  const obj = new CSS2DObject(el);
  obj.position.copy(pos);
  parent.add(obj);
  labels.push({ s, el, obj, levels, organ: s.organ, facing: s.organ === 'heart', text: span, line, left: !!left, cap: /\bcap\b/.test(cls) });
  return obj;
}
for (const s of ALL.filter(s => s.organ === 'heart' && s.anchor)) makeLabel(s, heart, v(s.anchor), s.anchor[0] < -0.5, s.levels);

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
    for (const a of muscles.anchors[s.id] ?? []) makeLabel({ ...s, maxD: s.major || s.id === 'muscular-system' ? 250 : 60 }, scene, a.pos, a.left, a.levels);
  for (const [id, d] of Object.entries(muscles.dist)) byId[id].dist = d; // fly-in distance from the muscle's size
}

const VES_FAR = ['descending-aorta', 'v-ivc', 'common-carotid-artery', 'subclavian-artery', 'brachial-artery', 'femoral-artery', 'femoral-vein', 'great-saphenous-vein',
  'internal-jugular-vein', 'hepatic-portal-vein', 'cephalic-vein', 'popliteal-artery', 'iliac-artery', 'iliac-vein', 'vascular-system'];
const VES_NEAR = ['palmar-arch', 'plantar-arch', 'dorsalis-pedis-artery', 'dorsal-venous-arch', 'circle-of-willis', 'basilar-artery', 'fibular-artery', 'small-saphenous-vein', 'median-cubital-vein', 'tibial-veins'];
function addNerveLabels() {
  for (const s of ALL.filter(s => s.organ === 'nerves'))
    for (const a of nerves.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
}
function addVesselLabels() {
  for (const s of ALL.filter(s => s.organ === 'vessel'))
    for (const a of vessels.anchors[s.id] ?? []) makeLabel({ ...s, maxD: VES_FAR.includes(s.id) ? Infinity : VES_NEAR.includes(s.id) ? 75 : 140 }, scene, a.pos, a.left, a.levels);
  for (const s of BLOOD_STRUCTURES) for (const a of blood.anchors[s.id] ?? []) makeLabel({ ...s, organ: 'vessel' }, scene, a.pos, a.left, a.levels);
  for (const n of blood.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'vessel' }, scene, n.pos, false, n.levels, n.cls);
}

const DIG_FAR = ['greater-omentum', 'digestive-system', 'oesophagus', 'stomach', 'liver', 'gall-bladder', 'pancreas-digestive', 'duodenum', 'small-intestine', 'large-intestine', 'villus', 'microvilli', 'lacteal', 'villus-capillary', 'goblet-cells'];
function addDigestiveLabels() {
  for (const s of ALL.filter(s => s.organ === 'digestive'))
    for (const a of digestive.anchors[s.id] ?? []) makeLabel({ ...s, maxD: DIG_FAR.includes(s.id) || a.levels.includes(2) || a.levels.includes(3) ? Infinity : 80 }, scene, a.pos, a.left, a.levels);
  for (const n of digestive.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'digestive' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addEyeLabels() {
  for (const s of ALL.filter(s => s.organ === 'eyes'))
    for (const a of eyes.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
  for (const n of eyes.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'eyes' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addEndoLabels() {
  for (const s of ALL.filter(s => s.organ === 'endo'))
    for (const a of endo.anchors[s.id] ?? []) makeLabel({ ...s, maxD: ['hypothalamus-gland', 'thyroid', 'thymus', 'adrenal-gland', 'pancreas', 'testis', 'ovary', 'endocrine-system', 'islets', 'alpha-cells', 'beta-cells'].includes(s.id) ? Infinity : 70 }, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of endo.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'endo', maxD: n.levels.includes(2) ? Infinity : 70 }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addLymphLabels() {
  for (const s of ALL.filter(s => s.organ === 'lymph'))
    for (const a of lymph.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
  for (const n of lymph.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'lymph' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addEarLabels() {
  for (const s of ALL.filter(s => s.organ === 'ear'))
    for (const a of ear.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels);
  for (const n of ear.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'ear' }, scene, n.pos, false, n.levels, n.cls ?? '');
}

function addReproductiveLabels() {
  for (const s of ALL.filter(s => s.organ === 'reproductive'))
    for (const a of reproductive.anchors[s.id] ?? []) makeLabel(s, scene, a.pos, a.left, a.levels ?? s.levels);
  for (const n of reproductive.notes) n.obj = makeLabel({ name: n.text, kind: 'note', organ: 'reproductive' }, scene, n.pos, false, n.levels, n.cls ?? '');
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

const report = (name, id) => `https://github.com/touseeb/human-anatomy/issues/new?${new URLSearchParams({ title: `Mistake: ${name}`, body: `Part: ${name} (${id})\n\nWhat is wrong, and what should it say?\n\n` })}`;
let tapped = false; // select() was called by a tap on the model, not by a menu or a label
async function select(id) {
  if (tapped && quiz.answer(id)) return;
  const s = byId[id];
  if (!(await opened(s.organ))) return;
  if (s.organ !== organ) showOrgan(s.organ, !s.levels.length); // a text-only card has no place of its own: show its organ
  if (selected) setGlow(selected, false);
  selected = id;
  if (id !== 'heart') setGlow(id, true);
  labels.forEach(L => L.el.classList.toggle('selected', L.s.id === id));

  $('c-kind').textContent = `${NAMES[s.organ][0]} › ${s.kind}`;
  $('c-name').textContent = hindi && HINDI[id] ? `${HINDI[id]} · ${s.name}` : s.name;
  $('c-specs').textContent = s.specs ?? '';
  $('c-specs').hidden = !s.specs;
  $('c-ecg').hidden = id !== 'ecg';
  $('c-func').textContent = s.func;
  $('c-neet').textContent = inNeet(s) ? 'NEET 2026 syllabus' : 'Extra: beyond NEET';
  $('c-neet').classList.toggle('extra', !inNeet(s));
  $('c-how').textContent = s.how;
  $('c-how').hidden = $('c-how').previousElementSibling.hidden = !s.how;
  $('c-points').hidden = $('c-points').previousElementSibling.hidden = !s.points.length;
  $('c-points').replaceChildren(...s.points.map(p => Object.assign(document.createElement('li'), { textContent: p })));
  $('c-related').replaceChildren(...(s.related ?? []).map(r =>
    Object.assign(document.createElement('button'), { textContent: byId[r].name, onclick: () => select(r) })));
  $('c-report').href = report(s.name, id);
  $('card').hidden = false;
  document.body.classList.add('card-open');
  showAddress();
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
  const lvl = s.organ === 'brain' || s.organ === 'ear' || s.organ === 'lymph' || s.organ === 'nerves' || s.organ === 'kidney' || s.organ === 'bone' || s.organ === 'endo' || s.organ === 'muscle' || s.organ === 'digestive' || s.organ === 'vessel' || s.organ === 'eyes' || s.organ === 'reproductive' ? (s.levels.includes(level) ? level : s.levels[0]) : s.levels.at(-1) === 3 ? 3 : s.levels[0];
  const own = labels.filter(L => L.s.id === id && L.organ === s.organ), L = own.find(L => L.levels.includes(lvl)) ?? own[0];
  if (id === 'eyes-system') return flyTo(ORGANS.eyes.views[1].target, ORGANS.eyes.views[1].dist, FRONT);
  if (id === 'lungs') return flyTo(ORGANS.lungs.views[1].target, ORGANS.lungs.views[1].dist);
  if (id === 'alveoli') return flyTo(ORGANS.lungs.views[3].target, ORGANS.lungs.views[3].dist);
  if (id === 'kidneys') return flyTo(ORGANS.kidney.views[1].target, ORGANS.kidney.views[1].dist, ORGANS.kidney.views[1].dir);
  if (id === 'skeleton') return flyTo(ORGANS.bone.views[1].target, ORGANS.bone.views[1].dist);
  if (id === 'nerves-system') return flyTo(ORGANS.nerves.views[1].target, ORGANS.nerves.views[1].dist, FRONT);
  if (id === 'brain') return flyTo(ORGANS.brain.views[1].target, ORGANS.brain.views[1].dist, ORGANS.brain.views[1].dir);
  if (s.organ === 'brain' && lvl === 5) return level === 5 ? undefined : flyTo(REFLEX_VIEW.target, ORGANS.brain.views[5].dist, REFLEX_VIEW.dir);
  // Head and neck parts: approach from the front-side view unless already there; brain parts: that level's view
  const dir = s.view ? v(s.view).normalize()
    : s.organ === 'ear' || s.organ === 'tissues' ? FRONT
    : s.organ === 'lymph' || s.organ === 'nerves' ? FRONT
    : s.organ === 'kidney' ? (lvl >= 2 ? FRONT : null)
    : s.organ === 'bone' ? (lvl === 3 ? FRONT : null)
    : s.organ === 'endo' || s.organ === 'digestive' || s.organ === 'vessel' || s.organ === 'eyes' ? FRONT
    : s.organ === 'muscle' || s.organ === 'reproductive' ? FRONT
    : s.organ === 'brain' ? (lvl !== level ? ORGANS.brain.views[lvl]?.dir : null)
      : s.organ === 'lungs' && s.levels.includes(4) && level !== 4 ? ORGANS.lungs.views[4].dir : null;
  if (s.organ === 'reproductive' && L && lvl !== 3) femaleView = lvl === 2 || id === 'rep-female-system';
  if (L) flyTo(L.obj.getWorldPosition(new THREE.Vector3()), s.dist ?? ORGANS[s.organ].dist[lvl], dir);
}

// ECG trace of the card: two beats, a dot runs along in step with the heart (atria contract at 0, ventricles from 0.125 of the beat)
const WAVES = [['P', 0.0, 0.028, 0.16], ['Q', 0.098, 0.008, -0.12], ['R', 0.117, 0.009, 1], ['S', 0.137, 0.009, -0.24], ['T', 0.4, 0.05, 0.28]];
const ecgAt = p => WAVES.reduce((s, [, at, w, h]) => { const x = p - at - Math.round(p - at); return s + h * Math.exp(-(x * x) / (2 * w * w)); }, 0);
function drawEcg(phase, beat) {
  const g = $('c-ecg').getContext('2d'), W = 600, H = 180, Y = v => 128 - v * 92, X = b => (b / 2) * W;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#f3cfc8'; g.lineWidth = 1; g.beginPath();
  for (let x = 0; x <= W; x += 20) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = 0; y <= H; y += 20) { g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();
  g.strokeStyle = '#a3261b'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
  for (let x = 0; x <= W; x++) g.lineTo(x, Y(ecgAt(x / X(1) - 0.2))); // the beat starts a fifth in, so P is not cut
  g.stroke();
  g.fillStyle = '#202124'; g.font = '600 22px system-ui, sans-serif'; g.textAlign = 'center';
  for (const [n, at, , h] of WAVES) for (const b of [0, 1]) g.fillText(n, X(b + 0.2 + at) + (n === 'Q' ? -13 : n === 'S' ? 15 : n === 'R' ? 18 : 0), n === 'R' ? 46 : h < 0 ? Y(h) + 24 : Y(h) - 12);
  const b = ((beat % 2) + phase + 0.2) % 2;
  g.fillStyle = '#1a73e8'; g.beginPath(); g.arc(X(b), Y(ecgAt(b - 0.2)), 8, 0, 7); g.fill();
}

function closeCard() {
  showAddress();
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
  tapped = true;
  try { pickAt(e); } finally { tapped = false; }
});
function pickAt(e) {
  if (shownTopic) {
    const hit = ray.intersectObjects(shownTopic.targets, false)[0];
    if (hit) select(hit.object.userData.id);
    return;
  }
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
    if (hit) select(level === 0 ? 'muscular-system' : hit.object.userData.muscle);
    return;
  }
  if (organ === 'vessel' && level === 2) {
    const hit = ray.intersectObjects(blood.targets, false)[0];
    if (hit) select(hit.object.userData.id);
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
  if (organ === 'nerves') {
    let hit;
    for (const [dx, dy] of e.pointerType === 'touch' ? [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]] : [[0, 0]]) {
      ray.setFromCamera(new THREE.Vector2(((e.clientX + dx) / innerWidth) * 2 - 1, -((e.clientY + dy) / innerHeight) * 2 + 1), camera);
      if ((hit = ray.intersectObjects(nerves.targetsAt[level] ?? [], false).find(h => shown(h.object)))) break;
    }
    if (hit) select(level === 0 ? 'nerves-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'lymph') {
    const hit = ray.intersectObjects(lymph.targetsAt[level] ?? [], false).find(h => shown(h.object));
    if (hit) select(level === 0 ? 'lymph-system' : hit.object.userData.id);
    return;
  }
  if (organ === 'ear') {
    const hit = ray.intersectObjects(ear.targetsAt[level] ?? [], false).find(h => shown(h.object));
    if (hit) select(level === 0 ? 'ear-system' : hit.object.userData.id);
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
  if (organ === 'reproductive') {
    // The organs are hidden in the Body view, so a tap on the body opens the system whose label is nearer
    const hit = ray.intersectObjects(level === 0 ? [bodyCtrl.group] : reproductive.targetsAt[level] ?? [], level === 0).find(h => shown(h.object) && h.object.material.visible !== false && (level === 0 || h.object.material.opacity > 0.2));
    const away = id => reproductive.anchors[id][0].pos.distanceTo(hit.point);
    if (hit) select(level ? hit.object.userData.id : away('rep-male-system') < away('rep-female-system') ? 'rep-male-system' : 'rep-female-system');
    return;
  }
  if (organ === 'brain') {
    const hits = ray.intersectObjects([brain, brain, brain, brain, neuron, reflex][level]?.targets ?? [], false).filter(h => shown(h.object) && unclipped(h) &&
      h.object.material.visible !== false && (!h.object.material.transparent || h.object.material.opacity > 0.3));
    const hit = hits.find(h => h.object.userData.id !== 'effector') ?? hits[0]; // nerve paths inside the see-through quadriceps win
    if (!hit) return;
    const id = hit.object.userData.id, cord = CORD_IDS.includes(id);
    select(level === 0 ? (cord ? 'spinal-cord' : 'brain') : level === 3 && !cord && !id.startsWith('cord-') && id !== 'dura-mater' ? 'brain' : id);
    return;
  }

  const targets = level === 2 ? [...layer.inner, ...layer.outer] : level === 1 ? [...layer.outer, ...sac.children] : layer.outer;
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
}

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
async function setOrgan(o) {
  if (await opened(o)) showOrgan(o);
}
function showOrgan(o, flyThere = true) {
  organ = o;
  const cfg = ORGANS[o];
  menu.setCurrent(o);
  $('title-organ').textContent = cfg.title;
  crumbs = cfg.crumbs.map((name, i) => Object.assign(document.createElement('button'), {
    textContent: name,
    onclick: () => { cfg.onCrumb?.(i); flyTo(cfg.views[i].target, cfg.views[i].dist, cfg.views[i].dir); },
  }));
  $('crumbs').replaceChildren(...crumbs);
  for (const id of ['near-focus', 'flow', 'breath', 'air', 'graphs', 'cond', 'signal', 'urine', 'kcond', 'regions', 'contract', 'hormone', 'isolate', 'food', 'omentum', 'vflow']) $(id).hidden = !cfg.tools.includes(id);
  $('legend').hidden = !(o === 'heart' && flowOn);
  $('air-legend').hidden = !(o === 'lungs' && airOn);
  $('graph-panel').hidden = !(o === 'lungs' && graphsOn);
  dots.forEach(d => (d.visible = flowOn && o === 'heart'));
  quiz?.stop();
  closeCard();
  level = -1;
  femaleView = false; // opens on the male view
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
let level = -1, tab = -1, shownTopic;
const floorShadow = scene.getObjectByName('floor-shadow');
let lastPhaseLabel = '';
const smooth = THREE.MathUtils.smoothstep;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
new ResizeObserver(() => document.documentElement.style.setProperty('--hdr', document.querySelector('.bar').offsetHeight + 'px')).observe(document.querySelector('.bar'));
const menu = createMenu({ ORGANS, ALL, byId, onOrgan: setOrgan, onBody: () => { asked++; showLoading(''); jointsOn = false; flyTo(BODY_VIEW.target, BODY_VIEW.dist); }, onSelect: select });
// ---------- search, quiz, Hindi names, systems ----------
const find = createFinder(ALL);
const goTo = r => (r.organ ? setOrgan(r.organ) : select(r.id));
createSearch({ find, onPick: goTo });
const quiz = createQuiz({
  name: id => nameOf(byId[id]),
  // parts named in the open view that have a mesh of their own to tap
  candidates: () => [...new Set(labels.filter(L => L.organ === organ && L.s.id && L.levels.includes(level) && !byId[L.s.id].card && partsOf(L.s.id).some(m => shown(m))).map(L => L.s.id))],
  openView: () => { closeCard(); if (level > 0) return false; crumbs[1].click(); return true; },
  show: id => select(id).then(() => setTimeout(closeCard, 3300)),
});
createExam({ organOf: id => byId[id].organ, organ: () => organ, title: o => NAMES[o][0], open: () => { quiz.stop(); closeCard(); }, show: id => select(id), report });
/** One spoken (or typed) request, given as the guesses of the speech service, best first. Returns what was done, or null. */
async function command(guesses) {
  const zoom = k => flyTo(controls.target.clone(), THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * k, controls.minDistance, controls.maxDistance), null, 0.5);
  for (const text of guesses) {
    const w = words(text), has = (...l) => l.some(x => w.includes(x));
    if (has('zoom', 'ज़ूम'.normalize('NFD'), 'जूम', 'closer', 'bigger', 'smaller')) { const out = /\bout\b|smaller|आउट|छोटा/.test(text.toLowerCase()); zoom(out ? 1.6 : 0.6); return { text, title: out ? 'Zoom out' : 'Zoom in' }; }
    if (has('close', 'बंद') || /band kar/i.test(text)) { closeCard(); return { text, title: 'Close' }; }
    if (has('body', 'शरीर') && w.every(x => ['whole', 'full', 'entire', 'body', 'back', 'पूरा', 'शरीर'].includes(x))) { closeCard(); crumbs[0].click(); return { text, title: 'Whole body' }; }
  }
  // the guess that fits a name best
  const [hit, said] = guesses.map(t => [find(t)[0], t]).reduce((a, b) => ((b[0]?.score ?? 0) > (a[0]?.score ?? 0) ? b : a));
  // "inside the heart", "nerves of the arm": a tab of the organ asked for, or of the open one
  const o = hit?.organ ?? organ, w = words(said);
  const tab = ORGANS[o].crumbs.findLastIndex((c, i) => i && words(c).every(x => w.includes(x))); // last: tab 1 is the organ's own name
  if (tab > 0 && (hit?.organ || !hit || hit.score < 100)) {
    if (o !== organ) await setOrgan(o);
    closeCard();
    crumbs[tab].click();
    return { text: said, title: `${NAMES[o][0]} › ${ORGANS[o].crumbs[tab]}` };
  }
  if (!hit) return null;
  await goTo(hit);
  return { text: said, title: hit.title };
}
createVoice({ run: command, lang: () => (hindi ? 'hi-IN' : 'en-IN'), stay: !COARSE });
$('hindi').onclick = () => {
  hindi = !hindi;
  $('hindi').setAttribute('aria-pressed', hindi);
  for (const L of labels) if (L.s.id) { L.text.textContent = nameOf(L.s); L.w = L.h = 0; } // measured again by the layout
  if (selected) select(selected);
};
$('layers').onchange = () => {
  const v = $('layers').value, on = k => (v === 'none' ? false : v.includes(k) || undefined);
  if (on('vessel')) ensure('vessel').catch(e => console.error('vessel', e));
  bodyCtrl.setSystems(v ? { bone: on('bone'), muscle: on('muscle'), vessel: on('vessel') } : null);
};
showOrgan('heart', false);
start();

let slowN = 0, slowT = 0;
let drawn = 0;
renderer.setAnimationLoop(now => {
  if (hold || now - drawn < 11) return; // 60 to 90 frames a second are enough: a 144 Hz screen would cost more than twice the work
  drawn = now;
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  // Adaptive resolution: if 45 frames average > 25 ms, step the pixel ratio down (never back up)
  if (raw < 0.25 && $('loading').hidden && !building) {
    slowT += raw;
    if (++slowN === 45) {
      if (slowT / 45 > 0.025 && pixelRatio > 0.75) {
        pixelRatio -= 0.25;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(innerWidth, innerHeight);
      }
      slowN = slowT = 0;
    }
  }
  const t = clock.elapsedTime;
  fitFree(dt);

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
  floorShadow.visible = Math.abs(controls.target.x + 2.2) < 45; // not behind the magnified views beside the body
  shownTopic = topics.find(T => T.organ === organ && controls.target.distanceTo(T.center) < Math.max(...T.size) * 0.8);
  for (const T of topics) T.group.visible = T === shownTopic;
  if (shownTopic) {
    lv = shownTopic.level;
    bodyCtrl.setOpacityFactor(0, 0, 0, 0, { bone: 0, muscle: 0, vessel: 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = false;
    lungs.setDisplayState({ organ, level: lv, farT: 0, airT: 0, selected });
    shownTopic.update(dt);
  } else if (organ === 'heart') {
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
    const bodyT = nearInset ? 0 : smooth(d, 110, 200); // the body never shows behind an inset, from any side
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
    const bodyT = lv > 1 ? 0 : smooth(d, 110, 200);
    far = bodyT;
    bodyCtrl.setOpacityFactor(...[[bodyT, bodyT, bodyT, undefined], [0.08, 0.05, 0, 0.5], [0, 0, 0, 0], [0, 0, 0, 0]][lv]);
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: bodyT, airT: 0, selected });
  } else if (organ === 'bone') {
    // Bones: body (muscle ghosted over the skeleton) > skeleton > joints (markers, bones ghosted) > muscle fibre + sarcomere inset
    const nearMus = controls.target.distanceTo(MUSCLE_C) < 45, mt = smooth(d, 238, 262);
    lv = nearMus ? 3 : d > 250 ? 0 : jointsOn ? 2 : 1;
    far = lv < 2 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: [1, 1, 0.45, 0][lv], muscle: lv < 2 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'muscle') {
    // Muscles: body (muscles ghosted) > every muscle solid with the skeleton ghosted; Isolate fades all but the selected muscle
    const mt = smooth(d, 238, 262);
    lv = d > 250 ? 0 : 1;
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
    lv = controls.target.distanceTo(BLOOD_C) < 30 ? 2 : d > 250 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: [1, 0.3, 0][lv], muscle: lv === 0 ? 0.55 * mt : lv === 1 ? 0.12 : 0, vessel: [undefined, 0.95, 0][lv] });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv < 2;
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
  } else if (organ === 'nerves') {
    // Nerves: body (nerves faint) > every nerve solid, skeleton and muscles ghosted
    const mt = smooth(d, 238, 262);
    lv = nerveLevel(controls.target, d);
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, undefined, { bone: lv === 0 ? 1 : 0.22, muscle: lv === 0 ? 0.55 * mt : 0.06 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'tissues') { // on the way to a view: just the body
    lv = 0;
    far = smooth(d, 165, 215);
    bodyCtrl.setOpacityFactor(far, far, far, far, { bone: 1, muscle: 0.55 * far });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = true;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'lymph') {
    // body > parts in place (soft body hidden, skeleton ghosted) > magnified inset beside the body
    const inset = controls.target.distanceTo(NODE_C) < 30, mt = smooth(d, 165, 215);
    lv = inset ? 2 : d > 190 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, far, { bone: [1, 0.3, 0][lv], muscle: lv === 0 ? 0.55 * mt : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else if (organ === 'ear') {
    // body > parts in place (soft body hidden, skeleton ghosted) > magnified inset beside the body
    const inset = controls.target.distanceTo(EAR_C) < 35, mt = smooth(d, 80, 140);
    lv = inset ? 2 : d > 80 ? 0 : 1;
    far = lv === 0 ? mt : 0;
    bodyCtrl.setOpacityFactor(far, far, far, far, { bone: [1, 0.25, 0][lv], muscle: lv === 0 ? 0.55 * mt : 0 });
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
  } else if (organ === 'reproductive') {
    const atDetail = controls.target.distanceTo(REPRODUCTIVE_VIEWS[3]) < (innerWidth / innerHeight < 0.7 ? 50 : 30); // phone: one tall column
    const mt = smooth(d, 160, 205);
    lv = atDetail ? 3 : d > 190 ? 0 : femaleView ? 2 : 1;
    far = lv === 0 ? mt : 0;
    const context = lv === 1 ? 0.07 : lv === 2 ? 0.09 : far;
    bodyCtrl.setOpacityFactor(context, context, context, undefined,
      { bone: lv === 0 ? 1 : lv === 1 ? 0.38 : lv === 2 ? 0.48 : 0, muscle: lv === 0 ? 0.55 * mt : lv === 1 ? 0.12 : lv === 2 ? 0.16 : 0 });
    setDisplayState(0, false);
    for (const m of layer.inner) m.visible = false;
    heart.visible = lv === 0;
    lungs.setDisplayState({ organ, level: lv, farT: far, airT: 0, selected });
  } else {
    // Brain: body > brain in the skull (meninges cut back) > mid-sagittal section > spinal cord + nerves;
    // Neuron = magnified inset beside the body; Reflex arc = looking at the right leg
    const tg = controls.target, head = tg.y > 18;
    const nearNeuron = tg.distanceTo(NEURON_CENTER) < 30;
    const legView = !nearNeuron && tg.x < -7 && tg.y < -36 && tg.y > -105 && d < 240; // right leg only, not the midline cord
    lv = nearNeuron ? 4 : legView ? 5 : head && d < 34 ? 2 : head && d < 110 ? 1 : d < 120 ? 3 : 0;
    const bodyT = nearNeuron ? 0 : smooth(d, 110, 200);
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
  digestive.setDisplayState({ organ, level: lv, omentum: omentumOn || selected === 'greater-omentum' });
  reproductive.setDisplayState({ organ, level: lv });
  ear.setDisplayState({ organ, level: lv });
  lymph.setDisplayState({ organ, level: lv });
  nerves.setDisplayState({ organ, level: lv });
  blood.group.visible = organ === 'vessel' && lv === 2;
  neuron.group.visible = organ === 'brain' && lv === 4;
  const neuronPhase = neuron.update(dt, { on: signalOn, selected });
  const reflexPhase = reflex.update(dt, { on: signalOn, active: organ === 'brain' && lv === 5, selected });
  if (organ === 'heart') heart.visible = true;

  const cfg = ORGANS[organ], from = i => cfg.views[i].target.distanceTo(controls.target) + Math.abs(cfg.views[i].dist - d) / 2;
  const lit = lv === 1 && cfg.regions ? cfg.regions.reduce((a, b) => (from(b) < from(a) ? b : a)) : cfg.tabs?.[lv] ?? lv;
  if (lv !== level || lit !== tab) {
    level = lv; tab = lit;
    showAddress();
    crumbs.forEach((b, i) => b.classList.toggle('active', i === tab));
    const on = crumbs[tab], row = on?.parentElement; // phone: the tab row scrolls
    row?.scrollTo({ left: on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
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
    const on = L.organ === organ && L.levels.includes(level) && (level === 0 || facing) && d <= (L.s.maxD ?? Infinity) && detailVisible && (L.s.id !== 'greater-omentum' || omentumOn || selected === L.s.id);
    L.el.classList.toggle('show', on);
    L.obj.visible = on; // CSS2DRenderer skips hidden objects: ~550 labels would otherwise be re-projected every frame
  }

  sac.visible = organ === 'heart' && level === 1;
  const phase = updateCycle(t, dt, flowOn && organ === 'heart');
  if (selected === 'ecg') drawEcg(phase, Math.floor(t / 0.8));
  const kid = kidney.update(dt, { on: urineOn, active: organ === 'kidney' });
  const ves = vessels.update(dt, { on: vflowOn, active: organ === 'vessel', level });
  const eyePhase = eyes.update(dt, nearFocus);
  const dig = digestive.update(dt, { on: foodOn, active: organ === 'digestive', level });
  const ears = ear.update(dt, { active: organ === 'ear', level });
  const nrv = nerves.update(dt, { level });
  const lym = lymph.update(dt, { active: organ === 'lymph', level });
  const end = endo.update(dt, { on: hormoneOn, active: organ === 'endo', level });
  const bon = bones.update(dt, { on: contractOn, active: organ === 'bone', level, t });
  const breath = lungs.update(dt, { breathing: breathOn, airflow: airOn, active: organ === 'lungs' });
  if (graphsOn && organ === 'lungs') graphs.draw(dt, breath.v, graphMode);
  const cond = $('cond').value === 'healthy' ? '' : `${$('cond').selectedOptions[0].text} · `;
  const kcond = $('kcond').value === 'healthy' ? '' : `${$('kcond').selectedOptions[0].text} · `;
  const phaseLabel = shownTopic
    ? shownTopic.status
    : organ === 'eyes'
    ? (level === 2 ? eyePhase.text : 'Eyes · select a structure or open Eye section')
    : organ === 'vessel'
    ? (level === 2 ? 'Red cells carry O₂ · white cells defend · platelets start clotting' : ves.text)
    : organ === 'nerves'
    ? nrv.text
    : organ === 'lymph'
    ? lym.text
    : organ === 'ear'
    ? ears.text
    : organ === 'digestive'
    ? dig.text
    : organ === 'muscle'
    ? (byId[selected]?.organ === 'muscle' && lv ? `${byId[selected].name} · ${byId[selected].kind.toLowerCase()}` : lv ? 'Muscles · tap one; Isolate fades the rest' : '~600 skeletal muscles · 40–50 % of body weight')
    : organ === 'endo'
    ? end.text
    : organ === 'bone'
    ? ['206 bones · axial 80 + appendicular 126 · tap the skeleton', 'Skeleton · muscles pull on bones, joints are the fulcrum',
      'Joints · fibrous (fixed) · cartilaginous (slight) · synovial (free)', bon.text][level]
    : organ === 'kidney'
    ? kcond + [kid.text, kid.text, 'Urine path: papilla → minor calyx → major calyx → renal pelvis → ureter',
      'GFR 125 mL/min (180 L/day) · 99 % reabsorbed · 1–1.5 L urine/day'][level]
    : organ === 'brain'
    ? ['Central neural system = brain + spinal cord', 'Brain in the cranium · meninges cut back in steps',
      'Mid-sagittal section · forebrain, midbrain, hindbrain', 'Spinal cord · 31 pairs of spinal nerves', neuronPhase, reflexPhase][level]
    : organ === 'reproductive'
    ? ['Male and female reproductive anatomy', 'Male reproductive system · testes, ducts and accessory glands', 'Female reproductive system · ovaries, tubes, uterus and vagina', 'Magnified reproductive organs · uterus, prostate, breast and placenta cut open; gametes and seminiferous tubule'][level]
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
  layoutLabels(labels, selected);
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
  for (const L of labels) L.w = L.h = 0; // measure again
});

