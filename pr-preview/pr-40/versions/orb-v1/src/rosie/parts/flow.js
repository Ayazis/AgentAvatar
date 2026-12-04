// The core as a vacuum, and what happens when the stream hits the shell.
//
//  - Flow: a velocity field round the core. In (the core sucks), Out (it blows), Dipole (in at one pole, through
//    the core, out at the other, looping back round outside like a magnet's field lines), or Breathe (in on the
//    in-breath, out on the out-breath). A twist about the axis makes it spiral, like water down a drain. Its own
//    flow dust rides it, and the sparks and swirls bend with it (see Sparks.update, Swirls.update).
//  - Hits: small flashes left on the face where a swirl or ribbon runs across a plate (bloomed).
//  - Arcs: jagged electric bolts that jump from fresh hits, over the shell, into the air or out of the core, with a
//    flicker of the whole glow while they burn. More bloom (and boosts of it) brings more of them.
// Everything is in orb space: the objects hang in the orb, like the sparks.
import * as THREE from 'three';
import { MAX_PLATES, MARGIN_GLSL } from '../plates.js';
import { commonUniforms, pointsMaterial, points, mulberry32, randomDir, ADDITIVE } from '../sprites.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the field
export const FLOW_MODES = [[0, 'In: the core sucks'], [1, 'Out: the core blows'], [2, 'Dipole: in one pole, out the other'], [3, 'Breathe: in and out with the breath']];
export const FLOW_AXES = [[0, 'Up'], [1, 'Towards you'], [2, 'Sideways'], [3, 'Slowly wandering']];

