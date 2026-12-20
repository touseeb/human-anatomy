import * as THREE from 'three';

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

// Deterministic pseudo-random helper for repeatable procedural textures
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates paired color + bump CanvasTextures for striated cardiac muscle / epicardium.
 * @param {string} baseHex - Primary tissue color.
 * @param {string} darkHex - Striation / shadow tone.
 * @param {number} seed - Deterministic noise seed.
 */
export function makeTissueTextures(baseHex, darkHex, seed = 1) {
  const size = 512;
  const [colC, colCtx] = makeCanvas(size);
  const [bmpC, bmpCtx] = makeCanvas(size);
  const rand = rng(seed);

  colCtx.fillStyle = baseHex;
  colCtx.fillRect(0, 0, size, size);
  bmpCtx.fillStyle = '#808080';
  bmpCtx.fillRect(0, 0, size, size);

  // Muscle fiber striations
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 30 + rand() * 90;
    const w = 1 + rand() * 2.5;
    const a = (rand() - 0.5) * 0.28;
    colCtx.save();
    colCtx.translate(x, y);
    colCtx.rotate(a);
    colCtx.fillStyle = i % 3 === 0 ? 'rgba(255,215,205,0.08)' : darkHex;
    colCtx.globalAlpha = 0.06 + rand() * 0.1;
    colCtx.fillRect(-len / 2, -w / 2, len, w);
    colCtx.restore();

    bmpCtx.save();
    bmpCtx.translate(x, y);
    bmpCtx.rotate(a);
    bmpCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    bmpCtx.fillRect(-len / 2, -w / 2, len, w);
    bmpCtx.restore();
  }

  // Fine capillary network on epicardium
  colCtx.lineWidth = 0.9;
  for (let i = 0; i < 65; i++) {
    let cx = rand() * size;
    let cy = rand() * size;
    colCtx.beginPath();
    colCtx.moveTo(cx, cy);
    colCtx.strokeStyle = i % 2 === 0 ? 'rgba(65, 12, 18, 0.22)' : 'rgba(180, 40, 45, 0.18)';
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 40;
      cy += (rand() - 0.5) * 40;
      colCtx.lineTo(cx, cy);
    }
    colCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colC);
  const bumpMap = new THREE.CanvasTexture(bmpC);
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

/**
 * Generates lobular lung parenchyma texture with subtle pleural marbling.
 */
export function makeLungTexture() {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);
  const rand = rng(42);

  ctx.fillStyle = '#c88b8f';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Polygonal pulmonary lobules
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 16;
    ctx.beginPath();
    bctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + rand() * 0.35;
      const rr = r * (0.75 + rand() * 0.35);
      const px = x + Math.cos(ang) * rr;
      const py = y + Math.sin(ang) * rr;
      k === 0 ? (ctx.moveTo(px, py), bctx.moveTo(px, py)) : (ctx.lineTo(px, py), bctx.lineTo(px, py));
    }
    ctx.closePath();
    bctx.closePath();
    ctx.fillStyle = rand() > 0.5 ? 'rgba(218, 165, 168, 0.25)' : 'rgba(165, 98, 108, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(105, 65, 72, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    bctx.fillStyle = 'rgba(210, 210, 210, 0.15)';
    bctx.fill();
    bctx.strokeStyle = 'rgba(40, 40, 40, 0.25)';
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(bc);
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

/**
 * Generates radial fibrous texture for heart valve leaflets & annulus.
 */
export function makeValveTexture() {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = rng(99);
  ctx.fillStyle = '#efe3cc';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(210,185,150,0.3)' : 'rgba(255,250,240,0.35)';
    ctx.lineWidth = 1 + rand() * 1.5;
    ctx.beginPath();
    const y = rand() * size;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + (rand() - 0.5) * 16, size * 0.66, y + (rand() - 0.5) * 16, size, y);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
