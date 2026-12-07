(function(){
const { Scene, rng, add, sub, mul, norm, rotAxis, dirFrom, fib, TAU, cross, dot } = R;

// ---------- building blocks ----------
function denimShell(n, size, opts = {}) {
  const out = []; const r = rng(opts.seed || 1);
  for (let i = 0; i < n; i++) {
    const d = fib(n, i);
    out.push(Object.assign({ dir: d, shape: 'tri', size: size * (1 + (r() - 0.5) * (opts.vary || 0)), rot: r() * TAU, fabric: 'denim', rad: opts.rad || 1, open: opts.open || 0, curl: opts.curl || 0, twist: opts.twist || 0, dome: 0.03 }, opts.each ? opts.each(i, d, r) : {}));
  }
  return out;
}
function silkPetals(n, opts = {}) {
  const out = []; const r = rng(opts.seed || 2);
  for (let i = 0; i < n; i++) {
    const d = fib(n, i + (opts.offset ?? 0.5));
    out.push(Object.assign({ dir: rotAxis(d, [0, 1, 0], 0.4), shape: 'petal', L: opts.L || 0.95, W: opts.W || 0.3, rot: (opts.rot ?? 0) + r() * (opts.rotJit ?? 0.6), fabric: 'silk', rad: opts.rad || 1.06, open: opts.open || 0, curl: opts.curl || 0, twist: opts.twist ?? 0.5, alpha: opts.alpha ?? 0.42 }, opts.each ? opts.each(i, d, r) : {}));
  }
  return out;
}
// curve helpers
function orbitCurve(o) { // tilted wobbly orbit, s in [0,1]
  const ax = norm(o.axis || [0.2, 1, 0.1]); let e1 = norm(cross(ax, [0.3, 0.1, 1])); const e2 = cross(ax, e1);
  return s => { const a = (o.a0 || 0) + s * (o.sweep || TAU); const rr = (o.r || 1.45) + (o.wob || 0.12) * Math.sin(a * (o.k || 2) + (o.ph || 0)); const h = (o.h || 0.15) * Math.sin(a * (o.kh || 3) + (o.ph2 || 0)); return add(add(mul(e1, Math.cos(a) * rr), mul(e2, Math.sin(a) * rr)), mul(ax, h)); };
}
function braid(base, amp, k, ph) { // offset a curve around itself
  return s => { const e = 1e-3; const c = base(s); const T = norm(sub(base(Math.min(1, s + e)), base(Math.max(0, s - e)))); const Rr = norm(c); const B = norm(cross(T, Rr)); const a = s * k * TAU + ph; return add(c, add(mul(Rr, Math.cos(a) * amp), mul(B, Math.sin(a) * amp))); };
}

// ---------- 1. The Weaver ----------
function weaver() {
  const S = new Scene(1400, 1400); S.background('#3a1236', '#0e030c');
  const panels = [...denimShell(8, 0.62, { seed: 3, vary: 0.15 }), ...silkPetals(10, { seed: 5, open: 0.12, curl: 0.4, L: 0.8, W: 0.26 })];
  const b1 = orbitCurve({ axis: [0.35, 1, 0.2], r: 1.5, sweep: TAU * 0.9, a0: 0.2, wob: 0.18, k: 2, h: 0.25, kh: 2 });
  const b2 = orbitCurve({ axis: [-0.6, 0.8, 0.3], r: 1.38, sweep: TAU * 0.75, a0: 2.2, wob: 0.2, k: 3, h: 0.2, kh: 3, ph: 1 });
  const b3 = orbitCurve({ axis: [0.9, 0.4, -0.3], r: 1.65, sweep: TAU * 0.6, a0: 4.0, wob: 0.25, k: 2, h: 0.3, kh: 2, ph: 2 });
  const streams = [
    { curve: braid(b1, 0.07, 3, 0), n: 4500, col: '#ffc070', seed: 1, spread: 0.035, size: 1.7, line: 0.9, lineW: 3, lineCol: '#ffd29a' },
    { curve: braid(b1, 0.07, 3, Math.PI), n: 4500, col: '#f0a8dc', seed: 2, spread: 0.035, size: 1.7, line: 0.9, lineW: 3 },
    { curve: b2, n: 4000, col: '#d9b8ff', seed: 3, spread: 0.05, size: 1.5, line: 0.7, lineW: 3, lineCol: '#d9b8ff' },
    { curve: braid(b3, 0.05, 2, 1), n: 1800, col: '#ffcf8a', seed: 4, spread: 0.05, size: 1.2, line: 0.35, lineCol: '#ffcf8a' },
  ];
  // particle veil: a thin surface sweeping across the front
  const vb = orbitCurve({ axis: [0.1, 1, -0.5], r: 1.22, sweep: TAU * 0.45, a0: -1.0, wob: 0.05, k: 2, h: 0.05 });
  const veils = [{ surf: (s, w) => { const c = vb(s); return add(mul(c, 1 + 0.05 * Math.sin(w * 6 + s * 8)), [0, (w - 0.5) * 0.9 + 0.2 * Math.sin(s * 5), 0]); }, N: 70, M: 14, alpha: 0.16, col: '#c9a0e8', dots: 4000, dotCol: '#f3c6ee', seed: 4 }];
  S.orb({ cx: 700, cy: 680, S: 300, yaw: 0.5, pitch: -0.3, panels, streams, veils, core: 0.9, dust: 900, dustR: 2.0 });
  S.finish();
  S.label('The Weaver', ['Fluid particle choreography: silken streams with a head and a tapering tail,', 'two streams braiding and parting, a particle veil drifting over the denim.'], 60, 1290);
  return S.main;
}

// ---------- 2. The Geek ----------
function circuitLines(seed, size) {
  const r = rng(seed); const lines = [];
  for (let i = 0; i < 7; i++) {
    let x = (r() - 0.5) * size * 0.9, y = -size * 0.55 + r() * size * 0.3; const pts = [[x, y]];
    let dir = [0, 1];
    for (let s = 0; s < 4; s++) { const L = size * (0.12 + r() * 0.22); x += dir[0] * L; y += dir[1] * L; pts.push([x, y]); const turn = r(); dir = turn < 0.33 ? [0.7071, 0.7071] : turn < 0.66 ? [-0.7071, 0.7071] : [0, 1]; }
    lines.push({ pts: densify(pts.filter(p => Math.hypot(p[0], p[1]) < size * 0.68)), pad: true, w: 0.9, col: i % 3 === 0 ? '#ffd27a' : '#ff8a40' });
  }
  return lines.filter(l => l.pts.length > 2);
}
function densify(pts, n = 8) { const out = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n; out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]); } if (pts.length) out.push(pts[pts.length - 1]); return out; }
function sashiko(size) { const lines = []; for (const rr of [0.14, 0.24, 0.34, 0.44]) { const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU; pts.push([Math.cos(a) * rr * size, Math.sin(a) * rr * size]); } lines.push({ pts, dash: [3, 3], col: '#f6e4ff', w: 0.8, a: 0.9 }); } for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; lines.push({ pts: densify([[Math.cos(a) * 0.14 * size, Math.sin(a) * 0.14 * size], [Math.cos(a) * 0.44 * size, Math.sin(a) * 0.44 * size]]), dash: [3, 3], col: '#f6e4ff', w: 0.8, a: 0.8 }); } return lines; }
function botanical(size) { const lines = []; const stem = []; for (let i = 0; i <= 30; i++) { const t = i / 30; stem.push([Math.sin(t * 3) * size * 0.15, (t - 0.5) * size * 0.9]); } lines.push({ pts: stem, col: '#e9a0d0', w: 1 }); for (let k = 0; k < 6; k++) { const t = 0.15 + k * 0.13; const base = [Math.sin(t * 3) * size * 0.15, (t - 0.5) * size * 0.9]; const sd = k % 2 ? 1 : -1; const leaf = []; for (let i = 0; i <= 16; i++) { const u = i / 16; leaf.push([base[0] + sd * u * size * 0.25, base[1] + Math.sin(u * Math.PI) * size * 0.08 + u * size * 0.1]); } lines.push({ pts: leaf, col: '#e9a0d0', w: 0.8 }); } return lines; }

