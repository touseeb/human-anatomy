import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTaperedTube } from './geom-helpers.js';
import { NEURON_TREE } from './neuron-tree.js';

/**
 * Magnified neuron inset (model, ×1 500), floating to the body's right at NEURON_CENTER.
 * Row 1: multipolar myelinated neuron (dendrites, cell body + Nissl's granules, axon hillock, myelin sheath /
 *        Schwann cells, nodes of Ranvier, axon terminals, synaptic knobs) with saltatory conduction.
 * Row 2: non-myelinated fibre: continuous conduction with +/− membrane charges and Na⁺ in / K⁺ out.
 * Row 3: chemical synapse (vesicles, cleft, neurotransmitter, receptors) and electrical synapse (gap junctions).
 * Row 4: neuron types: multipolar, bipolar, unipolar.
 */
export const NEURON_CENTER = new THREE.Vector3(-75, 4, 0);
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep: ss } = THREE.MathUtils;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const CYCLE = 4; // s per impulse
const Y1 = 18, Y2 = 7, Y3 = -3, Y4 = -13;

export function createNeuron() {
  const group = new THREE.Group();
  group.visible = false;
  const parts = {}, targets = [], anchors = {}, notes = [];
  const reg = (id, mesh, parent = group) => {
    mesh.userData.id = id;
    mesh.userData.baseEmissive = mesh.material.emissive?.getHex() ?? 0;
    (parts[id] ??= []).push(mesh);
    targets.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const anchor = (id, x, y, z = 0, left = false) => (anchors[id] ??= []).push({ pos: V(x, y, z), left, levels: [4] });
  const note = (text, x, y, cls = '') => {
    const n = { text, pos: V(x, y, 0.5), levels: [4], cls };
    notes.push(n);
    return n;
  };
  const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, ...o });
  const tube = (pts, r0, r1, seg = 16, rad = 10) => buildTaperedTube(pts.map(p => p.toArray()), u => lerp(r0, r1, u), seg, rad);
  const ball = (r, p, d = 10) => new THREE.SphereGeometry(r, d, Math.ceil(d * 0.75)).translate(p.x, p.y, p.z);
  // Branching dendrite: each segment bends a little, then forks in two
  function tree(geos, p, dir, len, r, depth) {
    const side = V(-dir.y, dir.x, 0).normalize();
    const mid = p.clone().addScaledVector(dir, len * 0.5).addScaledVector(side, (rnd() - 0.5) * len * 0.2);
    const bend = dir.clone().addScaledVector(side, (rnd() - 0.5) * 0.5).add(V(0, 0, (rnd() - 0.5) * 0.3)).normalize();
    const end = mid.clone().addScaledVector(bend, len * 0.5), r1 = r * 0.6;
    geos.push(tube([p, mid, end], r, r1, 10, 8), ball(r1, end, 8));
    if (depth > 0) for (const s of [-1, 1]) tree(geos, end, bend.clone().applyAxisAngle(V(0, 0, 1), s * (0.3 + rnd() * 0.35)), len * (0.62 + rnd() * 0.15), r1, depth - 1);
    return end;
  }
  // Rounded sleeve / bulb along +x from a lathe profile [[radius, length], …]
  const lathe = (prof, x0, y, seg = 32) => new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg).rotateZ(-Math.PI / 2).translate(x0, y, 0);

  const cellMat = mat(0xd9a3c0, { roughness: 0.45 });
  const somaMat = mat(0xd9a3c0, { transparent: true, opacity: 0.6, depthWrite: false });
  const nucMat = mat(0x6a3f8f), nisslMat = mat(0x4b2a6b, { roughness: 0.7 });
  const myelinMat = mat(0xf3e8c8, { roughness: 0.35, clearcoat: 0.6 });
  const glowMat = c => mat(c, { emissive: c, emissiveIntensity: 1.2, transparent: true, opacity: 0.85, depthWrite: false });

  // ---------- 1. multipolar myelinated neuron ----------
  const S = V(-90, Y1, 0);
  // Dendrites traced from a real human neuron (neuron-tree.js, µm). Real thickness and branching; the far ends are drawn pulled in.
  const TURN = 0.75, MU = 0.16;
  const place = (x, y, z) => { const p = V(x, y, z).applyAxisAngle(V(0, 0, 1), TURN), r = p.length(); return p.setLength(r < 13 ? r * MU : 13 * MU + 0.24 * (r - 13) ** 0.6); };
  const branches = NEURON_TREE.map(b => { const pts = []; for (let i = 0; i < b.length; i += 4) pts.push({ p: place(b[i], b[i + 1], b[i + 2]), r: Math.max(b[i + 3] * MU, 0.09) }); return pts; });
  const stems = branches.filter(b => b[0].p.length() < 0.01);
  for (const b of stems) { b[0].p.copy(b[1].p).setLength(1.3); b[0].r = b[1].r * 1.7; }
  const dDirs = stems.map(b => b[1].p.clone().normalize());
  const somaGeo = new THREE.IcosahedronGeometry(1, 5);
  {
    const p = somaGeo.attributes.position, n = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i);
      let b = 0.45 * Math.max(0, n.x) ** 4;
      for (const d of dDirs) b = Math.max(b, 0.4 * Math.max(0, n.dot(d)) ** 8);
      p.setXYZ(i, S.x + n.x * 2 * (1 + b), S.y + n.y * 2 * (1 + b), n.z * 1.6 * (1 + b));
    }
    somaGeo.computeVertexNormals();
  }
  reg('cell-body', new THREE.Mesh(somaGeo, somaMat));
  reg('cell-body', new THREE.Mesh(mergeGeometries([ball(0.85, V(S.x - 0.2, S.y + 0.15, 0), 20), ball(0.26, V(S.x - 0.05, S.y + 0.3, 0.6), 10)]), nucMat));
  const nissl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 5).scale(1.4, 1, 0.7), nisslMat, 110);
  for (let i = 0, m = new THREE.Matrix4(), q = new THREE.Quaternion(); i < 110; i++) {
    const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), r = 1.15 + rnd() * 0.6;
    q.setFromUnitVectors(V(1, 0, 0), V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
    nissl.setMatrixAt(i, m.compose(V(S.x + d.x * r, S.y + d.y * r, d.z * r * 0.75), q, V(1, 1, 1)));
  }
  reg('nissl-granules', nissl);
  const dGeos = [];
  for (const b of branches) dGeos.push(buildTaperedTube(b.map(q => q.p.clone().add(S).toArray()), u => { const f = u * (b.length - 1), i = Math.min(b.length - 2, Math.floor(f)); return lerp(b[i].r, b[i + 1].r, f - i); }, b.length * 4, 9), ball(b.at(-1).r, b.at(-1).p.clone().add(S), 8));
  const tip = branches.reduce((m, b) => (b.at(-1).p.y > m.y ? b.at(-1).p : m), V(0, 0, 0)).clone().add(S);
  reg('dendrites', new THREE.Mesh(mergeGeometries(dGeos), cellMat));

  // Axon: hillock → initial segment → 5 myelin segments (Schwann cells) with nodes of Ranvier → terminals
  const X0 = -86.0, SEG = 3.9, GAP = 0.7, NSEG = 5;
  const segX = k => X0 + k * (SEG + GAP);
  const nodeX = [-86.6, ...[0, 1, 2, 3].map(k => segX(k) + SEG + GAP / 2)];
  const AX1 = segX(NSEG - 1) + SEG + 1.4;
  reg('axon', new THREE.Mesh(mergeGeometries([tube([V(S.x + 1.8, Y1), V(-87.4, Y1), V(-86.9, Y1)], 0.95, 0.36, 8, 16), tube([V(-87, Y1), V(AX1, Y1)], 0.34, 0.32, 40, 12)]), cellMat));
  const sleeve = [[0.36, 0], [0.6, 0.12], [0.8, 0.42], [0.84, SEG / 2], [0.8, SEG - 0.42], [0.6, SEG - 0.12], [0.36, SEG]];
  for (let k = 0; k < NSEG; k++) {
    reg('myelin-sheath', new THREE.Mesh(lathe(sleeve, segX(k), Y1), myelinMat));
    reg('schwann-cell', new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.8, 0.24, 0.42).translate(segX(k) + SEG * 0.5, Y1 + 0.82, 0.2), mat(0x8a5db0)));
  }
  for (const x of nodeX.slice(1)) reg('node-of-ranvier', new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, GAP * 0.8, 16).rotateZ(Math.PI / 2).translate(x, Y1, 0), mat(0xe9a25f)));
  const knobPos = [V(-57.4, 20.3, 0.5), V(-56.9, 18.7, -0.4), V(-57.3, 17.1, 0.4), V(-58.2, 15.6, -0.3)];
  const tGeos = knobPos.map(k => tube([V(AX1 - 0.2, Y1), V(lerp(AX1, k.x, 0.5), lerp(Y1, k.y, 0.6), k.z * 0.5), k], 0.3, 0.17, 10, 8));
  reg('axon', new THREE.Mesh(mergeGeometries(tGeos), cellMat));
  const knobs = knobPos.map(k => reg('synaptic-knob', new THREE.Mesh(ball(0.5, k, 16), mat(0xd9a3c0, { emissive: 0x000000 }))));
  const ring = reg('nerve-impulse', new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 10, 32).rotateY(Math.PI / 2), glowMat(0xff8c1a)));

  // ---------- 2. non-myelinated fibre: continuous conduction, membrane charges, Na⁺ in / K⁺ out ----------
  const F0 = -92, F1 = -58;
  reg('non-myelinated', new THREE.Mesh(tube([V(F0, Y2), V(F1, Y2)], 0.62, 0.62, 40, 20), mat(0xd9a3c0, { transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })));
  const wave = reg('nerve-impulse', new THREE.Mesh(tube([V(-1.2, 0), V(1.2, 0)], 0.66, 0.66, 4, 20), glowMat(0xff8c1a)));
  wave.material = wave.material.clone();
  wave.material.opacity = 0.45;
  const signTex = (txt, color) => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
    g.fillStyle = color;
    g.font = 'bold 56px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, 32, 34);
    return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true });
  };
  const PLUS = signTex('+', '#d93025'), MINUS = signTex('−', '#1a73e8');
  const signs = [];
  for (let x = F0 + 1; x <= F1 - 0.5; x += 1.6)
    for (const [dy, out] of [[1.05, 1], [-1.05, 1], [0.24, 0], [-0.24, 0]]) {
      const sp = new THREE.Sprite(out ? PLUS : MINUS);
      sp.position.set(x, Y2 + dy, 0.7);
      sp.scale.setScalar(0.62);
      sp.renderOrder = 6;
      sp.userData.out = out;
      group.add(sp);
      signs.push(sp);
    }
  const ionGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const na = new THREE.InstancedMesh(ionGeo, mat(0xf5b400, { emissive: 0x7a5a00 }), 14);
  const k = new THREE.InstancedMesh(ionGeo, mat(0x8e44ad, { emissive: 0x3a1050 }), 14);
  group.add(na, k);
  const naNote = note('Na⁺ in', 0, 0, 'na'), kNote = note('K⁺ out', 0, 0, 'k');

  // ---------- 3. synapses ----------
  const bulb = [[0.4, 0], [0.62, 0.6], [1.6, 1.6], [2.3, 2.7], [2.45, 3.45], [2.2, 4.05], [1.5, 4.33], [0, 4.4]];
  const preMat = mat(0xd9a3c0, { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const postMat = mat(0xc4a3d9, { transparent: true, opacity: 0.55, depthWrite: false, emissive: 0x000000 });
  // chemical: pre-synaptic knob with vesicles | 0.55 cm cleft | post-synaptic membrane with receptors
  const CX = -84;
  reg('chemical-synapse', new THREE.Mesh(mergeGeometries([tube([V(-92.5, Y3), V(CX - 4.3, Y3)], 0.4, 0.4, 8, 12), lathe(bulb, CX - 4.4, Y3)]), preMat));
  const postC = reg('chemical-synapse', new THREE.Mesh(new THREE.BoxGeometry(2.6, 6, 4.2, 1, 1, 1).translate(CX + 0.55 + 1.3, Y3, 0), postMat));
  const recPos = [];
  for (const y of [-1.8, -0.9, 0, 0.9, 1.8]) for (const z of [-0.8, 0.8]) recPos.push(V(CX + 0.5, Y3 + y + (z > 0 ? 0.35 : 0), z));
  const recMat = mat(0x0f8fa8, { emissive: 0x000000 });
  for (const p of recPos) reg('chemical-synapse', new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 10).rotateZ(Math.PI / 2).translate(p.x, p.y, p.z), recMat));
  const vesMat = mat(0xf4d35e, { emissive: 0x3a2e00 });
  const vesicles = [];
  for (let i = 0; i < 18; i++) {
    const docked = i < 4; // these fuse with the membrane on each impulse
    const p = docked ? V(CX - 0.6, Y3 + (i - 1.5) * 0.9, (rnd() - 0.5) * 0.8) : V(CX - 1.2 - rnd() * 2.2, Y3 + (rnd() - 0.5) * 3.0, (rnd() - 0.5) * 2.2);
    const m = reg('chemical-synapse', new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), vesMat));
    m.position.copy(p);
    m.userData.home = p.clone();
    vesicles.push(m);
  }
  const NT = 40;
  const nt = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 5), mat(0xff6a00, { emissive: 0xff6a00, emissiveIntensity: 0.6 }), NT);
  const ntPath = Array.from({ length: NT }, (_, i) => [vesicles[i % 4].userData.home.clone().setX(CX - 0.05), recPos[i % recPos.length].clone().setX(CX + 0.32).add(V(0, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25))]);
  group.add(nt);
  // electrical: membranes 0.2 cm apart, bridged by gap-junction channels that let ions straight through
  const EX = -66;
  reg('electrical-synapse', new THREE.Mesh(mergeGeometries([tube([V(-74, Y3), V(EX - 4.4, Y3)], 0.4, 0.4, 8, 12), lathe(bulb, EX - 4.5, Y3)]), preMat));
  const postE = reg('electrical-synapse', new THREE.Mesh(new THREE.BoxGeometry(2.6, 6, 4.2).translate(EX + 0.1 + 1.3, Y3, 0), postMat.clone()));
  const chY = [-1.6, -0.8, 0, 0.8, 1.6];
  for (const y of chY) reg('electrical-synapse', new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.75, 12, 1, true).rotateZ(Math.PI / 2).translate(EX + 0.02, Y3 + y, 0), mat(0x0f8fa8, { side: THREE.DoubleSide })));
  const ions = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 5), mat(0xf5b400, { emissive: 0x7a5a00 }), 15);
  group.add(ions);

  // ---------- 4. neuron types ----------
  const mini = (id, cx, dendrites, axonLen, somaScale) => {
    const g = [ball(1, V(0, 0, 0), 16).scale(...somaScale).translate(cx, Y4, 0)];
    for (const a of dendrites) {
      const d = V(Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), 0);
      tree(g, V(cx, Y4).addScaledVector(d, somaScale[0] * 0.85), d, id === 'bipolar' ? 2.2 : 1.5, 0.28, 1);
    }
    const e = V(cx + somaScale[0] + axonLen, Y4);
    g.push(tube([V(cx + somaScale[0] * 0.8, Y4), e], 0.16, 0.13, 12, 8));
    for (const dy of [-0.7, 0, 0.7]) g.push(tube([e, V(e.x + 0.9, Y4 + dy)], 0.12, 0.08, 4, 6), ball(0.22, V(e.x + 0.9, Y4 + dy), 8));
    reg(id, new THREE.Mesh(mergeGeometries(g), cellMat));
  };
  mini('multipolar', -90, [100, 150, 200, 250, 50], 3.6, [0.85, 0.8, 0.7]);
  mini('bipolar', -78.5, [180], 3.6, [0.9, 0.62, 0.55]);
  mini('unipolar', -66, [], 4.6, [0.85, 0.85, 0.75]);

  // whole neuron = row-1 cell (soma to knobs)
  parts.neuron = ['cell-body', 'nissl-granules', 'dendrites', 'axon', 'myelin-sheath', 'schwann-cell', 'node-of-ranvier', 'synaptic-knob'].flatMap(k => parts[k] ?? []);

  // ---------- labels ----------
  anchor('neuron', S.x + 0.6, Y1 + 3.4, 0);
  anchor('cell-body', S.x - 1.6, Y1 - 1.6, 1, true);
  anchor('nissl-granules', S.x + 0.6, Y1 + 0.9, 1.4);
  anchor('dendrites', tip.x, tip.y, tip.z, true);
  anchor('axon', -86.4, Y1 - 0.45, 0.3);
  anchor('myelin-sheath', segX(1) + SEG / 2, Y1 - 0.7, 0.4);
  anchor('schwann-cell', segX(2) + SEG / 2, Y1 + 1.0, 0.3);
  anchor('node-of-ranvier', nodeX[3], Y1 - 0.45, 0.3);
  anchor('synaptic-knob', knobPos[0].x, knobPos[0].y + 0.4, 0.5);
  anchor('non-myelinated', F0 - 0.2, Y2, 0, true);
  anchor('nerve-impulse', F1 + 0.2, Y2, 0);
  anchor('chemical-synapse', CX + 0.25, Y3 + 3.4, 0);
  anchor('electrical-synapse', EX, Y3 + 3.4, 0);
  for (const [id, x] of [['multipolar', -90], ['bipolar', -78.5], ['unipolar', -66]]) anchor(id, x, Y4 - 2.2, 0);
  note('Myelinated fibre · saltatory conduction (node to node) · magnified ×1 500, model', -72, Y1 + 5.6, 'cap');
  note('Non-myelinated fibre · continuous conduction · at rest: outside +, inside −', -75, Y2 + 2.4);
  note('Synaptic vesicles', CX - 4.2, Y3 - 3.6);
  note('Cleft', CX + 0.3, Y3 - 5.0);
  note('Receptors', CX + 3.0, Y3 - 3.6);
  note('Gap junctions', EX + 0.4, Y3 - 3.6);
  note('Neuron types', -78, Y4 + 3.2);

  // ---------- animation ----------
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), ONE = V(1, 1, 1), ZERO = V(0, 0, 0), tv = V(0, 0, 0);
  const put = (im, i, p, s = 1) => im.setMatrixAt(i, m4.compose(p, q0, s ? ONE : ZERO));
  let time = 0;
  function update(dt, { on, selected }) {
    if (!group.visible) return '';
    if (on) time += dt;
    const tc = on ? time % CYCLE : 99;
    // saltatory: the action potential appears only at the nodes, hopping every 0.22 s
    const hop = Math.floor(tc / 0.22);
    ring.visible = hop < nodeX.length;
    if (ring.visible) {
      ring.position.set(nodeX[hop], Y1, 0);
      ring.scale.setScalar(1 + 0.25 * Math.sin(((tc % 0.22) / 0.22) * Math.PI));
    }
    const knobT = hop >= nodeX.length && tc < 2.2 ? 1 : 0;
    if (selected !== 'synaptic-knob') for (const kb of knobs) kb.material.emissive.setHex(knobT ? 0xff7a00 : 0); // else: selection glow
    // continuous: the depolarised zone sweeps along the bare membrane
    const w = tc < 3.2 ? lerp(F0, F1, tc / 3.2) : -1e3;
    wave.visible = na.visible = k.visible = w > -1e2;
    wave.position.set(w, Y2, 0);
    for (const sp of signs) {
      const depol = Math.abs(sp.position.x - (w + 0.2)) < 1.0;
      sp.material = sp.userData.out ^ depol ? PLUS : MINUS;
    }
    if (wave.visible) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, f = (time * 1.6 + i * 0.37) % 1;
        const rN = 1.35 - 1.1 * f, rK = 0.25 + 1.1 * f; // Na⁺ moves in at the front, K⁺ out behind it
        put(na, i, tv.set(w + 0.5 + ((i * 0.29) % 0.8), Y2 + Math.cos(a) * rN, Math.sin(a) * rN));
        put(k, i, tv.set(w - 1.4 - ((i * 0.31) % 0.8), Y2 + Math.cos(a) * rK, Math.sin(a) * rK));
      }
      na.instanceMatrix.needsUpdate = k.instanceMatrix.needsUpdate = true;
    }
    if (naNote.obj) {
      naNote.obj.visible = kNote.obj.visible = wave.visible;
      naNote.obj.position.set(w + 1.2, Y2 - 1.7, 0.5);
      kNote.obj.position.set(w - 2.0, Y2 - 1.7, 0.5);
    }
    // chemical synapse: docked vesicles fuse → neurotransmitter crosses the cleft → binds receptors
    const s = (tc - 1.4) / 2.2;
    const act = s >= 0 && s < 1;
    vesicles.forEach((v, i) => {
      if (i >= 4) return;
      v.position.copy(v.userData.home).setX(lerp(v.userData.home.x, CX - 0.12, act ? ss(s, 0, 0.22) : 0));
      v.scale.setScalar(act ? 1 - ss(s, 0.24, 0.34) : 1);
    });
    for (let i = 0; i < NT; i++) {
      const [a, b] = ntPath[i], u = act ? ss(s, 0.3 + (i % 5) * 0.03, 0.62 + (i % 5) * 0.03) : 0;
      put(nt, i, tv.lerpVectors(a, b, u).add(V(0, Math.sin(u * 9 + i) * 0.15 * (1 - u), 0)), act && s > 0.28 && s < 0.92);
    }
    nt.instanceMatrix.needsUpdate = true;
    const bound = act ? ss(s, 0.58, 0.68) * (1 - ss(s, 0.85, 0.95)) : 0;
    if (selected !== 'chemical-synapse') {
      recMat.emissive.setRGB(0.05 * bound, 0.55 * bound, 0.65 * bound);
      postMat.emissive.setRGB(0.35 * bound, 0.12 * bound, 0);
    }
    // electrical synapse: ions flow straight through the channels, no delay
    const e = (tc - 1.4) / 0.7;
    ions.visible = e >= 0 && e < 1;
    for (let i = 0; i < 15; i++) put(ions, i, tv.set(lerp(EX - 1.6, EX + 1.6, clamp(e * 1.4 - (i % 3) * 0.2, 0, 1)), Y3 + chY[i % 5], 0));
    ions.instanceMatrix.needsUpdate = true;
    if (selected !== 'electrical-synapse') postE.material.emissive.setRGB(e >= 0.4 && e < 1.6 ? 0.35 : 0, e >= 0.4 && e < 1.6 ? 0.12 : 0, 0);
    if (!on) return 'Neuron · magnified · turn on Impulses to animate';
    return tc < 1.4
      ? 'Impulse: Na⁺ in → depolarised (inside +) · K⁺ out → repolarised'
      : tc < 3.6
        ? 'Synapse: vesicles release neurotransmitter → binds receptors · electrical synapse: no delay'
        : 'Resting: polarised (outside +, inside −) · Na⁺–K⁺ pump: 3 Na⁺ out, 2 K⁺ in';
  }

  return { group, parts, targets, anchors, notes, update };
}
