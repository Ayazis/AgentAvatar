// Wisps: smoky curls of light round the core. Each wisp is a bundle of fine strands behind a bright head, close at the
// head and fanning out towards the tail, like smoke or a flame licking round.
//
// The ten heads are moved on the CPU (cheap): each follows a looping path through and round the shell, rides the air
// (and its shockwaves), and where its path runs into a plate it is held at the face, slides to a seam and slips
// through. The centre line is where the head has really been: the last HIST points, one every DU of path, kept in a
// small texture. In the shader each strand keeps to the same side of every plate as the centre line, and the bundle
// narrows where it crosses the shell, to squeeze through a seam.
import * as THREE from 'three';
import { pointsMaterial, indexGeometry, points } from './common.js';
import { WALLS_GLSL } from '../world/shell.js';
import { mulberry32, randomDir } from '../world/random.js';
import { MAX_WISPS } from '../brain/schema.js';

const HIST = 256, DU = .02, W = HIST + 2, GROW = 1.6;
const V3 = THREE.Vector3;

const WISP_VERT = `
  attribute float aT, aStrand, aSeed, aStream; attribute vec3 aN; attribute vec4 aParams;
  uniform float uTime, uPower, uSize, uPx, uDist, uWispOut;
  uniform sampler2D tHist;
  varying vec3 vCol; varying float vHot;
  ${WALLS_GLSL}
  vec3 slot(int s, float k){ return texelFetch(tHist, ivec2(int(mod(k, ${HIST}.)), s), 0).xyz; }
  vec4 head(int s){ return texelFetch(tHist, ivec2(${HIST}, s), 0); }
  vec4 state(int s){ return texelFetch(tHist, ivec2(${HIST + 1}, s), 0); }
  vec3 line(int s, float d){
    vec4 h = head(s);
    float k = h.x, x = h.y - d / ${DU};
    if (x >= 0.) return mix(slot(s, k), slot(s, k + 1.), x / max(h.y, 1e-4));
    float i = floor(x);
    return mix(slot(s, k + i), slot(s, k + i + 1.), x - i);
  }
  void main(){
    int s = int(aStream * ${MAX_WISPS}. + .5);
    float T = clamp(aT, 0., 1.);
    float len = 3.2 + 1.6 * aParams.w;
    vec4 H = head(s), S = state(s);
    float d = T * len, u = H.z - d;
    vec3 c = line(s, d);
    vec3 tang = c - line(s, d + .04);
    tang = dot(tang, tang) > 1e-10 ? normalize(tang) : normalize(cross(aN, c) + vec3(1e-4));
    vec3 side = normalize(cross(tang, normalize(c + vec3(1e-5)) + aN * .3) + vec3(1e-4));
    vec3 lift = cross(side, tang);
    float spread = (.02 + .3 * pow(T, 1.4)) * mix(.3, 1., smoothstep(.03, .25, abs(length(c) - 1.))) * uWispOut;
    float curl = sin(u * 5. + aStrand * 14. + uTime * 1.3) * .5 + .5;
    vec3 p = c + side * aStrand * spread * 2. + lift * (curl - .5) * spread * 1.2;
    p += (vec3(fract(aSeed * 71.3), fract(aSeed * 13.7), fract(aSeed * 37.1)) - .5) * spread * .35;
    p = keepSide(p, c);
    float b = pow(1. - T, 1.3) * smoothstep(0., .03, T + .01);
    b *= 1. - smoothstep(H.w - .25, H.w, d);
    float on = S.x * S.z;
    float tw = .75 + .25 * sin(uTime * (2. + aSeed * 6.) + aSeed * 40.);
    vec3 warm = mix(vec3(2.2, 1.3, .55), vec3(1.4, .32, .04), smoothstep(0., .5, T));
    vec3 cool = mix(vec3(.9, 1.6, 2.2), vec3(.12, .5, 1.5), smoothstep(0., .5, T));
    vec3 col = (aParams.z > .5 ? warm : cool) * b * tw * on * max(uPower, S.y) * .6;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float near = clamp(.5 - (-mv.z - uDist) * .5, 0., 1.);
    col *= mix(.45, 1., near);
    gl_Position = projectionMatrix * mv;
    col *= 1. - plateHide(gl_Position, -mv.z);
    gl_PointSize = (1.3 + 1.5 * (1. - T)) * uSize * uPx * (uDist / -mv.z);
    vHot = b * .8;
    vCol = col;
  }`;

