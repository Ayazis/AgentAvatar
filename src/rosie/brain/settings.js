// The saved settings: a preset for each state (Off, Idle, Working), the build values, and the group switches.
// Everything is checked against the schema when it comes in (from this browser, a paste or a demo): unknown keys are
// dropped, numbers kept inside their slider's range, missing values filled from the defaults. Settings saved by
// Rosie v1 (build 86 and earlier) are carried over the first time, so nothing tuned there is lost.
import { STATES, PARAMS, STATE_KEYS, BUILD_KEYS, STATE_DEFAULTS, BUILD_DEFAULTS, GROUP_OFF, clampParam, rxKey } from './schema.js';

export const STORE = 'rosie-v2-settings';
export const VERSION = 1;
const V1_STORES = ['rosie-particle-orb-presets-v4', 'rosie-particle-orb-presets-v3'];

// v1 named the breathing responses per part; they are rows of the response table now
const V1_BREATH = { breathSwell: 'swell', breathPlates: 'open', breathCore: 'core', breathRays: 'rays', breathHalo: 'halo',
                    breathGlow: 'bloom', breathRibbons: 'swirls' };
// v1's random boosts raised one ticked value at a time; a burst raises every part, so a v1 tick becomes its burst response
const V1_FLARES = { bloom: 'bloom', core: 'core', rays: 'rays', open: 'open', swirls: 'wisps', ribBright: 'swirls', dustBright: 'dust', energy: 'energy' };

/** Turn settings saved by v1 ({ presets, tune }) into v2's shape. */
export function fromV1(v1) {
  const presets = {}, build = {};
  for (const st of STATES) {
    const p = { ...(v1.presets?.[st] || {}) };
    // ranges became Min and Max (v1 migrated these itself; old copies may still have them)
    if (p.ribWidth !== undefined) { p.ribWidthMin ??= p.ribWidth; p.ribWidthMax ??= p.ribWidth; }
    if (p.ribOrbit !== undefined) { p.ribOrbitMin ??= p.ribOrbit; p.ribOrbitMax ??= p.ribOrbit; }
    for (const [k, row] of Object.entries(V1_BREATH)) if (p[k] !== undefined) p[rxKey(row, 'breath')] = p[k];
    if (p.flowBreath !== undefined) p[rxKey('air', 'breath')] = p.flowBreath / .6;   // v1's default .6 is 1 here
    for (const [k, row] of Object.entries(V1_FLARES)) if (v1.tune?.flareOn && k in v1.tune.flareOn) p[rxKey(row, 'burst')] = v1.tune.flareOn[k] ? 1 : 0;
    presets[st] = p;
  }
  const t = v1.tune || {};
  for (const k of BUILD_KEYS) if (t[k] !== undefined) build[k] = t[k];
  if (t.layout !== undefined && t.count === undefined) build.count = t.layout;
  // v1's Ray model becomes the quality: the screen rays are the low-spec option now
  if (t.rayModel !== undefined && +t.rayModel === 0) build.quality = 2;
  const groupOn = { ...(t.groupOn || {}) };
  return { version: VERSION, presets, build, groupOn };
}

/** Check settings from anywhere against the schema. Accepts v2 ({ version, presets, build }) or v1 ({ presets, tune }). */
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Not Rosie settings');
  if (!raw.version && (raw.tune || raw.presets)) raw = fromV1(raw);
  if (!raw.presets && !raw.build) throw new Error('Not Rosie settings');
  const presets = {};
  for (const st of STATES) {
    presets[st] = { ...STATE_DEFAULTS[st] };
    for (const [k, v] of Object.entries(raw.presets?.[st] || {})) {
      if (!STATE_KEYS.includes(k)) continue;
      const c = clampParam(k, v);
      if (c !== undefined) presets[st][k] = c;
    }
  }
  const build = { ...BUILD_DEFAULTS };
  for (const [k, v] of Object.entries(raw.build || {})) {
    if (!BUILD_KEYS.includes(k)) continue;
    const c = clampParam(k, v);
    if (c !== undefined) build[k] = c;
  }
  const groupOn = Object.fromEntries(Object.keys(GROUP_OFF).map(g => [g, raw.groupOn?.[g] !== false]));
  return { version: VERSION, presets, build, groupOn };
}

export class Settings {
  /** @param storage  where they are kept (localStorage in the page; anything with getItem / setItem in tests) */
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    const load = key => { try { return JSON.parse(storage?.getItem(key)); } catch { return null; } };
    let saved = load(STORE);
    this.imported = false;
    if (!saved) for (const k of V1_STORES) { const v1 = load(k); if (v1) { saved = fromV1(v1); this.imported = true; break; } }
    let s;
    try { s = sanitize(saved || { version: VERSION, presets: {}, build: {} }); }
    catch { s = sanitize({ version: VERSION, presets: {}, build: {} }); }
    Object.assign(this, s);
    this.state = 'idle';                       // the state she is in, which the panel edits
    this.listeners = new Set();
  }

  /** The preset of the state she is in: what the values glide towards. */
  get target() { return this.presets[this.state]; }

  /** Change a value: a state value in the state she is in, or a build value. */
  set(key, value) {
    const p = PARAMS[key], v = clampParam(key, value);
    if (!p || v === undefined) return;
    if (p.build) this.build[key] = v; else this.presets[this.state][key] = v;
    this.save(); this.#emit(key);
  }

  get(key) { return PARAMS[key]?.build ? this.build[key] : this.target[key]; }

  setGroup(id, on) { this.groupOn[id] = !!on; this.save(); this.#emit('group:' + id); }

  setState(st) { if (STATES.includes(st) && st !== this.state) { this.state = st; this.#emit('state'); } }

  /** Replace everything: pasted settings (v1 or v2) or a demo. Throws if it isn't Rosie settings. */
  load(raw) { Object.assign(this, sanitize(typeof raw === 'string' ? JSON.parse(raw) : raw)); this.save(); this.#emit('all'); }

  resetState() { this.presets[this.state] = { ...STATE_DEFAULTS[this.state] }; this.save(); this.#emit('all'); }
  resetAll() { Object.assign(this, sanitize({ version: VERSION, presets: {}, build: {} })); this.save(); this.#emit('all'); }

  toJSON() { return { version: VERSION, presets: this.presets, build: this.build, groupOn: this.groupOn }; }
  save() { try { this.storage?.setItem(STORE, JSON.stringify(this.toJSON())); } catch {} }

  /** Call fn(what) after every change: a key, 'state', 'group:<id>' or 'all'. Returns a function that stops it. */
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #emit(what) { for (const fn of this.listeners) fn(what); }
}
