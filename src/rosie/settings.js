// The presets for each state, the build settings, and the live values that glide between presets.
// Presets and build settings are saved in this browser.
import { DEFAULTS, TUNE_DEFAULTS, STORE, OLD_STORE } from './config.js';

// Ribbon Width and Orbit size became ranges (shared, and later per ribbon): a single saved value becomes Min = Max = that value.
function migrate(p) {
  if (!p) return {};
  const { ribWidth, ribOrbit, ...rest } = p;
  if (ribWidth !== undefined && rest.ribWidthMin === undefined) rest.ribWidthMin = rest.ribWidthMax = ribWidth;
  if (ribOrbit !== undefined && rest.ribOrbitMin === undefined) rest.ribOrbitMin = rest.ribOrbitMax = ribOrbit;
  // and each swirl's own Width and Orbit size (Per swirl settings) the same way
  for (let n = 1; n <= 10; n++) for (const k of ['Width', 'Orbit']) {
    const old = rest[`rib${n}${k}`];
    if (old === undefined) continue;
    delete rest[`rib${n}${k}`];
    if (rest[`rib${n}${k}Min`] === undefined) rest[`rib${n}${k}Min`] = rest[`rib${n}${k}Max`] = old;
  }
  return rest;
}

export class Settings {
  constructor() {
    const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
    let saved = load(STORE);
    if (!saved) {                              // presets saved before v4: keep them, but with the shell solid
      saved = load(OLD_STORE) || {};
      for (const st in saved.presets || {}) saved.presets[st].shellOpacity = DEFAULTS[st]?.shellOpacity ?? 1;
    }
    this.#apply(saved);
    this.editing = 'idle';                     // the state on screen, which the panel edits
    this.live = { ...this.presets.idle };      // the values drawn this frame
  }

  /**
   * Take settings pasted from another window (what Copy settings gives: { presets, tune }), and save them.
   * Throws if it isn't that.
   */
  paste(text) {
    const saved = JSON.parse(text);
    if (!saved || typeof saved !== 'object' || (!saved.presets && !saved.tune)) throw new Error('Not Rosie settings');
    this.#apply(saved);
    this.#snap();
  }

  #apply(saved) {
    this.presets = {};
    for (const st in DEFAULTS) this.presets[st] = { ...DEFAULTS[st], ...migrate(saved.presets?.[st]) };
    const { layout, ...tune } = saved.tune || {};   // 'layout' (6 or 12 plates) became 'count'
    if (layout && tune.count === undefined) tune.count = layout;
    this.tune = { ...TUNE_DEFAULTS, flareOn: { ...TUNE_DEFAULTS.flareOn }, ...tune,
                  groupOn: { ...TUNE_DEFAULTS.groupOn, ...tune.groupOn } };
  }

  /** The preset the live values glide towards. */
  get target() { return this.presets[this.editing]; }

  save() { try { localStorage.setItem(STORE, JSON.stringify(this.toJSON())); } catch {} }
  toJSON() { return { presets: this.presets, tune: this.tune }; }

  /** Change a value of the state on screen right away, with no glide. */
  set(key, value) { this.presets[this.editing][key] = value; this.live[key] = value; }

  /** Load a demo (see ui/demos.js): its values on top of the defaults, in Idle and Working, and its build settings. */
  loadDemo({ preset, tune }) {
    this.#apply({ presets: { idle: preset, working: preset }, tune: { ...tune, groupOn: { ...tune.groupOn } } });
    this.#snap();
  }

  resetState() { this.presets[this.editing] = { ...DEFAULTS[this.editing] }; this.#snap(); }
  resetAll() { for (const st in DEFAULTS) this.presets[st] = { ...DEFAULTS[st] }; this.#snap(); }
  #snap() { Object.assign(this.live, this.target); this.save(); }
}