export class FlowField {
  /** The flow at the last vel() call. */
  vx = 0; vy = 0; vz = 0;
  ax = 0; ay = 1; az = 0;   // the axis: the dipole's exhaust pole, the spiral's axis
  strength = 0; mode = 2; twist = 0; sign = -1;
  /** Shockwaves: pressure rings running out from the core (radius, strength), started by shock(). */
  waves = [];
  /** The pointer as a line through the orb (origin o, direction d, in orb space) and how fast it moves (v). */
  stir = { on: false, o: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1), v: new THREE.Vector3(), k: 0 };

  /** A pressure ring from the core, this strong (about 1). */
  /** Turbulence (a cheap curl field: swirls that never bunch up) and the air the spinning shell carries round. */
  turb = 0; time = 0; dragRate = 0; spinAx = new THREE.Vector3(0, 1, 0);

  shock(amp) { if (amp > 0) { this.waves.push({ r: .1, a: amp }); if (this.waves.length > 4) this.waves.shift(); } }

  /** Set up the field for this frame. */
  update({ t, dt, live, breath }, tune) {
    this.mode = +tune.flowMode;
    const axis = +tune.flowAxis;
    let x = 0, y = 1, z = 0;
    if (axis === 1) { y = 0; z = 1; } else if (axis === 2) { x = 1; y = 0; }
    else if (axis === 3) { x = Math.sin(t * .071) * .8; y = Math.cos(t * .053); z = Math.sin(t * .043 + 1) * .7; }
    const l = Math.hypot(x, y, z); this.ax = x / l; this.ay = y / l; this.az = z / l;
    // breathing swells the pull on the in-breath; in Breathe mode the breath sets the way it goes
    const depth = Math.max(live.breathDepth, .01);
    this.sign = this.mode === 0 ? -1 : this.mode === 1 ? 1 : this.mode === 3 ? -Math.max(-1, Math.min(1, breath / depth)) : 1;
    // an exponential, not 1 + k * breath clamped at 0: that cut the flow off at the bottom of a deep breath, and the
    // swirls sat on their usual paths for a moment (a pause) before the next breath took them out again
    this.strength = live.flowStrength * Math.exp(live.flowBreath * breath * (this.mode === 3 ? 0 : .45));
    if (this.mode === 3) this.strength *= .25 + .75 * Math.abs(this.sign);
    this.twist = live.flowSwirl;
    // the rings run out at 2.8 units a second and fade as they go
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.r += 2.8 * dt; w.a *= Math.exp(-dt * 1.2);
      if (w.r > 3.2 || w.a < .01) this.waves.splice(i, 1);
    }
    this.stir.k = live.flowStir;
    this.turb = live.flowTurb; this.time = t;
  }

  /** The flow at (x, y, z), left in vx, vy, vz. */
  vel(x, y, z) {
    const r = Math.hypot(x, y, z) || 1e-4, nx = x / r, ny = y / r, nz = z / r;
    const { ax, ay, az } = this;
    let dx, dy, dz;
    if (this.mode === 2) {
      // a vortex ring: straight up the axis inside the core, the dipole's loop outside
      const c = ax * nx + ay * ny + az * nz, w = smooth(.25, 1.1, r);
      dx = ax + ((3 * c * nx - ax) - ax) * w; dy = ay + ((3 * c * ny - ay) - ay) * w; dz = az + ((3 * c * nz - az) - az) * w;
      const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    } else { dx = nx * this.sign; dy = ny * this.sign; dz = nz * this.sign; }
    const speed = this.strength * (.3 + .45 / (r + .3)) * (1 - smooth(2.2, 3, r));   // faster towards the core
    // the twist round the axis, stronger near it
    const tw = this.twist * this.strength * .9 / (r + .35);
    this.vx = dx * speed + (ay * nz - az * ny) * tw;
    this.vy = dy * speed + (az * nx - ax * nz) * tw;
    this.vz = dz * speed + (ax * ny - ay * nx) * tw;
    // turbulence: the curl of two layers of waves, so it churns without piling the dust up; stronger near the core
    if (this.turb > 0) {
      const T = this.time, a = this.turb * (.25 + .35 / (r + .4));
      let k = 2.3, cx = 0, cy = 0, cz = 0;
      for (let o = 0; o < 2; o++, k *= 2.1) {
        const s = o ? .6 : 1, ta = T * (o ? .9 : .5);
        cx += s * (Math.cos(k * z + ta) - Math.cos(k * y + ta * 1.3));
        cy += s * (Math.cos(k * x + ta * 1.1) - Math.cos(k * z + ta * .7));
        cz += s * (Math.cos(k * y + ta * .8) - Math.cos(k * x + ta * 1.2));
      }
      this.vx += cx * a; this.vy += cy * a; this.vz += cz * a;
    }
    // the spinning shell carries the air near it round with it (a boundary layer)
    if (this.dragRate !== 0) {
      const d = (r - 1) / .35, f = this.dragRate * Math.exp(-d * d), s = this.spinAx;
      this.vx += (s.y * z - s.z * y) * f; this.vy += (s.z * x - s.x * z) * f; this.vz += (s.x * y - s.y * x) * f;
    }
    // a shockwave pushes outwards where its ring is passing
    for (const w of this.waves) {
      const d = (r - w.r) / .3, p = w.a * 3.5 * Math.exp(-d * d);
      this.vx += nx * p; this.vy += ny * p; this.vz += nz * p;
    }
    // the pointer drags the air near the line under it, as a hand through smoke
    const s = this.stir;
    if (s.on && s.k > 0) {
      const ox = x - s.o.x, oy = y - s.o.y, oz = z - s.o.z, along = ox * s.d.x + oy * s.d.y + oz * s.d.z;
      const qx = ox - s.d.x * along, qy = oy - s.d.y * along, qz = oz - s.d.z * along;
      const f = s.k * Math.exp(-(qx * qx + qy * qy + qz * qz) / .12);
      this.vx += s.v.x * f; this.vy += s.v.y * f; this.vz += s.v.z * f;
    }
  }
}

// ---------------------------------------------------------------- flow dust
const FLOW_VERT = `
  attribute float aLife, aSeed, aHeat;
  uniform float uPower, uSize, uPx, uDist, uFlowBright;
  varying vec3 vCol; varying float vHot;
  void main(){
    float r = length(position);
    float b = pow(max(sin(clamp(aLife, 0., 1.) * 3.1415), 0.), 1.2) * (.6 + .5 / (r + .3));
    vec3 col = aSeed < .25 ? vec3(2., 1.1, .45) : mix(vec3(.5, .9, 2.), vec3(1.3, 1.6, 2.2), fract(aSeed * 7.3));
    col = mix(col, vec3(2.6, 1., .3), clamp(aHeat, 0., 1.));   // hot dust glows orange
    col *= b * uFlowBright * uPower * .45;
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1. + 1.2 * fract(aSeed * 3.1)) * uSize * uPx * (uDist / -mv.z);
    vHot = b * .7;
    vCol = col;
  }`;