export class Wisps {
  /**
   * @param shell  the plates (walls)
   * @param air    the air the heads ride
   * @param hits   where a head sliding across a plate leaves small flashes (for the arcs too)
   * @param G      the globals (see common.js)
   */
  constructor(shell, air, hits, G) {
    const STREAMS = MAX_WISPS, STRANDS = 9, PER = 460, rnd = mulberry32(41);
    this.shell = shell; this.air = air; this.hits = hits;
    this.streams = [];
    const a = { aT: [], aStrand: [], aSeed: [], aStream: [], aN: [], aParams: [] };
    for (let s = 0; s < STREAMS; s++) {
      const n = randomDir(rnd);
      const e1 = new V3(rnd() - .5, rnd() - .5, rnd() - .5).cross(n).normalize(), e2 = new V3().crossVectors(n, e1);
      const warm = s % 3 !== 2 ? 1 : 0;
      const params = [rnd() * 6.28, .7 + rnd() * .6, warm, rnd()];
      for (let k = 0; k < STRANDS; k++) for (let i = 0; i < PER; i++) {
        a.aT.push(Math.pow(i / PER, 1.25) + rnd() * .004);
        a.aStrand.push((k - (STRANDS - 1) / 2) / STRANDS + (rnd() - .5) * .05);
        a.aSeed.push(rnd()); a.aStream.push(s / STREAMS);
        a.aN.push(n.x, n.y, n.z);
        a.aParams.push(...params);
      }
      this.streams.push({ e1, e2, n, phase: params[0], speed: params[1], shape: params[3], k: null, u: 0, h: new V3() });
    }
    const L = mulberry32(43);
    for (const st of this.streams) { const d = randomDir(L); Object.assign(st, { bx: d.x, by: d.y, bz: d.z, seen: -9 }); }
    this.hist = new Float32Array(W * STREAMS * 4);
    this.texture = new THREE.DataTexture(this.hist, W, STREAMS, THREE.RGBAFormat, THREE.FloatType);
    this.uniforms = { ...G, ...shell.uniforms, tHist: { value: this.texture }, uWispOut: { value: 1 } };
    this.object = points(indexGeometry(a.aT.length, a), pointsMaterial(this.uniforms, WISP_VERT));
    this.reach = 1;
  }

