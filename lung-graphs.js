/**
 * 2D teaching graphs for the lungs: a live spirogram (lung volume, synced to the 3D breathing)
 * with the NCERT lung volumes, and the oxygen–haemoglobin dissociation curve.
 */
// mL, mid-points of the NCERT ranges (TV 500; IRV 2500–3000; ERV 1000–1100; RV 1100–1200)
const RV = 1150, ERV = 1050, TV = 500, IRV = 2750;
const FRC = RV + ERV, VC = ERV + TV + IRV, TLC = VC + RV;

// Hill equation: % saturation of haemoglobin at a given pO₂ (P50 ≈ 27 mmHg, n ≈ 2.7)
const sat = (p, p50 = 26.8) => (100 * p ** 2.7) / (p ** 2.7 + p50 ** 2.7);
console.assert(Math.abs(sat(40) - 75) < 2 && Math.abs(sat(95) - 97) < 1.5, 'O₂ curve off textbook values');

export const CAPTIONS = {
  spiro: `Vital capacity = ERV + TV + IRV ≈ ${(VC / 1000).toFixed(1)} L · Total lung capacity = VC + RV ≈ ${(TLC / 1000).toFixed(1)} L · FRC = ERV + RV ≈ ${(FRC / 1000).toFixed(1)} L. The trace follows the 3D lungs.`,
  odc: 'Sigmoid curve. In the lungs (pO₂ ~95–104 mmHg) Hb is ~97% saturated; in the tissues (pO₂ 40) ~75%. So every 100 mL of oxygenated blood delivers ~5 mL O₂. High pCO₂, H⁺ and temperature shift the curve right (more O₂ released).',
};

