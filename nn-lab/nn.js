/* NN Lab — neural network engine: activations, MLP with backprop, optimizers, a tiny CNN.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu)
 * Plain JavaScript, no dependencies. Everything is written out explicitly so it can be read
 * side by side with the formulas on the page. */
(() => {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ------------------------------------------------------------ random */
  function rng(seed = 1) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* -------------------------------------------------------- activations
   * f(z) and its derivative f'(z); `a` = f(z) is passed in to save work. */
  const SQ2PI = Math.sqrt(2 / Math.PI);
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const ACT = {
    linear: { f: (z) => z, df: () => 1 },
    step: { f: (z) => (z >= 0 ? 1 : 0), df: () => 0 },
    sigmoid: { f: sig, df: (z, a) => a * (1 - a) },
    tanh: { f: Math.tanh, df: (z, a) => 1 - a * a },
    relu: { f: (z) => (z > 0 ? z : 0), df: (z) => (z > 0 ? 1 : 0) },
    leaky: { f: (z) => (z > 0 ? z : 0.1 * z), df: (z) => (z > 0 ? 1 : 0.1) },
    elu: { f: (z) => (z > 0 ? z : Math.exp(z) - 1), df: (z, a) => (z > 0 ? 1 : a + 1) },
    gelu: {
      f: (z) => 0.5 * z * (1 + Math.tanh(SQ2PI * (z + 0.044715 * z * z * z))),
      df: (z) => {
        const u = SQ2PI * (z + 0.044715 * z * z * z), th = Math.tanh(u);
        return 0.5 * (1 + th) + 0.5 * z * (1 - th * th) * SQ2PI * (1 + 3 * 0.044715 * z * z);
      },
    },
    swish: { f: (z) => z * sig(z), df: (z) => { const s = sig(z); return s + z * s * (1 - s); } },
    softplus: { f: (z) => (z > 30 ? z : Math.log1p(Math.exp(z))), df: (z) => sig(z) },
    sin: { f: Math.sin, df: (z) => Math.cos(z) },
  };

  /* --------------------------------------------------------- optimizers
   * One state object per parameter array. `step` updates p in place from g. */
  const OPT = {
    sgd: { make: () => ({}), step: (p, g, s, h) => { for (let i = 0; i < p.length; i++) p[i] -= h.lr * g[i]; } },
    momentum: {
      make: (n) => ({ v: new Float64Array(n) }),
      step: (p, g, s, h) => { const b = h.beta1 || 0.9; for (let i = 0; i < p.length; i++) { s.v[i] = b * s.v[i] + g[i]; p[i] -= h.lr * s.v[i]; } },
    },
    rmsprop: {
      make: (n) => ({ v: new Float64Array(n) }),
      step: (p, g, s, h) => { const b = h.beta2 || 0.9; for (let i = 0; i < p.length; i++) { s.v[i] = b * s.v[i] + (1 - b) * g[i] * g[i]; p[i] -= (h.lr * g[i]) / (Math.sqrt(s.v[i]) + 1e-8); } },
    },
    adam: {
      make: (n) => ({ m: new Float64Array(n), v: new Float64Array(n), t: 0 }),
      step: (p, g, s, h) => {
        const b1 = h.beta1 || 0.9, b2 = h.beta2 || 0.999;
        s.t++;
        const c1 = 1 - Math.pow(b1, s.t), c2 = 1 - Math.pow(b2, s.t);
        for (let i = 0; i < p.length; i++) {
          s.m[i] = b1 * s.m[i] + (1 - b1) * g[i];
          s.v[i] = b2 * s.v[i] + (1 - b2) * g[i] * g[i];
          p[i] -= (h.lr * (s.m[i] / c1)) / (Math.sqrt(s.v[i] / c2) + 1e-8);
        }
      },
    },
  };

  /* ================================================================ MLP
   * sizes = [n_in, h1, ..., n_out]. W[l] is (sizes[l+1] × sizes[l]) row-major.
   * Output: 'sigmoid' (binary cross-entropy) or 'linear' (squared error).
   * For both pairs the output error is simply δ = a − y. */
  class MLP {
    constructor(sizes, o = {}) {
      this.sizes = sizes.slice();
      this.act = o.act || 'tanh';
      this.out = o.out || 'sigmoid';
      this.seed = o.seed || 1;
      this.init = o.init || 'xavier';
      this.initScale = o.initScale || 1;
      this.reset();
    }
    reset(seed) {
      if (seed != null) this.seed = seed;
      const r = rng(this.seed), S = this.sizes;
      this.W = []; this.b = [];
      for (let l = 0; l < S.length - 1; l++) {
        const nin = S[l], nout = S[l + 1];
        let sd = Math.sqrt(1 / nin);
        if (this.init === 'xavier') sd = Math.sqrt(2 / (nin + nout));
        else if (this.init === 'he') sd = Math.sqrt(2 / nin);
        else if (typeof this.init === 'number') sd = this.init;
        sd *= this.initScale;
        const W = new Float64Array(nin * nout);
        for (let i = 0; i < W.length; i++) W[i] = gauss(r) * sd;
        this.W.push(W);
        this.b.push(new Float64Array(nout).fill(this.out === 'sigmoid' || this.act !== 'relu' ? 0 : 0.01));
      }
      this.optState = null;
      this.steps = 0;
    }
    params() { const p = []; for (let l = 0; l < this.W.length; l++) p.push(this.W[l], this.b[l]); return p; }
    layerAct(l) { return l === this.W.length - 1 ? (this.out === 'sigmoid' ? 'sigmoid' : 'linear') : this.act; }
    /* forward pass; returns { z: [...], a: [...] } with a[0] = x */
    forward(x, mask) {
      const a = [Float64Array.from(x)], z = [null];
      for (let l = 0; l < this.W.length; l++) {
        const W = this.W[l], b = this.b[l], nin = this.sizes[l], nout = this.sizes[l + 1], prev = a[l];
        const zl = new Float64Array(nout), al = new Float64Array(nout), A = ACT[this.layerAct(l)];
        for (let j = 0; j < nout; j++) {
          let s = b[j];
          const row = j * nin;
          for (let i = 0; i < nin; i++) s += W[row + i] * prev[i];
          zl[j] = s;
          al[j] = A.f(s);
        }
        if (mask && mask[l + 1]) for (let j = 0; j < nout; j++) al[j] *= mask[l + 1][j];
        z.push(zl); a.push(al);
      }
      return { z, a };
    }
    predict(x) { const { a } = this.forward(x); return a[a.length - 1]; }
    /* backprop for one sample; accumulates into gW, gb when given. Returns deltas per layer. */
    backward(fw, y, gW, gb, mask) {
      const L = this.W.length, deltas = new Array(L + 1).fill(null);
      const aL = fw.a[L], d = new Float64Array(aL.length);
      for (let j = 0; j < d.length; j++) d[j] = aL[j] - (Array.isArray(y) || ArrayBuffer.isView(y) ? y[j] : y);
      deltas[L] = d;
      for (let l = L - 1; l >= 0; l--) {
        const nin = this.sizes[l], nout = this.sizes[l + 1], W = this.W[l], dl = deltas[l + 1], prev = fw.a[l];
        if (gW) {
          const G = gW[l], gB = gb[l];
          for (let j = 0; j < nout; j++) { gB[j] += dl[j]; const row = j * nin; for (let i = 0; i < nin; i++) G[row + i] += dl[j] * prev[i]; }
        }
        if (l > 0) {
          const dp = new Float64Array(nin), A = ACT[this.layerAct(l - 1)], zp = fw.z[l];
          for (let i = 0; i < nin; i++) {
            let s = 0;
            for (let j = 0; j < nout; j++) s += W[j * nin + i] * dl[j];
            dp[i] = s * A.df(zp[i], prev[i]) * (mask && mask[l] ? mask[l][i] : 1);
          }
          deltas[l] = dp;
        }
      }
      return deltas;
    }
    loss(X, Y) {
      if (!X.length) return NaN;
      let s = 0;
      for (let n = 0; n < X.length; n++) {
        const p = this.predict(X[n]);
        for (let j = 0; j < p.length; j++) {
          const y = p.length === 1 ? (Array.isArray(Y[n]) ? Y[n][0] : Y[n]) : Y[n][j];
          if (this.out === 'sigmoid') { const q = clamp(p[j], 1e-7, 1 - 1e-7); s -= y * Math.log(q) + (1 - y) * Math.log(1 - q); }
          else s += 0.5 * (p[j] - y) * (p[j] - y);
        }
      }
      return s / X.length;
    }
    /* one mini-batch update. h = { lr, opt, l2, dropout, batch, rng } */
    trainBatch(X, Y, idx, h) {
      const L = this.W.length;
      const gW = this.W.map((w) => new Float64Array(w.length)), gb = this.b.map((b) => new Float64Array(b.length));
      const p = h.dropout || 0, r = h.rng || Math.random;
      for (const n of idx) {
        let mask = null;
        if (p > 0) {
          mask = [null];
          for (let l = 1; l < L; l++) { const m = new Float64Array(this.sizes[l]); for (let j = 0; j < m.length; j++) m[j] = r() < p ? 0 : 1 / (1 - p); mask.push(m); }
          mask.push(null);
        }
        const fw = this.forward(X[n], mask);
        this.backward(fw, Y[n], gW, gb, mask);
      }
      const k = 1 / Math.max(1, idx.length), lam = h.l2 || 0;
      for (let l = 0; l < L; l++) {
        for (let i = 0; i < gW[l].length; i++) gW[l][i] = gW[l][i] * k + lam * this.W[l][i];
        for (let i = 0; i < gb[l].length; i++) gb[l][i] *= k;
      }
      const name = h.opt || 'sgd', O = OPT[name];
      if (!this.optState || this.optState.name !== name) this.optState = { name, s: this.params().map((q) => O.make(q.length)) };
      const ps = this.params(), gs = [];
      for (let l = 0; l < L; l++) gs.push(gW[l], gb[l]);
      for (let i = 0; i < ps.length; i++) {
        const g = gs[i];
        if (h.clip) { for (let j = 0; j < g.length; j++) g[j] = clamp(g[j], -h.clip, h.clip); }
        O.step(ps[i], g, this.optState.s[i], h);
      }
      this.steps++;
      return { gW, gb };
    }
    /* one epoch of shuffled mini-batches */
    epoch(X, Y, h) {
      const n = X.length, r = h.rng || Math.random, order = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const B = Math.max(1, Math.min(n, h.batch || n));
      for (let s = 0; s < n; s += B) this.trainBatch(X, Y, order.slice(s, s + B), h);
    }
  }

  /* ========================================================== TINY CNN
   * input 28×28×1 → conv 3×3 (C1) + ReLU → max-pool 2 → conv 3×3 (C2) + ReLU → max-pool 2 → dense 10 → softmax.
   * Layout of every feature map is [channel][row][col], stored flat. */
  class TinyCNN {
    constructor(o = {}) {
      this.C1 = o.c1 || 6; this.C2 = o.c2 || 12; this.K = 3; this.N = o.n || 10;
      this.frozen = false; // when true only the dense head receives gradients (feature extraction)
      this.H0 = 28; this.H1 = 26; this.P1 = 13; this.H2 = 11; this.P2 = 5;
      this.D = this.C2 * this.P2 * this.P2;
      this.seed = o.seed || 7;
      this.reset();
    }
    reset() {
      const r = rng(this.seed), K2 = this.K * this.K;
      const he = (n, fanIn) => { const a = new Float32Array(n); const sd = Math.sqrt(2 / fanIn); for (let i = 0; i < n; i++) a[i] = gauss(r) * sd; return a; };
      this.w1 = he(this.C1 * K2, K2); this.b1 = new Float32Array(this.C1).fill(0.01);
      this.w2 = he(this.C2 * this.C1 * K2, this.C1 * K2); this.b2 = new Float32Array(this.C2).fill(0.01);
      this.wd = he(this.N * this.D, this.D).map((v) => v * 0.5); this.bd = new Float32Array(this.N);
      this.params = [this.w1, this.b1, this.w2, this.b2, this.wd, this.bd];
      this.state = this.params.map((p) => ({ m: new Float32Array(p.length), v: new Float32Array(p.length), t: 0 }));
      this.grads = this.params.map((p) => new Float32Array(p.length));
      this.seen = 0;
    }
    forward(x) {
      const { C1, C2, H0, H1, P1, H2, P2, K, N, D } = this;
      const c1 = new Float32Array(C1 * H1 * H1), r1 = new Float32Array(c1.length);
      for (let c = 0; c < C1; c++) {
        const wo = c * 9, b = this.b1[c];
        for (let i = 0; i < H1; i++) for (let j = 0; j < H1; j++) {
          let s = b;
          for (let u = 0; u < K; u++) { const row = (i + u) * H0 + j; for (let v = 0; v < K; v++) s += this.w1[wo + u * K + v] * x[row + v]; }
          const o = c * H1 * H1 + i * H1 + j; c1[o] = s; r1[o] = s > 0 ? s : 0;
        }
      }
      const p1 = new Float32Array(C1 * P1 * P1), a1 = new Int32Array(p1.length);
      pool(r1, C1, H1, P1, p1, a1);
      const c2 = new Float32Array(C2 * H2 * H2), r2 = new Float32Array(c2.length);
      for (let c = 0; c < C2; c++) {
        const b = this.b2[c];
        for (let i = 0; i < H2; i++) for (let j = 0; j < H2; j++) {
          let s = b;
          for (let k = 0; k < C1; k++) {
            const wo = (c * C1 + k) * 9, io = k * P1 * P1;
            for (let u = 0; u < K; u++) { const row = io + (i + u) * P1 + j; for (let v = 0; v < K; v++) s += this.w2[wo + u * K + v] * p1[row + v]; }
          }
          const o = c * H2 * H2 + i * H2 + j; c2[o] = s; r2[o] = s > 0 ? s : 0;
        }
      }
      const p2 = new Float32Array(D), a2 = new Int32Array(D);
      pool(r2, C2, H2, P2, p2, a2);
      const logits = new Float32Array(N);
      for (let n = 0; n < N; n++) { let s = this.bd[n]; const ro = n * D; for (let i = 0; i < D; i++) s += this.wd[ro + i] * p2[i]; logits[n] = s; }
      const probs = softmax(logits);
      return { x, c1, r1, p1, a1, c2, r2, p2, a2, logits, probs };
    }
    /* accumulate gradients of cross-entropy for one sample */
    backward(f, label) {
      const { C1, C2, H0, H1, P1, H2, K, N, D } = this, [g1, gb1, g2, gb2, gd, gbd] = this.grads;
      const dl = new Float32Array(N);
      for (let n = 0; n < N; n++) dl[n] = f.probs[n] - (n === label ? 1 : 0);
      const dp2 = new Float32Array(D);
      for (let n = 0; n < N; n++) {
        gbd[n] += dl[n];
        const ro = n * D;
        for (let i = 0; i < D; i++) { gd[ro + i] += dl[n] * f.p2[i]; dp2[i] += dl[n] * this.wd[ro + i]; }
      }
      const loss = -Math.log(Math.max(1e-7, f.probs[label]));
      if (this.frozen) return loss;
      const dr2 = new Float32Array(f.r2.length);
      for (let i = 0; i < D; i++) dr2[f.a2[i]] += dp2[i];
      const dp1 = new Float32Array(f.p1.length);
      for (let c = 0; c < C2; c++) for (let i = 0; i < H2; i++) for (let j = 0; j < H2; j++) {
        const o = c * H2 * H2 + i * H2 + j;
        if (f.c2[o] <= 0) continue;
        const d = dr2[o];
        if (d === 0) continue;
        gb2[c] += d;
        for (let k = 0; k < C1; k++) {
          const wo = (c * C1 + k) * 9, io = k * P1 * P1;
          for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) {
            const ii = io + (i + u) * P1 + j + v;
            g2[wo + u * K + v] += d * f.p1[ii];
            dp1[ii] += d * this.w2[wo + u * K + v];
          }
        }
      }
      const dr1 = new Float32Array(f.r1.length);
      for (let i = 0; i < dp1.length; i++) dr1[f.a1[i]] += dp1[i];
      for (let c = 0; c < C1; c++) for (let i = 0; i < H1; i++) for (let j = 0; j < H1; j++) {
        const o = c * H1 * H1 + i * H1 + j;
        if (f.c1[o] <= 0) continue;
        const d = dr1[o];
        if (d === 0) continue;
        gb1[c] += d;
        for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) g1[c * 9 + u * K + v] += d * f.x[(i + u) * H0 + j + v];
      }
      return loss;
    }
    /* Adam step using the mean of accumulated gradients */
    /* lrMul: optional learning-rate factor per parameter group [w1, b1, w2, b2, wd, bd]; 0 = frozen */
    step(batch, lr = 0.002, lrMul = null) {
      const b1 = 0.9, b2 = 0.999, k = 1 / batch;
      this.params.forEach((p, q) => {
        const g = this.grads[q], s = this.state[q], m = lrMul ? lrMul[q] : this.frozen && q < 4 ? 0 : 1;
        if (m === 0) { g.fill(0); return; }
        const eta = lr * m;
        s.t++;
        const c1 = 1 - Math.pow(b1, s.t), c2 = 1 - Math.pow(b2, s.t);
        for (let i = 0; i < p.length; i++) {
          const gi = g[i] * k;
          s.m[i] = b1 * s.m[i] + (1 - b1) * gi;
          s.v[i] = b2 * s.v[i] + (1 - b2) * gi * gi;
          p[i] -= (eta * s.m[i] / c1) / (Math.sqrt(s.v[i] / c2) + 1e-8);
          g[i] = 0;
        }
      });
    }
  }
  /* copy the convolutional backbone (not the head) from another TinyCNN */
  TinyCNN.prototype.copyBackbone = function (src) { this.w1.set(src.w1); this.b1.set(src.b1); this.w2.set(src.w2); this.b2.set(src.b2); return this; };
  function pool(src, C, H, P, dst, arg) {
    for (let c = 0; c < C; c++) for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) {
      let best = -Infinity, bi = 0;
      for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
        const o = c * H * H + (2 * i + u) * H + 2 * j + v;
        if (src[o] > best) { best = src[o]; bi = o; }
      }
      const o = c * P * P + i * P + j; dst[o] = best; arg[o] = bi;
    }
  }
  function softmax(z, T = 1) {
    let m = -Infinity;
    for (const v of z) if (v / T > m) m = v / T;
    const e = Array.from(z, (v) => Math.exp(v / T - m)), s = e.reduce((a, b) => a + b, 0);
    return Float32Array.from(e, (v) => v / s);
  }

  /* ------------------------------------------------ plain 2-D convolution
   * Used by the convolution explorer. img: H×W array; k: n×n kernel. */
  function conv2d(img, H, W, k, n, stride = 1, pad = 0) {
    const OH = Math.floor((H + 2 * pad - n) / stride) + 1, OW = Math.floor((W + 2 * pad - n) / stride) + 1;
    const out = new Float32Array(Math.max(0, OH * OW));
    for (let i = 0; i < OH; i++) for (let j = 0; j < OW; j++) {
      let s = 0;
      for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) {
        const y = i * stride + u - pad, x = j * stride + v - pad;
        if (y >= 0 && y < H && x >= 0 && x < W) s += img[y * W + x] * k[u * n + v];
      }
      out[i * OW + j] = s;
    }
    return { out, OH, OW };
  }

  /* --------------------------------------------- MNIST-style normalisation
   * Crop to the ink bounding box, scale the longer side to 20 px, then centre the
   * centre of mass in a 28×28 frame — the same recipe used to build MNIST. */
  function normalize28(src, S) {
    let x0 = S, y0 = S, x1 = -1, y1 = -1;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (src[y * S + x] > 0.08) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const out = new Float32Array(784);
    if (x1 < 0) return out;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, sc = 20 / Math.max(bw, bh);
    const tw = Math.max(1, Math.round(bw * sc)), th = Math.max(1, Math.round(bh * sc));
    const tmp = new Float32Array(tw * th);
    // area-averaged resampling
    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      const sx0 = x0 + tx / sc, sx1 = x0 + (tx + 1) / sc, sy0 = y0 + ty / sc, sy1 = y0 + (ty + 1) / sc;
      let s = 0, a = 0;
      for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++) for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
        if (x < 0 || y < 0 || x >= S || y >= S) continue;
        const wx = Math.min(x + 1, sx1) - Math.max(x, sx0), wy = Math.min(y + 1, sy1) - Math.max(y, sy0);
        if (wx <= 0 || wy <= 0) continue;
        s += src[y * S + x] * wx * wy; a += wx * wy;
      }
      tmp[ty * tw + tx] = a ? s / a : 0;
    }
    let m = 0, mx = 0, my = 0;
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const v = tmp[y * tw + x]; m += v; mx += v * x; my += v * y; }
    const cx = m ? mx / m : tw / 2, cy = m ? my / m : th / 2;
    const ox = Math.round(14 - cx), oy = Math.round(14 - cy);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const X = x + ox, Y = y + oy;
      if (X >= 0 && X < 28 && Y >= 0 && Y < 28) out[Y * 28 + X] = Math.min(1, tmp[y * tw + x] * 1.15);
    }
    return out;
  }

  window.NN = { rng, gauss, clamp, ACT, OPT, MLP, TinyCNN, softmax, conv2d, normalize28, sig };
})();
