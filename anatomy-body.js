import { fibre, grain, LOOK } from './realism.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadShaded } from './load-bp3d.js';

/**
 * Loads the real 170 cm adult human body from Z-Anatomy (assets/body.glb, CC BY-SA 4.0)
 * plus the internal organs & systemic vessels of the same man (assets/organs.glb, built by tools/atlas/pull.mjs),
 * already placed in scene cm (1 unit = 1 cm), so nothing is fitted at run time.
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

  // organs.glb is already in place: just hand both roots to the organ modules (`ctRoot` = the organ file)
  const alignCTToBody = () => {
    if (!bodyRoot || !ctRoot) return;
    group.updateMatrixWorld(true);
    try {
      onAligned?.(ctRoot, bodyRoot);
    } catch (e) {
      console.error('onAligned (organ build) failed:', e); // keep the body/heart loading independent
    }
  };

  let pending = 2;
  const markDone = () => {
    pending -= 1;
    if (pending <= 0) onLoaded?.();
  };

  // 1. Load real Z-Anatomy human skeleton + musculature (170 cm tall)
  // Intervertebral discs + eyes (assets/extras.glb: BodyParts3D, CC BY 4.0, fitted like vessels.glb; see tools/vessels/export_extras.py)
  const loadExtras = () => loadShaded(loader, './assets/extras.glb').then(g => {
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
  }).catch(e => console.error('extras.glb', e));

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

  loadShaded(loader, './assets/body.glb').then(
    gltf => {
      bodyRoot = gltf.scene;
      // Convert meters -> cm (1 unit = 1 cm) and place the body so the heart (at the origin)
      // sits on the diaphragm behind the sternum (tools/atlas/pull.mjs uses the same numbers for the organs)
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
            roughness: cart ? 0.38 : LOOK.bone.roughness,
            clearcoat: cart ? 0.5 : 0,
            baseOpacity: 0.78,
            grain: { bump: cart ? 0.1 : 0.3, scale: 3.2, mottle: 0.1, sss: cart ? 0.25 : 0.12, ...(cart ? {} : { pattern: LOOK.bone.pattern, second: LOOK.bone.second, size: LOOK.bone.size }) },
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
    err => {
      console.error('Failed to load assets/body.glb:', err);
      markDone();
    },
  );

  // 2. Internal organs & trunk vessels (Z-Anatomy, CC BY-SA 4.0; brain and spinal cord still the CT ones)
  loadShaded(loader, './assets/organs.glb').then(
    gltf => {
      ctRoot = gltf.scene;
      ctRoot.traverse(obj => {
        if (!obj.isMesh) return;
        obj.geometry.computeVertexNormals(); // stored without normals
        const n = (obj.name || '').toLowerCase();

        if (/^(thymus|pineal|(adeno|neuro)hypophysis|hypothalamus|parathyroid|pancreatic_duct|ureter|urethra|renal_)/.test(n)) {
          obj.visible = false; // small parts: only the organ modules draw them
        } else if (n.startsWith('lung_') || n === 'trachea') {
          // Plain ghosts until the organ is opened: anatomy-lungs.js / anatomy-kidney.js then build selectable ones and hide these
          registerMat(obj, { color: 0xdc9a9b, roughness: 0.65, baseOpacity: 0.32 });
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
    err => {
      console.error('Failed to load assets/organs.glb:', err);
      markDone();
    },
  );

  let systems = null;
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
      // the viewer's own choice of systems comes last: { bone, muscle, vessel } true = at least a ghost of it, false = hidden
      if (!systems) return;
      for (const item of managed) {
        const want = systems[item.vessel ? 'vessel' : item.bone ? 'bone' : item.muscle ? 'muscle' : ''];
        if (want === undefined) continue;
        if (want && !(item.mat.visible && item.mat.opacity > 0.4)) { item.mat.opacity = 0.4; item.mat.depthWrite = false; }
        item.mat.visible = want;
        if (want) group.visible = true;
      }
    },
    /** null = every view as designed */
    setSystems(s) { systems = s; },
  };
}