function geek() {
  const S = new Scene(1400, 1400); S.background('#3a1236', '#0e030c');
  const sizes = [0.85, 0.52, 0.58, 0.45, 0.72, 0.5, 0.55, 0.62, 0.48];
  const panels = denimShell(9, 0.4, { seed: 8, each: (i) => ({ size: sizes[i], rad: 1 + (i % 3) * 0.02, open: i === 2 ? 0.25 : 0, hingeAt: 0.1 }) });
  // embroidery on front panels
  panels[4].embroidery = { lines: circuitLines(3, 0.7), glow: 1 };
  panels[0].embroidery = { lines: circuitLines(11, 0.85), glow: 1 };
  panels[7].embroidery = { lines: sashiko(0.62), glow: 0.3 };
  panels[6].embroidery = { lines: botanical(0.55), glow: 0.4 };
  const sash = { curve: s => { const a = -1.2 + s * 4.6; const r = 1.18 + 0.12 * Math.sin(s * 5); return rotAxis([Math.cos(a) * r, 0.25 * Math.sin(a * 1.5) + 0.1, Math.sin(a) * r], [1, 0, 0.2], -0.55); }, width: s => 0.1 + 0.06 * Math.sin(s * Math.PI), twist: s => Math.sin(s * 6) * 0.9 + s * 1.5, N: 180, fadeEnds: 30 };
  S.orb({ cx: 700, cy: 680, S: 310, yaw: 0.95, pitch: -0.25, roll: 0.1, panels, ribbons: [sash], core: 0.75, dust: 600, streams: [
    { curve: orbitCurve({ axis: [0.2, 1, 0.4], r: 1.5, sweep: TAU * 0.55, a0: 1.5, wob: 0.1 }), n: 1500, col: '#ffc070', seed: 9, spread: 0.03 }] });
  S.finish();
  S.label('The Geek', ['Textile personality: asymmetric panels, a floating denim sash with orange double', 'stitching, embroidered circuitry that lights up, sashiko and botanical stitching.'], 60, 1290);
  return S.main;
}