export const MAX_FLOW = 20000;

// Streaks: each dust particle drags a glowing tail of where it has been, so the stream reads as moving air rather
// than as loose dots. A tail point is laid down every TAIL_STEP seconds; the newest segment always reaches the head.
const TAIL = 7, TAIL_STEP = 1 / 30;
const STREAK = {
  vertexShader: `attribute float aB; uniform float uPower, uFlowBright, uTrail; varying float vB;
    void main(){ vB = aB * uPower * uFlowBright * uTrail; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying float vB; void main(){ gl_FragColor = vec4(vec3(.55, .95, 2.2) * vB, 0.); }`,
};

export class FlowDust {
  constructor(barrier, hits) {
    const N = MAX_FLOW, rnd = this.rnd = mulberry32(57);
    this.barrier = barrier; this.hits = hits;
    this.tail = new Float32Array(N * TAIL * 3);   // per particle: TAIL past positions, newest first
    this.pos = new Float32Array(N * 3); this.life = new Float32Array(N); this.dur = new Float32Array(N);
    this.held = new Uint8Array(N); this.lean = [];
    this.vel = new Float32Array(N * 3);
    this.heat = new Float32Array(N);      // 0 cold .. 1 hot: heated by the core, it rises (Heat)   // each particle's own velocity: it lags behind the air (Inertia)
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { seed[i] = rnd(); this.lean.push(randomDir(rnd)); this.#spawn(i, null); this.life[i] = rnd(); }
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aHeat', new THREE.BufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { ...commonUniforms(), uFlowBright: { value: 1 }, uTrail: { value: 1 } };
    this.object = points(g, pointsMaterial(this.uniforms, FLOW_VERT));
    // the streaks: TAIL segments per particle
    this.tailT = 0;
    const sg = this.streakGeometry = new THREE.BufferGeometry();
    this.sPos = new Float32Array(N * TAIL * 2 * 3); this.sB = new Float32Array(N * TAIL * 2);
    sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('aB', new THREE.BufferAttribute(this.sB, 1).setUsage(THREE.DynamicDrawUsage));
    this.streaks = new THREE.LineSegments(sg, new THREE.ShaderMaterial({ uniforms: this.uniforms, ...STREAK, ...ADDITIVE, depthWrite: false, transparent: true }));
    this.streaks.frustumCulled = false;
  }

  // a new particle, where the stream starts in this mode
  #spawn(i, flow) {
    const rnd = this.rnd, d = randomDir(rnd);
    let r;
    const mode = flow ? flow.mode : 2, out = flow ? flow.sign > 0 : false;
    if (mode === 2) r = .3 + rnd() * 1.8;
    else r = out ? .08 + rnd() * .15 : 1.3 + rnd() * .9;
    this.pos[i * 3] = d.x * r; this.pos[i * 3 + 1] = d.y * r; this.pos[i * 3 + 2] = d.z * r;
    this.life[i] = 0; this.dur[i] = 2.5 + rnd() * 5; this.held[i] = 0;
    if (this.vel) { this.vel[i * 3] = this.vel[i * 3 + 1] = this.vel[i * 3 + 2] = 0; this.heat[i] = 0; }
    const T = this.tail, o = i * TAIL * 3;
    for (let k = 0; k < TAIL; k++) { T[o + k * 3] = d.x * r; T[o + k * 3 + 1] = d.y * r; T[o + k * 3 + 2] = d.z * r; }
  }

