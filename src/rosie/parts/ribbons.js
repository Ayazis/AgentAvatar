// Ribbons and swirl dust, from the presence console (versions/presence-console/src/rosie/particles/ribbons.js and
// dust.js): the same motion, computed on the CPU each frame, then drawn as the orb's glowing sprites. The console
// works in picture-height units around the orb; here 1 unit is the shell radius, so positions are divided by ORB_R,
// y points up and z toward the camera. Colours are the orb's orange and blue instead of the jacket's rose.
// The plates are walls (see barrier.js): each particle follows its path, but where the path runs through a plate it
// is held at the plate's face, flows along it to a seam and catches up with the path on the far side.
import * as THREE from 'three';
import { ORB_R, aliveOf, MAX_RIBBONS } from '../config.js';
import { commonUniforms, pointsMaterial, mulberry32, randomDir } from '../sprites.js';

export const MAX_RIBBON_PARTICLES = 9000;   // per ribbon
export const MAX_DUST_PARTICLES = 5000;
const RIB_TRAIL = 3, DUST_TRAIL = 2, TAU = 6.2832;

const EXTRAS_VERT = `
  attribute float aSize, aBright, aCol;
  uniform float uSize, uPx, uDist, uPower;
  varying vec3 vCol; varying float vHot;
  vec3 pal(float c){
    return c < .5 ? vec3(1., .45, .1) : c < 1.5 ? vec3(1., .72, .42) : c < 2.5 ? vec3(1., .92, .85) : c < 3.5 ? vec3(1., .3, .05)
         : c < 4.5 ? vec3(.35, .75, 1.25) : c < 5.5 ? vec3(.3, .5, 1.25) : vec3(.65, .92, 1.25);
  }
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    float near = clamp(.5 - (-mv.z - uDist) * .45, 0., 1.);
    vCol = pal(aCol) * aBright * uPower * mix(.4, 1., near) * .5;
    vHot = min(aBright, 1.) * .6;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uSize * uPx * (uDist / -mv.z);
  }`;

// col: two palette entries (see pal() above), the first for 60 % of the particles
const BANDS = [
  { tx: 1.15, tz: .35, speed: .5, phase: 0, head: 0, col: [0, 4] },
  { tx: 1.9, tz: -.6, speed: -.38, phase: 2.1, head: 2, col: [5, 1] },
  { tx: .55, tz: 1.3, speed: .32, phase: 4.2, head: 4, col: [6, 2] },
];
// the rest, up to MAX_RIBBONS: their own tilts, speeds (either way round) and colours, the same on every load
{
  const R = mulberry32(23), COLS = [[0, 4], [5, 1], [6, 2], [3, 6], [4, 0], [1, 5], [2, 4]];
  for (let i = BANDS.length; i < MAX_RIBBONS; i++) BANDS.push({
    tx: R() * TAU, tz: (R() - .5) * 2.6, speed: (.3 + R() * .22) * (i % 2 ? -1 : 1), phase: R() * TAU, head: R() * TAU,
    col: COLS[(i - 3) % COLS.length],
  });
}

const lean = rnd => { const d = randomDir(rnd); return { bx: d.x, by: d.y, bz: d.z, seen: -9 }; };   // see Barrier.follow

// where each ribbon sits between a range's Min and Max (before its slow drift)
const SPREAD = [.15, .85, .5, .3, .7, .05, .95, .4, .6, .2].slice(0, MAX_RIBBONS);
const GROW = 1.6;   // seconds for a particle to travel out from the core to its place
const RAMP = 1.3;    // radians of orbit over which a ribbon coming in (or going) runs between the core and its orbit
const TRAVEL = 1.8;  // extra radians per second a ribbon runs while it comes in or goes, so it never crawls (in Off)
const smooth01 = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const ribAOf = (L, alive) => alive ** 1.5 * .85 * L.ribBright;
const gone = pts => { for (const p of pts) p.grow = 0; };

export class Ribbons {
  #raw = new Float64Array(3 * Math.max(RIB_TRAIL, DUST_TRAIL));