// ---------- 3. Bloom sequence ----------
function bloomOrb(t, seedRot = 0) { // t: 0 wrapped -> 1 full bloom
  const st = i => R.clamp(t * 1.6 - i * 0.04); // staggered
  const denim = denimShell(6, 0.7, { seed: 12, each: (i) => ({ open: 0.25 * st(i) * R.smooth(t), hingeAt: 0.05, coreSpill: 1 }) });
  const silk = [];
  const rings = [{ n: 10, rad: 1.07, L: 0.95, W: 0.3 }, { n: 8, rad: 1.12, L: 1.05, W: 0.34 }];
  let idx = 0;
  rings.forEach((rg, ri) => { for (let i = 0; i < rg.n; i++) { const d = fib(rg.n, i + 0.5 + ri * 0.33); const k = R.smooth(R.clamp(t * 1.5 - (idx % 7) * 0.07)); idx++;
    silk.push({ dir: rotAxis(d, [0, 1, 0], ri * 0.6 + seedRot), shape: 'petal', L: rg.L, W: rg.W * (0.7 + 0.25 * k), rot: 0.6 + ri * 0.4, fabric: 'silk', rad: rg.rad, open: 0.05 + 0.95 * k, curl: -0.25 + 1.9 * k, twist: 0.7, alpha: 0.35 + 0.12 * k, hingeAt: 0.04 }); } });
  const sw = (ph, r0, tilt) => ({ fabric: 'silk', curve: s => { const a = ph + s * (3.5 + 1.5 * t); const r = r0 + 0.45 * t * Math.sin(s * Math.PI); return rotAxis([Math.cos(a) * r, 0.18 * Math.sin(a * 2), Math.sin(a) * r], [1, 0, 0.3], tilt); }, width: s => (0.03 + 0.11 * t) * Math.sin(s * Math.PI), twist: s => s * 3 * t, N: 150, alpha: 0.45, fadeEnds: 6 });
  return { panels: [...denim, ...silk], ribbons: [sw(0, 1.17, -0.5), sw(2.8, 1.2, 0.6)], core: 0.45 + 1.0 * t, sparks: Math.round(140 * t * t), sparkSwirl: 1.2, dust: 300 + 700 * t, dustR: 0.8 + 1.4 * t, dustSwirl: 0.8 * t };
}
function bloomSequence() {
  const S = new Scene(2700, 1150); S.background('#2e0e2b', '#0c030a', 1350, 520);
  const frames = [[0, 'Idle: wrapped', 'Compact ball, silk lying close, soft glow inside'], [0.45, 'Waking', 'Petals unfold one after another, from the core out'], [1, 'Working: in bloom', 'Silk curls back in a pinwheel, gold bursts through']];
  frames.forEach(([t, title, sub], i) => { const cx = 450 + i * 900; S.orb(Object.assign({ cx, cy: 500, S: 235, yaw: 0.3, pitch: -0.35, seed: 4 + i }, bloomOrb(t))); });
  S.finish();
  frames.forEach(([t, title, sub], i) => { const cx = 450 + i * 900; S.label(title, sub, cx, 1010, { align: 'center', ts: 36, ss: 22 }); });
  S.label('The Bloom', null, 60, 80, { ts: 44 });
  return S.main;
}

