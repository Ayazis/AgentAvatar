// Rosie's brain: the one place that decides how every value moves. Each frame it
//   1. glides the values towards the preset of the state she is in,
//   2. runs the drivers: the breath, the swell of a tap, the flare of a burst,
//   3. and resolves the frame: a fresh, read-only set of values for this frame, with the group switches and every
//      part's response to the drivers applied (see RESPONSES in schema.js).
// Every part of the orb draws from the frame and nothing else, and nothing writes to it, so the order in which the
// parts update can't change what they see.
import { STATES, STATE_KEYS, PARAMS, GROUP_OFF, RESPONSES, DRIVERS, rxKey, tempoOf, aliveOf } from './schema.js';

const smooth = v => v * v * (3 - 2 * v);
const smoother = v => v * v * v * (v * (v * 6 - 15) + 10);   // eases in and out, softer at both ends than smooth
const TAP_RISE = 1.4, TAP_FALL = 2.6;                           // seconds
const GLIDE = { open: 1.6 };                                    // how fast each value glides to a new state (default 1.3)
const SNAP = Object.fromEntries(STATE_KEYS.map(k => [k, (PARAMS[k].max - PARAMS[k].min) * 1e-4]));

/** Breathing: a slower in, a longer softer out, running -1 .. 1 (times Depth). It nearly stops when she is off. */
export class Breath {
  phase = 0;
  value = 0;
  update(dt, v) {
    const move = 5.2 / Math.max(v.breathRate, .01), share = Math.min(.9, Math.max(.1, v.breathIn));
    const tIn = move * share, tOut = move - tIn, hTop = Math.max(0, v.breathHoldIn), hBot = Math.max(0, v.breathHoldOut);
    const total = tIn + hTop + tOut + hBot;
    const rate = v.breathRate > .01 ? .04 + .96 * aliveOf(v.power) : 0;
    this.phase = (this.phase + dt * rate / total) % 1;
    const s = this.phase * total;
    const x = s < tIn ? smooth(s / tIn) : s < tIn + hTop ? 1 : s < tIn + hTop + tOut ? 1 - smooth((s - tIn - hTop) / tOut) : 0;
    this.value = (x * 2 - 1) * v.breathDepth;
    return this.value;
  }
}

/** A tap: 0 -> 1 -> 0 over about 4 s. A tap while the last one still glows rises on from where it is. */
export class Tap {
  age = 99; level = 0;
  start() {
    let lo = 0, hi = 1;                                       // where on the rise the swell is now (bisection)
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (smoother(m) < this.level) lo = m; else hi = m; }
    this.age = lo * TAP_RISE;
  }
  update(dt) {
    this.age = Math.min(TAP_RISE + TAP_FALL, this.age + dt);
    const a = this.age;
    this.level = a < TAP_RISE ? smoother(a / TAP_RISE) : 1 - smoother(Math.min(1, (a - TAP_RISE) / TAP_FALL));
    return this.level;
  }
}

