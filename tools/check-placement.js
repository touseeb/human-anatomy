// Paste into the browser console on the running app, then call checkPlacement(SPEC).
window.checkPlacement = async ({ pairs = [], gaps = [], boxes = [] } = {}) => {
  const T = await import('three'), P0 = T.Object3D.prototype, orig = P0.updateMatrixWorld; let scene;
  P0.updateMatrixWorld = function (f) { if (this.isScene) scene = this; return orig.call(this, f); };
  for (let i = 0; i < 100 && !scene; i++) await new Promise(r => setTimeout(r, 50));
  P0.updateMatrixWorld = orig;
  if (!scene) throw Error('no frame drawn: bring the tab to the front');
  const by = {}, v = new T.Vector3();
  scene.traverse(o => { // insets sit more than 22 cm from the midline: skip them
    if (!o.isMesh || !o.userData.id || o.isInstancedMesh) return;
    o.updateWorldMatrix(true, false);
    if (Math.abs(new T.Box3().setFromObject(o).getCenter(v).x + 2.2) > 22) return;
    (by[o.userData.id] ??= []).push(o);
  });
  const meshes = id => { // every mesh of that id, biggest first
    if (!by[id]) throw Error('no in-body mesh for ' + id);
    return by[id].sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count).map(points);
  };
  const mesh = id => meshes(id)[0];
  const points = o => {
    const p = o.geometry.attributes.position, P = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
    return { P, I: o.geometry.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i) };
  };
  // winding number: works on meshes with holes, a ray test does not
  const winding = ({ P, I }, x, y, z) => { let w = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    w += 2 * Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb); }
    return Math.abs(w) / (4 * Math.PI); };
  const out = {};
  for (const [a, b, max] of pairs) { const A = mesh(a), B = mesh(b), st = Math.max(1, Math.floor(A.P.length / 3 / 70)) * 3; let k = 0, m = 0;
    for (let i = 0; i < A.P.length; i += st) { m++; if (winding(B, A.P[i], A.P[i + 1], A.P[i + 2]) > 0.5) k++; }
    const pc = Math.round(100 * k / m); out[a + ' inside ' + b] = pc + '% ' + (pc <= max ? 'OK' : 'FAIL (max ' + max + '%)'); }
  for (const [a, b, max] of gaps) { const s = M => { const o = [], st = Math.max(1, Math.floor(M.P.length / 3 / 1200)) * 3; for (let i = 0; i < M.P.length; i += st) o.push([M.P[i], M.P[i + 1], M.P[i + 2]]); return o; };
    let d = 1e9; const B = meshes(b).flatMap(s); for (const p of meshes(a).flatMap(s)) // all meshes: the uterus is three, and its lowest one meets the cervix
      for (const q of B) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    out[a + ' to ' + b] = d.toFixed(1) + ' cm ' + (d <= max ? 'OK' : 'FAIL (max ' + max + ')'); }
  for (const [id, c, tol] of boxes) { const b = new T.Box3().setFromArray(mesh(id).P), q = b.getCenter(new T.Vector3()), d = q.distanceTo(new T.Vector3(...c));
    out[id] = q.toArray().map(x => x.toFixed(1)) + ' off by ' + d.toFixed(1) + ' cm ' + (d <= tol ? 'OK' : 'FAIL'); }
  return out;
};
window.SPEC = {
  pairs: [['left-ventricle', 'left-upper-lobe', 3], ['left-ventricle', 'left-lower-lobe', 3], ['right-atrium', 'right-middle-lobe', 3], ['thymus', 'left-upper-lobe', 3], ['stomach', 'left-lower-lobe', 3], ['small-intestine', 'bladder', 3], ['left-kidney', 'large-intestine', 3], ['thyroid', 'trachea', 3], ['liver', 'right-lower-lobe', 3], ['rep-uterus', 'large-intestine', 3], ['rep-vagina', 'large-intestine', 3]],
  gaps: [['rep-prostate', 'bladder', 0.5], ['ureter', 'bladder', 0.5], ['oesophagus', 'stomach', 0.3], ['rep-uterus', 'rep-cervix', 0.3], ['rep-cervix', 'rep-vagina', 0.3]],
  boxes: [['thyroid', [-2.2, 16.1, 0.1], 0.5], ['bladder', [-2.2, -45.6, -1.5], 0.5], ['left-kidney', [4, -19.8, -3.3], 0.5], ['right-kidney', [-8.1, -21.7, -2.5], 0.5], ['left-upper-lobe', [4.4, 1.5, 0.1], 1], ['pineal', [-2.2, 30.5, -3.8], 0.3]],
};
