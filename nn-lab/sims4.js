/* NN Lab — step-by-step lessons: stride / padding / pooling (6.1), multi-channel convolution (6.3)
 * and transfer learning with a live experiment (chapter 7).
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, U = window.NNUI, { $, t, num, readouts, renderTex, prep, txt, line, rrect, arrow, rgba, hex, C, cells, view, tickers, refreshers, seg, near, plot } = U;
  const now = () => performance.now() / 1000;
  const fmt = (v) => (Number.isInteger(v) ? String(v) : (+v.toFixed(1)).toString());
  const paren = (v) => (v < 0 ? `(${fmt(v)})` : fmt(v));
  const GRAY = (v) => { const g = Math.max(0, Math.min(1, v)) * 235 + 10; return [g, g, g + 6]; };
  /* a dark rounded cell with a centred number */
  function cell(c, x, y, s, label, o = {}) {
    const r = Math.min(7, s * 0.18);
    rrect(c, x + 1.5, y + 1.5, s - 3, s - 3, r);
    c.fillStyle = o.fill || '#17223b'; c.fill();
    c.lineWidth = o.lw || 1; c.strokeStyle = o.edge || '#2b3b5c';
    if (o.dash) c.setLineDash(o.dash);
    c.stroke(); c.setLineDash([]);
    if (label != null && label !== '') txt(c, String(label), x + s / 2, y + s / 2 + 0.5, o.color || '#dce6fb', Math.max(9, Math.min(17, s * (String(label).length > 3 ? 0.3 : 0.38))), 'center', o.weight || 700, 'middle');
  }
  function stepper(prefix, getN, onChange) {
    const st = { i: 0, play: false, last: 0 };
    const go = (i) => { st.i = Math.max(0, Math.min(getN() - 1, i)); onChange(); };
    $(prefix + 'Prev').addEventListener('click', () => { st.play = false; sync(); go(st.i - 1); });
    $(prefix + 'Next').addEventListener('click', () => { st.play = false; sync(); go(st.i + 1); });
    const sync = () => { $(prefix + 'Play').classList.toggle('playing', st.play); $(prefix + 'Play').textContent = st.play ? t('pause') : t('autoplay'); };
    $(prefix + 'Play').addEventListener('click', () => { st.play = !st.play; if (st.play && st.i >= getN() - 1) st.i = 0; st.last = 0; sync(); onChange(); });
    st.go = go; st.sync = sync;
    st.tick = (el, dt) => {
      if (!st.play || !near(el) || now() - st.last < dt) return;
      st.last = now();
      if (st.i >= getN() - 1) { st.play = false; sync(); return; }
      go(st.i + 1);
    };
    refreshers.push(sync);
    return st;
  }

  window.NNStep = { cell, stepper };

  /* ============================================ 6.1 STRIDE · PADDING · POOLING */
  const ST = { op: 'conv', n: 5, k: 3, s: 1, p: 0, vals: 'idx', w: 'edge', seed: 3 };
  let stData = null;
  function stBuild() {
    const { n, k, s, p } = ST, np = n + 2 * p, O = np >= k ? Math.floor((np - k) / s) + 1 : 0;
    const r = NN.rng(ST.seed), X = [];
    for (let i = 0; i < n * n; i++) X.push(ST.vals === 'idx' ? i + 1 : Math.floor(r() * 10));
    const rk = NN.rng(ST.seed * 31 + k), W = [];
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      W.push(ST.w === 'ones' ? 1 : ST.w === 'rand' ? [-1, 0, 1, 2][Math.floor(rk() * 4)] : k === 3 ? [1, 0, -1][v] : [1, -1][v]);
    }
    const at = (y, x) => (y >= 0 && y < n && x >= 0 && x < n ? X[y * n + x] : 0);
    const patch = (i, j) => { const a = []; for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) a.push(at(i * s + u - p, j * s + v - p)); return a; };
    const Y = [];
    for (let i = 0; i < O; i++) for (let j = 0; j < O; j++) {
      const a = patch(i, j);
      Y.push(ST.op === 'max' ? Math.max(...a) : ST.op === 'avg' ? a.reduce((q, b) => q + b, 0) / a.length : a.reduce((q, b, m) => q + b * W[m], 0));
    }
    const steps = [{ kind: 'input' }, { kind: 'pad' }, { kind: 'kernel' }, { kind: 'size' }];
    for (let q = 0; q < O * O; q++) steps.push({ kind: 'pos', q, i: Math.floor(q / O), j: q % O });
    steps.push({ kind: 'done' });
    stData = { n, k, s, p, np, O, X, W, Y, patch, steps, used: (O - 1) * s + k };
  }
  const stStep = () => stData.steps[Math.min(stS.i, stData.steps.length - 1)];
  const stS = stepper('st', () => stData.steps.length, () => stUpdate());
  const stV = view($('stCanvas'), () => {
    const { c, w, h } = prep($('stCanvas')), D = stData, S = stStep(), K = S.kind;
    const showPad = K !== 'input' && D.p > 0, showOut = K === 'size' || K === 'pos' || K === 'done';
    const top = 34, avail = h - top - 34;
    const cs = Math.min(54, (w * 0.5) / D.np, avail / D.np), gx = Math.max(10, w * 0.27 - (cs * D.np) / 2), gy = top + (avail - cs * D.np) / 2;
    const co = D.O ? Math.min(58, cs * 1.15, (w * 0.3) / D.O, (avail - 30) / D.O) : 0, ox = w * 0.8 - (co * D.O) / 2, oy = top + (avail - 30 - co * D.O) / 2;
    const isPool = ST.op !== 'conv';
    // titles
    txt(c, t('stInput', { n: D.n }) + (showPad ? t('stPadded', { p: D.p, np: D.np }) : ''), gx + (cs * D.np) / 2, 20, '#e8eefc', 15, 'center', 800);
    if (showOut) txt(c, t(isPool ? 'stPooled' : 'stFmap'), ox + (co * D.O) / 2, 20, '#e8eefc', 15, 'center', 800);
    // input grid (+ padding ring)
    for (let y = 0; y < D.np; y++) for (let x = 0; x < D.np; x++) {
      const iy = y - D.p, ix = x - D.p, inside = iy >= 0 && iy < D.n && ix >= 0 && ix < D.n;
      if (!inside && !showPad) continue;
      const unseen = showOut && (y >= D.used || x >= D.used);
      cell(c, gx + x * cs, gy + y * cs, cs, inside ? D.X[iy * D.n + ix] : 0,
        inside ? { fill: unseen ? '#3a1d2a' : '#1b2846', edge: unseen ? '#ff6b6b88' : '#33466e' } : { fill: '#0b1222', edge: '#3a4d74', dash: [3, 3], color: '#5d6f93', weight: 600 });
    }
    if (K === 'pad' && D.p > 0) { c.save(); c.setLineDash([6, 5]); c.strokeStyle = C.TEAL; c.lineWidth = 2; c.strokeRect(gx + 1, gy + 1, cs * D.np - 2, cs * D.np - 2); c.restore(); }
    // window
    const win = (i, j, col, lw, dash) => {
      const x = gx + j * D.s * cs, y = gy + i * D.s * cs;
      c.save(); if (dash) c.setLineDash(dash); c.strokeStyle = col; c.lineWidth = lw; if (!dash) { c.shadowColor = col; c.shadowBlur = 12; }
      rrect(c, x, y, cs * D.k, cs * D.k, 8); c.stroke(); c.restore();
      return [x + (cs * D.k) / 2, y + (cs * D.k) / 2];
    };
    if (K === 'kernel') win(0, 0, C.YEL, 3);
    if (K === 'pos') {
      const { i, j, q } = S;
      // tint covered cells and print kernel weights
      for (let u = 0; u < D.k; u++) for (let v = 0; v < D.k; v++) {
        const x = gx + (j * D.s + v) * cs, y = gy + (i * D.s + u) * cs;
        rrect(c, x + 1.5, y + 1.5, cs - 3, cs - 3, 6); c.fillStyle = 'rgba(119,152,255,.32)'; c.fill();
        if (!isPool) txt(c, '×' + D.W[u * D.k + v], x + cs - 4, y + 11, C.YEL, Math.max(8, cs * 0.2), 'right', 800);
      }
      if (q > 0) {
        const pi = Math.floor((q - 1) / D.O), pj = (q - 1) % D.O, a = win(pi, pj, 'rgba(160,180,220,.45)', 1.5, [5, 4]), b = [gx + j * D.s * cs + (cs * D.k) / 2, gy + i * D.s * cs + (cs * D.k) / 2];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 4) arrow(c, a[0], a[1], b[0] - (b[0] - a[0]) * 0.12, b[1] - (b[1] - a[1]) * 0.12, 'rgba(255,203,87,.85)', 2, 8);
      }
      win(i, j, C.BLUE, 3.5);
      // connectors to the output cell
      const x0 = gx + (j * D.s + D.k) * cs, y0 = gy + i * D.s * cs, tx = ox + j * co, ty = oy + i * co;
      line(c, x0, y0, tx, ty, 'rgba(119,152,255,.35)', 1.2); line(c, x0, y0 + D.k * cs, tx, ty + co, 'rgba(119,152,255,.35)', 1.2);
    }
    // the operator in the middle
    const mx = (gx + cs * D.np + ox) / 2, my = gy + (cs * D.np) / 2;
    if (K !== 'input' && K !== 'pad') {
      if (!isPool) {
        const kc = Math.min(24, (ox - gx - cs * D.np) / (D.k + 2)), kx = mx - (kc * D.k) / 2, ky = my - kc * D.k - 18;
        for (let u = 0; u < D.k; u++) for (let v = 0; v < D.k; v++) cell(c, kx + v * kc, ky + u * kc, kc, D.W[u * D.k + v], { fill: '#3a3320', edge: '#ffcb5788', color: '#ffe6a8' });
        txt(c, t('stKernel', { k: D.k }), mx, ky - 6, '#ffcb57', 11.5, 'center', 700);
      } else txt(c, ST.op === 'max' ? 'max' : 'avg', mx, my - 22, '#ffcb57', 16, 'center', 800);
      if (showOut) arrow(c, mx - 26, my, mx + 26, my, '#9fb0d0', 2.5, 10);
      if (showOut) txt(c, `s = ${D.s}   p = ${D.p}`, mx, my + 22, '#9fb0d0', 11.5, 'center', 700);
    }
    // output grid
    if (showOut) {
      const shownTo = K === 'done' ? Infinity : K === 'pos' ? S.q : -1;
      for (let i = 0; i < D.O; i++) for (let j = 0; j < D.O; j++) {
        const q = i * D.O + j, cur = K === 'pos' && q === S.q, done = q <= shownTo;
        cell(c, ox + j * co, oy + i * co, co, done ? fmt(D.Y[q]) : '', cur ? { fill: '#0f8f7c', edge: C.BLUE, lw: 3, color: '#fff' } : done ? { fill: '#1d4d4a', edge: '#46e4b066', color: '#c8fff0' } : { fill: '#141c2f', edge: '#2b3b5c' });
      }
      txt(c, `${D.O} × ${D.O}`, ox + (co * D.O) / 2, oy + co * D.O + 30, '#e8eefc', 20, 'center', 800);
    }
    if (showOut && D.used - D.p < D.n) txt(c, t('stUnseen'), gx + (cs * D.np) / 2, gy + cs * D.np + 22, '#ff8a8a', 12, 'center', 700);
  });
  function stUpdate() {
    const D = stData, S = stStep(), K = S.kind, k2 = D.k * D.k, isPool = ST.op !== 'conv';
    const total = D.steps.length;
    $('stCount').textContent = `${stS.i + 1} / ${total}`;
    $('stPrev').disabled = stS.i === 0; $('stNext').disabled = stS.i >= total - 1;
    let title = '', body = '', tex = '', calc = '';
    const sizeTex = `O=\\Big\\lfloor\\frac{n+2p-k}{s}\\Big\\rfloor+1=\\Big\\lfloor\\frac{${D.n}+2\\cdot${D.p}-${D.k}}{${D.s}}\\Big\\rfloor+1=${D.O}`;
    if (K === 'input') { title = t('stT_in'); body = t('stB_in', { n: D.n }); }
    else if (K === 'pad') { title = t(D.p ? 'stT_pad' : 'stT_pad0', { p: D.p }); body = t(D.p ? 'stB_pad' : 'stB_pad0', { p: D.p, np: D.np, n: D.n }); }
    else if (K === 'kernel') { title = t(isPool ? 'stT_win' : 'stT_ker'); body = t(isPool ? (ST.op === 'max' ? 'stB_max' : 'stB_avg') : 'stB_ker', { k: D.k, k2 }); }
    else if (K === 'size') {
      title = t('stT_size'); tex = sizeTex;
      body = t('stB_size', { s: D.s, O: D.O, pos: D.O * D.O });
      if ((D.np - D.k) % D.s) body += ' ' + t('stB_floor', { r: D.np - D.k, s: D.s, left: D.np - D.used });
    } else if (K === 'pos') {
      const { i, j, q } = S, a = D.patch(i, j);
      title = t('stT_pos', { q: q + 1, all: D.O * D.O, i, j });
      body = q === 0 ? t('stB_first') : j === 0 ? t('stB_down', { s: D.s }) : t('stB_right', { s: D.s });
      body += ' ' + t('stB_rows', { r0: i * D.s - D.p, r1: i * D.s - D.p + D.k - 1, c0: j * D.s - D.p, c1: j * D.s - D.p + D.k - 1 });
      if (ST.op === 'max') calc = `max(${a.join(', ')}) = <b>${fmt(D.Y[q])}</b>`;
      else if (ST.op === 'avg') calc = `(${a.join(' + ')}) / ${k2} = <b>${fmt(D.Y[q])}</b>`;
      else calc = a.map((v, m) => `${paren(v)}·${paren(D.W[m])}`).join(' + ') + ` = <b>${fmt(D.Y[q])}</b>`;
    } else {
      title = t('stT_done'); tex = sizeTex;
      body = t(isPool ? 'stB_doneP' : 'stB_done', { n: D.n, O: D.O, pos: D.O * D.O, k2, mul: D.O * D.O * k2 });
    }
    $('stSay').innerHTML = `<b class="say-t">${title}</b><p>${body}</p>${tex ? '<div class="math say-m"></div>' : ''}${calc ? `<div class="say-c" dir="ltr">${calc}</div>` : ''}`;
    if (tex) renderTex($('stSay').querySelector('.say-m'), tex);
    readouts($('stRo'), [['stRoIn', `${D.n}×${D.n}`], ['stRoPad', `${D.np}×${D.np}`], ['stRoOut', `${D.O}×${D.O}`], ['stRoMul', isPool ? '—' : String(D.O * D.O * k2)]]);
    $('stBadge').textContent = `⌊(${D.n} + 2·${D.p} − ${D.k}) / ${D.s}⌋ + 1 = ${D.O}`;
    $('stWrap').style.display = isPool ? 'none' : '';
    stV.dirty = true;
  }
  function stReset(keep) { stBuild(); if (!keep) stS.i = Math.min(stS.i, 3); stS.go(stS.i); }
  seg('stOp', 'conv', (v) => { ST.op = v; if (v !== 'conv' && ST.k === 3 && ST.s === 1) { ST.k = 2; ST.s = 2; stK.set('2'); stSs.set('2'); } stReset(); });
  seg('stN', '5', (v) => { ST.n = +v; stReset(); });
  const stK = seg('stK', '3', (v) => { ST.k = +v; stReset(); });
  const stSs = seg('stSs', '1', (v) => { ST.s = +v; stReset(); });
  seg('stP', '0', (v) => { ST.p = +v; stReset(); });
  const stVals = seg('stVals', 'idx', (v) => { ST.vals = v; stReset(true); });
  seg('stW', 'edge', (v) => { ST.w = v; stReset(true); });
  $('stNew').addEventListener('click', () => { ST.seed++; if (ST.vals === 'idx') { ST.vals = 'rand'; stVals.set('rand'); } stReset(true); });
  stBuild(); stUpdate();
  tickers.push(() => stS.tick($('simStep'), 1.0));
  refreshers.push(() => stUpdate());
  window.__stGo = (i) => stS.go(i);

  /* ======================================== 6.3 MULTI-CHANNEL CONVOLUTION */
  const CH = { cin: 3, cout: 2, k: 3, seed: 5 };
  const CHC = [[255, 93, 158], [70, 228, 176], [119, 152, 255]], CHN = ['R', 'G', 'B'];
  let chD = null;
  function chBuild() {
    const n = 5, { cin, cout, k } = CH, O = n - k + 1, r = NN.rng(CH.seed);
    const X = Array.from({ length: cin }, () => Array.from({ length: n * n }, () => Math.floor(r() * 4)));
    const W = Array.from({ length: cout }, () => Array.from({ length: cin }, () => Array.from({ length: k * k }, () => [-1, 0, 0, 1, 1][Math.floor(r() * 5)])));
    const B = Array.from({ length: cout }, () => [-1, 0, 1][Math.floor(r() * 3)]);
    const part = (f, c, i, j) => { let s = 0; for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) s += W[f][c][u * k + v] * X[c][(i + u) * n + j + v]; return s; };
    const Y = Array.from({ length: cout }, (_, f) => Array.from({ length: O * O }, (_, q) => { const i = Math.floor(q / O), j = q % O; let s = B[f]; for (let c = 0; c < cin; c++) s += part(f, c, i, j); return s; }));
    const steps = [{ kind: 'in' }, { kind: 'filt' }];
    for (let c = 0; c < cin; c++) steps.push({ kind: 'ch', f: 0, q: 0, c });
    steps.push({ kind: 'sum', f: 0, q: 0 });
    for (let q = 1; q < O * O; q++) steps.push({ kind: 'pos', f: 0, q });
    for (let f = 1; f < cout; f++) steps.push({ kind: 'map', f, q: O * O - 1 });
    steps.push({ kind: 'done' });
    chD = { n, cin, cout, k, O, X, W, B, Y, part, steps };
  }
  const chS = stepper('ch', () => chD.steps.length, () => chUpdate());
  const chStep = () => chD.steps[Math.min(chS.i, chD.steps.length - 1)];
  const chV = view($('chCanvas'), () => {
    const { c, w, h } = prep($('chCanvas')), D = chD, S = chStep(), K = S.kind, f = S.f != null ? S.f : K === 'done' ? D.cout - 1 : 0;
    const top = 30, av = h - top - 12, n = D.n;
    const ci = Math.min(26, (av - (D.cin - 1) * 16) / (D.cin * n), (w * 0.3) / n), gH = ci * n;
    const totH = D.cin * gH + (D.cin - 1) * 16, gy0 = top + (av - totH) / 2, gx = w * 0.04;
    const showF = K !== 'in', i = S.q != null ? Math.floor(S.q / D.O) : 0, j = S.q != null ? S.q % D.O : 0;
    const active = K === 'ch' || K === 'sum' || K === 'pos';
    txt(c, t('chInput', { n, c: D.cin }), gx + gH / 2, 18, '#e8eefc', 13.5, 'center', 800);
    const ck = Math.min(24, ci), kx = w * 0.43 - (ck * D.k) / 2, sx = w * 0.6, sy = gy0 + totH / 2;
    const cyOf = (cc) => gy0 + cc * (gH + 16);
    for (let cc = 0; cc < D.cin; cc++) {
      const gy = cyOf(cc), col = D.cin === 1 ? [200, 210, 230] : CHC[cc];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cell(c, gx + x * ci, gy + y * ci, ci, D.X[cc][y * n + x], { fill: rgba(col, 0.1 + 0.12 * D.X[cc][y * n + x]), edge: rgba(col, 0.35) });
      if (D.cin > 1) txt(c, CHN[cc], gx - 4, gy + gH / 2 + 4, rgba(col, 1), 13, 'right', 800);
      const hot = active && (K !== 'ch' || S.c === cc), done = K === 'ch' && cc < S.c;
      if (active) {
        c.save(); c.strokeStyle = hot ? C.YEL : done ? 'rgba(255,203,87,.4)' : 'rgba(255,203,87,.18)'; c.lineWidth = hot ? 3 : 1.5; if (hot) { c.shadowColor = C.YEL; c.shadowBlur = 10; }
        rrect(c, gx + j * ci, gy + i * ci, D.k * ci, D.k * ci, 6); c.stroke(); c.restore();
      }
      if (showF) {
        const ky = gy + gH / 2 - (ck * D.k) / 2;
        for (let u = 0; u < D.k; u++) for (let v = 0; v < D.k; v++) cell(c, kx + v * ck, ky + u * ck, ck, D.W[f][cc][u * D.k + v], { fill: '#3a3320', edge: rgba(col, 0.55), color: '#ffe6a8' });
        if (active && (K !== 'ch' || cc <= S.c)) {
          line(c, gx + (j + D.k) * ci, gy + i * ci + (D.k * ci) / 2, kx - 4, ky + (ck * D.k) / 2, hot ? 'rgba(255,203,87,.7)' : 'rgba(255,203,87,.25)', 1.3, [4, 3]);
          txt(c, '= ' + D.part(f, cc, i, j), kx + ck * D.k + 6, ky + (ck * D.k) / 2 + 4, hot ? C.YEL : '#cbb57a', 13, 'left', 800);
        }
        line(c, kx + ck * D.k + 40, ky + (ck * D.k) / 2, sx - 16, sy, 'rgba(160,180,220,.35)', 1.2);
      }
    }
    if (showF) {
      txt(c, t('chFilter', { f: f + 1, F: D.cout, k: D.k, c: D.cin }), kx + (ck * D.k) / 2 + 10, 18, '#ffcb57', 13.5, 'center', 800);
      c.beginPath(); c.arc(sx, sy, 16, 0, Math.PI * 2); c.fillStyle = '#1b2846'; c.fill(); c.strokeStyle = (K === 'sum' || K === 'pos') ? C.TEAL : '#3a4d74'; c.lineWidth = 2; c.stroke();
      txt(c, 'Σ', sx, sy + 1, '#e8eefc', 15, 'center', 800, 'middle');
      txt(c, `+ b = ${paren(D.B[f])}`, sx, sy + 34, '#9fb0d0', 12, 'center', 700);
    }
    // output maps
    const co = Math.min(30, (av - (D.cout - 1) * 14) / (D.cout * D.O), (w * 0.26) / D.O), oH = co * D.O, ot = D.cout * oH + (D.cout - 1) * 14, oy0 = top + (av - ot) / 2, ox = w * 0.96 - oH;
    if (K !== 'in' && K !== 'filt') txt(c, t('chOut', { o: D.O, f: D.cout }), ox + oH / 2, 18, '#e8eefc', 13.5, 'center', 800);
    for (let g = 0; g < D.cout; g++) {
      const oy = oy0 + g * (oH + 14);
      const upto = K === 'done' || g < f ? Infinity : g > f || K === 'in' || K === 'filt' || K === 'ch' ? -1 : S.q;
      if (K === 'in' || K === 'filt') continue;
      for (let y = 0; y < D.O; y++) for (let x = 0; x < D.O; x++) {
        const q = y * D.O + x, cur = g === f && q === S.q && K !== 'map' && K !== 'done', shown = q <= upto;
        cell(c, ox + x * co, oy + y * co, co, shown ? D.Y[g][q] : '', cur ? { fill: '#0f8f7c', edge: C.TEAL, lw: 2.5, color: '#fff' } : shown ? { fill: '#1d4d4a', edge: '#46e4b066', color: '#c8fff0' } : { fill: '#141c2f', edge: '#2b3b5c' });
      }
      txt(c, `#${g + 1}`, ox - 6, oy + oH / 2 + 4, g === f ? C.TEAL : '#6c7c9a', 11.5, 'right', 800);
      if (g === f && (K === 'sum' || K === 'pos')) line(c, sx + 16, sy, ox + j * co, oy + i * co + co / 2, 'rgba(70,228,176,.6)', 1.6);
    }
  });
  function chUpdate() {
    const D = chD, S = chStep(), K = S.kind, k2 = D.k * D.k, params = (k2 * D.cin + 1) * D.cout;
    $('chCount').textContent = `${chS.i + 1} / ${D.steps.length}`;
    $('chPrev').disabled = chS.i === 0; $('chNext').disabled = chS.i >= D.steps.length - 1;
    let title, body, calc = '', tex = '';
    const ij = S.q != null ? [Math.floor(S.q / D.O), S.q % D.O] : [0, 0], parts = (f) => Array.from({ length: D.cin }, (_, c) => D.part(f, c, ij[0], ij[1]));
    if (K === 'in') { title = t('chT_in'); body = t(D.cin > 1 ? 'chB_in' : 'chB_in1', { n: D.n, c: D.cin }); }
    else if (K === 'filt') { title = t('chT_filt'); body = t('chB_filt', { k: D.k, c: D.cin, w: k2 * D.cin }); }
    else if (K === 'ch') {
      title = t('chT_ch', { c: D.cin > 1 ? CHN[S.c] : '1' }); body = t('chB_ch');
      const a = []; for (let u = 0; u < D.k; u++) for (let v = 0; v < D.k; v++) a.push(`${D.X[S.c][(ij[0] + u) * D.n + ij[1] + v]}·${paren(D.W[0][S.c][u * D.k + v])}`);
      calc = `${a.join(' + ')} = <b>${D.part(0, S.c, ij[0], ij[1])}</b>`;
    } else if (K === 'sum' || K === 'pos') {
      title = K === 'sum' ? t('chT_sum') : t('chT_pos', { i: ij[0], j: ij[1] }); body = t(K === 'sum' ? 'chB_sum' : 'chB_pos');
      calc = `${parts(S.f).map(paren).join(' + ')} + ${paren(D.B[S.f])} = <b>${D.Y[S.f][S.q]}</b>`;
    } else if (K === 'map') { title = t('chT_map', { f: S.f + 1 }); body = t('chB_map', { f: S.f + 1 }); }
    else {
      title = t('chT_done'); body = t(D.k === 1 ? 'chB_done1' : 'chB_done', { c: D.cin, f: D.cout, p: params });
      tex = `\\#\\text{params}=(k\\cdot k\\cdot C_{in}+1)\\cdot C_{out}=(${D.k}\\cdot${D.k}\\cdot${D.cin}+1)\\cdot${D.cout}=${params}`;
    }
    $('chSay').innerHTML = `<b class="say-t">${title}</b><p>${body}</p>${tex ? '<div class="math say-m"></div>' : ''}${calc ? `<div class="say-c" dir="ltr">${calc}</div>` : ''}`;
    if (tex) renderTex($('chSay').querySelector('.say-m'), tex);
    readouts($('chRo'), [['chRoIn', `${D.n}×${D.n}×${D.cin}`], ['chRoF', `${D.cout} × (${D.k}×${D.k}×${D.cin})`], ['chRoOut', `${D.O}×${D.O}×${D.cout}`], ['chRoP', String(params)]]);
    $('chBadge').textContent = `${D.n}×${D.n}×${D.cin} → ${D.O}×${D.O}×${D.cout}`;
    chV.dirty = true;
  }
  const chReset = () => { chBuild(); chS.go(Math.min(chS.i, 1)); };
  seg('chCin', '3', (v) => { CH.cin = +v; chReset(); });
  seg('chCout', '2', (v) => { CH.cout = +v; chReset(); });
  seg('chK', '3', (v) => { CH.k = +v; chReset(); });
  $('chNew').addEventListener('click', () => { CH.seed++; chBuild(); chS.go(chS.i); });
  chBuild(); chUpdate();
  tickers.push(() => chS.tick($('simChan'), 1.1));
  refreshers.push(() => chUpdate());
  window.__chGo = (i) => chS.go(i);

  /* ================================================= 7.1 TRANSFER LEARNING */
  /* source task: 26 printed letters A–Z; target task: the 10 digits from only a few examples.
   * Both get real-world variation (shifts, noise, a covered patch), so a few examples are not enough to learn from scratch. */
  const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', FONTS = ['Inter', 'Vazirmatn', 'serif', 'sans-serif', 'monospace', 'Georgia', 'Verdana', 'Courier New', 'Times New Roman', 'Arial'];
  const gcv = document.createElement('canvas'); gcv.width = gcv.height = 64;
  const gx = gcv.getContext('2d', { willReadFrequently: true });
  function glyph(ch, r) {
    gx.setTransform(1, 0, 0, 1, 0, 0); gx.fillStyle = '#000'; gx.fillRect(0, 0, 64, 64);
    const rot = (r() - 0.5) * 0.45, sh = (r() - 0.5) * 0.45, sc = 0.75 + r() * 0.2;
    gx.translate(32, 32); gx.rotate(rot); gx.transform(1, 0, sh, 1, 0, 0); gx.scale(sc * (0.85 + r() * 0.3), sc); gx.translate(-32, -32);
    gx.fillStyle = '#fff'; gx.textAlign = 'center'; gx.textBaseline = 'middle';
    gx.font = `${r() < 0.2 ? 'italic ' : ''}${[400, 500, 700, 800, 900][Math.floor(r() * 5)]} ${44 + Math.floor(r() * 10)}px ${FONTS[Math.floor(r() * FONTS.length)]}`;
    gx.fillText(ch, 32, 35);
    if (r() < 0.5) { gx.strokeStyle = '#fff'; gx.lineWidth = 1 + r() * 3; gx.strokeText(ch, 32, 35); }
    gx.setTransform(1, 0, 0, 1, 0, 0);
    const d = gx.getImageData(0, 0, 64, 64).data, a = new Float32Array(64 * 64);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    return NN.normalize28(a, 64);
  }
  function messy(a, r) {
    const o = new Float32Array(784), dx = Math.round((r() - 0.5) * 6), dy = Math.round((r() - 0.5) * 6);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const sy = y - dy, sx = x - dx; o[y * 28 + x] = sy >= 0 && sy < 28 && sx >= 0 && sx < 28 ? a[sy * 28 + sx] : 0; }
    if (r() < 0.4) { const ex = Math.floor(r() * 20), ey = Math.floor(r() * 20); for (let y = ey; y < ey + 8; y++) for (let x = ex; x < ex + 8; x++) o[y * 28 + x] = 0; }
    for (let i = 0; i < 784; i++) o[i] = Math.min(1, Math.max(0, o[i] + NN.gauss(r) * 0.15));
    return o;
  }
  const srcImg = (i) => { const r = NN.rng(300001 + i * 7919); return messy(glyph(LET[i % 26], r), r); };
  const tgtImg = (d, seed) => { const r = NN.rng(seed); return messy(window.NNDigits.renderDigit(d, r), r); };
  const NCLS = 10, NSRC = 5200, PRE_EP = 2, NTE = 400, EPOCHS = 30, CKPT = 10;
  const TL = {
    stage: 0, K: 3, src: [], srcGen: 0, tgtTr: [], tgtTe: [], pre: null, preSeen: 0, preAcc: null, preOrder: null,
    runs: null, thumbs: null,
  };
  const RUNS = [
    { id: 'fe', stage: 4, color: C.BLUE, key: 'tlFe' },
    { id: 'ft', stage: 5, color: C.TEAL, key: 'tlFt', dash: [7, 5] },
    { id: 'sc', stage: 6, color: C.PINK, key: 'tlSc' },
  ];
  function tlTarget() {
    TL.tgtTr = []; TL.tgtTe = [];
    for (let i = 0; i < TL.K * NCLS; i++) TL.tgtTr.push({ x: tgtImg(i % NCLS, 700001 + i * 7919 + TL.K * 13), y: i % NCLS });
    for (let i = 0; i < NTE; i++) TL.tgtTe.push({ x: tgtImg(i % NCLS, 900007 + i * 104729), y: i % NCLS });
  }
  function tlResetRuns() {
    TL.runs = RUNS.map((R) => ({ ...R, net: null, seen: 0, curve: [], state: 'wait', evalIdx: 0, evalOK: 0, order: null }));
  }
  function tlInitRun(r) {
    r.net = new NN.TinyCNN({ n: NCLS, seed: 21 });
    if (r.id !== 'sc') r.net.copyBackbone(TL.pre);
    r.net.frozen = r.id === 'fe';
    r.state = 'eval'; r.evalIdx = 0; r.evalOK = 0;
  }
  function shuffle(n, seed) { const r = NN.rng(seed), a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function tlTick() {
    if (TL.stage < 1 && !TL.all) return;
    const t0 = performance.now(), budget = 12;
    // 1 · generate the source data and pretrain
    if (TL.srcGen < NSRC) {
      for (let k = 0; k < 160 && TL.srcGen < NSRC; k++, TL.srcGen++) TL.src.push({ x: srcImg(TL.srcGen), y: TL.srcGen % 26 });
      return true;
    }
    if (!TL.pre) TL.pre = new NN.TinyCNN({ n: 26, seed: 11 });
    if (TL.preSeen < PRE_EP * NSRC) {
      while (performance.now() - t0 < budget && TL.preSeen < PRE_EP * NSRC) {
        if (TL.preSeen % NSRC === 0) TL.preOrder = shuffle(NSRC, 55 + TL.preSeen);
        for (let b = 0; b < 16; b++) {
          const s = TL.src[TL.preOrder[(TL.preSeen + b) % NSRC]], f = TL.pre.forward(s.x);
          TL.pre.backward(f, s.y);
          const ok = f.probs.indexOf(Math.max(...f.probs)) === s.y ? 1 : 0;
          TL.preAcc = TL.preAcc == null ? ok : TL.preAcc * 0.995 + ok * 0.005;
        }
        TL.pre.step(16, 0.003); TL.preSeen += 16;
      }
      return true;
    }
    // 4–6 · the three target runs, one after another, each unlocked by its step
    const r = TL.runs.find((q) => q.state !== 'done' && (TL.stage >= q.stage || TL.all));
    if (!r) return false;
    if (r.state === 'wait') tlInitRun(r);
    const N = TL.tgtTr.length, B = Math.min(16, N), perCk = (EPOCHS * N) / CKPT;
    while (performance.now() - t0 < budget && r.state !== 'done') {
      if (r.state === 'eval') {
        for (let k = 0; k < 50 && r.evalIdx < NTE; k++, r.evalIdx++) { const s = TL.tgtTe[r.evalIdx], p = r.net.forward(s.x).probs; if (p.indexOf(Math.max(...p)) === s.y) r.evalOK++; }
        if (r.evalIdx >= NTE) { r.curve.push(r.evalOK / NTE); r.evalIdx = r.evalOK = 0; r.state = r.seen >= EPOCHS * N ? 'done' : 'train'; }
      } else {
        if (r.seen % N === 0 || !r.order) r.order = shuffle(N, 77 + r.seen);
        for (let b = 0; b < B; b++) { const s = TL.tgtTr[r.order[(r.seen + b) % N]]; r.net.backward(r.net.forward(s.x), s.y); }
        r.net.step(B, 0.003, r.id === 'ft' ? [0.3, 0.3, 0.3, 0.3, 1, 1] : null);
        r.seen += B;
        if (Math.floor(r.seen / perCk) > Math.floor((r.seen - B) / perCk) || r.seen >= EPOCHS * N) r.state = 'eval';
      }
    }
    return true;
  }
  const STAGES = 7;
  const tlS = stepper('tl', () => STAGES, () => { TL.stage = tlS.i; tlUpdate(); });
  // network diagram
  const tlV = view($('tlCanvas'), () => {
    const { c, w, h } = prep($('tlCanvas')), s = TL.stage, tt = now();
    // thumbnails of the data used at this step
    const thumbs = s === 1 ? TL.src.slice(0, 10) : s === 0 || s >= 3 ? TL.tgtTr.slice(0, Math.min(10, TL.tgtTr.length)) : [];
    const busy = tlBusy();
    const th = Math.min(30, (h - 70) / 5.6), tx = 14, ty = 44;
    txt(c, s === 1 ? t('tlSrcData') : s === 2 ? '' : t('tlTgtData', { k: TL.K }), tx, 26, s === 1 ? '#ffcb57' : '#46e4b0', 12.5, 'left', 800);
    thumbs.forEach((d, q) => { const col = q % 2, row = Math.floor(q / 2), x = tx + col * (th + 5), y = ty + row * (th + 5); cells(c, x, y, th, th, d.x, 28, 28, GRAY); c.strokeStyle = '#2b3b5c'; c.strokeRect(x, y, th, th); });
    // blocks
    const L = tx + 2 * (th + 5) + 34, R = w - 16, bw = (R - L) / 6.1, bh = Math.min(150, h - 110), by = (h - bh) / 2 + 6;
    const names = [['conv 3×3 ×6', 'ReLU'], ['max-pool', '2×2'], ['conv 3×3 ×12', 'ReLU'], ['max-pool', '2×2']];
    const frozen = s === 3 || s === 4, fine = s === 5, scratch = s === 6, head0 = s <= 2, cut = s === 2;
    const bbCol = scratch ? C.PINK : frozen ? C.BLUE : fine ? C.TEAL : s === 1 ? C.ORANGE : '#5d6b88';
    // backbone frame
    c.save(); c.setLineDash([6, 5]); c.strokeStyle = rgba(hex(bbCol), 0.6); c.lineWidth = 1.5; rrect(c, L - 8, by - 26, bw * 4.45 + 16, bh + 52, 14); c.stroke(); c.restore();
    txt(c, t(scratch ? 'tlBbRand' : frozen ? 'tlBbFrozen' : fine ? 'tlBbFine' : s === 1 ? 'tlBbTrain' : 'tlBb'), L, by - 32, bbCol, 12.5, 'left', 800);
    for (let b = 0; b < 4; b++) {
      const x = L + b * bw * 1.15, hh = bh * (b % 2 ? 0.62 : 1) * (b >= 2 ? 0.8 : 1), y = by + (bh - hh) / 2;
      rrect(c, x, y, bw * 0.92, hh, 10); c.fillStyle = rgba(hex(bbCol), s === 0 ? 0.08 : 0.17); c.fill(); c.strokeStyle = rgba(hex(bbCol), 0.75); c.lineWidth = 1.5; c.stroke();
      txt(c, names[b][0], x + bw * 0.46, y + hh / 2 - 4, '#e8eefc', Math.min(12, bw * 0.12), 'center', 700);
      txt(c, names[b][1], x + bw * 0.46, y + hh / 2 + 12, '#9fb0d0', 10.5, 'center', 600);
      if (frozen) txt(c, '🔒', x + bw * 0.46, y - 6, '#fff', 14, 'center');
      if (b < 3) arrow(c, x + bw * 0.92 + 2, by + bh / 2, x + bw * 1.15 - 3, by + bh / 2, '#6c7c9a', 1.5, 6);
    }
    // head
    const hx = L + bw * 4.6 + 4, hw = bw * 1.25, hy = by + bh * 0.12, hh = bh * 0.76;
    const headCol = cut ? C.RED : head0 ? (s === 1 ? C.ORANGE : '#5d6b88') : scratch ? C.PINK : C.TEAL;
    arrow(c, L + bw * 4.37, by + bh / 2, hx - 3, by + bh / 2, '#6c7c9a', 1.5, 6);
    c.save(); if (cut) { c.globalAlpha = 0.45 + 0.2 * Math.sin(tt * 4); c.setLineDash([5, 4]); }
    rrect(c, hx, hy, hw, hh, 10); c.fillStyle = rgba(hex(headCol), 0.17); c.fill(); c.strokeStyle = rgba(hex(headCol), 0.85); c.lineWidth = 1.8; c.stroke(); c.restore();
    txt(c, t('tlHead'), hx + hw / 2, hy - 8, headCol, 12, 'center', 800);
    const labels = head0 ? ['A', 'B', 'C', '⋮', 'Z'] : ['0', '1', '2', '⋮', '9'];
    labels.forEach((l, q) => { const yy = hy + 16 + (q * (hh - 32)) / 4; c.beginPath(); c.arc(hx + hw / 2 - 12, yy, 6, 0, Math.PI * 2); c.fillStyle = rgba(hex(headCol), 0.6); c.fill(); txt(c, l, hx + hw / 2 + 4, yy + 4, '#e8eefc', 12, 'left', 800); });
    if (cut) txt(c, '✂', hx - 12, hy + hh / 2 + 6, C.RED, 22, 'center', 800);
    if (s === 3) txt(c, t('tlNewHead'), hx + hw / 2, hy + hh + 18, C.TEAL, 11.5, 'center', 800);
    // gradient flow (backward, right → left), animated
    const training = s === 1 || s >= 4;
    if (training) {
      const gy = by + bh + 22, x1 = hx + hw, x0 = frozen ? hx - 6 : L;
      line(c, x1, gy, x0, gy, 'rgba(255,93,158,.35)', 2);
      for (let k = 0; k < 9; k++) { const u = ((k / 9 + tt * (busy ? 0.35 : 0.08)) % 1); const x = x1 - u * (x1 - x0); c.beginPath(); c.arc(x, gy, 3, 0, Math.PI * 2); c.fillStyle = C.PINK; c.fill(); }
      txt(c, t('tlGrad'), (x0 + x1) / 2, gy + 18, '#ff8fb8', 11.5, 'center', 700);
      if (frozen) txt(c, '⛔', hx - 14, gy + 5, '#fff', 15, 'center');
      if (fine) txt(c, t('tlSmallLr'), L + bw * 2.2, by - 10, C.TEAL, 11.5, 'center', 700);
    }
    if (busy) txt(c, busy, w - 16, h - 8, '#ffcb57', 12, 'right', 700);
  });
  const tlPlotV = view($('tlPlot'), () => {
    const runs = TL.runs.filter((r) => r.curve.length);
    plot($('tlPlot'), {
      series: TL.runs.map((r) => ({ data: r.curve, color: r.color, width: 2.4, dash: r.dash })),
      xMax: CKPT, yMin: 0, yMax: 1, xLabel: t('tlXLbl'), T: 30, L: 40,
      legend: (runs.length ? runs : TL.runs.slice(0, 1)).map((r) => [t(r.key), r.color, r.dash]),
    });
  });
  function tlBusy() {
    if (TL.stage < 1 && !TL.all) return '';
    if (TL.srcGen < NSRC) return t('tlGen', { p: Math.round((TL.srcGen / NSRC) * 100) });
    if (TL.preSeen < PRE_EP * NSRC) return t('tlPre', { p: Math.round((TL.preSeen / (PRE_EP * NSRC)) * 100) });
    const r = TL.runs.find((q) => q.state !== 'done' && (TL.stage >= q.stage || TL.all));
    return r ? t('tlRun', { name: t(r.key), p: Math.round((r.seen / (EPOCHS * TL.tgtTr.length)) * 100) }) : '';
  }
  const last = (r) => (r.curve.length ? r.curve[r.curve.length - 1] : null);
  function tlUpdate() {
    const s = TL.stage;
    $('tlCount').textContent = `${s + 1} / ${STAGES}`;
    $('tlPrev').disabled = s === 0; $('tlNext').disabled = s >= STAGES - 1;
    let body = t('tlB' + s, { k: TL.K, n: TL.K * 5 });
    if (s === 6) {
      const [fe, ft, sc] = TL.runs.map(last);
      if (fe != null && ft != null && sc != null) body += ' ' + t('tlVerdict', { fe: U.pct(fe), ft: U.pct(ft), sc: U.pct(sc) });
    }
    $('tlSay').innerHTML = `<b class="say-t">${t('tlT' + s)}</b><p>${body}</p>`;
    const pv = (r) => (r.curve.length ? U.pct(last(r)) + (r.state === 'done' ? '' : ' …') : '—');
    readouts($('tlRo'), [
      ['tlRoPre', TL.preAcc == null ? '—' : U.pct(TL.preAcc) + (TL.preSeen < PRE_EP * NSRC ? ' …' : '')],
      ['tlFe', pv(TL.runs[0]), 'ok'], ['tlFt', pv(TL.runs[1])], ['tlSc', pv(TL.runs[2])],
      ['tlRoTrain', s === 3 || s === 4 ? '3,010 / 3,730' : s === 0 || s === 2 ? '—' : '3,730 / 3,730'],
    ]);
    $('tlCode').querySelectorAll('[data-s]').forEach((el) => el.classList.toggle('on', el.dataset.s.split(',').includes(String(s))));
    tlV.dirty = tlPlotV.dirty = true;
  }
  seg('tlK', '3', (v) => { TL.K = +v; tlTarget(); tlResetRuns(); tlUpdate(); });
  $('tlAll').addEventListener('click', () => { TL.all = true; tlS.go(STAGES - 1); });
  let tlFrame = 0, wasBusy = false;
  tickers.push(() => {
    if (!near($('simTl'))) return;
    if (!TL.tgtTr.length) { tlTarget(); tlUpdate(); }
    const busy = tlTick();
    tlFrame++;
    if (busy || TL.stage === 2) tlV.dirty = true;
    else if (tlFrame % 3 === 0 && (TL.stage === 1 || TL.stage >= 4)) tlV.dirty = true;
    if (busy && tlFrame % 8 === 0) { tlUpdate(); }
    if (wasBusy && !busy) tlUpdate();
    wasBusy = busy;
  });
  tlResetRuns(); tlUpdate();
  refreshers.push(() => tlUpdate());
  window.__tl = TL;
  window.__tlGo = (i) => tlS.go(i);
})();
