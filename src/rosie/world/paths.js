// The paths the swirls (ribbons) and the swirl dust follow, and the per-swirl state that decides which are out:
// computed once a frame on the CPU for the ten swirls (cheap), and handed to the GPU as uniforms. RIBBON_GLSL has the
// path itself, used by the simulation (where each particle is) and by the drawing (its trail behind it).
import { MAX_RIBBONS } from '../brain/schema.js';
import { mulberry32 } from './random.js';

export const RIB_PER = 8192;       // particles a swirl can have (Amount 4000 x Amount share 2)
export const DUST_MAX = 5120;
const TAU = 6.2832;
const ORB_R = .24;                 // v1's picture units: 1 unit of the swirl paths is this much of the stage height
export const GROW = 1.6;           // seconds for a particle to travel out from the core to its place
const RAMP = 1.3;                  // radians of orbit a swirl coming in (or going) runs between the core and its orbit
const TRAVEL = 1.8;                // extra radians a second a swirl runs while it comes in or goes
const smooth01 = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// col: two palette entries (see PALETTE_GLSL), the first for 60 % of the particles
const BANDS = [
  { tx: 1.15, tz: .35, speed: .5, phase: 0, head: 0, col: [0, 4] },
  { tx: 1.9, tz: -.6, speed: -.38, phase: 2.1, head: 2, col: [5, 1] },
  { tx: .55, tz: 1.3, speed: .32, phase: 4.2, head: 4, col: [6, 2] },
];
{
  const R = mulberry32(23), COLS = [[0, 4], [5, 1], [6, 2], [3, 6], [4, 0], [1, 5], [2, 4]];
  for (let i = BANDS.length; i < MAX_RIBBONS; i++) BANDS.push({
    tx: R() * TAU, tz: (R() - .5) * 2.6, speed: (.3 + R() * .22) * (i % 2 ? -1 : 1), phase: R() * TAU, head: R() * TAU, col: COLS[(i - 3) % COLS.length],
  });
}
const SPREAD = [.15, .85, .5, .3, .7, .05, .95, .4, .6, .2];
// Swirls and swirl dust follow their own sliders only: Mood > Brightness dims them (as it dims everything) but
// doesn't switch them off or slow them down.
const ribA = v => .85 * v.ribBright;

export class Paths {
  yaw = 0; dustClock = 0;
  bands = BANDS.map(b => ({ ...b }));
  /** Uniforms for RIBBON_GLSL: per swirl, packed in vec4s. */
  uniforms = {
    // per swirl, flat (vec4 arrays): A head, width, orbit scale S, trail spacing; B cos / sin of its tilts (x, z);
    // C bornAt, diedAt, phase, direction; D brightness, visible, share of particles, shown; E its two colours
    uBandA: { value: new Float32Array(MAX_RIBBONS * 4) }, uBandB: { value: new Float32Array(MAX_RIBBONS * 4) },
    uBandC: { value: new Float32Array(MAX_RIBBONS * 4) }, uBandD: { value: new Float32Array(MAX_RIBBONS * 4) },
    uBandE: { value: new Float32Array(MAX_RIBBONS * 4) },
    uPathT: { value: 0 }, uYaw: { value: [1, 0] }, uSwirlOut: { value: 0 }, uSwirlWiden: { value: 1 },
    uDustClock: { value: 0 }, uDustOut: { value: 1 }, uDustFrac: { value: 0 }, uDustSpeed: { value: 1 }, uDustOrbit: { value: 0 }, uAlive: { value: 1 },
  };

