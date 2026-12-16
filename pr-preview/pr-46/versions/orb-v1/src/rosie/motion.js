// What moves her besides the presets: breathing, the tap pulse and random boosts.
import { FLARE_TARGETS, aliveOf } from './config.js';

const smooth = v => v * v * (3 - 2 * v);
const smoother = v => v * v * v * (v * (v * 6 - 15) + 10);   // eases in and out, softer at both ends than smooth

// Breathing, from the presence console (versions/presence-console/src/rosie/Breath.js): a slower in, a longer softer
// out, running -1 .. 1. It nearly stops when she's off. Everything takes part: the shell swells and its plates part
// a little on the in-breath, the core, dust, rays and bloom brighten, the ribbons widen, and through the light the
// scarf follows.
export class Breath {
  phase = 0;
  value = 0;
  update(dt, live) {
    // one breath: in, a hold at the top, out, a hold at the bottom. In-breath is its share of the moving part
    // (0.42: a slower in, a longer out); the holds are in seconds and come on top
    const move = 5.2 / Math.max(live.breathRate, .01), share = Math.min(.9, Math.max(.1, live.breathIn));
    const tIn = move * share, tOut = move - tIn, hTop = Math.max(0, live.breathHoldIn), hBot = Math.max(0, live.breathHoldOut);
    const total = tIn + hTop + tOut + hBot;
    const rate = live.breathRate > .01 ? (.04 + .96 * aliveOf(live.power)) : 0;
    this.phase = (this.phase + dt * rate / total) % 1;
    const s = this.phase * total;
    const v = s < tIn ? smooth(s / tIn) : s < tIn + hTop ? 1 : s < tIn + hTop + tOut ? 1 - smooth((s - tIn - hTop) / tOut) : 0;
    this.value = (v * 2 - 1) * live.breathDepth;
    return this.value;
  }
}

// Tap: 0 -> 1 -> 0 over about 4 s, a slow swell that eases in and out on the way up and again on the way down. The
// orb swells, the plates part, the core, rays, bloom, dust and ribbons flare, and the dust is pushed outward.
const TAP_RISE = 1.4, TAP_FALL = 2.6;   // seconds
const PULSE = { core: .7, rays: .7, hemRays: .6, bloom: .35, halo: .6, energy: .5, ribBright: .6, dustBright: .6 };

// Random boosts: now and then one of the ticked values rises for a moment and falls back, like a breath held or a
// thought sparking. Every: average seconds between boosts (0 = never); Length: how long one lasts; Strength: how
// far it rises (0.8 = up to 80 % more).
export class Boosts {
  tapAge = 99;        // seconds since the last tap: long ago
  pulse = 0;          // the tap pulse, 0 .. Tap pulse
  openBoost = 1;      // how much further the plates open than the preset says
  #flares = [];
  #nextFlare = 3;
  #every = 0;         // How often, as the next boost was planned with
  #saved = {};
  #applied = {};

  /** @param flareOn which values random boosts may raise ({ key: bool }, from the build settings) */
  constructor(flareOn) { this.flareOn = flareOn; }
  /** How many boosts and taps there have been (the orb sends a shockwave with each new one). */
  flares = 0; taps = 0;

  /** Greet her. A tap while the last one is still glowing rises on from where it is, without a jump. */
  tap() {
    this.taps++;
    let lo = 0, hi = 1;                                      // where on the rise the swell is now (bisection)
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (smoother(m) < this.#level) lo = m; else hi = m; }
    this.tapAge = lo * TAP_RISE;
  }
  #level = 0;         // the tap swell, 0 .. 1, before the Tap pulse slider

  /** Start a boost on one of the ticked values now. */
  flare(now, live) {
    this.flares++;
    const keys = FLARE_TARGETS.filter(k => this.flareOn[k]);
    if (!keys.length) return;
    const key = keys[(Math.random() * keys.length) | 0];
    this.#flares.push({ key, start: now, len: live.flareLen * (.7 + .6 * Math.random()), amp: live.flareAmount * (.6 + .4 * Math.random()) });
  }

  /** Raise the live values by the pulse and the running boosts, for this frame only: call restore() after drawing. */
  apply(dt, t, live) {
    this.tapAge = Math.min(TAP_RISE + TAP_FALL, this.tapAge + dt);
    const a = this.tapAge;
    this.#level = a < TAP_RISE ? smoother(a / TAP_RISE) : 1 - smoother(Math.min(1, (a - TAP_RISE) / TAP_FALL));
    this.pulse = this.#level * live.pulse;
    // How often changed: plan the next boost at the new pace, so a shorter wait doesn't sit out the old long one
    if (Math.abs(live.flareEvery - this.#every) > .01) {
      if (live.flareEvery > 0 && this.#nextFlare > t + live.flareEvery) this.#nextFlare = t + live.flareEvery * Math.random();
      this.#every = live.flareEvery;
    }
    if (live.flareEvery > 0 && t >= this.#nextFlare) {
      this.flare(t, live);
      this.#nextFlare = t + Math.max(.6, live.flareEvery * -Math.log(1 - Math.random() * .98));
    }
    if (live.flareEvery <= 0) this.#nextFlare = t + 1;

    const B = {};
    for (const k in PULSE) B[k] = PULSE[k] * this.pulse;
    for (let i = this.#flares.length - 1; i >= 0; i--) {
      const f = this.#flares[i], x = (t - f.start) / f.len;
      if (x >= 1) { this.#flares.splice(i, 1); continue; }
      const env = x < .25 ? smooth(x / .25) : 1 - smooth((x - .25) / .75);   // quick rise, slower fall
      B[f.key] = (B[f.key] || 0) + f.amp * env;
    }
    this.openBoost = 1 + (B.open || 0) + .35 * this.pulse;   // opening is applied per plate, not to live.open
    delete B.open;
    for (const k in B) { this.#saved[k] = live[k]; live[k] *= 1 + B[k]; }
    this.#applied = B;
  }

  /** Put the live values back as they were before apply(). */
  restore(live) { for (const k in this.#applied) live[k] = this.#saved[k]; }
}
