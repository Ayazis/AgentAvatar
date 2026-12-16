import { describe, it, expect } from 'vitest';
import { PARAMS, STATES, STATE_KEYS, BUILD_KEYS, STATE_DEFAULTS, BUILD_DEFAULTS, RESPONSES, DRIVERS, rxKey, GROUPS, clampParam } from '../src/rosie/brain/schema.js';
import { Settings, sanitize, fromV1, STORE } from '../src/rosie/brain/settings.js';
import { Brain, resolve } from '../src/rosie/brain/brain.js';

const memory = (init = {}) => { const m = { ...init }; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, m }; };
const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

describe('schema', () => {
  it('every default sits inside its range, in every state', () => {
    for (const st of STATES) for (const k of STATE_KEYS) {
      const p = PARAMS[k], v = STATE_DEFAULTS[st][k];
      expect(Number.isFinite(v), `${st}.${k}`).toBe(true);
      expect(v, `${st}.${k}`).toBeGreaterThanOrEqual(p.min);
      expect(v, `${st}.${k}`).toBeLessThanOrEqual(p.max);
    }
    for (const k of BUILD_KEYS) expect(clampParam(k, BUILD_DEFAULTS[k]), k).toBe(BUILD_DEFAULTS[k]);
  });
  it('every slider can actually move', () => {
    for (const k in PARAMS) if (!PARAMS[k].options) expect(PARAMS[k].max, k).toBeGreaterThan(PARAMS[k].min);
  });
  it('every group switch names real values', () => {
    for (const g of GROUPS) for (const k of g.off || []) expect(PARAMS[k], `${g.id}: ${k}`).toBeTruthy();
  });
  it('everything affects everything: every part responds to every driver by default, in Idle and Working', () => {
    for (const st of ['idle', 'working']) for (const { row, base } of RESPONSES) for (const [d] of DRIVERS) {
      expect(base[d], `${row} base ${d}`).toBeGreaterThan(0);
      expect(STATE_DEFAULTS[st][rxKey(row, d)], `${st} ${row} ${d}`).toBeGreaterThan(0);
    }
  });
});

describe('settings', () => {
  it('start from the defaults, and keep what is set', () => {
    const store = memory(), s = new Settings(store);
    expect(s.target.core).toBe(STATE_DEFAULTS.idle.core);
    s.set('core', 2); s.set('denimLength', 2);
    const again = new Settings(store);
    expect(again.presets.idle.core).toBe(2);
    expect(again.build.denimLength).toBe(2);
  });
  it('keep values in range and drop unknown keys', () => {
    const s = sanitize({ version: 1, presets: { idle: { core: 99, nonsense: 3 } }, build: { denimLength: -4, denimStitchColour: 99 } });
    expect(s.presets.idle.core).toBe(PARAMS.core.max);
    expect('nonsense' in s.presets.idle).toBe(false);
    expect(s.build.denimLength).toBe(PARAMS.denimLength.min);
    expect(s.build.denimStitchColour).toBe(BUILD_DEFAULTS.denimStitchColour);   // not one of its options
  });
  it('carry v1 settings over: breathing becomes responses, ticks become burst responses, screen rays become Low', () => {
    const v1 = { presets: { idle: { core: 1.8, breathCore: 2, flowBreath: 1.2, ribWidth: 1.4 } },
                 tune: { backdrop: 2, rayModel: 0, flareOn: { core: true, energy: false }, shellMaterial: 2 } };
    const s = new Settings(memory({ 'rosie-particle-orb-presets-v4': JSON.stringify(v1) }));
    expect(s.imported).toBe(true);
    expect(s.presets.idle.core).toBe(1.8);
    expect(s.presets.idle[rxKey('core', 'breath')]).toBe(2);
    expect(s.presets.idle[rxKey('air', 'breath')]).toBeCloseTo(2);
    expect(s.presets.idle.ribWidthMin).toBe(1.4);
    expect(s.presets.idle[rxKey('energy', 'burst')]).toBe(0);
    expect(s.build.backdrop).toBe(2);
    expect(s.build.quality).toBe(2);
    expect(fromV1(v1).build.shellMaterial).toBeUndefined();
  });
  it('refuse what is not Rosie settings', () => {
    const s = new Settings(memory());
    expect(() => s.load('{"hello":1}')).toThrow();
    expect(() => s.load('not json')).toThrow();
  });
  it('save under the v2 key', () => {
    const store = memory(); new Settings(store).set('core', 1.5);
    expect(JSON.parse(store.m[STORE]).presets.idle.core).toBe(1.5);
  });
});