// ---------- 4. The Artisan ----------
function scrollCurve(center, a0, sweep, r, curlR, frame) { // great-circle-ish arc ending in a spiral scroll
  const pts = []; const [e1, e2] = frame;
  for (let i = 0; i <= 80; i++) { const a = a0 + sweep * i / 80; pts.push(add(mul(e1, Math.cos(a) * r), mul(e2, Math.sin(a) * r))); }
  // spiral at the end, in the tangent plane
  const end = pts[pts.length - 1]; const T = norm(sub(end, pts[pts.length - 2])); const N = norm(end); const B = cross(T, N);
  for (let i = 1; i <= 60; i++) { const u = i / 60; const ang = u * TAU * 1.3; const rr = curlR * (1 - u * 0.85); pts.push(add(end, add(mul(T, Math.sin(ang) * rr), mul(B, (1 - Math.cos(ang)) * rr)))); }
  return pts;
}
function leafVeins(L) { const veins = [{ pts: densify([[0, -0.42 * L], [0, 0.5 * L]], 20), w: 2 }]; const nodes = []; for (let k = 0; k < 6; k++) { const y = -0.3 * L + k * 0.13 * L; for (const sd of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push([sd * u * 0.2 * L * (1 - k * 0.1), y + u * 0.14 * L]); } veins.push({ pts, w: 1.2 }); const e = pts[pts.length - 1]; nodes.push(e); const sub2 = []; for (let i = 0; i <= 6; i++) { const u = i / 6; sub2.push([pts[6][0] + sd * u * 0.06 * L, pts[6][1] - u * 0.06 * L]); } veins.push({ pts: sub2, w: 0.7 }); } } return { veins, nodes }; }
function artisan() {
  const S = new Scene(1400, 1400); S.background('#2b2340', '#0b0814');
  const pearlPal = ['#343B62', '#867CA7', '#D699B2', '#E8D2B8'];
  const panels = denimShell(8, 0.64, { seed: 21, each: (i) => ({ fabric: 'pearl', pearl: pearlPal, open: 0.08, hingeAt: 0.1 }) });
  const lv = leafVeins(0.95);
  panels.push({ dir: [0.25, 0.25, 1], shape: 'petal', L: 0.95, W: 0.34, rot: 0.4, fabric: 'skeleton', rad: 1.1, open: 0.15, curl: 0.3, veins: lv.veins, veinNodes: lv.nodes.filter((_, i) => i % 3 === 0) });
  panels.push({ dir: [-0.7, -0.4, 0.6], shape: 'petal', L: 0.8, W: 0.3, rot: 2.2, fabric: 'skeleton', rad: 1.1, open: 0.1, curl: 0.2, veins: leafVeins(0.8).veins, veinNodes: [] });
  const filigree = []; const nodes = []; const r = rng(31);
  for (let i = 0; i < 7; i++) {
    const ax = norm([r() - 0.5, r() * 0.8 + 0.4, r() - 0.5]); const e1 = norm(cross(ax, [0.3, 0.2, 1])); const e2 = cross(ax, e1);
    const rr = 1.16 + r() * 0.3; const a0 = r() * TAU, sw = 1.2 + r() * 1.6;
    const pts = scrollCurve(null, a0, sw, rr, 0.08 + r() * 0.06, [e1, e2]);
    filigree.push({ pts, w: 1.6 + r(), taper: true, phase: i });
    // second scroll at start
    const pts2 = scrollCurve(null, a0, -0.5, rr, 0.06, [e1, e2]); filigree.push({ pts: pts2, w: 1.4, taper: true });
    for (let k = 0; k < 3; k++) { const p = pts[Math.floor(10 + r() * 60)]; nodes.push({ p, r: 3.5, col: '#fff6e0' }); }
    nodes.push({ p: pts[80], r: 6.5, pearl: true });
  }
  // fine orbital arcs with nodes
  for (let i = 0; i < 4; i++) { const ax = norm([r() - 0.5, 1, r() - 0.5]); const e1 = norm(cross(ax, [1, 0, 0.3])); const e2 = cross(ax, e1); const rr = 1.55 + i * 0.08; const pts = []; const a0 = r() * TAU; for (let k = 0; k <= 140; k++) { const a = a0 + k / 140 * 2.6; pts.push(add(mul(e1, Math.cos(a) * rr), mul(e2, Math.sin(a) * rr))); } filigree.push({ pts, w: 0.8, taper: true, glow: 0.5 }); for (let k = 0; k < 3; k++) nodes.push({ p: pts[20 + k * 45], r: 3 + k, col: '#fff', col2: '#ffcf8a' }); }
  S.orb({ cx: 700, cy: 680, S: 300, yaw: 0.2, pitch: -0.25, panels, filigree, nodes, core: 0.85, dust: 500, pal: { dust: '#ffe2b0', gold: '#f2c46a', lining: '#e8c9c6', edge: '#e8c9c6', silk: '#C1A1CC' } });
  S.finish();
  S.label('The Artisan', ['Delicate ornament: pearlescent panels that shift indigo → lavender → rose → champagne', 'with angle, Art Nouveau gold filigree with pearls, and skeletal leaf-vein panels.'], 60, 1290);
  return S.main;
}