  /** @param barrier the plates as walls (see barrier.js) */
  constructor(barrier) {
    this.barrier = barrier;
    const cap = MAX_RIBBON_PARTICLES * BANDS.length * RIB_TRAIL + MAX_DUST_PARTICLES * DUST_TRAIL;
    this.pos = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.bright = new Float32Array(cap); this.col = new Float32Array(cap);
    this.geometry = new THREE.BufferGeometry();
    for (const [k, arr, n] of [['position', this.pos, 3], ['aSize', this.size, 1], ['aBright', this.bright, 1], ['aCol', this.col, 1]])
      this.geometry.setAttribute(k, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = commonUniforms();
    this.object = new THREE.Points(this.geometry, pointsMaterial(this.uniforms, EXTRAS_VERT));
    this.object.frustumCulled = false;

    this.bands = BANDS.map(b => ({ ...b }));
    this.ribPts = []; this.dustPts = [];
    const R = mulberry32(57);
    for (let j = 0; j < MAX_RIBBON_PARTICLES * BANDS.length; j++) {
      const i = j % BANDS.length, rb = this.bands[i];
      this.ribPts.push({ i, s0: R() * TAU, v: (R() < .5 ? -1 : 1) * Math.pow(R(), .55), c: R() < .6 ? rb.col[0] : rb.col[1],
                         s: 1.3 + R() * 1.8, a: .6 + .4 * R(), k: R() * 6.28, d: R() });
    }
    for (let i = 0; i < MAX_DUST_PARTICLES; i++) this.dustPts.push({
      r: .12 + Math.pow(R(), .9) * .3, incl: (R() - .5) * 1.1 + (R() < .5 ? .35 : -.35), node: R() * 6.28, ph: R() * 6.28,
      sp: (.35 + R() * .5) * (R() < .15 ? -1 : 1), lift: (R() - .5) * .08, breathe: R() < .3, bph: R() * 6.28,
      s: 1 + R() * 2, a: .35 + .45 * R(), c: [0, 0, 1, 2, 4, 5, 6][(R() * 7) | 0], k: R() * 6.28, d: R(),
    });
    const L = mulberry32(91);
    for (const p of this.ribPts) Object.assign(p, lean(L));
    for (const p of this.dustPts) Object.assign(p, lean(L));
    this.yaw = 0; this.dustClock = 0;
  }

  /** Move every particle and upload the ones that show. Takes the frame (see Orb.frame). */
  update({ dt, t, live, target, tempo, breath, pulse, flow }) {
    this.dt = dt; this.live = live;
    this.flow = flow && live.flowRibbons > 0 ? flow : null; this.bend = live.flowRibbons * .4;   // the flow bends the paths (see parts/flow.js)
    const alive = aliveOf(live.power);   // Off: none, Idle and Working: all
    this.n = 0;
    this.dt = dt;
    this.catchUp = 1 - Math.exp(-dt * 3);
    this.slide = dt * .5 * Math.max(.3, tempo);
    this.#ribbons(dt, t, live, target ?? live, tempo, breath, pulse, alive);
    this.#dust(dt, t, live, tempo, pulse, alive);
    const o = this.n;
    this.geometry.setDrawRange(0, o);
    for (const k of ['position', 'aSize', 'aBright', 'aCol']) {
      const at = this.geometry.attributes[k]; at.clearUpdateRanges?.(); at.addUpdateRange?.(0, o * at.itemSize); at.needsUpdate = true;
    }
  }

  // one point of particle p's trail on its path, in picture units (y down, z behind) → orb units
  #raw3(k, x, y, z) { const u = 1 / ORB_R, r = this.#raw; r[k * 3] = x * u; r[k * 3 + 1] = -y * u; r[k * 3 + 2] = -z * u; }

  // move particle p's head along its path, held back by the plates, and draw its trail of `trail` points behind
  // the head, shifted with it; each point's look comes from look(k, out)
  // g: how far out from the core it is, 0 (at the core) .. 1 (at its place)
  #draw(p, trail, look, g) {
    const r = this.#raw, B = this.barrier;
    // on its way out of (or into) the core: pulled in along its path before the plates have their say, so the way
    // out goes through the seams like everything else
    if (g < 1) for (let k = 0; k < trail * 3; k++) r[k] *= g;
    if (this.flow) {   // shift the whole trail by the flow at its head
      const F = this.flow; F.vel(r[0], r[1], r[2]);
      const ox = F.vx * this.bend, oy = F.vy * this.bend, oz = F.vz * this.bend;
      for (let k = 0; k < trail; k++) { r[k * 3] += ox; r[k * 3 + 1] += oy; r[k * 3 + 2] += oz; }
    }
    const held = B.follow(p, r[0], r[1], r[2], this.catchUp, this.slide);
    if (this.hits && this.live) this.hits.touch(p, held, this.dt, this.live);   // small hits where it runs across a plate
    const dx = B.x - r[0], dy = B.y - r[1], dz = B.z - r[2];
    for (let k = 0; k < trail; k++) {
      const o = this.n++;
      this.pos[o * 3] = r[k * 3] + dx; this.pos[o * 3 + 1] = r[k * 3 + 1] + dy; this.pos[o * 3 + 2] = r[k * 3 + 2] + dz;
      look(k, o);
    }
  }

