/* NN Lab — chapters 1–3: neuron, activations, gradient descent, optimisers, computational graph, backprop.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, U = window.NNUI, { $, t, num, sgn, texNum, readouts, renderTex, prep, txt, line, ring, dot, rrect, arrow, stroke, heat, contours, rgba, hex, C, CLASS, CLASS_SOFT, SEQ, wireColor, view, tickers, refreshers, seg, slider, playBtn, pointer, plot, near, TAU } = U;
  const clamp = NN.clamp, ACT = NN.ACT, sig = NN.sig;
  const now = () => performance.now() / 1000;

  /* ============================================== 1.1 NEURON ANATOMY */
  const NE = { x1: 0.8, x2: -0.4, w1: 1.4, w2: 1.1, b: -0.2, act: 'sigmoid', drag: null, phase: 0 };
  const neuOut = (z) => ACT[NE.act].f(z);
  const neuUnit = (a) => (NE.act === 'tanh' ? (a + 1) / 2 : NE.act === 'relu' ? clamp(a / 3, 0, 1) : a); // map output to [0,1] for colouring
  const neuSl = {};
  [['x1', 'neuX1'], ['x2', 'neuX2'], ['w1', 'neuW1'], ['w2', 'neuW2'], ['b', 'neuB']].forEach(([k, id]) => { neuSl[k] = slider(id, (v) => num(v, 2), (v) => { NE[k] = v; neuUpdate(); }); });
  seg('neuAct', NE.act, (v) => { NE.act = v; neuUpdate(); });
  const neuDiagV = view($('neuDiag'), drawNeuDiag);
  const neuPlaneV = view($('neuPlane'), drawNeuPlane);
  const PL = 2; // plane spans [−2, 2]²
  function neuUpdate() {
    const z = NE.w1 * NE.x1 + NE.w2 * NE.x2 + NE.b, a = neuOut(z), nw = Math.hypot(NE.w1, NE.w2);
    readouts($('neuRo'), [['zLbl', num(z, 3)], ['aLbl', num(a, 3)], ['normW', num(nw, 2)], ['distB', nw > 1e-6 ? num(Math.abs(z) / nw, 2) : '∞'], ['side', z >= 0 ? t('sideOn') : t('sideOff'), z >= 0 ? 'ok' : '']]);
    const fn = { step: '\\operatorname{step}', sigmoid: '\\sigma', tanh: '\\tanh', relu: '\\operatorname{ReLU}' }[NE.act];
    renderTex($('neuEq'), `z=${texNum(NE.w1)}\\cdot${texNum(NE.x1)}+${texNum(NE.w2)}\\cdot${texNum(NE.x2)}${NE.b >= 0 ? '+' : ''}${num(NE.b)}=\\mathbf{${num(z, 3)}},\\qquad a=${fn}(z)=\\mathbf{${num(a, 3)}}`);
    neuDiagV.dirty = true; neuPlaneV.dirty = true;
  }
  function drawNeuDiag() {
    const { c, w, h } = prep($('neuDiag'));
    const z = NE.w1 * NE.x1 + NE.w2 * NE.x2 + NE.b, a = neuOut(z);
    const inX = w * 0.12, sX = w * 0.5, fX = w * 0.7, oX = w * 0.9, cy = h * 0.54;
    const ins = [{ y: h * 0.24, v: NE.x1, wt: NE.w1, name: 'x₁', wn: 'w₁' }, { y: h * 0.54, v: NE.x2, wt: NE.w2, name: 'x₂', wn: 'w₂' }, { y: h * 0.84, v: 1, wt: NE.b, name: '1', wn: 'b' }];
    const tt = now();
    ins.forEach((p, k) => {
      const prod = p.v * p.wt, wd = 1 + Math.min(9, Math.abs(prod) * 3);
      line(c, inX, p.y, sX, cy, wireColor(prod, 0.55), wd);
      // particles: speed and density follow |w·x|
      const m = Math.abs(prod);
      if (m > 0.02) {
        const nP = 4, sp = 0.25 + Math.min(1.2, m * 0.5);
        for (let q = 0; q < nP; q++) {
          let u = (tt * sp + q / nP + k * 0.17) % 1;
          if (prod < 0) u = 1 - u; // negative contributions visually "pull"
          dot(c, inX + (sX - inX) * u, p.y + (cy - p.y) * u, 2.2 + Math.min(2, m), wireColor(prod, 0.95), null);
        }
      }
      const mx = inX + (sX - inX) * 0.45, my = p.y + (cy - p.y) * 0.45;
      rrect(c, mx - 30, my - 21, 60, 18, 6); c.fillStyle = '#0b1324ee'; c.fill();
      txt(c, `${p.wn}=${num(p.wt, 2)}`, mx, my - 8, wireColor(p.wt, 1), 11, 'center', 700);
      txt(c, `${p.wn}·${p.name} = ${num(prod, 2)}`, mx, my + 14, '#9fb0d0', 10.5, 'center', 600);
      dot(c, inX, p.y, 17, '#101a30', '#3a4d74');
      txt(c, p.name, inX, p.y - 24, '#9fb0d0', 11, 'center', 700);
      txt(c, num(p.v, 2), inX, p.y + 4, '#e9f0ff', 11, 'center', 800);
    });
    // Σ node
    dot(c, sX, cy, 26, '#14213d', '#7798ff');
    txt(c, 'Σ', sX, cy + 7, '#cfe0ff', 22, 'center', 800);
    txt(c, `z = ${num(z, 2)}`, sX, cy + 46, '#cfe0ff', 12, 'center', 700);
    line(c, sX + 26, cy, fX - 34, cy, '#5c74b8', 2.5);
    // activation box with a mini plot
    const bw = 68, bh = 58, bx = fX - bw / 2, by = cy - bh / 2;
    rrect(c, bx, by, bw, bh, 10); c.fillStyle = '#101a30'; c.fill(); stroke(c, '#a68bff', 1.5);
    c.save(); c.beginPath(); rrect(c, bx, by, bw, bh, 10); c.clip();
    const zr = 4, yr = NE.act === 'relu' ? [-0.5, 4] : NE.act === 'tanh' ? [-1.2, 1.2] : [-0.2, 1.2];
    const PX = (zz) => bx + 6 + ((zz + zr) / (2 * zr)) * (bw - 12), PY = (aa) => by + bh - 6 - ((aa - yr[0]) / (yr[1] - yr[0])) * (bh - 12);
    c.beginPath(); for (let i = 0; i <= 60; i++) { const zz = -zr + (2 * zr * i) / 60; const yy = PY(neuOut(zz)); i ? c.lineTo(PX(zz), yy) : c.moveTo(PX(zz), yy); } stroke(c, '#c9b8ff', 1.8);
    const zc = clamp(z, -zr, zr);
    dot(c, PX(zc), clamp(PY(neuOut(zc)), by + 4, by + bh - 4), 3.5, C.YEL, null);
    c.restore();
    txt(c, NE.act === 'relu' ? 'ReLU' : NE.act, fX, by - 8, '#c9b8ff', 11, 'center', 700);
    line(c, fX + 34, cy, oX - 24, cy, '#5c74b8', 2.5);
    const col = CLASS(neuUnit(a));
    c.shadowColor = rgba(col, 0.9); c.shadowBlur = 18; dot(c, oX, cy, 22, rgba(col, 1), '#e9f0ff'); c.shadowBlur = 0;
    txt(c, num(a, 2), oX, cy + 4, 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2] > 120 ? '#050912' : '#e9f0ff', 12, 'center', 800);
    txt(c, 'a', oX, cy - 32, '#9fb0d0', 12, 'center', 700);
  }
  const plW = () => $('neuPlane').getBoundingClientRect();
  const toPx = (x, y, w, h) => [((x + PL) / (2 * PL)) * w, ((PL - y) / (2 * PL)) * h];
  const fromPx = (px, py, w, h) => [(px / w) * 2 * PL - PL, PL - (py / h) * 2 * PL];
  const WS = 0.6; // drawn weight arrow = 0.6·w
  function drawNeuPlane() {
    const { c, w, h } = prep($('neuPlane'));
    heat(c, 0, 0, w, h, 90, 90, (u, v) => { const x = u * 2 * PL - PL, y = PL - v * 2 * PL; return CLASS_SOFT(neuUnit(neuOut(NE.w1 * x + NE.w2 * y + NE.b))); });
    // axes
    const [ox, oy] = toPx(0, 0, w, h);
    line(c, 0, oy, w, oy, 'rgba(160,180,220,.18)', 1); line(c, ox, 0, ox, h, 'rgba(160,180,220,.18)', 1);
    // iso-lines of z
    const nw2 = NE.w1 * NE.w1 + NE.w2 * NE.w2;
    if (nw2 > 1e-8) {
      for (let k = -4; k <= 4; k++) {
        const p0 = [((k - NE.b) * NE.w1) / nw2, ((k - NE.b) * NE.w2) / nw2], d = [-NE.w2, NE.w1];
        const A = toPx(p0[0] - d[0] * 10, p0[1] - d[1] * 10, w, h), B = toPx(p0[0] + d[0] * 10, p0[1] + d[1] * 10, w, h);
        line(c, A[0], A[1], B[0], B[1], k === 0 ? '#ffffffdd' : 'rgba(255,255,255,.12)', k === 0 ? 2 : 1, k === 0 ? [7, 5] : null);
      }
      txt(c, t('boundary'), 10, h - 10, '#dfe8ff', 10.5, 'left', 700);
    }
    // weight arrow
    const tip = toPx(NE.w1 * WS, NE.w2 * WS, w, h);
    arrow(c, ox, oy, tip[0], tip[1], C.YEL, 3, 11);
    dot(c, tip[0], tip[1], 6, C.YEL, '#050912');
    txt(c, 'w', tip[0] + 9, tip[1] - 6, C.YEL, 13, 'left', 800);
    // input point
    const p = toPx(NE.x1, NE.x2, w, h);
    c.shadowColor = '#fff'; c.shadowBlur = 10; dot(c, p[0], p[1], 7, '#ffffff', '#050912'); c.shadowBlur = 0;
    txt(c, `x = (${num(NE.x1, 1)}, ${num(NE.x2, 1)})`, p[0] + 11, p[1] + 16, '#ffffff', 11, 'left', 700);
  }
  pointer($('neuPlane'), {
    down: (x, y) => {
      const r = plW(), tip = toPx(NE.w1 * WS, NE.w2 * WS, r.width, r.height), p = toPx(NE.x1, NE.x2, r.width, r.height);
      NE.drag = Math.hypot(x - tip[0], y - tip[1]) < 16 ? 'w' : Math.hypot(x - p[0], y - p[1]) < 18 ? 'x' : 'x';
      neuDrag(x, y);
    },
    move: (x, y) => neuDrag(x, y),
    up: () => { NE.drag = null; },
  });
  function neuDrag(px, py) {
    const r = plW(), [x, y] = fromPx(px, py, r.width, r.height);
    if (NE.drag === 'w') { NE.w1 = clamp(x / WS, -3, 3); NE.w2 = clamp(y / WS, -3, 3); neuSl.w1.set(NE.w1); neuSl.w2.set(NE.w2); }
    else { NE.x1 = clamp(x, -2, 2); NE.x2 = clamp(y, -2, 2); neuSl.x1.set(NE.x1); neuSl.x2.set(NE.x2); }
    neuUpdate();
  }
  tickers.push(() => { if (neuDiagV.visible) neuDiagV.dirty = true; });
  refreshers.push(neuUpdate);

  /* ======================================================= 1.2 ACTIVATIONS */
  const AC = { pick: 'sigmoid', deriv: true, all: false, hz: null };
  const AC_COL = { sigmoid: C.CYAN, tanh: C.TEAL, relu: C.YEL, leaky: C.ORANGE, elu: C.PINK, gelu: C.VIO, swish: C.BLUE, softplus: '#9be15d', step: '#e879f9' };
  const AC_TEX = {
    sigmoid: '\\sigma(z)=\\frac{1}{1+e^{-z}},\\ \\ \\sigma\'=\\sigma(1-\\sigma)\\le\\tfrac14',
    tanh: '\\tanh(z)=\\frac{e^{z}-e^{-z}}{e^{z}+e^{-z}},\\ \\ \\tanh\'=1-\\tanh^2',
    relu: '\\mathrm{ReLU}(z)=\\max(0,z),\\ \\ \\mathrm{ReLU}\'=\\mathbb 1[z>0]',
    leaky: '\\mathrm{LReLU}(z)=\\max(0.1z,z)',
    elu: '\\mathrm{ELU}(z)=\\begin{cases}z&z>0\\\\e^{z}-1&z\\le0\\end{cases}',
    gelu: '\\mathrm{GELU}(z)=z\\,\\Phi(z)',
    swish: '\\mathrm{Swish}(z)=z\\,\\sigma(z)',
    softplus: '\\mathrm{softplus}(z)=\\log(1+e^{z}),\\ \\ \\text{softplus}\'=\\sigma',
    step: '\\mathrm{step}(z)=\\mathbb 1[z\\ge0],\\ \\ \\mathrm{step}\'=0',
  };
  seg('actPick', AC.pick, (v) => { AC.pick = v; acUpdate(); });
  $('actDeriv').addEventListener('change', (e) => { AC.deriv = e.target.checked; acV.dirty = true; });
  $('actAll').addEventListener('change', (e) => { AC.all = e.target.checked; acV.dirty = true; });
  const acV = view($('actPlot'), drawAct);
  const ZR = 5, YR = [-1.6, 3.2];
  function acGeo(w, h) { const L = 40, R = 14, T = 16, B = 26; return { L, R, T, B, pw: w - L - R, ph: h - T - B, X: (z) => L + ((z + ZR) / (2 * ZR)) * (w - L - R), Y: (v) => T + (h - T - B) - ((v - YR[0]) / (YR[1] - YR[0])) * (h - T - B) }; }
  function drawAct() {
    const { c, w, h } = prep($('actPlot')), g = acGeo(w, h);
    U.grid(c, g.L, g.T, g.pw, g.ph, 6, 10);
    line(c, g.L, g.Y(0), g.L + g.pw, g.Y(0), 'rgba(200,215,240,.35)', 1);
    line(c, g.X(0), g.T, g.X(0), g.T + g.ph, 'rgba(200,215,240,.35)', 1);
    for (let k = -1; k <= 3; k++) txt(c, String(k), g.L - 8, g.Y(k) + 4, '#6c7c9a', 10, 'right');
    for (let k = -4; k <= 4; k += 2) txt(c, String(k), g.X(k), g.T + g.ph + 16, '#6c7c9a', 10, 'center');
    const curve = (f, col, wd, dash) => {
      c.save(); c.beginPath(); c.rect(g.L, g.T, g.pw, g.ph); c.clip();
      c.beginPath(); for (let i = 0; i <= 400; i++) { const z = -ZR + (2 * ZR * i) / 400, y = g.Y(f(z)); i ? c.lineTo(g.X(z), y) : c.moveTo(g.X(z), y); }
      stroke(c, col, wd, 0, dash); c.restore();
    };
    if (AC.all) {
      Object.keys(AC_COL).forEach((k) => { if (k !== AC.pick) curve(ACT[k].f, rgba(hex(AC_COL[k]), 0.45), 1.5); });
      let lx = g.L + 10, ly = g.T + 14;
      Object.keys(AC_COL).forEach((k) => { line(c, lx, ly - 4, lx + 14, ly - 4, AC_COL[k], 2); txt(c, k, lx + 18, ly, '#aab8d2', 10.5); ly += 15; });
    }
    const A = ACT[AC.pick], col = AC_COL[AC.pick];
    // shade regions where the derivative is (almost) zero
    if (AC.pick !== 'step') {
      c.fillStyle = 'rgba(255,107,107,.08)';
      let s = null;
      for (let i = 0; i <= 200; i++) {
        const z = -ZR + (2 * ZR * i) / 200, small = Math.abs(A.df(z, A.f(z))) < 0.05;
        if (small && s == null) s = z;
        if ((!small || i === 200) && s != null) { c.fillRect(g.X(s), g.T, g.X(z) - g.X(s), g.ph); s = null; }
      }
    }
    if (AC.deriv) curve((z) => A.df(z, A.f(z)), col, 2, [6, 5]);
    curve(A.f, col, 3);
    if (AC.hz != null) {
      const z = AC.hz, a = A.f(z), d = A.df(z, a);
      line(c, g.X(z), g.T, g.X(z), g.T + g.ph, 'rgba(255,255,255,.3)', 1, [3, 4]);
      dot(c, g.X(z), g.Y(a), 5, col, '#050912');
      if (AC.deriv) dot(c, g.X(z), g.Y(d), 4, '#ffffff', '#050912');
      $('actInsp').textContent = `z = ${num(z, 2)}   φ(z) = ${num(a, 3)}   φ′(z) = ${num(d, 3)}`;
    }
  }
  pointer($('actPlot'), {
    hover: (x) => { const r = $('actPlot').getBoundingClientRect(), g = acGeo(r.width, r.height); AC.hz = clamp(((x - g.L) / g.pw) * 2 * ZR - ZR, -ZR, ZR); acV.dirty = true; },
    leave: () => { AC.hz = null; $('actInsp').textContent = ''; acV.dirty = true; },
  });
  function acUpdate() { renderTex($('actEq'), AC_TEX[AC.pick]); $('actNote').innerHTML = t('actN_' + AC.pick); acV.dirty = true; }
  refreshers.push(acUpdate);

  /* ===================================================== 2.1 ONE NEURON LEARNS */
  const FT = { ds: 'easy', loss: 'bce', lr: Math.pow(10, -0.3), w: [-4, 3.5], b: 0, run: false, hist: [], path: [], X: [], Y: [], land: null, landB: null, landKey: '' };
  const WR = 7; // landscape spans [−7, 7]²
  function fitData() {
    const r = NN.rng(11), g = () => NN.gauss(r), X = [], Y = [];
    for (let i = 0; i < 90; i++) {
      const l = i % 2;
      if (FT.ds === 'xor') { const sx = r() < 0.5 ? -1 : 1, sy = r() < 0.5 ? -1 : 1; X.push([sx * 0.55 + g() * 0.22, sy * 0.55 + g() * 0.22]); Y.push(sx * sy > 0 ? 1 : 0); }
      else { const s = FT.ds === 'easy' ? 0.28 : 0.6; X.push([(l ? 0.5 : -0.5) + g() * s, (l ? 0.35 : -0.45) + g() * s]); Y.push(l); }
    }
    FT.X = X; FT.Y = Y;
  }
  function fitLossAt(w1, w2, b) {
    let s = 0;
    for (let i = 0; i < FT.X.length; i++) {
      const p = sig(w1 * FT.X[i][0] + w2 * FT.X[i][1] + b), y = FT.Y[i];
      if (FT.loss === 'bce') { const q = clamp(p, 1e-7, 1 - 1e-7); s -= y * Math.log(q) + (1 - y) * Math.log(1 - q); } else s += 0.5 * (p - y) * (p - y);
    }
    return s / FT.X.length;
  }
  function fitGrad() {
    let g1 = 0, g2 = 0, gb = 0;
    for (let i = 0; i < FT.X.length; i++) {
      const [x1, x2] = FT.X[i], p = sig(FT.w[0] * x1 + FT.w[1] * x2 + FT.b);
      const d = FT.loss === 'bce' ? p - FT.Y[i] : (p - FT.Y[i]) * p * (1 - p);
      g1 += d * x1; g2 += d * x2; gb += d;
    }
    const n = FT.X.length;
    return [g1 / n, g2 / n, gb / n];
  }
  function fitStep() {
    const [g1, g2, gb] = fitGrad();
    FT.w[0] = clamp(FT.w[0] - FT.lr * g1, -60, 60); FT.w[1] = clamp(FT.w[1] - FT.lr * g2, -60, 60); FT.b = clamp(FT.b - FT.lr * gb, -60, 60);
    FT.path.push([FT.w[0], FT.w[1]]); if (FT.path.length > 2000) FT.path.shift();
    FT.hist.push(fitLossAt(FT.w[0], FT.w[1], FT.b)); if (FT.hist.length > 400) FT.hist.shift();
    FT.lastG = Math.hypot(g1, g2, gb);
  }
  function fitReset() { FT.w = FT.ds === 'xor' ? [-3, 4] : [-4, 3.5]; FT.b = 0; FT.path = [[FT.w[0], FT.w[1]]]; FT.hist = [fitLossAt(FT.w[0], FT.w[1], FT.b)]; FT.lastG = null; fitDirty(); }
  const fitBoardV = view($('fitBoard'), drawFitBoard), fitLandV = view($('fitLand'), drawFitLand), fitCurveV = view($('fitCurve'), () => plot($('fitCurve'), { series: [{ data: FT.hist, color: C.YEL }], yMin: 0, L: 40 }));
  function fitDirty() { fitBoardV.dirty = fitLandV.dirty = fitCurveV.dirty = true; fitStats(); }
  function fitStats() {
    let acc = 0;
    FT.X.forEach((x, i) => { if ((sig(FT.w[0] * x[0] + FT.w[1] * x[1] + FT.b) > 0.5 ? 1 : 0) === FT.Y[i]) acc++; });
    const L = FT.hist[FT.hist.length - 1];
    readouts($('fitRo'), [['stepLbl', String(FT.path.length - 1)], ['lossLbl', num(L, 4)], ['accLbl', U.pct(acc / FT.X.length), acc === FT.X.length ? 'ok' : ''], ['gradNorm', FT.lastG == null ? '—' : num(FT.lastG, 4)], ['w1w2', `${num(FT.w[0], 2)}, ${num(FT.w[1], 2)}`], ['biasLbl', num(FT.b, 2)]]);
    const osc = FT.hist.length > 6 && FT.hist[FT.hist.length - 1] > FT.hist[FT.hist.length - 3] + 1e-4;
    $('fitNote').innerHTML = FT.ds === 'xor' ? t('fitXor') : FT.lr > 4 || osc ? t('fitBig') : FT.lr < 0.05 ? t('fitSmall') : t('fitOk');
    $('fitNote').className = 'note' + (FT.ds === 'xor' || FT.lr > 4 || osc ? ' warn' : '');
  }
  const fitLr = slider('fitLr', (v) => num(Math.pow(10, v), Math.pow(10, v) < 0.1 ? 3 : 2), (v) => { FT.lr = Math.pow(10, v); fitStats(); });
  FT.lr = Math.pow(10, fitLr.get());
  seg('fitData', FT.ds, (v) => { FT.ds = v; fitData(); FT.landKey = ''; fitReset(); });
  seg('fitLoss', FT.loss, (v) => { FT.loss = v; FT.landKey = ''; fitReset(); });
  $('fitRun').addEventListener('click', () => { FT.run = !FT.run; playBtn($('fitRun'), FT.run); });
  $('fitStep').addEventListener('click', () => { fitStep(); fitDirty(); });
  $('fitReset').addEventListener('click', () => { FT.run = false; playBtn($('fitRun'), false); fitReset(); });
  const LN = 64;
  function fitLandGrid() {
    const key = FT.ds + FT.loss + (Math.round(FT.b * 20) / 20);
    if (FT.landKey === key) return;
    FT.landKey = key;
    const G = new Float64Array(LN * LN);
    for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) G[j * LN + i] = fitLossAt(-WR + (2 * WR * i) / (LN - 1), WR - (2 * WR * j) / (LN - 1), FT.b);
    let lo = Infinity, hi = -Infinity; G.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; });
    FT.land = { G, lo, hi };
  }
  const wToPx = (a, b, w, h) => [((a + WR) / (2 * WR)) * w, ((WR - b) / (2 * WR)) * h];
  function drawFitLand() {
    fitLandGrid();
    const { c, w, h } = prep($('fitLand')), { G, lo, hi } = FT.land;
    const norm = (v) => Math.sqrt((v - lo) / (hi - lo + 1e-12));
    heat(c, 0, 0, w, h, LN, LN, (u, v, i, j) => SEQ(0.06 + 0.82 * norm(G[j * LN + i])));
    const levels = []; for (let k = 1; k < 12; k++) levels.push(lo + (hi - lo) * Math.pow(k / 12, 2));
    contours(c, G, LN, LN, levels, (i, j) => [(i / (LN - 1)) * w, (j / (LN - 1)) * h], 'rgba(255,255,255,.16)');
    const [ox, oy] = wToPx(0, 0, w, h);
    line(c, 0, oy, w, oy, 'rgba(255,255,255,.15)', 1); line(c, ox, 0, ox, h, 'rgba(255,255,255,.15)', 1);
    txt(c, 'w₁', w - 8, oy - 6, '#cfdaf3', 11, 'right', 700); txt(c, 'w₂', ox + 6, 14, '#cfdaf3', 11, 'left', 700);
    if (FT.path.length > 1) { c.beginPath(); FT.path.forEach((p, i) => { const q = wToPx(clamp(p[0], -WR * 3, WR * 3), clamp(p[1], -WR * 3, WR * 3), w, h); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); stroke(c, '#ffffffcc', 1.6); }
    const q = wToPx(FT.w[0], FT.w[1], w, h);
    dot(c, clamp(q[0], 4, w - 4), clamp(q[1], 4, h - 4), 6, '#ffffff', '#050912');
    txt(c, t('bFixed', { b: num(FT.b, 2) }), 10, h - 10, '#cfdaf3', 10.5, 'left', 600);
  }
  const bToPx = (x, y, w, h) => [((x + 1.6) / 3.2) * w, ((1.6 - y) / 3.2) * h];
  function drawFitBoard() {
    const { c, w, h } = prep($('fitBoard'));
    heat(c, 0, 0, w, h, 70, 70, (u, v) => CLASS_SOFT(sig(FT.w[0] * (u * 3.2 - 1.6) + FT.w[1] * (1.6 - v * 3.2) + FT.b)));
    const nw2 = FT.w[0] * FT.w[0] + FT.w[1] * FT.w[1];
    if (nw2 > 1e-9) {
      const p0 = [(-FT.b * FT.w[0]) / nw2, (-FT.b * FT.w[1]) / nw2], d = [-FT.w[1], FT.w[0]];
      const A = bToPx(p0[0] - d[0] * 10, p0[1] - d[1] * 10, w, h), B = bToPx(p0[0] + d[0] * 10, p0[1] + d[1] * 10, w, h);
      line(c, A[0], A[1], B[0], B[1], '#ffffff', 2.2, [7, 5]);
    }
    FT.X.forEach((x, i) => { const p = bToPx(x[0], x[1], w, h); dot(c, p[0], p[1], 4.2, FT.Y[i] ? C.CYAN : C.PINK); });
  }
  pointer($('fitLand'), {
    down: (x, y) => { const r = $('fitLand').getBoundingClientRect(); FT.w = [(x / r.width) * 2 * WR - WR, WR - (y / r.height) * 2 * WR]; FT.path = [[FT.w[0], FT.w[1]]]; FT.hist = [fitLossAt(FT.w[0], FT.w[1], FT.b)]; fitDirty(); },
  });
  tickers.push(() => {
    if (!FT.run || !near($('simFit'))) return;
    for (let k = 0; k < 2; k++) fitStep();
    fitDirty();
  });
  fitData(); fitReset();
  refreshers.push(fitDirty);

  /* ======================================================== 2.2 OPTIMISER RACE */
  const OPTS = [['sgd', 'SGD', C.PINK], ['momentum', 'Momentum', C.YEL], ['rmsprop', 'RMSProp', C.VIO], ['adam', 'Adam', C.TEAL]];
  const FNS = {
    bowl: { f: (x, y) => 0.6 * x * x + 0.35 * y * y + 0.4 * x * y, g: (x, y) => [1.2 * x + 0.4 * y, 0.7 * y + 0.4 * x], box: [-3, 3, -3, 3], start: [-2.6, 2.4], min: 0, lr: -1.2 },
    ravine: { f: (x, y) => { const u = 0.866 * x + 0.5 * y, v = -0.5 * x + 0.866 * y; return 0.03 * u * u + 2.4 * v * v; }, g: (x, y) => { const u = 0.866 * x + 0.5 * y, v = -0.5 * x + 0.866 * y, du = 0.06 * u, dv = 4.8 * v; return [0.866 * du - 0.5 * dv, 0.5 * du + 0.866 * dv]; }, box: [-3, 3, -3, 3], start: [-2.6, 0.2], min: 0, lr: -0.65 },
    rosen: { f: (x, y) => (1 - x) * (1 - x) + 8 * (y - x * x) * (y - x * x), g: (x, y) => [-2 * (1 - x) - 32 * x * (y - x * x), 16 * (y - x * x)], box: [-2, 2, -1, 3], start: [-1.6, 2.6], min: 0, lr: -1.9 },
    saddle: { f: (x, y) => 0.5 * x * x + 0.25 * y * y * y * y - 0.5 * y * y, g: (x, y) => [x, y * y * y - y], box: [-3, 3, -2, 2], start: [-2.8, 0.002], min: -0.25, lr: -1.2 },
    multi: { f: (x, y) => 0.12 * (x * x + y * y) - 0.8 * Math.cos(2.2 * x) * Math.cos(2.2 * y) + 0.8, g: (x, y) => [0.24 * x + 1.76 * Math.sin(2.2 * x) * Math.cos(2.2 * y), 0.24 * y + 1.76 * Math.cos(2.2 * x) * Math.sin(2.2 * y)], box: [-3.5, 3.5, -3.5, 3.5], start: [2.9, 2.4], min: 0, lr: -1.5 },
  };
  const OP = { fn: 'ravine', lr: 0, noise: 0, run: false, on: { sgd: true, momentum: true, rmsprop: true, adam: true }, start: null, tracks: {}, steps: 0, land: null, rng: NN.rng(5) };
  $('optWho').innerHTML = OPTS.map(([k, name, col]) => `<label class="toggle"><input type="checkbox" data-k="${k}" checked /><span style="color:${col};font-weight:800">${name}</span></label>`).join('');
  $('optWho').addEventListener('change', (e) => { const k = e.target.dataset.k; if (k) { OP.on[k] = e.target.checked; optV.dirty = optCV.dirty = true; optStats(); } });
  const optLr = slider('optLr', (v) => num(Math.pow(10, v), 3), (v) => { OP.lr = Math.pow(10, v); optReset(); });
  const optNoise = slider('optNoise', (v) => num(v, 2), (v) => { OP.noise = v; });
  seg('optFn', OP.fn, (v) => { OP.fn = v; OP.start = null; OP.land = null; optLr.set(FNS[v].lr); OP.lr = Math.pow(10, FNS[v].lr); optReset(); });
  optLr.set(FNS[OP.fn].lr); OP.lr = Math.pow(10, FNS[OP.fn].lr);
  $('optRun').addEventListener('click', () => { if (!OP.run && OP.steps >= 600) optReset(); OP.run = !OP.run; playBtn($('optRun'), OP.run, 'race'); });
  $('optReset').addEventListener('click', () => { OP.run = false; playBtn($('optRun'), false, 'race'); optReset(); });
  function optReset() {
    const F = FNS[OP.fn], s = OP.start || F.start;
    OP.tracks = {}; OP.steps = 0;
    OPTS.forEach(([k]) => { OP.tracks[k] = { p: [s[0], s[1]], path: [[s[0], s[1]]], loss: [F.f(s[0], s[1]) - F.min], st: NN.OPT[k].make(2), dead: false }; });
    optV.dirty = optCV.dirty = true; optStats();
  }
  function optStep() {
    const F = FNS[OP.fn], h = { lr: OP.lr, beta1: 0.9, beta2: OP.fn && 0.999 };
    OPTS.forEach(([k]) => {
      const T = OP.tracks[k];
      if (T.dead) return;
      const g = F.g(T.p[0], T.p[1]);
      if (OP.noise) { g[0] += OP.noise * NN.gauss(OP.rng); g[1] += OP.noise * NN.gauss(OP.rng); }
      const hh = k === 'rmsprop' ? { lr: OP.lr, beta2: 0.9 } : h;
      NN.OPT[k].step(T.p, g, T.st, hh);
      if (!isFinite(T.p[0]) || !isFinite(T.p[1]) || Math.abs(T.p[0]) > 1e3 || Math.abs(T.p[1]) > 1e3) { T.dead = true; return; }
      T.path.push([T.p[0], T.p[1]]); T.loss.push(Math.max(1e-9, F.f(T.p[0], T.p[1]) - F.min));
    });
    OP.steps++;
  }
  function optStats() {
    readouts($('optRo'), OPTS.filter(([k]) => OP.on[k]).map(([k, name]) => { const T = OP.tracks[k]; return [name, T.dead ? t('diverged') : U.sci(T.loss[T.loss.length - 1]), T.dead ? 'warn' : '']; }).concat([['stepLbl', String(OP.steps)]]));
  }
  const ON = 110;
  function optLandGrid(w, h) {
    if (OP.land) return OP.land;
    const F = FNS[OP.fn], [x0, x1, y0, y1] = F.box, G = new Float64Array(ON * ON);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) { const v = Math.log1p(Math.max(0, F.f(x0 + ((x1 - x0) * i) / (ON - 1), y1 - ((y1 - y0) * j) / (ON - 1)) - F.min)); G[j * ON + i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
    OP.land = { G, lo, hi };
    return OP.land;
  }
  const optV = view($('optLand'), () => {
    const { c, w, h } = prep($('optLand')), F = FNS[OP.fn], [x0, x1, y0, y1] = F.box, { G, lo, hi } = optLandGrid(w, h);
    heat(c, 0, 0, w, h, ON, ON, (u, v, i, j) => SEQ(0.06 + 0.82 * (G[j * ON + i] - lo) / (hi - lo)));
    const lv = []; for (let k = 1; k < 16; k++) lv.push(lo + ((hi - lo) * k) / 16);
    contours(c, G, ON, ON, lv, (i, j) => [(i / (ON - 1)) * w, (j / (ON - 1)) * h], 'rgba(255,255,255,.13)');
    const P = (x, y) => [((x - x0) / (x1 - x0)) * w, ((y1 - y) / (y1 - y0)) * h];
    OPTS.forEach(([k, , col]) => {
      if (!OP.on[k]) return;
      const T = OP.tracks[k];
      c.beginPath(); T.path.forEach((p, i) => { const q = P(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); stroke(c, col, 2.2, 6);
      const q = P(T.p[0], T.p[1]);
      if (!T.dead) dot(c, q[0], q[1], 5.5, col, '#050912');
    });
    const s = OP.start || F.start, q = P(s[0], s[1]);
    ring(c, q[0], q[1], 8, '#ffffff', 2);
    txt(c, t('clickStart'), 10, h - 10, '#cfdaf3', 10.5, 'left', 600);
  });
  const optCV = view($('optCurve'), () => plot($('optCurve'), { series: OPTS.filter(([k]) => OP.on[k]).map(([k, , col]) => ({ data: OP.tracks[k].loss, color: col })), logY: true, xMax: Math.max(50, OP.steps), L: 44 }));
  pointer($('optLand'), {
    down: (x, y) => { const r = $('optLand').getBoundingClientRect(), [x0, x1, y0, y1] = FNS[OP.fn].box; OP.start = [x0 + (x / r.width) * (x1 - x0), y1 - (y / r.height) * (y1 - y0)]; optReset(); },
  });
  tickers.push(() => {
    if (!OP.run || !near($('simOpt'))) return;
    for (let k = 0; k < 2; k++) optStep();
    if (OP.steps >= 600) { OP.run = false; playBtn($('optRun'), false, 'race'); }
    optV.dirty = optCV.dirty = true; optStats();
  });
  optReset();
  refreshers.push(() => { optStats(); playBtn($('optRun'), OP.run, 'race'); });

  /* ==================================================== 3.1 COMPUTATIONAL GRAPH */
  const CG = { x1: 1, w1: 0.5, x2: -1.5, w2: 0.8, b: 0.3, y: 1, step: 0, play: false, lastT: 0, flash: 0 };
  const CGN = [
    // id, label, x, y, kind
    ['x1', 'x₁', 0.06, 0.12, 'leaf'], ['w1', 'w₁', 0.06, 0.32, 'param'], ['x2', 'x₂', 0.06, 0.52, 'leaf'], ['w2', 'w₂', 0.06, 0.72, 'param'], ['b', 'b', 0.06, 0.9, 'param'],
    ['m1', '×', 0.25, 0.22, 'op'], ['m2', '×', 0.25, 0.62, 'op'], ['s', '+', 0.42, 0.42, 'op'], ['z', '+', 0.56, 0.6, 'op'], ['a', 'σ', 0.7, 0.6, 'op'], ['y', 'y', 0.7, 0.9, 'leaf'], ['d', '−', 0.82, 0.72, 'op'], ['L', '½(·)²', 0.94, 0.72, 'op'],
  ];
  const CGE = [['x1', 'm1'], ['w1', 'm1'], ['x2', 'm2'], ['w2', 'm2'], ['m1', 's'], ['m2', 's'], ['s', 'z'], ['b', 'z'], ['z', 'a'], ['a', 'd'], ['y', 'd'], ['d', 'L']];
  const FWD = ['m1', 'm2', 's', 'z', 'a', 'd', 'L'];
  const BWD = ['L', 'd', 'a', 'z', 's', 'b', 'm1', 'm2', 'w1', 'x1', 'w2', 'x2', 'y'];
  const NSTEP = FWD.length + BWD.length;
  function cgEval(P) {
    const v = { x1: P.x1, w1: P.w1, x2: P.x2, w2: P.w2, b: P.b, y: P.y };
    v.m1 = v.w1 * v.x1; v.m2 = v.w2 * v.x2; v.s = v.m1 + v.m2; v.z = v.s + v.b; v.a = sig(v.z); v.d = v.a - v.y; v.L = 0.5 * v.d * v.d;
    const g = {};
    g.L = 1; g.d = v.d; g.a = g.d; g.z = g.a * v.a * (1 - v.a); g.s = g.z; g.b = g.z; g.m1 = g.s; g.m2 = g.s; g.w1 = g.m1 * v.x1; g.x1 = g.m1 * v.w1; g.w2 = g.m2 * v.x2; g.x2 = g.m2 * v.w2; g.y = -g.d;
    return { v, g };
  }
  function cgState() { return cgEval(CG); }
  const cgSl = {};
  [['x1', 'cgX1'], ['w1', 'cgW1'], ['x2', 'cgX2'], ['w2', 'cgW2'], ['b', 'cgB'], ['y', 'cgY']].forEach(([k, id]) => { cgSl[k] = slider(id, (v) => num(v, k === 'y' ? 0 : 1), (v) => { CG[k] = v; cgUpdate(); }); });
  $('cgNext').addEventListener('click', () => { CG.step = Math.min(NSTEP, CG.step + 1); CG.flash = now(); cgUpdate(); });
  $('cgPrev').addEventListener('click', () => { CG.step = Math.max(0, CG.step - 1); CG.flash = now(); cgUpdate(); });
  $('cgPlay').addEventListener('click', () => { CG.play = !CG.play; if (CG.play && CG.step >= NSTEP) CG.step = 0; playBtn($('cgPlay'), CG.play, 'autoplay'); });
  $('cgUpd').addEventListener('click', () => {
    const { g, v } = cgState(), L0 = v.L;
    CG.w1 = clamp(CG.w1 - g.w1, -2, 2); CG.w2 = clamp(CG.w2 - g.w2, -2, 2); CG.b = clamp(CG.b - g.b, -2, 2);
    cgSl.w1.set(CG.w1); cgSl.w2.set(CG.w2); cgSl.b.set(CG.b);
    CG.step = 0; CG.lastUpd = [L0, cgState().v.L];
    cgUpdate();
  });
  const cgV = view($('cgCanvas'), drawCg);
  function cgKnown(id) {
    // forward: leaves are known; op nodes known after their forward step
    const fi = FWD.indexOf(id);
    const valKnown = fi < 0 || CG.step > fi;
    const bi = BWD.indexOf(id);
    const gradKnown = bi >= 0 && CG.step > FWD.length + bi;
    return { valKnown, gradKnown };
  }
  function cgCurrent() { if (CG.step === 0) return null; return CG.step <= FWD.length ? FWD[CG.step - 1] : BWD[CG.step - FWD.length - 1]; }
  function drawCg() {
    const { c, w, h } = prep($('cgCanvas')), { v, g } = cgState(), pos = {};
    CGN.forEach(([id, , x, y]) => { pos[id] = [x * w, (0.04 + y * 0.82) * h + 10]; });
    const cur = cgCurrent(), back = CG.step > FWD.length, age = Math.min(1, (now() - CG.flash) / 0.6);
    CGE.forEach(([a, b]) => {
      const A = pos[a], B = pos[b], active = cur && ((back && a === cur) || (!back && b === cur));
      line(c, A[0] + 22, A[1], B[0] - 22, B[1], active ? C.YEL : 'rgba(140,160,200,.35)', active ? 2.5 : 1.5);
      const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
      arrow(c, B[0] - 22 - 8 * Math.cos(ang), B[1] - 8 * Math.sin(ang), B[0] - 22, B[1], active ? C.YEL : 'rgba(140,160,200,.5)', 1.5, 7);
      if (active && age < 1) {
        const u = back ? 1 - age : age, px = A[0] + (B[0] - A[0]) * u, py = A[1] + (B[1] - A[1]) * u;
        c.shadowColor = back ? C.PINK : C.CYAN; c.shadowBlur = 12; dot(c, px, py, 5, back ? C.PINK : C.CYAN, null); c.shadowBlur = 0;
      }
    });
    CGN.forEach(([id, label, , , kind]) => {
      const [x, y] = pos[id], k = cgKnown(id), isCur = id === cur;
      const r = kind === 'op' ? 20 : 18;
      if (kind === 'op') { dot(c, x, y, r, isCur ? '#3a3320' : '#14213d', isCur ? C.YEL : '#5c74b8'); }
      else { rrect(c, x - 22, y - 16, 44, 32, 9); c.fillStyle = isCur ? '#3a3320' : kind === 'param' ? '#1b1838' : '#101a30'; c.fill(); stroke(c, isCur ? C.YEL : kind === 'param' ? '#a68bff' : '#3a4d74', 1.5); }
      txt(c, label, x, y + 5, '#e9f0ff', label.length > 2 ? 12 : 15, 'center', 800);
      if (k.valKnown) txt(c, num(v[id], 3), x, y + r + 16, C.CYAN, 11.5, 'center', 700);
      if (k.gradKnown) txt(c, num(g[id], 3), x, y - r - 8, C.PINK, 11.5, 'center', 800);
    });
    txt(c, t('cgLegend'), 10, h - 8, '#8ea0c2', 10.5, 'left', 600);
  }
  function cgExplain() {
    const { v, g } = cgState(), cur = cgCurrent();
    if (!cur) return [t('cgS0'), '\\text{' + t('cgS0tex') + '}'];
    const n = (x) => texNum(x, 3);
    if (CG.step <= FWD.length) {
      const F = {
        m1: `w_1x_1=${n(v.w1)}\\cdot${n(v.x1)}=\\mathbf{${n(v.m1)}}`, m2: `w_2x_2=${n(v.w2)}\\cdot${n(v.x2)}=\\mathbf{${n(v.m2)}}`,
        s: `w_1x_1+w_2x_2=${n(v.m1)}+${n(v.m2)}=\\mathbf{${n(v.s)}}`, z: `z=(\\ldots)+b=${n(v.s)}+${n(v.b)}=\\mathbf{${n(v.z)}}`,
        a: `a=\\sigma(z)=\\frac{1}{1+e^{-${n(v.z)}}}=\\mathbf{${n(v.a)}}`, d: `a-y=${n(v.a)}-${n(v.y)}=\\mathbf{${n(v.d)}}`, L: `L=\\tfrac12(a-y)^2=\\tfrac12\\cdot${n(v.d)}^2=\\mathbf{${n(v.L)}}`,
      };
      return [t('cgFwd'), F[cur]];
    }
    const B = {
      L: `\\frac{\\partial L}{\\partial L}=\\mathbf{1}`,
      d: `\\frac{\\partial L}{\\partial (a-y)}=(a-y)=\\mathbf{${n(g.d)}}`,
      a: `\\frac{\\partial L}{\\partial a}=\\frac{\\partial L}{\\partial (a-y)}\\cdot 1=\\mathbf{${n(g.a)}}`,
      z: `\\frac{\\partial L}{\\partial z}=\\frac{\\partial L}{\\partial a}\\cdot\\sigma(z)(1-\\sigma(z))=${n(g.a)}\\cdot${n(v.a)}\\cdot${n(1 - v.a)}=\\mathbf{${n(g.z)}}`,
      s: `\\frac{\\partial L}{\\partial s}=\\frac{\\partial L}{\\partial z}\\cdot 1=\\mathbf{${n(g.s)}}\\quad(\\text{${t('cgAddCopies')}})`,
      b: `\\frac{\\partial L}{\\partial b}=\\frac{\\partial L}{\\partial z}\\cdot 1=\\mathbf{${n(g.b)}}`,
      m1: `\\frac{\\partial L}{\\partial (w_1x_1)}=\\frac{\\partial L}{\\partial s}\\cdot1=\\mathbf{${n(g.m1)}}`,
      m2: `\\frac{\\partial L}{\\partial (w_2x_2)}=\\frac{\\partial L}{\\partial s}\\cdot1=\\mathbf{${n(g.m2)}}`,
      w1: `\\frac{\\partial L}{\\partial w_1}=\\frac{\\partial L}{\\partial (w_1x_1)}\\cdot x_1=${n(g.m1)}\\cdot${n(v.x1)}=\\mathbf{${n(g.w1)}}\\quad(\\text{${t('cgMulSwap')}})`,
      x1: `\\frac{\\partial L}{\\partial x_1}=\\frac{\\partial L}{\\partial (w_1x_1)}\\cdot w_1=${n(g.m1)}\\cdot${n(v.w1)}=\\mathbf{${n(g.x1)}}`,
      w2: `\\frac{\\partial L}{\\partial w_2}=\\frac{\\partial L}{\\partial (w_2x_2)}\\cdot x_2=${n(g.m2)}\\cdot${n(v.x2)}=\\mathbf{${n(g.w2)}}`,
      x2: `\\frac{\\partial L}{\\partial x_2}=\\frac{\\partial L}{\\partial (w_2x_2)}\\cdot w_2=${n(g.m2)}\\cdot${n(v.w2)}=\\mathbf{${n(g.x2)}}`,
      y: `\\frac{\\partial L}{\\partial y}=\\frac{\\partial L}{\\partial (a-y)}\\cdot(-1)=\\mathbf{${n(g.y)}}`,
    };
    return [t('cgBwd'), B[cur]];
  }
  function cgUpdate() {
    const { v, g } = cgState(), [lbl, tex] = cgExplain();
    $('cgStepLbl').textContent = `${t('stepLbl')} ${CG.step}/${NSTEP} · ${lbl}`;
    if (CG.step === 0) $('cgEq').textContent = t('cgS0hint'); else renderTex($('cgEq'), tex);
    const h = 1e-5, num1 = (cgEval(Object.assign({}, CG, { w1: CG.w1 + h })).v.L - cgEval(Object.assign({}, CG, { w1: CG.w1 - h })).v.L) / (2 * h);
    const done = CG.step >= NSTEP, rel = Math.abs(num1 - g.w1) / Math.max(1e-12, Math.abs(num1) + Math.abs(g.w1));
    readouts($('cgRo'), [['lossLbl', num(v.L, 4)], ['dLdw1', done || CG.step > FWD.length + BWD.indexOf('w1') ? num(g.w1, 5) : '?'], ['numGrad', num(num1, 5)], ['relErr', done ? rel.toExponential(1) : '—', done ? 'ok' : '']]);
    $('cgNote').innerHTML = CG.lastUpd && CG.step === 0 ? t('cgAfterUpd', { a: num(CG.lastUpd[0], 4), b: num(CG.lastUpd[1], 4) }) : done ? t('cgDone') : CG.step > FWD.length ? t('cgBackNote') : t('cgFwdNote');
    cgV.dirty = true;
  }
  tickers.push(() => {
    if (cgV.visible && now() - CG.flash < 0.7) cgV.dirty = true;
    if (CG.play && near($('simGraph')) && now() - CG.lastT > 0.9) {
      CG.lastT = now();
      if (CG.step >= NSTEP) { CG.play = false; playBtn($('cgPlay'), false, 'autoplay'); return; }
      CG.step++; CG.flash = now(); cgUpdate();
    }
  });
  refreshers.push(() => { cgUpdate(); playBtn($('cgPlay'), CG.play, 'autoplay'); });

  /* ==================================================== 3.2 BACKPROP IN A NETWORK */
  const XOR_X = [[0, 0], [0, 1], [1, 0], [1, 1]], XOR_Y = [0, 1, 1, 0];
  const BP = { net: new NN.MLP([2, 3, 2, 1], { act: 'tanh', out: 'sigmoid', seed: 4, init: 'xavier', initScale: 1.4 }), sample: 2, lr: 1, phase: 'idle', t0: 0, fw: null, deltas: null, grads: null, sel: null, auto: false, epochs: 0, last: null };
  seg('bpSample', '2', (v) => { BP.sample = +v; BP.phase = 'idle'; BP.fw = null; BP.deltas = null; bpUpdate(); });
  slider('bpLr', (v) => num(v, 2), (v) => { BP.lr = v; });
  function bpForward() { BP.fw = BP.net.forward(XOR_X[BP.sample]); BP.deltas = null; BP.grads = null; BP.phase = 'fwd'; BP.t0 = now(); }
  function bpBackward() {
    if (!BP.fw) bpForward();
    const gW = BP.net.W.map((w) => new Float64Array(w.length)), gb = BP.net.b.map((b) => new Float64Array(b.length));
    BP.deltas = BP.net.backward(BP.fw, XOR_Y[BP.sample], gW, gb);
    BP.grads = { gW, gb }; BP.phase = 'bwd'; BP.t0 = now();
  }
  function bpUpdateW() {
    if (!BP.grads) bpBackward();
    const before = BP.net.loss([XOR_X[BP.sample]], [XOR_Y[BP.sample]]);
    BP.net.W.forEach((W, l) => { for (let i = 0; i < W.length; i++) W[i] -= BP.lr * BP.grads.gW[l][i]; });
    BP.net.b.forEach((b, l) => { for (let i = 0; i < b.length; i++) b[i] -= BP.lr * BP.grads.gb[l][i]; });
    BP.last = [before, BP.net.loss([XOR_X[BP.sample]], [XOR_Y[BP.sample]])];
    BP.fw = BP.net.forward(XOR_X[BP.sample]); BP.deltas = null; BP.grads = null; BP.phase = 'upd'; BP.t0 = now();
  }
  $('bpFwd').addEventListener('click', () => { bpForward(); bpUpdate(); });
  $('bpBwd').addEventListener('click', () => { bpBackward(); bpUpdate(); });
  $('bpUpd').addEventListener('click', () => { bpUpdateW(); bpUpdate(); });
  $('bpAuto').addEventListener('click', () => { BP.auto = !BP.auto; playBtn($('bpAuto'), BP.auto, 'bpAuto'); });
  $('bpReset').addEventListener('click', () => { BP.auto = false; playBtn($('bpAuto'), false, 'bpAuto'); BP.net.reset(BP.net.seed + 1); BP.epochs = 0; BP.phase = 'idle'; BP.fw = null; BP.deltas = null; BP.grads = null; BP.last = null; bpUpdate(); });
  function bpLayout(w, h) {
    const S = BP.net.sizes, xs = S.map((_, l) => w * (0.1 + (0.8 * l) / (S.length - 1)));
    return S.map((n, l) => Array.from({ length: n }, (_, j) => [xs[l], h * 0.5 + (j - (n - 1) / 2) * Math.min(110, (h * 0.78) / Math.max(1, n))]));
  }
  const bpV = view($('bpNet'), drawBp), bpMapV = view($('bpMap'), drawBpMap);
  function drawBp() {
    const { c, w, h } = prep($('bpNet')), P = bpLayout(w, h), net = BP.net, L = net.W.length;
    const el = now() - BP.t0, wave = BP.phase === 'fwd' || BP.phase === 'bwd' ? Math.min(1, el / 1.2) : 1;
    const front = BP.phase === 'bwd' ? 1 - wave : wave; // fraction of the network the wave has reached
    for (let l = 0; l < L; l++) {
      const nin = net.sizes[l], nout = net.sizes[l + 1];
      for (let j = 0; j < nout; j++) for (let i = 0; i < nin; i++) {
        const A = P[l][i], B = P[l + 1][j], wv = net.W[l][j * nin + i];
        const sel = BP.sel && BP.sel.type === 'w' && BP.sel.l === l && BP.sel.j === j && BP.sel.i === i;
        line(c, A[0], A[1], B[0], B[1], wireColor(wv, 0.5), 0.8 + Math.min(6, Math.abs(wv) * 1.6));
        if (BP.grads && (l + 1) / L >= front - 0.001) {
          const gv = BP.grads.gW[l][j * nin + i];
          line(c, A[0], A[1], B[0], B[1], rgba(hex(C.PINK), 0.75), 0.5 + Math.min(7, Math.abs(gv) * 25));
        }
        if (sel) line(c, A[0], A[1], B[0], B[1], C.YEL, 3);
      }
    }
    // travelling pulses
    if ((BP.phase === 'fwd' || BP.phase === 'bwd') && wave < 1) {
      const xFront = w * (0.1 + 0.8 * front);
      c.fillStyle = BP.phase === 'fwd' ? 'rgba(69,217,245,.08)' : 'rgba(255,93,158,.08)';
      c.fillRect(xFront - 24, 0, 48, h);
    }
    const outLayer = L;
    P.forEach((col, l) => col.forEach(([x, y], j) => {
      const reached = l / L <= (BP.phase === 'bwd' ? 1 : front) + 0.001;
      const a = BP.fw && reached ? BP.fw.a[l][j] : null;
      const u = a == null ? 0.5 : l === outLayer || l === 0 ? a : (a + 1) / 2;
      const sel = BP.sel && BP.sel.type === 'n' && BP.sel.l === l && BP.sel.j === j;
      const fill = CLASS(u), lum = 0.3 * fill[0] + 0.59 * fill[1] + 0.11 * fill[2];
      dot(c, x, y, 21, a == null ? '#14213d' : rgba(fill, 1), sel ? C.YEL : '#9fb6ff');
      if (sel) ring(c, x, y, 25, C.YEL, 2);
      txt(c, a == null ? (l === 0 ? `x${j + 1}` : '') : num(a, 2), x, y + 4, a == null ? '#8ea0c2' : lum > 120 ? '#050912' : '#e9f0ff', 11.5, 'center', 800);
      if (BP.fw && reached && l > 0) txt(c, `z ${num(BP.fw.z[l][j], 2)}`, x, y + 36, '#8ea0c2', 10, 'center', 600);
      if (BP.deltas && BP.deltas[l] && l / L >= front - 0.001) txt(c, `δ ${num(BP.deltas[l][j], 3)}`, x, y - 29, C.PINK, 11, 'center', 800);
    }));
    txt(c, t('bpLayers'), w * 0.1, h - 8, '#6c7c9a', 10.5, 'left', 600);
    const yv = XOR_Y[BP.sample], last = P[L][0];
    txt(c, `y = ${yv}`, last[0] + 30, last[1] + 4, '#e9f0ff', 12, 'left', 800);
  }
  function drawBpMap() {
    const { c, w, h } = prep($('bpMap'));
    const R = [-0.3, 1.3], s = Math.min(w, h - 4), ox = (w - s) / 2;
    heat(c, ox, 2, s, s, 36, 36, (u, v) => CLASS_SOFT(BP.net.predict([R[0] + u * (R[1] - R[0]), R[1] - v * (R[1] - R[0])])[0]));
    XOR_X.forEach((x, i) => { const px = ox + ((x[0] - R[0]) / (R[1] - R[0])) * s, py = 2 + ((R[1] - x[1]) / (R[1] - R[0])) * s; dot(c, px, py, i === BP.sample ? 7 : 5, XOR_Y[i] ? C.CYAN : C.PINK, i === BP.sample ? '#fff' : '#050912'); });
  }
  function bpHit(x, y) {
    const r = $('bpNet').getBoundingClientRect(), P = bpLayout(r.width, r.height), net = BP.net;
    for (let l = 0; l < P.length; l++) for (let j = 0; j < P[l].length; j++) if (Math.hypot(x - P[l][j][0], y - P[l][j][1]) < 24) return { type: 'n', l, j };
    let best = null, bd = 8;
    for (let l = 0; l < net.W.length; l++) for (let j = 0; j < net.sizes[l + 1]; j++) for (let i = 0; i < net.sizes[l]; i++) {
      const A = P[l][i], B = P[l + 1][j], dx = B[0] - A[0], dy = B[1] - A[1], u = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      const d = Math.hypot(x - A[0] - u * dx, y - A[1] - u * dy);
      if (d < bd) { bd = d; best = { type: 'w', l, j, i }; }
    }
    return best;
  }
  pointer($('bpNet'), { down: (x, y) => { BP.sel = bpHit(x, y); bpUpdate(); } });
  function bpInfo() {
    const s = BP.sel, net = BP.net, n = (v) => texNum(v, 3), L = net.W.length;
    if (!s) return [t('bpHint'), ''];
    if (s.type === 'n') {
      if (s.l === 0) return [t('bpInput', { j: s.j + 1 }), `x_{${s.j + 1}}=${BP.fw ? n(BP.fw.a[0][s.j]) : '?'}`];
      const nin = net.sizes[s.l - 1], W = net.W[s.l - 1];
      const name = `\\text{${t('layerLbl')} ${s.l}, ${t('neuronLbl')} ${s.j + 1}}`;
      let tex = name + ':\\ ';
      if (BP.fw) {
        const terms = []; for (let i = 0; i < nin; i++) terms.push(`${n(W[s.j * nin + i])}\\cdot${n(BP.fw.a[s.l - 1][i])}`);
        tex += `z=${terms.join('+')}+${n(net.b[s.l - 1][s.j])}=${n(BP.fw.z[s.l][s.j])},\\ a=${s.l === L ? '\\sigma' : '\\tanh'}(z)=${n(BP.fw.a[s.l][s.j])}`;
      } else tex += '\\text{' + t('bpRunFwd') + '}';
      if (BP.deltas && BP.deltas[s.l]) {
        if (s.l === L) tex += `,\\ \\ \\delta=a-y=${n(BP.fw.a[L][0])}-${XOR_Y[BP.sample]}=${n(BP.deltas[L][0])}`;
        else {
          const nout = net.sizes[s.l + 1], Wn = net.W[s.l], terms = [];
          for (let k = 0; k < nout; k++) terms.push(`${n(Wn[k * net.sizes[s.l] + s.j])}\\cdot${n(BP.deltas[s.l + 1][k])}`);
          tex += `,\\ \\ \\delta=\\big(${terms.join('+')}\\big)\\cdot(1-a^2)=${n(BP.deltas[s.l][s.j])}`;
        }
      }
      return [t('bpNeuron'), tex];
    }
    const nin = net.sizes[s.l], wv = net.W[s.l][s.j * nin + s.i];
    let tex = `w=${n(wv)}`;
    if (BP.grads) {
      const gv = BP.grads.gW[s.l][s.j * nin + s.i];
      tex += `,\\ \\ \\frac{\\partial L}{\\partial w}=\\delta_{\\text{out}}\\cdot a_{\\text{in}}=${n(BP.deltas[s.l + 1][s.j])}\\cdot${n(BP.fw.a[s.l][s.i])}=${n(gv)},\\ \\ w-\\eta\\frac{\\partial L}{\\partial w}=${n(wv - BP.lr * gv)}`;
    } else tex += '\\quad\\text{' + t('bpRunBwd') + '}';
    return [t('bpWeight', { l: s.l + 1 }), tex];
  }
  function bpUpdate() {
    const [lbl, tex] = bpInfo();
    $('bpInfoLbl').textContent = lbl; renderTex($('bpEq'), tex);
    const tot = BP.net.loss(XOR_X, XOR_Y), sl = BP.net.loss([XOR_X[BP.sample]], [XOR_Y[BP.sample]]);
    const ph = { idle: t('phIdle'), fwd: t('phFwd'), bwd: t('phBwd'), upd: t('phUpd') }[BP.phase];
    readouts($('bpRo'), [['phase', ph], ['sampleLoss', num(sl, 4)], ['totalLoss', num(tot, 4), tot < 0.1 ? 'ok' : ''], ['updLbl', BP.last ? `${num(BP.last[0], 3)} → ${num(BP.last[1], 3)}` : '—'], ['epochs', String(BP.epochs)]]);
    bpV.dirty = bpMapV.dirty = true;
  }
  tickers.push(() => {
    if (bpV.visible && (BP.phase === 'fwd' || BP.phase === 'bwd') && now() - BP.t0 < 1.4) bpV.dirty = true;
    if (BP.auto && near($('simBp'))) {
      for (let k = 0; k < 4; k++) { BP.net.trainBatch(XOR_X, XOR_Y, [0, 1, 2, 3], { lr: BP.lr, opt: 'sgd' }); BP.epochs++; }
      BP.fw = BP.net.forward(XOR_X[BP.sample]); BP.deltas = null; BP.grads = null; BP.phase = 'idle';
      bpUpdate();
    }
  });
  refreshers.push(() => { bpUpdate(); playBtn($('bpAuto'), BP.auto, 'bpAuto'); });
})();