  /** Advance the swirls and the dust for this frame. Returns how many particles each swirl uses (for the simulation). */
  update(F) {
    const { dt, t, v, target, tempo, mod } = F;
    const T = target;
    this.yaw += dt * .22 * v.ribSpeed * tempo;
    const pace = 1;
    const A = ribA(v), used = [];
    const u = this.uniforms;
    this.bands.forEach((rb, i) => {
      const f = Math.min(1, Math.max(0, SPREAD[i] + .25 * Math.sin(t * .05 + rb.phase * 1.7)));
      const m = k => v[`rib${i + 1}${k}`] ?? 1;
      const wMin = v.ribWidthMin * m('WidthMin'), wMax = v.ribWidthMax * m('WidthMax');
      const oMin = v.ribOrbitMin * m('OrbitMin'), oMax = v.ribOrbitMax * m('OrbitMax');
      const width = wMin + (wMax - wMin) * f, S = .19 * (oMin + (oMax - oMin) * (1 - f));
      const spd = v.ribSpeed * m('Speed'), dir = Math.sign(rb.speed);
      rb.head += dt * rb.speed * (1 + .3 * Math.sin(t * .37 + rb.phase)) * spd * pace * tempo;
      if (rb.diedAt != null) rb.head += dt * dir * TRAVEL;
      else if (rb.bornAt != null) rb.head += dt * dir * TRAVEL * (1 - Math.min(1, dir * (rb.head - rb.bornAt) / (RAMP + TAU * .75))) ** 1.5;
      const ax = rb.tx + .16 * Math.sin(t * .13 + rb.phase), az = rb.tz + .22 * Math.sin(t * .11 + rb.phase * 1.3);
      // whether it should be out: read from the preset it is heading for, so it starts going at once
      const mt = k => T[`rib${i + 1}${k}`] ?? 1;
      const want = ribA(T) > .002 && T.ribCount - i > 0 && mt('Bright') > 0 && mt('Amount') > 0 && F.groupOn.ribbons !== false;
      if (rb.shown === undefined) rb.shown = want;
      if (want && (!rb.shown || rb.diedAt != null)) { if (!rb.shown) rb.bornAt = rb.head; rb.diedAt = null; rb.shown = true; }
      else if (!want && rb.shown && rb.diedAt == null) {
        rb.diedAt = rb.head;
        rb.frozen = { rA: A * m('Bright'), vis: Math.min(1, Math.max(0, v.ribCount - i)), frac: v.ribAmount / RIB_PER * m('Amount') };
      }
      if (rb.bornAt != null && dir * (rb.head - rb.bornAt) > RAMP + TAU * .75) rb.bornAt = null;
      if (rb.diedAt != null && dir * (rb.head - rb.diedAt) > RAMP + TAU * .75) { rb.diedAt = null; rb.shown = false; }
      const F2 = rb.diedAt != null ? rb.frozen : null;
      const rA = F2 ? F2.rA : A * m('Bright'), vis = F2 ? F2.vis : Math.min(1, Math.max(0, v.ribCount - i));
      const frac = Math.min(1, F2 ? F2.frac : v.ribAmount / RIB_PER * m('Amount'));
      const on = rb.shown && vis > 0 && rA > 0;
      used.push(on ? Math.ceil(frac * RIB_PER) : 0);
      u.uBandA.value.set([rb.head, width * mod.swirlWiden, S, spd], i * 4);
      u.uBandB.value.set([Math.cos(ax), Math.sin(ax), Math.cos(az), Math.sin(az)], i * 4);
      u.uBandC.value.set([rb.bornAt ?? -1e4, rb.diedAt ?? -1e4, rb.phase, dir], i * 4);
      u.uBandD.value.set([rA, vis, frac, on ? 1 : 0], i * 4);
      u.uBandE.value.set([rb.col[0], rb.col[1], 0, 0], i * 4);
    });
    this.dustClock += dt * v.dustSpeed * tempo;
    u.uPathT.value = t; u.uYaw.value = [Math.cos(this.yaw * .45), Math.sin(this.yaw * .45)];
    u.uSwirlOut.value = mod.swirlOut; u.uSwirlWiden.value = mod.swirlWiden;
    u.uDustClock.value = this.dustClock; u.uDustOut.value = mod.dustOut; u.uDustSpeed.value = v.dustSpeed; u.uDustOrbit.value = Math.min(1, Math.max(0, v.dustOrbit ?? 0)); u.uAlive.value = 1;
    const dustOn = F.groupOn.dust !== false;
    const dustN = dustOn ? Math.min(DUST_MAX, Math.round(v.dustAmount)) : 0;
    u.uDustFrac.value = dustN / DUST_MAX;
    return { ribbons: used, dust: dustN };
  }
}