// ---------- 5. Palettes ----------
function palettes() {
  const S = new Scene(1800, 1990); S.background('#1a1020', '#08050a');
  const P = [
    ['Champagne and indigo', ['#21192D', '#343B62', '#867CA7', '#D1B7A2', '#FFE5B5'], 'Restrained, close to today\'s Rosie'],
    ['Rose and violet', ['#22162F', '#58436F', '#9679AC', '#D699B2', '#FBD8BB'], 'Warmer and expressive'],
    ['Moonlight and copper', ['#161C30', '#334466', '#9CAFCF', '#D19B80', '#F7E5D5'], 'Cooler, geekier, technological'],
    ['Opalescent', ['#29233F', '#8F83BC', '#C1A1CC', '#E8C9C6', '#C6E5E1'], 'Soft, iridescent, otherworldly'],
  ];
  P.forEach(([name, c, sub], i) => {
    const cx = 450 + (i % 2) * 900, cy = 430 + Math.floor(i / 2) * 900;
    const m = S.m; m.fillStyle = c[0]; m.fillRect((i % 2) * 900 + 8, Math.floor(i / 2) * 900 + 8, 884, 884);
    const gr = m.createRadialGradient(cx, cy, 0, cx, cy, 520); gr.addColorStop(0, R.rgbaHex ? '' : 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); m.fillStyle = gr; m.fillRect((i % 2) * 900 + 8, Math.floor(i / 2) * 900 + 8, 884, 884);
    const pal = { denim: c[1], denimDark: c[0], silk: c[2], edge: c[3], ribbon: c[3], core0: c[4], core1: c[3], dust: c[4], stitch: c[3], lining: c[4], gold: c[4] };
    const denim = denimShell(6, 0.68, { seed: 12, each: () => ({ fabric: 'pearl', pearl: [c[1], c[2], c[3], c[4]], open: 0.1, rim: c[3] }) });
    const silk = silkPetals(10, { seed: 3, open: 0.3, curl: 0.8, L: 0.85, W: 0.26, rad: 1.08, alpha: 0.35 });
    S.orb({ cx, cy, S: 215, yaw: 0.3 + i, pitch: -0.3, panels: [...denim, ...silk], core: 0.8, sparks: 30, dust: 500, pal, seed: i + 2 });
  });
  S.finish();
  P.forEach(([name, c, sub], i) => { const x = (i % 2) * 900 + 50, y = Math.floor(i / 2) * 900 + 780; S.label(name, sub, x, y, { ts: 34, ss: 20 }); c.forEach((h, k) => { S.m.fillStyle = h; S.m.strokeStyle = 'rgba(255,255,255,0.4)'; S.m.lineWidth = 1.5; S.m.beginPath(); S.m.roundRect(x + 470 + k * 74, y - 30, 62, 62, 10); S.m.fill(); S.m.stroke(); S.m.fillStyle = 'rgba(255,255,255,0.6)'; S.m.font = '400 13px JetBrains Mono'; S.m.fillText(h, x + 470 + k * 74, y + 52); }); });
  S.label('Colour separation', ['The same orb in the four palettes from section 5.2, with the core kept apart from the shielding and particles.'], 50, 1880, { ts: 36, ss: 22 });
  return S.main;
}