/** Bursts: now and then (How often), or on demand, everything flares at once: a quick rise and a slower fall. */
export class Bursts {
  #list = []; #next = 3; #every = 0;
  constructor(random = Math.random) { this.random = random; }
  start(t, v) { this.#list.push({ start: t, len: v.flareLen * (.7 + .6 * this.random()), amp: .6 + .4 * this.random() }); }
  /** Returns { level, started } for this frame: the summed envelope (0 .. ~1) and whether a new one began. */
  update(t, v) {
    let started = false;
    if (Math.abs(v.flareEvery - this.#every) > .01) {          // How often changed: plan the next one at the new pace
      if (v.flareEvery > 0 && this.#next > t + v.flareEvery) this.#next = t + v.flareEvery * this.random();
      this.#every = v.flareEvery;
    }
    if (v.flareEvery > 0 && t >= this.#next) {
      this.start(t, v); started = true;
      this.#next = t + Math.max(.6, v.flareEvery * -Math.log(1 - this.random() * .98));
    }
    if (v.flareEvery <= 0) this.#next = t + 1;
    let level = 0;
    for (let i = this.#list.length - 1; i >= 0; i--) {
      const f = this.#list[i], x = (t - f.start) / f.len;
      if (x >= 1) { this.#list.splice(i, 1); continue; }
      if (x < 0) continue;
      level += f.amp * (x < .25 ? smooth(x / .25) : 1 - smooth((x - .25) / .75));
    }
    return { level: Math.min(level, 1.5), started };
  }
}

/**
 * Resolve one frame from the glided values and the drivers: a new object, nothing changed in place.
 * @param v        the glided state values
 * @param groupOn  { group: bool }: a switched-off group's values are drawn as 0
 * @param D        the drivers this frame: { breath, tap, burst }, already times Depth, Tap strength and Burst strength
 */
export function resolve(v, groupOn, D) {
  const out = { ...v };
  for (const g in GROUP_OFF) if (groupOn[g] === false) for (const k of GROUP_OFF[g]) out[k] = 0;
  // each part's push from the drivers: base x response x driver, per driver
  const push = {};
  for (const { row, base } of RESPONSES) {
    push[row] = {};
    for (const [d] of DRIVERS) push[row][d] = base[d] * out[rxKey(row, d)] * D[d];
  }
  const m = row => Math.max(0, 1 + push[row].breath + push[row].tap + push[row].burst);
  out.core *= m('core');
  out.rays *= m('rays'); out.hemRays *= m('rays');
  out.bloom *= m('bloom');
  out.halo *= m('halo');
  out.ribBright *= m('swirls');
  out.dustBright *= m('dust');
  out.wispBright *= m('wisps');
  out.energy *= m('energy');
  out.arcRate *= m('electric');
  out.hitGlow *= 1 + .3 * (m('electric') - 1);
  // the air: an exponential for the breath, so a deep out-breath slows it instead of stopping it dead
  const air = Math.exp(push.air.breath) * Math.max(0, 1 + push.air.tap + push.air.burst);
  out.flowStrength *= air;
  const mod = {
    scale: 1 + push.swell.breath + push.swell.tap + push.swell.burst,   // the orb swells
    openPush: push.open.breath,                                          // the plates part on the in-breath
    openBoost: Math.max(0, 1 + push.open.tap + push.open.burst),         // and open further on taps and bursts
    swirlOut: push.swirls.breath * .27 + push.swirls.tap * .17 + push.swirls.burst * .17,   // swirls swing wider
    swirlWiden: m('swirls'),
    dustOut: Math.max(.2, 1 + push.dust.breath * .4 + push.dust.tap * .8 + push.dust.burst * .8),   // swirl dust pushed out
    sparks: m('sparks'),
    wispOut: 1 + push.wisps.breath * .3 + push.wisps.tap * .3 + push.wisps.burst * .3,
    air,
  };
  return { v: out, mod, push };
}

export class Brain {
  t = 0;
  /** The values as they glide, before the drivers (the panel shows the frame's resolved values instead). */
  live;
  /** The last frame (see update). */
  frame = null;

  /** @param settings  a Settings (see settings.js) */
  constructor(settings, { random = Math.random } = {}) {
    this.settings = settings;
    this.live = { ...settings.target };
    this.breath = new Breath();
    this.tap = new Tap();
    this.bursts = new Bursts(random);
    this.#queued = { taps: 0, bursts: 0 };
  }
  #queued;

  /** Greet her: a slow swell and a soft shockwave. */
  greet() { this.#queued.taps++; }
  /** A burst now: everything flares, and a shockwave runs out. */
  burst() { this.#queued.bursts++; }

  /** Advance dt seconds. Returns the frame: { t, dt, tempo, alive, state, v, b, groupOn, target, drivers, mod, shocks }. */
  update(dt) {
    const S = this.settings, target = S.target, live = this.live;
    const t = this.t += dt;
    for (const k of STATE_KEYS) {
      const to = target[k];
      if (live[k] === undefined) live[k] = to;
      else {
        live[k] += (to - live[k]) * (1 - Math.exp(-dt * (GLIDE[k] ?? 1.3)));
        // land on the target once close: a glide never reaches it, and a value meant to be 0 (Burst How often, Arcs
        // How often) would otherwise stay a hair above it and keep its part running
        if (Math.abs(to - live[k]) < SNAP[k]) live[k] = to;
      }
    }
    const shocks = [];
    while (this.#queued.taps > 0) { this.#queued.taps--; this.tap.start(); shocks.push(.7); }
    while (this.#queued.bursts > 0) { this.#queued.bursts--; this.bursts.start(t, live); shocks.push(1); }
    // How often is a schedule, not a look: it follows the preset at once (gliding from 8 s to off it would pass
    // through every interval down to 0 and fire about once a second on the way)
    const sched = { ...live, flareEvery: target.flareEvery };
    const breath = S.groupOn.breath === false ? 0 : this.breath.update(dt, live);
    const tapOn = S.groupOn.pulse !== false;
    const tapLevel = this.tap.update(dt);
    const b = tapOn ? this.bursts.update(t, sched) : { level: 0, started: false };
    if (b.started) shocks.push(1);
    const drivers = { breath, tap: tapOn ? tapLevel * live.pulse : 0, burst: b.level * live.flareAmount };
    const { v, mod, push } = resolve(live, S.groupOn, drivers);
    this.frame = {
      t, dt, state: S.state, v, b: S.build, groupOn: S.groupOn, target, drivers, mod, push,
      tempo: tempoOf(v.energy), alive: aliveOf(v.power),
      shocks: shocks.map(a => a * (S.groupOn.physics === false ? 0 : v.flowShock)).filter(a => a > 0),
    };
    return this.frame;
  }
}

export { STATES };