/** GLSL: the paths. ribbonPath(band, id, k) is particle id's place on its swirl, k trail steps behind; dustPath likewise. */
export const PATHS_GLSL = `
  #define MAX_RIBBONS ${MAX_RIBBONS}
  uniform vec4 uBandA[MAX_RIBBONS], uBandB[MAX_RIBBONS], uBandC[MAX_RIBBONS], uBandD[MAX_RIBBONS], uBandE[MAX_RIBBONS];
  uniform float uPathT, uSwirlOut, uSwirlWiden, uDustClock, uDustOut, uDustFrac, uDustSpeed, uDustOrbit, uAlive;
  uniform vec2 uYaw;
  const float TAU = 6.2832, ORB_R = ${ORB_R.toFixed(3)}, RAMP = ${RAMP.toFixed(3)};
  float smooth01(float x){ x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
  // the particle's own numbers (v1: s0, v, c, s, a, k, d)
  float ribS0(float id){ return hash(id, 1.) * TAU; }
  float ribV(float id){ return (hash(id, 2.) < .5 ? -1. : 1.) * pow(hash(id, 3.), .55); }
  // where on its orbit it is, behind the head: rel 0 (at the head) .. 1 (the end of the comet)
  float ribRel(int b, float id){
    vec4 A = uBandA[b]; float sPos = ribS0(id) + A.x * .85;
    float rel = mod(A.x - sPos, TAU) / TAU;
    return uBandC[b].w < 0. ? 1. - rel : rel;
  }
  // how far out of the core it is, 0 .. 1, coming in or going (a fixed spiral mouth on its orbit, head first)
  float ribOut(int b, float id){
    vec4 A = uBandA[b], C = uBandC[b]; float behind = ribRel(b, id) * TAU, dir = C.w;
    float e = C.x > -1e3 ? smooth01((dir * (A.x - C.x) - behind) / RAMP) : 1.;
    if (C.y > -1e3) e = min(e, 1. - smooth01((dir * (A.x - C.y) - behind) / RAMP));
    return e;
  }
  vec3 ribbonPath(int b, float id, float k, float breath){
    vec4 A = uBandA[b], B = uBandB[b], C = uBandC[b];
    float t = uPathT, ph = C.z, spd = A.w;
    float sk = ribS0(id) + A.x * .85 - k * C.w * .022 * (.4 + .6 * spd);
    float r = 1.55 + .14 * sin(3. * sk + t * .5 + ph) + .07 * sin(5. * sk - t * .35) + uSwirlOut;
    float cs = cos(sk), ss = sin(sk);
    float x = r * cs, y = r * ss;
    float z = .26 * sin(2. * sk + t * .4 + ph) + .07 * sin(5. * sk - t * 1.4 + ph);
    float width = 1.8 * A.y * (.11 + .07 * sin(sk * 2. + t * .7));
    float twa = sk * 1.2 + t * .55 + ph, ct = cos(twa) * width * ribV(id);
    x += cs * ct; y += ss * ct; z += sin(twa) * width * ribV(id);
    float y1 = y * B.x - z * B.y, z1 = y * B.y + z * B.x;
    float X = x * B.z - y1 * B.w, Y = x * B.w + y1 * B.z;
    float XX = X * uYaw.x + z1 * uYaw.y, ZZ = -X * uYaw.y + z1 * uYaw.x;
    // v1's picture units (y down, z behind) -> the orb's
    return vec3(XX, Y, -ZZ) * A.z / ORB_R;
  }
  vec3 dustPath(float id, float k){
    float r = .12 + pow(hash(id, 11.), .9) * .3;
    float incl = (hash(id, 12.) - .5) * 1.1 + (hash(id, 13.) < .5 ? .35 : -.35), node = hash(id, 14.) * TAU, ph = hash(id, 15.) * TAU;
    float sp = (.35 + hash(id, 16.) * .5) * (hash(id, 17.) < .15 ? -1. : 1.), lift = (hash(id, 18.) - .5) * .08;
    if (hash(id, 19.) < .3) r *= mix(1., .25 + .75 * (.5 + .5 * cos(uPathT * .45 + hash(id, 20.) * TAU)), uDustOrbit);
    r *= uDustOut;
    // Swirling (uDustOrbit) 0: each mote hangs where it is and only drifts a little; the air moves it (sim.js)
    float a = ph + (uDustClock * sp * (.09 / r) - k * sign(sp) * .035 * (.5 + .5 * uDustSpeed) * (.09 / r) * 6.) * uDustOrbit;
    float lx = cos(a) * r, lz = sin(a) * r;
    float ci = cos(incl), si = sin(incl), cn = cos(node + uPathT * .05 * uDustOrbit), sn = sin(node + uPathT * .05 * uDustOrbit);
    float y1 = -lz * si, z1 = lz * ci;
    float x = lx * cn + z1 * sn, z = -lx * sn + z1 * cn;
    float kk = hash(id, 21.) * TAU;
    float dc = uDustClock * .25;
    vec3 drift = vec3(sin(dc * .9 + kk), sin(dc * .7 + kk * 1.7), sin(dc * .8 + kk * 2.3)) * .012 * (1. - uDustOrbit);
    return (vec3(x, -(y1 + lift + .015 * uDustOrbit * sin(uPathT * .7 + kk)), -z) + drift) / ORB_R;
  }`;

/** GLSL: the swirls' palette (v1's orange and blue). */
export const PALETTE_GLSL = `
  vec3 pal(float c){
    return c < .5 ? vec3(1., .45, .1) : c < 1.5 ? vec3(1., .72, .42) : c < 2.5 ? vec3(1., .92, .85) : c < 3.5 ? vec3(1., .3, .05)
         : c < 4.5 ? vec3(.35, .75, 1.25) : c < 5.5 ? vec3(.3, .5, 1.25) : vec3(.65, .92, 1.25);
  }`;