// ---------- 6. Poses ----------
function poses() {
  const S = new Scene(2400, 1400); S.background('#2e0e2b', '#0c030a');
  const st = [
    ['Resting', 'compact shielding, relaxed dust', { o: 0.02, c: 0.5, sp: 0, d: 250, dr: 0.7, tilt: 0, streams: 0 }],
    ['Curious', 'tilted, partly expanded', { o: 0.35, c: 0.7, sp: 0, d: 350, dr: 1.0, tilt: 0.45, streams: 1, one: true }],
    ['Focused', 'stable shell, particles gathered near the core', { o: 0.12, c: 1.0, sp: 0, d: 700, dr: 0.35, dr0: 1.05, tilt: 0, streams: 0 }],
    ['Busy', 'expanded, many independent processes', { o: 0.7, c: 0.95, sp: 60, d: 600, dr: 1.4, tilt: 0.1, streams: 3 }],
    ['Satisfied', 'brief expansion, particle release', { o: 0.5, c: 0.85, sp: 110, d: 1200, dr: 2.0, tilt: -0.1, streams: 0 }],
    ['Sleepy', 'inward-folding, minimal activity', { o: -0.12, c: 0.3, sp: 0, d: 80, dr: 0.5, tilt: -0.2, streams: 0, dim: true }],
    ['Waking', 'sequential, flower-like unfolding', { o: 0.5, c: 0.8, sp: 20, d: 300, dr: 1.0, tilt: 0, streams: 0, stagger: true }],
  ];
  const cell = (i) => { const k = i + 1; return [300 + (k % 4) * 600, 330 + Math.floor(k / 4) * 620]; };
  st.forEach(([name, sub, p], i) => {
    const [cx, cy] = cell(i);
    const denim = denimShell(6, 0.7, { seed: 12, each: (j) => ({ open: Math.max(0, p.o * 0.35) * (p.stagger ? (j < 3 ? 1 : 0) : 1), hingeAt: 0.05, rad: p.o < 0 ? 0.97 : 1 }) });
    const silk = silkPetals(12, { seed: 4, rad: p.o < 0 ? 1.02 : 1.07, L: 0.9, W: 0.3, each: (j) => { const k = p.stagger ? R.clamp(1.6 - j * 0.16) : 1; return { open: (p.o < 0 ? -0.05 : p.o * 0.9 * k), curl: p.o < 0 ? -0.3 : p.o * 1.8 * k, alpha: p.dim ? 0.4 : 0.6 }; } });
    const streams = []; for (let s = 0; s < p.streams; s++) streams.push({ curve: orbitCurve({ axis: [Math.sin(s * 2.1), 1, Math.cos(s * 1.3)], r: 1.4 + s * 0.12, sweep: TAU * (p.one ? 0.4 : 0.5), a0: s * 2, wob: 0.12 }), n: 900, col: ['#ffc070', '#f0a8dc', '#d9b8ff'][s], seed: s + 1, spread: 0.03, line: 0.3 });
    S.orb({ cx, cy, S: 170, yaw: 0.4, pitch: -0.3, roll: p.tilt, panels: [...denim, ...silk], core: p.c, sparks: p.sp, dust: p.d, dustR: p.dr, dustR0: p.dr0, streams, seed: i + 5, dustA: p.dim ? 0.4 : 1 });
  });
  S.finish();
  st.forEach(([name, sub], i) => { const [cx, cy] = cell(i); S.label(name, sub, cx, cy + 300, { align: 'center', ts: 30, ss: 19 }); });
  S.label('Expressive', null, 80, 260, { ts: 52 }); S.label('shielding poses', ['The shell as abstract body language:', 'anticipation, inertia, follow-through,', 'no two parts moving in lockstep.'], 80, 320, { ts: 52, ss: 22 });
  return S.main;
}