  // ribbons: comets of particles on tilted orbits, wrapping in front of and behind the shell
  #ribbons(dt, t, L, T, tempo, breath, pulse, alive) {
    this.yaw += dt * .22 * (.15 + .85 * alive) * L.ribSpeed * tempo;
    const pace = .12 + .88 * alive, gy = this.yaw * .45, cgy = Math.cos(gy), sgy = Math.sin(gy);
    const ribA = ribAOf(L, alive);
    this.bands.forEach((rb, i) => {
      // each ribbon's own width and orbit size, somewhere between Min and Max: spread over the ribbons, drifting slowly
      const f = Math.min(1, Math.max(0, SPREAD[i] + .25 * Math.sin(t * .05 + rb.phase * 1.7)));
      const m = k => L[`rib${i + 1}${k}`] ?? 1;   // per-ribbon multipliers (Per ribbon in the panel), 1 = as shared
      const wMin = L.ribWidthMin * m('WidthMin'), wMax = L.ribWidthMax * m('WidthMax');
      const oMin = L.ribOrbitMin * m('OrbitMin'), oMax = L.ribOrbitMax * m('OrbitMax');
      rb.width = wMin + (wMax - wMin) * f;
      rb.S = .19 * (oMin + (oMax - oMin) * (1 - f));
      rb.spd = L.ribSpeed * m('Speed'); rb.bright = m('Bright'); rb.amount = m('Amount');
      const dir = Math.sign(rb.speed);
      rb.head += dt * rb.speed * (1 + .3 * Math.sin(t * .37 + rb.phase)) * rb.spd * pace * tempo;
      // the extra run: going, full till it is in (quick is fine); coming in, it eases off over the whole way out,
      // so the ribbon glides down to its own pace instead of braking
      if (rb.diedAt != null) rb.head += dt * dir * TRAVEL;
      else if (rb.bornAt != null) {
        const done = Math.min(1, dir * (rb.head - rb.bornAt) / (RAMP + TAU * .75));
        rb.head += dt * dir * TRAVEL * (1 - done) ** 1.5;
      }
      const ax = rb.tx + .16 * Math.sin(t * .13 + rb.phase), az = rb.tz + .22 * Math.sin(t * .11 + rb.phase * 1.3);
      // A ribbon that comes in (more ribbons, or she woke up) comes out of the core head first, and one that goes is
      // drawn back into it head first, keeping its light till it is in (see the particles). Whether it should be
      // there is read from the preset it is heading for, so it starts going at once, not when the glide has dimmed it.
      const mt = k => T[`rib${i + 1}${k}`] ?? 1;
      const want = ribAOf(T, aliveOf(T.power)) > .002 && T.ribCount - i > 0 && mt('Bright') > 0 && mt('Amount') > 0;
      if (rb.shown === undefined) rb.shown = want;   // the first frame: as it is
      // bornAt / diedAt: where the head was on its orbit when it came in / started to go. The way in and out is a
      // fixed stretch of the ribbon's own orbit, RAMP long, spiralling between the core and the orbit, and the
      // ribbon runs through it like a train through a tunnel mouth: head first, the rest following.
      if (want && (!rb.shown || rb.diedAt != null)) { if (!rb.shown) rb.bornAt = rb.head; rb.diedAt = null; rb.shown = true; }
      else if (!want && rb.shown && rb.diedAt == null) {
        rb.diedAt = rb.head;
        rb.frozen = { rA: ribA * rb.bright, vis: Math.min(1, Math.max(0, L.ribCount - i)), frac: L.ribAmount / MAX_RIBBON_PARTICLES * rb.amount };
      }
      if (rb.bornAt != null && dir * (rb.head - rb.bornAt) > RAMP + TAU * .75) rb.bornAt = null;   // all out
      if (rb.diedAt != null && dir * (rb.head - rb.diedAt) > RAMP + TAU * .75) { rb.diedAt = null; rb.shown = false; }   // all in
      rb.cx = Math.cos(ax); rb.sx = Math.sin(ax); rb.cz = Math.cos(az); rb.sz = Math.sin(az);
    });
    if (ribA <= .002 && !this.bands.some(rb => rb.diedAt != null)) { gone(this.ribPts); return; }
    const frac = L.ribAmount / MAX_RIBBON_PARTICLES;
    for (const p of this.ribPts) {
      const rb = this.bands[p.i], F = rb.diedAt != null ? rb.frozen : null;
      const vis = F ? F.vis : Math.min(1, Math.max(0, L.ribCount - p.i));
      if (!rb.shown || p.d >= (F ? F.frac : frac * rb.amount) || vis <= 0 || (F ? F.rA : rb.bright) <= 0) { p.grow = 0; continue; }
      const S = rb.S, rA = F ? F.rA : ribA * rb.bright;
      const sPos = p.s0 + rb.head * .85;
      let rel = (((rb.head - sPos) % TAU) + TAU) % TAU / TAU;
      if (rb.speed < 0) rel = 1 - rel;
      const arc = Math.pow(1 - rel, 1.1) * Math.min(1, rel / .03) * 1.5;
      if (arc * rA < .01) continue;
      const tw = .88 + .12 * Math.sin(t * 1.3 + p.k * 20);
      // how far along the way out (or in) this particle is: where it is on the orbit, past the mouth (bornAt/diedAt).
      // Its distance from the core follows that, so it is pulled in along a fixed spiral, not shrunk where it is. A
      // particle added to a ribbon already out (more Amount) just fades in where it is.
      const dir = Math.sign(rb.speed), behind = rel * TAU;
      let e = rb.bornAt != null ? smooth01((dir * (rb.head - rb.bornAt) - behind) / RAMP) : 1;
      if (F) e = Math.min(e, 1 - smooth01((dir * (rb.head - rb.diedAt) - behind) / RAMP));   // going: back in, head first
      if (e <= 0) continue;
      p.grow = Math.min(1, (p.grow || 0) + dt / .5);
      for (let k = 0; k < RIB_TRAIL; k++) {
        const sk = sPos - k * Math.sign(rb.speed) * .022 * (.4 + .6 * rb.spd);
        const r = 1.55 + .14 * Math.sin(3 * sk + t * .5 + rb.phase) + .07 * Math.sin(5 * sk - t * .35) + .04 * breath * L.breathRibbons + .1 * pulse;
        const cs = Math.cos(sk), ss = Math.sin(sk);
        let x = r * cs, y = r * ss;
        let z = .26 * Math.sin(2 * sk + t * .4 + rb.phase) + .07 * Math.sin(5 * sk - t * 1.4 + rb.phase);
        const width = 1.8 * rb.width * (.11 + .07 * Math.sin(sk * 2 + t * .7)) * (.9 + .15 * breath * L.breathRibbons);
        const twa = sk * 1.2 + t * .55 + rb.phase, ct = Math.cos(twa) * width * p.v;
        x += cs * ct; y += ss * ct; z += Math.sin(twa) * width * p.v;
        const y1 = y * rb.cx - z * rb.sx, z1 = y * rb.sx + z * rb.cx;
        const X = x * rb.cz - y1 * rb.sz, Y = x * rb.sz + y1 * rb.cz;
        const XX = X * cgy + z1 * sgy, ZZ = -X * sgy + z1 * cgy;
        this.#raw3(k, XX * S, -Y * S, ZZ * S);
      }
      const fade = Math.min(1, e * 3) * p.grow;
      this.#draw(p, RIB_TRAIL, (k, o) => {
        this.size[o] = p.s * 1.9 * (1 - k * .18); this.bright[o] = 1.5 * vis * arc * rA * p.a * tw * fade * (k ? .5 / k : 1); this.col[o] = p.c;
      }, e);
    }
  }

  // swirl dust: loose particles on tilted orbits, some breathing in and out of the orb, each with a short trail
  #dust(dt, t, L, tempo, pulse, alive) {
    this.dustClock += dt * L.dustSpeed * (.1 + .9 * alive) * tempo;
    if (alive <= .002) { gone(this.dustPts); return; }
    const dfrac = L.dustAmount / MAX_DUST_PARTICLES;
    for (const p of this.dustPts) {
      if (p.d >= dfrac) { p.grow = 0; continue; }
      let r = p.r;
      if (p.breathe) r *= .25 + .75 * (.5 + .5 * Math.cos(t * .45 + p.bph));
      r *= 1 + .5 * pulse;                                              // the tap pushes the dust out
      const a0 = p.ph + this.dustClock * p.sp * (.09 / r);
      const ci = Math.cos(p.incl), si = Math.sin(p.incl), cn = Math.cos(p.node + t * .05), sn = Math.sin(p.node + t * .05);
      const tw = .7 + .3 * Math.sin(t * 3 + p.k);
      const bright = L.dustBright * p.a * tw * Math.min(1, r / .06) * alive;
      for (let k = 0; k < DUST_TRAIL; k++) {
        const a = a0 - k * Math.sign(p.sp) * .035 * (.5 + .5 * L.dustSpeed) * (.09 / r) * 6;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        const y1 = -lz * si, z1 = lz * ci;
        const x = lx * cn + z1 * sn, z = -lx * sn + z1 * cn;
        this.#raw3(k, x, y1 + p.lift + .015 * Math.sin(t * .7 + p.k), z);
      }
      p.grow = Math.min(1, (p.grow || 0) + dt / GROW);   // new dust spirals out from the core along its orbit
      this.#draw(p, DUST_TRAIL, (k, o) => { this.size[o] = p.s * 1.7 * (1 - k * .22); this.bright[o] = bright * (k ? .38 / k : 1); this.col[o] = p.c; }, smooth01(p.grow));
    }
  }
}
