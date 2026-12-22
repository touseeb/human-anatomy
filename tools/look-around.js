// Looks at any view of the running app from all sides and sends one contact sheet to a local receiver (a tiny POST server on port 5199).
//   (0,eval)(await (await fetch('/tools/look-around.js')).text()); await sheet('name.jpg', [['ear', 2], ['heart', 1]])
// One row per [organ, tab]; columns: front, patient's left, back, patient's right, above, below. Labels are drawn on the front picture.
window.lookInit = async () => {
  if (window.LOOK) return LOOK;
  const T = await import('three'), { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const o3 = T.Object3D.prototype, a = o3.updateMatrixWorld, b = OrbitControls.prototype.update, L = { T };
  o3.updateMatrixWorld = function (f) { if (this.isScene) L.scene = this; return a.call(this, f); };
  OrbitControls.prototype.update = function (d) { L.controls = this; return b.call(this, d); };
  while (!L.scene || !L.controls) await new Promise(r => setTimeout(r, 50));
  o3.updateMatrixWorld = a; OrbitControls.prototype.update = b;
  return (window.LOOK = L);
};
const wait = ms => new Promise(r => setTimeout(r, ms));
window.openView = async (organ, tab) => {
  document.getElementById('hint').hidden = true;
  document.querySelector('#card .close, .card .close, [aria-label="Close"]')?.click();
  const el = document.querySelector(`.m-item[data-organ="${organ}"]`);
  if (!el.classList.contains('active') && window.lastOrgan !== organ) { el.click(); window.lastOrgan = organ; await wait(5000); }
  [...document.querySelectorAll('#crumbs button')][tab].click();
  await wait(2200);
};
// Every view: label texts that cover each other or leave the screen, and texts hidden for want of room. await labelCheck() or labelCheck([['ear', 2]])
window.labelCheck = async views => {
  const out = [];
  if (!views) { views = []; for (const el of document.querySelectorAll('.m-item[data-organ]')) { const o = el.dataset.organ; if (views.some(v => v[0] === o)) continue; views.push([o, 0]); } }
  for (const [organ, tab] of views) {
    await openView(organ, tab);
    const tabs = views.length && !views.some(v => v[0] === organ && v[1] > 0) ? document.querySelectorAll('#crumbs button').length : 1;
    for (let k = tab; k < tab + tabs; k++) {
      if (k > tab) await openView(organ, k);
      await wait(500);
      const t = [...document.querySelectorAll('.label.show:not(.crowded) span')].filter(s => s.checkVisibility({ opacityProperty: true })).map(s => [s.textContent, s.getBoundingClientRect()]).filter(([, b]) => b.width);
      const on = t.filter(([, b]) => b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight), bad = [];
      on.forEach(([n, a], i) => { for (const [m, b] of on.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) bad.push(n + ' × ' + m); });
      const cut = on.filter(([, b]) => b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1).map(x => x[0]);
      out.push(`${organ} ${k}: ${on.length} shown, ${[...document.querySelectorAll('.label.show.crowded')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.left > 0 && b.right < innerWidth && b.top > 0 && b.bottom < innerHeight; }).length} no room` + (bad.length ? ', OVERLAP ' + bad.join('; ') : '') + (cut.length ? ', CUT ' + cut.join('; ') : ''));
    }
  }
  return out.join('\n');
};
const DIRS = { front: [0, 0.04, 1], left: [1, 0.05, 0.02], back: [0, 0.04, -1], right: [-1, 0.05, 0.02], above: [0, 1, 0.03], below: [0, -1, 0.03] };
window.sheet = async (name, views, { dirs = Object.keys(DIRS), w = 320, zoom = 1, orbitOnly = false } = {}) => {
  const { scene, controls, T } = await lookInit(), src = controls.domElement, h = Math.round(w * innerHeight / innerWidth);
  const c = Object.assign(document.createElement('canvas'), { width: w * dirs.length, height: h * views.length }), g = c.getContext('2d');
  g.font = '11px sans-serif';
  for (const [row, [organ, tab]] of views.entries()) {
    await openView(organ, tab);
    const cam = controls.object, d = cam.position.distanceTo(controls.target) * zoom, start = cam.position.clone();
    for (const [i, k] of dirs.entries()) {
      if (k !== 'front' || zoom !== 1) cam.position.copy(controls.target).addScaledVector(new T.Vector3(...DIRS[k]).normalize(), d);
      else cam.position.copy(start);
      await wait(350);
      await new Promise(r => { const old = scene.onAfterRender; scene.onAfterRender = function (...x) { old?.apply(this, x); if (x[1] !== scene && x[2] !== cam && !cam) return; scene.onAfterRender = old; g.drawImage(src, i * w, row * h, w, h); r(); }; });
      g.fillStyle = '#c00'; g.fillText(`${organ} ${tab} ${k}`, i * w + 4, row * h + 11);
      if (k === 'front') { g.fillStyle = '#000'; for (const s of document.querySelectorAll('.label.show span')) if (s.checkVisibility({ opacityProperty: true, visibilityProperty: true })) { const b = s.getBoundingClientRect(); g.fillText(s.textContent.slice(0, 40), b.left * w / innerWidth, row * h + b.bottom * h / innerHeight, b.width * w / innerWidth + 14); } }
    }
    cam.position.copy(start);
  }
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  await fetch('http://127.0.0.1:5199/' + name, { method: 'POST', body: blob });
  return `${name} ${c.width}x${c.height}`;
};
// Sends every real-scale mesh of the body (scene cm) to the receiver as one file, for tools/atlas/check-overlap.mjs. await dumpBody('body.bin')
window.dumpBody = async name => {
  const { scene, T } = await lookInit(), v = new T.Vector3(), box = new T.Box3(), head = [], data = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !(o.userData.id || o.name)) return;
    const c = box.setFromObject(o).getCenter(v);
    if (Math.abs(c.x + 2.2) > 45 || c.y < -130 || c.y > 50 || Math.abs(c.z) > 25) return; // magnified insets stand beside the body
    const p = o.geometry.attributes.position, P = new Float32Array(p.count * 3), I = Uint32Array.from(o.geometry.index?.array ?? Array.from({ length: p.count }, (_, i) => i));
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
    head.push({ id: o.userData.id ?? '', name: o.name, n: P.length, m: I.length, opacity: o.material.opacity ?? 1 }); data.push(P, I);
  });
  const h = new TextEncoder().encode(JSON.stringify(head)), pad = new Uint8Array((4 - h.length % 4) % 4);
  await fetch('http://127.0.0.1:5199/' + name, { method: 'POST', body: new Blob([Uint32Array.of(h.length + pad.length), h, pad.fill(32), ...data]) });
  return head.length + ' meshes';
};