  #path(st, u, out) {
    const R = this.reach * (st.reach ?? 1), r = (.85 + .49 * Math.sin(u * .63 + st.shape * 6.28)) * R;
    const h = (.38 * Math.sin(u * 1.37 + st.shape * 9) + .12 * Math.sin(u * 3.1)) * R;
    const c = Math.cos(u) * r, s = Math.sin(u) * r;
    return out.set(st.e1.x * c + st.e2.x * s + st.n.x * h, st.e1.y * c + st.e2.y * s + st.n.y * h, st.e1.z * c + st.e2.z * s + st.n.z * h);
  }
  #write(s, k, v) { const o = (s * W + (((k % HIST) + HIST) % HIST)) * 4; this.hist[o] = v.x; this.hist[o + 1] = v.y; this.hist[o + 2] = v.z; this.hist[o + 3] = 1; }

  /** Move the heads (after the shell and the air have moved this frame) and show as many wisps as the preset says. */
  update(F) {
    const { dt, v, target, tempo, mod } = F;
    const step = dt * .44 * tempo * v.swirlSpeed;
    this.reach = v.swirlReach * mod.wispOut;
    this.uniforms.uWispOut.value = mod.wispOut;
    const B = this.shell, A = this.air;
    const catchUp = 1 - Math.exp(-dt * 3), slide = dt * .45 * Math.max(.3, tempo);
    const raw = new V3();
    const off = F.groupOn.wisps === false;
    this.streams.forEach((st, s) => {
      // coming in, a wisp starts at the core: its head travels out to its path, the trail drawn out behind it; going,
      // it is drawn back in head first, a little faster, so it is gone in a few seconds whatever the tempo
      const want = !off && target.swirls > s + .07;
      if (st.vis === undefined) st.vis = want;
      if (want && (!st.vis || st.going)) {
        if (!st.vis) { st.grow = 0; st.k = null; st.fromCore = true; st.bornU = null; }
        st.vis = true; st.going = false;
      } else if (!want && st.vis && !st.going) { st.going = true; st.shrink = 0; st.goneU = null; st.hold = v.power; }
      if (st.going) st.extra = (st.extra || 0) + dt * 1.6;
      const m = k => v[`wisp${s + 1}${k}`] ?? 1;
      st.clock = (st.clock || 0) + step * m('Speed'); st.reach = m('Reach');
      const u = st.clock * st.speed + st.phase + (st.extra || 0), k = Math.floor(u / DU);
      if (st.fromCore && st.bornU === null) st.bornU = u;
      this.#path(st, u, raw);
      A.vel(raw.x, raw.y, raw.z);                         // the air bends the path, and a shockwave throws it out
      B.plateWind(raw.x, raw.y, raw.z);                   // and the moving plates lean it along with them
      const fk = v.flowPull * .4, wk = Math.min(1, v.flowPull * 2) * .3;
      raw.x += A.vx * fk + B.wx * wk + A.sx * .3; raw.y += A.vy * fk + B.wy * wk + A.sy * .3; raw.z += A.vz * fk + B.wz * wk + A.sz * .3;
      if (st.fromCore) {
        st.grow = Math.min(1, st.grow + dt / GROW);
        raw.multiplyScalar(st.grow * st.grow * (3 - 2 * st.grow));
        if (st.grow >= 1 && u - st.bornU > 5) st.fromCore = false;
      }
      if (st.going) {
        st.shrink = Math.min(1, st.shrink + dt / GROW);
        raw.multiplyScalar(1 - st.shrink * st.shrink * (3 - 2 * st.shrink));
        if (st.shrink >= 1 && st.goneU === null) st.goneU = u;
        if (st.goneU !== null && u - st.goneU > 5) { st.vis = false; st.going = false; st.fromCore = false; }
      }
      if (st.k === null) st.fromCore ? this.#fromCore(st, s, k) : this.#fill(st, s, k);
      const held = B.follow(st, raw.x, raw.y, raw.z, catchUp, slide);
      if (st.vis) this.hits.touch(st, held, B.hit, dt, v);
      const head = new V3(B.x, B.y, B.z);
      for (let kk = Math.max(st.k + 1, k - HIST + 2); kk <= k; kk++)
        this.#write(s, kk, new V3().lerpVectors(st.h, head, (kk * DU - st.u) / Math.max(u - st.u, 1e-9)));
      this.#write(s, k + 1, head);
      st.k = k; st.u = u; st.h.copy(head);
      const o = (s * W + HIST) * 4, H = this.hist;
      H[o] = ((k % HIST) + HIST) % HIST; H[o + 1] = u / DU - k; H[o + 2] = u; H[o + 3] = st.fromCore ? u - st.bornU : 99;
      H[o + 4] = st.vis ? 1 : 0; H[o + 5] = st.going ? st.hold : 0; H[o + 6] = m('Bright') * v.wispBright;
    });
    this.#clearPlates();
    this.texture.needsUpdate = true;
  }

  // the trail stays where the head left it, but the plates move and can sweep over it: push such points back out
  #clearPlates() {
    const B = this.shell, H = this.hist;
    this.streams.forEach((st, s) => {
      if (!st.vis) return;
      for (let k = 0; k < HIST; k++) {
        const j = (s * W + k) * 4;
        if (!B.pushOut(H[j], H[j + 1], H[j + 2])) continue;
        H[j] = B.x; H[j + 1] = B.y; H[j + 2] = B.z;
      }
    });
  }
  #fromCore(st, s, k) {
    const zero = new V3();
    for (let kk = k - HIST + 2; kk <= k + 1; kk++) this.#write(s, kk, zero);
    st.k = k; st.u = k * DU; st.h.set(0, 0, 0); st.seen = -9;
  }
  #fill(st, s, k) {
    const B = this.shell, p = this.#path(st, (k - HIST + 2) * DU, new V3()), raw = new V3();
    let held = false;
    for (let kk = k - HIST + 2; kk <= k; kk++) {
      this.#path(st, kk * DU, raw);
      if (held) raw.lerp(p, .8);
      held = B.constrain(p.x, p.y, p.z, raw.x, raw.y, raw.z, .03, st.bx, st.by, st.bz);
      p.set(B.x, B.y, B.z);
      this.#write(s, kk, p);
    }
    st.ax = p.x; st.ay = p.y; st.az = p.z;
    this.#path(st, k * DU, raw);
    st.rx = raw.x; st.ry = raw.y; st.rz = raw.z; st.held = held;
    st.k = k; st.u = k * DU; st.h.copy(p);
    st.seen = B.frameNo - 1;
  }
}
