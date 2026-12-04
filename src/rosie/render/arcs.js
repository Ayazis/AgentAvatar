// Electric arcs, and the hits the wisps leave (moved on the CPU, so the arcs can jump from them).
//  - WispHits: small flashes where a wisp's head runs across a plate; they ride along with the plate they lie on.
//  - Arcs: jagged bolts that jump from fresh hits over the shell, out into the air, or out of the core, with a stutter
//    of the whole glow while they burn. More of them with more bloom, fresh hits, and bursts (Responses).
import * as THREE from 'three';
import { HIDE_GLSL, pointsMaterial, points, ADDITIVE } from './common.js';
import { HIT_FRAG } from './particles.js';
import { randomDir } from '../world/random.js';

const MAX_HITS = 64;
const HIT_VERT = `
  attribute float aAge, aE, aS;
  uniform float uPower, uSize, uPx, uDist, uHitGlow, uHitSize;
  varying float vAge, vE, vRad;
  varying vec3 vP, vE1, vE2; varying vec2 vS1, vS2;
  ${HIDE_GLSL}
  void main(){
    float live = 1. - step(1., aAge);
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    mat3 R = mat3(modelViewMatrix); float sc = length(R[0]);
    vRad = .16 * aS * uHitSize * uSize;
    gl_PointSize = 2. * vRad * sc * projectionMatrix[1][1] * 410. * uPx / -mv.z * live;
    vec3 n = normalize(R * normalize(position));
    vec3 e1 = cross(n, vec3(0., 0., 1.));
    e1 = length(e1) > 1e-3 ? normalize(e1) : vec3(1., 0., 0.);
    vec3 e2 = cross(n, e1);
    vS1 = e1.xy; vS2 = e2.xy / max(length(e2.xy), 1e-4) * max(length(e2.xy), .22);
    mat3 Ri = transpose(R) / (sc * sc);
    vE1 = Ri * e1; vE2 = Ri * e2; vP = position;
    vAge = clamp(aAge, 0., 1.);
    vE = aE * live * uHitGlow * uPower * smoothstep(0., .25, n.z) * (1. - plateHide(gl_Position, -mv.z));
  }`;

