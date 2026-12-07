// The shell: the plates as things in the world. Where each plate is laid out (its particles and its outline), how it
// moves (opening, petals, tilt, breathing, and rocking on its spring when a shockwave reaches it), and the plates as
// walls that nothing passes through (swirls, sparks, dust and wisps only cross the shell through the gaps).
//
// Everything that needs the plates reads them from here: the GPU through one float texture (texture, read with
// WALLS_GLSL), the CPU through constrain / follow / pushOut. Drawing them is render/plates.js.
//
// Frames: the orb (floats, swells, the right-drag turn) > the spin (her slow turn, the drag, the wobble) > the shell's
// tilt and Shell size > each plate's own matrix (its rest frame -> the shell). Particles live in the orb's frame.
import * as THREE from 'three';
import { PlateLayout, MAX_PLATES, MARGIN_GLSL } from './plates.js';
import { mulberry32 } from './random.js';

const V3 = THREE.Vector3;
export const KIND = { cloth: 0, inner: 1, hem: 2, stitch: 3 };
export const R_OUT = 1.045, R_IN = .925;    // the walls' faces, with room for the sprites: cloth and hem reach 1.016
const EDGE_LO = -.004, EDGE_HI = .03;      // a plate's edge is soft, so the walls start and stop smoothly at the seams
const FACING = .45;                        // a plate is never more than ~56 degrees wide: skip plates facing away
const TEXELS = 10;                         // per plate in the texture: a mat4 (4), its centre, its U axis and radius,
                                           // and where it was last frame (its rest frame -> the orb, a mat4)
const f4 = v => v.toFixed(4);

// Points on a plate are placed by angle, not through a flat tangent plane: at(x, y) is the point on the unit sphere at
// an angle of |(x, y)| from the centre c, in the direction x U + y W, so big plates reach their real edge.
const expAt = (c, U, W) => (x, y) => {
  const th = Math.hypot(x, y), s = th > 1e-9 ? Math.sin(th) / th : 1;
  return new V3().copy(c).multiplyScalar(Math.cos(th)).addScaledVector(U, x * s).addScaledVector(W, y * s);
};
// how far from the plate's centre, along pointAt(angle), it stays inside (bisection)
function reach(pointAt, inside) {
  let lo = 0, hi = 3.1;
  for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (inside(pointAt(mid))) lo = mid; else hi = mid; }
  return lo;
}

/** A plate's particles: diagonal twill cloth, the inner face, a rolled hem and a double topstitch. */
function platePoints(layout, i, gap, density, rnd) {
  const c = layout.centres[i], U = layout.U[i], W = layout.W[i];
  const margin = p => layout.marginAt(p, i, gap);
  const pos = [], kind = [], seed = [], bri = [], edge = [], phase = [];
  const push = (p, r, k, b, e, ph) => { pos.push(p.x * r, p.y * r, p.z * r); kind.push(k); seed.push(rnd()); bri.push(b); edge.push(e); phase.push(ph); };
  const at = expAt(c, U, W);
  let ext = 0;
  for (let s = 0; s < 96; s++) { const a = s / 96 * Math.PI * 2; ext = Math.max(ext, reach(r => at(Math.cos(a) * r, Math.sin(a) * r), p => margin(p) > 0)); }
  ext = Math.min(3.1, ext * 1.04 + .02);

  // cloth: points along diagonal twill lines, the weave's raised ribs brighter
  const dw = .026 / Math.sqrt(density), da = .0105 / Math.sqrt(density);
  let line = 0;
  for (let w = -ext; w <= ext; w += dw, line++) {
    let step = 0;
    for (let a = -ext; a <= ext; a += da, step++) {
      const x = (a - w) * .7071 + (rnd() - .5) * da * .7, y = (a + w) * .7071 + (rnd() - .5) * dw * .35;
      const p = at(x, y), m = margin(p);
      if (m <= 0) continue;
      const rib = ((step >> 1) + line) % 4 < 2 ? 1 : .32;          // 2/2 twill: ribs run diagonally
      const b = Math.min(1, rib * (.8 + rnd() * .4));
      const e = Math.min(1, m / .12);
      const lift = 1 + .016 * Math.max(0, 1 - m / .035);          // raised hem along the edge
      push(p, lift, KIND.cloth, b, e, 0);
      if ((step & 1) === 0 && (line & 1) === 0) push(p, .962, KIND.inner, b, e, 0);
    }
  }
  const contour = level => {
    const pts = [], N = Math.round(Math.max(180, 720 * ext / 1.5));
    for (let s = 0; s < N; s++) {
      const ang = s / N * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
      const d = reach(r => at(dx * r, dy * r), p => margin(p) > level);
      pts.push(at(dx * d, dy * d));
    }
    pts.push(pts[0]);
    return pts;
  };
  const along = (pts, ds, fn) => {
    let L = 0, next = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], seg = a.distanceTo(b);
      while (next <= L + seg) { const t = (next - L) / seg; fn(new V3().lerpVectors(a, b, t).normalize(), next); next += ds; }
      L += seg;
    }
  };
  // hem: a hot rolled edge that wraps from the outer face down to the inner one, so the plate has thickness
  const hem = contour(0), hemDs = .0042 / Math.sqrt(density);
  [[1.016, 1], [1.004, .85], [.99, .6], [.976, .4]].forEach(([r, b]) =>
    along(hem, hemDs, (p, L) => push(p, r + (rnd() - .5) * .004, KIND.hem, b, 0, L)));
  // stitches: two rows of dashes, like the orange double topstitch on jeans
  for (const level of [.065, .092]) along(contour(level), .0036 / Math.sqrt(density), (p, L) => {
    if ((L / .034) % 1 < .58) push(p, 1.009, KIND.stitch, 1, 0, L);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const [k, v] of [['aKind', kind], ['aSeed', seed], ['aB', bri], ['aEdge', edge], ['aPhase', phase]])
    g.setAttribute(k, new THREE.Float32BufferAttribute(v, 1));
  return { g, ext };
}

