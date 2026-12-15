/* NN Lab — dropout (5.4), feature-map volumes (6.4), a real photo through a kernel bank (6.5)
 * and the whole CNN pipeline from pixels to loss and back, with an MLP-vs-CNN comparison (6.8).
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, U = window.NNUI, { $, t, num, readouts, renderTex, prep, txt, line, rrect, arrow, rgba, hex, C, cells, view, tickers, refreshers, seg, slider, near, plot, SIGNED, MAGMA, wireColor, playBtn, pointer } = U;
  const { cell, stepper } = window.NNStep;
  const now = () => performance.now() / 1000;
  const GRAY = (v) => { const g = Math.max(0, Math.min(1, v)) * 235 + 10; return [g, g, g + 6]; };
  const maxAbs = (a) => { let m = 1e-9; for (const v of a) if (Math.abs(v) > m) m = Math.abs(v); return m; };
  const say = (el, title, body, tex) => { el.innerHTML = `<b class="say-t">${title}</b><p>${body}</p>${tex ? '<div class="math say-m"></div>' : ''}`; if (tex) renderTex(el.querySelector('.say-m'), tex); };

  /* ------------------------------------------------------------------ images */
  const KB = [
    { id: 'sobx', k: [-1, 0, 1, -2, 0, 2, -1, 0, 1] }, { id: 'soby', k: [-1, -2, -1, 0, 0, 0, 1, 2, 1] },
    { id: 'diag', k: [0, 1, 2, -1, 0, 1, -2, -1, 0] }, { id: 'lap', k: [-1, -1, -1, -1, 8, -1, -1, -1, -1] },
    { id: 'blur', k: [1, 2, 1, 2, 4, 2, 1, 2, 1].map((v) => v / 16) }, { id: 'sharp', k: [0, -1, 0, -1, 5, -1, 0, -1, 0] },
    { id: 'emb', k: [-2, -1, 0, -1, 1, 1, 0, 1, 2] }, { id: 'id', k: [0, 0, 0, 0, 1, 0, 0, 0, 0] },
  ];
  /* 'same' 3×3 convolution of an N×N single-channel image */
  function conv3(img, N, k) {
    const o = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0;
      for (let u = 0; u < 3; u++) { const yy = y + u - 1; if (yy < 0 || yy >= N) continue; for (let v = 0; v < 3; v++) { const xx = x + v - 1; if (xx >= 0 && xx < N) s += k[u * 3 + v] * img[yy * N + xx]; } }
      o[y * N + x] = s;
    }
    return o;
  }
  /* read an image element into gray (0–255) and RGB (0–1) arrays at size N */
  function grab(im, N) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d', { willReadFrequently: true }), s = Math.min(im.naturalWidth || im.width, im.naturalHeight || im.height);
    x.drawImage(im, ((im.naturalWidth || im.width) - s) / 2, ((im.naturalHeight || im.height) - s) / 2, s, s, 0, 0, N, N);
    const d = x.getImageData(0, 0, N, N).data, gray = new Float32Array(N * N), rgb = [0, 1, 2].map(() => new Float32Array(N * N));
    for (let i = 0; i < N * N; i++) { rgb[0][i] = d[i * 4] / 255; rgb[1][i] = d[i * 4 + 1] / 255; rgb[2][i] = d[i * 4 + 2] / 255; gray[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]); }
    return { gray, rgb, N };
  }
  const digit28 = (d, seed) => window.NNDigits.renderDigit(d, NN.rng(seed));
  const IMG = { cat: null, upload: null, ready: [] };
  const catEl = new Image();
  catEl.onload = () => { IMG.cat = catEl; IMG.ready.forEach((f) => f()); };
  catEl.src = 'img/cat.jpg';
  const onImg = (f) => { IMG.ready.push(f); if (IMG.cat) f(); };

  /* ======================================================= 5.4 DROPOUT */
  const DR = { p: 0.5, mode: 'train', view: 'mlp', seed: 1, play: false, last: 0, mc: null };
  const DS = [4, 8, 8, 3], DX = [0.9, -0.4, 0.3, 0.7];
  const DW = (() => { const r = NN.rng(17), W = []; for (let l = 0; l < 3; l++) W.push(Array.from({ length: DS[l + 1] }, () => Array.from({ length: DS[l] }, () => NN.gauss(r) * Math.sqrt(2 / DS[l])))); return W; })();
  const DB = [[0.1, 0, 0.05, 0.1, 0, 0.1, 0.05, 0], [0.05, 0.1, 0, 0.05, 0.1, 0, 0.05, 0.1], [0, 0.2, -0.1]];
  function drMask(seed) { const r = NN.rng(seed); return [null, DS[1], DS[2]].map((n) => (n ? Array.from({ length: n }, () => r() >= DR.p) : null)); }
  function drForward(mask) {
    const a = [DX.slice()];
    for (let l = 0; l < 3; l++) {
      const z = DW[l].map((row, j) => row.reduce((s, w, i) => s + w * a[l][i], DB[l][j]));
      let h = l < 2 ? z.map((v) => Math.max(0, v)) : z;
      if (l < 2 && mask) h = h.map((v, j) => (mask[l + 1][j] ? v / (1 - DR.p) : 0));
      a.push(h);
    }
    const m = Math.max(...a[3]), e = a[3].map((v) => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0);
    return { a, p: e.map((v) => v / s) };
  }
  // feature maps for the CNN views: the cat (or a digit) through the kernel bank, then ReLU
  let drMaps = null;
  function drMapsMake() {
    const N = 32;
    const base = IMG.cat ? grab(IMG.cat, N).gray.map((v) => v / 255) : (() => { const d = digit28(3, 99), o = new Float32Array(N * N); for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) o[(y + 2) * N + x + 2] = d[y * 28 + x]; return o; })();
    drMaps = KB.slice(0, 8).map((b) => { const m = conv3(base, N, b.k).map((v) => Math.max(0, v)); const s = maxAbs(m); return m.map((v) => v / s); });
  }
  const drV = view($('drCanvas'), () => {
    const { c, w, h } = prep($('drCanvas')), train = DR.mode === 'train', mask = train ? drMask(DR.seed) : null;
    if (DR.view === 'mlp') {
      const f = drForward(mask), ref = drForward(null), netW = w * 0.66;
      const X = (l) => 40 + (l * (netW - 80)) / 3, Y = (l, j) => 34 + ((j + 0.5) * (h - 60)) / DS[l];
      for (let l = 0; l < 3; l++) for (let j = 0; j < DS[l + 1]; j++) for (let i = 0; i < DS[l]; i++) {
        const off = (mask && l > 0 && !mask[l][i]) || (mask && l < 2 && !mask[l + 1][j]);
        const wv = DW[l][j][i];
        line(c, X(l), Y(l, i), X(l + 1), Y(l + 1, j), off ? 'rgba(90,100,130,.07)' : wireColor(wv, 0.15 + 0.4 * Math.min(1, Math.abs(wv))), off ? 1 : 1 + Math.min(2, Math.abs(wv)));
      }
      for (let l = 0; l < 4; l++) for (let j = 0; j < DS[l]; j++) {
        const x = X(l), y = Y(l, j), dropped = mask && l > 0 && l < 3 && !mask[l][j], v = l === 3 ? f.p[j] : f.a[l][j];
        const r = Math.min(17, (h - 60) / DS[l] / 2.3);
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
        c.fillStyle = dropped ? '#151b29' : l === 0 ? '#22314f' : l === 3 ? rgba(hex(C.TEAL), 0.25 + 0.7 * v) : rgba(hex(C.BLUE), 0.18 + 0.5 * Math.min(1, v / 2)); c.fill();
        c.lineWidth = 1.5; c.strokeStyle = dropped ? '#3a4560' : l === 3 ? C.TEAL : '#5b74b8'; c.stroke();
        if (dropped) { line(c, x - r * 0.55, y - r * 0.55, x + r * 0.55, y + r * 0.55, '#ff6b6b', 2); line(c, x + r * 0.55, y - r * 0.55, x - r * 0.55, y + r * 0.55, '#ff6b6b', 2); }
        else txt(c, l === 3 ? Math.round(v * 100) + '%' : num(v, 1), x, y + 4, '#e8eefc', Math.min(11, r * 0.75), 'center', 700);
      }
      [t('drIn'), t('drH1'), t('drH2'), t('drOutL')].forEach((s, l) => txt(c, s, X(l), 18, '#8d9db9', 11.5, 'center', 700));
      // output bars: this mask vs the full test-time network (and the Monte-Carlo average)
      const bx = netW + 20, bw = w - bx - 16, bh = 22;
      txt(c, t('drBars'), bx, 40, '#e8eefc', 12.5, 'left', 800);
      ['A', 'B', 'C'].forEach((name, j) => {
        const y = 64 + j * 78;
        txt(c, t('drClass', { c: name }), bx, y, '#9fb0d0', 11.5, 'left', 700);
        const rows = [[train ? t('drThis') : t('drTest'), f.p[j], C.TEAL], [t('drTest'), ref.p[j], '#6c7c9a']];
        if (DR.mc && train) rows.push([t('drMc'), DR.mc[j], C.YEL]);
        (train ? rows : rows.slice(0, 1)).forEach(([lbl, v, col], q) => {
          const yy = y + 8 + q * (bh - 4);
          rrect(c, bx, yy, bw, bh - 8, 4); c.fillStyle = '#121a2c'; c.fill();
          rrect(c, bx, yy, Math.max(2, bw * v), bh - 8, 4); c.fillStyle = rgba(hex(col), 0.75); c.fill();
          txt(c, `${lbl} ${Math.round(v * 100)}%`, bx + 6, yy + 11, '#fff', 10.5, 'left', 700);
        });
      });
    } else {
      if (!drMaps) drMapsMake();
      const N = 32, cols = 4, gap = 14, sz = Math.min((w - 40 - gap * (cols - 1)) / cols, (h - 70) / 2 - gap), ox = (w - (sz * cols + gap * (cols - 1))) / 2, oy = 34;
      const r = NN.rng(DR.seed * 7 + 1), chKeep = Array.from({ length: 8 }, () => r() >= DR.p);
      drMaps.forEach((m, q) => {
        const x = ox + (q % cols) * (sz + gap), y = oy + Math.floor(q / cols) * (sz + gap + 16);
        let shown = m;
        if (train && DR.view === 'cnnch') shown = chKeep[q] ? m.map((v) => v / (1 - DR.p)) : m.map(() => 0);
        if (train && DR.view === 'cnnpx') { const rr = NN.rng(DR.seed * 131 + q); shown = m.map((v) => (rr() >= DR.p ? v / (1 - DR.p) : 0)); }
        cells(c, x, y, sz, sz, shown, N, N, (v) => MAGMA(Math.min(1, v / 1.6)));
        c.strokeStyle = '#2b3b5c'; c.lineWidth = 1; c.strokeRect(x, y, sz, sz);
        if (train && DR.view === 'cnnch' && !chKeep[q]) { line(c, x + 10, y + 10, x + sz - 10, y + sz - 10, '#ff6b6b', 3); line(c, x + sz - 10, y + 10, x + 10, y + sz - 10, '#ff6b6b', 3); }
        txt(c, t('kb_' + KB[q].id), x + sz / 2, y + sz + 13, '#8d9db9', 10.5, 'center', 700);
      });
      txt(c, t(DR.view === 'cnnch' ? 'drCh' : 'drPx'), w / 2, 18, '#e8eefc', 12.5, 'center', 800);
    }
  });
  function drUpdate() {
    const train = DR.mode === 'train', keep = 1 - DR.p;
    let kept = 16;
    if (train && DR.view === 'mlp') { const m = drMask(DR.seed); kept = m[1].filter(Boolean).length + m[2].filter(Boolean).length; }
    let meanTxt = '—';
    if (DR.view !== 'mlp') {
      if (!drMaps) drMapsMake();
      const m0 = drMaps.reduce((s, m) => s + m.reduce((a, b) => a + b, 0), 0) / (8 * 1024);
      meanTxt = num(m0, 3);
    }
    readouts($('drRo'), DR.view === 'mlp'
      ? [['drKept', train ? `${kept} / 16` : '16 / 16'], ['drScale', train ? `× ${num(1 / keep, 2)}` : '× 1'], ['drSubnets', '2¹⁶ = 65,536'], ['drModeLbl', t(train ? 'drTrainS' : 'drTestS')]]
      : [['drKeepP', num(keep * 100, 0) + '%'], ['drScale', train ? `× ${num(1 / keep, 2)}` : '× 1'], ['drMean', meanTxt], ['drModeLbl', t(train ? 'drTrainS' : 'drTestS')]]);
    const key = DR.view === 'mlp' ? (train ? 'drSayTrain' : 'drSayTest') : DR.view === 'cnnch' ? 'drSayCh' : 'drSayPx';
    say($('drSay'), t(key + 'T'), t(key, { p: num(DR.p, 2), k: num(keep, 2), s: num(1 / keep, 2) }), DR.view === 'mlp' && train ? `\\tilde h_j=\\frac{r_j}{1-p}\\,h_j,\\quad r_j\\sim\\mathrm{Bernoulli}(${num(keep, 2)}),\\quad \\mathbb E[\\tilde h_j]=h_j` : '');
    drV.dirty = true;
  }
  slider('drP', (v) => num(v, 2), (v) => { DR.p = v; DR.mc = null; drUpdate(); });
  seg('drMode', 'train', (v) => { DR.mode = v; drUpdate(); });
  seg('drView', 'mlp', (v) => { DR.view = v; drUpdate(); });
  $('drNew').addEventListener('click', () => { DR.seed++; drUpdate(); });
  $('drPlay').addEventListener('click', () => { DR.play = !DR.play; playBtn($('drPlay'), DR.play, 'autoplay'); });
  $('drMcBtn').addEventListener('click', () => {
    const acc = [0, 0, 0];
    for (let k = 0; k < 400; k++) drForward(drMask(1000 + k)).p.forEach((v, j) => { acc[j] += v / 400; });
    DR.mc = acc; DR.mode = 'train'; DR.view = 'mlp'; drUpdate();
  });
  tickers.push(() => { if (DR.play && near($('simDrop')) && now() - DR.last > 0.7) { DR.last = now(); DR.seed++; drUpdate(); } });
  onImg(() => { drMaps = null; if (DR.view !== 'mlp') drUpdate(); });
  drUpdate();
  refreshers.push(drUpdate);

  /* ============================================== 6.4 FEATURE-MAP VOLUMES */
  const VP = { mnist: { H: 28, C: 1 }, cifar: { H: 32, C: 3 }, imagenet: { H: 224, C: 3 } };
  const VOL = { preset: 'cifar', F: 16, k: 3, s: 1, same: true, f: 0, pos: 0, maps: null, src: null, lastT: 0 };
  const CW = [[0.3, 0.59, 0.11], [1, -0.5, -0.5], [-0.5, 1, -0.5], [-0.5, -0.5, 1], [0.5, 0.5, -1]];
  function volKernel(f) {
    const C = VP[VOL.preset].C, k = VOL.k, base = KB[f % 7].k, cw = C === 1 ? [1] : CW[Math.floor(f / 7) % CW.length];
    const k2 = [];
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) k2.push(k === 1 ? 1 : k === 3 ? base[u * 3 + v] : base[Math.round((u * 2) / 4) * 3 + Math.round((v * 2) / 4)] / 2);
    return cw.map((w) => k2.map((q) => q * w));
  }
  function volBuild() {
    const P = VP[VOL.preset], D = Math.min(P.H, 64);
    let ch;
    if (P.C === 1) ch = [digit28(7, 4242)];
    else if (IMG.cat) ch = grab(IMG.cat, D).rgb;
    else ch = [0, 1, 2].map(() => new Float32Array(D * D));
    const N = P.C === 1 ? 28 : D, k = VOL.k, pad = VOL.same ? (k - 1) / 2 : 0, s = VOL.s, O = Math.floor((N + 2 * pad - k) / s) + 1;
    const maps = [];
    for (let f = 0; f < Math.min(VOL.F, 16); f++) {
      const K = volKernel(f), m = new Float32Array(O * O);
      for (let i = 0; i < O; i++) for (let j = 0; j < O; j++) {
        let sum = 0;
        for (let c = 0; c < ch.length; c++) for (let u = 0; u < k; u++) { const y = i * s + u - pad; if (y < 0 || y >= N) continue; for (let v = 0; v < k; v++) { const x = j * s + v - pad; if (x >= 0 && x < N) sum += K[c][u * k + v] * ch[c][y * N + x]; } }
        m[i * O + j] = Math.max(0, sum);
      }
      const mx = maxAbs(m); maps.push(m.map((v) => v / mx));
    }
    VOL.src = { ch, N, O }; VOL.maps = maps;
    const pad2 = VOL.same ? (k - 1) / 2 : 0, Hout = Math.floor((P.H + 2 * pad2 - k) / VOL.s) + 1;
    VOL.Hout = Hout; VOL.pad = pad2;
  }
  const chCol = (c, C) => (C === 1 ? [210, 216, 230] : [[255, 120, 140], [90, 220, 170], [120, 160, 255]][c]);
  const volV = view($('volCanvas'), () => {
    const { c, w, h } = prep($('volCanvas')), P = VP[VOL.preset];
    if (!VOL.maps) volBuild();
    const { ch, N, O } = VOL.src, F = VOL.F;
    const S = Math.min(h * 0.5, w * 0.2), base = h * 0.66, d = Math.min(16, S * 0.09);
    // input volume (channels back to front: R, G, B)
    const ix = w * 0.05;
    for (let q = P.C - 1; q >= 0; q--) {
      const x = ix + q * d * 1.6, y = base - S - q * d * 1.6 + (P.C - 1) * d * 1.6 * 0;
      const col = chCol(q, P.C), cc = P.C - 1 - q;
      cells(c, x, y - (P.C - 1 - q) * 0, S, S, ch[cc], N, N, (v) => [col[0] * (0.25 + 0.75 * v), col[1] * (0.25 + 0.75 * v), col[2] * (0.25 + 0.75 * v)]);
      c.strokeStyle = rgba(col, 0.9); c.lineWidth = 1.5; c.strokeRect(x, y, S, S);
    }
    // the sliding window on the front slice
    const fx = ix, fy = base - S, cs = S / N, k = VOL.k, i = Math.floor(VOL.pos / O), j = VOL.pos % O;
    const wx = fx + (j * VOL.s - VOL.pad) * cs, wy = fy + (i * VOL.s - VOL.pad) * cs, ws = Math.max(5, k * cs);
    c.save(); c.strokeStyle = C.YEL; c.lineWidth = 2.5; c.shadowColor = C.YEL; c.shadowBlur = 8; c.strokeRect(wx, wy, ws, ws); c.restore();
    txt(c, `${P.H}×${P.H}×${P.C}`, ix + S / 2 + (P.C - 1) * d * 0.8, base + 34, '#e8eefc', 19, 'center', 800);
    txt(c, t(P.C === 1 ? 'volGray' : 'volRgb'), ix + S / 2 + (P.C - 1) * d * 0.8, base + 60, '#9fb0d0', 14, 'center', 700);
    // filters in the middle
    const mx = w * 0.47, ks = Math.min(54, S * 0.36), shown = Math.min(F, 3);
    arrow(c, ix + S + (P.C - 1) * d * 1.6 + 14, base - S / 2, mx - ks - 22, base - S / 2, '#cfd8ea', 2.5, 10);
    for (let g = shown - 1; g >= 0; g--) for (let q = P.C - 1; q >= 0; q--) {
      const x = mx - ks / 2 + g * 10 + q * 7 - 14, y = base - S / 2 - ks / 2 - g * 10 - q * 7 + 14, col = chCol(q, P.C);
      c.fillStyle = rgba(col, 0.55); c.fillRect(x, y, ks, ks); c.strokeStyle = '#e8eefc'; c.lineWidth = 1; c.strokeRect(x, y, ks, ks);
      c.beginPath(); for (let u = 1; u < k; u++) { c.moveTo(x + (u * ks) / k, y); c.lineTo(x + (u * ks) / k, y + ks); c.moveTo(x, y + (u * ks) / k); c.lineTo(x + ks, y + (u * ks) / k); } c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
    }
    txt(c, t('volFilters', { F }), mx, base - S / 2 + ks / 2 + 44, '#e8eefc', 17, 'center', 800);
    txt(c, t('volEach', { k, C: P.C }), mx, base - S / 2 + ks / 2 + 66, '#cfd8ea', 14, 'center', 700);
    arrow(c, mx + ks + 10, base - S / 2, w * 0.62, base - S / 2, '#cfd8ea', 2.5, 10);
    // output volume: F slices, the front one shows the current filter's map
    const ox = w * 0.645, nsl = Math.min(F, 16), od = Math.min(9, (w * 0.3 - S) / Math.max(1, nsl));
    for (let q = nsl - 1; q >= 1; q--) { const x = ox + q * od, y = base - S - q * od; c.fillStyle = q % 2 ? '#a8dccb' : '#bfe8da'; c.fillRect(x, y, S, S); c.strokeStyle = '#5e9d8c'; c.lineWidth = 1; c.strokeRect(x, y, S, S); }
    const fmap = VOL.maps[VOL.f % VOL.maps.length];
    const shownMap = fmap.map((v, q) => (q <= VOL.pos ? v : -1));
    cells(c, ox, base - S, S, S, shownMap, O, O, (v) => (v < 0 ? [24, 60, 56] : MAGMA(v)));
    c.strokeStyle = C.TEAL; c.lineWidth = 2; c.strokeRect(ox, base - S, S, S);
    const ocs = S / O; c.strokeStyle = C.YEL; c.lineWidth = 2; c.strokeRect(ox + j * ocs, base - S + i * ocs, Math.max(3, ocs), Math.max(3, ocs));
    line(c, wx + ws, wy + ws / 2, ox + j * ocs, base - S + i * ocs + ocs / 2, 'rgba(255,203,87,.35)', 1.2, [4, 4]);
    txt(c, t('volMapN', { f: (VOL.f % VOL.maps.length) + 1 }), ox + S / 2, base - 8, '#fff', 12, 'center', 800);
    txt(c, `${VOL.Hout}×${VOL.Hout}×${F}`, ox + S / 2 + nsl * od * 0.5, base + 34, '#e8eefc', 19, 'center', 800);
    txt(c, t('volMaps'), ox + S / 2 + nsl * od * 0.5, base + 60, '#9fb0d0', 14, 'center', 700);
  });
  const volStrip = view($('volStrip'), () => {
    const { c, w, h } = prep($('volStrip'));
    if (!VOL.maps) volBuild();
    const n = VOL.maps.length, gap = 6, sz = Math.min(h - 22, (w - gap * (n - 1)) / n), ox = (w - (sz * n + gap * (n - 1))) / 2;
    VOL.maps.forEach((m, q) => {
      const x = ox + q * (sz + gap);
      cells(c, x, 4, sz, sz, m, VOL.src.O, VOL.src.O, MAGMA);
      c.strokeStyle = q === VOL.f % n ? C.TEAL : '#2b3b5c'; c.lineWidth = q === VOL.f % n ? 2 : 1; c.strokeRect(x, 4, sz, sz);
      txt(c, '#' + (q + 1), x + sz / 2, 4 + sz + 13, '#8d9db9', 10, 'center', 700);
    });
  });
  pointer($('volStrip'), { down: (x) => { const r = $('volStrip').getBoundingClientRect(), n = VOL.maps.length, gap = 6, sz = Math.min(r.height - 22, (r.width - gap * (n - 1)) / n), ox = (r.width - (sz * n + gap * (n - 1))) / 2, q = Math.floor((x - ox) / (sz + gap)); if (q >= 0 && q < n) { VOL.f = q; VOL.pos = 0; volV.dirty = volStrip.dirty = true; } return false; } });
  function volUpdate() {
    const P = VP[VOL.preset], k = VOL.k, Cn = P.C, F = VOL.F, Ho = VOL.Hout, params = (k * k * Cn + 1) * F;
    readouts($('volRo'), [['volRoIn', `${P.H}×${P.H}×${Cn}`], ['volRoOut', `${Ho}×${Ho}×${F}`], ['chRoP', params.toLocaleString('en-US')], ['volRoMac', (Ho * Ho * k * k * Cn * F).toLocaleString('en-US')]]);
    $('volBadge').textContent = `${P.H}×${P.H}×${Cn} → ${Ho}×${Ho}×${F}`;
    const p = VOL.pad;
    say($('volSay'), t('volSayT'), t('volSay', { H: P.H, C: Cn, F, k, s: VOL.s, p, Ho, params: params.toLocaleString('en-US') }),
      `H_{out}=\\Big\\lfloor\\tfrac{${P.H}+2\\cdot${p}-${k}}{${VOL.s}}\\Big\\rfloor+1=${Ho},\\qquad \\#\\text{params}=(K_hK_wC_{in}+1)\\,C_{out}=(${k}\\cdot${k}\\cdot${Cn}+1)\\cdot${F}=${params}`);
    volV.dirty = volStrip.dirty = true;
  }
  const volRebuild = () => { VOL.maps = null; VOL.pos = 0; VOL.f = 0; volBuild(); volUpdate(); };
  seg('volIn', 'cifar', (v) => { VOL.preset = v; volRebuild(); });
  seg('volF', '16', (v) => { VOL.F = +v; volRebuild(); });
  seg('volK', '3', (v) => { VOL.k = +v; volRebuild(); });
  seg('volS', '1', (v) => { VOL.s = +v; volRebuild(); });
  seg('volPad', 'same', (v) => { VOL.same = v === 'same'; volRebuild(); });
  tickers.push(() => {
    if (!volV.visible || !VOL.maps) return;
    const O = VOL.src.O;
    VOL.pos += Math.max(1, Math.round(O / 5));
    if (VOL.pos >= O * O) { VOL.pos = 0; VOL.f = (VOL.f + 1) % VOL.maps.length; volStrip.dirty = true; }
    volV.dirty = true;
  });
  onImg(volRebuild);
  volBuild(); volUpdate();
  refreshers.push(volUpdate);

  /* ===================================== 6.5 A REAL PHOTO THROUGH A KERNEL BANK */
  const RL = { src: 'cat', k: 0, relu: true, pos: 0, play: true, speed: 24, img: null, N: 96, maps: null, hover: false };
  function rlBuild() {
    if (RL.src === 'digit') { const d = digit28(RL.digit || 5, 777 + (RL.digit || 5)); RL.N = 28; RL.img = d.map((v) => Math.round(v * 255)); }
    else { const el = RL.src === 'upload' && IMG.upload ? IMG.upload : IMG.cat; if (!el) return; RL.N = 96; RL.img = grab(el, 96).gray; }
    RL.maps = KB.map((b) => conv3(RL.img, RL.N, b.k));
    RL.pos = 0;
  }
  const rlShow = (v, s) => (RL.relu ? MAGMA(Math.max(0, v) / s) : SIGNED(0.5 + 0.5 * v / s));
  const rlV = view($('rlCanvas'), () => {
    const { c, w, h } = prep($('rlCanvas'));
    if (!RL.maps) { txt(c, '…', w / 2, h / 2, '#8d9db9', 14, 'center'); return; }
    const N = RL.N, S = Math.min(h - 46, w * 0.34), y0 = 30, ix = 10, fx = w - S - 10, m = RL.maps[RL.k], sc = RL.relu ? maxAbs(m.map((v) => Math.max(0, v))) : maxAbs(m);
    const i = Math.floor(RL.pos / N), j = RL.pos % N, cs = S / N;
    txt(c, t('rlInput', { n: N }), ix + S / 2, 18, '#e8eefc', 13, 'center', 800);
    txt(c, t('rlFmap', { name: t('kb_' + KB[RL.k].id) }) + (RL.relu ? ' + ReLU' : ''), fx + S / 2, 18, '#e8eefc', 13, 'center', 800);
    cells(c, ix, y0, S, S, RL.img, N, N, (v) => GRAY(v / 255));
    const shown = RL.hover ? m : m.map((v, q) => (q <= RL.pos ? v : NaN));
    cells(c, fx, y0, S, S, shown, N, N, (v) => (isNaN(v) ? [14, 20, 34] : rlShow(v, sc)));
    c.strokeStyle = '#2b3b5c'; c.strokeRect(ix, y0, S, S); c.strokeRect(fx, y0, S, S);
    // window and the output pixel
    c.save(); c.strokeStyle = C.YEL; c.lineWidth = 2; c.shadowColor = C.YEL; c.shadowBlur = 8;
    c.strokeRect(ix + (j - 1) * cs, y0 + (i - 1) * cs, Math.max(6, 3 * cs), Math.max(6, 3 * cs)); c.strokeRect(fx + j * cs - 1, y0 + i * cs - 1, Math.max(4, cs + 2), Math.max(4, cs + 2)); c.restore();
    // zoom in the middle: patch ⊙ kernel = value
    const zx = ix + S + 18, zw = fx - zx - 18, z = Math.min(30, zw / 7.4), k = KB[RL.k].k, patch = [];
    for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { const yy = i + u - 1, xx = j + v - 1; patch.push(yy >= 0 && yy < N && xx >= 0 && xx < N ? RL.img[yy * N + xx] : 0); }
    const pyy = y0 + S / 2 - z * 1.5 - 10, px0 = zx + (zw - (z * 6.6 + 10)) / 2;
    for (let q = 0; q < 9; q++) cell(c, px0 + (q % 3) * z, pyy + Math.floor(q / 3) * z, z, Math.round(patch[q]), { fill: rgba(GRAY(patch[q] / 255), 0.95), color: patch[q] > 140 ? '#111' : '#fff', edge: '#3a4d74' });
    txt(c, '⊙', px0 + z * 3.3, pyy + z * 1.5 + 5, '#9fb0d0', 16, 'center', 800);
    for (let q = 0; q < 9; q++) cell(c, px0 + z * 3.6 + (q % 3) * z, pyy + Math.floor(q / 3) * z, z, +k[q].toFixed(2), { fill: '#3a3320', edge: '#ffcb5788', color: '#ffe6a8' });
    line(c, ix + (j + 2) * cs, y0 + i * cs, px0 - 4, pyy + z * 1.5, 'rgba(255,203,87,.3)', 1, [3, 3]);
    const val = m[RL.pos];
    txt(c, `= ${num(val, 0)}`, zx + zw / 2, pyy + z * 3 + 24, C.YEL, 17, 'center', 800);
    if (RL.relu) txt(c, `ReLU → ${num(Math.max(0, val), 0)}`, zx + zw / 2, pyy + z * 3 + 44, C.TEAL, 13, 'center', 800);
    txt(c, `(${i}, ${j})`, zx + zw / 2, pyy - 12, '#8d9db9', 11.5, 'center', 700);
  });
  const rlGal = view($('rlGal'), () => {
    const { c, w, h } = prep($('rlGal'));
    if (!RL.maps) return;
    const n = KB.length, gap = 10, sz = Math.min(h - 24, (w - gap * (n - 1)) / n), ox = (w - (sz * n + gap * (n - 1))) / 2;
    RL.gal = { ox, sz, gap };
    RL.maps.forEach((m, q) => {
      const x = ox + q * (sz + gap), sc = RL.relu ? maxAbs(m.map((v) => Math.max(0, v))) : maxAbs(m);
      cells(c, x, 2, sz, sz, m, RL.N, RL.N, (v) => rlShow(v, sc));
      c.strokeStyle = q === RL.k ? C.YEL : '#2b3b5c'; c.lineWidth = q === RL.k ? 2.5 : 1; c.strokeRect(x, 2, sz, sz);
      txt(c, t('kb_' + KB[q].id), x + sz / 2, 2 + sz + 15, q === RL.k ? C.YEL : '#8d9db9', 11, 'center', 700);
    });
  });
  pointer($('rlGal'), { down: (x) => { const g = RL.gal; if (!g) return false; const q = Math.floor((x - g.ox) / (g.sz + g.gap)); if (q >= 0 && q < KB.length) { RL.k = q; RL.pos = 0; RL.play = true; rlUpdate(); } return false; } });
  pointer($('rlCanvas'), {
    hover: (x, y) => {
      const r = $('rlCanvas').getBoundingClientRect(), S = Math.min(r.height - 46, r.width * 0.34), fx = r.width - S - 10;
      for (const ox of [10, fx]) if (x >= ox && x < ox + S && y >= 30 && y < 30 + S) { RL.hover = true; RL.play = false; RL.pos = Math.floor(((y - 30) / S) * RL.N) * RL.N + Math.floor(((x - ox) / S) * RL.N); rlUpdate(); return; }
    },
    leave: () => { if (RL.hover) { RL.hover = false; rlUpdate(); } },
  });
  function rlUpdate() {
    playBtn($('rlPlay'), RL.play, 'rlScan');
    const kk = KB[RL.k].k;
    say($('rlSay'), t('kb_' + KB[RL.k].id), t('kbD_' + KB[RL.k].id), `K=\\begin{bmatrix}${[0, 1, 2].map((u) => kk.slice(u * 3, u * 3 + 3).map((v) => +v.toFixed(3)).join('&')).join('\\\\')}\\end{bmatrix}`);
    rlV.dirty = rlGal.dirty = true;
  }
  seg('rlSrc', 'cat', (v) => { if (v === 'upload' && !IMG.upload) { $('rlFile').click(); return; } RL.src = v; if (v === 'digit') RL.digit = ((RL.digit || 4) % 9) + 1; rlBuild(); RL.play = true; rlUpdate(); });
  $('rlFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const im = new Image(); im.onload = () => { IMG.upload = im; RL.src = 'upload'; $('rlSrc').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === 'upload')); rlBuild(); RL.play = true; rlUpdate(); };
    im.src = URL.createObjectURL(f);
  });
  $('rlPlay').addEventListener('click', () => { RL.play = !RL.play; if (RL.play && RL.pos >= RL.N * RL.N - 1) RL.pos = 0; rlUpdate(); });
  $('rlAll').addEventListener('click', () => { RL.play = false; RL.pos = RL.N * RL.N - 1; rlUpdate(); });
  $('rlRelu').addEventListener('change', (e) => { RL.relu = e.target.checked; rlUpdate(); });
  slider('rlSpeed', (v) => `${v}×`, (v) => { RL.speed = v; });
  tickers.push(() => {
    if (!RL.play || !RL.maps || !near($('simReal'))) return;
    RL.pos += Math.max(1, Math.round((RL.speed * RL.N) / 96));
    if (RL.pos >= RL.N * RL.N - 1) { RL.pos = RL.N * RL.N - 1; RL.play = false; rlUpdate(); }
    rlV.dirty = true;
  });
  onImg(() => { if (RL.src !== 'digit') { rlBuild(); rlUpdate(); } });
  refreshers.push(rlUpdate);
  rlUpdate();

  /* ========================================= 6.8 THE WHOLE PIPELINE, INPUT → LOSS → UPDATE */
  const CXR = () => window.NNCnn.CX;
  const PIPE = { seed: 1, d: 3, x: null, f: null, g: null };
  const PSTEPS = ['in', 'conv1', 'relu1', 'pool1', 'conv2', 'pool2', 'flat', 'dense', 'soft', 'loss', 'back', 'update'];
  function pipeSample() {
    const CX = CXR();
    if (CX.te.length) { const s = CX.te[(PIPE.seed * 37) % CX.te.length]; PIPE.x = s.x; PIPE.d = s.y; }
    else { PIPE.d = PIPE.seed % 10; PIPE.x = digit28(PIPE.d, 5150 + PIPE.seed); }
  }
  function pipeRun() {
    const net = CXR().net;
    if (!PIPE.x) pipeSample();
    PIPE.f = net.forward(PIPE.x);
    // gradients on a copy, so the network that is training in 6.7 is not touched
    const tmp = new NN.TinyCNN({ seed: 1 });
    tmp.params.forEach((p, i) => p.set(net.params[i]));
    tmp.backward(tmp.forward(PIPE.x), PIPE.d);
    PIPE.g = tmp.grads;
  }
  const pS = stepper('pp', () => PSTEPS.length, () => ppUpdate());
  const ppV = view($('ppCanvas'), () => {
    const { c, w, h } = prep($('ppCanvas')), st = PSTEPS[pS.i], f = PIPE.f;
    if (!f) return;
    // the pipeline strip
    const labels = [['28×28×1', 'in'], ['26×26×6', 'conv1'], ['ReLU', 'relu1'], ['13×13×6', 'pool1'], ['11×11×12', 'conv2'], ['5×5×12', 'pool2'], ['300', 'flat'], ['10', 'dense'], ['p', 'soft'], ['L', 'loss']];
    const sw = (w - 20) / labels.length;
    labels.forEach(([lb, id], q) => {
      const x = 10 + q * sw, on = id === st || (st === 'back' && q >= 0) || st === 'update';
      const cur = id === st;
      rrect(c, x + 3, 6, sw - 6, 34, 8); c.fillStyle = cur ? '#2a3a68' : '#121a2c'; c.fill(); c.strokeStyle = cur ? C.YEL : st === 'back' ? 'rgba(255,93,158,.5)' : '#2b3b5c'; c.lineWidth = cur ? 2 : 1; c.stroke();
      txt(c, lb, x + sw / 2, 28, on || cur ? '#e8eefc' : '#7a8aa8', Math.min(12, sw * 0.14), 'center', 800);
      if (q < labels.length - 1) txt(c, st === 'back' ? '←' : '→', x + sw, 28, st === 'back' ? C.PINK : '#5d6b88', 12, 'center', 800);
    });
    const top = 58, H = h - top - 10, cxw = w;
    const grid = (arr, n, S, x, y, colf) => { cells(c, x, y, S, S, arr, n, n, colf); c.strokeStyle = '#2b3b5c'; c.lineWidth = 1; c.strokeRect(x, y, S, S); };
    const maps = (src, C, n, x0, y0, W, Hh, colf, cols) => {
      const per = n * n, cl = cols || C, rows = Math.ceil(C / cl), gap = 8, S = Math.min((W - gap * (cl - 1)) / cl, (Hh - gap * (rows - 1)) / rows);
      for (let q = 0; q < C; q++) { const sl = src.subarray(q * per, (q + 1) * per), s = maxAbs(sl); grid(sl, n, S, x0 + (q % cl) * (S + gap), y0 + Math.floor(q / cl) * (S + gap), (v) => colf(v, s)); }
      return S;
    };
    const sgn = (v, s) => SIGNED(0.5 + 0.5 * v / s), mag = (v, s) => MAGMA(Math.max(0, v) / s);
    const bars = (vals, x, y, W, Hh, colf, lab, hi, fixed) => {
      const n = vals.length, bw = W / n, m = fixed || Math.max(1e-9, ...vals.map(Math.abs)), zero = Math.min(...vals) < 0 ? y + Hh / 2 : y + Hh;
      vals.forEach((v, q) => { const bh = (Math.abs(v) / m) * (zero === y + Hh ? Hh : Hh / 2); c.fillStyle = colf(v, q); c.fillRect(x + q * bw + 1, v >= 0 ? zero - bh : zero, Math.max(1, bw - 2), bh); if (lab) txt(c, lab(q), x + q * bw + bw / 2, y + Hh + 14, q === hi ? C.YEL : '#8d9db9', 11, 'center', 800); });
      line(c, x, zero, x + W, zero, '#3a4d74', 1);
    };
    const S0 = Math.min(H - 20, cxw * 0.22);
    if (st === 'in') {
      grid(f.x, 28, S0, 30, top + 6, (v) => GRAY(v));
      const mini = PIPE.x.slice(28 * 10 + 8, 28 * 10 + 16);
      txt(c, t('ppInLbl', { d: PIPE.d }), 50 + S0, top + 30, '#e8eefc', 15, 'left', 800);
      txt(c, t('ppInNums'), 50 + S0, top + 56, '#9fb0d0', 12.5, 'left', 600);
      txt(c, '[' + Array.from(mini).map((v) => v.toFixed(2)).join(', ') + ', …]', 50 + S0, top + 82, '#7fb7ff', 12, 'left', 600);
    } else if (st === 'conv1' || st === 'relu1') {
      const net = CXR().net, kS = Math.min(46, H / 7);
      for (let q = 0; q < 6; q++) { const kk = net.w1.subarray(q * 9, q * 9 + 9), s = maxAbs(kk); grid(kk, 3, kS, 20, top + q * (kS + 6), (v) => sgn(v, s)); }
      txt(c, t('ppKernels'), 20 + kS / 2, h - 2, '#ffcb57', 11, 'center', 800);
      if (st === 'conv1') maps(f.c1, 6, 26, 40 + kS + 30, top, w - kS - 90, H - 10, sgn, 3);
      else { const half = (w - kS - 100) / 2; maps(f.c1, 6, 26, 40 + kS + 30, top, half - 10, H - 10, sgn, 2); arrow(c, 40 + kS + 30 + half - 6, top + H / 2, 40 + kS + 30 + half + 18, top + H / 2, C.TEAL, 2.5, 9); txt(c, 'ReLU', 40 + kS + 30 + half + 6, top + H / 2 - 10, C.TEAL, 12, 'center', 800); maps(f.r1, 6, 26, 40 + kS + 60 + half, top, half - 10, H - 10, mag, 2); }
    } else if (st === 'pool1') {
      const half = (w - 80) / 2; maps(f.r1, 6, 26, 20, top, half - 20, H - 10, mag, 3); arrow(c, 20 + half - 10, top + H / 2, 20 + half + 20, top + H / 2, C.TEAL, 2.5, 9); maps(f.p1, 6, 13, 40 + half, top, half - 20, H - 10, mag, 3);
    } else if (st === 'conv2') {
      maps(f.p1, 6, 13, 20, top, w * 0.3, H - 10, mag, 2); arrow(c, w * 0.33, top + H / 2, w * 0.38, top + H / 2, C.TEAL, 2.5, 9); maps(f.c2, 12, 11, w * 0.4, top, w * 0.58, H - 10, sgn, 6);
    } else if (st === 'pool2') {
      maps(f.r2, 12, 11, 20, top, w * 0.44, H - 10, mag, 4); arrow(c, w * 0.47, top + H / 2, w * 0.52, top + H / 2, C.TEAL, 2.5, 9); maps(f.p2, 12, 5, w * 0.54, top, w * 0.44, H - 10, mag, 4);
    } else if (st === 'flat') {
      maps(f.p2, 12, 5, 20, top, w * 0.3, H * 0.55, mag, 4);
      const s = maxAbs(f.p2); bars(Array.from(f.p2), 20, top + H * 0.68, w - 40, H * 0.26, (v) => rgba(MAGMA(Math.max(0, v) / s), 1));
      txt(c, t('ppFlatLbl'), w * 0.36, top + 30, '#e8eefc', 14, 'left', 800);
    } else if (st === 'dense' || st === 'soft' || st === 'loss' || st === 'back' || st === 'update') {
      const pred = f.probs.indexOf(Math.max(...f.probs)), bw = w * 0.42;
      if (st === 'dense') bars(Array.from(f.logits), 40, top + 10, bw, H - 50, (v) => (v >= 0 ? C.BLUE : C.ORANGE), (q) => q, PIPE.d);
      else if (st === 'soft' || st === 'loss') bars(Array.from(f.probs), 40, top + 10, bw, H - 50, (v, q) => (q === PIPE.d ? C.TEAL : '#5d6b88'), (q) => q, PIPE.d, 1);
      else { const dz = Array.from(f.probs).map((p, q) => p - (q === PIPE.d ? 1 : 0)); bars(dz, 40, top + 10, bw, H - 50, (v) => (v >= 0 ? C.PINK : C.TEAL), (q) => q, PIPE.d, 1); }
      const tx = 70 + bw;
      if (st === 'dense') txt(c, t('ppLogits'), tx, top + 30, '#e8eefc', 14, 'left', 800);
      if (st === 'soft') { txt(c, t('ppProbs'), tx, top + 30, '#e8eefc', 14, 'left', 800); txt(c, t('ppPred', { p: pred, q: Math.round(f.probs[pred] * 100) }), tx, top + 56, C.TEAL, 13, 'left', 700); }
      if (st === 'loss') {
        const L = -Math.log(Math.max(1e-7, f.probs[PIPE.d]));
        txt(c, `p(y=${PIPE.d}) = ${num(f.probs[PIPE.d], 3)}`, tx, top + 34, '#e8eefc', 16, 'left', 800);
        txt(c, `L = −log ${num(f.probs[PIPE.d], 3)} = ${num(L, 3)}`, tx, top + 64, C.YEL, 18, 'left', 800);
        txt(c, t('ppSameMlp'), tx, top + 96, C.TEAL, 13, 'left', 700);
      }
      if (st === 'back' && PIPE.g) {
        txt(c, t('ppDz'), tx, top + 22, '#ff8fb8', 13, 'left', 800);
        const g1 = PIPE.g[0], kS = Math.min(40, (w - tx - 20) / 7.5), net = CXR().net;
        txt(c, t('ppKgrad'), tx, top + 50, '#e8eefc', 12, 'left', 700);
        for (let q = 0; q < 6; q++) {
          const kk = net.w1.subarray(q * 9, q * 9 + 9), gg = g1.subarray(q * 9, q * 9 + 9), s1 = maxAbs(kk), s2 = maxAbs(gg) || 1;
          cells(c, tx + q * (kS + 8), top + 60, kS, kS, kk, 3, 3, (v) => sgn(v, s1));
          cells(c, tx + q * (kS + 8), top + 68 + kS, kS, kS, gg, 3, 3, (v) => SIGNED(0.5 + 0.5 * v / s2));
        }
        txt(c, 'K', tx - 12, top + 60 + kS / 2 + 4, '#ffcb57', 12, 'right', 800);
        const gmax = maxAbs(g1);
        txt(c, t('ppGmax', { g: gmax < 1e-3 ? gmax.toExponential(1) : num(gmax, 3) }), tx, top + 96 + kS * 2, '#9fb0d0', 12, 'left', 700);
        if (-Math.log(Math.max(1e-7, f.probs[PIPE.d])) < 0.02) txt(c, t('ppTiny'), tx, top + 120 + kS * 2, C.YEL, 12, 'left', 700);
        txt(c, '∂L/∂K', tx - 6, top + 68 + kS * 1.5 + 4, '#ff8fb8', 11, 'right', 800);
      }
      if (st === 'update') {
        const cmp = CMP;
        if (cmp.mlp.curve.length || cmp.cnn.curve.length) {
          drawCurve(c, tx - 10, top, w - tx, H - 4, cmp);
        } else txt(c, t('cmpHint'), tx, top + 40, '#9fb0d0', 13, 'left', 700);
      }
    }
  });
  /* a small loss plot drawn into part of a canvas */
  function drawCurve(c, x, y, W, H, cmp) {
    rrect(c, x, y, W, H, 10); c.fillStyle = '#0b1222'; c.fill(); c.strokeStyle = '#1e2b45'; c.stroke();
    const L = 36, T = 30, pw = W - L - 12, ph = H - T - 26, all = cmp.mlp.curve.concat(cmp.cnn.curve), ymax = Math.max(0.5, ...all) * 1.05;
    for (let k = 0; k <= 3; k++) { const yy = y + T + ph - (k / 3) * ph; line(c, x + L, yy, x + L + pw, yy, 'rgba(112,137,184,.12)', 1); txt(c, num((ymax * k) / 3, 1), x + L - 5, yy + 4, '#6c7c9a', 10, 'right'); }
    [[cmp.mlp.curve, C.ORANGE, t('cmpMlp')], [cmp.cnn.curve, C.TEAL, t('cmpCnn')]].forEach(([d, col, name], q) => {
      if (d.length > 1) { c.beginPath(); d.forEach((v, i) => { const xx = x + L + (i / CMP_PTS) * pw, yy = y + T + ph - (v / ymax) * ph; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); }); c.strokeStyle = col; c.lineWidth = 2.2; c.stroke(); }
      line(c, x + L + 4 + q * (pw / 2), y + 14, x + L + 20 + q * (pw / 2), y + 14, col, 2.2); txt(c, name, x + L + 24 + q * (pw / 2), y + 18, '#aab8d2', 10.5);
    });
    txt(c, t('cmpY'), x + L, y + T - 4, '#6c7c9a', 10);
    txt(c, t('cmpX'), x + L + pw, y + H - 6, '#6c7c9a', 10, 'right');
  }
  function ppUpdate() {
    if (!PIPE.f) pipeRun();
    const st = PSTEPS[pS.i], f = PIPE.f, L = -Math.log(Math.max(1e-7, f.probs[PIPE.d]));
    $('ppCount').textContent = `${pS.i + 1} / ${PSTEPS.length}`;
    $('ppPrev').disabled = pS.i === 0; $('ppNext').disabled = pS.i >= PSTEPS.length - 1;
    const TEX = {
      conv1: 'Y_{c}=b_c+K_c\\ast X,\\quad c=1..6',
      relu1: '\\mathrm{ReLU}(y)=\\max(0,y)',
      pool1: 'P_{ij}=\\max(Y_{2i,2j},Y_{2i,2j+1},Y_{2i+1,2j},Y_{2i+1,2j+1})',
      conv2: 'Y_{c}=b_c+\\sum_{k=1}^{6}K_{c,k}\\ast P_k,\\quad c=1..12',
      flat: '\\mathbf h=\\mathrm{vec}(P^{(2)})\\in\\mathbb R^{300}',
      dense: '\\mathbf z=W\\mathbf h+\\mathbf b,\\quad W\\in\\mathbb R^{10\\times300}',
      soft: 'p_j=\\frac{e^{z_j}}{\\sum_k e^{z_k}}',
      loss: `L=-\\log p_{y}=-\\log ${num(f.probs[PIPE.d], 3)}=${num(L, 3)}`,
      back: '\\frac{\\partial L}{\\partial \\mathbf z}=\\mathbf p-\\mathbf y,\\qquad \\frac{\\partial L}{\\partial K_{uv}}=\\sum_{i,j}\\delta_{ij}\\,X_{i+u,\\,j+v}',
      update: 'K\\leftarrow K-\\eta\\,\\frac{\\partial L}{\\partial K},\\qquad W\\leftarrow W-\\eta\\,\\frac{\\partial L}{\\partial W}',
    };
    say($('ppSay'), t('ppT_' + st), t('ppB_' + st, { d: PIPE.d }), TEX[st] || '');
    const pred = f.probs.indexOf(Math.max(...f.probs)), acc = CXR().testAcc;
    readouts($('ppRo'), [['ppRoY', String(PIPE.d)], ['ppRoPred', `${pred} (${Math.round(f.probs[pred] * 100)}%)`], ['ppRoL', num(L, 3)], ['ppRoNet', acc == null ? t('ppUntrained') : U.pct(acc)]]);
    ppV.dirty = true;
  }
  $('ppNew').addEventListener('click', () => { PIPE.seed++; pipeSample(); pipeRun(); ppUpdate(); });
  $('ppShift').addEventListener('click', () => {
    PIPE.seed++; pipeSample();
    const r = NN.rng(PIPE.seed * 13), a = PIPE.x, o = new Float32Array(784), dx = (r() < 0.5 ? -1 : 1) * (3 + Math.floor(r() * 3)), dy = (r() < 0.5 ? -1 : 1) * (2 + Math.floor(r() * 3));
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const sy = y - dy, sx = x - dx; o[y * 28 + x] = sy >= 0 && sy < 28 && sx >= 0 && sx < 28 ? a[sy * 28 + sx] : 0; }
    PIPE.x = o; pipeRun(); ppUpdate();
  });
  // refresh with the latest weights when the explainer network has been trained
  let ppLastSeen = -1;
  tickers.push(() => {
    if (!near($('simPipe'))) return;
    const CX = CXR();
    if (CX.seen !== ppLastSeen && !CX.run) { ppLastSeen = CX.seen; pipeRun(); ppUpdate(); }
  });

  /* MLP vs CNN on the same digits, with the same loss (softmax cross-entropy) and the same optimiser (Adam) */
  const CMP_N = 3000, CMP_PTS = 30;
  const CMP = { run: false, data: null, mlp: { curve: [] }, cnn: { curve: [] }, seen: 0, acc: null };
  class SoftMLP {
    constructor(H, seed) {
      const r = NN.rng(seed), he = (n, fi) => Float32Array.from({ length: n }, () => NN.gauss(r) * Math.sqrt(2 / fi));
      this.H = H; this.W1 = he(H * 784, 784); this.b1 = new Float32Array(H); this.W2 = he(10 * H, H); this.b2 = new Float32Array(10);
      this.P = [this.W1, this.b1, this.W2, this.b2]; this.G = this.P.map((p) => new Float32Array(p.length)); this.M = this.P.map((p) => new Float32Array(p.length)); this.V = this.P.map((p) => new Float32Array(p.length)); this.t = 0;
    }
    forward(x) {
      const H = this.H, h = new Float32Array(H), z = new Float32Array(10);
      for (let j = 0; j < H; j++) { let s = this.b1[j]; const o = j * 784; for (let i = 0; i < 784; i++) s += this.W1[o + i] * x[i]; h[j] = s > 0 ? s : 0; }
      for (let k = 0; k < 10; k++) { let s = this.b2[k]; for (let j = 0; j < H; j++) s += this.W2[k * H + j] * h[j]; z[k] = s; }
      return { x, h, p: NN.softmax(z) };
    }
    backward(f, y) {
      const H = this.H, [gW1, gb1, gW2, gb2] = this.G, dh = new Float32Array(H);
      for (let k = 0; k < 10; k++) { const d = f.p[k] - (k === y ? 1 : 0); gb2[k] += d; for (let j = 0; j < H; j++) { gW2[k * H + j] += d * f.h[j]; dh[j] += d * this.W2[k * H + j]; } }
      for (let j = 0; j < H; j++) { if (f.h[j] <= 0) continue; const d = dh[j], o = j * 784; gb1[j] += d; for (let i = 0; i < 784; i++) if (f.x[i]) gW1[o + i] += d * f.x[i]; }
      return -Math.log(Math.max(1e-7, f.p[y]));
    }
    step(B, lr) {
      this.t++; const c1 = 1 - Math.pow(0.9, this.t), c2 = 1 - Math.pow(0.999, this.t);
      this.P.forEach((p, q) => { const g = this.G[q], m = this.M[q], v = this.V[q]; for (let i = 0; i < p.length; i++) { const gi = g[i] / B; m[i] = 0.9 * m[i] + 0.1 * gi; v[i] = 0.999 * v[i] + 0.001 * gi * gi; p[i] -= (lr * m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); g[i] = 0; } });
    }
  }
  function cmpStart() {
    if (!CMP.data) {
      // realistic digits: shifted by up to ±5 pixels and noisy, as in a real scan
      const mk = (seed, i) => { const r = NN.rng(seed), a = digit28(i % 10, seed), o = new Float32Array(784), dx = Math.round((r() - 0.5) * 10), dy = Math.round((r() - 0.5) * 10);
        for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const sy = y - dy, sx = x - dx; o[y * 28 + x] = Math.min(1, Math.max(0, (sy >= 0 && sy < 28 && sx >= 0 && sx < 28 ? a[sy * 28 + sx] : 0) + NN.gauss(r) * 0.1)); }
        return { x: o, y: i % 10 }; };
      CMP.data = Array.from({ length: CMP_N }, (_, i) => mk(424242 + i * 7919, i));
      CMP.test = Array.from({ length: 400 }, (_, i) => mk(919191 + i * 104729, i));
    }
    CMP.mlp = { net: new SoftMLP(64, 5), curve: [], run: 0, ema: null };
    CMP.cnn = { net: new NN.TinyCNN({ seed: 5 }), curve: [], run: 0, ema: null };
    CMP.seen = 0; CMP.acc = null; CMP.run = true;
    pS.go(PSTEPS.length - 1);
  }
  function cmpTick() {
    const t0 = performance.now(), per = (2 * CMP_N) / CMP_PTS;
    while (performance.now() - t0 < 12 && CMP.seen < 2 * CMP_N) {
      for (const m of [CMP.mlp, CMP.cnn]) {
        for (let b = 0; b < 16; b++) { const s = CMP.data[(CMP.seen + b) % CMP_N], f = m.net.forward(s.x), L = m.net.backward(f, s.y); m.ema = m.ema == null ? L : m.ema * 0.97 + L * 0.03; }
        m.net.step(16, m === CMP.cnn ? 0.003 : 0.002);
      }
      CMP.seen += 16;
      if (Math.floor(CMP.seen / per) > Math.floor((CMP.seen - 16) / per)) { CMP.mlp.curve.push(CMP.mlp.ema); CMP.cnn.curve.push(CMP.cnn.ema); }
    }
    if (CMP.seen >= 2 * CMP_N) {
      const acc = (net, isC) => CMP.test.reduce((s, q) => { const p = isC ? net.forward(q.x).probs : net.forward(q.x).p; return s + (p.indexOf(Math.max(...p)) === q.y ? 1 : 0); }, 0) / CMP.test.length;
      CMP.acc = [acc(CMP.mlp.net, false), acc(CMP.cnn.net, true)]; CMP.run = false;
    }
  }
  $('cmpBtn').addEventListener('click', cmpStart);
  tickers.push(() => {
    if (!CMP.run || !near($('simPipe'))) return;
    cmpTick(); ppV.dirty = true;
    if (!CMP.run || CMP.seen % 320 === 0) cmpReadouts();
  });
  function cmpReadouts() {
    const last = (m) => (m.curve.length ? num(m.curve[m.curve.length - 1], 3) : '—');
    readouts($('cmpRo'), [['cmpMlpL', last(CMP.mlp)], ['cmpCnnL', last(CMP.cnn)], ['cmpMlpA', CMP.acc ? U.pct(CMP.acc[0]) : '—'], ['cmpCnnA', CMP.acc ? U.pct(CMP.acc[1]) : '—']]);
  }
  cmpReadouts();
  refreshers.push(() => { ppUpdate(); cmpReadouts(); });
  window.__pp = { go: (i) => pS.go(i), CMP };
  window.__dr = DR; window.__rl = RL; window.__vol = VOL;
})();
