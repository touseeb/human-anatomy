import * as THREE from 'three';

/**
 * Upper respiratory tract at real scale: external nostrils → nasal chamber (real septal and alar
 * cartilages, vomer and inferior conchae from body.glb) → pharynx → larynx with glottis and
 * vocal cords. Landmarks (cm, world) were measured from the Z-Anatomy head/neck meshes.
 * Returns the air paths (nostril → trachea top) so the air-flow particles start at the nose.
 */
export function buildUpperAirway({ bodyRoot, reg, anchor, bake, mat, tubeGeo, MX, tracheaTop, larynx, larynxMeshes }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const g = new THREE.Group(); // shown in lungs mode only
  const R = (id, mesh, parent = g) => reg(id, mesh, parent);

  // Flatten a tube's cross-section: each vertex's offset from the centreline (interpolated along
  // `axis`, along which the path is monotonic) is scaled by f(centre) = [sx, sy, sz]
  const squash = (g, path, axis, f) => {
    const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    const pts = [...path].sort((a, b) => a[axis] - b[axis]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = pts.findIndex(q => q[axis] > v[axis]);
      if (k <= 0) c.copy(pts[k === 0 ? 0 : pts.length - 1]);
      else c.lerpVectors(pts[k - 1], pts[k], (v[axis] - pts[k - 1][axis]) / (pts[k][axis] - pts[k - 1][axis]));
      const [sx, sy, sz] = f(c);
      v.sub(c);
      p.setXYZ(i, c.x + v.x * sx, c.y + v.y * sy, c.z + v.z * sz);
    }
    g.computeVertexNormals();
    return g;
  };
  // Irregular, living surface: displace along the normals by layered sine noise (mucosal folds, turbinate-like swellings)
  const organic = (g, amp, freq, s0 = 0, ridge = 0) => {
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * freq, y = p.getY(i) * freq, z = p.getZ(i) * freq;
      const k = amp * (0.5 * Math.sin(x * 2.3 + s0) * Math.sin(y * 2.9 + 1) + 0.35 * Math.sin(y * 3.7 + z * 3.1 + s0) + 0.3 * Math.sin(z * 4.9 + x * 4.3 + 2)) + ridge * Math.sin(z * freq * 5 + s0) * Math.sin(x * 9);
      p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const mucosa = color => mat(color, { opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, roughness: 0.3, clearcoat: 0.6 });
  const cartilage = () => mat(0xe6ddd0, { roughness: 0.45, clearcoat: 0.5 });
  const bakeInto = (id, names, material) => {
    for (const n of names) {
      const s = bodyRoot.getObjectByName(n);
      if (s) R(id, new THREE.Mesh(bake(s), material));
    }
  };
  const smooth = THREE.MathUtils.smoothstep;
  const airPaths = {};

  // ---------- External nostrils + nasal chamber, one fossa each side of the septum ----------
  const nostrilMat = mucosa(0xd98585), chamberMat = mucosa(0xe39a96);
  const rimMat = mat(0xc76f6f, { roughness: 0.4 });
  for (const s of [-1, 1]) { // -1 = patient's right
    const x = MX + 0.78 * s, xc = MX + 0.62 * s;
    const vest = [V(x, 23.85, 9.0), V(x, 24.4, 8.45), V(x, 25.2, 7.7)];
    R('nostrils', new THREE.Mesh(organic(tubeGeo(vest, 0.42, 0.55, 14, 18), 0.03, 6, s), nostrilMat));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.07, 6, 20), rimMat);
    rim.position.copy(vest[0]);
    rim.quaternion.setFromUnitVectors(V(0, 0, 1), vest[0].clone().sub(vest[1]).normalize());
    R('nostrils', rim);

    // Chamber: tall and narrow (~1.5 cm wide, ~4.4 cm high), floor = hard palate (y ≈ 24.1)
    const ch = [V(x, 25.1, 7.9), V(x, 26.0, 6.3), V(x, 26.3, 4.2), V(x, 26.2, 2.2), V(xc, 25.9, 0.7)];
    const cg = squash(tubeGeo(ch, 0.6, 0.75, 28, 18), ch, 'z', c => {
      const t = smooth(7.9 - c.z, 0, 2.2) * (1 - 0.35 * smooth(2.2 - c.z, 0, 1.5));
      return [1 + 0.05 * t, 1 + 1.9 * t, 1];
    });
    R('nasal-chamber', new THREE.Mesh(organic(cg, 0.1, 2.4, s * 2, 0.05), chamberMat));
    airPaths[s] = [V(x, 23.4, 9.4), ...vest, V(x, 25.9, 6.3), V(x, 26.2, 4.2), V(x, 26.0, 2.2), V(xc, 25.7, 0.7)];
  }
  bakeInto('nostrils', ['Major_alar_cartilage', 'Major_alar_cartilage001', 'Lateral_process_of_nasal_septal_cartilage', 'Lateral_process_of_nasal_septal_cartilage001'], cartilage());
  bakeInto('nasal-chamber', ['Nasal_septal_cartilage'], cartilage());
  bakeInto('nasal-chamber', ['Vomer', 'Inferior_nasal_concha_bone', 'Inferior_nasal_concha_bone001'], mat(0xe9e1cf, { roughness: 0.6 }));
  anchor('nostrils', V(MX - 1.3, 23.7, 9.2), true);
  anchor('nasal-chamber', V(MX + 1.2, 26.5, 4.6), false);

  // ---------- Pharynx: nasopharynx → oropharynx → laryngopharynx (wide, flattened front-to-back) ----------
  const ph = [V(MX, 26.1, 0.2), V(MX, 24.8, -0.5), V(MX, 23.0, -0.65), V(MX, 21.0, -0.7), V(MX, 19.2, -1.05), V(MX, 17.4, -1.5), V(MX, 15.3, -1.8)];
  const pg = squash(tubeGeo(ph, 1.05, 0.8, 30, 20), ph, 'y', c => {
    const t = smooth(c.y, 15.3, 22);
    return [1.15 + 0.35 * t, 1, 0.42 + 0.33 * t];
  });
  R('pharynx', new THREE.Mesh(organic(pg, 0.09, 1.7, 1, 0.04), mucosa(0xd98b8b)));
  anchor('pharynx', V(MX - 1.7, 22.2, -0.7), true);

  // Shared lower path: nasopharynx → oropharynx → laryngeal inlet → glottis → trachea
  const lower = [V(MX, 25.0, -0.45), V(MX, 23.0, -0.6), V(MX, 21.0, -0.6), V(MX, 19.6, -0.65), V(MX, 18.3, -0.35), V(MX, 17.3, -0.05), V(MX, 16.6, 0.15), V(MX, 15.6, -0.3), tracheaTop.clone()];
  for (const s of [-1, 1]) airPaths[s].push(...lower);

  // ---------- Glottis: two vocal cords from the thyroid angle (front) to the arytenoids (back) ----------
  const points = geo => Array.from({ length: geo.attributes.position.count }, (_, i) => V(0, 0, 0).fromBufferAttribute(geo.attributes.position, i));
  // vocal process = the arytenoid's front-most point; the cords meet on the inner face of the thyroid at the same height
  const [vr, vl] = ['R', 'L'].map(s => points(larynx['arytenoid-' + s]).reduce((m, p) => (p.z > m.z ? p : m)));
  const y = (vr.y + vl.y) / 2;
  const A = points(larynx.thyroid).filter(p => Math.abs(p.x - MX) < 0.4 && Math.abs(p.y - y) < 0.5 && p.z > vr.z).reduce((m, p) => (p.z < m.z ? p : m), V(MX, y, 1e9));
  A.x = MX;
  const cordMat = mat(0xf3eee6, { roughness: 0.25, clearcoat: 0.8 });
  // the fitted vocal processes sit only ~0.5 cm behind the thyroid, so each cord runs on 0.35 cm along the arytenoid's inner face
  const cords = [vr, vl].map(tip => {
    const end = tip.clone().add(V(0, 0, -0.35));
    const pivot = new THREE.Group();
    pivot.position.copy(A);
    const cord = new THREE.Mesh(tubeGeo([V(0, 0, 0), V(0, 0, -0.5), V(0, 0, -1)], 0.11, 0.13, 10, 12), cordMat); // unit length, stretched in update()
    cord.scale.set(0.9, 1.5, 1);
    pivot.add(cord);
    R('glottis', cord, null);
    return { pivot, end };
  });
  const gap = new THREE.BufferGeometry();
  gap.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const gapMesh = new THREE.Mesh(gap, mat(0x2a1015, { opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
  gapMesh.frustumCulled = false;
  R('glottis', gapMesh);
  g.add(...cords.map(c => c.pivot));
  anchor('glottis', A.clone().lerp(vl, 0.5), false);

  // At the Nose & throat level the front half of the thyroid/cricoid is cut away to show the cords
  const larynxCut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e3);
  for (const m of larynxMeshes) m.material.clippingPlanes = [larynxCut];

  const p = gap.attributes.position;
  function update(v) {
    const k = THREE.MathUtils.lerp(0.7, 1.2, v); // glottis widens on inspiration (abduction)
    p.setXYZ(0, A.x, A.y + 0.02, A.z);
    cords.forEach(({ pivot, end }, i) => {
      const d = V(MX + (end.x - MX) * k, end.y, end.z).sub(A);
      pivot.scale.z = d.length();
      pivot.quaternion.setFromUnitVectors(V(0, 0, -1), d.normalize());
      const q = V(MX + (end.x - MX) * k * 0.85, end.y + 0.02, end.z);
      p.setXYZ(i + 1, q.x, q.y, q.z);
    });
    p.needsUpdate = true;
  }
  update(0);

  const ids = ['nostrils', 'nasal-chamber', 'pharynx', 'glottis'];
  return {
    group: g,
    airPaths: [airPaths[-1], airPaths[1]],
    update,
    ids,
    setLevel(level) { larynxCut.constant = level === 4 ? 0.3 : 1e3; },
  };
}