export class WispHits {
  #next = 0; #budget = 0;
  /** @param uniforms  the particles' uniforms (with the globals) */
  constructor(shell, uniforms) {
    this.shell = shell;
    this.plate = new Int16Array(MAX_HITS).fill(-1); this.rest = new Float32Array(MAX_HITS * 3);
    this.pos = new Float32Array(MAX_HITS * 3); this.age = new Float32Array(MAX_HITS).fill(9); this.e = new Float32Array(MAX_HITS); this.s = new Float32Array(MAX_HITS).fill(1);
    const g = this.geometry = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['aAge', this.age, 1], ['aS', this.s, 1], ['aE', this.e, 1]])
      g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    this.object = points(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...shell.uniforms },
      vertexShader: HIT_VERT, fragmentShader: HIT_FRAG, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true }));
    this.recent = 0;
  }

  /** A flash at where the shell says the last held particle is on its outer face (Shell.hit). */
  add(hit, e, v, size) {
    if (v.hitGlow <= 0 || this.#budget < 1 || Math.random() > v.hitChance) return;
    this.#budget--;
    const i = this.#next; this.#next = (i + 1) % MAX_HITS;
    this.pos.set([hit.x, hit.y, hit.z], i * 3);
    this.plate[i] = hit.plate;
    // its spot in the plate's rest frame, so it rides along with the plate
    const f = this.shell.plates[hit.plate]?.fromOrb;
    if (f) this.rest.set([f[0] * hit.x + f[4] * hit.y + f[8] * hit.z + f[12], f[1] * hit.x + f[5] * hit.y + f[9] * hit.z + f[13], f[2] * hit.x + f[6] * hit.y + f[10] * hit.z + f[14]], i * 3);
    this.s[i] = size; this.age[i] = 0; this.e[i] = .35 + .65 * Math.min(1, e);
  }

  /** A head a plate is holding back leaves a trail of small hits behind it, a few a second. */
  touch(p, held, hit, dt, v) {
    if (!held) { p.hitT = 0; return; }
    p.hitT = (p.hitT || 0) - dt;
    if (p.hitT > 0) return;
    p.hitT = .06 + Math.random() * .1;
    this.add(hit, .6 + Math.random() * .5, v, .3 + Math.random() * .15);
  }

  /** The freshest hit younger than maxAge, as [x, y, z], or null. */
  pick(maxAge) {
    let best = -1, bestAge = maxAge;
    for (let i = 0; i < MAX_HITS; i++) if (this.age[i] < bestAge && Math.random() < .6) { best = i; bestAge = this.age[i]; }
    return best < 0 ? null : [this.pos[best * 3], this.pos[best * 3 + 1], this.pos[best * 3 + 2]];
  }
  near(p, reach) {
    let best = null, bd = reach * reach;
    for (let i = 0; i < MAX_HITS; i++) {
      if (this.age[i] >= .8) continue;
      const d = (this.pos[i * 3] - p[0]) ** 2 + (this.pos[i * 3 + 1] - p[1]) ** 2 + (this.pos[i * 3 + 2] - p[2]) ** 2;
      if (d > .01 && d < bd) { bd = d; best = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
    }
    return best;
  }

  update({ dt, v }) {
    this.#budget = Math.min(this.#budget + dt * 30 * v.hitChance, 6);
    const step = dt / Math.max(v.hitLife, .05);
    let recent = 0;
    for (let i = 0; i < MAX_HITS; i++) {
      if (this.age[i] >= 1) continue;
      this.age[i] += step; if (this.age[i] < .4) recent += this.e[i];
      const P = this.shell.plates[this.plate[i]];
      if (!P) continue;
      const o = P.toOrb, x = this.rest[i * 3], y = this.rest[i * 3 + 1], z = this.rest[i * 3 + 2];
      this.pos[i * 3] = o[0] * x + o[4] * y + o[8] * z + o[12];
      this.pos[i * 3 + 1] = o[1] * x + o[5] * y + o[9] * z + o[13];
      this.pos[i * 3 + 2] = o[2] * x + o[6] * y + o[10] * z + o[14];
    }
    this.recent = recent;
    for (const k of ['position', 'aAge', 'aE', 'aS']) this.geometry.attributes[k].needsUpdate = true;
  }
}

const MAX_ARCS = 10, MAX_PTS = 64, DOTS_PER_SEG = 4;
const ARC_DOT_VERT = `
  attribute float aB;
  uniform float uPower, uSize, uPx, uDist, uArcWidth; uniform vec3 uArcCol;
  varying vec3 vCol; varying float vHot;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.2 + 2.2 * aB) * uArcWidth * step(.001, aB) * uSize * uPx * (uDist / -mv.z);
    vHot = aB * 2.;
    vCol = uArcCol * aB * uPower * .5 * (1. - plateHide(gl_Position, -mv.z));
  }`;
const ARC_LINE_VERT = `attribute float aB; varying float vB; ${HIDE_GLSL}
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; vB = aB * (1. - plateHide(gl_Position, -mv.z)); }`;
const ARC_LINE_FRAG = `uniform vec3 uArcCol; uniform float uPower; varying float vB; void main(){ gl_FragColor = vec4(uArcCol * vB * uPower * 1.4, 0.); }`;

export class Arcs {
  /** How hard the arcs burn this frame (for the stutter). */
  zap = 0;
  #wait = 0;
  constructor(hits, G) {
    this.hits = hits;
    this.arcs = [];
    const segs = MAX_ARCS * MAX_PTS;
    this.linePos = new Float32Array(segs * 2 * 3); this.lineB = new Float32Array(segs * 2);
    this.dotPos = new Float32Array(segs * DOTS_PER_SEG * 3); this.dotB = new Float32Array(segs * DOTS_PER_SEG);
    this.uniforms = { ...G, uArcCol: { value: new THREE.Vector3(1, 1.3, 2.4) }, uArcWidth: { value: 1 } };
    const lg = this.lineGeometry = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('aB', new THREE.BufferAttribute(this.lineB, 1).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: ARC_LINE_VERT,
      fragmentShader: ARC_LINE_FRAG, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true }));
    this.lines.frustumCulled = false;
    const dg = this.dotGeometry = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aB', new THREE.BufferAttribute(this.dotB, 1).setUsage(THREE.DynamicDrawUsage));
    this.dots = points(dg, pointsMaterial(this.uniforms, ARC_DOT_VERT));
    this.objects = [this.lines, this.dots];
  }

  #bolt(a, b, jitter, bulge, depth = 4) {
    let pts = [a, b];
    let amp = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * .22 * jitter;
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i];
        const m = [(p[0] + q[0]) / 2 + (Math.random() - .5) * amp, (p[1] + q[1]) / 2 + (Math.random() - .5) * amp, (p[2] + q[2]) / 2 + (Math.random() - .5) * amp];
        if (d === 0 && bulge) { const r = Math.hypot(...m) || 1, k = (r + bulge) / r; m[0] *= k; m[1] *= k; m[2] *= k; }
        next.push(m, q);
      }
      pts = next; amp *= .55;
    }
    return pts;
  }

  #spawn(v, b) {
    const H = this.hits, len = v.arcLength;
    let kind = +b.arcTarget;
    if (kind === 3) kind = Math.floor(Math.random() * 3);
    const shellPt = () => { const d = randomDir(Math.random); return [d.x * 1.04, d.y * 1.04, d.z * 1.04]; };
    let a = H.pick(.5) || shellPt(), e, bulge = 0;
    if (kind === 0) {
      e = H.near(a, .4 + len * 1.2);
      if (!e) { const t = randomDir(Math.random), s = .3 + len * .9; e = [a[0] + t.x * s, a[1] + t.y * s, a[2] + t.z * s]; const r = Math.hypot(...e); e = e.map(x => x / r * 1.04); }
      bulge = .06 + .1 * len;
    } else if (kind === 1) {
      const r = Math.hypot(...a), out = 1 + (.25 + len * 1.3) / r, t = randomDir(Math.random), s = .25 * len;
      e = [a[0] * out + t.x * s, a[1] * out + t.y * s, a[2] * out + t.z * s];
    } else { e = a; const d = randomDir(Math.random); a = [d.x * .06, d.y * .06, d.z * .06]; }
    const pts = this.#bolt(a, e, v.arcJitter, bulge);
    const branches = [];
    if (Math.random() < v.arcBranch) for (let n = 0; n < 1 + Math.floor(v.arcBranch * 2.5); n++) {
      const i = 2 + Math.floor(Math.random() * (pts.length - 4)), p = pts[i], t = randomDir(Math.random), s = .1 + .25 * len;
      branches.push({ i, end: [p[0] + t.x * s, p[1] + t.y * s, p[2] + t.z * s] });
    }
    this.arcs.push({ a, b: e, bulge, pts, branches, age: 0, dur: .12 + Math.random() * .25 * (.5 + len), on: 1 });
  }

  update(F) {
    const { dt, v, b, push, shocks } = F, H = this.hits;
    // a burst or a tap sets off a volley at once, as many as the response says
    if (v.arcRate > 0) for (const a of shocks) { const n = Math.round(a * (push.electric.burst + push.electric.tap) * .5 + 1); for (let i = 0; i < n && this.arcs.length < MAX_ARCS; i++) this.#spawn(v, b); }
    const rate = v.arcRate * (.35 + .65 * Math.min(1, H.recent / 4)) * (.3 + .7 * Math.min(2, v.bloom));
    this.#wait -= dt * rate;
    while (this.#wait <= 0 && rate > 0) { if (this.arcs.length < MAX_ARCS) this.#spawn(v, b); this.#wait += -Math.log(1 - Math.random() * .98); }
    if (rate <= 0) this.#wait = Math.max(this.#wait, 0);
    this.uniforms.uArcCol.value.set(...(+b.arcColor ? [2.4, 1.4, .55] : [1, 1.35, 2.6])).multiplyScalar(v.arcBright);
    this.uniforms.uArcWidth.value = v.arcWidth;
    let li = 0, di = 0, zap = 0;
    const L = this.linePos, LB = this.lineB, D = this.dotPos, DB = this.dotB;
    const seg = (p, q, br) => {
      if (li >= MAX_ARCS * MAX_PTS) return;
      L.set(p, li * 6); L.set(q, li * 6 + 3); LB[li * 2] = LB[li * 2 + 1] = br; li++;
      for (let k = 0; k < DOTS_PER_SEG; k++) {
        const t = (k + Math.random()) / DOTS_PER_SEG;
        D[di * 3] = p[0] + (q[0] - p[0]) * t; D[di * 3 + 1] = p[1] + (q[1] - p[1]) * t; D[di * 3 + 2] = p[2] + (q[2] - p[2]) * t;
        DB[di] = br; di++;
      }
    };
    for (let n = this.arcs.length - 1; n >= 0; n--) {
      const arc = this.arcs[n];
      arc.age += dt / arc.dur;
      if (arc.age >= 1) { this.arcs.splice(n, 1); continue; }
      arc.on = Math.random() < .78 ? 1 : .15;
      if (Math.random() < .45) { arc.pts = this.#bolt(arc.a, arc.b, v.arcJitter, arc.bulge); for (const br of arc.branches) br.i = Math.min(br.i, arc.pts.length - 3); }
      const br = arc.on * (.6 + .4 * Math.random()) * Math.sqrt(1 - arc.age);
      zap += br;
      for (let i = 1; i < arc.pts.length; i++) seg(arc.pts[i - 1], arc.pts[i], br);
      for (const x of arc.branches) {
        const bp = this.#bolt(arc.pts[x.i], x.end, v.arcJitter * 1.2, 0, 3);
        for (let i = 1; i < bp.length; i++) seg(bp[i - 1], bp[i], br * .55 * (1 - i / bp.length));
      }
    }
    this.zap = zap;
    LB.fill(0, li * 2); DB.fill(0, di);
    this.lineGeometry.setDrawRange(0, li * 2); this.dotGeometry.setDrawRange(0, di);
    for (const g of [this.lineGeometry, this.dotGeometry]) { g.attributes.position.needsUpdate = true; g.attributes.aB.needsUpdate = true; }
  }
}
