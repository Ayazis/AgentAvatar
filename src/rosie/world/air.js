// The air: one velocity field round the core that everything moving lives in. The flow dust rides it fully; the
// sparks, swirls, swirl dust, halo dust and wisps follow it as much as their Flow sliders say; and the shockwaves of
// bursts and taps push every particle (and, through the shell, every plate) as they pass.
//
//  - flow: In (the core sucks), Out (it blows), Dipole (in at one pole, out at the other, looping round outside like
//    a magnet's field lines) or Breathe (the breath sets the way). A twist about the axis makes it spiral.
//  - turbulence (a cheap curl field), the air the turning shell drags round, and the pointer stirring it
//  - shockwaves: pressure rings running out from the core at 2.8 units a second
//
// The field is written twice, in JavaScript (vel, for the few things moved on the CPU: the wisps' heads) and in GLSL
// (AIR_GLSL, for the particle simulation); the uniforms carry the same numbers to both. checks.html compares them.
import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const MAX_WAVES = 4;

export class Air {
  /** The flow at the last vel() call, and its shock part on its own. */
  vx = 0; vy = 0; vz = 0; sx = 0; sy = 0; sz = 0;
  /** Shockwaves now: { r, a } (radius, strength). */
  waves = [];

  constructor() {
    this.uniforms = {
      uAirMode: { value: 2 }, uAirAxis: { value: new THREE.Vector3(0, 1, 0) }, uAirStrength: { value: 0 }, uAirSign: { value: 1 },
      uAirTwist: { value: 0 }, uAirTurb: { value: 0 }, uAirTime: { value: 0 }, uAirDrag: { value: 0 }, uAirSpinAx: { value: new THREE.Vector3(0, 1, 0) },
      uWaves: { value: Array.from({ length: MAX_WAVES }, () => new THREE.Vector2(0, 0)) },
      uStirOn: { value: 0 }, uStirO: { value: new THREE.Vector3() }, uStirD: { value: new THREE.Vector3(0, 0, -1) }, uStirV: { value: new THREE.Vector3() }, uStirK: { value: 0 },
    };
    this.stir = { on: false, o: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1), v: new THREE.Vector3() };
  }

  /** A pressure ring from the core, this strong (about 1). */
  shock(a) { if (a > 0) { this.waves.push({ r: .1, a }); if (this.waves.length > MAX_WAVES) this.waves.shift(); } }

  /**
   * Set up the field for this frame.
   * @param F        the frame (see brain.js)
   * @param spinAx   the shell's turning axis, in the orb's frame
   * @param spinRate how fast the shell turns (radians a second), for the air it drags round
   */
  update(F, spinAx, spinRate) {
    const { v, b, t, dt, drivers } = F;
    for (const a of F.shocks) this.shock(a);
    this.mode = +b.flowMode;
    const axis = +b.flowAxis;
    let x = 0, y = 1, z = 0;
    if (axis === 1) { y = 0; z = 1; } else if (axis === 2) { x = 1; y = 0; }
    else if (axis === 3) { x = Math.sin(t * .071) * .8; y = Math.cos(t * .053); z = Math.sin(t * .043 + 1) * .7; }
    const l = Math.hypot(x, y, z); this.ax = x / l; this.ay = y / l; this.az = z / l;
    const depth = Math.max(v.breathDepth, .01);
    this.sign = this.mode === 0 ? -1 : this.mode === 1 ? 1 : this.mode === 3 ? -Math.max(-1, Math.min(1, drivers.breath / depth)) : 1;
    this.strength = v.flowStrength;                                 // the breath, taps and bursts are in it (see resolve)
    if (this.mode === 3) this.strength *= .25 + .75 * Math.abs(this.sign);
    this.twist = v.flowSwirl;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.r += 2.8 * dt; w.a *= Math.exp(-dt * 1.2);
      if (w.r > 3.2 || w.a < .01) this.waves.splice(i, 1);
    }
    this.turb = v.flowTurb; this.time = t;
    this.dragRate = v.shellDrag * spinRate * 1.5;
    this.spinAx = spinAx;
    this.stirK = v.flowStir;

    const u = this.uniforms;
    u.uAirMode.value = this.mode; u.uAirAxis.value.set(this.ax, this.ay, this.az); u.uAirStrength.value = this.strength;
    u.uAirSign.value = this.sign; u.uAirTwist.value = this.twist; u.uAirTurb.value = this.turb; u.uAirTime.value = t;
    u.uAirDrag.value = this.dragRate; u.uAirSpinAx.value.copy(spinAx);
    u.uWaves.value.forEach((w, i) => { const s = this.waves[i]; w.set(s ? s.r : 0, s ? s.a : 0); });
    const s = this.stir;
    u.uStirOn.value = s.on ? 1 : 0; u.uStirO.value.copy(s.o); u.uStirD.value.copy(s.d); u.uStirV.value.copy(s.v); u.uStirK.value = this.stirK;
  }

  /** The air at (x, y, z): the flow in vx, vy, vz, and the shockwaves' push on their own in sx, sy, sz. */
  vel(x, y, z) {
    const r = Math.hypot(x, y, z) || 1e-4, nx = x / r, ny = y / r, nz = z / r;
    const { ax, ay, az } = this;
    let dx, dy, dz;
    if (this.mode === 2) {
      const c = ax * nx + ay * ny + az * nz, w = smooth(.25, 1.1, r);
      dx = ax + ((3 * c * nx - ax) - ax) * w; dy = ay + ((3 * c * ny - ay) - ay) * w; dz = az + ((3 * c * nz - az) - az) * w;
      const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    } else { dx = nx * this.sign; dy = ny * this.sign; dz = nz * this.sign; }
    const speed = this.strength * (.3 + .45 / (r + .3)) * (1 - smooth(2.2, 3, r));
    const tw = this.twist * this.strength * .9 / (r + .35);
    let vx = dx * speed + (ay * nz - az * ny) * tw, vy = dy * speed + (az * nx - ax * nz) * tw, vz = dz * speed + (ax * ny - ay * nx) * tw;
    if (this.turb > 0) {
      const T = this.time, a = this.turb * (.25 + .35 / (r + .4));
      let k = 2.3, cx = 0, cy = 0, cz = 0;
      for (let o = 0; o < 2; o++, k *= 2.1) {
        const s = o ? .6 : 1, ta = T * (o ? .9 : .5);
        cx += s * (Math.cos(k * z + ta) - Math.cos(k * y + ta * 1.3));
        cy += s * (Math.cos(k * x + ta * 1.1) - Math.cos(k * z + ta * .7));
        cz += s * (Math.cos(k * y + ta * .8) - Math.cos(k * x + ta * 1.2));
      }
      vx += cx * a; vy += cy * a; vz += cz * a;
    }
    if (this.dragRate) {
      const d = (r - 1) / .35, f = this.dragRate * Math.exp(-d * d), s = this.spinAx;
      vx += (s.y * z - s.z * y) * f; vy += (s.z * x - s.x * z) * f; vz += (s.x * y - s.y * x) * f;
    }
    const s = this.stir;
    if (s.on && this.stirK > 0) {
      const ox = x - s.o.x, oy = y - s.o.y, oz = z - s.o.z, along = ox * s.d.x + oy * s.d.y + oz * s.d.z;
      const qx = ox - s.d.x * along, qy = oy - s.d.y * along, qz = oz - s.d.z * along;
      const f = this.stirK * Math.exp(-(qx * qx + qy * qy + qz * qz) / .12);
      vx += s.v.x * f; vy += s.v.y * f; vz += s.v.z * f;
    }
    let p = 0;
    for (const w of this.waves) { const d = (r - w.r) / .3; p += w.a * 3.5 * Math.exp(-d * d); }
    this.sx = nx * p; this.sy = ny * p; this.sz = nz * p;
    this.vx = vx; this.vy = vy; this.vz = vz;
  }
}

