import { fibre, grain } from './realism.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Loads the real 170 cm adult human body from Z-Anatomy (assets/body.glb, CC BY-SA 4.0)
 * and registers real CT-scan internal organs & systemic vessels (assets/ct_body.glb)
 * directly inside the thoracic and abdominal cavities at 1:1 cm scale (1 unit = 1 cm).
 */
export function createHumanBody(onLoaded, onAligned) {
  const group = new THREE.Group();
  const managed = []; // { mat, baseOpacity, solidThreshold }

  const registerMat = (mesh, opts) => {
    const mat = new (opts.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
      color: opts.color,
      roughness: opts.roughness ?? 0.6,
      metalness: opts.metalness ?? 0.02,
      transparent: true,
      opacity: opts.baseOpacity,
      depthWrite: opts.depthWrite ?? false,
      side: opts.side ?? THREE.FrontSide,
      clippingPlanes: opts.clip ?? [],
    });
    if (opts.clearcoat) Object.assign(mat, { clearcoat: opts.clearcoat, clearcoatRoughness: 0.25 }); // wet surface: vessels, cartilage
    if (opts.fibre && mesh.geometry) fibre(mat, mesh, { bump: 0.35 }); // muscle: fibre bundles + tendon ends
    else if (opts.grain) grain(mat, opts.grain); // bone: fine surface bump
    mesh.material = mat;
    managed.push({
      mat,
      baseOpacity: opts.baseOpacity,
      solidThreshold: opts.solidThreshold ?? 2, // >1 means always depthWrite false
      thorax: !!opts.thorax,
      head: !!opts.head, // head + neck: faded separately for the lungs' Nose & throat view
      spine: !!opts.spine, // vertebral column: context for the brain's spinal cord
      bone: !!opts.bone, // skeleton and cartilage: the bones organ fades bone and muscle separately
      muscle: !!opts.muscle,
      vessel: !!opts.vessel, // blood vessels: the Vessels organ draws them solid via layers.vessel
    });
  };

  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  loader.setDRACOLoader(dracoLoader);
  loader.setMeshoptDecoder(MeshoptDecoder);

  let bodyRoot = null;
  let ctRoot = null;

  // The CT organs come from a different patient (≈17% larger, spine set further back and
  // slightly tilted). Fit them onto the Z-Anatomy skeleton with a least-squares affine
  // transform over ~50 bones present in both models (vertebrae, ribs, clavicles, scapulae,
  // sternum, sacrum), so lungs, liver, kidneys and vessels sit where that skeleton expects them.
  const RIBS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  const boneKey = (name, isCT) => {
    const n = name.toLowerCase();
    let m;
    if (isCT) {
      if ((m = n.match(/^vertebrae_([ctl]\d+)$/))) return `v${m[1]}`;
      if ((m = n.match(/^rib_(left|right)_(\d+)$/))) return `rib${m[2]}_${m[1]}`;
      if ((m = n.match(/^(clavicula|scapula)_(left|right)$/))) return `${m[1].slice(0, 3)}_${m[2]}`;
      if (n === 'sternum' || n === 'sacrum') return n;
    } else {
      if ((m = n.match(/^vertebra_([ctl]\d+)$/))) return `v${m[1]}`;
      if ((m = n.match(/^([a-z]+)_rib(?:\d{3})?$/)) && RIBS.includes(m[1])) return `rib${RIBS.indexOf(m[1]) + 1}_?`;
      if (/^clavicle(\d{3})?$/.test(n)) return 'cla_?';
      if (/^scapula\d{3}$/.test(n)) return 'sca_?';
      if (/^(manubrium_of_sternum|body_of_sternum|xiphoid_process)$/.test(n)) return 'sternum';
      if (n === 'sacrum') return n;
    }
    return null;
  };
  const boneCenters = (root, isCT, midX) => {
    const boxes = new Map();
    root.traverse(o => {
      if (!o.isMesh) return;
      let k = boneKey(o.name, isCT);
      if (!k) return;
      const b = new THREE.Box3().setFromObject(o);
      // Z-Anatomy names don't say left/right: the patient's left is +x
      if (k.endsWith('?')) k = k.replace('?', b.getCenter(new THREE.Vector3()).x > midX ? 'left' : 'right');
      boxes.set(k, boxes.has(k) ? boxes.get(k).union(b) : b);
    });
    return new Map([...boxes].map(([k, b]) => [k, b.getCenter(new THREE.Vector3())]));
  };
  // Least squares: dst ≈ M · [src, 1]  (solves the 4×4 normal equations per output axis)
  const fitAffine = (src, dst) => {
    const ata = new Array(16).fill(0);
    const atb = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    src.forEach((s, i) => {
      const a = [s.x, s.y, s.z, 1];
      const d = [dst[i].x, dst[i].y, dst[i].z];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) ata[r * 4 + c] += a[r] * a[c];
        for (let k = 0; k < 3; k++) atb[k][r] += a[r] * d[k];
      }
    });
    const inv = new THREE.Matrix4().set(...ata).invert();
    const [x, y, z] = atb.map(b => new THREE.Vector4(...b).applyMatrix4(inv));
    return new THREE.Matrix4().set(x.x, x.y, x.z, x.w, y.x, y.y, y.z, y.w, z.x, z.y, z.z, z.w, 0, 0, 0, 1);
  };

  const alignCTToBody = () => {
    if (!bodyRoot || !ctRoot) return;
    group.updateMatrixWorld(true);
    const bodyC = boneCenters(bodyRoot, false, bodyRoot.position.x);
    const ctC = boneCenters(ctRoot, true);
    const keys = [...ctC.keys()].filter(k => bodyC.has(k));
    const src = keys.map(k => ctC.get(k));
    const dst = keys.map(k => bodyC.get(k));
    const M = fitAffine(src, dst);

    ctRoot.updateMatrix();
    ctRoot.matrix.premultiply(M);
    ctRoot.matrixAutoUpdate = false;
    group.updateMatrixWorld(true);

    // Self-check: matched bones should land within ~1.5 cm of the skeleton on average
    const rms = Math.sqrt(src.reduce((a, s, i) => a + s.clone().applyMatrix4(M).distanceToSquared(dst[i]), 0) / src.length);
    console.assert(keys.length > 30 && rms < 2, `CT→skeleton fit: ${keys.length} bones, RMS ${rms.toFixed(2)} cm`);
    try {
      onAligned?.(ctRoot, bodyRoot);
    } catch (e) {
      console.error('onAligned (lungs build) failed:', e); // keep the body/heart loading independent
    }
  };

  let pending = 2;
  const markDone = () => {
    pending -= 1;
    if (pending <= 0) onLoaded?.();
  };

  // 1. Load real Z-Anatomy human skeleton + musculature (170 cm tall)
  // Intervertebral discs + eyes (assets/extras.glb: BodyParts3D, CC BY 4.0, fitted like vessels.glb; see tools/vessels/export_extras.py)
  const loadExtras = () => loader.load('./assets/extras.glb', g => {
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeVertexNormals(); // exported without normals
      if (o.name.startsWith('disc')) {
        // fibrocartilage: pale grey-white, faintly glossy
        registerMat(o, { color: 0xd4d6c8, roughness: 0.45, clearcoat: 0.35, baseOpacity: 0.78, grain: { bump: 0.15, scale: 3, mottle: 0.08, sss: 0.25 }, solidThreshold: 0.6, bone: true, spine: true });
        return;
      }
      // cornea only places the eye: the eyeball sits 0.95 cm behind its centre (adult eye ≈ 2.4 cm across); the sclera's clear coat gives the wet glint
      o.visible = false;
      const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1.2, 40, 28).rotateX(Math.PI / 2)); // UV pole faces forward
      eye.position.set(c.x, c.y, c.z - 0.95);
      registerMat(eye, { color: 0xffffff, roughness: 0.3, clearcoat: 1, baseOpacity: 0.45, solidThreshold: 0.6, head: true, bone: true }); // fades with the skeleton (context layer)
      eye.material.map = eyeTexture();
      g.scene.add(eye);
    });
    group.add(g.scene);
  }, undefined, e => console.error('extras.glb', e));

  // equirect eye texture: canvas top = front pole. Rows = angle from the pole: pupil, iris fibres, limbus, sclera with faint vessels
  let eyeTex;
  const eyeTexture = () => {
    if (eyeTex) return eyeTex;
    const W = 512, H = 256, cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = W; cv.height = H;
    const row = deg => (deg / 180) * H;
    x.fillStyle = '#efe8df'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { // scleral vessels running back from the limbus
      x.strokeStyle = `rgba(170,40,40,${0.15 + Math.random() * 0.2})`; x.lineWidth = 0.6 + Math.random();
      let px = Math.random() * W, py = row(32);
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (Math.random() - 0.5) * 18; py += 6 + Math.random() * 10; x.lineTo(px, py); }
      x.stroke();
    }
    const g = x.createLinearGradient(0, 0, 0, row(31));
    g.addColorStop(0, '#3b2414'); g.addColorStop(0.55, '#6b4423'); g.addColorStop(0.9, '#4a2f1a'); g.addColorStop(1, '#1c130c');
    x.fillStyle = g; x.fillRect(0, 0, W, row(31));
    for (let i = 0; i < 260; i++) { // radial iris fibres
      x.strokeStyle = `rgba(${150 + Math.random() * 60},${100 + Math.random() * 40},${50 + Math.random() * 30},${0.25 + Math.random() * 0.35})`;
      x.lineWidth = 0.5 + Math.random() * 1.5; const px = Math.random() * W;
      x.beginPath(); x.moveTo(px, row(12)); x.lineTo(px + (Math.random() - 0.5) * 6, row(29)); x.stroke();
    }
    x.fillStyle = '#050403'; x.fillRect(0, 0, W, row(11)); // pupil
    eyeTex = new THREE.CanvasTexture(cv);
    eyeTex.colorSpace = THREE.SRGBColorSpace; eyeTex.anisotropy = 4;
    return eyeTex;
  };

  loader.load(
    './assets/body.glb',
    gltf => {
      bodyRoot = gltf.scene;
      // Convert meters -> cm (1 unit = 1 cm) and place the body so the heart (at the origin)
      // sits on the diaphragm behind the sternum; the CT organs follow via alignCTToBody
      bodyRoot.scale.setScalar(100);
      bodyRoot.position.set(-2.2, -131.05, -1.5);
      bodyRoot.updateMatrixWorld(true);

      bodyRoot.traverse(obj => {
        if (!obj.isMesh) return;
        const name = (obj.name || '').toLowerCase().replace(/_/g, ' ');
        const type = obj.userData?.type;

        // Bursae and tendon sheaths are fluid-filled sacs, not bone: leave them out
        if (name.includes('bursa') || name.includes('sheath')) {
          obj.visible = false;
          return;
        }

        const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
        const head = c.y > 13 && Math.abs(c.x + 2.2) < 11;
        const isThoracicFront =
          name.includes('sternum') ||
          name.includes('costal cartilage') ||
          (name.includes('rib') && !name.includes('vertebra'));

        if (type === 'muscle' || obj.material?.name?.includes('Muscle')) {
          // Semi-transparent sculpted human musculature showing real body anatomy
          registerMat(obj, {
            color: 0x9e3a33,
            roughness: 0.5,
            baseOpacity: 0.26,
            fibre: true,
            depthWrite: false,
            thorax: name.includes('intercostal'), // context for the breathing movements
            head,
            muscle: true,
          });
        } else if (isThoracicFront) {
          // Translucent anterior ribcage & sternum so heart & lungs remain visible inside
          const cart = name.includes('cartilage'); // hyaline cartilage: pearly blue-white and glossy
          registerMat(obj, {
            color: cart ? 0xc9d6d8 : 0xebe3d3,
            roughness: cart ? 0.38 : 0.65,
            clearcoat: cart ? 0.5 : 0,
            baseOpacity: 0.26,
            depthWrite: false,
            thorax: true,
            bone: true,
          });
        } else {
          // Full skeleton (skull, spine, pelvis, arms, hands, legs, feet)
          const cart = name.includes('cartilage');
          registerMat(obj, {
            color: cart ? 0xc9d6d8 : 0xe3d8c0,
            roughness: cart ? 0.38 : 0.66,
            clearcoat: cart ? 0.5 : 0,
            baseOpacity: 0.78,
            grain: { bump: cart ? 0.1 : 0.3, scale: 3.2, mottle: 0.1, sss: cart ? 0.25 : 0.12 },
            solidThreshold: 0.6,
            head,
            bone: true,
            spine: /vertebra|atlas|axis|sacrum|coccy/.test(name),
          });
        }
      });

      group.add(bodyRoot);
      loadExtras();
      alignCTToBody();
      markDone();
    },
    undefined,
    err => {
      console.error('Failed to load assets/body.glb:', err);
      markDone();
    },
  );

  // 2. Load real CT-scan internal organs (lungs, trachea, brain, liver, kidneys, systemic vessels)
  loader.load(
    './assets/ct_body.glb',
    gltf => {
      ctRoot = gltf.scene;
      ctRoot.traverse(obj => {
        if (!obj.isMesh) return;
        const n = (obj.name || '').toLowerCase();

        // Hide CT low-res heart (replaced by our high-res heart.glb + cutaway) and duplicate bones/muscles
        if (
          n === 'heart' ||
          n === 'atrial_appendage_left' ||
          n === 'pulmonary_vein' ||
          n === 'superior_vena_cava' || // the heart model's own SVC sits exactly here

          n.includes('rib_') ||
          n === 'sternum' ||
          n === 'costal_cartilages' ||
          n.includes('vertebrae_') ||
          n.includes('clavicula') ||
          n.includes('scapula') ||
          n.includes('humerus') ||
          n.includes('femur') ||
          n.includes('hip_') ||
          n === 'sacrum' ||
          n === 'skull' ||
          n.includes('gluteus') ||
          n.includes('autochthon') ||
          n.includes('iliopsoas')
        ) {
          obj.visible = false;
          return;
        }

        if (n.startsWith('lung_') || n === 'trachea' || n.startsWith('kidney_') || n.startsWith('adrenal_gland') || n === 'urinary_bladder') {
          // Rebuilt as selectable structures by anatomy-lungs.js / anatomy-kidney.js (onAligned)
          obj.visible = false;
        } else if (n === 'aorta') {
          // The heart model supplies the ascending aorta, arch and upper descending aorta; keep the
          // CT aorta only below y = -7.5 cm, where it continues the heart's descending aorta.
          registerMat(obj, { color: 0xb83530, roughness: 0.42, baseOpacity: 0.42, vessel: true, clip: [new THREE.Plane(new THREE.Vector3(0, -1, 0), -7.5)] });
        } else if (
          n === 'brachiocephalic_trunk' ||
          n.includes('carotid') ||
          n.includes('subclavian') ||
          n.includes('iliac_artery')
        ) {
          registerMat(obj, { color: 0xb83530, roughness: 0.42, baseOpacity: 0.42, vessel: true });
        } else if (n.includes('vena_cava') || n.includes('brachiocephalic_vein') || n.includes('iliac_vena') || n.includes('portal_vein')) {
          registerMat(obj, { color: 0x3b5e96, roughness: 0.45, baseOpacity: 0.42, vessel: true });
        } else if (n === 'brain' || n === 'spinal_cord') {
          registerMat(obj, { color: 0xd9b8b0, roughness: 0.6, baseOpacity: 0.24, head: n === 'brain' });
        } else {
          // Liver, stomach, kidneys, spleen, GI tract: subtle translucent visceral context
          registerMat(obj, { color: 0xa6615a, roughness: 0.65, baseOpacity: 0.16 });
        }
      });

      group.add(ctRoot);
      alignCTToBody();
      markDone();
    },
    undefined,
    err => {
      console.error('Failed to load assets/ct_body.glb:', err);
      markDone();
    },
  );

  return {
    group,
    register: registerMat, // lets other modules add managed (fading) meshes, e.g. the vessel extensions
    // t: whole-body fade; thoraxT: ribs, sternum, intercostals (context for the lungs); headT: head + neck;
    // spineT (optional): vertebral column, overrides headT for C1–C7
    // layers (optional, bones organ): { bone, muscle } fade skeleton and muscle on their own; bones then ignore their
    // ghosted base opacity (ribs and sternum are solid), everything else (CT organs, vessels) follows t
    setOpacityFactor(t, thoraxT = t, headT = t, spineT, layers) {
      group.visible = Math.max(t, thoraxT, headT, spineT ?? 0, layers?.bone ?? 0, layers?.muscle ?? 0) > 0.01;
      for (const item of managed) {
        if (layers?.vessel !== undefined && item.vessel) {
          item.mat.opacity = layers.vessel;
          item.mat.depthWrite = layers.vessel > 0.9;
          item.mat.visible = layers.vessel > 0.01;
          continue;
        }
        if (layers && item.bone) {
          item.mat.opacity = 0.85 * layers.bone;
          item.mat.depthWrite = layers.bone > 0.9;
          item.mat.visible = layers.bone > 0.01;
          continue;
        }
        if (layers) {
          const f = item.muscle ? layers.muscle : t;
          item.mat.opacity = item.baseOpacity * f;
          item.mat.depthWrite = false;
          item.mat.visible = f > 0.01;
          continue;
        }
        const f = item.spine && spineT !== undefined ? spineT : item.head ? headT : item.thorax ? thoraxT : t;
        item.mat.opacity = item.baseOpacity * f;
        item.mat.depthWrite = f > item.solidThreshold;
        item.mat.visible = f > 0.01;
      }
    },
  };
}