/** A plate's outline as one continuous sheet (rings from the centre out to the hem): for hiding what it covers. */
function plateSheet(layout, i, gap) {
  const c = layout.centres[i], U = layout.U[i], W = layout.W[i], at = expAt(c, U, W);
  const N = 160, K = 14, pos = [c.x, c.y, c.z], idx = [];
  for (let s = 0; s < N; s++) {
    const ang = s / N * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
    const d = reach(r => at(dx * r, dy * r), p => layout.marginAt(p, i, gap) > -.002);
    for (let k = 1; k <= K; k++) { const t = k / K; const p = at(dx * d * t, dy * d * t); pos.push(p.x, p.y, p.z); }
  }
  const v = (s, k) => k === 0 ? 0 : 1 + (s % N) * K + (k - 1);
  for (let s = 0; s < N; s++) for (let k = 0; k < K; k++) {
    if (k === 0) { idx.push(0, v(s, 1), v(s + 1, 1)); continue; }
    idx.push(v(s, k), v(s, k + 1), v(s + 1, k + 1), v(s, k), v(s + 1, k + 1), v(s + 1, k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), mI = new THREE.Matrix4();

export class Shell {
  plates = [];
  count = 0;
  /** The shell's tilt and Shell size, in the spin. */
  group = new THREE.Group();
  /** Where the last plate that held a particle shows it on its outer face, and which plate (see constrain). */
  hit = { x: 0, y: 0, z: 0, plate: -1, outside: false };
  /** Where constrain / follow / pushOut leave the particle. */
  x = 0; y = 0; z = 0;
  solid = true;
  #frame = 0;

  constructor() {
    this.group.rotation.set(.42, 0, .28);
    this.texture = new THREE.DataTexture(new Float32Array(TEXELS * MAX_PLATES * 4), TEXELS, MAX_PLATES, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
    /** The uniforms every shader that reads the plates shares (see WALLS_GLSL). */
    this.uniforms = { uPlates: { value: this.texture }, uPlateCount: { value: 0 }, uShape: { value: 0 }, uGap: { value: .03 }, uSolid: { value: 1 },
      uPlateDt: { value: 1 / 60 }, uPlateDrag: { value: 1 }, uPlateSuck: { value: 1 }, uPlateVortex: { value: 1 } };
    this.onBuild = new Set();
  }

  /** Lay the plates out from the build values: count, shape, shape size, gap, density and hinges. */
  build({ count, shape, shapeSize, gap, density, petalLayout = 1 }) {
    for (const p of this.plates) { p.geometry.dispose(); p.sheet.dispose(); }
    this.pinwheel = +petalLayout === 1;
    const layout = this.layout = new PlateLayout(count, +shape, shapeSize), rnd = mulberry32(11), tiltRnd = mulberry32(17);
    const inside = i => p => layout.marginAt(p, i, gap) > 0;
    this.gap = gap;
    this.plates = layout.centres.map((c, i) => {
      const U = layout.U[i], W = layout.W[i], at = expAt(c, U, W);
      const { g, ext } = platePoints(layout, i, gap, density, rnd);
      const alpha = Math.min(Math.PI, (ext - .02) / 1.04);         // how wide: the angle to its farthest corner
      // each plate swings out about a hinge on one edge. Pinwheel: on the side it turns towards about the shell's
      // axis, so each free edge lifts over its neighbour's hinged edge, like roof tiles. Random: any edge.
      let ang = rnd() * Math.PI * 2;
      if (this.pinwheel) {
        const t = new V3(0, 1, 0).cross(c);
        if (t.lengthSq() < .02) t.set(1, 0, 0).cross(c);
        ang = Math.atan2(t.dot(W), t.dot(U));
      }
      const dir = new V3().addScaledVector(U, Math.cos(ang)).addScaledVector(W, Math.sin(ang));
      const d = reach(r => at(Math.cos(ang) * r, Math.sin(ang) * r), inside(i));
      const pivot = at(Math.cos(ang) * d, Math.sin(ang) * d);
      const ta = tiltRnd() * Math.PI * 2;
      const tiltAxis = new V3().addScaledVector(U, Math.cos(ta)).addScaledVector(W, Math.sin(ta));
      // a sphere round the plate's slab, in its rest frame, to skip it quickly
      const s = Math.sin(alpha), co = Math.cos(alpha), mid = (R_IN * co + R_OUT) / 2;
      const rho = Math.max(R_OUT - mid, mid - R_IN, Math.hypot(R_OUT * s, R_OUT * co - mid), Math.hypot(R_IN * s, R_IN * co - mid)) + .06;
      return { geometry: g, sheet: plateSheet(layout, i, gap), c, U, alpha, pivot, tiltAxis, tiltK: .35 + .65 * tiltRnd(),
               hinge: new V3().crossVectors(c, dir).normalize(), k: rnd(), k2: rnd(), lag: .9 + rnd() * 1.4, open: null, phase: rnd() * 6.28,
               matrix: new THREE.Matrix4(),                      // rest -> the shell group
               toOrb: new Float64Array(16), fromOrb: new Float64Array(16), prevToOrb: null, mid, rho, bound: { x: 0, y: 0, z: 0, r2: 0 },
               kick: 0, kickV: 0, rock: 0, rockV: 0 };           // the wobble: an outward and a rocking spring
    });
    this.count = this.plates.length;
    const d = this.texture.image.data;
    this.plates.forEach((p, i) => {
      const o = (i * TEXELS + 4) * 4;
      d[o] = p.c.x; d[o + 1] = p.c.y; d[o + 2] = p.c.z; d[o + 4] = p.U.x; d[o + 5] = p.U.y; d[o + 6] = p.U.z; d[o + 7] = layout.R[i];
    });
    this.uniforms.uPlateCount.value = this.count;
    this.uniforms.uShape.value = layout.shape;
    this.uniforms.uGap.value = gap;
    this.texture.needsUpdate = true;
    for (const fn of this.onBuild) fn(this);
  }

  /**
   * Move the plates for this frame.
   * @param F       the frame (see brain.js)
   * @param spin    the spin group (her turn): the shell's parent
   * @param waves   the air's shockwaves this frame ({ r, a }, see air.js): each plate is kicked as one passes it
   */
  update(F, spin, waves = []) {
    this.#frame++;
    const { v, mod, dt, t } = F;
    const ease = k => 1 - Math.exp(-dt * k);
    this.solid = !!+F.b.solidPlates;
    this.uniforms.uSolid.value = this.solid ? 1 : 0;
    const tilt = v.tilt * Math.PI / 180, wobble = v.wobble;
    this.group.scale.setScalar(v.shellSize);
    this.group.updateMatrix(); spin.updateMatrix();
    const toOrb = new THREE.Matrix4().multiplyMatrices(spin.matrix, this.group.matrix);
    for (const p of this.plates) {
      p.open = p.open === null ? F.target.open : p.open + (F.target.open - p.open) * ease(p.lag * 1.3);
      // the shockwave passing the plate's radius: an outward kick and a rock, each on its own spring
      for (const w of waves) {
        const near = Math.exp(-(((w.r - 1) / .25) ** 2));
        if (near > .02) { p.kickV += w.a * near * dt * 3.5 * wobble * (.7 + .6 * p.k); p.rockV += w.a * near * dt * 7 * wobble * (p.k2 - .5); }
      }
      p.kickV += (-30 * p.kick - 3.2 * p.kickV) * dt; p.kick += p.kickV * dt;
      p.rockV += (-26 * p.rock - 2.6 * p.rockV) * dt; p.rock += p.rockV * dt;
      p.kick = Math.max(-.05, Math.min(.25, p.kick)); p.rock = Math.max(-.4, Math.min(.4, p.rock));
      this.#place(p, t, v.power, mod.openPush, mod.openBoost, tilt, v.petal);
      m1.multiplyMatrices(toOrb, p.matrix);
      // where it was last frame, so the air beside it knows how fast it moves (just built: as it is now)
      if (p.prevToOrb) p.prevToOrb.set(p.toOrb); else p.prevToOrb = Float64Array.from(m1.elements);
      p.toOrb.set(m1.elements);
      p.fromOrb.set(mI.copy(m1).invert().elements);
      const c = new V3().copy(p.c).multiplyScalar(p.mid).applyMatrix4(m1);
      Object.assign(p.bound, { x: c.x, y: c.y, z: c.z, r2: (p.rho * v.shellSize) ** 2 });
    }
    const d = this.texture.image.data;
    this.plates.forEach((p, i) => { for (let e = 0; e < 16; e++) { d[i * TEXELS * 4 + e] = p.fromOrb[e]; d[(i * TEXELS + 6) * 4 + e] = p.prevToOrb[e]; } });
    this.texture.needsUpdate = true;
    this.uniforms.uPlateDt.value = Math.max(dt, 1e-3);
    this.uniforms.uPlateDrag.value = v.shellDrag;
    this.uniforms.uPlateSuck.value = v.shellSuck ?? 1;
    this.uniforms.uPlateVortex.value = v.shellVortex ?? 1;
  }

  // where plate p sits: opening (straight out, or swung on its hinge like a petal), tilt, breathing and its wobble
  #place(p, t, power, breathPush, openBoost, tilt, petal) {
    const o = p.open * openBoost;
    const lean = Math.min(1, Math.max(petal, Math.abs(tilt) / (15 * Math.PI / 180)));
    const pushOut = o * (.03 + .1 * p.k) * (1 + 1.2 * (1 - lean)) + .006 * Math.sin(t * .9 + p.phase) * power + breathPush + p.kick;
    const flap = lean * (o * (.26 + .38 * p.k) + .02 * Math.sin(t * .7 + p.phase) * o) + p.rock * .5;
    const twirl = lean * o * .3 * (p.k2 - .5) * (this.pinwheel ? .2 : 1) + p.rock * .15;
    const lift = this.pinwheel ? Math.abs(Math.sin(tilt * p.tiltK)) * Math.min(p.alpha, 1) * .6 + lean * o * .05 * p.k : 0;
    const M = p.matrix, P = p.pivot;
    M.makeRotationAxis(p.c, twirl);
    if (tilt) {
      const c = p.c;
      m2.makeRotationAxis(p.tiltAxis, tilt * p.tiltK);
      m1.makeTranslation(-c.x, -c.y, -c.z); m3.makeTranslation(c.x, c.y, c.z);
      M.premultiply(m1).premultiply(m2).premultiply(m3);
    }
    m1.makeTranslation(-P.x, -P.y, -P.z);
    m2.makeRotationAxis(p.hinge, flap);
    const out = pushOut + lift;
    m3.makeTranslation(P.x + p.c.x * out, P.y + p.c.y * out, P.z + p.c.z * out);
    M.premultiply(m1).premultiply(m2).premultiply(m3);
  }

  /**
   * One step of a particle from p to n, in orb space. Where a plate covers the step it stops at the face the particle
   * is on and slides `slide` towards the nearest seam (b: its own leaning, so one at a plate's very centre still picks
   * a way). Leaves the result in x, y, z; returns true if a plate held it back.
   */
  constrain(px, py, pz, nx, ny, nz, slide, bx = 0, by = 0, bz = 0) {
    let held = false;
    const L = this.layout;
    if (this.solid) for (let i = 0; i < this.count; i++) {
      const P = this.plates[i], b = P.bound;
      if ((nx - b.x) ** 2 + (ny - b.y) ** 2 + (nz - b.z) ** 2 > b.r2 && (px - b.x) ** 2 + (py - b.y) ** 2 + (pz - b.z) ** 2 > b.r2) continue;
      const e = P.fromOrb;
      const r0 = Math.hypot(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
      let qx = e[0] * nx + e[4] * ny + e[8] * nz + e[12], qy = e[1] * nx + e[5] * ny + e[9] * nz + e[13], qz = e[2] * nx + e[6] * ny + e[10] * nz + e[14];
      const r1 = Math.hypot(qx, qy, qz);
      const outside = r0 >= 1, surf = outside ? R_OUT : R_IN;
      if (outside ? r1 >= surf : r1 <= surf) continue;
      let ux = qx / r1, uy = qy / r1, uz = qz / r1;
      const c = P.c, dc = ux * c.x + uy * c.y + uz * c.z;
      if (dc < FACING) continue;
      const cov = smooth(EDGE_LO, EDGE_HI, L.margin(ux, uy, uz, i, this.gap));
      if (cov <= 0) continue;
      const r = r1 + (surf - r1) * cov;
      let gx = 0, gy = 0, gz = 0;                    // which way the nearest seam is
      if (L.shape) { gx = ux - c.x; gy = uy - c.y; gz = uz - c.z; }
      else {
        let s = 0;
        for (const j of L.near[i]) {
          const cj = L.centres[j], w = Math.exp((ux * cj.x + uy * cj.y + uz * cj.z - 1) / .022);
          s += w; gx += w * cj.x; gy += w * cj.y; gz += w * cj.z;
        }
        gx = gx / s - c.x; gy = gy / s - c.y; gz = gz / s - c.z;
      }
      let tx = gx + bx * .35, ty = gy + by * .35, tz = gz + bz * .35;
      const d = tx * ux + ty * uy + tz * uz;
      tx -= ux * d; ty -= uy * d; tz -= uz * d;
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-6) {
        const k = slide * cov / tl;
        ux += tx * k; uy += ty * k; uz += tz * k;
        const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      }
      qx = ux * r; qy = uy * r; qz = uz * r;
      const o = P.toOrb;
      nx = o[0] * qx + o[4] * qy + o[8] * qz + o[12]; ny = o[1] * qx + o[5] * qy + o[9] * qz + o[13]; nz = o[2] * qx + o[6] * qy + o[10] * qz + o[14];
      if (cov > .05) {
        held = true;
        const ex = ux * R_OUT, ey = uy * R_OUT, ez = uz * R_OUT;   // the same spot on the outer face, for a hit
        Object.assign(this.hit, { plate: i, outside, x: o[0] * ex + o[4] * ey + o[8] * ez + o[12], y: o[1] * ex + o[5] * ey + o[9] * ez + o[13], z: o[2] * ex + o[6] * ey + o[10] * ez + o[14] });
      }
    }
    this.x = nx; this.y = ny; this.z = nz;
    return held;
  }

  /** A point a plate may have moved onto, pushed out to the nearer face. Leaves it in x, y, z; true if it moved. */
  pushOut(x, y, z) {
    let moved = false;
    if (this.solid) for (let i = 0; i < this.count; i++) {
      const P = this.plates[i], b = P.bound;
      if ((x - b.x) ** 2 + (y - b.y) ** 2 + (z - b.z) ** 2 > b.r2) continue;
      const e = P.fromOrb;
      const qx = e[0] * x + e[4] * y + e[8] * z + e[12], qy = e[1] * x + e[5] * y + e[9] * z + e[13], qz = e[2] * x + e[6] * y + e[10] * z + e[14];
      const r = Math.hypot(qx, qy, qz);
      if (r <= R_IN || r >= R_OUT) continue;
      const ux = qx / r, uy = qy / r, uz = qz / r, c = P.c;
      if (ux * c.x + uy * c.y + uz * c.z < FACING) continue;
      const cov = smooth(EDGE_LO, EDGE_HI, this.layout.margin(ux, uy, uz, i, this.gap));
      if (cov <= 0) continue;
      const surf = r >= (R_IN + R_OUT) / 2 ? R_OUT : R_IN, rr = r + (surf - r) * cov;
      const ex = ux * rr, ey = uy * rr, ez = uz * rr, o = P.toOrb;
      x = o[0] * ex + o[4] * ey + o[8] * ez + o[12]; y = o[1] * ex + o[5] * ey + o[9] * ez + o[13]; z = o[2] * ex + o[6] * ey + o[10] * ez + o[14];
      moved = true;
    }
    this.x = x; this.y = y; this.z = z;
    return moved;
  }

  /**
   * Move a particle that follows a path (raw: its path position this frame), keeping it out of the plates. `p` keeps
   * its state (ax, ay, az where it is; rx, ry, rz where the path was; held; seen; bx, by, bz its leaning). While held
   * it moves with the path and slides to a seam; once free it catches up with the path. Result in x, y, z.
   */
  follow(p, rx, ry, rz, catchUp, slide) {
    if (p.seen !== this.#frame - 1) { p.ax = p.rx = rx; p.ay = p.ry = ry; p.az = p.rz = rz; p.held = false; }
    let tx = p.ax + rx - p.rx, ty = p.ay + ry - p.ry, tz = p.az + rz - p.rz;
    if (!p.held) { tx += (rx - tx) * catchUp; ty += (ry - ty) * catchUp; tz += (rz - tz) * catchUp; }
    p.held = this.constrain(p.ax, p.ay, p.az, tx, ty, tz, slide, p.bx, p.by, p.bz);
    p.ax = this.x; p.ay = this.y; p.az = this.z;
    p.rx = rx; p.ry = ry; p.rz = rz; p.seen = this.#frame;
    return p.held;
  }
  /**
   * The air the moving plates drag along at (x, y, z), the same as plateWind in WALLS_GLSL (see there). Result in
   * wx, wy, wz, and how much it churns in stir.
   */
  plateWind(x, y, z) {
    let wx = 0, wy = 0, wz = 0, stir = 0;
    const L = this.layout, drag = this.uniforms.uPlateDrag.value, dt = this.uniforms.uPlateDt.value;
    if (drag > 0) for (let i = 0; i < this.count; i++) {
      const P = this.plates[i], e = P.fromOrb, c = P.c;
      const qx = e[0] * x + e[4] * y + e[8] * z + e[12], qy = e[1] * x + e[5] * y + e[9] * z + e[13], qz = e[2] * x + e[6] * y + e[10] * z + e[14];
      const r = Math.max(Math.hypot(qx, qy, qz), 1e-5), nx = qx / r, ny = qy / r, nz = qz / r;
      if (nx * c.x + ny * c.y + nz * c.z < .3) continue;
      const k = Math.hypot(e[0], e[1], e[2]), dist = (r - 1) / k, fall = Math.exp(-dist * dist / .05);
      if (fall < .01) continue;
      const m = L.margin(nx, ny, nz, i, this.gap), cov = smooth(-.1, .02, m), edge = smooth(-.4, -.02, m) * (1 - cov);
      if (cov <= 0 && edge <= 0) continue;
      const o = P.toOrb, b = P.prevToOrb;
      const at = (M, ux, uy, uz) => [M[0] * ux + M[4] * uy + M[8] * uz + M[12], M[1] * ux + M[5] * uy + M[9] * uz + M[13], M[2] * ux + M[6] * uy + M[10] * uz + M[14]];
      const now = at(o, nx, ny, nz), before = at(b, nx, ny, nz), mid = at(o, c.x, c.y, c.z);
      const vx = (now[0] - before[0]) / dt, vy = (now[1] - before[1]) / dt, vz = (now[2] - before[2]) / dt, sp = Math.hypot(vx, vy, vz);
      if (sp > 8 || sp < 1e-5) continue;
      const ox = now[0] - mid[0] + 1e-6, oy = now[1] - mid[1] + 1e-6, oz = now[2] - mid[2] + 1e-6, ol = Math.hypot(ox, oy, oz);
      const lead = (ox * vx + oy * vy + oz * vz) / (ol * sp), behind = Math.max(0, -lead);
      const f = (cov + edge * 1.1 * behind) * fall;
      // its angle and Bernoulli (see plateWind in WALLS_GLSL)
      let Nx = o[0] * nx + o[4] * ny + o[8] * nz, Ny = o[1] * nx + o[5] * ny + o[9] * nz, Nz = o[2] * nx + o[6] * ny + o[10] * nz;
      const Nl = Math.hypot(Nx, Ny, Nz); Nx /= Nl; Ny /= Nl; Nz /= Nl;
      const vn = vx * Nx + vy * Ny + vz * Nz, kn = 1.1 + .9 * smooth(-.02, .02, dist * Math.sign(vn)), mc = 1 - cov;
      const mx = (vx - Nx * vn) * .8 + Nx * vn * kn, my = (vy - Ny * vn) * .8 + Ny * vn * kn, mz = (vz - Nz * vn) * .8 + Nz * vn * kn;
      const su = sp * sp * this.uniforms.uPlateSuck.value * .25 * (cov + edge) * fall * smooth(0, .04, Math.abs(dist)) * (dist > 0 ? -1 : 1);
      const ov = (smooth(-.03, .03, dist) * 2 - 1) * sp * 1.2 * edge * Math.max(0, lead) * fall;   // round the leading edge
      // the tip vortex (see plateWind in WALLS_GLSL)
      const Ax = vx / sp, Ay = vy / sp, Az = vz / sp, oa = ox * Ax + oy * Ay + oz * Az, on = ox * Nx + oy * Ny + oz * Nz;
      let Px = ox - Ax * oa - Nx * on, Py = oy - Ay * oa - Ny * on, Pz = oz - Az * oa - Nz * on;
      const Pl = Math.max(Math.hypot(Px, Py, Pz), 1e-5); Px /= Pl; Py /= Pl; Pz /= Pl;
      const sN = Math.max(-1, Math.min(1, vn * 20)), relO = Math.max(-m, 0) * .6 + .02, relN = dist;
      const vk = Math.abs(vn) * this.uniforms.uPlateVortex.value * .3 / (relO * relO + relN * relN + .004) * edge * (.6 + .4 * behind) * fall;
      const tx = (Nx * (-sN * relO) + Px * (sN * relN)) * vk, ty = (Ny * (-sN * relO) + Py * (sN * relN)) * vk, tz = (Nz * (-sN * relO) + Pz * (sN * relN)) * vk;
      wx += (mx + (vx - mx) * mc) * f + Nx * (su + ov) + tx; wy += (my + (vy - my) * mc) * f + Ny * (su + ov) + ty; wz += (mz + (vz - mz) * mc) * f + Nz * (su + ov) + tz;
      stir = Math.max(stir, sp * fall * (cov * .5 + edge * behind * 1.8) + Math.hypot(tx, ty, tz));
    }
    this.wx = wx * drag; this.wy = wy * drag; this.wz = wz * drag; this.stir = stir;
  }
  get frameNo() { return this.#frame; }
}

/**
 * GLSL: the plates as walls, for the GPU (with the uniforms in Shell.uniforms):
 *   keepSide(p, ref)   p kept on the same side of every plate as ref
 *   constrainStep(p0, p1, slide, lean, out held, out outside)   the same as Shell.constrain
 *   plateWind(p, out stir)   the air the moving plates drag along at p
 */
export const WALLS_GLSL = `
  uniform float uSolid, uPlateDt, uPlateDrag, uPlateSuck, uPlateVortex;
  ${MARGIN_GLSL}
  vec3 keepSide(vec3 p, vec3 ref){
    if (uSolid < .5) return p;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 q = (M * vec4(p, 1.)).xyz;
      bool outside = length((M * vec4(ref, 1.)).xyz) >= 1.;
      float r = length(q), surf = outside ? ${f4(R_OUT)} : ${f4(R_IN)};
      if (outside ? r >= surf : r <= surf) continue;
      vec3 n = q / max(r, 1e-5);
      if (dot(n, plateC(i)) < ${f4(FACING)}) continue;
      float cov = smoothstep(${f4(EDGE_LO)}, ${f4(EDGE_HI)}, plateMargin(n, i));
      if (cov <= 0.) continue;
      p = transpose(mat3(M)) * (n * mix(r, surf, cov) - M[3].xyz) / dot(M[0].xyz, M[0].xyz);   // back out (M is a turn and an even scale)
    }
    return p;
  }
  vec3 constrainStep(vec3 p0, vec3 p1, float slide, vec3 lean, out float held, out float outsideHit){
    held = 0.; outsideHit = 0.;
    if (uSolid < .5) return p1;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 c = plateC(i);
      vec3 q0 = (M * vec4(p0, 1.)).xyz, q = (M * vec4(p1, 1.)).xyz;
      // quick skip: both ends far from the plate's patch
      if (dot(normalize(q), c) < .2 && dot(normalize(q0 + 1e-6), c) < .2) continue;
      float r0 = length(q0), r1 = length(q);
      bool outside = r0 >= 1.;
      float surf = outside ? ${f4(R_OUT)} : ${f4(R_IN)};
      if (outside ? r1 >= surf : r1 <= surf) continue;
      vec3 u = q / max(r1, 1e-5);
      if (dot(u, c) < ${f4(FACING)}) continue;
      float cov = smoothstep(${f4(EDGE_LO)}, ${f4(EDGE_HI)}, plateMargin(u, i));
      if (cov <= 0.) continue;
      float r = mix(r1, surf, cov);
      vec3 g;
      if (uShape > 0) g = u - c;
      else {
        vec3 acc = vec3(0.); float s = 0.;
        for (int j = 0; j < MAX_PLATES; j++) {
          if (j >= uPlateCount) break;
          if (j == i) continue;
          vec3 cj = plateC(j); float w = exp((dot(u, cj) - 1.) / .022);
          s += w; acc += w * cj;
        }
        g = s > 0. ? acc / s - c : u - c;
      }
      vec3 tg = g + lean * .35;
      tg -= u * dot(tg, u);
      float tl = length(tg);
      if (tl > 1e-6) u = normalize(u + tg * (slide * cov / tl));
      p1 = transpose(mat3(M)) * (u * r - M[3].xyz) / dot(M[0].xyz, M[0].xyz);
      if (cov > .05) { held = 1.; outsideHit = outside ? 1. : 0.; }
    }
    return p1;
  }
  // the air the plates drag along. Right beside a plate (a layer on either face) the air moves as that bit of the
  // plate moves (turning, opening, tilting, wobbling); past its edges the air slips round the leading edge (over or
  // under the plate, not shoved ahead of it) and follows strongly behind it, where the plate leaves room that the air rushes into (the backdraft, churning: stir). In the
  // gaps far from any edge, and away from the plates, it is still. Times Shell drags the air.
  mat4 platePrev(int i){ return mat4(texelFetch(uPlates, ivec2(6, i), 0), texelFetch(uPlates, ivec2(7, i), 0),
                                     texelFetch(uPlates, ivec2(8, i), 0), texelFetch(uPlates, ivec2(9, i), 0)); }
  vec3 plateWind(vec3 p, out float stir){
    vec3 w = vec3(0.); stir = 0.;
    if (uPlateDrag <= 0.) return w;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 q = (M * vec4(p, 1.)).xyz, c = plateC(i);
      float r = length(q); vec3 n = q / max(r, 1e-5);
      if (dot(n, c) < .3) continue;
      float k = length(M[0].xyz), dist = (r - 1.) / k;                  // from the plate's face, in orb units
      float fall = exp(-dist * dist / .05);
      if (fall < .01) continue;
      float m = plateMargin(n, i), cov = smoothstep(-.1, .02, m), edge = smoothstep(-.4, -.02, m) * (1. - cov);
      if (cov <= 0. && edge <= 0.) continue;
      vec3 now = transpose(mat3(M)) * (n - M[3].xyz) / (k * k), before = (platePrev(i) * vec4(n, 1.)).xyz;
      vec3 vel = (now - before) / uPlateDt;
      float sp = length(vel);
      if (sp > 8. || sp < 1e-5) continue;                                // a jump (a rebuild), or still
      vec3 out_ = now - transpose(mat3(M)) * (c - M[3].xyz) / (k * k);    // from the plate's centre out to here
      float lead = dot(normalize(out_ + 1e-6), vel / sp), behind = max(0., -lead);
      float f = (cov + edge * 1.1 * behind) * fall;
      // its angle: the part of its motion along its own face only drags the air lightly; the part across it (face
      // first, like a paddle, or a fan blade set at an angle) pushes the air ahead hard and draws it in behind
      vec3 N = normalize(transpose(mat3(M)) * n);
      float vn = dot(vel, N), ahead = smoothstep(-.02, .02, dist * sign(vn));
      vec3 moved = (vel - N * vn) * .8 + N * vn * (1.1 + .9 * ahead);
      // Bernoulli: the fast air beside the plate is at low pressure, so the air round it is drawn in towards the face,
      // as the square of the plate's speed
      vec3 face = N * (dist > 0. ? -1. : 1.);
      // ahead of its leading edge the air is not shoved forward: it slips round the edge, over or under the plate
      vec3 over = N * (smoothstep(-.03, .03, dist) * 2. - 1.) * sp * 1.2 * edge * max(0., lead) * fall;
      // a tip vortex: a plate moving at an angle has more pressure on the face it pushes with, so past its edges the
      // air spills round from that face to the other and rolls up into a spiral that trails behind the edge (what an
      // airplane's wingtip leaves); as strong as the part of its motion across its face, none for a plate sliding flat
      vec3 A = vel / sp, Op = out_ - A * dot(out_, A) - N * dot(out_, N);
      Op /= max(length(Op), 1e-5);
      float sN = clamp(vn * 20., -1., 1.), relO = max(-m, 0.) * .6 + .02, relN = dist;
      vec3 vortex = (N * (-sN * relO) + Op * (sN * relN)) * abs(vn) * uPlateVortex * .3 / (relO * relO + relN * relN + .004)
                  * edge * (.6 + .4 * behind) * fall;
      w += mix(moved, vel, 1. - cov) * f + over + vortex + face * (sp * sp * uPlateSuck * .25 * (cov + edge) * fall * smoothstep(0., .04, abs(dist)));
      stir = max(stir, sp * fall * (cov * .5 + edge * behind * 1.8) + length(vortex));
    }
    return w * uPlateDrag;
  }`;