/** GLSL: airFlow(p) and airShock(p), the same as Air.vel, with Air.uniforms. */
export const AIR_GLSL = `
  uniform int uAirMode;
  uniform vec3 uAirAxis, uAirSpinAx, uStirO, uStirD, uStirV;
  uniform float uAirStrength, uAirSign, uAirTwist, uAirTurb, uAirTime, uAirDrag, uStirOn, uStirK;
  uniform vec2 uWaves[${MAX_WAVES}];
  vec3 airFlow(vec3 p){
    float r = max(length(p), 1e-4); vec3 n = p / r, A = uAirAxis, d;
    if (uAirMode == 2) {
      float c = dot(A, n), w = smoothstep(.25, 1.1, r);
      d = A + ((3. * c * n - A) - A) * w;
      d /= max(length(d), 1e-4);
    } else d = n * uAirSign;
    float speed = uAirStrength * (.3 + .45 / (r + .3)) * (1. - smoothstep(2.2, 3., r));
    float tw = uAirTwist * uAirStrength * .9 / (r + .35);
    vec3 v = d * speed + cross(A, n) * tw;
    if (uAirTurb > 0.) {
      float T = uAirTime, a = uAirTurb * (.25 + .35 / (r + .4)), k = 2.3;
      vec3 c = vec3(0.);
      for (int o = 0; o < 2; o++) {
        float s = o == 1 ? .6 : 1., ta = T * (o == 1 ? .9 : .5);
        c += s * vec3(cos(k * p.z + ta) - cos(k * p.y + ta * 1.3), cos(k * p.x + ta * 1.1) - cos(k * p.z + ta * .7), cos(k * p.y + ta * .8) - cos(k * p.x + ta * 1.2));
        k *= 2.1;
      }
      v += c * a;
    }
    if (uAirDrag != 0.) { float q = (r - 1.) / .35; v += cross(uAirSpinAx, p) * uAirDrag * exp(-q * q); }
    if (uStirOn > .5 && uStirK > 0.) {
      vec3 o = p - uStirO; vec3 q = o - uStirD * dot(o, uStirD);
      v += uStirV * uStirK * exp(-dot(q, q) / .12);
    }
    return v;
  }
  vec3 airShock(vec3 p){
    float r = max(length(p), 1e-4), s = 0.;
    for (int i = 0; i < ${MAX_WAVES}; i++) { float d = (r - uWaves[i].x) / .3; s += uWaves[i].y * 3.5 * exp(-d * d); }
    return p / r * s;
  }`;
