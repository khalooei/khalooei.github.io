/* NN Lab — chapters 4–5: hidden-space warp, playground, universal approximation, softmax,
 * signal propagation in deep nets, regularisation.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, U = window.NNUI, { $, t, num, readouts, renderTex, prep, txt, line, ring, dot, rrect, stroke, heat, rgba, hex, C, CLASS, CLASS_SOFT, SEQ, wireColor, view, tickers, refreshers, seg, slider, playBtn, pointer, plot, near, data2d } = U;
  const clamp = NN.clamp, ACT = NN.ACT;
  const now = () => performance.now() / 1000;
  const sq = (x, y, w, h, R = 1.2) => [((x + R) / (2 * R)) * w, ((R - y) / (2 * R)) * h];

  /* ===================================================== 4.1 HIDDEN-SPACE WARP */
  const WP = { ds: 'xor', t: 2, run: false, anim: false, a0: 0, net: null, X: [], Y: [], epochs: 0 };
  function wpInit() {
    const D = WP.ds === 'xor' ? xorClusters() : data2d(WP.ds, 200, 0.05, 21);
    WP.X = D.X; WP.Y = D.Y;
    WP.net = new NN.MLP([2, 2, 1], { act: 'tanh', out: 'sigmoid', seed: { xor: 2, moons: 2, bands: 5 }[WP.ds], init: 'xavier', initScale: 1.2 });
    WP.epochs = 0; wpDirty();
  }
  const wpT = slider('wpT', (v) => (v < 1 ? t('mLin') : v < 2 ? t('mTanh') : t('mDone')) + ` (${num(v, 2)})`, (v) => { WP.t = v; wpDirty(); });
  seg('wpData', WP.ds, (v) => { WP.ds = v; wpInit(); });
  $('wpRun').addEventListener('click', () => { WP.run = !WP.run; playBtn($('wpRun'), WP.run); });
  $('wpAnim').addEventListener('click', () => { WP.anim = true; WP.a0 = now(); });
  $('wpReset').addEventListener('click', () => { WP.run = false; playBtn($('wpRun'), false); wpInit(); });
  function xorClusters() {
    const r = NN.rng(21), X = [], Y = [];
    for (let i = 0; i < 200; i++) { const sx = i % 2 ? 1 : -1, sy = (i >> 1) % 2 ? 1 : -1; X.push([sx * 0.6 + NN.gauss(r) * 0.16, sy * 0.6 + NN.gauss(r) * 0.16]); Y.push(sx * sy > 0 ? 1 : 0); }
    return { X, Y };
  }
  function wpMap(x, y, tt) {
    const W = WP.net.W[0], b = WP.net.b[0];
    const l = [W[0] * x + W[1] * y + b[0], W[2] * x + W[3] * y + b[1]];
    if (tt <= 1) return [x + (l[0] - x) * tt, y + (l[1] - y) * tt];
    const s = tt - 1;
    return [l[0] + (Math.tanh(l[0]) - l[0]) * s, l[1] + (Math.tanh(l[1]) - l[1]) * s];
  }
  const wpInV = view($('wpIn'), () => {
    const { c, w, h } = prep($('wpIn'));
    heat(c, 0, 0, w, h, 60, 60, (u, v) => CLASS_SOFT(WP.net.predict([u * 2.4 - 1.2, 1.2 - v * 2.4])[0]));
    for (let k = -6; k <= 6; k++) {
      const g = k / 5;
      let p = sq(g, -1.2, w, h), q = sq(g, 1.2, w, h); line(c, p[0], p[1], q[0], q[1], 'rgba(255,255,255,.12)', 1);
      p = sq(-1.2, g, w, h); q = sq(1.2, g, w, h); line(c, p[0], p[1], q[0], q[1], 'rgba(255,255,255,.12)', 1);
    }
    WP.X.forEach((x, i) => { const p = sq(x[0], x[1], w, h); dot(c, p[0], p[1], 3.6, WP.Y[i] ? C.CYAN : C.PINK); });
  });
  const wpHidV = view($('wpHid'), () => {
    const { c, w, h } = prep($('wpHid')), tt = WP.t;
    const lines = [];
    for (let k = -6; k <= 6; k++) {
      const g = k / 5, A = [], B = [];
      for (let s = 0; s <= 40; s++) { const u = -1.2 + (2.4 * s) / 40; A.push(wpMap(g, u, tt)); B.push(wpMap(u, g, tt)); }
      lines.push(A, B);
    }
    const pts = WP.X.map((x) => wpMap(x[0], x[1], tt));
    let R = 1.2; pts.forEach((p) => { R = Math.max(R, Math.abs(p[0]) * 1.1, Math.abs(p[1]) * 1.1); });
    R = Math.min(R, 12);
    if (tt >= 1.999) {
      const V = WP.net.W[1], cb = WP.net.b[1][0];
      heat(c, 0, 0, w, h, 50, 50, (u, v) => { const h1 = u * 2 * R - R, h2 = R - v * 2 * R; return CLASS_SOFT(NN.sig(V[0] * h1 + V[1] * h2 + cb)); });
    }
    lines.forEach((L) => { c.beginPath(); L.forEach((p, i) => { const q = sq(p[0], p[1], w, h, R); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); stroke(c, 'rgba(160,190,255,.22)', 1); });
    if (tt > 1) { const a = sq(-1, -1, w, h, R), b = sq(1, 1, w, h, R); c.strokeStyle = rgba(hex(C.YEL), Math.min(1, tt - 1) * 0.6); c.setLineDash([4, 4]); c.strokeRect(a[0], b[1], b[0] - a[0], a[1] - b[1]); c.setLineDash([]); }
    pts.forEach((p, i) => { const q = sq(p[0], p[1], w, h, R); dot(c, q[0], q[1], 3.6, WP.Y[i] ? C.CYAN : C.PINK); });
    if (tt >= 1.999) {
      const V = WP.net.W[1], cb = WP.net.b[1][0], n2 = V[0] * V[0] + V[1] * V[1];
      if (n2 > 1e-9) { const p0 = [(-cb * V[0]) / n2, (-cb * V[1]) / n2], d = [-V[1], V[0]]; const A = sq(p0[0] - d[0] * 20, p0[1] - d[1] * 20, w, h, R), B = sq(p0[0] + d[0] * 20, p0[1] + d[1] * 20, w, h, R); line(c, A[0], A[1], B[0], B[1], '#ffffff', 2.2, [7, 5]); }
      txt(c, t('wpLine'), 10, h - 10, '#dfe8ff', 10.5, 'left', 700);
    }
    txt(c, 'h₁', w - 10, h / 2 - 6, '#8ea0c2', 11, 'right', 700); txt(c, 'h₂', w / 2 + 6, 14, '#8ea0c2', 11, 'left', 700);
  });
  function wpDirty() {
    wpInV.dirty = wpHidV.dirty = true;
    $('wpHidLbl').textContent = WP.t < 1 ? t('wpHid0') : WP.t < 1.999 ? t('wpHid1') : t('wpHid2');
    let acc = 0; WP.X.forEach((x, i) => { if ((WP.net.predict(x)[0] > 0.5 ? 1 : 0) === WP.Y[i]) acc++; });
    readouts($('wpRo'), [['epochs', String(WP.epochs)], ['lossLbl', num(WP.net.loss(WP.X, WP.Y), 4)], ['accLbl', U.pct(acc / WP.X.length), acc / WP.X.length > 0.97 ? 'ok' : '']]);
  }
  tickers.push(() => {
    if (WP.anim) { const e = (now() - WP.a0) / 3.2; WP.t = Math.min(2, e * 2); wpT.set(WP.t); if (e >= 1) WP.anim = false; wpDirty(); }
    if (WP.run && near($('simWarp'))) {
      for (let k = 0; k < 6; k++) { WP.net.epoch(WP.X, WP.Y, { lr: 0.03, opt: 'adam', batch: 50, rng: NN.rng(WP.epochs + 1) }); WP.epochs++; }
      wpDirty();
    }
  });
  wpInit();
  refreshers.push(() => { wpT.show(); wpDirty(); playBtn($('wpRun'), WP.run); });

  /* ======================================================= 4.2 PLAYGROUND */
  const FEATS = [
    ['x1', 'x₁', (x, y) => x], ['x2', 'x₂', (x, y) => y], ['x1sq', 'x₁²', (x) => x * x], ['x2sq', 'x₂²', (x, y) => y * y],
    ['x1x2', 'x₁x₂', (x, y) => x * y], ['sin1', 'sin(πx₁)', (x) => Math.sin(Math.PI * x)], ['sin2', 'sin(πx₂)', (x, y) => Math.sin(Math.PI * y)],
  ];
  const PG = { ds: 'circle', noise: 0.1, ratio: 0.5, feats: { x1: true, x2: true }, layers: [4, 4], act: 'tanh', opt: 'adam', lr: 0.02, batch: 8, l2: 0, drop: 0, run: false, epoch: 0, hist: [], histT: [], hover: null, seed: 1, mapsDirty: true };
  const GN = 26, ON = 56;
  function pgFeat(x, y) { return FEATS.filter(([k]) => PG.feats[k]).map(([, , f]) => f(x, y)); }
  function pgData() {
    const D = data2d(PG.ds, 400, PG.noise, 100 + PG.seed);
    const nTr = Math.round(D.X.length * PG.ratio);
    PG.raw = D;
    PG.trX = D.X.slice(0, nTr); PG.trY = D.Y.slice(0, nTr); PG.teX = D.X.slice(nTr); PG.teY = D.Y.slice(nTr);
    pgFeatsData();
  }
  function pgFeatsData() { PG.trF = PG.trX.map((p) => pgFeat(p[0], p[1])); PG.teF = PG.teX.map((p) => pgFeat(p[0], p[1])); }
  function pgNet() {
    const nf = Math.max(1, FEATS.filter(([k]) => PG.feats[k]).length);
    PG.net = new NN.MLP([nf, ...PG.layers, 1], { act: PG.act, out: 'sigmoid', seed: 7 + PG.seed, init: PG.act === 'relu' || PG.act === 'leaky' || PG.act === 'gelu' ? 'he' : 'xavier' });
    PG.epoch = 0; PG.hist = []; PG.histT = [];
    pgRecord(); pgDirty(true);
  }
  function pgRecord() { PG.hist.push(PG.net.loss(PG.trF, PG.trY)); PG.histT.push(PG.net.loss(PG.teF, PG.teY)); if (PG.hist.length > 500) { PG.hist.shift(); PG.histT.shift(); } }
  // feature chips
  function pgFeatsUI() {
    $('plFeats').innerHTML = `<span class="lbl">${t('features')}</span>` + FEATS.map(([k, lbl]) => `<button data-k="${k}" class="${PG.feats[k] ? 'on' : ''}">${lbl}</button>`).join('');
  }
  $('plFeats').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k, on = !PG.feats[k];
    if (!on && FEATS.filter(([q]) => PG.feats[q]).length <= 1) return;
    PG.feats[k] = on; pgFeatsUI(); pgFeatsData(); pgNet();
  });
  function pgLayersUI() {
    $('plLayers').innerHTML = `<span class="lbl">${t('hiddenLayers')}</span><button data-a="rmL">−</button><button data-a="addL">+</button>` +
      PG.layers.map((n, l) => `<span class="pl-layer">${t('layerShort')}${l + 1}: ${n}<button data-a="rmN" data-l="${l}">−</button><button data-a="addN" data-l="${l}">+</button></span>`).join('');
    $('plBadge').textContent = [FEATS.filter(([k]) => PG.feats[k]).length, ...PG.layers, 1].join(' → ');
  }
  $('plLayers').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, l = +b.dataset.l;
    if (a === 'addL' && PG.layers.length < 6) PG.layers.push(PG.layers.length ? PG.layers[PG.layers.length - 1] : 4);
    if (a === 'rmL' && PG.layers.length > 0) PG.layers.pop();
    if (a === 'addN' && PG.layers[l] < 8) PG.layers[l]++;
    if (a === 'rmN' && PG.layers[l] > 1) PG.layers[l]--;
    pgLayersUI(); pgNet();
  });
  seg('plData', PG.ds, (v) => { PG.ds = v; pgData(); pgNet(); });
  slider('plNoise', (v) => num(v, 2), (v) => { PG.noise = v; pgData(); pgRecordReset(); });
  slider('plRatio', (v) => Math.round(v * 100) + '%', (v) => { PG.ratio = v; pgData(); pgRecordReset(); });
  function pgRecordReset() { PG.hist = []; PG.histT = []; pgRecord(); pgDirty(true); }
  $('plAct').addEventListener('change', (e) => { PG.act = e.target.value; pgNet(); });
  $('plOpt').addEventListener('change', (e) => { PG.opt = e.target.value; PG.net.optState = null; });
  slider('plLr', (v) => { const x = Math.pow(10, v); return x < 0.01 ? x.toExponential(0) : num(x, 3); }, (v) => { PG.lr = Math.pow(10, v); });
  PG.lr = Math.pow(10, +$('plLr').value);
  slider('plBatch', (v) => String(Math.pow(2, v)), (v) => { PG.batch = Math.pow(2, v); });
  PG.batch = Math.pow(2, +$('plBatch').value);
  slider('plL2', (v) => (v <= -4.95 ? '0' : Math.pow(10, v).toExponential(0)), (v) => { PG.l2 = v <= -4.95 ? 0 : Math.pow(10, v); });
  slider('plDrop', (v) => num(v, 2), (v) => { PG.drop = v; });
  $('plRun').addEventListener('click', () => { PG.run = !PG.run; playBtn($('plRun'), PG.run); });
  $('plStep').addEventListener('click', () => { pgEpoch(); pgDirty(true); });
  $('plReset').addEventListener('click', () => { PG.run = false; playBtn($('plRun'), false); PG.seed++; pgNet(); });
  $('plRegen').addEventListener('click', () => { PG.seed++; pgData(); pgRecordReset(); });
  $('plShowTest').addEventListener('change', () => { plOutV.dirty = true; });
  $('plDisc').addEventListener('change', () => { plOutV.dirty = true; });
  function pgEpoch() {
    PG.net.epoch(PG.trF, PG.trY, { lr: PG.lr, opt: PG.opt, batch: PG.batch, l2: PG.l2, dropout: PG.drop, rng: NN.rng(PG.epoch * 7 + 3), clip: 5 });
    PG.epoch++; pgRecord();
  }
  // neuron maps on a GN×GN grid (all layers in one sweep)
  function pgMaps() {
    if (!PG.mapsDirty) return PG.maps;
    const net = PG.net, S = net.sizes, maps = S.map((n) => Array.from({ length: n }, () => new Float32Array(GN * GN))), out = new Float32Array(ON * ON);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -1.2 + (2.4 * (i + 0.5)) / GN, y = 1.2 - (2.4 * (j + 0.5)) / GN, fw = net.forward(pgFeat(x, y));
      for (let l = 0; l < S.length; l++) for (let k = 0; k < S[l]; k++) maps[l][k][j * GN + i] = fw.a[l][k];
    }
    for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) out[j * ON + i] = net.predict(pgFeat(-1.2 + (2.4 * (i + 0.5)) / ON, 1.2 - (2.4 * (j + 0.5)) / ON))[0];
    PG.maps = { maps, out }; PG.mapsDirty = false;
    return PG.maps;
  }
  const normMap = (m) => { let s = 1e-9; for (const v of m) if (Math.abs(v) > s) s = Math.abs(v); return s; };
  function pgLayout(w, h) {
    const S = PG.net.sizes, nCol = S.length, maxN = Math.max(...S);
    const sz = Math.max(18, Math.min(50, (h - 30) / maxN - 10)), gap = sz + 10;
    const xs = S.map((_, l) => 20 + sz / 2 + ((w - 40 - sz) * l) / Math.max(1, nCol - 1));
    return { sz, pos: S.map((n, l) => Array.from({ length: n }, (_, j) => [xs[l], h / 2 + 6 + (j - (n - 1) / 2) * gap])) };
  }
  const plNetV = view($('plNet'), () => {
    const { c, w, h } = prep($('plNet')), net = PG.net, { maps } = pgMaps(), { sz, pos } = pgLayout(w, h);
    for (let l = 0; l < net.W.length; l++) {
      const nin = net.sizes[l];
      for (let j = 0; j < net.sizes[l + 1]; j++) for (let i = 0; i < nin; i++) {
        const A = pos[l][i], B = pos[l + 1][j], wv = net.W[l][j * nin + i];
        const hl = PG.hover && PG.hover.type === 'w' && PG.hover.l === l && PG.hover.j === j && PG.hover.i === i;
        c.beginPath(); c.moveTo(A[0] + sz / 2, A[1]); c.bezierCurveTo((A[0] + B[0]) / 2, A[1], (A[0] + B[0]) / 2, B[1], B[0] - sz / 2, B[1]);
        stroke(c, hl ? C.YEL : wireColor(wv, Math.min(0.9, 0.15 + Math.abs(wv) * 0.35)), hl ? 3 : Math.min(6, 0.4 + Math.abs(wv) * 1.4));
      }
    }
    const names = FEATS.filter(([k]) => PG.feats[k]).map(([, lbl]) => lbl);
    pos.forEach((col, l) => col.forEach(([x, y], j) => {
      const m = maps[l][j], s = l === pos.length - 1 ? 1 : normMap(m);
      const fn = l === pos.length - 1 ? (v) => CLASS(v) : (v) => CLASS(0.5 + 0.5 * v / s);
      U.cells(c, x - sz / 2, y - sz / 2, sz, sz, m, GN, GN, fn);
      const hl = PG.hover && PG.hover.type === 'n' && PG.hover.l === l && PG.hover.j === j;
      c.strokeStyle = hl ? C.YEL : '#2f4063'; c.lineWidth = hl ? 2.5 : 1; c.strokeRect(x - sz / 2, y - sz / 2, sz, sz);
      if (l === 0) txt(c, names[j] || '', x - sz / 2 - 4, y + 4, '#aab8d2', 10.5, 'right', 700);
    }));
    pos.forEach((col, l) => txt(c, l === 0 ? t('inputLbl') : l === pos.length - 1 ? t('outputLbl') : `${t('layerShort')}${l}`, col[0][0], 14, '#7f92b6', 10.5, 'center', 800));
    if (PG.hover && PG.hover.type === 'w') {
      const { l, j, i, x, y } = PG.hover, wv = net.W[l][j * net.sizes[l] + i], s = `w = ${num(wv, 3)}`;
      c.font = `700 11px ${U.fontFamily()}`; const tw = c.measureText(s).width + 14;
      rrect(c, Math.min(w - tw - 4, x + 10), y - 26, tw, 20, 6); c.fillStyle = '#0b1324f0'; c.fill(); stroke(c, '#3a4d74', 1);
      txt(c, s, Math.min(w - tw - 4, x + 10) + 7, y - 12, wireColor(wv), 11, 'left', 700);
    }
  });
  function pgHit(x, y) {
    const r = $('plNet').getBoundingClientRect(), { sz, pos } = pgLayout(r.width, r.height), net = PG.net;
    for (let l = 0; l < pos.length; l++) for (let j = 0; j < pos[l].length; j++) { const [px, py] = pos[l][j]; if (Math.abs(x - px) <= sz / 2 + 2 && Math.abs(y - py) <= sz / 2 + 2) return { type: 'n', l, j }; }
    let best = null, bd = 6;
    for (let l = 0; l < net.W.length; l++) for (let j = 0; j < net.sizes[l + 1]; j++) for (let i = 0; i < net.sizes[l]; i++) {
      const A = pos[l][i], B = pos[l + 1][j];
      for (let s = 0; s <= 16; s++) {
        const u = s / 16, mx = (A[0] + B[0]) / 2, bx = (1 - u) ** 3 * (A[0] + sz / 2) + 3 * (1 - u) ** 2 * u * mx + 3 * (1 - u) * u * u * mx + u ** 3 * (B[0] - sz / 2);
        const by = (1 - u) ** 3 * A[1] + 3 * (1 - u) ** 2 * u * A[1] + 3 * (1 - u) * u * u * B[1] + u ** 3 * B[1];
        const d = Math.hypot(x - bx, y - by);
        if (d < bd) { bd = d; best = { type: 'w', l, j, i, x, y }; }
      }
    }
    return best;
  }
  pointer($('plNet'), {
    hover: (x, y) => { PG.hover = pgHit(x, y); plNetV.dirty = plOutV.dirty = true; },
    leave: () => { PG.hover = null; plNetV.dirty = plOutV.dirty = true; },
  });
  const plOutV = view($('plOut'), () => {
    const { c, w, h } = prep($('plOut')), { maps, out } = pgMaps(), disc = $('plDisc').checked, hv = PG.hover && PG.hover.type === 'n' ? PG.hover : null;
    if (hv && hv.l < PG.net.sizes.length - 1) {
      const m = maps[hv.l][hv.j], s = normMap(m);
      U.cells(c, 0, 0, w, h, m, GN, GN, (v) => CLASS_SOFT(0.5 + 0.5 * v / s));
      $('plOutLbl').textContent = hv.l === 0 ? t('featMap') : t('neuronMap', { l: hv.l, j: hv.j + 1 });
    } else {
      heat(c, 0, 0, w, h, ON, ON, (u, v, i, j) => { const p = out[j * ON + i]; return CLASS_SOFT(disc ? (p > 0.5 ? 1 : 0) : p); });
      $('plOutLbl').textContent = t('outMap');
    }
    PG.trX.forEach((p, i) => { const q = sq(p[0], p[1], w, h); dot(c, q[0], q[1], 3.4, PG.trY[i] ? C.CYAN : C.PINK, '#ffffffaa'); });
    if ($('plShowTest').checked) PG.teX.forEach((p, i) => { const q = sq(p[0], p[1], w, h); ring(c, q[0], q[1], 3.6, PG.teY[i] ? C.CYAN : C.PINK, 1.6); });
  });
  const plCurveV = view($('plCurve'), () => plot($('plCurve'), { series: [{ data: PG.hist, color: C.YEL }, { data: PG.histT, color: C.TEAL, dash: [5, 4] }], yMin: 0, L: 40 }));
  function pgAcc(F, Y) { let a = 0; F.forEach((f, i) => { if ((PG.net.predict(f)[0] > 0.5 ? 1 : 0) === Y[i]) a++; }); return F.length ? a / F.length : NaN; }
  function pgDirty(stats) {
    PG.mapsDirty = true; plNetV.dirty = plOutV.dirty = plCurveV.dirty = true;
    if (stats) {
      const nP = PG.net.W.reduce((s, w) => s + w.length, 0) + PG.net.b.reduce((s, b) => s + b.length, 0);
      const tr = PG.hist[PG.hist.length - 1], te = PG.histT[PG.histT.length - 1];
      readouts($('plRo'), [['epochs', String(PG.epoch)], ['paramsLbl', String(nP)], ['trainLoss', num(tr, 3)], ['testLoss', num(te, 3), te > tr * 1.6 && te > 0.15 ? 'warn' : ''], ['trainAcc', U.pct(pgAcc(PG.trF, PG.trY))], ['testAcc', U.pct(pgAcc(PG.teF, PG.teY))]]);
    }
  }
  let pgFrame = 0;
  tickers.push(() => {
    if (!PG.run || !near($('simPlay'))) return;
    pgEpoch(); pgFrame++;
    pgDirty(pgFrame % 3 === 0);
  });
  pgData(); pgFeatsUI(); pgLayersUI(); pgNet();
  refreshers.push(() => { pgFeatsUI(); pgLayersUI(); pgDirty(true); playBtn($('plRun'), PG.run); });

  /* ================================================= 4.3 UNIVERSAL APPROXIMATION */
  const TGT = {
    sine: (x) => 0.8 * Math.sin(1.5 * Math.PI * x),
    step: (x) => (x > 0.1 ? 0.65 : -0.5),
    bump: (x) => 0.9 * Math.exp(-(((x + 0.45) / 0.12) ** 2)) + 0.6 * Math.exp(-(((x - 0.4) / 0.2) ** 2)) - 0.3,
    abs: (x) => Math.abs(x) * Math.cos(6 * x) * 1.2,
    saw: (x) => ((((x * 2.5 + 1) % 1) + 1) % 1) * 1.3 - 0.65,
  };
  const UA = { tgt: 'sine', act: 'relu', N: 8, parts: true, run: false, steps: 0, net: null, X: [], Y: [] };
  function uaInit() {
    UA.X = []; UA.Y = [];
    for (let i = 0; i < 200; i++) { const x = -1 + (2 * i) / 199; UA.X.push([x]); UA.Y.push(TGT[UA.tgt](x)); }
    const net = new NN.MLP([1, UA.N, 1], { act: UA.act, out: 'linear', seed: 13 });
    const r = NN.rng(17 + UA.N);
    for (let k = 0; k < UA.N; k++) {
      const wk = (r() < 0.5 ? -1 : 1) * (1.5 + r() * 3), ck = -0.95 + (1.9 * (k + r() * 0.8)) / UA.N;
      net.W[0][k] = wk; net.b[0][k] = -wk * ck; net.W[1][k] = (NN.gauss(r) * 0.6) / Math.sqrt(UA.N);
    }
    UA.net = net; UA.steps = 0; uaDirty();
  }
  seg('uaTarget', UA.tgt, (v) => { UA.tgt = v; uaInit(); });
  seg('uaAct', UA.act, (v) => { UA.act = v; uaInit(); });
  slider('uaN', (v) => String(v), (v) => { UA.N = v; uaInit(); });
  $('uaParts').addEventListener('change', (e) => { UA.parts = e.target.checked; uaV.dirty = true; });
  $('uaRun').addEventListener('click', () => { UA.run = !UA.run; playBtn($('uaRun'), UA.run); });
  $('uaReset').addEventListener('click', () => { UA.run = false; playBtn($('uaRun'), false); uaInit(); });
  const uaV = view($('uaPlot'), () => {
    const { c, w, h } = prep($('uaPlot')), L = 36, R = 12, T = 14, B = 22, pw = w - L - R, ph = h - T - B, Y0 = -1.4, Y1 = 1.4;
    const X = (x) => L + ((x + 1) / 2) * pw, Y = (y) => T + ph - ((y - Y0) / (Y1 - Y0)) * ph;
    U.grid(c, L, T, pw, ph, 4, 8);
    line(c, L, Y(0), L + pw, Y(0), 'rgba(200,215,240,.3)', 1);
    const net = UA.net, A = ACT[UA.act];
    const curve = (f, col, wd, dash) => { c.beginPath(); for (let i = 0; i <= 300; i++) { const x = -1 + (2 * i) / 300, y = clamp(f(x), Y0 - 1, Y1 + 1); i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)); } stroke(c, col, wd, 0, dash); };
    c.save(); c.beginPath(); c.rect(L, T, pw, ph); c.clip();
    if (UA.parts) for (let k = 0; k < UA.N; k++) {
      const wk = net.W[0][k], bk = net.b[0][k], vk = net.W[1][k];
      curve((x) => vk * A.f(wk * x + bk), rgba(U.hex([C.CYAN, C.PINK, C.VIO, C.TEAL, C.ORANGE, C.BLUE][k % 6]), 0.4), 1.2);
    }
    curve(TGT[UA.tgt], 'rgba(220,230,250,.55)', 5);
    curve((x) => net.predict([x])[0], C.YEL, 2.6);
    c.restore();
    if (UA.act === 'relu') for (let k = 0; k < UA.N; k++) { const xk = -net.b[0][k] / net.W[0][k]; if (xk > -1 && xk < 1) line(c, X(xk), T + ph, X(xk), T + ph - 7, C.YEL, 2); }
    txt(c, t('uaLegend'), L + 6, T + 12, '#aab8d2', 10.5, 'left', 600);
  });
  function uaDirty() { uaV.dirty = true; readouts($('uaRo'), [['mseLbl', U.sci(UA.net.loss(UA.X, UA.Y) * 2)], ['stepLbl', String(UA.steps)], ['paramsLbl', String(3 * UA.N + 1)]]); }
  tickers.push(() => {
    if (!UA.run || !near($('simUat'))) return;
    const all = UA.X.map((_, i) => i);
    for (let k = 0; k < 12; k++) { UA.net.trainBatch(UA.X, UA.Y, all, { lr: 0.01, opt: 'adam' }); UA.steps++; }
    uaDirty();
  });
  uaInit();
  refreshers.push(() => { uaDirty(); playBtn($('uaRun'), UA.run); });

  /* ======================================================== 5.1 SOFTMAX */
  const SM = { z: [2.0, 1.0, 0.1, -1.0], T: 1, y: 0, drag: -1 };
  const SM_COL = [C.CYAN, C.PINK, C.YEL, C.TEAL];
  const smSl = [];
  function smSliders() {
    $('smSliders').innerHTML = SM.z.map((v, k) => `<div class="ctrl"><label><span style="color:${SM_COL[k]}">z<sub>${k + 1}</sub> · ${t('cls' + k)}</span><output id="smZ${k}Out"></output></label><input type="range" id="smZ${k}" min="-5" max="5" step="0.05" value="${v}" /></div>`).join('');
    smSl.length = 0;
    SM.z.forEach((_, k) => smSl.push(slider('smZ' + k, (v) => num(v, 2), (v) => { SM.z[k] = v; smUpdate(); })));
    $('smTrue').innerHTML = SM.z.map((_, k) => `<button data-v="${k}" class="${k === SM.y ? 'on' : ''}">${t('cls' + k)}</button>`).join('');
  }
  $('smTrue').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; SM.y = +b.dataset.v; $('smTrue').querySelectorAll('button').forEach((q) => q.classList.toggle('on', q === b)); smUpdate(); });
  slider('smT', (v) => num(Math.pow(10, v), 2), (v) => { SM.T = Math.pow(10, v); smUpdate(); });
  function smProbs() { return Array.from(NN.softmax(SM.z, SM.T)); }
  function smGeo(w, h) {
    const gw = (w - 40) / 3, T = 34, B = 34, ph = h - T - B;
    return { gw, T, B, ph, gx: (g) => 20 + g * gw, bar: (g, k) => 20 + g * gw + 18 + k * ((gw - 36) / 4) };
  }
  const smV = view($('smBars'), () => {
    const { c, w, h } = prep($('smBars')), p = smProbs(), g = smGeo(w, h), bw = (g.gw - 36) / 4 - 8;
    const titles = [t('smLogits'), t('smProbs'), t('smGrad')];
    for (let G = 0; G < 3; G++) {
      const x0 = g.gx(G);
      rrect(c, x0 + 4, 8, g.gw - 8, h - 14, 12); c.fillStyle = 'rgba(14,22,41,.5)'; c.fill();
      txt(c, titles[G], x0 + g.gw / 2, 26, '#cfdaf3', 12, 'center', 800);
      const signed = G !== 1, mid = signed ? g.T + g.ph / 2 : g.T + g.ph, scale = G === 0 ? g.ph / 2 / 5 : G === 1 ? g.ph : g.ph / 2;
      line(c, x0 + 12, mid, x0 + g.gw - 12, mid, 'rgba(200,215,240,.3)', 1);
      for (let k = 0; k < 4; k++) {
        const v = G === 0 ? SM.z[k] : G === 1 ? p[k] : p[k] - (k === SM.y ? 1 : 0);
        const bx = g.bar(G, k), hh = v * scale;
        c.fillStyle = G === 2 ? rgba(hex(C.PINK), 0.85) : rgba(hex(SM_COL[k]), k === SM.y && G === 1 ? 1 : 0.8);
        c.fillRect(bx, Math.min(mid, mid - hh), bw, Math.abs(hh));
        if (G === 1 && k === SM.y) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(bx, mid - hh, bw, hh); }
        txt(c, G === 1 ? (v * 100).toFixed(1) + '%' : num(v, 2), bx + bw / 2, hh >= 0 ? mid - hh - 6 : mid - hh + 14, '#e9f0ff', 10.5, 'center', 700);
        txt(c, t('cls' + k), bx + bw / 2, h - 12, k === SM.y ? '#ffffff' : '#8ea0c2', 10.5, 'center', k === SM.y ? 800 : 600);
      }
    }
  });
  function smSetFromY(x, y) {
    const r = $('smBars').getBoundingClientRect(), g = smGeo(r.width, r.height);
    if (SM.drag < 0) return;
    SM.z[SM.drag] = clamp(Math.round((((g.T + g.ph / 2 - y) / (g.ph / 2)) * 5) * 20) / 20, -5, 5);
    smSl[SM.drag].set(SM.z[SM.drag]); smUpdate();
  }
  pointer($('smBars'), {
    down: (x, y) => { const r = $('smBars').getBoundingClientRect(), g = smGeo(r.width, r.height); if (x > g.gx(1)) return false; SM.drag = clamp(Math.floor((x - g.gx(0) - 18) / ((g.gw - 36) / 4)), 0, 3); smSetFromY(x, y); },
    move: smSetFromY,
    up: () => { SM.drag = -1; },
  });
  function smUpdate() {
    const p = smProbs(), H = -p.reduce((s, q) => s + (q > 0 ? q * Math.log(q) : 0), 0), am = p.indexOf(Math.max(...p));
    readouts($('smRo'), [['ceLoss', num(-Math.log(Math.max(1e-12, p[SM.y])), 3)], ['pTrue', U.pct(p[SM.y])], ['entropy', num(H, 3) + ' nats'], ['prediction', t('cls' + am), am === SM.y ? 'ok' : 'warn']]);
    smV.dirty = true;
  }
  smSliders(); smUpdate();
  refreshers.push(() => { smSliders(); smUpdate(); });

  /* ================================================ 5.2 SIGNAL PROPAGATION */
  const DP = { L: 20, act: 'tanh', init: 'xavier', res: false, norm: false, res_: null };
  const DW = 48, DB = 128, BINS = 48;
  slider('dpL', (v) => String(v), (v) => { DP.L = v; dpRun(); });
  seg('dpAct2', DP.act, (v) => { DP.act = v; dpRun(); });
  seg('dpInit', DP.init, (v) => { DP.init = v; dpRun(); });
  $('dpRes').addEventListener('change', (e) => { DP.res = e.target.checked; dpRun(); });
  $('dpNorm').addEventListener('change', (e) => { DP.norm = e.target.checked; dpRun(); });
  function dpRun() {
    const r = NN.rng(99), A = ACT[DP.act], L = DP.L;
    const sd = DP.init === 'xavier' ? Math.sqrt(1 / DW) : DP.init === 'he' ? Math.sqrt(2 / DW) : +DP.init;
    const Ws = []; for (let l = 0; l < L; l++) { const W = new Float64Array(DW * DW); for (let i = 0; i < W.length; i++) W[i] = NN.gauss(r) * sd; Ws.push(W); }
    const X = Array.from({ length: DB }, () => Float64Array.from({ length: DW }, () => NN.gauss(r)));
    // forward, storing what backward needs
    const acts = [X], pre = [], post = [], nstd = [];
    for (let l = 0; l < L; l++) {
      const W = Ws[l], P = [], Q = [], O = [], S = [];
      for (let n = 0; n < DB; n++) {
        const h = acts[l][n], z = new Float64Array(DW), a = new Float64Array(DW);
        for (let j = 0; j < DW; j++) { let s = 0; const ro = j * DW; for (let i = 0; i < DW; i++) s += W[ro + i] * h[i]; z[j] = s; a[j] = A.f(s); }
        let o = a, st = 1;
        if (DP.norm) { let m = 0; for (const v of a) m += v; m /= DW; let v2 = 0; for (const v of a) v2 += (v - m) * (v - m); st = Math.sqrt(v2 / DW + 1e-5); o = a.map((v) => (v - m) / st); }
        if (DP.res) o = o.map((v, j) => v + h[j]);
        P.push(z); Q.push(DP.norm ? o.map((v, j) => (DP.res ? v - h[j] : v)) : a); O.push(o); S.push(st);
      }
      pre.push(P); post.push(Q); acts.push(O); nstd.push(S);
    }
    // backward from a fixed random readout of the last layer
    const rv = Float64Array.from({ length: DW }, () => NN.gauss(r) / Math.sqrt(DW));
    let G = acts[L].map(() => Float64Array.from(rv));
    const gnorm = new Array(L).fill(0);
    for (let l = L - 1; l >= 0; l--) {
      const W = Ws[l], A2 = ACT[DP.act], GW = new Float64Array(DW * DW), Gprev = [];
      for (let n = 0; n < DB; n++) {
        const g = G[n];
        let ga = g;
        if (DP.norm) {
          const y = post[l][n], st = nstd[l][n];
          let m1 = 0, m2 = 0; for (let j = 0; j < DW; j++) { m1 += g[j]; m2 += g[j] * y[j]; } m1 /= DW; m2 /= DW;
          ga = new Float64Array(DW); for (let j = 0; j < DW; j++) ga[j] = (g[j] - m1 - y[j] * m2) / st;
        }
        const z = pre[l][n], dz = new Float64Array(DW);
        for (let j = 0; j < DW; j++) dz[j] = ga[j] * A2.df(z[j], A2.f(z[j]));
        const hin = acts[l][n], gp = new Float64Array(DW);
        for (let j = 0; j < DW; j++) { const ro = j * DW, d = dz[j]; if (d === 0) continue; for (let i = 0; i < DW; i++) { GW[ro + i] += d * hin[i]; gp[i] += W[ro + i] * d; } }
        if (DP.res) for (let i = 0; i < DW; i++) gp[i] += g[i];
        Gprev.push(gp);
      }
      let s = 0; for (const v of GW) s += v * v;
      gnorm[l] = Math.sqrt(s) / DB;
      G = Gprev;
    }
    // histograms
    const R = DP.act === 'sigmoid' ? [0, 1] : DP.act === 'tanh' && !DP.res && !DP.norm ? [-1, 1] : [-3, 3];
    const hist = [], stds = [];
    for (let l = 0; l <= L; l++) {
      const hgm = new Float64Array(BINS); let m = 0, m2 = 0, n = 0;
      acts[l].forEach((a) => a.forEach((v) => { m += v; m2 += v * v; n++; const b = Math.floor(((v - R[0]) / (R[1] - R[0])) * BINS); hgm[clamp(b, 0, BINS - 1)]++; }));
      m /= n; stds.push(Math.sqrt(Math.max(0, m2 / n - m * m))); hist.push(hgm);
    }
    DP.res_ = { hist, stds, gnorm, R };
    const ratio = gnorm[0] / gnorm[L - 1];
    readouts($('dpRo'), [['stdFirst', num(stds[1], 3)], ['stdLast', U.sci(stds[L])], ['gradFirst', U.sci(gnorm[0])], ['gradLast', U.sci(gnorm[L - 1])], ['gradRatio', U.sci(ratio), ratio < 0.01 || ratio > 100 ? 'warn' : 'ok']]);
    const note = !isFinite(ratio) || ratio > 100 ? 'dpExplode' : ratio < 0.01 ? 'dpVanish' : stds[L] < 0.02 ? 'dpCollapse' : 'dpHealthy';
    $('dpNote').innerHTML = t(note); $('dpNote').className = 'note' + (note === 'dpHealthy' ? ' teal' : ' warn');
    dpAV.dirty = dpGV.dirty = true;
  }
  const dpAV = view($('dpAct'), () => {
    const { c, w, h } = prep($('dpAct')), D = DP.res_; if (!D) return;
    const L = 56, R = 64, T = 26, B = 20, pw = w - L - R, n = D.hist.length, rh = (h - T - B) / n;
    D.hist.forEach((hg, l) => {
      let mx = 1e-9; hg.forEach((v) => { if (v > mx) mx = v; });
      for (let b = 0; b < BINS; b++) { const u = Math.sqrt(hg[b] / mx); c.fillStyle = rgba(SEQ(0.05 + 0.9 * u), 1); c.fillRect(L + (b / BINS) * pw, T + l * rh, pw / BINS + 0.5, rh + 0.3); }
      if (n <= 24 || l % 2 === 0) txt(c, l === 0 ? t('inputLbl') : String(l), L - 6, T + l * rh + rh / 2 + 4, '#7f92b6', 10, 'right');
      if (n <= 24 || l % 2 === 0) txt(c, 'σ ' + U.sci(D.stds[l]), L + pw + 6, T + l * rh + rh / 2 + 4, '#aab8d2', 10, 'left');
    });
    txt(c, num(D.R[0], 0), L, h - 5, '#6c7c9a', 10, 'center'); txt(c, '0', L + pw * ((0 - D.R[0]) / (D.R[1] - D.R[0])), h - 5, '#6c7c9a', 10, 'center'); txt(c, num(D.R[1], 0), L + pw, h - 5, '#6c7c9a', 10, 'center');
  });
  const dpGV = view($('dpGrad'), () => {
    const { c, w, h } = prep($('dpGrad')), D = DP.res_; if (!D) return;
    const L = 46, R = 12, T = 28, B = 20, pw = w - L - R, ph = h - T - B, g = D.gnorm.map((v) => Math.log10(Math.max(1e-30, v)));
    let lo = Math.min(...g), hi = Math.max(...g); lo = Math.min(lo, hi - 2) - 0.3; hi += 0.3;
    const bw = pw / g.length;
    for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) { const y = T + ph - ((k - lo) / (hi - lo)) * ph; line(c, L, y, L + pw, y, 'rgba(112,137,184,.13)', 1); txt(c, '1e' + k, L - 6, y + 4, '#6c7c9a', 10, 'right'); }
    g.forEach((v, l) => { const y = T + ph - ((v - lo) / (hi - lo)) * ph; c.fillStyle = rgba(SEQ(0.3 + 0.65 * (l / Math.max(1, g.length - 1))), 0.95); c.fillRect(L + l * bw + 1, y, Math.max(1, bw - 2), T + ph - y); });
    txt(c, t('layer1'), L, h - 5, '#6c7c9a', 10, 'left'); txt(c, t('layerL', { L: g.length }), L + pw, h - 5, '#6c7c9a', 10, 'right');
  });
  dpRun();
  refreshers.push(dpRun);

  /* ================================================== 5.3 REGULARISATION */
  const truth = (x) => 0.7 * Math.sin(2.6 * x) + 0.2 * x;
  const RG = { n: 12, l2: 0, drop: 0, run: false, epoch: 0, hist: [], histT: [], best: -1, bestV: Infinity, seed: 3 };
  function rgData() {
    const r = NN.rng(RG.seed);
    RG.X = []; RG.Y = []; RG.TX = []; RG.TY = [];
    for (let i = 0; i < RG.n; i++) { const x = r() * 2 - 1; RG.X.push([x]); RG.Y.push(truth(x) + NN.gauss(r) * 0.18); }
    for (let i = 0; i < 150; i++) { const x = -1 + (2 * i) / 149; RG.TX.push([x]); RG.TY.push(truth(x) + NN.gauss(r) * 0.18); }
  }
  function rgNet() { RG.net = new NN.MLP([1, 48, 48, 1], { act: 'tanh', out: 'linear', seed: 5, init: 'xavier', initScale: 1.6 }); RG.epoch = 0; RG.hist = []; RG.histT = []; RG.best = -1; RG.bestV = Infinity; rgRecord(); rgDirty(); }
  function rgRecord() {
    const tr = RG.net.loss(RG.X, RG.Y), te = RG.net.loss(RG.TX, RG.TY);
    RG.hist.push(tr); RG.histT.push(te);
    if (te < RG.bestV) { RG.bestV = te; RG.best = RG.hist.length - 1; }
  }
  slider('rgL2', (v) => (v <= -4.95 ? '0' : Math.pow(10, v).toExponential(0)), (v) => { RG.l2 = v <= -4.95 ? 0 : Math.pow(10, v); });
  slider('rgDrop', (v) => num(v, 2), (v) => { RG.drop = v; });
  slider('rgN', (v) => String(v), (v) => { RG.n = v; rgData(); rgNet(); });
  $('rgRun').addEventListener('click', () => { RG.run = !RG.run; playBtn($('rgRun'), RG.run); });
  $('rgReset').addEventListener('click', () => { RG.run = false; playBtn($('rgRun'), false); rgNet(); });
  $('rgRegen').addEventListener('click', () => { RG.seed++; rgData(); rgNet(); });
  const rgFV = view($('rgFit'), () => {
    const { c, w, h } = prep($('rgFit')), L = 30, R = 10, T = 12, B = 16, pw = w - L - R, ph = h - T - B, Y0 = -1.4, Y1 = 1.4;
    const X = (x) => L + ((x + 1) / 2) * pw, Y = (y) => T + ph - ((clamp(y, Y0 - 0.5, Y1 + 0.5) - Y0) / (Y1 - Y0)) * ph;
    U.grid(c, L, T, pw, ph, 4, 8);
    RG.TX.forEach((x, i) => dot(c, X(x[0]), Y(RG.TY[i]), 2, 'rgba(70,228,176,.35)', null));
    const curve = (f, col, wd, dash) => { c.beginPath(); for (let i = 0; i <= 300; i++) { const x = -1 + (2 * i) / 300; i ? c.lineTo(X(x), Y(f(x))) : c.moveTo(X(x), Y(f(x))); } stroke(c, col, wd, 0, dash); };
    c.save(); c.beginPath(); c.rect(L, T, pw, ph); c.clip();
    curve(truth, 'rgba(220,230,250,.5)', 2, [6, 5]);
    curve((x) => RG.net.predict([x])[0], C.YEL, 2.6);
    c.restore();
    RG.X.forEach((x, i) => dot(c, X(x[0]), Y(RG.Y[i]), 5, C.PINK, '#fff'));
    txt(c, t('rgLegend'), L + 6, T + 12, '#aab8d2', 10.5, 'left', 600);
  });
  const rgCV = view($('rgCurve'), () => plot($('rgCurve'), { series: [{ data: RG.hist, color: C.YEL }, { data: RG.histT, color: C.TEAL, dash: [5, 4] }], logY: true, marker: RG.best, L: 44, xLabel: t('xEpochs5') }));
  function rgDirty() {
    rgFV.dirty = rgCV.dirty = true;
    const tr = RG.hist[RG.hist.length - 1], te = RG.histT[RG.histT.length - 1];
    readouts($('rgRo'), [['epochs', String(RG.epoch)], ['trainLoss', U.sci(tr)], ['testLoss', U.sci(te), te > RG.bestV * 1.25 ? 'warn' : ''], ['bestEpoch', RG.best >= 0 ? String(RG.best * 5) : '—'], ['gapLbl', U.sci(te - tr)]]);
  }
  tickers.push(() => {
    if (!RG.run || !near($('simReg'))) return;
    const all = RG.X.map((_, i) => i);
    for (let k = 0; k < 5; k++) { RG.net.trainBatch(RG.X, RG.Y, all, { lr: 0.01, opt: 'adam', l2: RG.l2, dropout: RG.drop, rng: NN.rng(RG.epoch * 13 + k) }); RG.epoch++; }
    rgRecord();
    if (RG.epoch >= 6000) { RG.run = false; playBtn($('rgRun'), false); }
    rgDirty();
  });
  rgData(); rgNet();
  refreshers.push(() => { rgDirty(); playBtn($('rgRun'), RG.run); });
})();
