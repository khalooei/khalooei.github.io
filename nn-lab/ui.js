/* NN Lab — shared UI helpers: i18n lookup, canvas drawing, colour maps, views, widgets, datasets.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const NN = window.NN, clamp = NN.clamp, TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const I18N = () => window.NN_I18N || { fa: {}, dyn: { en: {}, fa: {} } };

  /* ------------------------------------------------------------ i18n */
  let lang = 'en';
  try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('mlLabLang') || ''; } catch (e) { lang = ''; }
  if (lang !== 'en' && lang !== 'fa') lang = /^fa/i.test(navigator.language || '') ? 'fa' : 'en';
  const t = (k, vars) => {
    const d = I18N().dyn;
    let s = d[lang] && d[lang][k] != null ? d[lang][k] : d.en && d.en[k] != null ? d.en[k] : k;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, v) => (vars[v] != null ? vars[v] : ''));
    return s;
  };
  const fontFamily = () => (lang === 'fa' ? 'Vazirmatn, Inter, sans-serif' : 'Inter, system-ui, sans-serif');

  /* ------------------------------------------------------ formatting */
  const num = (v, d = 2) => (v == null || !isFinite(v) ? '—' : (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : +v).toFixed(d));
  const sgn = (v, d = 2) => (v == null || !isFinite(v) ? '—' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d));
  const pct = (v) => (v == null || !isFinite(v) ? '—' : (v * 100).toFixed(1) + '%');
  const sci = (v) => (v == null || !isFinite(v) ? '—' : Math.abs(v) >= 0.01 && Math.abs(v) < 1000 ? v.toFixed(3) : v.toExponential(1));
  const texNum = (v, d = 2) => { const s = num(v, d); return s.startsWith('-') ? '(' + s + ')' : s; };
  function readouts(el, items) {
    el.innerHTML = items.map(([k, v, cls]) => `<div class="ro ${cls || ''}"><small>${t(k)}</small><b>${v}</b></div>`).join('');
  }
  function renderTex(el, tex) {
    if (window.katex) { try { window.katex.render(tex, el, { throwOnError: false, displayMode: false }); return; } catch (e) { /* fall through */ } }
    el.textContent = tex;
  }

  /* -------------------------------------------------- canvas helpers */
  function prep(cv) {
    const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, r.width), h = Math.max(1, r.height), W = Math.round(w * d), H = Math.round(h * d);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  function txt(c, s, x, y, color = '#8d9db9', size = 11, align = 'left', weight = 500, base = 'alphabetic') {
    c.fillStyle = color; c.font = `${weight} ${size}px ${fontFamily()}`; c.textAlign = align; c.textBaseline = base;
    c.direction = /[؀-ۿ]/.test(String(s)) ? 'rtl' : 'ltr';
    c.fillText(s, x, y);
  }
  function stroke(c, color, width = 2, glow = 0, dash = null) {
    c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round';
    if (dash) c.setLineDash(dash);
    if (glow) { c.shadowColor = color; c.shadowBlur = glow; }
    c.stroke(); c.shadowBlur = 0; c.setLineDash([]);
  }
  function line(c, x1, y1, x2, y2, color, width = 1, dash = null) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); stroke(c, color, width, 0, dash); }
  function ring(c, x, y, r, color, width = 2, dash = null) { c.beginPath(); c.arc(x, y, r, 0, TAU); stroke(c, color, width, 0, dash); }
  function dot(c, x, y, r, fill, edge = '#050912') { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); if (edge) { c.lineWidth = 1.2; c.strokeStyle = edge; c.stroke(); } }
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function arrow(c, x1, y1, x2, y2, color, width = 2.5, head = 9) {
    line(c, x1, y1, x2, y2, color, width);
    const a = Math.atan2(y2 - y1, x2 - x1);
    c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45)); c.lineTo(x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45));
    c.closePath(); c.fillStyle = color; c.fill();
  }
  function grid(c, x, y, w, h, rows = 4, cols = 8, color = 'rgba(112,137,184,.11)') {
    c.strokeStyle = color; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i <= rows; i++) { const yy = Math.round(y + (i * h) / rows) + 0.5; c.moveTo(x, yy); c.lineTo(x + w, yy); }
    for (let i = 0; i <= cols; i++) { const xx = Math.round(x + (i * w) / cols) + 0.5; c.moveTo(xx, y); c.lineTo(xx, y + h); }
    c.stroke();
  }

  /* ------------------------------------------------------ colour maps */
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgba = (rgb, a) => `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`;
  const mixRGB = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  function makeLUT(stops) {
    const lut = [];
    for (let i = 0; i < 256; i++) { const u = (i / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(u)); lut.push(mixRGB(stops[k], stops[k + 1], u - k)); }
    return (v) => lut[clamp(Math.round((isFinite(v) ? v : 0) * 255), 0, 255)];
  }
  const C = { YEL: '#ffcb57', TEAL: '#46e4b0', BLUE: '#7798ff', VIO: '#a68bff', PINK: '#ff5d9e', CYAN: '#45d9f5', ORANGE: '#ff9f43', RED: '#ff6b6b', GREY: '#5d6b88', WPOS: '#6aa2ff', WNEG: '#ff9f43' };
  // class map: 0 → pink, 0.5 → dark, 1 → cyan
  const CLASS = makeLUT([[255, 93, 158], [120, 44, 88], [16, 22, 40], [26, 96, 118], [69, 217, 245]]);
  const CLASS_SOFT = makeLUT([[132, 48, 86], [62, 30, 56], [12, 18, 34], [18, 58, 76], [34, 116, 136]]);
  // signed map for weights / activations: −1 → orange, 0 → dark, +1 → blue
  const SIGNED = makeLUT([[255, 159, 67], [120, 72, 40], [14, 20, 36], [44, 70, 130], [106, 162, 255]]);
  // sequential map (loss landscapes): dark → blue → teal → yellow
  const SEQ = makeLUT([[10, 16, 34], [36, 52, 120], [48, 120, 190], [60, 200, 170], [250, 214, 90], [255, 240, 200]]);
  // feature-map map: black → violet → orange → light yellow (for CNN activations)
  const MAGMA = makeLUT([[4, 6, 16], [40, 20, 90], [130, 40, 120], [220, 80, 90], [252, 170, 90], [252, 245, 190]]);
  const wireColor = (w, a = 1) => rgba(hex(w >= 0 ? C.WPOS : C.WNEG), a);

  /* paint a heat map: fn(u, v) returns [r,g,b] for u,v ∈ [0,1] (v = 0 is the top row) */
  const heatCache = new WeakMap();
  function heat(c, x, y, w, h, nx, ny, fn, smooth = true) {
    let oc = heatCache.get(c);
    if (!oc) { oc = document.createElement('canvas'); heatCache.set(c, oc); }
    if (oc.width !== nx || oc.height !== ny) { oc.width = nx; oc.height = ny; }
    const o = oc.getContext('2d'), img = o.createImageData(nx, ny), d = img.data;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const col = fn((i + 0.5) / nx, (j + 0.5) / ny, i, j), k = (j * nx + i) * 4;
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = col.length > 3 ? col[3] : 255;
    }
    o.putImageData(img, 0, 0);
    c.save(); c.imageSmoothingEnabled = smooth; c.drawImage(oc, x, y, w, h); c.restore();
  }
  /* draw a value grid (row-major, H×W) as square cells */
  function cells(c, x, y, w, h, vals, W, H, colorOf) {
    heat(c, x, y, w, h, W, H, (u, v, i, j) => colorOf(vals[j * W + i]), false);
  }

  /* marching squares on an nx×ny grid of values; px(i, j) → [x, y] canvas coordinates */
  function contours(c, G, nx, ny, levels, px, color = 'rgba(255,255,255,.18)', width = 1) {
    c.beginPath();
    for (const lv of levels) {
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = G[j * nx + i], b = G[j * nx + i + 1], d = G[(j + 1) * nx + i], e = G[(j + 1) * nx + i + 1];
        const pts = [];
        const edge = (v1, v2, x1, y1, x2, y2) => { if ((v1 - lv) * (v2 - lv) < 0) { const u = (lv - v1) / (v2 - v1); pts.push([x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]); } };
        edge(a, b, i, j, i + 1, j); edge(b, e, i + 1, j, i + 1, j + 1); edge(d, e, i, j + 1, i + 1, j + 1); edge(a, d, i, j, i, j + 1);
        for (let k = 0; k + 1 < pts.length; k += 2) { const p = px(pts[k][0], pts[k][1]), q = px(pts[k + 1][0], pts[k + 1][1]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
      }
    }
    stroke(c, color, width);
  }

  /* ----------------------------------------------- views & animation */
  const views = [], tickers = [], refreshers = [];
  const vio = new IntersectionObserver((es) => es.forEach((e) => { const v = e.target._view; if (v) { v.visible = e.isIntersecting; if (v.visible) v.dirty = true; } }), { rootMargin: '250px 0px' });
  const rso = new ResizeObserver((es) => es.forEach((e) => { const v = e.target._view; if (v) v.dirty = true; }));
  function view(cv, draw) {
    const v = { cv, draw, dirty: true, visible: false };
    cv._view = v; views.push(v); vio.observe(cv); rso.observe(cv);
    return v;
  }
  const markAll = () => views.forEach((v) => { v.dirty = true; });
  /* is a simulator section near the viewport? (animations pause when it is not) */
  const near = (el) => { const r = el.getBoundingClientRect(); return r.bottom > -200 && r.top < innerHeight + 200; };

  /* ----------------------------------------------------------- widgets */
  function seg(id, value, onPick) {
    const el = $(id);
    const set = (v) => { value = v; el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v))); };
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !el.contains(b)) return; set(b.dataset.v); onPick(b.dataset.v); });
    set(value);
    return { set, get: () => value };
  }
  function slider(id, fmt, onInput) {
    const el = $(id), out = $(id + 'Out');
    const show = () => { if (out) out.textContent = fmt(+el.value); };
    el.addEventListener('input', () => { show(); onInput(+el.value); });
    show();
    return { get: () => +el.value, set: (v) => { el.value = v; show(); }, show };
  }
  function playBtn(btn, on, key = 'train') {
    btn.classList.toggle('playing', on);
    btn.textContent = on ? t('pause') : t(key);
  }
  /* pointer helper with CSS-pixel coordinates */
  function pointer(cv, h) {
    let dragging = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => {
      const [x, y] = pos(e);
      if (h.down && h.down(x, y, e) !== false) { dragging = true; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } e.preventDefault(); }
    });
    cv.addEventListener('pointermove', (e) => { const [x, y] = pos(e); if (dragging && h.move) h.move(x, y, e); else if (h.hover) h.hover(x, y, e); });
    const end = (e) => { if (dragging) { dragging = false; if (h.up) h.up(e); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', (e) => { if (!dragging && h.leave) h.leave(e); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* -------------------------------------------------------- line plot */
  function plot(cv, sp) {
    const { c, w, h } = prep(cv);
    const L = sp.L != null ? sp.L : 46, R = sp.R != null ? sp.R : 14, T = sp.T != null ? sp.T : 28, B = sp.B != null ? sp.B : 22;
    const pw = Math.max(10, w - L - R), ph = Math.max(10, h - T - B), series = sp.series || [];
    const tf = sp.logY ? (v) => Math.log10(Math.max(1e-12, v)) : (v) => v;
    let n = 1; series.forEach((s) => { n = Math.max(n, s.data.length); });
    const x1 = sp.xMax != null ? sp.xMax : Math.max(10, n - 1);
    let y0 = sp.yMin, y1 = sp.yMax;
    if (y0 == null || y1 == null) {
      let lo = Infinity, hi = -Infinity;
      series.forEach((s) => s.data.forEach((v) => { if (isFinite(v)) { const u = tf(v); if (u < lo) lo = u; if (u > hi) hi = u; } }));
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      if (hi - lo < 1e-9) { hi += 0.5; lo -= 0.5; }
      if (y0 == null) y0 = lo - (hi - lo) * 0.06;
      if (y1 == null) y1 = hi + (hi - lo) * 0.08;
    } else { y0 = tf(y0); y1 = tf(y1); }
    const X = (i) => L + (i / x1) * pw, Y = (v) => T + ph - ((tf(v) - y0) / (y1 - y0)) * ph;
    grid(c, L, T, pw, ph, 3, 6);
    for (let k = 0; k <= 3; k++) {
      const v = y0 + ((y1 - y0) * k) / 3;
      txt(c, sp.logY ? (v >= -2 && v <= 3 ? (+Math.pow(10, v).toPrecision(2)).toString() : '1e' + v.toFixed(0)) : (+v.toPrecision(3)).toString(), L - 6, T + ph - (k / 3) * ph + 4, '#6c7c9a', 10, 'right');
    }
    if (sp.xLabel) txt(c, sp.xLabel, L + pw, h - 5, '#6c7c9a', 10, 'right');
    series.forEach((s) => {
      if (!s.data.length) return;
      c.beginPath();
      let started = false;
      s.data.forEach((v, i) => { if (!isFinite(v)) { started = false; return; } const yy = clamp(Y(v), T - 2, T + ph + 2); if (!started) { c.moveTo(X(i), yy); started = true; } else c.lineTo(X(i), yy); });
      stroke(c, s.color, s.width || 2, 0, s.dash || null);
    });
    if (sp.marker != null && sp.marker >= 0) { line(c, X(sp.marker), T, X(sp.marker), T + ph, C.YEL, 1.5, [4, 4]); }
    if (sp.legend) {
      let lx = L + 8;
      sp.legend.forEach(([name, col, dash]) => { line(c, lx, T + 8, lx + 16, T + 8, col, 2, dash || null); txt(c, name, lx + 20, T + 12, '#aab8d2', 10.5); lx += 30 + c.measureText(name).width; });
    }
    return { X, Y, L, T, pw, ph };
  }

  /* --------------------------------------------------------- 2-D data
   * Points in [−1, 1]²; labels 0/1. */
  function data2d(kind, n, noise, seed) {
    const r = NN.rng(seed), g = () => NN.gauss(r), X = [], Y = [];
    const push = (x, y, l) => { X.push([clamp(x, -1.15, 1.15), clamp(y, -1.15, 1.15)]); Y.push(l); };
    for (let i = 0; i < n; i++) {
      const l = i % 2;
      if (kind === 'circle') {
        const rad = l ? r() * 0.42 : 0.62 + r() * 0.36, a = r() * TAU;
        push(rad * Math.cos(a) + g() * noise * 0.5, rad * Math.sin(a) + g() * noise * 0.5, l);
      } else if (kind === 'xor') {
        let x = r() * 2 - 1, y = r() * 2 - 1;
        if (Math.abs(x) < 0.06) x += x < 0 ? -0.08 : 0.08;
        if (Math.abs(y) < 0.06) y += y < 0 ? -0.08 : 0.08;
        push(x + g() * noise * 0.4, y + g() * noise * 0.4, x * y > 0 ? 1 : 0);
      } else if (kind === 'gauss') {
        const s = 0.18 + noise * 0.6;
        push((l ? 0.45 : -0.45) + g() * s, (l ? 0.4 : -0.4) + g() * s, l);
      } else if (kind === 'spiral') {
        const k = r(), rad = 0.08 + k * 0.95, a = k * 3.2 * Math.PI + (l ? Math.PI : 0);
        push(rad * Math.cos(a) + g() * noise * 0.25, rad * Math.sin(a) + g() * noise * 0.25, l);
      } else if (kind === 'moons') {
        const a = r() * Math.PI;
        if (l) push(Math.cos(a) * 0.62 - 0.3 + g() * noise * 0.4, Math.sin(a) * 0.62 - 0.18 + g() * noise * 0.4, 1);
        else push(0.3 - Math.cos(a) * 0.62 + g() * noise * 0.4, 0.18 - Math.sin(a) * 0.62 + g() * noise * 0.4, 0);
      } else if (kind === 'checker') {
        const x = r() * 2 - 1, y = r() * 2 - 1, cl = (Math.floor((x + 1) * 1.5) + Math.floor((y + 1) * 1.5)) % 2;
        push(x + g() * noise * 0.25, y + g() * noise * 0.25, cl);
      } else if (kind === 'bands') {
        const x = r() * 2 - 1, y = r() * 2 - 1;
        push(x + g() * noise * 0.3, y + g() * noise * 0.3, Math.abs(x + y * 0.6) < 0.42 ? 1 : 0);
      }
    }
    return { X, Y };
  }

  window.NNUI = {
    $, t, getLang: () => lang, setLang: (l) => { lang = l; }, fontFamily, num, sgn, pct, sci, texNum, readouts, renderTex,
    prep, txt, stroke, line, ring, dot, rrect, arrow, grid, hex, rgba, mixRGB, makeLUT, C, CLASS, CLASS_SOFT, SIGNED, SEQ, MAGMA, wireColor,
    heat, cells, contours, views, tickers, refreshers, view, markAll, near, seg, slider, playBtn, pointer, plot, data2d, TAU,
  };
})();