describe('brain', () => {
  const run = (brain, seconds, fps = 30) => { let f; for (let i = 0; i < seconds * fps; i++) f = brain.update(1 / fps); return f; };

  it('glides to the new state', () => {
    const s = new Settings(memory()), brain = new Brain(s, { random: seeded() });
    run(brain, 1);
    s.setState('working');
    const f = run(brain, 8);
    expect(brain.live.core).toBeCloseTo(s.presets.working.core, 2);
    expect(f.state).toBe('working');
  });
  it('never changes the values it is given', () => {
    const v = { ...STATE_DEFAULTS.idle }, copy = { ...v };
    resolve(v, { core: false }, { breath: 1, tap: 1, burst: 1 });
    expect(v).toEqual(copy);
  });
  it('a burst moves every part, and sends a shockwave', () => {
    const s = new Settings(memory()); s.set('flareEvery', 0); s.set('wispBright', 1);   // Idle's wisps are dark by default
    const quiet = new Brain(s, { random: seeded() }), loud = new Brain(s, { random: seeded() });
    run(quiet, 2); run(loud, 2);
    loud.burst();
    const f0 = run(quiet, .3), f1 = run(loud, .3);
    for (const k of ['core', 'rays', 'hemRays', 'bloom', 'ribBright', 'dustBright', 'wispBright', 'energy', 'arcRate', 'flowStrength'])
      expect(f1.v[k], k).toBeGreaterThan(f0.v[k]);
    for (const k of ['scale', 'openBoost', 'swirlOut', 'swirlWiden', 'dustOut', 'sparks', 'wispOut'])
      expect(f1.mod[k], k).toBeGreaterThan(f0.mod[k]);
    const g = new Brain(s, { random: seeded() }); run(g, 1); g.burst();
    expect(g.update(1 / 30).shocks.length).toBe(1);
  });
  it('the breath moves every part too', () => {
    const s = new Settings(memory());
    const brain = new Brain(s, { random: seeded() });
    let lo = null, hi = null;
    for (let i = 0; i < 30 * 12; i++) {
      const f = brain.update(1 / 30);
      if (!lo || f.drivers.breath < lo.drivers.breath) lo = f;
      if (!hi || f.drivers.breath > hi.drivers.breath) hi = f;
    }
    expect(hi.drivers.breath).toBeGreaterThan(.9);
    expect(lo.drivers.breath).toBeLessThan(-.9);
    expect(hi.mod.scale).toBeGreaterThan(lo.mod.scale);
    expect(hi.mod.openPush).toBeGreaterThan(lo.mod.openPush);
    expect(hi.mod.air).toBeGreaterThan(lo.mod.air);
  });
  it('a switched-off group is drawn as 0, and its preset is kept', () => {
    const s = new Settings(memory());
    s.setGroup('core', false);
    const f = new Brain(s, { random: seeded() }).update(1 / 30);
    expect(f.v.core).toBe(0); expect(f.v.rays).toBe(0);
    expect(s.target.core).toBe(STATE_DEFAULTS.idle.core);
  });
  it('produces no NaN from extreme settings', () => {
    const s = new Settings(memory());
    for (const k of STATE_KEYS) s.set(k, PARAMS[k].max);
    const brain = new Brain(s, { random: seeded() });
    brain.burst(); brain.greet();
    for (let i = 0; i < 300; i++) {
      const f = brain.update(1 / 30);
      for (const [k, v] of Object.entries(f.v)) expect(Number.isFinite(v), k).toBe(true);
      for (const [k, v] of Object.entries(f.mod)) expect(Number.isFinite(v), k).toBe(true);
    }
  });
});

describe('glides that end at 0', () => {
  it('no bursts after switching How often off, while it glides or after', () => {
    const s = new Settings(memory()), br = new Brain(s, { random: () => .5 });
    for (let i = 0; i < 600; i++) br.update(1 / 60);         // idle: bursts every ~8 s
    s.set('flareEvery', 0);
    let started = 0, prev = 0;
    for (let i = 0; i < 60 * 30; i++) { const F = br.update(1 / 60); if (F.shocks.length) started++; prev = F; }
    expect(started).toBe(0);
    expect(br.live.flareEvery).toBe(0);
  });
  it('a value gliding to 0 lands on 0', () => {
    const s = new Settings(memory()), br = new Brain(s);
    s.setState('off');
    for (let i = 0; i < 60 * 30; i++) br.update(1 / 60);
    expect(br.live.arcRate).toBe(0);
  });
});
