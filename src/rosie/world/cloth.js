// The denim as walls: what used to be the plates' job (world/shell.js), now for the woven denim (render/denim.js).
//
// Every frame the denim's panels and knot are laid onto a map of directions round the core (a 128 x 64 grid of
// azimuth and polar angle about the denim's own axis, the knot at the top row). Each cell holds:
//   r  the inner face (the lining), g  the outer face   (radii in the denim's own units, with room for the sprites)
//   b  the margin: how far in from the nearest gap, in radians (> 0 on the cloth, < 0 in a gap)
//   a  how fast the cloth there moves outward (its own units per second)
// The same numbers go to the GPU as a texture (tCloth, read with CLOTH_GLSL) and stay on the CPU for the few things
// moved there (wisps' heads, hits), so both see the same walls. A particle that would cross between the two faces
// where the cloth covers is held at the face it came from and slides towards the nearest gap, as with the plates.
//
// Frames: particles live in the orb's frame; the denim's frame is the orb's turned by the drag and scaled (toOrb).
import * as THREE from 'three';

export const W = 128, H = 64;
const N = W * H, DT = Math.PI / H, DP = 2 * Math.PI / W;
const PAD = .028;                          // room for the sprites on each face (denim units)
const EDGE_LO = -.008, EDGE_HI = .03;      // the cloth's edge is soft, so the walls start and stop smoothly at the gaps
const SPLAT = .036;                        // about the spacing of the panels' vertices (radians)
const f4 = v => v.toFixed(4);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ROW_SIN = Float32Array.from({ length: H }, (_, j) => Math.max(.02, Math.sin((j + .5) * DT)));

export class Cloth {
  /** One pseudo-plate, the whole denim, so a hit can ride along with it (render/arcs.js reads toOrb / fromOrb). */
  plates = [{ toOrb: new Float64Array(16), fromOrb: new Float64Array(16), prevToOrb: new Float64Array(16) }];
  hit = { x: 0, y: 0, z: 0, plate: -1, outside: false };
  x = 0; y = 0; z = 0;
  solid = true;
  on = true;
  #frame = 0;
  #ready = false;