  update({ dt, live, tempo, flow }) {
    const n = Math.min(MAX_FLOW, Math.round(live.flowAmount));
    this.geometry.setDrawRange(0, n);
    this.uniforms.uFlowBright.value = live.flowBright;
    this.uniforms.uTrail.value = live.flowTrail ?? 1;
    this.streakGeometry.setDrawRange(0, n * TAIL * 2);
    if (!n) return;
    this.tailT += dt;
    const shift = this.tailT >= TAIL_STEP; if (shift) this.tailT %= TAIL_STEP;
    const B = this.barrier, P = this.pos, k = dt * live.flowSpeed * tempo, slide = dt * .5, Vl = this.vel;
    // Inertia 0: they follow the air exactly; 1: heavy, they take about a second to catch up and swing wide on bends
    const H = this.heat, heatK = live.flowHeat, cool = Math.exp(-dt * .8), bounce = Math.min(1, live.flowBounce);
    const catchUp = 1 - Math.exp(-dt * live.flowSpeed * tempo * (1.2 + 40 * (1 - Math.min(1, live.flowInertia)) ** 2));
    for (let i = 0; i < n; i++) {
      this.life[i] += dt / this.dur[i];
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const r = Math.hypot(x, y, z);
      if (this.life[i] >= 1 || r > 2.6 || (r < .07 && flow.mode !== 2) || (flow.mode === 1 && r > 2.2)) { this.#spawn(i, flow); continue; }
      if (flow.mode === 2 && r < .06) {   // through the core: out of the other side
        x += flow.ax * .15; y += flow.ay * .15; z += flow.az * .15;
      }
      flow.vel(x, y, z);
      const l = this.lean[i];
      const v = i * 3;
      // heat: soaked up near the core, lost slowly; hot dust rises, cold dust sinks a little
      let lift = 0;
      if (heatK > 0) { H[i] = H[i] * cool + (r < .5 ? dt * 3 * (1 - r * 2) : 0); if (H[i] > 1) H[i] = 1; lift = heatK * (H[i] - .15) * .9; }
      else H[i] = 0;
      Vl[v] += (flow.vx - Vl[v]) * catchUp; Vl[v + 1] += (flow.vy + lift - Vl[v + 1]) * catchUp; Vl[v + 2] += (flow.vz - Vl[v + 2]) * catchUp;
      const held = B.constrain(x, y, z, x + Vl[v] * k, y + Vl[v + 1] * k, z + Vl[v + 2] * k, slide, l.x, l.y, l.z);
      this.held[i] = held ? 1 : 0;
      if (held) {
        if (bounce > 0) {   // bounce off the plate: the part going into it turns round (Bounce), the rest drags on the face
          const nx = x / (r || 1), ny = y / (r || 1), nz = z / (r || 1), vr = Vl[v] * nx + Vl[v + 1] * ny + Vl[v + 2] * nz;
          if (B.struckOutside ? vr < 0 : vr > 0) {
            const kr = (1 + bounce) * vr;
            Vl[v] = (Vl[v] - kr * nx) * .85; Vl[v + 1] = (Vl[v + 1] - kr * ny) * .85; Vl[v + 2] = (Vl[v + 2] - kr * nz) * .85;
            if (Math.abs(vr) > .4) this.hits.add(B.ox, B.oy, B.oz, B.plate, B.rx, B.ry, B.rz, Math.abs(vr) * .5, live, .25);
          }
        } else { Vl[v] *= .6; Vl[v + 1] *= .6; Vl[v + 2] *= .6; }   // a plate in the way soaks up some speed
      }
      P[i * 3] = B.x; P[i * 3 + 1] = B.y; P[i * 3 + 2] = B.z;
      if (Math.abs(B.x - x) + Math.abs(B.y - y) + Math.abs(B.z - z) > .5) {   // jumped (through the core): no streak across
        const T = this.tail, o = i * TAIL * 3;
        for (let q = 0; q < TAIL; q++) { T[o + q * 3] = B.x; T[o + q * 3 + 1] = B.y; T[o + q * 3 + 2] = B.z; }
      }
    }
    this.#streaks(n, shift);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aLife.needsUpdate = true;
    this.geometry.attributes.aHeat.needsUpdate = true;
  }

  // lay down tail points and build the streak segments: brightest at the head, fading along the tail and with life
  #streaks(n, shift) {
    const P = this.pos, T = this.tail, S = this.sPos, SB = this.sB;
    for (let i = 0; i < n; i++) {
      const o = i * TAIL * 3, hx = P[i * 3], hy = P[i * 3 + 1], hz = P[i * 3 + 2];
      if (shift) { T.copyWithin(o + 3, o, o + (TAIL - 1) * 3); T[o] = hx; T[o + 1] = hy; T[o + 2] = hz; }
      const L = this.life[i], fade = Math.max(0, Math.sin(Math.min(1, L) * Math.PI)) * (.6 + .5 / (Math.hypot(hx, hy, hz) + .3));
      let px = hx, py = hy, pz = hz;
      for (let k = 0; k < TAIL; k++) {
        const s = (i * TAIL + k) * 6, qx = T[o + k * 3], qy = T[o + k * 3 + 1], qz = T[o + k * 3 + 2];
        S[s] = px; S[s + 1] = py; S[s + 2] = pz; S[s + 3] = qx; S[s + 4] = qy; S[s + 5] = qz;
        const b = (i * TAIL + k) * 2;
        SB[b] = fade * (1 - k / TAIL) * .5; SB[b + 1] = fade * (1 - (k + 1) / TAIL) * .5;
        px = qx; py = qy; pz = qz;
      }
    }
    this.streakGeometry.attributes.position.needsUpdate = true;
    this.streakGeometry.attributes.aB.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- hits
// A hit is a small spark lying on the plate's face, not a camera-facing dot: the sprite is unprojected onto the shell's
// tangent plane (so it foreshortens to an ellipse towards the rim): a hot pinpoint and a soft glow that fade out.
const HIT_VERT = `
  attribute float aAge, aE, aS;
  uniform float uPower, uSize, uPx, uDist, uHitGlow, uHitSize;
  varying float vAge, vE, vSeed, vRad;
  varying vec3 vP, vE1, vE2; varying vec2 vS1, vS2;
  void main(){
    float a = clamp(aAge, 0., 1.), live = 1. - step(1., aAge);
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    // the ripple's reach, in orb units, and the sprite that holds it
    mat3 R = mat3(modelViewMatrix); float sc = length(R[0]);
    vRad = .16 * aS * uHitSize * uSize;
    gl_PointSize = 2. * vRad * sc * projectionMatrix[1][1] * 410. * uPx / -mv.z * live;
    // a frame on the face: e1 lies flat to the screen, e2 runs into it
    vec3 n = normalize(R * normalize(position));
    vec3 e1 = cross(n, vec3(0., 0., 1.));
    e1 = length(e1) > 1e-3 ? normalize(e1) : vec3(1., 0., 0.);
    vec3 e2 = cross(n, e1);
    vS1 = e1.xy; vS2 = e2.xy / max(length(e2.xy), 1e-4) * max(length(e2.xy), .22);
    mat3 Ri = transpose(R) / (sc * sc);
    vE1 = Ri * e1; vE2 = Ri * e2; vP = position;
    vAge = a;
    // only the half of the shell facing us: the plates don't hide what is behind them, so a hit on the far side
    // would shine through the orb
    vE = aE * live * uHitGlow * uPower * smoothstep(0., .25, n.z);
    vSeed = fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  }`;

// Drawn only where a plate is: each pixel of the ripple is taken back onto the shell and tested against the plates'
// shapes, so it stops at the seams and never spills into the gaps or the air.
const HIT_FRAG = `
  uniform float uWarm, uLightMul;
  uniform float uSolid;
  ${MARGIN_GLSL}
  varying float vAge, vE, vSeed, vRad;
  varying vec3 vP, vE1, vE2; varying vec2 vS1, vS2;
  float onPlate(vec3 p){
    float cov = 0.;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      vec3 q = normalize((plateIn(i) * vec4(p, 1.)).xyz);
      if (dot(q, plateC(i)) < .45) continue;
      cov = max(cov, smoothstep(.004, .03, plateMargin(q, i)));
    }
    return cov;
  }
  void main(){
    if (vE <= 0.) discard;
    vec2 c = (gl_PointCoord * 2. - 1.) * vec2(1., -1.);
    // the screen offset back onto the face: c = s * S1 + t * S2
    float det = vS1.x * vS2.y - vS1.y * vS2.x;
    vec2 q = vec2(c.x * vS2.y - c.y * vS2.x, vS1.x * c.y - vS1.y * c.x) / det;
    float d = length(q);
    if (d > 1.) discard;
    float cov = onPlate(vP + vRad * (q.x * vE1 + q.y * vE2));
    if (cov <= 0.) discard;
    // a small spark that fades: a hot pinpoint and a soft glow round it, no ring
    float a = vAge;
    float glow = exp(-d * d * 14.) * pow(1. - a, 2.) * .6;
    float spark = exp(-d * d * 120.) * pow(1. - a, 3.) * 2.2;
    vec3 tint = mix(vec3(.55, 1., 2.4), vec3(2.4, 1.2, .45), uWarm);
    vec3 col = tint * glow + mix(tint, vec3(2.), .5) * spark;
    gl_FragColor = vec4(col * vE * cov * uLightMul * .9, 0.);
  }`;

const MAX_HITS = 96;

export class Hits {
  #next = 0;
  #budget = 0;
  constructor(barrier) {
    this.barrier = barrier;
    this.plate = new Int16Array(MAX_HITS).fill(-1); this.rest = new Float32Array(MAX_HITS * 3);   // where on which plate
    this.pos = new Float32Array(MAX_HITS * 3); this.age = new Float32Array(MAX_HITS).fill(9); this.e = new Float32Array(MAX_HITS); this.s = new Float32Array(MAX_HITS).fill(1);
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aE', new THREE.BufferAttribute(this.e, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { ...commonUniforms(), ...barrier.uniformsFor(null), uHitGlow: { value: 1 }, uHitSize: { value: 1 }, uWarm: { value: 0 } };
    this.object = points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: HIT_VERT, fragmentShader: HIT_FRAG,
      ...ADDITIVE, depthTest: true, depthWrite: false, transparent: true,
    }));
    this.recent = 0;   // how many fresh hits there are
  }

  /** A particle struck a plate at (x, y, z) this hard (0 .. 1.5). Not every hit flashes: Hit chance. */
  add(x, y, z, plate, rx, ry, rz, e, live, size = 1) {
    if (live.hitGlow <= 0 || this.#budget < 1 || Math.random() > live.hitChance) return;
    this.#budget--;
    const i = this.#next; this.#next = (i + 1) % MAX_HITS;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.plate[i] = plate; this.rest[i * 3] = rx; this.rest[i * 3 + 1] = ry; this.rest[i * 3 + 2] = rz;
    this.s[i] = size;
    this.age[i] = 0; this.e[i] = .35 + .65 * Math.min(1, e);
  }

  /**
   * A swirl head or ribbon that a plate is holding back (just after barrier.follow() returned `held` for p): while
   * it slides across the face it leaves a trail of small hits behind it, a few a second.
   */
  touch(p, held, dt, live) {
    if (!held) { p.hitT = 0; return; }
    p.hitT = (p.hitT || 0) - dt;
    if (p.hitT > 0) return;
    p.hitT = .06 + Math.random() * .1;
    const B = this.barrier;
    this.add(B.ox, B.oy, B.oz, B.plate, B.rx, B.ry, B.rz, .6 + Math.random() * .5, live, .3 + Math.random() * .15);
  }

  /** The freshest hit younger than maxAge, as [x, y, z], or null. */
  pick(maxAge) {
    let best = -1, bestAge = maxAge;
    for (let i = 0; i < MAX_HITS; i++) if (this.age[i] < bestAge && Math.random() < .6) { best = i; bestAge = this.age[i]; }
    return best < 0 ? null : [this.pos[best * 3], this.pos[best * 3 + 1], this.pos[best * 3 + 2]];
  }

  /** The nearest live hit to p within reach (not p itself), or null. */
  near(p, reach) {
    let best = null, bd = reach * reach;
    for (let i = 0; i < MAX_HITS; i++) {
      if (this.age[i] >= .8) continue;
      const d = (this.pos[i * 3] - p[0]) ** 2 + (this.pos[i * 3 + 1] - p[1]) ** 2 + (this.pos[i * 3 + 2] - p[2]) ** 2;
      if (d > .01 && d < bd) { bd = d; best = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
    }
    return best;
  }

  update({ dt, live }, tune) {
    this.#budget = Math.min(this.#budget + dt * 60 * live.hitChance, 8);   // at most ~60 flashes a second
    const step = dt / Math.max(live.hitLife, .05);
    let recent = 0;
    const B = this.barrier;
    for (let i = 0; i < MAX_HITS; i++) {
      if (this.age[i] >= 1) continue;
      this.age[i] += step; if (this.age[i] < .4) recent += this.e[i];
      // ride along with the plate it lies on, as the shell turns, swings open and lifts off
      const k = this.plate[i];
      if (k < 0 || k >= B.count) continue;
      const o = B.toOrb[k], x = this.rest[i * 3], y = this.rest[i * 3 + 1], z = this.rest[i * 3 + 2];
      this.pos[i * 3] = o[0] * x + o[4] * y + o[8] * z + o[12];
      this.pos[i * 3 + 1] = o[1] * x + o[5] * y + o[9] * z + o[13];
      this.pos[i * 3 + 2] = o[2] * x + o[6] * y + o[10] * z + o[14];
    }
    this.recent = recent;
    const u = this.uniforms;
    u.uHitGlow.value = live.hitGlow; u.uHitSize.value = live.hitSize; u.uWarm.value = +tune.hitColor;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aAge.needsUpdate = true;
    this.geometry.attributes.aE.needsUpdate = true;
    this.geometry.attributes.aS.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- arcs
export const ARC_TARGETS = [[0, 'Hit to hit, over the shell'], [1, 'Out into the air'], [2, 'From the core to the shell'], [3, 'All of these']];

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
    vCol = uArcCol * aB * uPower * .5;
  }`;

const ARC_LINE = {
  vertexShader: `attribute float aB; varying float vB; void main(){ vB = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform vec3 uArcCol; uniform float uPower; varying float vB; void main(){ gl_FragColor = vec4(uArcCol * vB * uPower * 1.4, 0.); }`,
};

const V = THREE.Vector3;

export class Arcs {
  /** How hard the arcs burn this frame (for the flicker). */
  zap = 0;
  #wait = 0;

  constructor(hits) {
    this.hits = hits;
    this.arcs = [];
    const segs = MAX_ARCS * MAX_PTS;
    this.linePos = new Float32Array(segs * 2 * 3); this.lineB = new Float32Array(segs * 2);
    this.dotPos = new Float32Array(segs * DOTS_PER_SEG * 3); this.dotB = new Float32Array(segs * DOTS_PER_SEG);
    this.uniforms = { ...commonUniforms(), uArcCol: { value: new V(1, 1.3, 2.4) }, uArcWidth: { value: 1 } };
    const lg = this.lineGeometry = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('aB', new THREE.BufferAttribute(this.lineB, 1).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ uniforms: this.uniforms, ...ARC_LINE, ...ADDITIVE, depthWrite: false, transparent: true }));
    this.lines.frustumCulled = false;
    const dg = this.dotGeometry = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aB', new THREE.BufferAttribute(this.dotB, 1).setUsage(THREE.DynamicDrawUsage));
    this.dots = points(dg, pointsMaterial(this.uniforms, ARC_DOT_VERT));
    this.objects = [this.lines, this.dots];
  }

  // a jagged path from a to b (arrays), bulging out from the centre by `bulge`: midpoint displacement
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

  #spawn(live, tune) {
    const H = this.hits, len = live.arcLength;
    let kind = +tune.arcTarget;
    if (kind === 3) kind = Math.floor(Math.random() * 3);
    const shellPt = () => { const d = randomDir(Math.random); return [d.x * 1.04, d.y * 1.04, d.z * 1.04]; };
    let a = H.pick(.5) || shellPt(), b, bulge = 0;
    if (kind === 0) {
      b = H.near(a, .4 + len * 1.2);
      if (!b) {   // no hit near: a point on the shell some way off
        const t = randomDir(Math.random), s = .3 + len * .9;
        b = [a[0] + t.x * s, a[1] + t.y * s, a[2] + t.z * s]; const r = Math.hypot(...b); b = b.map(v => v / r * 1.04);
      }
      bulge = .06 + .1 * len;
    } else if (kind === 1) {
      const r = Math.hypot(...a), out = 1 + (.25 + len * 1.3) / r, t = randomDir(Math.random), s = .25 * len;
      b = [a[0] * out + t.x * s, a[1] * out + t.y * s, a[2] * out + t.z * s];
    } else {
      b = a; const d = randomDir(Math.random); a = [d.x * .06, d.y * .06, d.z * .06];
    }
    const pts = this.#bolt(a, b, live.arcJitter, bulge);
    const branches = [];
    if (Math.random() < live.arcBranch) for (let n = 0; n < 1 + Math.floor(live.arcBranch * 2.5); n++) {
      const i = 2 + Math.floor(Math.random() * (pts.length - 4)), p = pts[i], t = randomDir(Math.random), s = .1 + .25 * len;
      branches.push({ i, end: [p[0] + t.x * s, p[1] + t.y * s, p[2] + t.z * s] });
    }
    this.arcs.push({ a, b, bulge, pts, branches, age: 0, dur: .12 + Math.random() * .25 * (.5 + len), on: 1 });
  }

  update({ dt, live }, tune) {
    const H = this.hits;
    // how many to start: Arc rate per second, more with fresh hits and with more bloom
    const rate = live.arcRate * (.35 + .65 * Math.min(1, H.recent / 4)) * (.3 + .7 * Math.min(2, live.bloom));
    this.#wait -= dt * rate;
    while (this.#wait <= 0 && rate > 0) { if (this.arcs.length < MAX_ARCS) this.#spawn(live, tune); this.#wait += -Math.log(1 - Math.random() * .98) ; }
    if (rate <= 0) this.#wait = Math.max(this.#wait, 0);

    const col = +tune.arcColor ? [2.4, 1.4, .55] : [1, 1.35, 2.6];
    this.uniforms.uArcCol.value.set(...col).multiplyScalar(live.arcBright);
    this.uniforms.uArcWidth.value = live.arcWidth;

    let li = 0, di = 0, zap = 0;
    const L = this.linePos, LB = this.lineB, D = this.dotPos, DB = this.dotB;
    const seg = (p, q, b) => {
      if (li >= MAX_ARCS * MAX_PTS) return;
      L.set(p, li * 6); L.set(q, li * 6 + 3); LB[li * 2] = LB[li * 2 + 1] = b; li++;
      for (let k = 0; k < DOTS_PER_SEG; k++) {
        const t = (k + Math.random()) / DOTS_PER_SEG;
        D[di * 3] = p[0] + (q[0] - p[0]) * t; D[di * 3 + 1] = p[1] + (q[1] - p[1]) * t; D[di * 3 + 2] = p[2] + (q[2] - p[2]) * t;
        DB[di] = b; di++;
      }
    };
    for (let n = this.arcs.length - 1; n >= 0; n--) {
      const arc = this.arcs[n];
      arc.age += dt / arc.dur;
      if (arc.age >= 1) { this.arcs.splice(n, 1); continue; }
      // it strobes, and crackles into a new shape every few frames
      arc.on = Math.random() < .78 ? 1 : .15;
      if (Math.random() < .45) {
        arc.pts = this.#bolt(arc.a, arc.b, live.arcJitter, arc.bulge);
        for (const br of arc.branches) br.i = Math.min(br.i, arc.pts.length - 3);
      }
      const b = arc.on * (.6 + .4 * Math.random()) * Math.sqrt(1 - arc.age);
      zap += b;
      for (let i = 1; i < arc.pts.length; i++) seg(arc.pts[i - 1], arc.pts[i], b);
      for (const br of arc.branches) {
        const bp = this.#bolt(arc.pts[br.i], br.end, live.arcJitter * 1.2, 0, 3);
        for (let i = 1; i < bp.length; i++) seg(bp[i - 1], bp[i], b * .55 * (1 - i / bp.length));
      }
    }
    this.zap = zap;
    LB.fill(0, li * 2); DB.fill(0, di);
    this.lineGeometry.setDrawRange(0, li * 2); this.dotGeometry.setDrawRange(0, di);
    for (const g of [this.lineGeometry, this.dotGeometry]) { g.attributes.position.needsUpdate = true; g.attributes.aB.needsUpdate = true; }
  }
}