// ---------- 7. Recommended: Geek + Weaver ----------
function recommended() {
  const S = new Scene(1400, 1400); S.background('#3a1236', '#0e030c');
  const sizes = [0.82, 0.55, 0.6, 0.48, 0.72, 0.52, 0.58, 0.64];
  const denim = denimShell(8, 0.42, { seed: 8, each: (i) => ({ size: sizes[i], rad: 1 + (i % 3) * 0.02, open: [0, 0.18, 0.05, 0, 0.1, 0.2, 0, 0.12][i], hingeAt: 0.1, hemGlow: 1.6 }) });
  denim[4].embroidery = { lines: circuitLines(5, 0.72), glow: 1.2 };
  denim[0].embroidery = { lines: circuitLines(13, 0.82), glow: 1.2 };
  const silk = silkPetals(9, { seed: 7, open: 0.35, curl: 1.1, L: 0.85, W: 0.28, rad: 1.08, alpha: 0.55 });
  const b1 = orbitCurve({ axis: [0.35, 1, 0.2], r: 1.5, sweep: TAU * 0.8, a0: 0.4, wob: 0.18, k: 2, h: 0.25, kh: 2 });
  const b2 = orbitCurve({ axis: [-0.5, 0.8, 0.5], r: 1.62, sweep: TAU * 0.6, a0: 3.3, wob: 0.2, k: 3, h: 0.2, ph: 1 });
  const streams = [
    { curve: braid(b1, 0.06, 3, 0), n: 2200, col: '#ffc070', seed: 1, spread: 0.022, size: 1.4, line: 0.45, lineCol: '#ffd29a' },
    { curve: braid(b1, 0.06, 3, Math.PI), n: 2200, col: '#f0a8dc', seed: 2, spread: 0.022, size: 1.4, line: 0.45 },
    { curve: b2, n: 2000, col: '#d9b8ff', seed: 3, spread: 0.04, size: 1.2, line: 0.35, lineCol: '#d9b8ff' },
  ];
  S.orb({ cx: 700, cy: 680, S: 300, yaw: 0.95, pitch: -0.25, roll: 0.1, panels: [...denim, ...silk], streams, core: 1.0, sparks: 30, dust: 700, dustR: 1.8 });
  S.finish();
  S.label('Recommended: The Geek + a bit of The Weaver', ['Denim and stitching kept, asymmetric plates, circuitry embroidered on two panels,', 'free-flowing braided streams, lilac silk with pearlescent edge light. Plum, lilac and gold.'], 60, 1290, { ts: 38 });
  return S.main;
}

window.SCENES = { '01-the-weaver': weaver, '02-the-geek': geek, '03-the-bloom-sequence': bloomSequence, '04-the-artisan': artisan, '05-palettes': palettes, '06-shielding-poses': poses, '07-recommended-geek-weaver': recommended };
})();