  constructor() {
    this.inner = new Float32Array(N).fill(1.15); this.outer = new Float32Array(N).fill(1.25);
    this.margin = new Float32Array(N).fill(-1); this.speed = new Float32Array(N);
    this.prevMid = new Float32Array(N); this.hasPrev = false;
    this.#rMin = new Float32Array(N); this.#rMax = new Float32Array(N);
    this.#dIn = new Float32Array(N); this.#dOut = new Float32Array(N); this.#src = new Int32Array(N);
    this.data = new Uint16Array(N * 4);
    this.texture = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    Object.assign(this.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
    this.toOrb = new THREE.Matrix4(); this.fromOrb = new THREE.Matrix4(); this.prevToOrb = new THREE.Matrix4();
    /** The uniforms every shader that reads the walls shares (see CLOTH_GLSL). */
    this.uniforms = { tCloth: { value: this.texture }, uClothIn: { value: this.fromOrb }, uClothOut: { value: this.toOrb },
      uClothPrev: { value: this.prevToOrb }, uClothS: { value: 1 }, uClothOn: { value: 1 }, uSolid: { value: 1 },
      uPlateDt: { value: 1 / 60 }, uPlateDrag: { value: 1 }, uPlateSuck: { value: 1 }, uPlateVortex: { value: 1 } };
    this.onBuild = new Set();
    this.scale = 1;
  }
  #rMin; #rMax; #dIn; #dOut; #src;

  /**
   * Lay the denim onto the map for this frame.
   * @param denim   the Denim (render/denim.js), already posed this frame
   * @param toOrb   its frame -> the orb's (a turn and an even scale)
   * @param F       the frame (see brain.js)
   */
  update(denim, toOrb, F) {
    this.#frame++;
    const { v, b, dt } = F;
    this.on = F.groupOn.shell !== false;
    this.solid = this.on && !!+b.solidPlates;
    const u = this.uniforms;
    u.uSolid.value = this.solid ? 1 : 0; u.uClothOn.value = this.on ? 1 : 0;
    u.uPlateDt.value = Math.max(dt, 1e-3);
    u.uPlateDrag.value = this.on ? v.shellDrag : 0; u.uPlateSuck.value = v.shellSuck ?? 1; u.uPlateVortex.value = v.shellVortex ?? 1;
    this.prevToOrb.copy(this.#ready ? this.toOrb : toOrb);
    this.toOrb.copy(toOrb); this.fromOrb.copy(toOrb).invert();
    this.scale = new THREE.Vector3().setFromMatrixColumn(toOrb, 0).length();
    u.uClothS.value = this.scale;
    const P = this.plates[0];
    P.toOrb.set(this.toOrb.elements); P.fromOrb.set(this.fromOrb.elements); P.prevToOrb.set(this.prevToOrb.elements);
    this.#ready = true;
    this.#build(denim, dt);
  }

  #build(denim, dt) {
    const rMin = this.#rMin.fill(Infinity), rMax = this.#rMax.fill(0);
    const splat = (arr, oz, count) => {
      for (let k = 0; k < count; k++) {
        const x = arr[k * 3], y = arr[k * 3 + 1], z = arr[k * 3 + 2] + oz, r = Math.hypot(x, y, z);
        if (r < .3) continue;
        const th = Math.acos(Math.max(-1, Math.min(1, -z / r))), j = Math.min(H - 1, Math.floor(th / DT));
        const i = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + .5) * W);
        const ext = Math.min(W >> 2, Math.floor(.5 * SPLAT / (DP * ROW_SIN[j])));
        for (let di = -ext; di <= ext; di++) {
          const c = j * W + ((i + di) % W + W) % W;
          if (r < rMin[c]) rMin[c] = r;
          if (r > rMax[c]) rMax[c] = r;
        }
      }
    };
    for (const { mesh } of denim.panels) { const a = mesh.geometry.attributes.position; splat(a.array, 0, a.count); }
    const kn = denim.knot.geometry.attributes.position;
    splat(kn.array, denim.knot.position.z, kn.count);
    // close single-cell holes
    for (let j = 1; j < H - 1; j++) for (let i = 0; i < W; i++) {
      const c = j * W + i;
      if (rMax[c] > 0) continue;
      const l = j * W + (i + W - 1) % W, r = j * W + (i + 1) % W, up = c - W, dn = c + W;
      const a = rMax[l] > 0 && rMax[r] > 0 ? [l, r] : rMax[up] > 0 && rMax[dn] > 0 ? [up, dn] : null;
      if (a) { rMin[c] = Math.min(rMin[a[0]], rMin[a[1]]); rMax[c] = Math.max(rMax[a[0]], rMax[a[1]]); }
    }
    // the signed distance to the nearest edge (a chamfer over the sphere's rows), and the faces carried into the gaps
    const dIn = this.#dIn, dOut = this.#dOut, src = this.#src;
    for (let c = 0; c < N; c++) {
      const on = rMax[c] > 0;
      dIn[c] = on ? 1e9 : 0; dOut[c] = on ? 0 : 1e9; src[c] = on ? c : -1;
    }
    const relax = (c, n, w) => {
      if (dIn[n] + w < dIn[c]) dIn[c] = dIn[n] + w;
      if (dOut[n] + w < dOut[c]) { dOut[c] = dOut[n] + w; src[c] = src[n]; }
    };
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < H; j++) {
        const wh = DP * ROW_SIN[j], wd = Math.hypot(DT, DP * (ROW_SIN[j] + (j ? ROW_SIN[j - 1] : ROW_SIN[j])) * .5);
        for (let ii = 0; ii < W + 8; ii++) {
          const i = ii % W, c = j * W + i;
          relax(c, j * W + (i + W - 1) % W, wh);
          if (j) { relax(c, c - W, DT); relax(c, (j - 1) * W + (i + W - 1) % W, wd); relax(c, (j - 1) * W + (i + 1) % W, wd); }
        }
      }
      for (let j = H - 1; j >= 0; j--) {
        const wh = DP * ROW_SIN[j], wd = Math.hypot(DT, DP * (ROW_SIN[j] + (j < H - 1 ? ROW_SIN[j + 1] : ROW_SIN[j])) * .5);
        for (let ii = W + 7; ii >= 0; ii--) {
          const i = ii % W, c = j * W + i;
          relax(c, j * W + (i + 1) % W, wh);
          if (j < H - 1) { relax(c, c + W, DT); relax(c, (j + 1) * W + (i + 1) % W, wd); relax(c, (j + 1) * W + (i + W - 1) % W, wd); }
        }
      }
    }
    const thin = 1 - .63 * (denim.params.thick || 0), half = DT * .5;
    const inner = this.inner, outer = this.outer, margin = this.margin, speed = this.speed, prev = this.prevMid, d = this.data;
    const k = Math.max(dt, 1e-3), toHalf = THREE.DataUtils.toHalfFloat;
    for (let c = 0; c < N; c++) {
      const s = src[c], on = rMax[c] > 0;
      const ri = s >= 0 ? rMin[s] * thin - PAD : 1.15, ro = s >= 0 ? rMax[s] + PAD : 1.25;
      inner[c] = ri; outer[c] = ro;
      margin[c] = on ? dIn[c] - half : -(dOut[c] - half);
      const mid = (ri + ro) * .5;
      speed[c] = this.hasPrev && s >= 0 ? Math.max(-3, Math.min(3, (mid - prev[c]) / k)) : 0;
      prev[c] = mid;
      d[c * 4] = toHalf(ri); d[c * 4 + 1] = toHalf(ro); d[c * 4 + 2] = toHalf(Math.max(-60000, margin[c])); d[c * 4 + 3] = toHalf(speed[c]);
    }
    this.hasPrev = true;
    this.texture.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the CPU side (as CLOTH_GLSL)
  /** The map at the unit direction (x, y, z) in the denim's frame, filtered as the GPU does. Sets si, so, sm, sv. */
  sample(x, y, z) {
    const fx = (Math.atan2(y, x) / (2 * Math.PI) + .5) * W - .5, fy = Math.acos(Math.max(-1, Math.min(1, -z))) / Math.PI * H - .5;
    const i0 = Math.floor(fx), j0f = Math.floor(fy), tx = fx - i0, ty = fy - j0f;
    const ia = (i0 % W + W) % W, ib = (ia + 1) % W, ja = Math.max(0, Math.min(H - 1, j0f)), jb = Math.max(0, Math.min(H - 1, j0f + 1));
    const a = ja * W + ia, b = ja * W + ib, c = jb * W + ia, e = jb * W + ib;
    const bl = A => (A[a] * (1 - tx) + A[b] * tx) * (1 - ty) + (A[c] * (1 - tx) + A[e] * tx) * ty;
    this.si = bl(this.inner); this.so = bl(this.outer); this.sm = bl(this.margin); this.sv = bl(this.speed);
  }
  /** The way to the nearest gap along the cloth at (x, y, z) (a tangent, not normalised). Sets gx, gy, gz. */
  seam(x, y, z) {
    let ax = Math.abs(z) < .9 ? 0 : 1, ay = 0, az = Math.abs(z) < .9 ? 1 : 0;
    let e1x = ay * z - az * y, e1y = az * x - ax * z, e1z = ax * y - ay * x;
    const l = Math.hypot(e1x, e1y, e1z); e1x /= l; e1y /= l; e1z /= l;
    const e2x = y * e1z - z * e1y, e2y = z * e1x - x * e1z, e2z = x * e1y - y * e1x, h = .04;
    const m = (dx, dy, dz) => { const L = Math.hypot(x + dx, y + dy, z + dz); this.sample((x + dx) / L, (y + dy) / L, (z + dz) / L); return this.sm; };
    const d1 = m(e1x * h, e1y * h, e1z * h) - m(-e1x * h, -e1y * h, -e1z * h);
    const d2 = m(e2x * h, e2y * h, e2z * h) - m(-e2x * h, -e2y * h, -e2z * h);
    this.gx = -(e1x * d1 + e2x * d2); this.gy = -(e1y * d1 + e2y * d2); this.gz = -(e1z * d1 + e2z * d2);
  }

  #local(M, x, y, z) { const e = M.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }

  /**
   * One step of a particle from p to n, in orb space. Where the cloth covers the step it stops at the face the particle
   * is on and slides `slide` towards the nearest gap (b: its own leaning). Leaves the result in x, y, z; returns true
   * if the cloth held it back.
   */
  constrain(px, py, pz, nx, ny, nz, slide, bx = 0, by = 0, bz = 0) {
    this.x = nx; this.y = ny; this.z = nz;
    if (!this.solid) return false;
    const [ax, ay, az] = this.#local(this.fromOrb, px, py, pz), [qx, qy, qz] = this.#local(this.fromOrb, nx, ny, nz);
    const r0 = Math.hypot(ax, ay, az), r1 = Math.hypot(qx, qy, qz);
    if (r1 < 1e-5) return false;
    // which side it is on, judged where it was (the cloth is not a sphere: its faces sit at different radii)
    if (r0 > 1e-5) this.sample(ax / r0, ay / r0, az / r0); else this.si = this.so = 9;
    const outside = r0 >= (this.si + this.so) * .5;
    let ux = qx / r1, uy = qy / r1, uz = qz / r1;
    this.sample(ux, uy, uz);
    const si = this.si, so = this.so, cov = smooth(EDGE_LO, EDGE_HI, this.sm), surf = outside ? so : si;
    if ((outside ? r1 >= surf : r1 <= surf) || cov <= 0) return false;
    let r = r1 + (surf - r1) * cov;
    this.seam(ux, uy, uz);
    const [lx, ly, lz] = this.#local(this.fromOrb, bx, by, bz), [ox, oy, oz] = this.#local(this.fromOrb, 0, 0, 0);
    let tx = this.gx + (lx - ox) * this.scale * .35, ty = this.gy + (ly - oy) * this.scale * .35, tz = this.gz + (lz - oz) * this.scale * .35;
    const d = tx * ux + ty * uy + tz * uz;
    tx -= ux * d; ty -= uy * d; tz -= uz * d;
    const tl = Math.hypot(tx, ty, tz);
    if (tl > 1e-6) {
      const k = slide / this.scale * cov / tl;
      ux += tx * k; uy += ty * k; uz += tz * k;
      const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      // where it slid to, the face may sit lower or higher: stay on its side of it
      this.sample(ux, uy, uz);
      const c2 = smooth(EDGE_LO, EDGE_HI, this.sm);
      r = outside ? Math.max(r, r + (this.so - r) * c2) : Math.min(r, r + (this.si - r) * c2);
    }
    [this.x, this.y, this.z] = this.#local(this.toOrb, ux * r, uy * r, uz * r);
    if (cov > .05) {
      const [hx, hy, hz] = this.#local(this.toOrb, ux * so, uy * so, uz * so);
      Object.assign(this.hit, { plate: 0, outside, x: hx, y: hy, z: hz });
      return true;
    }
    return false;
  }

  /** A point the cloth may have moved onto, pushed out to the nearer face. Leaves it in x, y, z; true if it moved. */
  pushOut(x, y, z) {
    this.x = x; this.y = y; this.z = z;
    if (!this.solid) return false;
    const [qx, qy, qz] = this.#local(this.fromOrb, x, y, z), r = Math.hypot(qx, qy, qz);
    if (r < 1e-5) return false;
    const ux = qx / r, uy = qy / r, uz = qz / r;
    this.sample(ux, uy, uz);
    if (r <= this.si || r >= this.so) return false;
    const cov = smooth(EDGE_LO, EDGE_HI, this.sm);
    if (cov <= 0) return false;
    const surf = r >= (this.si + this.so) * .5 ? this.so : this.si, rr = r + (surf - r) * cov;
    [this.x, this.y, this.z] = this.#local(this.toOrb, ux * rr, uy * rr, uz * rr);
    return true;
  }

  /** Move a particle that follows a path (see Shell.follow: the same rules). */
  follow(p, rx, ry, rz, catchUp, slide) {
    if (p.seen !== this.#frame - 1) { p.ax = p.rx = rx; p.ay = p.ry = ry; p.az = p.rz = rz; p.held = false; }
    let tx = p.ax + rx - p.rx, ty = p.ay + ry - p.ry, tz = p.az + rz - p.rz;
    if (!p.held) { tx += (rx - tx) * catchUp; ty += (ry - ty) * catchUp; tz += (rz - tz) * catchUp; }
    p.held = this.constrain(p.ax, p.ay, p.az, tx, ty, tz, slide, p.bx, p.by, p.bz);
    p.ax = this.x; p.ay = this.y; p.az = this.z;
    p.rx = rx; p.ry = ry; p.rz = rz; p.seen = this.#frame;
    return p.held;
  }

  /** The air the moving cloth drags along at (x, y, z), the same as plateWind in CLOTH_GLSL. Result in wx, wy, wz, stir. */
  plateWind(x, y, z) {
    this.wx = this.wy = this.wz = this.stir = 0;
    const U = this.uniforms, drag = U.uPlateDrag.value, dt = U.uPlateDt.value, S = this.scale;
    if (drag <= 0) return;
    const [qx, qy, qz] = this.#local(this.fromOrb, x, y, z), r = Math.max(Math.hypot(qx, qy, qz), 1e-5);
    const nx = qx / r, ny = qy / r, nz = qz / r;
    this.sample(nx, ny, nz);
    const mid = (this.si + this.so) * .5, m = this.sm, sv = this.sv, dist = (r - mid) * S, fall = Math.exp(-dist * dist / .05);
    if (fall < .01) return;
    const cov = smooth(-.07, .015, m), edge = smooth(-.28, -.015, m) * (1 - cov);
    if (cov <= 0 && edge <= 0) return;
    const [ax, ay, az] = this.#local(this.toOrb, nx * mid, ny * mid, nz * mid), [bx, by, bz] = this.#local(this.prevToOrb, nx * mid, ny * mid, nz * mid);
    const e = this.toOrb.elements;
    let Nx = e[0] * nx + e[4] * ny + e[8] * nz, Ny = e[1] * nx + e[5] * ny + e[9] * nz, Nz = e[2] * nx + e[6] * ny + e[10] * nz;
    const Nl = Math.hypot(Nx, Ny, Nz); Nx /= Nl; Ny /= Nl; Nz /= Nl;
    const vx = (ax - bx) / dt + Nx * sv * S, vy = (ay - by) / dt + Ny * sv * S, vz = (az - bz) / dt + Nz * sv * S, sp = Math.hypot(vx, vy, vz);
    if (sp > 8 || sp < 1e-5) return;
    this.seam(nx, ny, nz);
    let ox = e[0] * this.gx + e[4] * this.gy + e[8] * this.gz + 1e-6, oy = e[1] * this.gx + e[5] * this.gy + e[9] * this.gz + 1e-6, oz = e[2] * this.gx + e[6] * this.gy + e[10] * this.gz + 1e-6;
    const ol = Math.hypot(ox, oy, oz); ox /= ol; oy /= ol; oz /= ol;
    const lead = (ox * vx + oy * vy + oz * vz) / sp, behind = Math.max(0, -lead);
    const f = (cov + edge * 1.1 * behind) * fall;
    const vn = vx * Nx + vy * Ny + vz * Nz, kn = 1.1 + .9 * smooth(-.02, .02, dist * Math.sign(vn)), mc = 1 - cov;
    const mx = (vx - Nx * vn) * .8 + Nx * vn * kn, my = (vy - Ny * vn) * .8 + Ny * vn * kn, mz = (vz - Nz * vn) * .8 + Nz * vn * kn;
    const su = sp * sp * U.uPlateSuck.value * .25 * (cov + edge) * fall * smooth(0, .04, Math.abs(dist)) * (dist > 0 ? -1 : 1);
    const ov = (smooth(-.03, .03, dist) * 2 - 1) * sp * 1.2 * edge * Math.max(0, lead) * fall;
    const Ax = vx / sp, Ay = vy / sp, Az = vz / sp, oa = ox * Ax + oy * Ay + oz * Az, on = ox * Nx + oy * Ny + oz * Nz;
    let Px = ox - Ax * oa - Nx * on, Py = oy - Ay * oa - Ny * on, Pz = oz - Az * oa - Nz * on;
    const Pl = Math.max(Math.hypot(Px, Py, Pz), 1e-5); Px /= Pl; Py /= Pl; Pz /= Pl;
    const sN = Math.max(-1, Math.min(1, vn * 20)), relO = Math.max(-m, 0) * mid * S * .85 + .02, relN = dist;
    const vk = Math.abs(vn) * U.uPlateVortex.value * .3 / (relO * relO + relN * relN + .004) * edge * (.6 + .4 * behind) * fall;
    const tx = (Nx * (-sN * relO) + Px * (sN * relN)) * vk, ty = (Ny * (-sN * relO) + Py * (sN * relN)) * vk, tz = (Nz * (-sN * relO) + Pz * (sN * relN)) * vk;
    this.wx = ((mx + (vx - mx) * mc) * f + Nx * (su + ov) + tx) * drag;
    this.wy = ((my + (vy - my) * mc) * f + Ny * (su + ov) + ty) * drag;
    this.wz = ((mz + (vz - mz) * mc) * f + Nz * (su + ov) + tz) * drag;
    this.stir = sp * fall * (cov * .5 + edge * behind * 1.8) + Math.hypot(tx, ty, tz);
  }
  get frameNo() { return this.#frame; }
}

/** GLSL: reading the map (with Cloth.uniforms). clothAt(u): the map at a unit direction in the denim's frame. */
export const CLOTH_GLSL = `
  uniform sampler2D tCloth;
  uniform mat4 uClothIn, uClothOut, uClothPrev;
  uniform float uClothS, uClothOn;
  vec4 clothAt(vec3 u){ return texture2D(tCloth, vec2(atan(u.y, u.x) * .1591549 + .5, acos(clamp(-u.z, -1., 1.)) * .3183099)); }
  float clothCov(float m){ return uClothOn > .5 ? smoothstep(${f4(EDGE_LO)}, ${f4(EDGE_HI)}, m) : 0.; }
  vec3 clothLocal(vec3 p){ return (uClothIn * vec4(p, 1.)).xyz; }
  vec3 clothOrb(vec3 q){ return (uClothOut * vec4(q, 1.)).xyz; }
  // the way to the nearest gap along the cloth at u (a tangent in the denim's frame)
  vec3 clothSeam(vec3 u){
    vec3 e1 = normalize(cross(abs(u.z) < .9 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), u)), e2 = cross(u, e1);
    float h = .04;
    float d1 = clothAt(normalize(u + e1 * h)).b - clothAt(normalize(u - e1 * h)).b;
    float d2 = clothAt(normalize(u + e2 * h)).b - clothAt(normalize(u - e2 * h)).b;
    return -(e1 * d1 + e2 * d2);
  }
  // how much the cloth covers the orb-space point p (seen from the core)
  float clothOn(vec3 p){ return clothCov(clothAt(normalize(clothLocal(p) + 1e-6)).b); }
  // p moved onto the cloth's outer face (for a strike from inside)
  vec3 clothOuter(vec3 p){ vec3 u = normalize(clothLocal(p) + 1e-6); return clothOrb(u * clothAt(u).g); }`;

/**
 * GLSL: the denim as walls, for the GPU (the same names as the plates' WALLS_GLSL, so the simulation and the wisps
 * read it unchanged):
 *   keepSide(p, ref)   p kept on the same side of the cloth as ref
 *   constrainStep(p0, p1, slide, lean, out held, out outside)   the same as Cloth.constrain
 *   plateWind(p, out stir)   the air the moving cloth drags along at p
 */
export const WALLS_GLSL = `
  uniform float uSolid, uPlateDt, uPlateDrag, uPlateSuck, uPlateVortex;
  ${CLOTH_GLSL}
  vec3 keepSide(vec3 p, vec3 ref){
    if (uSolid < .5) return p;
    vec3 q = clothLocal(p); float r = length(q);
    vec3 u = q / max(r, 1e-5); vec4 s = clothAt(u);
    vec3 qr = clothLocal(ref); vec4 sr = clothAt(normalize(qr + 1e-6));
    bool outside = length(qr) >= (sr.r + sr.g) * .5;
    float surf = outside ? s.g : s.r, cov = clothCov(s.b);
    if ((outside ? r >= surf : r <= surf) || cov <= 0.) return p;
    return clothOrb(u * mix(r, surf, cov));
  }
  vec3 constrainStep(vec3 p0, vec3 p1, float slide, vec3 lean, out float held, out float outsideHit){
    held = 0.; outsideHit = 0.;
    if (uSolid < .5) return p1;
    vec3 q0 = clothLocal(p0), q = clothLocal(p1);
    float r0 = length(q0), r1 = length(q);
    if (r1 < 1e-5) return p1;
    // which side it is on, judged where it was (the cloth is not a sphere: its faces sit at different radii)
    vec4 s0 = clothAt(q0 / max(r0, 1e-5));
    bool outside = r0 >= (s0.r + s0.g) * .5;
    vec3 u = q / r1; vec4 s = clothAt(u);
    float surf = outside ? s.g : s.r, cov = clothCov(s.b);
    if ((outside ? r1 >= surf : r1 <= surf) || cov <= 0.) return p1;
    float r = mix(r1, surf, cov);
    vec3 tg = clothSeam(u) + mat3(uClothIn) * lean * uClothS * .35;
    tg -= u * dot(tg, u);
    float tl = length(tg);
    if (tl > 1e-6) {
      u = normalize(u + tg * (slide / uClothS * cov / tl));
      // where it slid to, the face may sit lower or higher: stay on its side of it
      vec4 s2 = clothAt(u); float c2 = clothCov(s2.b);
      r = outside ? max(r, mix(r, s2.g, c2)) : min(r, mix(r, s2.r, c2));
    }
    if (cov > .05) { held = 1.; outsideHit = outside ? 1. : 0.; }
    return clothOrb(u * r);
  }
  // the air the cloth drags along: beside it the air moves as the cloth moves (the drag turning it, the panels
  // opening and breathing); round its edges it slips over the leading edge, rushes in behind, and rolls up into tip
  // vortices; its fast slipstream draws the air in (Bernoulli). Times Shell drags the air.
  vec3 plateWind(vec3 p, out float stir){
    vec3 w = vec3(0.); stir = 0.;
    if (uPlateDrag <= 0. || uClothOn < .5) return w;
    vec3 q = clothLocal(p); float r = max(length(q), 1e-5); vec3 n = q / r;
    vec4 s = clothAt(n);
    float mid = (s.r + s.g) * .5, m = s.b, dist = (r - mid) * uClothS, fall = exp(-dist * dist / .05);
    if (fall < .01) return w;
    float cov = smoothstep(-.07, .015, m), edge = smoothstep(-.28, -.015, m) * (1. - cov);
    if (cov <= 0. && edge <= 0.) return w;
    vec3 N = normalize(mat3(uClothOut) * n);
    vec3 vel = (clothOrb(n * mid) - (uClothPrev * vec4(n * mid, 1.)).xyz) / uPlateDt + N * s.a * uClothS;
    float sp = length(vel);
    if (sp > 8. || sp < 1e-5) return w;
    vec3 out_ = normalize(mat3(uClothOut) * clothSeam(n) + 1e-6);   // towards the nearest edge
    float lead = dot(out_, vel / sp), behind = max(0., -lead);
    float f = (cov + edge * 1.1 * behind) * fall;
    float vn = dot(vel, N), ahead = smoothstep(-.02, .02, dist * sign(vn));
    vec3 moved = (vel - N * vn) * .8 + N * vn * (1.1 + .9 * ahead);
    vec3 face = N * (dist > 0. ? -1. : 1.);
    vec3 over = N * (smoothstep(-.03, .03, dist) * 2. - 1.) * sp * 1.2 * edge * max(0., lead) * fall;
    vec3 A = vel / sp, Op = out_ - A * dot(out_, A) - N * dot(out_, N);
    Op /= max(length(Op), 1e-5);
    float sN = clamp(vn * 20., -1., 1.), relO = max(-m, 0.) * mid * uClothS * .85 + .02, relN = dist;
    vec3 vortex = (N * (-sN * relO) + Op * (sN * relN)) * abs(vn) * uPlateVortex * .3 / (relO * relO + relN * relN + .004)
                * edge * (.6 + .4 * behind) * fall;
    w = mix(moved, vel, 1. - cov) * f + over + vortex + face * (sp * sp * uPlateSuck * .25 * (cov + edge) * fall * smoothstep(0., .04, abs(dist)));
    stir = sp * fall * (cov * .5 + edge * behind * 1.8) + length(vortex);
    return w * uPlateDrag;
  }`;
