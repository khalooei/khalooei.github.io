/* NN Lab — chapters 6–7: convolution explorer, receptive fields & pooling, CNN explainer,
 * backpropagation through time, self-attention; plus the animated hero.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, U = window.NNUI, { $, t, num, readouts, renderTex, texNum, prep, txt, line, ring, dot, rrect, arrow, stroke, heat, cells, rgba, hex, C, CLASS, SIGNED, SEQ, MAGMA, wireColor, view, tickers, refreshers, seg, slider, playBtn, pointer, near, TAU } = U;
  const clamp = NN.clamp;
  const now = () => performance.now() / 1000;
  const GRAY = (v) => { const g = clamp(v, 0, 1) * 235 + 10; return [g, g, g + 6]; };
  const signedOf = (s) => (v) => SIGNED(0.5 + 0.5 * clamp(v / s, -1, 1));
  const maxAbs = (a) => { let m = 1e-9; for (const v of a) if (Math.abs(v) > m) m = Math.abs(v); return m; };

  /* ============================================ synthetic hand-drawn digits */
  const arc = (cx, cy, rx, ry, a0, a1, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  const PI = Math.PI;
  const TEMPLATES = [
    (r) => [arc(0.5, 0.5, 0.27 + r() * 0.06, 0.44, -PI / 2, 1.5 * PI + 0.15, 26)],
    (r) => (r() < 0.5 ? [[[0.52, 0.05], [0.5, 0.95]]] : [[[0.32, 0.25], [0.52, 0.05], [0.5, 0.95]]].concat(r() < 0.4 ? [[[0.32, 0.95], [0.7, 0.95]]] : [])),
    (r) => [arc(0.5, 0.3, 0.3, 0.25, PI * 1.05, 2 * PI + 0.55).concat([[0.16, 0.95], [0.88, 0.95]])],
    (r) => [arc(0.47, 0.28, 0.3, 0.23, PI * 1.15, PI * 2.5).concat(arc(0.47, 0.72, 0.33, 0.24, -PI / 2, PI * 0.88).slice(1))],
    (r) => [[[0.66, 0.95], [0.66, 0.05], [0.12, 0.66], [0.9, 0.66]]],
    (r) => [[[0.82, 0.06], [0.3, 0.06], [0.26, 0.46]].concat(arc(0.5, 0.67, 0.31, 0.28, -PI * 0.78, PI * 0.85))],
    (r) => [[[0.72, 0.05], [0.47, 0.2], [0.29, 0.45], [0.22, 0.68]].concat(arc(0.5, 0.7, 0.28, 0.25, PI, 3 * PI, 22))],
    (r) => [[[0.12, 0.08], [0.88, 0.08], [0.4, 0.95]]].concat(r() < 0.25 ? [[[0.42, 0.52], [0.78, 0.52]]] : []),
    (r) => [arc(0.5, 0.27, 0.24, 0.22, PI / 2, PI / 2 + 2 * PI, 22).concat(arc(0.5, 0.72, 0.29, 0.24, -PI / 2, 1.5 * PI, 22))],
    (r) => [arc(0.5, 0.3, 0.27, 0.25, 0.1, 2 * PI + 0.1, 22).concat([[0.76, 0.32], [0.7, 0.95]])],
  ];
  const FONTS = ['Inter', 'Vazirmatn', 'serif', 'sans-serif', 'monospace', 'Georgia', 'Verdana', 'Courier New', 'Times New Roman', 'Arial'];
  const S64 = 64, work = document.createElement('canvas'); work.width = work.height = S64;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  function strokesOn(ctx, strokes, size, lw) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    strokes.forEach((s) => { ctx.beginPath(); s.forEach((p, i) => (i ? ctx.lineTo(p[0] * size, p[1] * size) : ctx.moveTo(p[0] * size, p[1] * size))); ctx.stroke(); });
  }
  function readInk(ctx, S) { const d = ctx.getImageData(0, 0, S, S).data, a = new Float32Array(S * S); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255; return a; }
  function renderDigit(dgt, r) {
    wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.fillStyle = '#000'; wctx.fillRect(0, 0, S64, S64);
    const rot = (r() - 0.5) * 0.45, sh = (r() - 0.5) * 0.45, sc = 0.75 + r() * 0.2;
    wctx.translate(32, 32); wctx.rotate(rot); wctx.transform(1, 0, sh, 1, 0, 0); wctx.scale(sc * (0.85 + r() * 0.3), sc); wctx.translate(-32, -32);
    if (r() < 0.62) {
      // smooth random warp (like a wobbly hand) plus small per-point jitter
      const a1 = (r() - 0.5) * 0.09, a2 = (r() - 0.5) * 0.09, f1 = 0.6 + r() * 1.2, f2 = 0.6 + r() * 1.2, p1 = r() * 6.3, p2 = r() * 6.3, jit = 0.03;
      const strokes = TEMPLATES[dgt](r).map((s) => s.map(([x, y]) => [0.1 + 0.8 * (x + a1 * Math.sin(f1 * 6.28 * y + p1)) + (r() - 0.5) * jit, 0.06 + 0.88 * (y + a2 * Math.sin(f2 * 6.28 * x + p2)) + (r() - 0.5) * jit]));
      strokesOn(wctx, strokes, S64, 3 + r() * 5.5);
    } else {
      wctx.fillStyle = '#fff'; wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
      wctx.font = `${r() < 0.2 ? 'italic ' : ''}${[400, 500, 700, 800, 900][Math.floor(r() * 5)]} ${46 + Math.floor(r() * 10)}px ${FONTS[Math.floor(r() * FONTS.length)]}`;
      wctx.fillText(String(dgt), 32, 35);
      if (r() < 0.5) { wctx.strokeStyle = '#fff'; wctx.lineWidth = 1 + r() * 3; wctx.lineJoin = 'round'; wctx.strokeText(String(dgt), 32, 35); }
    }
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    return NN.normalize28(readInk(wctx, S64), S64);
  }

  /* ================================================ 6.1 CONVOLUTION EXPLORER */
  const CN = 16;
  const KERNELS = { vedge: [-1, 0, 1, -2, 0, 2, -1, 0, 1], hedge: [-1, -2, -1, 0, 0, 0, 1, 2, 1], lap: [-1, -1, -1, -1, 8, -1, -1, -1, -1], blur: Array(9).fill(1 / 9), sharp: [0, -1, 0, -1, 5, -1, 0, -1, 0], id: [0, 0, 0, 0, 1, 0, 0, 0, 0] };
  const CV = { img: new Float32Array(CN * CN), k: KERNELS.vedge.slice(), stride: 1, pad: 0, relu: false, pos: 62, play: false, revealed: Infinity, lastT: 0, paint: 1 };
  function cvImage(kind) {
    const a = new Float32Array(CN * CN);
    if (kind === 'digit') {
      const cv = document.createElement('canvas'); cv.width = cv.height = CN; const x = cv.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#000'; x.fillRect(0, 0, CN, CN); x.save(); x.scale(CN / 64, CN / 64);
      strokesOn(x, TEMPLATES[3](() => 0.3).map((s) => s.map(([p, q]) => [0.18 + 0.64 * p, 0.1 + 0.8 * q])), 64, 7.5); x.restore();
      const d = readInk(x, CN); for (let i = 0; i < a.length; i++) a[i] = Math.round(d[i] * 10) / 10;
    } else if (kind === 'shapes') {
      for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) {
        if ((x >= 2 && x <= 7 && (y === 2 || y === 7)) || (y >= 2 && y <= 7 && (x === 2 || x === 7))) a[y * CN + x] = 1;
        if (Math.hypot(x - 11, y - 11) < 3.3) a[y * CN + x] = 1;
        if (x >= 9 && x <= 14 && y === 3) a[y * CN + x] = 0.6;
      }
    } else if (kind === 'grad') { for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) a[y * CN + x] = Math.round(((x + y) / (2 * CN - 2)) * 10) / 10; }
    CV.img = a; cvRefresh();
  }
  function cvKGrid() {
    $('cvK').innerHTML = CV.k.map((v, i) => `<input type="number" step="0.1" data-i="${i}" value="${+v.toFixed(3)}" />`).join('');
  }
  $('cvK').addEventListener('input', (e) => { const i = +e.target.dataset.i; if (isFinite(+e.target.value)) { CV.k[i] = +e.target.value; cvKer.set('custom'); cvRefresh(); } });
  const cvKer = seg('cvKer', 'vedge', (v) => { CV.k = KERNELS[v].slice(); cvKGrid(); cvRefresh(); });
  seg('cvImg', 'digit', (v) => cvImage(v));
  seg('cvStride', '1', (v) => { CV.stride = +v; CV.pos = 0; cvRefresh(); });
  seg('cvPad', '0', (v) => { CV.pad = +v; CV.pos = 0; cvRefresh(); });
  $('cvRelu').addEventListener('change', (e) => { CV.relu = e.target.checked; cvRefresh(); });
  $('cvPlay').addEventListener('click', () => { CV.play = !CV.play; if (CV.play) { CV.revealed = 0; CV.pos = 0; } playBtn($('cvPlay'), CV.play, 'slide'); });
  $('cvStep').addEventListener('click', () => { const o = cvOut(); if (CV.revealed === Infinity) { CV.revealed = 0; CV.pos = 0; } else { CV.pos = (CV.pos + 1) % (o.OH * o.OW); CV.revealed = Math.max(CV.revealed, CV.pos); } cvRefresh(); });
  $('cvAll').addEventListener('click', () => { CV.play = false; playBtn($('cvPlay'), false, 'slide'); CV.revealed = Infinity; cvRefresh(); });
  function cvOut() { const r = NN.conv2d(CV.img, CN, CN, CV.k, 3, CV.stride, CV.pad); if (CV.relu) r.out = r.out.map((v) => Math.max(0, v)); return r; }
  const cvInV = view($('cvIn'), () => {
    const { c, w, h } = prep($('cvIn')), P = CV.pad, N = CN + 2 * P, cs = Math.min(w, h) / N, ox = (w - cs * N) / 2, oy = (h - cs * N) / 2;
    if (P) { c.fillStyle = '#0b1324'; c.fillRect(ox, oy, cs * N, cs * N); c.setLineDash([2, 3]); c.strokeStyle = '#3a4d74'; c.strokeRect(ox + 0.5, oy + 0.5, cs * N - 1, cs * N - 1); c.setLineDash([]); }
    cells(c, ox + P * cs, oy + P * cs, cs * CN, cs * CN, CV.img, CN, CN, GRAY);
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i <= N; i++) { c.moveTo(ox + i * cs, oy); c.lineTo(ox + i * cs, oy + N * cs); c.moveTo(ox, oy + i * cs); c.lineTo(ox + N * cs, oy + i * cs); } c.stroke();
    const o = cvOut(), i = Math.floor(CV.pos / o.OW), j = CV.pos % o.OW;
    c.strokeStyle = C.YEL; c.lineWidth = 3; c.shadowColor = C.YEL; c.shadowBlur = 10;
    c.strokeRect(ox + j * CV.stride * cs, oy + i * CV.stride * cs, 3 * cs, 3 * cs); c.shadowBlur = 0;
  });
  const cvOutV = view($('cvOut'), () => {
    const { c, w, h } = prep($('cvOut')), o = cvOut(), cs = Math.min(w / o.OW, h / o.OH), ox = (w - cs * o.OW) / 2, oy = (h - cs * o.OH) / 2, s = maxAbs(o.out);
    const shown = o.out.map((v, k) => (k <= CV.revealed ? v : NaN));
    cells(c, ox, oy, cs * o.OW, cs * o.OH, shown, o.OW, o.OH, (v) => (isNaN(v) ? [12, 18, 32] : CV.relu ? MAGMA(v / s) : signedOf(s)(v)));
    const i = Math.floor(CV.pos / o.OW), j = CV.pos % o.OW;
    c.strokeStyle = C.YEL; c.lineWidth = 3; c.strokeRect(ox + j * cs, oy + i * cs, cs, cs);
  });
  function cvRefresh() {
    const o = cvOut(), n = o.OH * o.OW;
    if (CV.pos >= n) CV.pos = 0;
    const i = Math.floor(CV.pos / o.OW), j = CV.pos % o.OW, patch = [];
    for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { const y = i * CV.stride + u - CV.pad, x = j * CV.stride + v - CV.pad; patch.push(y >= 0 && y < CN && x >= 0 && x < CN ? CV.img[y * CN + x] : 0); }
    const ks = maxAbs(CV.k), prod = patch.map((p, q) => p * CV.k[q]), sum = prod.reduce((a, b) => a + b, 0), res = CV.relu ? Math.max(0, sum) : sum;
    const cellH = (v, col) => `<span style="background:${rgba(col, 0.95)}">${+v.toFixed(2)}</span>`;
    const terms = prod.filter((v) => Math.abs(v) > 1e-9).map((v) => +v.toFixed(2));
    $('cvCalc').innerHTML = `<div class="mat">${patch.map((v) => cellH(v, GRAY(v * 0.55))).join('')}</div><div class="op">⊙</div><div class="mat">${CV.k.map((v) => cellH(v, SIGNED(0.5 + 0.5 * v / ks))).join('')}</div><div class="op">=</div>` +
      `<div class="sum">${terms.length ? terms.join(' + ').replace(/\+ -/g, '− ') : '0'}</div><div class="res">${CV.relu ? 'ReLU(Σ) = ' : 'Σ = '}<b>${num(res, 2)}</b></div><div class="sum">${t('cvPos', { i, j })}</div>`;
    readouts($('cvRo'), [['inSize', `${CN}×${CN}`], ['outSize', `${o.OH}×${o.OW}`], ['nMul', String(9 * n)], ['weightsLbl', '9 (+1)']]);
    $('cvBadge').textContent = `⌊(${CN} + 2·${CV.pad} − 3)/${CV.stride}⌋ + 1 = ${o.OH}`;
    cvInV.dirty = cvOutV.dirty = true;
  }
  function cvPaint(x, y) {
    const r = $('cvIn').getBoundingClientRect(), P = CV.pad, N = CN + 2 * P, cs = Math.min(r.width, r.height) / N, ox = (r.width - cs * N) / 2, oy = (r.height - cs * N) / 2;
    const j = Math.floor((x - ox) / cs) - P, i = Math.floor((y - oy) / cs) - P;
    if (i >= 0 && i < CN && j >= 0 && j < CN) { CV.img[i * CN + j] = CV.paint; cvRefresh(); }
  }
  pointer($('cvIn'), {
    down: (x, y, e) => { const r = $('cvIn').getBoundingClientRect(), P = CV.pad, N = CN + 2 * P, cs = Math.min(r.width, r.height) / N, ox = (r.width - cs * N) / 2, oy = (r.height - cs * N) / 2; const j = Math.floor((x - ox) / cs) - P, i = Math.floor((y - oy) / cs) - P; CV.paint = e.button === 2 || e.shiftKey || (i >= 0 && i < CN && j >= 0 && j < CN && CV.img[i * CN + j] > 0.5) ? 0 : 1; cvPaint(x, y); },
    move: cvPaint,
  });
  pointer($('cvOut'), {
    hover: (x, y) => {
      const r = $('cvOut').getBoundingClientRect(), o = cvOut(), cs = Math.min(r.width / o.OW, r.height / o.OH), ox = (r.width - cs * o.OW) / 2, oy = (r.height - cs * o.OH) / 2;
      const j = Math.floor((x - ox) / cs), i = Math.floor((y - oy) / cs);
      if (i >= 0 && i < o.OH && j >= 0 && j < o.OW) { CV.play = false; playBtn($('cvPlay'), false, 'slide'); CV.pos = i * o.OW + j; CV.revealed = Infinity; cvRefresh(); }
    },
  });
  tickers.push(() => {
    if (!CV.play || !near($('simConv')) || now() - CV.lastT < 0.12) return;
    CV.lastT = now();
    const o = cvOut(), n = o.OH * o.OW;
    CV.pos++; CV.revealed = CV.pos;
    if (CV.pos >= n - 1) { CV.pos = n - 1; CV.revealed = Infinity; CV.play = false; playBtn($('cvPlay'), false, 'slide'); }
    cvRefresh();
  });
  cvKGrid(); cvImage('digit');
  refreshers.push(() => { cvRefresh(); playBtn($('cvPlay'), CV.play, 'slide'); });

  /* ================================================ 6.2 RECEPTIVE FIELD + POOLING */
  const ARCHS = {
    c3c3c3: [{ t: 'conv', k: 3, d: 1 }, { t: 'conv', k: 3, d: 1 }, { t: 'conv', k: 3, d: 1 }],
    c3p2c3p2: [{ t: 'conv', k: 3, d: 1 }, { t: 'pool', k: 2 }, { t: 'conv', k: 3, d: 1 }, { t: 'pool', k: 2 }],
    c5c5: [{ t: 'conv', k: 5, d: 1 }, { t: 'conv', k: 5, d: 1 }],
    dil: [{ t: 'conv', k: 3, d: 1 }, { t: 'conv', k: 3, d: 2 }, { t: 'conv', k: 3, d: 4 }],
  };
  const RF = { arch: 'c3c3c3', hov: null, fmap: null };
  const RFN = 24;
  function rfLayers() {
    const A = ARCHS[RF.arch], Ls = [{ n: RFN, J: 1, c: 0 }];
    A.forEach((L) => { const p = Ls[Ls.length - 1]; if (L.t === 'pool') Ls.push({ n: Math.floor(p.n / 2), J: p.J * 2, c: p.c + p.J * 0.5, L }); else Ls.push({ n: p.n, J: p.J, c: p.c, L }); });
    return Ls;
  }
  function rfSources(Ls, l, i) {
    const L = Ls[l].L, out = [];
    if (L.t === 'pool') { out.push(2 * i, 2 * i + 1); } else { for (let q = 0; q < L.k; q++) { const s = i + (q - (L.k - 1) / 2) * L.d; if (s >= 0 && s < Ls[l - 1].n) out.push(s); } }
    return out;
  }
  seg('rfArch', RF.arch, (v) => { RF.arch = v; RF.hov = null; rfStats(); rfV.dirty = true; });
  const rfV = view($('rfCanvas'), () => {
    const { c, w, h } = prep($('rfCanvas')), Ls = rfLayers(), nL = Ls.length, T = 22, B = 24, rh = (h - T - B) / (nL - 1), L0 = 70, pw = w - L0 - 16, cw = pw / RFN;
    const X = (l, i) => L0 + (Ls[l].c + i * Ls[l].J + 0.5) * cw, Y = (l) => h - B - l * rh;
    let hov = RF.hov; if (!hov) hov = { l: nL - 1, i: Math.floor(Ls[nL - 1].n / 2) };
    // cone: sets of reached units per layer
    const reach = Ls.map(() => new Set()); reach[hov.l].add(hov.i);
    const edges = [];
    for (let l = hov.l; l > 0; l--) reach[l].forEach((i) => rfSources(Ls, l, i).forEach((s) => { reach[l - 1].add(s); edges.push([l, i, s]); }));
    edges.forEach(([l, i, s]) => line(c, X(l, i), Y(l), X(l - 1, s), Y(l - 1), 'rgba(255,203,87,.35)', 1.2));
    Ls.forEach((Lr, l) => {
      txt(c, l === 0 ? t('inputLbl') : Lr.L.t === 'pool' ? 'pool 2' : `conv ${Lr.L.k}${Lr.L.d > 1 ? ` d${Lr.L.d}` : ''}`, 10, Y(l) + 4, '#8ea0c2', 10.5, 'left', 700);
      for (let i = 0; i < Lr.n; i++) {
        const on = reach[l].has(i), me = l === hov.l && i === hov.i, r = Math.min(8, cw * 0.38 * Math.sqrt(Lr.J));
        dot(c, X(l, i), Y(l), me ? r + 2 : r, on ? (me ? C.YEL : l === 0 ? C.TEAL : 'rgba(255,203,87,.75)') : '#1a2742', on ? '#050912' : '#2c3b58');
      }
    });
    const rf = reach[0].size ? Math.max(...reach[0]) - Math.min(...reach[0]) + 1 : 0;
    txt(c, t('rfSees', { n: rf }), w - 12, 16, C.TEAL, 11.5, 'right', 800);
  });
  pointer($('rfCanvas'), {
    hover: (x, y) => {
      const r = $('rfCanvas').getBoundingClientRect(), Ls = rfLayers(), nL = Ls.length, T = 22, B = 24, rh = (r.height - T - B) / (nL - 1), L0 = 70, cw = (r.width - L0 - 16) / RFN;
      const l = clamp(Math.round((r.height - B - y) / rh), 0, nL - 1), i = Math.round((x - L0) / cw - 0.5 - Ls[l].c) / Ls[l].J;
      const ii = clamp(Math.round(i), 0, Ls[l].n - 1);
      RF.hov = { l, i: ii }; rfV.dirty = true;
    },
  });
  function rfStats() {
    const Ls = rfLayers(); let r = 1, J = 1, wts = 0;
    ARCHS[RF.arch].forEach((L) => { if (L.t === 'pool') { r += (2 - 1) * J; J *= 2; } else { r += (L.k - 1) * L.d * J; wts += L.k * L.k; } });
    readouts($('rfRo'), [['rfSize', `${r}×${r}`], ['jumpLbl', String(J)], ['wPerCh', String(wts)], ['layersLbl', String(Ls.length - 1)]]);
  }
  function poolNew() { const r = NN.rng(Math.floor(Math.random() * 1e6)); RF.fmap = Float32Array.from({ length: 64 }, () => Math.round((NN.gauss(r) * 1.4) * 10) / 10); poolV.dirty = true; }
  $('poolNew').addEventListener('click', poolNew);
  RF.pHov = null;
  const poolV = view($('poolCanvas'), () => {
    const { c, w, h } = prep($('poolCanvas')), F = RF.fmap, R = F.map((v) => Math.max(0, v));
    const Mx = new Float32Array(16), Av = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const q = [R[2 * i * 8 + 2 * j], R[2 * i * 8 + 2 * j + 1], R[(2 * i + 1) * 8 + 2 * j], R[(2 * i + 1) * 8 + 2 * j + 1]]; Mx[i * 4 + j] = Math.max(...q); Av[i * 4 + j] = q.reduce((a, b) => a + b, 0) / 4; }
    const s = maxAbs(F), big = Math.min((w - 80) / 3.2, h - 40), small = big / 2, y0 = 28;
    const panels = [[F, 8, big, t('pFmap'), signedOf(s)], [R, 8, big, 'ReLU', (v) => MAGMA(v / s)], [Mx, 4, small, t('pMax'), (v) => MAGMA(v / s)], [Av, 4, small, t('pAvg'), (v) => MAGMA(v / s)]];
    let x = 10; const gaps = (w - 20 - (2 * big + 2 * small)) / 3;
    RF.pGeo = [];
    panels.forEach(([vals, n, sz, label, col], p) => {
      cells(c, x, y0, sz, sz, vals, n, n, col);
      const cs = sz / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (sz / n > 22) txt(c, num(vals[i * n + j], 1), x + (j + 0.5) * cs, y0 + (i + 0.5) * cs + 4, vals[i * n + j] > s * 0.55 ? '#050912' : '#e9f0ff', 10, 'center', 600);
      txt(c, label, x, 18, '#aab8d2', 11, 'left', 800);
      RF.pGeo.push([x, y0, sz, n]);
      if (RF.pHov && (p === 1 || p === 2 || p === 3)) {
        const { i, j } = RF.pHov;
        c.strokeStyle = C.YEL; c.lineWidth = 2.5;
        if (p === 1) c.strokeRect(x + 2 * j * cs, y0 + 2 * i * cs, 2 * cs, 2 * cs); else c.strokeRect(x + j * cs, y0 + i * cs, cs, cs);
      }
      if (p < 3) txt(c, '→', x + sz + gaps / 2, y0 + sz / 2, '#6c7c9a', 18, 'center', 800);
      x += sz + gaps;
    });
  });
  pointer($('poolCanvas'), {
    hover: (x, y) => {
      RF.pHov = null;
      (RF.pGeo || []).forEach(([gx, gy, sz, n], p) => { if (x >= gx && x < gx + sz && y >= gy && y < gy + sz) { const cs = sz / n, i = Math.floor((y - gy) / cs), j = Math.floor((x - gx) / cs); RF.pHov = n === 4 ? { i, j } : { i: Math.floor(i / 2), j: Math.floor(j / 2) }; } });
      poolV.dirty = true;
    },
    leave: () => { RF.pHov = null; poolV.dirty = true; },
  });
  poolNew(); rfStats();
  refreshers.push(() => { rfStats(); rfV.dirty = poolV.dirty = true; });

  /* ======================================================= 6.3 CNN EXPLAINER */
  const NTR = 6000, NTE = 600, EPOCHS = 3, BATCH = 16;
  const CX = { net: new NN.TinyCNN({ seed: 7 }), tr: [], te: [], gen: 0, state: 'idle', run: false, started: false, seen: 0, order: null, runLoss: null, runAcc: null, testAcc: null, evalIdx: 0, evalOK: 0, img: null, f: null, sel: { l: 1, k: 0 }, strokes: [], padImg: null, hovPos: null, animPos: 0, lastPred: 0 };
  const ink = document.createElement('canvas'); ink.width = ink.height = 112;
  const ictx = ink.getContext('2d', { willReadFrequently: true });
  function padRender() {
    ictx.fillStyle = '#000'; ictx.fillRect(0, 0, 112, 112);
    strokesOn(ictx, CX.strokes, 112, 9.5);
    CX.img = CX.padImg || NN.normalize28(readInk(ictx, 112), 112);
    cxForward();
  }
  function cxForward() { CX.f = CX.net.forward(CX.img); cnPadV.dirty = cnNetV.dirty = cnDetV.dirty = true; cxEq(); cxStats(); }
  const cnPadV = view($('cnPad'), () => {
    const { c, w, h } = prep($('cnPad'));
    if (CX.padImg) { cells(c, 0, 0, w, h, CX.padImg, 28, 28, GRAY); }
    else { c.imageSmoothingEnabled = true; c.drawImage(ink, 0, 0, w, h); }
    // tiny preview of the normalised 28×28 the network sees
    if (CX.img) { const s = 56; cells(c, w - s - 6, h - s - 6, s, s, CX.img, 28, 28, (v) => [v * 255, v * 200 + 30, v * 120 + 40]); c.strokeStyle = '#46e4b0'; c.lineWidth = 1; c.strokeRect(w - s - 6, h - s - 6, s, s); }
  });
  let drawing = null;
  pointer($('cnPad'), {
    down: (x, y) => { const r = $('cnPad').getBoundingClientRect(); if (CX.padImg) { CX.padImg = null; CX.strokes = []; } drawing = [[x / r.width, y / r.height]]; CX.strokes.push(drawing); padRender(); },
    move: (x, y) => { if (!drawing) return; const r = $('cnPad').getBoundingClientRect(); drawing.push([x / r.width, y / r.height]); padRender(); },
    up: () => { drawing = null; },
  });
  $('cnClear').addEventListener('click', () => { CX.strokes = []; CX.padImg = null; padRender(); });
  $('cnSample').addEventListener('click', () => {
    let src = CX.te.length ? CX.te[Math.floor(Math.random() * CX.te.length)] : null;
    if (!src) { const d = Math.floor(Math.random() * 10); src = { x: renderDigit(d, NN.rng(Math.floor(Math.random() * 1e9))), y: d }; }
    CX.padImg = src.x; CX.strokes = []; padRender();
  });
  $('cnTrain').addEventListener('click', () => { CX.started = true; if (CX.state === 'done') { CX.seen = 0; CX.state = 'train'; } CX.run = !CX.run; playBtn($('cnTrain'), CX.run, 'cnTrainBtn'); });
  $('cnReset').addEventListener('click', () => { CX.net.seed++; CX.net.reset(); CX.seen = 0; CX.runLoss = CX.runAcc = CX.testAcc = null; CX.state = CX.tr.length >= NTR ? 'train' : CX.state; cxForward(); });
  function cxGenChunk(n) {
    for (let k = 0; k < n && CX.gen < NTR + NTE; k++, CX.gen++) {
      const d = CX.gen % 10, x = renderDigit(d, NN.rng(1000 + CX.gen * 7919));
      (CX.gen < NTR ? CX.tr : CX.te).push({ x, y: d });
    }
  }
  function cxTrainSlice(budgetMs) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs && CX.seen < EPOCHS * NTR) {
      if (!CX.order || CX.seen % NTR === 0 && CX.orderEpoch !== Math.floor(CX.seen / NTR)) {
        const r = NN.rng(31 + CX.seen); CX.order = Array.from({ length: NTR }, (_, i) => i);
        for (let i = NTR - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [CX.order[i], CX.order[j]] = [CX.order[j], CX.order[i]]; }
        CX.orderEpoch = Math.floor(CX.seen / NTR);
      }
      for (let b = 0; b < BATCH; b++) {
        const s = CX.tr[CX.order[(CX.seen + b) % NTR]], f = CX.net.forward(s.x), L = CX.net.backward(f, s.y);
        const ok = f.probs.indexOf(Math.max(...f.probs)) === s.y ? 1 : 0;
        CX.runLoss = CX.runLoss == null ? L : CX.runLoss * 0.98 + L * 0.02;
        CX.runAcc = CX.runAcc == null ? ok : CX.runAcc * 0.98 + ok * 0.02;
      }
      const ep = CX.seen / NTR;
      CX.net.step(BATCH, ep < 2 ? 0.003 : 0.001);
      CX.seen += BATCH;
    }
  }
  function cxEval(n) {
    for (let k = 0; k < n && CX.evalIdx < CX.te.length; k++, CX.evalIdx++) {
      const s = CX.te[CX.evalIdx], p = CX.net.forward(s.x).probs;
      if (p.indexOf(Math.max(...p)) === s.y) CX.evalOK++;
    }
    if (CX.evalIdx >= CX.te.length && CX.te.length) { CX.testAcc = CX.evalOK / CX.te.length; CX.evalIdx = 0; CX.evalOK = 0; return true; }
    return false;
  }
  let cxFrame = 0;
  tickers.push(() => {
    if (!CX.started && near($('simCnn')) && $('simCnn').getBoundingClientRect().top < innerHeight * 0.8) { CX.started = true; CX.run = true; playBtn($('cnTrain'), true, 'cnTrainBtn'); }
    if (cnDetV.visible && CX.hovPos == null) { CX.animPos += 0.35; cnDetV.dirty = true; }
    if (!CX.run || !near($('simCnn'))) return;
    cxFrame++;
    if (CX.gen < NTR + NTE) { CX.state = 'gen'; cxGenChunk(160); $('cnProg').style.width = ((CX.gen / (NTR + NTE)) * 100).toFixed(1) + '%'; cxStats(); return; }
    if (CX.state === 'gen' || CX.state === 'idle') CX.state = 'train';
    if (CX.state === 'train') {
      cxTrainSlice(11);
      $('cnProg').style.width = ((CX.seen / (EPOCHS * NTR)) * 100).toFixed(1) + '%';
      if (cxFrame % 6 === 0) cxForward();
      if (cxFrame % 2 === 0) cxEval(25);
      if (CX.seen >= EPOCHS * NTR) { CX.state = 'eval'; CX.evalIdx = 0; CX.evalOK = 0; }
      if (cxFrame % 10 === 0) cxStats();
    } else if (CX.state === 'eval') {
      if (cxEval(150)) { CX.state = 'done'; CX.run = false; playBtn($('cnTrain'), false, 'cnTrainBtn'); cxForward(); }
    }
  });
  function cxStats() {
    const st = { idle: t('cxIdle'), gen: t('cxGen', { n: CX.gen }), train: t('cxTrain'), eval: t('cxEval'), done: t('cxDone') }[CX.state];
    readouts($('cnRo'), [['status', st], ['epochs', (CX.seen / NTR).toFixed(2) + ' / ' + EPOCHS], ['lossLbl', CX.runLoss == null ? '—' : num(CX.runLoss, 3)], ['trainAcc', CX.runAcc == null ? '—' : U.pct(CX.runAcc)], ['testAcc', CX.testAcc == null ? '—' : U.pct(CX.testAcc), CX.testAcc > 0.9 ? 'ok' : '']]);
    $('cnBadge').textContent = CX.testAcc == null ? t('cxBadge0') : t('cxBadge', { a: U.pct(CX.testAcc) });
    cnFiltV.dirty = true;
  }
  // overview geometry
  function cxCols(w, h) {
    const net = CX.net, defs = [
      { l: 0, n: 1, S: 28, key: 'x' }, { l: 1, n: net.C1, S: 26, key: 'r1' }, { l: 2, n: net.C1, S: 13, key: 'p1' },
      { l: 3, n: net.C2, S: 11, key: 'r2' }, { l: 4, n: net.C2, S: 5, key: 'p2' }, { l: 5, n: 10, S: 1, key: 'probs' },
    ];
    const T = 30, B = 10, xs = [0.07, 0.24, 0.39, 0.54, 0.67, 0.8].map((u) => u * w);
    return defs.map((d, k) => {
      const sz = d.l === 0 ? Math.min(96, w * 0.11) : d.l === 5 ? 0 : Math.max(10, Math.min(58, (h - T - B) / d.n - 5));
      const gap = d.l === 5 ? (h - T - B) / 10 : sz + 5;
      return Object.assign(d, { x: xs[k], sz, pos: Array.from({ length: d.n }, (_, j) => [xs[k], T + (h - T - B) / 2 + (j - (d.n - 1) / 2) * gap]) });
    });
  }
  const cnNetV = view($('cnNet'), () => {
    const { c, w, h } = prep($('cnNet')), f = CX.f; if (!f) return;
    const cols = cxCols(w, h), net = CX.net, sel = CX.sel;
    // wires
    for (let k = 1; k < cols.length; k++) {
      const A = cols[k - 1], B = cols[k];
      B.pos.forEach((pb, j) => A.pos.forEach((pa, i) => {
        if ((B.l === 2 || B.l === 4) && i !== j) return;
        const hl = sel.l === B.l && sel.k === j;
        c.beginPath(); c.moveTo(pa[0] + A.sz / 2, pa[1]); c.lineTo(pb[0] - B.sz / 2 - (B.l === 5 ? 4 : 0), pb[1]);
        stroke(c, hl ? 'rgba(255,203,87,.65)' : 'rgba(120,145,200,.09)', hl ? 1.4 : 1);
      }));
    }
    const labels = [t('cxIn'), 'conv1 + ReLU', 'max-pool', 'conv2 + ReLU', 'max-pool', 'dense + softmax'];
    cols.forEach((col) => {
      txt(c, labels[col.l], col.x, 16, '#8ea0c2', 10.5, 'center', 800);
      if (col.l === 5) {
        const p = f.probs, best = p.indexOf(Math.max(...p));
        col.pos.forEach(([x, y], j) => {
          const hl = sel.l === 5 && sel.k === j, bw = w * 0.1;
          txt(c, String(j), x - 8, y + 4, j === best ? C.YEL : '#aab8d2', 12, 'right', 800);
          rrect(c, x, y - 7, bw, 14, 4); c.fillStyle = '#16223a'; c.fill();
          rrect(c, x, y - 7, Math.max(2, bw * p[j]), 14, 4); c.fillStyle = j === best ? C.YEL : rgba(hex(C.TEAL), 0.75); c.fill();
          txt(c, (p[j] * 100).toFixed(1) + '%', x + bw + 6, y + 4, j === best ? '#fff' : '#8ea0c2', 10.5, 'left', 700);
          if (hl) { c.strokeStyle = C.YEL; c.lineWidth = 1.5; c.strokeRect(x - 20, y - 10, bw + 64, 20); }
        });
        return;
      }
      const arr = f[col.key], S = col.S, per = S * S;
      let s = 1e-9; for (const v of arr) if (v > s) s = v;
      col.pos.forEach(([x, y], j) => {
        const sub = col.l === 0 ? arr : arr.subarray(j * per, (j + 1) * per);
        cells(c, x - col.sz / 2, y - col.sz / 2, col.sz, col.sz, sub, S, S, col.l === 0 ? GRAY : (v) => MAGMA(v / s));
        const hl = sel.l === col.l && sel.k === j;
        c.strokeStyle = hl ? C.YEL : '#2c3b58'; c.lineWidth = hl ? 2.5 : 1; c.strokeRect(x - col.sz / 2, y - col.sz / 2, col.sz, col.sz);
      });
    });
    txt(c, t('cxClick'), w - 8, h - 6, '#6c7c9a', 10, 'right', 600);
  });
  pointer($('cnNet'), {
    down: (x, y) => {
      const r = $('cnNet').getBoundingClientRect(), cols = cxCols(r.width, r.height);
      for (const col of cols) for (let j = 0; j < col.pos.length; j++) {
        const [px, py] = col.pos[j];
        const hit = col.l === 5 ? x > px - 24 && x < px + r.width * 0.1 + 50 && Math.abs(y - py) < 11 : Math.abs(x - px) <= col.sz / 2 + 3 && Math.abs(y - py) <= col.sz / 2 + 3;
        if (hit && col.l > 0) { CX.sel = { l: col.l, k: j }; CX.hovPos = null; cnNetV.dirty = cnDetV.dirty = true; cxEq(); return; }
      }
    },
  });
  // detail view
  function cxDetGeo(w, h) { return { T: 28, B: 14 }; }
  const cnDetV = view($('cnDetail'), () => {
    const { c, w, h } = prep($('cnDetail')), f = CX.f; if (!f) return;
    const net = CX.net, { l, k } = CX.sel, T = 50, B = 16, H = h - T - B;
    const lbl = (s, x, y) => txt(c, s, x, y, '#aab8d2', 11, 'center', 700);
    const opTxt = (s, x, y) => txt(c, s, x, y, '#9fb0d0', 20, 'center', 800);
    CX.detHit = null;
    if (l === 1 || l === 3) {
      const isC1 = l === 1, Sin = isC1 ? 28 : 13, Sout = isC1 ? 26 : 11, nIn = isC1 ? 1 : net.C1;
      const pre = (isC1 ? f.c1 : f.c2).subarray(k * Sout * Sout, (k + 1) * Sout * Sout), post = (isC1 ? f.r1 : f.r2).subarray(k * Sout * Sout, (k + 1) * Sout * Sout);
      const npos = Sout * Sout, pos = CX.hovPos != null ? CX.hovPos : Math.floor(CX.animPos) % npos, pi = Math.floor(pos / Sout), pj = pos % Sout;
      const bigS = Math.min(H, w * 0.2), x0 = 14;
      // inputs (one or six) with kernels
      let inX = x0, kX;
      if (isC1) {
        cells(c, inX, T, bigS, bigS, f.x, 28, 28, GRAY); lbl(t('cxIn'), inX + bigS / 2, T - 8);
        const cs = bigS / 28; c.strokeStyle = C.YEL; c.lineWidth = 2; c.strokeRect(inX + pj * cs, T + pi * cs, 3 * cs, 3 * cs);
        kX = inX + bigS + 26; opTxt('⊛', kX - 13, T + bigS / 2 + 6);
        const ks = Math.min(108, bigS * 0.6), kw = net.w1.subarray(k * 9, k * 9 + 9), kS = maxAbs(kw);
        cells(c, kX, T + (bigS - ks) / 2, ks, ks, kw, 3, 3, signedOf(kS));
        for (let q = 0; q < 9; q++) txt(c, num(kw[q], 2), kX + ((q % 3) + 0.5) * ks / 3, T + (bigS - ks) / 2 + (Math.floor(q / 3) + 0.5) * ks / 3 + 4, '#fff', ks > 90 ? 10.5 : 9, 'center', 700);
        lbl(t('cxKernel'), kX + ks / 2, T + (bigS - ks) / 2 - 8);
        inX = kX + ks + 30;
      } else {
        const rows = nIn, rs = Math.min(H / rows - 4, 44), s = maxAbs(f.p1);
        for (let i = 0; i < rows; i++) {
          const y = T + i * (rs + 4);
          cells(c, x0, y, rs, rs, f.p1.subarray(i * 169, (i + 1) * 169), 13, 13, (v) => MAGMA(v / s));
          const cs = rs / 13; c.strokeStyle = C.YEL; c.lineWidth = 1.5; c.strokeRect(x0 + pj * cs, y + pi * cs, 3 * cs, 3 * cs);
          opTxt('⊛', x0 + rs + 12, y + rs / 2 + 6);
          const kw = net.w2.subarray((k * nIn + i) * 9, (k * nIn + i) * 9 + 9);
          cells(c, x0 + rs + 24, y + rs * 0.15, rs * 0.7, rs * 0.7, kw, 3, 3, signedOf(maxAbs(net.w2)));
        }
        lbl(t('cxInputs6'), x0 + rs, T - 8);
        inX = x0 + rs * 1.8 + 50; opTxt('Σ', inX - 18, T + H / 2 + 6);
      }
      const ms = Math.min(H, (w - inX - 40) / 2.3), s1 = maxAbs(pre), s2 = Math.max(1e-9, ...post);
      cells(c, inX, T + (H - ms) / 2, ms, ms, pre, Sout, Sout, signedOf(s1)); lbl(`+ b = ${num(isC1 ? net.b1[k] : net.b2[k], 2)}`, inX + ms / 2, T + (H - ms) / 2 - 8);
      const cs2 = ms / Sout; c.strokeStyle = C.YEL; c.lineWidth = 2; c.strokeRect(inX + pj * cs2, T + (H - ms) / 2 + pi * cs2, cs2, cs2);
      opTxt('→', inX + ms + 17, T + H / 2 + 6); txt(c, 'ReLU', inX + ms + 17, T + H / 2 - 14, '#9fb0d0', 10, 'center', 700);
      const x2 = inX + ms + 34;
      cells(c, x2, T + (H - ms) / 2, ms, ms, post, Sout, Sout, (v) => MAGMA(v / s2)); lbl(t('cxMap', { k: k + 1 }), x2 + ms / 2, T + (H - ms) / 2 - 8);
      c.strokeStyle = C.YEL; c.strokeRect(x2 + pj * cs2, T + (H - ms) / 2 + pi * cs2, cs2, cs2);
      txt(c, `z[${pi},${pj}] = ${num(pre[pos], 3)}  →  ${num(post[pos], 3)}`, w - 10, h - 4, '#cfdaf3', 11, 'right', 700);
      CX.detHit = { x: inX, y: T + (H - ms) / 2, s: ms, n: Sout, x2 };
    } else if (l === 2 || l === 4) {
      const Sin = l === 2 ? 26 : 11, So = l === 2 ? 13 : 5, src = (l === 2 ? f.r1 : f.r2).subarray(k * Sin * Sin, (k + 1) * Sin * Sin), dst = (l === 2 ? f.p1 : f.p2).subarray(k * So * So, (k + 1) * So * So);
      const s = Math.max(1e-9, ...src), ms = Math.min(H, w * 0.32), x1 = w * 0.12, x2 = w * 0.58, pos = CX.hovPos != null ? CX.hovPos : Math.floor(CX.animPos) % (So * So), pi = Math.floor(pos / So), pj = pos % So;
      cells(c, x1, T + (H - ms) / 2, ms, ms, src, Sin, Sin, (v) => MAGMA(v / s)); lbl(t('cxReluMap'), x1 + ms / 2, T + (H - ms) / 2 - 8);
      cells(c, x2, T + (H - ms) / 2, ms, ms, dst, So, So, (v) => MAGMA(v / s)); lbl(t('cxPooled'), x2 + ms / 2, T + (H - ms) / 2 - 8);
      const c1 = ms / Sin, c2 = ms / So; c.strokeStyle = C.YEL; c.lineWidth = 2;
      c.strokeRect(x1 + 2 * pj * c1, T + (H - ms) / 2 + 2 * pi * c1, 2 * c1, 2 * c1); c.strokeRect(x2 + pj * c2, T + (H - ms) / 2 + pi * c2, c2, c2);
      opTxt('max', (x1 + ms + x2) / 2, T + H / 2 + 6);
      CX.detHit = { x: x2, y: T + (H - ms) / 2, s: ms, n: So };
    } else if (l === 5) {
      const D = net.P2 * net.P2, rows = 2, perRow = 6, cell = Math.min((w - 60) / perRow / 2.4, (H - 20) / rows / 1.3), s = Math.max(1e-9, ...f.p2), wS = maxAbs(net.wd.subarray(k * net.D, (k + 1) * net.D));
      const contrib = [];
      for (let m = 0; m < net.C2; m++) {
        let sum = 0; for (let q = 0; q < D; q++) sum += net.wd[k * net.D + m * D + q] * f.p2[m * D + q];
        contrib.push(sum);
        const r = Math.floor(m / perRow), cI = m % perRow, x = 14 + cI * cell * 2.4, y = T + 10 + r * (cell * 1.3 + 14);
        cells(c, x, y, cell, cell, f.p2.subarray(m * D, (m + 1) * D), 5, 5, (v) => MAGMA(v / s));
        cells(c, x + cell * 1.08, y, cell, cell, net.wd.subarray(k * net.D + m * D, k * net.D + (m + 1) * D), 5, 5, signedOf(wS));
        txt(c, (sum >= 0 ? '+' : '') + num(sum, 2), x + cell * 1.04, y + cell + 12, sum >= 0 ? C.WPOS : C.WNEG, 10.5, 'center', 800);
      }
      const total = contrib.reduce((a, b) => a + b, 0) + net.bd[k];
      txt(c, t('cxVotes', { d: k }), 14, T - 8, '#aab8d2', 11, 'left', 700);
      txt(c, `z${k} = Σ + b = ${num(total, 2)}  →  p = ${(f.probs[k] * 100).toFixed(1)}%`, w - 12, h - 6, '#cfdaf3', 12, 'right', 800);
    }
  });
  pointer($('cnDetail'), {
    hover: (x, y) => {
      const g = CX.detHit; if (!g) return;
      const tryAt = (gx) => { if (x >= gx && x < gx + g.s && y >= g.y && y < g.y + g.s) { const cs = g.s / g.n; CX.hovPos = Math.floor((y - g.y) / cs) * g.n + Math.floor((x - gx) / cs); cnDetV.dirty = true; return true; } return false; };
      if (!tryAt(g.x) && !(g.x2 && tryAt(g.x2))) { /* keep last */ }
    },
    leave: () => { CX.hovPos = null; },
  });
  function cxEq() {
    const { l, k } = CX.sel;
    $('cnDetLbl').textContent = { 1: t('cxL1', { k: k + 1 }), 2: t('cxL2', { k: k + 1 }), 3: t('cxL3', { k: k + 1 }), 4: t('cxL4', { k: k + 1 }), 5: t('cxL5', { k }) }[l];
    const tex = {
      1: `A^{(1)}_{${k + 1}}=\\mathrm{ReLU}\\big(X\\star K^{(1)}_{${k + 1}}+b_{${k + 1}}\\big)\\in\\mathbb R^{26\\times26}`,
      2: `P^{(1)}_{${k + 1}}[i,j]=\\max_{u,v\\in\\{0,1\\}}A^{(1)}_{${k + 1}}[2i+u,\\,2j+v]\\in\\mathbb R^{13\\times13}`,
      3: `A^{(2)}_{${k + 1}}=\\mathrm{ReLU}\\Big(\\textstyle\\sum_{c=1}^{6}P^{(1)}_{c}\\star K^{(2)}_{${k + 1},c}+b_{${k + 1}}\\Big)\\in\\mathbb R^{11\\times11}`,
      4: `P^{(2)}_{${k + 1}}=\\mathrm{maxpool}_{2\\times2}\\big(A^{(2)}_{${k + 1}}\\big)\\in\\mathbb R^{5\\times5}`,
      5: `z_{${k}}=\\textstyle\\sum_{c=1}^{12}\\langle W_{${k},c},P^{(2)}_c\\rangle+b_{${k}},\\quad p_{${k}}=\\frac{e^{z_{${k}}}}{\\sum_j e^{z_j}}`,
    }[l];
    renderTex($('cnEq'), tex);
  }
  const cnFiltV = view($('cnFilt'), () => {
    const { c, w, h } = prep($('cnFilt')), n = CX.net.C1, s = maxAbs(CX.net.w1), sz = Math.min(h - 22, (w - 10) / n - 8);
    for (let k = 0; k < n; k++) { const x = 5 + k * (sz + 8); cells(c, x, 6, sz, sz, CX.net.w1.subarray(k * 9, k * 9 + 9), 3, 3, signedOf(s)); txt(c, String(k + 1), x + sz / 2, sz + 20, '#8ea0c2', 10, 'center', 700); }
  });
  // start with a drawn "3"
  CX.strokes = TEMPLATES[3](() => 0.5).map((s) => s.map(([x, y]) => [0.22 + 0.56 * x, 0.14 + 0.72 * y]));
  padRender(); cxStats(); cxEq();
  window.__cnPred = () => { const p = CX.f.probs, k = p.indexOf(Math.max(...p)); return [k, +(p[k] * 100).toFixed(1)]; };
  refreshers.push(() => { cxStats(); cxEq(); playBtn($('cnTrain'), CX.run, 'cnTrainBtn'); });

  /* ============================================================= 7.1 RNN */
  const RN = { cell: 'rnn', w: 0.9, f: 0.97, T: 30 };
  seg('rnCell', RN.cell, (v) => { RN.cell = v; rnUpdate(); });
  slider('rnW', (v) => num(v, 2), (v) => { RN.w = v; rnUpdate(); });
  slider('rnF', (v) => num(v, 3), (v) => { RN.f = v; rnUpdate(); });
  slider('rnT', (v) => String(v), (v) => { RN.T = v; rnUpdate(); });
  function rnRun() {
    const r = NN.rng(4), T = RN.T, h = [], g = new Array(T).fill(1), xs = [];
    let prev = 0;
    for (let k = 0; k < T; k++) {
      const x = k === 0 ? 1 : NN.gauss(r) * 0.08; xs.push(x);
      let cur;
      if (RN.cell === 'rnn') cur = Math.tanh(RN.w * prev + 1.2 * x);
      else cur = RN.f * prev + (k === 0 ? 0.9 : (1 - RN.f) * Math.tanh(4 * x)); // input gate fully open only for the pulse
      h.push(cur); prev = cur;
    }
    // ∂h_T/∂h_t for t = T…1
    for (let k = T - 2; k >= 0; k--) {
      const loc = RN.cell === 'rnn' ? RN.w * (1 - h[k + 1] * h[k + 1]) : RN.f;
      g[k] = g[k + 1] * loc;
    }
    return { h, g, xs };
  }
  const rnV = view($('rnCanvas'), () => {
    const { c, w, h } = prep($('rnCanvas')), R = rnRun(), T = RN.T, L = 40, Rr = 12, cw = (w - L - Rr) / T, top = 50, bh = Math.min(42, cw * 0.9);
    txt(c, t('rnStates'), L, 18, '#aab8d2', 11, 'left', 800);
    for (let k = 0; k < T; k++) {
      const x = L + k * cw + cw / 2;
      if (k < T - 1) line(c, x + Math.min(cw, bh) / 2 - 2, top + bh / 2, x + cw - Math.min(cw, bh) / 2 + 2, top + bh / 2, 'rgba(140,160,200,.4)', 1.5);
      const sz = Math.min(cw - 3, bh);
      rrect(c, x - sz / 2, top, sz, bh, 6); c.fillStyle = rgba(SIGNED(0.5 + 0.5 * clamp(R.h[k], -1, 1)), 1); c.fill();
      if (cw > 26) txt(c, num(R.h[k], 2), x, top + bh / 2 + 4, '#e9f0ff', 9.5, 'center', 700);
      if (cw > 16 || k % 5 === 0) txt(c, String(k + 1), x, top - 6, '#6c7c9a', 9.5, 'center');
      if (k === 0) { arrow(c, x, top + bh + 26, x, top + bh + 4, C.YEL, 2, 7); txt(c, 'x₁ = 1', x + 6, top + bh + 30, C.YEL, 10.5, 'left', 700); }
    }
    // gradient bars (log scale)
    const g = R.g.map((v) => Math.log10(Math.max(1e-30, Math.abs(v))));
    const lo = Math.min(-4, Math.floor(Math.min(...g))), hi = Math.max(1, Math.ceil(Math.max(...g))), gy0 = top + bh + 64, gh = h - gy0 - 24;
    txt(c, t('rnGrads'), L, gy0 - 12, '#aab8d2', 11, 'left', 800);
    const Y = (v) => gy0 + gh - ((v - lo) / (hi - lo)) * gh;
    for (let k = lo; k <= hi; k += Math.max(1, Math.round((hi - lo) / 5))) { line(c, L, Y(k), w - Rr, Y(k), 'rgba(112,137,184,.13)', 1); txt(c, '1e' + k, L - 4, Y(k) + 4, '#6c7c9a', 9.5, 'right'); }
    line(c, L, Y(0), w - Rr, Y(0), 'rgba(255,255,255,.35)', 1, [4, 4]);
    g.forEach((v, k) => { const x = L + k * cw + 1.5, y = Y(v), y0 = Y(lo); c.fillStyle = v > 0.5 ? rgba(hex(C.RED), 0.9) : rgba(SEQ(0.3 + 0.6 * clamp((v - lo) / (0 - lo), 0, 1)), 0.95); c.fillRect(x, Math.min(y, y0), Math.max(1, cw - 3), Math.abs(y0 - y)); });
  });
  function rnUpdate() {
    $('rnWCtrl').style.display = RN.cell === 'rnn' ? '' : 'none';
    $('rnFCtrl').style.display = RN.cell === 'rnn' ? 'none' : '';
    const R = rnRun(), g1 = Math.abs(R.g[0]);
    readouts($('rnRo'), [['rnG1', U.sci(g1), g1 < 1e-3 || g1 > 1e3 ? 'warn' : 'ok'], ['rnHT', num(R.h[RN.T - 1], 3)], ['rnPerStep', RN.cell === 'rnn' ? '≈ w·tanh′' : 'f = ' + num(RN.f, 3)]]);
    rnV.dirty = true;
  }
  rnUpdate();
  refreshers.push(rnUpdate);

  /* ======================================================= 7.2 SELF-ATTENTION */
  const TOK = ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired'];
  const NT = TOK.length, deg = (d) => (d * Math.PI) / 180, pol = (a, m) => [m * Math.cos(deg(a)), m * Math.sin(deg(a))];
  function headInit() {
    // head 1: content — "it", "tired" and "was" look for the animal; others look mostly at themselves
    const kA = [200, 40, 290, 250, 210, 140, 320, 80, 300, 330, 60], kM = [0.7, 1.6, 0.8, 0.9, 0.6, 1.5, 0.7, 0.9, 0.6, 0.6, 1.0];
    const q1 = TOK.map((_, i) => pol(kA[i], 1.3));
    q1[7] = pol(42, 2.0); q1[10] = pol(38, 1.8); q1[8] = pol(60, 1.2); q1[3] = pol(130, 1.4);
    const h1 = { q: q1, k: TOK.map((_, i) => pol(kA[i], kM[i])) };
    // head 2: positional (rotary-like) — query of token i points where key of token i−1 sits
    const th = 360 / 14, h2 = { q: TOK.map((_, i) => pol((i - 1) * th, 1.9)), k: TOK.map((_, i) => pol(i * th, 1.5)) };
    return [h1, h2];
  }
  const AT = { heads: headInit(), head: 0, sel: 7, s: 1.6, causal: false, drag: -1 };
  $('atTokens').innerHTML = TOK.map((w, i) => `<button data-i="${i}" class="${i === AT.sel ? 'on' : ''}">${w}<i></i></button>`).join('');
  $('atTokens').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; AT.sel = +b.dataset.i; atUpdate(); });
  seg('atHead', '0', (v) => { AT.head = +v; atUpdate(); });
  slider('atS', (v) => num(v, 2), (v) => { AT.s = v; atUpdate(); });
  $('atCausal').addEventListener('change', (e) => { AT.causal = e.target.checked; atUpdate(); });
  function atMatrix() {
    const H = AT.heads[AT.head];
    return TOK.map((_, i) => {
      const sc = TOK.map((__, j) => (AT.causal && j > i ? -Infinity : (H.q[i][0] * H.k[j][0] + H.q[i][1] * H.k[j][1]) * AT.s));
      const m = Math.max(...sc.filter(isFinite)), e = sc.map((v) => (isFinite(v) ? Math.exp(v - m) : 0)), s = e.reduce((a, b) => a + b, 0);
      return e.map((v) => v / s);
    });
  }
  const atArcV = view($('atArcs'), () => {
    const { c, w, h } = prep($('atArcs')), A = atMatrix()[AT.sel], xs = TOK.map((_, i) => 30 + ((w - 60) * i) / (NT - 1)), base = h - 22;
    A.forEach((a, j) => {
      if (a < 0.01) return;
      const x1 = xs[AT.sel], x2 = xs[j], mid = (x1 + x2) / 2, hh = Math.min(base - 8, 16 + Math.abs(x2 - x1) * 0.35);
      c.beginPath(); c.moveTo(x1, base - 8); c.quadraticCurveTo(mid, base - 8 - hh * 1.6, x2, base - 8);
      stroke(c, rgba(hex(C.TEAL), Math.min(1, 0.25 + a)), 1 + a * 10);
    });
    TOK.forEach((tk, i) => txt(c, tk, xs[i], base + 12, i === AT.sel ? C.YEL : '#aab8d2', 11.5, 'center', i === AT.sel ? 800 : 600));
  });
  const atMatV = view($('atMat'), () => {
    const { c, w, h } = prep($('atMat')), M = atMatrix(), L = 62, T = 62, cs = Math.min((w - L - 8) / NT, (h - T - 8) / NT);
    M.forEach((row, i) => row.forEach((a, j) => { c.fillStyle = AT.causal && j > i ? '#0b1120' : rgba(SEQ(0.05 + 0.9 * Math.sqrt(a)), 1); c.fillRect(L + j * cs, T + i * cs, cs - 1, cs - 1); }));
    c.strokeStyle = C.YEL; c.lineWidth = 2; c.strokeRect(L - 1, T + AT.sel * cs - 1, NT * cs + 1, cs + 1);
    TOK.forEach((tk, i) => {
      txt(c, tk, L - 6, T + i * cs + cs / 2 + 4, i === AT.sel ? C.YEL : '#8ea0c2', 10, 'right', 600);
      c.save(); c.translate(L + i * cs + cs / 2 + 4, T - 6); c.rotate(-Math.PI / 3); txt(c, tk, 0, 0, '#8ea0c2', 10, 'left', 600); c.restore();
    });
  });
  const VR = 2.6;
  const atVecV = view($('atVec'), () => {
    const { c, w, h } = prep($('atVec')), H = AT.heads[AT.head], A = atMatrix()[AT.sel], s = Math.min(w, h) / (2 * VR), cx = w / 2, cy = h / 2;
    for (let r = 1; r <= 2; r++) ring(c, cx, cy, r * s, 'rgba(112,137,184,.15)', 1);
    line(c, 0, cy, w, cy, 'rgba(112,137,184,.2)', 1); line(c, cx, 0, cx, h, 'rgba(112,137,184,.2)', 1);
    H.k.forEach((k, j) => {
      const x = cx + k[0] * s, y = cy - k[1] * s, a = A[j];
      arrow(c, cx, cy, x, y, rgba(hex(C.TEAL), 0.25 + 0.75 * Math.min(1, a * 2)), 1.5 + a * 4, 8);
      dot(c, x, y, 5, AT.drag === j ? C.YEL : C.TEAL, '#050912');
      txt(c, `${TOK[j]} ${(a * 100).toFixed(0)}%`, x + 7, y - 6, '#cfdaf3', 10, 'left', 700);
    });
    const q = H.q[AT.sel];
    arrow(c, cx, cy, cx + q[0] * s, cy - q[1] * s, C.YEL, 3, 10);
    txt(c, `q(${TOK[AT.sel]})`, cx + q[0] * s + 8, cy - q[1] * s + 14, C.YEL, 11, 'left', 800);
  });
  pointer($('atVec'), {
    down: (x, y) => {
      const r = $('atVec').getBoundingClientRect(), s = Math.min(r.width, r.height) / (2 * VR), H = AT.heads[AT.head];
      let best = -1, bd = 14;
      H.k.forEach((k, j) => { const d = Math.hypot(r.width / 2 + k[0] * s - x, r.height / 2 - k[1] * s - y); if (d < bd) { bd = d; best = j; } });
      AT.drag = best; return best >= 0;
    },
    move: (x, y) => {
      if (AT.drag < 0) return;
      const r = $('atVec').getBoundingClientRect(), s = Math.min(r.width, r.height) / (2 * VR);
      AT.heads[AT.head].k[AT.drag] = [clamp((x - r.width / 2) / s, -VR, VR), clamp((r.height / 2 - y) / s, -VR, VR)];
      atUpdate();
    },
    up: () => { AT.drag = -1; atVecV.dirty = true; },
  });
  function atUpdate() {
    const M = atMatrix(), row = M[AT.sel], best = row.indexOf(Math.max(...row)), H = -row.reduce((s, a) => s + (a > 0 ? a * Math.log(a) : 0), 0);
    $('atTokens').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i === AT.sel); b.querySelector('i').style.opacity = i === AT.sel ? 0 : Math.min(1, row[i] * 2).toFixed(2); });
    readouts($('atRo'), [['atTop', `${TOK[best]} · ${(row[best] * 100).toFixed(0)}%`], ['entropy', num(H, 2) + ' nats'], ['atEff', num(Math.exp(H), 1)]]);
    atArcV.dirty = atMatV.dirty = atVecV.dirty = true;
  }
  atUpdate();
  refreshers.push(atUpdate);

  /* ================================================================ HERO */
  const HS = [4, 7, 7, 5, 3];
  const heroV = view($('heroCanvas'), () => {
    const { c, w, h } = prep($('heroCanvas')), tt = now(), xs = HS.map((_, l) => w * (0.52 + (0.44 * l) / (HS.length - 1)));
    const P = HS.map((n, l) => Array.from({ length: n }, (_, j) => [xs[l], h * 0.5 + (j - (n - 1) / 2) * Math.min(64, (h * 0.8) / n) + Math.sin(tt * 0.6 + l + j) * 3]));
    for (let l = 0; l < HS.length - 1; l++) P[l].forEach((a, i) => P[l + 1].forEach((b, j) => {
      const wgt = Math.sin(i * 1.7 + j * 2.3 + l * 0.9);
      line(c, a[0], a[1], b[0], b[1], wireColor(wgt, 0.08 + 0.1 * Math.abs(wgt)), 1);
      const ph = (tt * 0.45 + (i * 0.37 + j * 0.61 + l * 0.2)) % 1;
      if (Math.abs(wgt) > 0.55) dot(c, a[0] + (b[0] - a[0]) * ph, a[1] + (b[1] - a[1]) * ph, 1.8, wireColor(wgt, 0.55), null);
    }));
    P.forEach((col, l) => col.forEach(([x, y], j) => { const v = 0.5 + 0.5 * Math.sin(tt * 1.1 + l * 1.3 + j * 0.8); dot(c, x, y, 6, rgba(CLASS(v), 0.55), 'rgba(160,190,255,.25)'); }));
  });
  tickers.push(() => { if (heroV.visible) heroV.dirty = true; });
  window.NNDigits = { renderDigit };
  window.NNCnn = { CX };
})();
