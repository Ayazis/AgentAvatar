// Procedural concept renderer for Rosie design inspiration (canvas 2D, runs in Chromium).
const TAU = Math.PI * 2;
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function rotAxis(p, k, a) { const c = Math.cos(a), s = Math.sin(a); const kxp = cross(k, p); const kd = dot(k, p); return [p[0] * c + kxp[0] * s + k[0] * kd * (1 - c), p[1] * c + kxp[1] * s + k[1] * kd * (1 - c), p[2] * c + kxp[2] * s + k[2] * kd * (1 - c)]; }
function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scl = (c, s) => [c[0] * s, c[1] * s, c[2] * s];
const rgba = (c, a = 1) => `rgba(${Math.max(0, Math.min(255, c[0] | 0))},${Math.max(0, Math.min(255, c[1] | 0))},${Math.max(0, Math.min(255, c[2] | 0))},${a})`;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = t => t * t * (3 - 2 * t);
function dirFrom(theta, phi) { return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)]; }
function fib(n, i) { const y = 1 - (i + 0.5) / n * 2; const r = Math.sqrt(1 - y * y); const a = i * 2.39996323; return [r * Math.cos(a), y, r * Math.sin(a)]; }

// ---------- textures ----------
function makeDenim(ctx, base) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); const r = rng(7);
  for (let i = 0; i < 2600; i++) { const x = r() * 96, y = r() * 96; g.fillStyle = r() < 0.5 ? `rgba(255,235,255,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.1 + r() * 0.2})`; g.fillRect(x, y, 1, 1); }
  g.strokeStyle = 'rgba(255,230,255,0.10)'; g.lineWidth = 1;
  for (let i = -96; i < 192; i += 3) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 96, 96); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  for (let i = -95; i < 192; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 96, 96); g.stroke(); }
  return ctx.createPattern(c, 'repeat');
}
function makeSilk(ctx) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = rng(11);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,240,255,${0.05 + r() * 0.25})`; g.fillRect(r() * 128, r() * 128, 1, 1); }
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 128; i += 4) { g.beginPath(); g.moveTo(0, i); g.bezierCurveTo(40, i + 6, 80, i - 6, 128, i); g.stroke(); }
  return ctx.createPattern(c, 'repeat');
}

// ---------- palettes ----------
const PAL = {
  rose: { bg0: '#3a1236', bg1: '#12040f', denim: '#4b2b4e', denimDark: '#2a1230', stitch: '#ff8a40', silk: '#b48ac8', edge: '#f0a8dc', ribbon: '#e88ad0', core0: '#fff4dc', core1: '#ffb860', dust: '#ffbe6a', gold: '#f2c46a', lining: '#ffb070' },
};

// ---------- panels ----------
function outline(p) {
  const pts = []; const K = p.K || 40;
  if (p.shape === 'tri' || p.shape === 'round') {
    const k = p.shape === 'tri' ? (p.sharp ?? 0.86) : 0.15;
    for (let i = 0; i < K; i++) { const a = i / K * TAU; const m = ((a + TAU * 10) % (TAU / 3)) - Math.PI / 3; const tri = 0.5 / Math.cos(m); const r = p.size * (k * tri + (1 - k) * 0.72) * 1.25; pts.push([r * Math.cos(a + Math.PI / 2), r * Math.sin(a + Math.PI / 2)]); }
  } else if (p.shape === 'petal' || p.shape === 'blade') {
    const L = p.L, W = p.W; const half = K / 2;
    const wf = t => p.shape === 'petal' ? W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.8) * (0.55 + 0.45 * t) : W * Math.pow(Math.sin(Math.PI * t), 0.6) * (1 - 0.5 * t);
    const bend = p.bend || 0; // sweep (blade)
    for (let i = 0; i <= half; i++) { const t = i / half; pts.push([wf(t) + bend * Math.sin(t * Math.PI * 0.9) * L * 0.25, (t - 0.45) * L]); }
    for (let i = half - 1; i > 0; i--) { const t = i / half; pts.push([-wf(t) + bend * Math.sin(t * Math.PI * 0.9) * L * 0.25, (t - 0.45) * L]); }
  }
  return pts;
}
function panelFrame(p) {
  const n = p.dir ? norm(p.dir) : dirFrom(p.theta, p.phi);
  let up = Math.abs(n[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  let t = norm(cross(up, n)); let b = cross(n, t);
  const r = p.rot || 0; const t2 = add(mul(t, Math.cos(r)), mul(b, Math.sin(r))); const b2 = cross(n, t2);
  return { n, t: t2, b: b2 };
}
function makePanelFn(p) {
  const F = panelFrame(p); const rad = p.rad || 1;
  const ol = outline(p); let ymin = 1e9, ymax = -1e9; for (const q of ol) { ymin = Math.min(ymin, q[1]); ymax = Math.max(ymax, q[1]); }
  const yh = ymin + (ymax - ymin) * (p.hingeAt ?? 0.08);
  const sph = (x, y, lift = 0) => { const d = Math.hypot(x, y); const dir = d < 1e-9 ? F.n : add(mul(F.n, Math.cos(d)), mul(add(mul(F.t, x / d), mul(F.b, y / d)), Math.sin(d))); return mul(dir, rad + lift); };
  const H = sph(0, yh); const tw = p.twist || 0;
  const A = norm(add(mul(F.t, Math.cos(tw)), mul(F.b, Math.sin(tw))));
  const fold = p.fold; // folded corner {x,y, nx, ny, d} : fold over line
  const fn = (x, y, lift = 0) => {
    let P = sph(x, y, lift);
    const q = clamp((y - yh) / (ymax - yh), 0, 1);
    const ang = (p.open || 0) + (p.curl || 0) * q * q * q;
    if (ang) P = add(H, rotAxis(sub(P, H), A, ang));
    return P;
  };
  return { fn, F, ol, yh, ymax, ymin };
}

// ---------- renderer ----------
class Scene {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.main = document.createElement('canvas'); this.main.width = W; this.main.height = H;
    this.glow = document.createElement('canvas'); this.glow.width = W; this.glow.height = H;
    this.tmp = document.createElement('canvas'); this.tmp.width = W; this.tmp.height = H;
    this.m = this.main.getContext('2d'); this.g = this.glow.getContext('2d'); this.t = this.tmp.getContext('2d');
    this.denimPat = makeDenim(this.m); this.silkPat = makeSilk(this.m);
  }
  background(c0, c1, cx = this.W / 2, cy = this.H / 2) {
    const m = this.m; const gr = m.createRadialGradient(cx, cy, 0, cx, cy, Math.max(this.W, this.H) * 0.75);
    gr.addColorStop(0, c0); gr.addColorStop(1, c1); m.fillStyle = gr; m.fillRect(0, 0, this.W, this.H);
    this.g.fillStyle = '#000'; this.g.fillRect(0, 0, this.W, this.H);
  }
  finish(blurs = [[40, 0.9], [12, 0.9], [3, 0.6]]) {
    const m = this.m;
    for (const [b, a] of blurs) { m.save(); m.globalCompositeOperation = 'lighter'; m.globalAlpha = a; m.filter = `blur(${b}px)`; m.drawImage(this.glow, 0, 0); m.restore(); }
  }
  // draw one orb
  orb(o) {
    const P = Object.assign({}, PAL.rose, o.pal || {});
    const C = { cx: o.cx, cy: o.cy, S: o.S, D: 7 };
    const yaw = o.yaw ?? 0.4, pitch = o.pitch ?? -0.3, roll = o.roll ?? 0;
    const rotP = p => { let q = rotAxis(p, [0, 1, 0], yaw); q = rotAxis(q, [1, 0, 0], pitch); q = rotAxis(q, [0, 0, 1], roll); return q; };
    const proj = q => { const k = C.D / (C.D - q[2]); return [C.cx + C.S * q[0] * k, C.cy - C.S * q[1] * k, q[2], k]; };
    const W2S = p => proj(rotP(p));
    const L = norm([-0.5, 0.65, 0.75]);
    const items = [];
    const m = this.m, g = this.g, t = this.t;
    const hP = k => hex(P[k]);

    // ---- core
    const coreI = o.core ?? 1;
    items.push({ z: -0.05, draw: () => {
      const c = proj([0, 0, 0]);
      for (const ctx of [m, g]) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const R1 = C.S * (1.25 * Math.sqrt(coreI));
        let gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], R1);
        gr.addColorStop(0, rgba(hP('core1'), 0.22 * Math.min(1, coreI))); gr.addColorStop(0.5, rgba(hP('core1'), 0.12 * coreI)); gr.addColorStop(1, rgba(hP('core1'), 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c[0], c[1], R1, 0, TAU); ctx.fill();
        const R0 = C.S * (0.14 + 0.16 * coreI);
        gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], R0);
        gr.addColorStop(0, rgba(hP('core0'), 1)); gr.addColorStop(0.35, rgba(hP('core0'), 0.8 * Math.min(1, coreI + 0.2)));
        gr.addColorStop(0.7, rgba(hP('core1'), 0.35 * coreI)); gr.addColorStop(1, rgba(hP('core1'), 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c[0], c[1], R0, 0, TAU); ctx.fill(); ctx.restore();
      }
    } });

    // ---- sparks (working)
    if (o.sparks) {
      const r = rng(o.seed ?? 3);
      for (let i = 0; i < o.sparks; i++) {
        const d = norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]); const r0 = 0.15 + r() * 0.3, r1 = 1.1 + r() * 1.1;
        const sw = o.sparkSwirl ?? 0.9;
        const pts = []; for (let k = 0; k <= 12; k++) { const s = k / 12; const rr = r0 + (r1 - r0) * s; pts.push(mul(rotAxis(d, [0, 1, 0], sw * s * s), rr)); }
        const zz = rotP(pts[6])[2];
        items.push({ z: zz, draw: () => {
          for (const ctx of [m, g]) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
            for (let k = 0; k < 12; k++) { const a = W2S(pts[k]), b = W2S(pts[k + 1]); const s = k / 12; ctx.strokeStyle = rgba(mixc(hP('core0'), hP('core1'), s), (1 - s) * 0.7); ctx.lineWidth = (1 - s) * 2.2 * C.S / 300 + 0.3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
            ctx.restore();
          }
        } });
      }
    }

    // ---- panels
    for (const p of (o.panels || [])) {
      const PF = makePanelFn(p); const ol = PF.ol; const K = ol.length; const J = p.J || 7;
      const ring = j => (j / J);
      const grid = [], gridFlat = [];
      for (let j = 0; j <= J; j++) { const row = [], rowF = []; for (let k = 0; k < K; k++) { const s = ring(j); const x = ol[k][0] * s, y = ol[k][1] * s; const w = PF.fn(x, y, p.dome ? p.dome * (1 - s * s) : 0); row.push(w); rowF.push(rotP(w)); } grid.push(row); gridFlat.push(rowF); }
      const centroid = rotP(PF.fn(0, (PF.ymin + PF.ymax) * 0.1, 0));
      const zSort = p.z ?? centroid[2];
      items.push({ z: zSort + (p.zBias || 0), draw: () => this.drawPanel(p, PF, grid, gridFlat, K, J, P, proj, rotP, L, C) });
    }

    // ---- particle streams
    for (const st of (o.streams || [])) {
      const r = rng(st.seed || 5);
      for (let i = 0; i < st.n; i++) {
        const s = Math.pow(r(), st.headBias ?? 0.7); // denser near head (s→1)
        const base = st.curve(s);
        const jit = (st.spread ?? 0.03) * (0.4 + 0.6 * (1 - s) + 0.2);
        const q = add(base, [(r() - 0.5) * jit * 2, (r() - 0.5) * jit * 2, (r() - 0.5) * jit * 2]);
        const qc = rotP(q); const taper = Math.sin(Math.PI * Math.min(1, s * 1.05)) * 0.6 + 0.4 * s;
        const col = st.col ? hex(st.col) : hP('dust');
        const sz = (st.size ?? 1.3) * taper * (0.5 + r()) * C.S / 300;
        const a = (st.alpha ?? 0.8) * (0.25 + 0.75 * s) * (0.4 + 0.6 * r());
        items.push({ z: qc[2], pt: true, draw: () => { const sp = proj(qc); const rr = sz * sp[3]; m.globalCompositeOperation = 'lighter'; m.fillStyle = rgba(col, a); m.beginPath(); m.arc(sp[0], sp[1], rr, 0, TAU); m.fill(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(col, a * 0.8); g.beginPath(); g.arc(sp[0], sp[1], rr * 1.4, 0, TAU); g.fill(); m.globalCompositeOperation = 'source-over'; g.globalCompositeOperation = 'source-over'; } });
      }
      if (st.line) { // faint continuous silk line
        const N = 160;
        for (let i = 0; i < N; i++) { const a0 = st.curve(i / N), a1 = st.curve((i + 1) / N); const za = rotP(a0)[2]; const s = i / N;
          const col = st.lineCol ? hex(st.lineCol) : hP('edge');
          items.push({ z: za, draw: () => { const A = proj(rotP(a0)), B = proj(rotP(a1)); for (const ctx of [m, g]) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(col, st.line * Math.sin(Math.PI * s) * (ctx === g ? 1 : 0.6)); ctx.lineWidth = (st.lineW ?? 2) * Math.sin(Math.PI * s) * C.S / 300 + 0.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; } } });
        }
      }
    }

    // ---- veils: translucent particle surface between two curves
    for (const v of (o.veils || [])) {
      const N = v.N || 60, M = v.M || 10;
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        const s0 = i / N, s1 = (i + 1) / N, w0 = j / M, w1 = (j + 1) / M;
        const pt = (s, w) => v.surf(s, w);
        const a = pt(s0, w0), b = pt(s1, w0), c = pt(s1, w1), d = pt(s0, w1);
        const zc = rotP(mul(add(add(a, b), add(c, d)), 0.25))[2];
        const fade = Math.sin(Math.PI * s0) * Math.sin(Math.PI * (w0 + 0.5 / M)) ;
        items.push({ z: zc, draw: () => { const A = W2S(a), B = W2S(b), Cc = W2S(c), Dd = W2S(d); for (const ctx of [m, g]) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(hex(v.col || P.silk), (v.alpha ?? 0.08) * fade * (ctx === g ? 0.6 : 1)); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(Cc[0], Cc[1]); ctx.lineTo(Dd[0], Dd[1]); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; } } });
      }
      const r = rng(v.seed || 9);
      for (let i = 0; i < (v.dots || 0); i++) { const s = r(), w = r(); const q = v.surf(s, w); const qc = rotP(q); const fade = Math.sin(Math.PI * s) * Math.sin(Math.PI * w);
        items.push({ z: qc[2], draw: () => { const sp = proj(qc); for (const ctx of [m, g]) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(hex(v.dotCol || P.edge), 0.7 * fade); ctx.beginPath(); ctx.arc(sp[0], sp[1], 0.9 * C.S / 300, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; } } }); }
    }

    // ---- ribbons (fabric sash)
    for (const rb of (o.ribbons || [])) {
      const N = rb.N || 140; let cum = 0;
      const frame = s => { const c = rb.curve(s); const e = 1e-3; const T = norm(sub(rb.curve(Math.min(1, s + e)), rb.curve(Math.max(0, s - e)))); const R = norm(c); let side = norm(cross(T, R)); side = rotAxis(side, T, rb.twist ? rb.twist(s) : 0); const w = rb.width(s); return { c, side, w, T }; };
      const fr = []; for (let i = 0; i <= N; i++) fr.push(frame(i / N));
      for (let i = 0; i < N; i++) {
        const f0 = fr[i], f1 = fr[i + 1];
        const a = add(f0.c, mul(f0.side, -f0.w)), b = add(f1.c, mul(f1.side, -f1.w)), c = add(f1.c, mul(f1.side, f1.w)), d = add(f0.c, mul(f0.side, f0.w));
        const segLen = len(sub(f1.c, f0.c)); const cum0 = cum; cum += segLen;
        const zc = rotP(mul(add(f0.c, f1.c), 0.5))[2];
        const sAt = i / N;
        items.push({ z: zc + 0.02, draw: () => this.drawRibbonQuad(rb, [a, b, c, d], f0, f1, sAt, cum0, P, proj, rotP, L, C) });
      }
    }

    // ---- filigree / jewellery
    for (const fl of (o.filigree || [])) {
      const pts = fl.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const zc = rotP(mul(add(a, b), 0.5))[2]; const s = i / (pts.length - 1);
        items.push({ z: zc, draw: () => { const A = W2S(a), B = W2S(b); const w = (fl.w ?? 1.6) * (fl.taper ? (0.35 + 0.65 * Math.sin(Math.PI * s)) : 1) * C.S / 300;
          const lit = 0.55 + 0.45 * Math.sin(i * 0.3 + (fl.phase || 0));
          m.lineCap = 'round'; m.strokeStyle = rgba(mixc(hex('#8a5a20'), hex(fl.col || P.gold), lit), 1); m.lineWidth = w * A[3]; m.beginPath(); m.moveTo(A[0], A[1]); m.lineTo(B[0], B[1]); m.stroke();
          m.strokeStyle = rgba([255, 240, 200], 0.5 * lit); m.lineWidth = w * 0.35 * A[3]; m.stroke();
          g.lineCap = 'round'; g.strokeStyle = rgba(hex(fl.col || P.gold), (fl.glow ?? 0.35) * lit); g.lineWidth = w * 1.6; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); } });
      }
    }
    for (const nd of (o.nodes || [])) {
      const qc = rotP(nd.p);
      items.push({ z: qc[2] + 0.01, draw: () => { const sp = proj(qc); const R = (nd.r || 4) * C.S / 300 * sp[3];
        if (nd.pearl) { const gr = m.createRadialGradient(sp[0] - R * 0.35, sp[1] - R * 0.4, R * 0.1, sp[0], sp[1], R); gr.addColorStop(0, '#fffaf4'); gr.addColorStop(0.5, '#efdbe8'); gr.addColorStop(0.85, '#a99ac0'); gr.addColorStop(1, '#6d5a82'); m.fillStyle = gr; m.beginPath(); m.arc(sp[0], sp[1], R, 0, TAU); m.fill(); g.fillStyle = 'rgba(0,0,0,1)'; g.beginPath(); g.arc(sp[0], sp[1], R, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,230,240,0.25)'; g.beginPath(); g.arc(sp[0] - R * 0.3, sp[1] - R * 0.35, R * 0.35, 0, TAU); g.fill(); }
        else { for (const ctx of [m, g]) { ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], R * 3); gr.addColorStop(0, rgba(hex(nd.col || '#fff4dc'), 1)); gr.addColorStop(0.3, rgba(hex(nd.col2 || P.core1), 0.7)); gr.addColorStop(1, rgba(hex(nd.col2 || P.core1), 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sp[0], sp[1], R * 3, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; } } } });
    }

    // ---- dust
    if (o.dust) {
      const r = rng(o.seed ?? 17);
      for (let i = 0; i < o.dust; i++) {
        const d = norm([r() * 2 - 1, (r() * 2 - 1) * (o.dustFlat ?? 1), r() * 2 - 1]); const rr = (o.dustR0 ?? 1.15) + Math.pow(r(), 1.6) * (o.dustR ?? 1.6);
        let q = mul(d, rr); if (o.dustSwirl) q = rotAxis(q, [0, 1, 0], o.dustSwirl * (rr - 1));
        const qc = rotP(q); const a = (0.15 + 0.7 * r()) * (o.dustA ?? 1); const sz = (0.5 + r() * 1.2) * C.S / 300;
        items.push({ z: qc[2], draw: () => { const sp = proj(qc); m.globalCompositeOperation = 'lighter'; m.fillStyle = rgba(hP('dust'), a); m.beginPath(); m.arc(sp[0], sp[1], sz * sp[3], 0, TAU); m.fill(); m.globalCompositeOperation = 'source-over'; g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(hP('dust'), a * 0.6); g.beginPath(); g.arc(sp[0], sp[1], sz * 1.6, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; } });
      }
    }
    for (const ex of (o.extra || [])) items.push(ex({ rotP, proj, W2S, m, g, P, C }));

    items.sort((a, b) => a.z - b.z);
    for (const it of items) { m.save(); g.save(); it.draw(); m.restore(); g.restore(); }
  }

  drawPanel(p, PF, grid, gridR, K, J, P, proj, rotP, L, C) {
    const m = this.m, g = this.g; const fab = p.fabric || 'denim';
    const silk = fab === 'silk'; const pearl = fab === 'pearl'; const skel = fab === 'skeleton';
    const target = silk ? this.t : m; if (silk) { this.t.clearRect(0, 0, this.W, this.H); }
    const quads = [];
    // reference orientation sign
    const sgnRef = (() => { const a = gridR[J - 2][0], b = gridR[J - 2][Math.floor(K / 4)], c = gridR[J - 1][0]; const n = cross(sub(b, a), sub(c, a)); return 1; })();
    const scr = gridR.map(row => row.map(q => proj(q)));
    for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) {
      const k1 = (k + 1) % K;
      const a = gridR[j][k], b = gridR[j][k1], c = gridR[j + 1][k1], d = gridR[j + 1][k];
      let n = norm(cross(sub(c, a), sub(d, b)));
      // outward reference: unopened direction ~ panel normal rotated similarly; use flat sphere normal of a
      const ctr = mul(add(add(a, b), add(c, d)), 0.25);
      quads.push({ j, k, k1, n, ctr, z: ctr[2] });
    }
    // fix sign using panel center normal: ensure average normal points away from origin for unopened ring 1
    let avg = [0, 0, 0]; for (const q of quads) if (q.j === 1) avg = add(avg, q.n);
    const ref = rotP(PF.F.n); const flip = dot(avg, ref) < 0 ? -1 : 1;
    // with curl, compare to unopened isn't trivial; rely on parametric consistency
    quads.sort((a, b) => a.z - b.z);
    const base = hex(p.col || (silk ? P.silk : P.denim)); const dark = hex(P.denimDark); const lining = hex(P.lining);
    for (const q of quads) {
      const n = mul(q.n, flip); const v = norm(sub([0, 0, C.D], q.ctr)); const facing = dot(n, v);
      const outer = facing > 0; const nn = outer ? n : mul(n, -1);
      const lam = Math.max(0, dot(nn, L)); const fres = Math.pow(1 - Math.abs(facing), 2.2);
      // core light on the inner side: inner faces origin
      const toCore = norm(mul(q.ctr, -1)); const coreLit = Math.max(0, dot(outer ? mul(n, 1) : mul(n, -1), toCore)) ;
      const innerLit = Math.max(0, dot(mul(n, -1), toCore)) * (p.coreSpill ?? 1);
      const rr = q.j / J; // radial position (edge = 1)
      let col, alpha = 1;
      if (pearl) {
        const pal = p.pearl || ['#343B62', '#867CA7', '#D699B2', '#D1B7A2'];
        const f = Math.abs(facing);
        col = f > 0.7 ? mixc(hex(pal[1]), hex(pal[0]), (f - 0.7) / 0.3) : f > 0.35 ? mixc(hex(pal[2]), hex(pal[1]), (f - 0.35) / 0.35) : mixc(hex(pal[3]), hex(pal[2]), f / 0.35);
        col = scl(col, 0.35 + 0.55 * lam); const spec = Math.pow(Math.max(0, dot(norm(add(L, [0, 0, 1])), nn)), 30); col = mixc(col, hex('#fff0e0'), spec * 0.5);
        if (!outer) col = mixc(scl(hex(pal[0]), 0.6), lining, innerLit * innerLit * 0.2);
      } else if (silk) {
        col = outer ? mixc(scl(base, 0.5 + 0.45 * lam), hex(P.edge), fres * 0.6 + rr * rr * rr * 0.3) : mixc(scl(base, 0.55), mixc(hex(P.edge), lining, 0.5), 0.15 + innerLit * 0.35);
      } else if (skel) { continue; }
      else {
        col = outer ? scl(base, 0.5 + 0.75 * lam) : mixc(scl(dark, 0.8), lining, innerLit * innerLit * 0.22 * (p.coreSpill ?? 1));
        if (outer) col = mixc(col, hex(P.silk), fres * 0.35);
        if (outer && rr > 0.92) col = mixc(col, hex(P.edge), 0.25 * (p.hemGlow ?? 1)); // soft hem light
      }
      const pts = [scr[q.j][q.k], scr[q.j][q.k1], scr[q.j + 1][q.k1], scr[q.j + 1][q.k]];
      target.beginPath(); target.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) target.lineTo(pts[i][0], pts[i][1]); target.closePath();
      target.fillStyle = rgba(col, 1); target.fill(); target.strokeStyle = rgba(col, 1); target.lineWidth = 0.8; target.stroke();
      if (!silk && !pearl && outer) { target.globalAlpha = 0.55; target.fillStyle = this.denimPat; target.fill(); target.globalAlpha = 1; }
      if (silk) { target.globalAlpha = 0.35; target.fillStyle = this.silkPat; target.fill(); target.globalAlpha = 1; }
      if (pearl && outer) { target.globalAlpha = 0.12; target.fillStyle = this.silkPat; target.fill(); target.globalAlpha = 1; }
      // glow occlusion
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
      g.fillStyle = silk ? `rgba(0,0,0,${p.glowOcc ?? 0.45})` : '#000'; g.fill();
      if (silk) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(hex(P.edge), 0.10 * fres + 0.03); g.fill(); g.globalCompositeOperation = 'source-over'; }
      if (!outer && !silk && innerLit > 0.2) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(lining, 0.04 * innerLit * (p.coreSpill ?? 1)); g.fill(); g.globalCompositeOperation = 'source-over'; }
    }
    if (silk) { m.save(); m.globalAlpha = p.alpha ?? 0.45; m.drawImage(this.tmp, 0, 0); m.restore(); }

    // facing per outline vertex
    const facingAt = (j, k) => { const a = gridR[j][k], b = gridR[j][(k + 1) % K], c = gridR[j - 1][k]; const n = mul(norm(cross(sub(b, a), sub(c, a))), 1); const v = norm(sub([0, 0, C.D], a)); return dot(n, v); };
    let sgn = 0; { let s = 0; for (let k = 0; k < K; k += 3) s += facingAt(J, k); sgn = 1; }
    // determine true outer sign at centre ring using flip logic
    const outerAt = (j, k) => { const a = gridR[j][k], b = gridR[j][(k + 1) % K], c = gridR[Math.max(0, j - 1)][k]; let n = norm(cross(sub(b, a), sub(c, a))); const ref = norm(cross(sub(gridR[1][1], gridR[1][0]), sub(gridR[0][0], gridR[1][0]))); return n; };

    // ring polyline at radius s (local) -> screen with visibility
    const ringPts = (s, lift = 0.004) => { const out = []; for (let k = 0; k <= K; k++) { const kk = k % K; const x = PF.ol[kk][0] * s, y = PF.ol[kk][1] * s; out.push(proj(rotP(PF.fn(x, y, lift)))); } return out; };
    const vis = (k) => { const q = quadsVis[k % K]; return q; };
    const quadsVis = []; for (let k = 0; k < K; k++) { const a = gridR[J - 1][k], b = gridR[J - 1][(k + 1) % K], c = gridR[J][(k + 1) % K], d = gridR[J][k]; const n = mul(norm(cross(sub(c, a), sub(d, b))), flip); const v = norm(sub([0, 0, C.D], a)); quadsVis.push(dot(n, v) > 0); }
    const strokeRing = (ctx, s, style, w, dash, glowA, onlyOuter = true) => {
      const pts = ringPts(s); ctx.save(); ctx.strokeStyle = style; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
      ctx.beginPath(); let pen = false; for (let k = 0; k < K; k++) { if (onlyOuter && !quadsVis[k]) { pen = false; continue; } if (!pen) { ctx.moveTo(pts[k][0], pts[k][1]); pen = true; } ctx.lineTo(pts[k + 1][0], pts[k + 1][1]); } ctx.stroke(); ctx.restore();
    };
    const sc = C.S / 300;
    if (silk) {
      strokeRing(m, 1, rgba(hex(P.edge), 0.95), 1.6 * sc, null, 0, false);
      strokeRing(g, 1, rgba(hex(P.edge), 0.9), 3.5 * sc, null, 0, false);
      strokeRing(m, 0.9, rgba(hex(P.edge), 0.35), 0.9 * sc, [3 * sc, 3 * sc]);
    } else if (pearl) {
      strokeRing(m, 1, rgba(hex(p.rim || '#f6e6d6'), 0.85), 1.4 * sc, null, 0, false);
      strokeRing(g, 1, rgba(hex(p.rim || '#e8c9c6'), 0.5), 3 * sc, null, 0, false);
    } else if (skel) {
      strokeRing(m, 1, rgba(hex(P.gold), 1), 2.2 * sc, null, 0, false);
      strokeRing(g, 1, rgba(hex(P.gold), 0.6), 3 * sc, null, 0, false);
    } else {
      strokeRing(m, 1, rgba(scl(hex(P.denimDark), 0.6), 1), 3 * sc, null, 0, false);
      strokeRing(m, 0.985, rgba(hex(P.edge), 0.35 * (p.hemGlow ?? 1)), 1.2 * sc, null, 0, true);
      strokeRing(g, 0.99, rgba(hex(P.edge), 0.25 * (p.hemGlow ?? 1)), 2.5 * sc, null, 0, true);
      if (p.stitch !== false) {
        for (const s of [0.9, 0.84]) {
          strokeRing(m, s, rgba(hex(P.stitch), 0.95), 1.5 * sc, [4.5 * sc, 3.5 * sc]);
          strokeRing(g, s, rgba(hex(P.stitch), 0.35 * (p.stitchGlow ?? 1)), 2.5 * sc, [4.5 * sc, 3.5 * sc]);
        }
      }
    }
    // embroidery: arrays of local polylines
    if (p.embroidery) {
      const e = p.embroidery;
      for (const line of e.lines) {
        const pts = line.pts.map(([x, y]) => proj(rotP(PF.fn(x, y, 0.006))));
        // visibility test: use centre quad
        if (!quadsVis[0] && !quadsVis[Math.floor(K / 2)]) { }
        for (const [ctx, a, w] of [[m, 1, 1.6], [g, e.glow ?? 0.8, 3]]) {
          ctx.save(); ctx.strokeStyle = rgba(hex(line.col || e.col || P.stitch), a * (line.a ?? 1)); ctx.lineWidth = w * sc * (line.w ?? 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          if (line.dash) ctx.setLineDash(line.dash.map(d => d * sc));
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); ctx.restore();
        }
        if (line.pad) for (const end of [pts[pts.length - 1]]) { for (const [ctx, a] of [[m, 1], [g, 1]]) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(hex('#ffe2b0'), a); ctx.beginPath(); ctx.arc(end[0], end[1], 2.2 * sc, 0, TAU); ctx.fill(); ctx.restore(); } }
      }
    }
    // skeleton veins
    if (skel && p.veins) {
      for (const line of p.veins) {
        const pts = line.pts.map(([x, y]) => proj(rotP(PF.fn(x, y, 0))));
        for (const [ctx, a, w, col] of [[m, 1, line.w, P.gold], [m, 0.5, line.w * 0.35, '#fff2d0'], [g, 0.45, line.w * 1.6, P.gold]]) {
          ctx.save(); ctx.strokeStyle = rgba(hex(col), a); ctx.lineWidth = w * sc; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); ctx.restore();
        }
      }
      for (const nd of (p.veinNodes || [])) { const sp = proj(rotP(PF.fn(nd[0], nd[1], 0))); for (const ctx of [m, g]) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], 9 * sc); gr.addColorStop(0, 'rgba(255,245,220,1)'); gr.addColorStop(0.3, rgba(hex(P.core1), 0.7)); gr.addColorStop(1, rgba(hex(P.core1), 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sp[0], sp[1], 9 * sc, 0, TAU); ctx.fill(); ctx.restore(); } }
    }
  }

  drawRibbonQuad(rb, Q, f0, f1, s, cum0, P, proj, rotP, L, C) {
    const m = this.m, g = this.g; const sc = C.S / 300;
    const R = Q.map(q => rotP(q)); const S = R.map(q => proj(q));
    let n = norm(cross(sub(R[2], R[0]), sub(R[3], R[1]))); const ctr = mul(add(add(R[0], R[1]), add(R[2], R[3])), 0.25);
    const v = norm(sub([0, 0, C.D], ctr)); let facing = dot(n, v); const nn = facing > 0 ? n : mul(n, -1);
    const lam = Math.max(0, dot(nn, L)); const fres = Math.pow(1 - Math.abs(facing), 2);
    const end = Math.min(1, Math.min(s, 1 - s) * (rb.fadeEnds ?? 8));
    const silk = rb.fabric === 'silk';
    const base = hex(rb.col || (silk ? P.ribbon : P.denim));
    let col = silk ? mixc(scl(base, 0.55 + 0.5 * lam), hex('#ffe0f4'), fres * 0.6) : scl(base, 0.3 + 0.8 * lam);
    if (!silk && facing < 0) col = scl(hex(P.denimDark), 0.7 + 0.5 * lam);
    m.beginPath(); m.moveTo(S[0][0], S[0][1]); for (let i = 1; i < 4; i++) m.lineTo(S[i][0], S[i][1]); m.closePath();
    m.globalAlpha = (silk ? (rb.alpha ?? 0.5) * (0.5 + 0.5 * fres) : 1) * end;
    m.fillStyle = rgba(col, 1); m.fill(); if (!silk) { m.strokeStyle = rgba(col, 1); m.lineWidth = 0.7; m.stroke(); m.globalAlpha *= 0.55; m.fillStyle = this.denimPat; m.fill(); }
    m.globalAlpha = 1;
    g.beginPath(); g.moveTo(S[0][0], S[0][1]); for (let i = 1; i < 4; i++) g.lineTo(S[i][0], S[i][1]); g.closePath();
    if (silk) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(base, 0.12 * end); g.fill(); g.globalCompositeOperation = 'source-over'; } else { g.fillStyle = `rgba(0,0,0,${end})`; g.fill(); }
    // edges
    const edge = (A, B, col, a, w, ctx, dash, off) => { ctx.save(); ctx.strokeStyle = rgba(col, a * end); ctx.lineWidth = w; ctx.lineCap = 'butt'; if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = off; } ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.restore(); };
    if (silk) { edge(S[0], S[1], hex(P.edge), 0.9, 1.3 * sc, m); edge(S[3], S[2], hex(P.edge), 0.9, 1.3 * sc, m); edge(S[0], S[1], hex(P.edge), 0.8, 3 * sc, g); edge(S[3], S[2], hex(P.edge), 0.8, 3 * sc, g); }
    else {
      edge(S[0], S[1], hex(P.edge), 0.45, 1.2 * sc, m); edge(S[3], S[2], hex(P.edge), 0.45, 1.2 * sc, m);
      if (facing > 0 || rb.stitchBoth) for (const t of [0.13, 0.22, 0.78, 0.87]) {
        const A = proj(rotP(add(mul(Q[0], 1 - t), mul(Q[3], t)))), B = proj(rotP(add(mul(Q[1], 1 - t), mul(Q[2], t))));
        const off = -cum0 * C.S;
        edge(A, B, hex(P.stitch), 0.95, 1.4 * sc, m, [4 * sc, 3 * sc], off); edge(A, B, hex(P.stitch), 0.3, 2.4 * sc, g, [4 * sc, 3 * sc], off);
      }
    }
  }
  label(title, sub, x, y, opts = {}) {
    const m = this.m; m.save(); m.textAlign = opts.align || 'left';
    m.fillStyle = opts.col || 'rgba(255,236,246,0.95)'; m.font = `${opts.tw || 600} ${opts.ts || 40}px Inter`; m.fillText(title, x, y);
    if (sub) { m.fillStyle = opts.sc || 'rgba(230,200,225,0.75)'; m.font = `400 ${opts.ss || 22}px Inter`; const lines = Array.isArray(sub) ? sub : [sub]; lines.forEach((l, i) => m.fillText(l, x, y + (opts.ts || 40) * 0.95 + i * (opts.ss || 22) * 1.35)); }
    m.restore();
  }
}
window.R = { Scene, rng, add, sub, mul, dot, cross, len, norm, rotAxis, hex, mixc, dirFrom, fib, clamp, smooth, TAU, PAL };