export function createLungGraphs(canvas) {
  const ctx = canvas.getContext('2d');
  const hist = [];
  let t = 0, W = 0, H = 0;

  function fit() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
    if (!r.width) return false;
    if (W !== r.width || H !== r.height) {
      W = r.width; H = r.height;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return true;
  }
  const text = (s, x, y, o = {}) => {
    ctx.font = `${o.bold ? 600 : 500} ${o.size ?? 11}px system-ui, sans-serif`;
    ctx.fillStyle = o.color ?? '#3c4043';
    ctx.textAlign = o.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  };
  const line = (pts, color, w = 1.5, dash = []) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.setLineDash([]);
  };

  function spirogram(v) {
    const x0 = 40, x1 = W - 150, y0 = 12, y1 = H - 22;
    const Y = vol => y1 - (vol / 6000) * (y1 - y0);
    for (let l = 0; l <= 6000; l += 1000) {
      line([[x0, Y(l)], [x1, Y(l)]], '#eceff1', 1);
      if (l % 2000 === 0) text(`${l / 1000} L`, x0 - 6, Y(l), { align: 'right', color: '#80868b' });
    }
    text('Time →', x1, y1 + 12, { align: 'right', color: '#80868b' });
    // Live trace: volume = FRC + tidal part (inspiration goes up)
    const SPAN = 15;
    const pts = hist.map(h => [x1 - ((t - h.t) / SPAN) * (x1 - x0), Y(h.vol)]).filter(p => p[0] >= x0);
    line(pts, '#1f2328', 1.8);
    const now = Y(FRC + TV * v);
    ctx.beginPath(); ctx.arc(x1, now, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#d42a2a'; ctx.fill();
    line([[x1, Y(FRC)], [x1 + 14, Y(FRC)]], '#9aa0a6', 1, [3, 3]);
    line([[x1, Y(FRC + TV)], [x1 + 14, Y(FRC + TV)]], '#9aa0a6', 1, [3, 3]);

    // Stacked volumes, bottom to top
    const bx = x1 + 16, bw = 22;
    let base = 0;
    for (const [name, vol, color, label] of [
      ['RV', RV, '#bdc1c6', 'RV 1.1–1.2 L'],
      ['ERV', ERV, '#8ab4d6', 'ERV 1–1.1 L'],
      ['TV', TV, '#2fb8e6', 'TV 0.5 L'],
      ['IRV', IRV, '#cfe6f3', 'IRV 2.5–3 L'],
    ]) {
      ctx.fillStyle = color;
      ctx.fillRect(bx, Y(base + vol), bw, Y(base) - Y(base + vol));
      text(label, bx + bw + 6, (Y(base) + Y(base + vol)) / 2, { bold: name === 'TV', color: name === 'TV' ? '#0b7fa8' : '#3c4043' });
      base += vol;
    }
    // VC and TLC brackets
    const bracket = (from, to, x, s) => {
      line([[x - 4, Y(from)], [x, Y(from)], [x, Y(to)], [x - 4, Y(to)]], '#5f6368', 1.2);
      text(s, x + 4, (Y(from) + Y(to)) / 2, { bold: true, size: 10.5 });
    };
    bracket(RV, TLC, W - 26, 'VC');
    bracket(0, TLC, W - 8, '');
    text('TLC', W - 8, Y(TLC) - 6, { bold: true, size: 10.5, align: 'right' });
  }

  function odc() {
    const x0 = 40, x1 = W - 14, y0 = 14, y1 = H - 26;
    const X = p => x0 + (p / 110) * (x1 - x0), Y = s => y1 - (s / 100) * (y1 - y0);
    for (let p = 0; p <= 100; p += 20) {
      line([[X(p), y0], [X(p), y1]], '#eceff1', 1);
      text(`${p}`, X(p), y1 + 10, { align: 'center', color: '#80868b' });
    }
    for (let s = 0; s <= 100; s += 25) {
      line([[x0, Y(s)], [x1, Y(s)]], '#eceff1', 1);
      text(`${s}%`, x0 - 5, Y(s), { align: 'right', color: '#80868b' });
    }
    text('pO₂ (mmHg) →', x1 - 4, y1 - 10, { align: 'right', color: '#80868b' });
    const curve = p50 => Array.from({ length: 111 }, (_, p) => [X(p), Y(sat(p, p50))]);
    line(curve(33), '#e0864a', 1.3, [5, 4]);
    line(curve(26.8), '#d42a2a', 2.2);
    text('- - Right shift: ↑pCO₂ ↑H⁺ ↑temp', x1 - 4, y1 - 26, { color: '#c0602a', size: 10.5, align: 'right' });
    text('% saturation of Hb', x0 + 6, y0 + 4, { color: '#80868b' });

    // Lungs and tissues, and a blood "drop" travelling between them
    for (const [p, s, lab] of [[40, sat(40), 'Tissues 40'], [95, sat(95), 'Lungs 95']]) {
      line([[X(p), Y(s)], [X(p), y1]], '#9aa0a6', 1, [2, 3]);
      ctx.beginPath(); ctx.arc(X(p), Y(s), 3, 0, Math.PI * 2); ctx.fillStyle = '#5f6368'; ctx.fill();
      text(`${lab}: ${Math.round(s)}%`, X(p) - 6, Y(s) + (p > 60 ? 14 : -2), { align: 'right', bold: true, size: 10.5 }); // tissues: left of the point (above the curve), lungs: below it
    }
    const k = 0.5 - 0.5 * Math.cos((t / 6) * Math.PI * 2), p = 40 + 55 * k, s = sat(p);
    ctx.beginPath(); ctx.arc(X(p), Y(s), 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${125 + 87 * k},${42 - 0 * k},${72 - 30 * k})`; ctx.fill();
    text(k > 0.5 ? 'O₂ loading' : 'O₂ unloading', X(p), Y(s) - 12, { align: 'center', size: 10.5, color: '#5f6368' });
  }

  return {
    draw(dt, v, mode) {
      t += dt;
      hist.push({ t, vol: FRC + TV * v });
      while (hist.length && t - hist[0].t > 16) hist.shift();
      if (!fit()) return;
      ctx.clearRect(0, 0, W, H);
      mode === 'odc' ? odc() : spirogram(v);
    },
  };
}
