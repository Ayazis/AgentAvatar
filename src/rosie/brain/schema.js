// Every value that shapes Rosie, declared once: its key, label, range, how it reads, which group it sits in, whether
// it belongs to a state (Off, Idle, Working: glides when the state changes) or to the build (the same in every state),
// and its defaults. The Tune panel, the saved settings, copy / paste and the frame (see frame.js) are all built from
// this list, so a value added here shows up everywhere at once.
//
// Item kinds:  { key, label, min, max, step }   a slider (state value unless build: true)
//              { key, label, options }           a select (always a build value)
//              { sub, hint }                     a heading inside a page        { note }   a line of explanation
//              { fold, label, items }            a section that opens and closes (per swirl, per wisp)
//              { button, label }                 an action (see the panel)      { responses: true }   the response table
// `when(p, b)` gets the state values (p) and the build values (b): a control whose `when` is false would do nothing
// under the current settings, so the panel hides it. `def` is a number (the same in every state) or { off, idle, working }.

// ---------------------------------------------------------------- readouts
const pace = v => v < .05 ? 'still' : v < .45 ? 'very slow' : v < .8 ? 'slow' : v < 1.3 ? 'normal' : v < 2.2 ? 'fast' : 'very fast';
export const num = v => v.toFixed(2);
const times = v => `× ${v.toFixed(2)}`;
const offOr = f => v => v < .01 ? 'off' : f(v);
const paced = v => `${pace(v)} · ${v.toFixed(2)}`;
const length = v => `${v < .35 ? 'short' : v < .7 ? 'medium' : 'long'} · ${Math.round(v * 100)} %`;
const count = (one, many) => v => `${Math.round(v)} ${Math.round(v) === 1 ? one : many}`;
const particles = v => `${Math.round(v)} particles`;
const pct = v => `${Math.round(v * 100)} %`;

/** Energy is the tempo of everything that moves: x1 at Idle's 0.25, about x0.5 asleep, about x2.4 at 1. */
export const tempoOf = e => (.35 + 1.3 * e) / .675;
/** How awake she is, from Brightness: 0 when off, 1 at Idle and above. */
export const aliveOf = power => Math.min(1, Math.max(0, (power - .16) / .84));

export const STATES = ['off', 'idle', 'working'];
export const MAX_RIBBONS = 10, MAX_WISPS = 10, MAX_PLATES = 40, MAX_DUST = 20000;

export const SHAPES = [[0, 'Cells (fit together)'], [1, 'Round'], [2, 'Triangles'], [3, 'Squares'], [4, 'Diamonds'],
                       [5, 'Pentagons'], [6, 'Hexagons'], [7, 'Petals']];
export const FLOW_MODES = [[0, 'In: the core sucks'], [1, 'Out: the core blows'], [2, 'Dipole: in one pole, out the other'], [3, 'Breathe: in and out with the breath']];
export const FLOW_AXES = [[0, 'Up'], [1, 'Towards you'], [2, 'Sideways'], [3, 'Slowly wandering']];
export const ARC_TARGETS = [[0, 'Hit to hit, over the shell'], [1, 'Out into the air'], [2, 'From the core to the shell'], [3, 'All of these']];

// ---------------------------------------------------------------- responses
// What makes everything affect everything: three drivers move every part of her, each part as strongly as its
// response says. 1 is the usual amount, 0 is no response. The drivers:
//   breath  -1 (out) .. 1 (in), times Breathing > Depth
//   tap     0 .. 1, a slow swell when you tap her, times Taps & bursts > Tap strength
//   burst   0 .. 1, a quick flare, now and then or with Burst now, times Taps & bursts > Burst strength; a burst and a
//           tap also send a shockwave through the air (Physics > Shockwave), which every particle and plate feels
// `base` is what 1 means for each driver: how far the part moves at full breath, tap or burst.
export const DRIVERS = [['breath', 'Breath'], ['tap', 'Tap'], ['burst', 'Burst']];
export const RESPONSES = [
  { row: 'swell',    label: 'Orb swells',           base: { breath: .014, tap: .05, burst: .035 } },
  { row: 'open',     label: 'Denim opens',          base: { breath: .012, tap: .35, burst: .25 } },
  { row: 'core',     label: 'Core glow',            base: { breath: .14,  tap: .7,  burst: .6 } },
  { row: 'rays',     label: 'Rays',                 base: { breath: .18,  tap: .7,  burst: .8 } },
  { row: 'bloom',    label: 'Bloom',                base: { breath: .06,  tap: .35, burst: .35 } },
  { row: 'swirls',   label: 'Swirls',               base: { breath: .15,  tap: .6,  burst: .6 } },
  { row: 'dust',     label: 'Dust',                 base: { breath: .15,  tap: .6,  burst: .6 } },
  { row: 'wisps',    label: 'Wisps',                base: { breath: .15,  tap: .5,  burst: .6 } },
  { row: 'sparks',   label: 'Sparks',               base: { breath: .2,   tap: .6,  burst: .9 } },
  { row: 'air',      label: 'Air (flow)',           base: { breath: .27,  tap: .5,  burst: .6 } },
  { row: 'energy',   label: 'Tempo',                base: { breath: .06,  tap: .5,  burst: .5 } },
  { row: 'electric', label: 'Hits &amp; arcs',      base: { breath: .2,   tap: 1,   burst: 2 } },
];
/** The key of one response slider: rx_<row>_<driver>, e.g. rx_core_breath. */
export const rxKey = (row, driver) => `rx_${row}_${driver}`;

// ---------------------------------------------------------------- conditions
const ribbonsOn = p => Math.round(p.ribCount) > 0 && p.ribAmount > 0;
const bursting = p => p.flareAmount > 0;
const volume = (p, b) => +b.quality !== 2;     // High (or Auto at High): the volume rays
const screen = (p, b) => +b.quality !== 1;     // Low (or Auto at Low): the screen rays

// ---------------------------------------------------------------- the groups
const S = (key, label, min, max, step, def, more = {}) => ({ key, label, min, max, step, def, ...more });
const B = (key, label, min, max, step, def, more = {}) => ({ key, label, min, max, step, def, build: true, ...more });
const sel = (key, label, options, def, more = {}) => ({ key, label, options, def, build: true, ...more });

export const GROUPS = [
  { id: 'shell', label: 'Denim', icon: 'shell', off: [], items: [
    { note: 'Eight cut panels of woven indigo with lined, bound edges and running stitches, wrapped round the core and gathered at a knot behind her, with silk petals inside. Nothing passes through the cloth: only through the gaps.' },
    { sub: 'Denim' },
    S('shellOpacity', 'Opacity', 0, 1, .01, 1, { fmt: v => v < .01 ? 'see-through' : v > .99 ? 'solid' : `${Math.round(v * 100)} % solid` }),
    S('shellSize', 'Size', .5, 1.8, .01, { off: 1, idle: .69, working: 1 }, { fmt: times }),
    S('spin', 'Turn speed', 0, 1.2, .005, { off: .058, idle: .87, working: .156 }, { fmt: v => `${pace(v / .12)} · ${v.toFixed(2)}` }),
    S('wobble', 'Wobble', 0, 3, .01, 1, { fmt: offOr(times) }),
    { note: 'How far the panels bounce and rock when a shockwave reaches them (bursts and taps), each on its own spring.' },
    sel('solidPlates', 'Denim is', [[1, 'Solid: through the gaps only'], [0, 'Ghosts: pass straight through']], 1),
    { sub: 'Shape', hint: 'morphs between the states' },
    S('denimOpen', 'Openness', 0, 1, .01, { off: 0, idle: .08, working: .45 }, { fmt: v => v < .01 ? 'wrapped' : `${Math.round(v * 100)} % open` }),
    S('denimCurl', 'Curl', 0, 3, .01, { off: 1.8, idle: 1.7, working: 1.5 }, { fmt: num }),
    S('denimTipCurl', 'Tip curl', -1, 1, .01, { off: -.3, idle: -.3, working: .2 }, { fmt: v => `${v < -.01 ? 'in' : v > .01 ? 'back' : 'straight'} · ${v.toFixed(2)}` }),
    S('denimTwist', 'Twist', -1, 1, .01, { off: .05, idle: .05, working: 0 }, { fmt: num }),
    S('denimCup', 'Cup', 0, 1, .01, { off: .38, idle: .32, working: .3 }, { fmt: pct }),
    S('denimLight', 'Core light', 0, 1.5, .01, { off: .12, idle: .5, working: .95 }, { fmt: times }),
    { note: 'Core light: how much the core lights the cloth from inside, the light leaking round the hems, and the petals.' },
    S('denimBreath', 'Breathing', 0, 1, .01, { off: .09, idle: .5, working: .78 }, { fmt: pct }),
    { sub: 'Fabric motion' },
    S('denimGrowth', 'Growth', 0, 1.5, .01, 1, { fmt: times }),
    { note: 'Growth: how far the tips reach out and draw back with the breath.' },
    S('denimSoftness', 'Softness', 0, 1.5, .01, .85, { fmt: offOr(times) }),
    S('denimTempo', 'Tempo', .3, 2, .01, 1, { fmt: paced }),
    S('denimGap', 'Gap', 0, .3, .005, .12, { fmt: v => v.toFixed(3) }),
    S('denimVariation', 'Variation', 0, 1, .01, 0, { fmt: offOr(pct) }),
    S('denimDrift', 'Drift', 0, 1, .01, .3, { fmt: offOr(pct) }),
    { sub: 'Cut', hint: 'the same in every state' },
    B('denimLength', 'Length', .6, 3.5, .01, 1.15, { fmt: times }),
    B('denimWidth', 'Width', .15, 1, .01, .42, { fmt: num }),
    B('denimTaper', 'Taper', .3, 3, .01, 1.35, { fmt: num }),
    B('denimTipLen', 'Tip length', .1, .9, .01, .5, { fmt: pct }),
    B('denimBaseAng', 'Base angle', 20, 160, 1, 82, { fmt: v => `${Math.round(v)}°` }),
    B('denimLean', 'Lean', -60, 80, 1, 20, { fmt: v => `${Math.round(v)}°` }),
    B('denimThick', 'Thickness', 0, .08, .001, .028, { fmt: v => v < .001 ? 'single layer' : v.toFixed(3) }),
    B('denimHem', 'Rolled hem', 0, 1, .01, .6, { fmt: offOr(pct) }),
    { sub: 'Look', hint: 'the same in every state' },
    B('denimGain', 'Brightness', .02, 1.5, .01, .22, { fmt: num }),
    B('denimTop', 'Top light', 0, 2, .01, .9, { fmt: offOr(times) }),
    B('denimTwill', 'Twill', 0, 1, .01, .55, { fmt: offOr(pct) }),
    B('denimSheen', 'Sheen', 0, 1, .01, .45, { fmt: offOr(pct) }),
    B('denimRim', 'Rim light', 0, 1.5, .01, .7, { fmt: offOr(times) }),
    B('denimStitch', 'Stitches', 0, 1.5, .01, 1, { fmt: offOr(times) }),
    B('denimStitchLen', 'Stitch length', .65, 1.8, .01, 1.25, { fmt: times, when: (p, b) => b.denimStitch > 0 }),
    sel('denimStitchColour', 'Stitch colour', [[1, 'White (the concepts)'], [0, 'Orange (Rosie)']], 1, { when: (p, b) => b.denimStitch > 0 }),
    { sub: 'Inner flower', hint: 'the silk petals inside' },
    S('flowerBright', 'Brightness', 0, 3, .01, 1, { fmt: offOr(times) }),
    S('flowerSpin', 'Turn speed', 0, 3, .01, 1, { fmt: offOr(paced), when: p => p.flowerBright > 0 }),
  ] },
  { id: 'core', label: 'Core &amp; rays', icon: 'core', off: ['core', 'rays', 'hemRays'], items: [
    S('core', 'Core glow', 0, 2.5, .01, { off: .05, idle: 2.5, working: 1.55 }),
    { lockRays: 'Core rays and hem rays follow core glow' },
    { sub: 'Core rays', hint: 'through the gaps' },
    S('rays', 'Intensity', 0, 3, .01, { off: .02, idle: 3, working: 2 }),
    S('rayLength', 'Length', .1, 1, .01, { off: .85, idle: .58, working: .85 }, { fmt: length, when: p => p.rays > 0 }),
    S('raySoft', 'Shadow softness', 0, 2, .01, { off: .5, idle: 0, working: .5 }, { fmt: v => v < .01 ? 'hard' : times(v), when: (p, b) => volume(p, b) && p.rays > 0 }),
    S('rayAmount', 'Shafts (low spec)', 2, 14, 1, 7, { stepper: true, fmt: v => `${Math.round(v)} · ${v < 4 ? 'broad' : v < 9 ? 'mixed' : 'fine'}`, when: (p, b) => screen(p, b) && p.rays > 0 }),
    { note: 'High quality marches real shafts through haze in 3D; Low quality smears the core’s light outward on screen (Performance > Quality).', when: p => p.rays > 0 },
    { sub: 'Hem rays', hint: 'from the denim’s edges' },
    S('hemRays', 'Intensity', 0, 3, .01, { off: .45, idle: .07, working: 1.3 }),
    S('hemAmount', 'Amount', 0, 1, .01, { off: 1, idle: .51, working: 1 }, { fmt: v => `${Math.round(v * 100)} % of the edge`, when: p => p.hemRays > 0 }),
    S('hemLength', 'Length', .1, 1, .01, { off: .85, idle: .29, working: .85 }, { fmt: length, when: p => p.hemRays > 0 }),
    S('hemFollow', 'Follow core light', 0, 1, .01, 0, { fmt: v => v < .01 ? 'off: every edge' : `${Math.round(v * 100)} %`, when: p => p.hemRays > 0 }),
    { note: 'Follow core light: an edge only streams as much as the core’s light gets out through the gap beside it.', when: p => p.hemRays > 0 && p.hemFollow > 0 },
  ] },
  { id: 'particles', label: 'Particles &amp; glow', icon: 'particles', off: ['bloom'], items: [
    S('size', 'Particle size', .4, 2.5, .01, 1, { fmt: times }),
    S('bloom', 'Bloom', 0, 1.6, .005, { off: .7, idle: .235, working: 1 }),
  ] },
  { id: 'wisps', label: 'Wisps', icon: 'wisps', off: ['swirls'], items: [
    { note: 'Smoky wisps of light curling round the core and through the seams: a bright head with fine strands fanning out behind it.' },
    S('swirls', 'Wisps', 0, MAX_WISPS, 1, { off: 0, idle: 3, working: 7 }, { stepper: true, fmt: count('wisp', 'wisps') }),
    S('wispBright', 'Brightness', 0, 3, .01, { off: 1, idle: 0, working: 1 }, { when: p => Math.round(p.swirls) > 0 }),
    S('swirlReach', 'Wisp reach', .6, 2, .01, 1, { fmt: times, when: p => Math.round(p.swirls) > 0 }),
    S('swirlSpeed', 'Wisp speed', 0, 3, .01, 1, { fmt: paced, when: p => Math.round(p.swirls) > 0 }),
    { fold: 'wispFold', label: 'Per wisp settings', items: [
      { note: 'Each wisp on its own: every value multiplies the shared one above (1 = as shared).' },
      ...Array.from({ length: MAX_WISPS }, (_, i) => {
        const n = i + 1, when = p => Math.round(p.swirls) >= n;
        return [{ sub: `Wisp ${n}`, when },
          S(`wisp${n}Bright`, 'Brightness', 0, 3, .01, 1, { fmt: times, when }),
          S(`wisp${n}Speed`, 'Speed', 0, 3, .01, 1, { fmt: times, when }),
          S(`wisp${n}Reach`, 'Reach', .5, 1.6, .01, 1, { fmt: times, when })];
      }).flat(),
    ] },
  ] },
  { id: 'ribbons', label: 'Swirls', icon: 'ribbons', off: ['ribBright'], items: [
    S('ribCount', 'Count', 0, MAX_RIBBONS, 1, { off: 0, idle: 3, working: 3 }, { stepper: true, fmt: count('swirl', 'swirls') }),
    S('ribAmount', 'Amount', 0, 4000, 50, 1500, { fmt: particles, when: p => Math.round(p.ribCount) > 0 }),
    S('ribBright', 'Brightness', 0, 3, .01, 1, { when: ribbonsOn }),
    S('ribSpeed', 'Speed', 0, 4, .01, { off: 1, idle: 1, working: 1.07 }, { fmt: paced, when: ribbonsOn }),
    S('ribWidthMin', 'Width min', 0, 3, .01, { off: 1, idle: 1, working: 1.25 }, { when: ribbonsOn }),
    S('ribWidthMax', 'Width max', 0, 3, .01, { off: 1, idle: 1, working: 1.25 }, { when: ribbonsOn }),
    S('ribOrbitMin', 'Orbit size min', .5, 1.8, .01, 1, { when: ribbonsOn }),
    S('ribOrbitMax', 'Orbit size max', .5, 1.8, .01, 1, { when: ribbonsOn }),
    { fold: 'ribbonFold', label: 'Per swirl settings', items: [
      { note: 'Each swirl on its own: every value multiplies the shared one above (1 = as shared).' },
      ...Array.from({ length: MAX_RIBBONS }, (_, i) => {
        const n = i + 1, when = p => ribbonsOn(p) && Math.round(p.ribCount) >= n;
        return [{ sub: `Swirl ${n}`, when },
          S(`rib${n}Bright`, 'Brightness', 0, 3, .01, 1, { fmt: times, when }),
          S(`rib${n}Speed`, 'Speed', 0, 3, .01, 1, { fmt: times, when }),
          S(`rib${n}WidthMin`, 'Width min', 0, 3, .01, 1, { fmt: times, when }),
          S(`rib${n}WidthMax`, 'Width max', 0, 3, .01, 1, { fmt: times, when }),
          S(`rib${n}OrbitMin`, 'Orbit size min', .5, 1.6, .01, 1, { fmt: times, when }),
          S(`rib${n}OrbitMax`, 'Orbit size max', .5, 1.6, .01, 1, { fmt: times, when }),
          S(`rib${n}Amount`, 'Amount share', 0, 2, .01, 1, { fmt: times, when })];
      }).flat(),
    ] },
  ] },
  { id: 'dust', label: 'Dust', icon: 'dust', off: ['dustBright'], items: [
    { sub: 'Dust', hint: 'motes hanging round the core and out past the shell' },
    S('dustAmount', 'Amount', 0, MAX_DUST, 100, { off: 400, idle: 3000, working: 3000 }, { fmt: particles }),
    S('dustBright', 'Brightness', 0, 3, .01, { off: 1, idle: 1.5, working: 1.6 }, { when: p => p.dustAmount > 0 }),
    S('dustSizeMin', 'Size min', .2, 8, .05, .6, { fmt: times, when: p => p.dustAmount > 0 }),
    S('dustSizeMax', 'Size max', .2, 8, .05, 3, { fmt: times, when: p => p.dustAmount > 0 }),
    S('dustSpread', 'Size spread', 0, 1, .01, .5, { fmt: v => v < .2 ? 'mostly middling' : v > .8 ? 'mostly smallest and biggest' : v > .4 && v < .6 ? 'even' : num(v), when: p => p.dustAmount > 0 }),
    S('dustSwirl', 'Swirl', 0, 1, .01, .3, { fmt: v => v < .01 ? 'still: it hangs and drifts' : `${Math.round(v * 100)} %`, when: p => p.dustAmount > 0 }),
    S('dustSpeed', 'Speed', 0, 4, .01, { off: 1, idle: 1, working: 1.07 }, { fmt: paced, when: p => p.dustAmount > 0 }),
    { note: 'Swirl turns the dust slowly round her, all one way; Speed is how fast it drifts and swirls. The air (Flow), shockwaves and the breath move it too.', when: p => p.dustAmount > 0 },
  ] },
  { id: 'flow', label: 'Flow', icon: 'flow', off: ['flowStrength'], items: [
    { sub: 'The air', hint: 'every particle rides it' },
    sel('flowMode', 'Mode', FLOW_MODES, 0),
    sel('flowAxis', 'Axis', FLOW_AXES, 1),
    S('flowStrength', 'Strength', 0, 3, .01, { off: .25, idle: 3, working: .9 }, { fmt: v => v < .01 ? 'still' : times(v) }),
    S('flowSwirl', 'Spiral', 0, 3, .01, { off: .7, idle: .36, working: .5 }, { fmt: v => v < .01 ? 'straight' : times(v) }),
    { note: 'Breathe mode: the breath sets the way it goes. How much the air swells with the breath in the other modes is under Responses.' },
    { sub: 'How much each kind rides it', hint: 'the flow and the shell’s current' },
    S('flowSparks', 'Sparks', 0, 3, .01, .5, { fmt: offOr(times) }),
    S('flowRibbons', 'Swirls', 0, 2, .01, .3, { fmt: offOr(times) }),
    S('flowPull', 'Wisps', 0, 2, .01, .3, { fmt: offOr(times) }),
    S('flowDust', 'Dust', 0, 2, .01, .5, { fmt: offOr(times) }),
  ] },
  { id: 'physics', label: 'Physics', icon: 'physics', off: ['flowShock', 'recoil', 'flowTurb', 'shellDrag', 'shellSuck', 'shellVortex', 'wobble'], items: [
    { sub: 'The air', hint: 'each one off at 0' },
    S('flowTurb', 'Turbulence', 0, 2, .01, .3, { fmt: offOr(times) }),
    S('shellDrag', 'Shell drags the air', 0, 3, .01, { off: 1, idle: 2.7, working: 1 }, { fmt: offOr(times) }),
    S('shellSuck', 'Slipstream pull', 0, 3, .01, 1, { fmt: offOr(times), when: p => p.shellDrag > 0 }),
    S('shellVortex', 'Edge vortices', 0, 3, .01, 1, { fmt: offOr(times), when: p => p.shellDrag > 0 }),
    { note: 'A moving plate drags the air beside it and leaves a backdraft behind it; its fast slipstream is at low pressure (Bernoulli), so particles nearby are drawn in towards it, more the faster it moves. A plate moving at an angle sheds a spiral behind its edges, like a wingtip.', when: p => p.shellDrag > 0 },
    S('flowShock', 'Shockwave', 0, 3, .01, { off: 1, idle: 2.1, working: 1 }, { fmt: offOr(times) }),
    { note: 'A burst or a tap sends a ring of pressure out from the core: it scatters the dust, bends the swirls and wisps and rocks the plates as it passes.' },
    { sub: 'The orb' },
    S('recoil', 'Recoil', 0, 3, .01, 1, { fmt: offOr(times) }),
    { note: 'Shockwaves jolt her a little; recoil also pushes her against the flow.' },
  ] },
  { id: 'electric', label: 'Hits &amp; arcs', icon: 'electric', off: ['hitGlow', 'arcRate', 'flicker'], items: [
    { sub: 'Hits', hint: 'small flashes where particles strike a plate' },
    S('hitGlow', 'Glow', 0, 4, .01, { off: 1, idle: 0, working: 1 }, { fmt: offOr(times) }),
    S('hitChance', 'Chance', 0, 1, .01, { off: .35, idle: 1, working: .35 }, { fmt: v => `${Math.round(v * 100)} % of hits`, when: p => p.hitGlow > 0 }),
    S('hitSize', 'Size', .2, 4, .01, { off: 1, idle: 3.32, working: 1 }, { fmt: times, when: p => p.hitGlow > 0 }),
    S('hitLife', 'Fade', .05, 2, .01, { off: .5, idle: .19, working: .5 }, { fmt: v => `${v.toFixed(2)} s`, when: p => p.hitGlow > 0 }),
    sel('hitColor', 'Colour', [[0, 'Blue-white'], [1, 'Warm']], 1, { when: p => p.hitGlow > 0 }),
    { sub: 'Arcs', hint: 'more with bloom, hits and bursts' },
    S('arcRate', 'How often', 0, 8, .05, { off: 0, idle: 8, working: 1.6 }, { fmt: v => v < .01 ? 'off' : `about ${v.toFixed(1)} a second` }),
    sel('arcTarget', 'Jump', ARC_TARGETS, 0, { when: p => p.arcRate > 0 }),
    S('arcLength', 'Reach', .05, 1.5, .01, { off: .5, idle: .29, working: .5 }, { fmt: length, when: p => p.arcRate > 0 }),
    S('arcJitter', 'Jaggedness', 0, 3, .01, { off: 1, idle: 3, working: 1 }, { fmt: times, when: p => p.arcRate > 0 }),
    S('arcBranch', 'Branches', 0, 1, .01, { off: .4, idle: 1, working: .4 }, { fmt: v => v < .01 ? 'none' : num(v), when: p => p.arcRate > 0 }),
    S('arcBright', 'Brightness', 0, 4, .01, { off: 1, idle: 4, working: 1 }, { fmt: times, when: p => p.arcRate > 0 }),
    S('arcWidth', 'Thickness', .2, 4, .01, { off: 1, idle: 1.52, working: 1 }, { fmt: times, when: p => p.arcRate > 0 }),
    sel('arcColor', 'Colour', [[0, 'Blue-white'], [1, 'Warm']], 0, { when: p => p.arcRate > 0 }),
    S('flicker', 'Interference', 0, 3, .01, { off: .5, idle: 3, working: .5 }, { fmt: v => v < .01 ? 'none' : times(v), when: p => p.arcRate > 0 }),
    { note: 'Interference: while arcs burn, the bloom and the core’s light stutter.', when: p => p.arcRate > 0 },
  ] },
  { id: 'mood', label: 'Mood', icon: 'mood', items: [
    S('power', 'Brightness', 0, 1.6, .01, { off: .16, idle: 1.6, working: 1.1 }),
    S('energy', 'Energy', 0, 1.5, .01, { off: 0, idle: .25, working: 1 },
      { fmt: v => `${v < .1 ? 'asleep' : v < .4 ? 'calm' : v < .8 ? 'lively' : v < 1.2 ? 'busy' : 'frantic'} · tempo ×${tempoOf(v).toFixed(2)}` }),
    { note: 'The tempo of everything that moves: the turning shell, wisps, swirls, dust, the air, core spiral, sparks, sheen and stitch light. The other speed sliders are relative to it.' },
    S('lit', 'Background glow', 0, 2, .01, { off: 0, idle: 1, working: 1.75 }),
    { note: 'The warm glow of her light on the background behind her.' },
  ] },
  { id: 'breath', label: 'Breathing', icon: 'breath', off: ['breathDepth'], items: [
    S('breathDepth', 'Depth', 0, 3, .01, { off: .6, idle: 3, working: 1 }, { fmt: offOr(times) }),
    S('breathRate', 'Rate', 0, 3, .01, { off: 1, idle: .55, working: 1.37 }, { fmt: v => v < .02 ? 'held' : `${(5.2 / v).toFixed(1)} s in and out` }),
    S('breathIn', 'In-breath share', .1, .9, .01, .42, { fmt: v => `${Math.round(v * 100)} % in · ${Math.round(100 - v * 100)} % out` }),
    S('breathHoldIn', 'Hold at the top', 0, 4, .05, 0, { fmt: v => v < .01 ? 'none' : `${v.toFixed(2)} s` }),
    S('breathHoldOut', 'Hold at the bottom', 0, 4, .05, 0, { fmt: v => v < .01 ? 'none' : `${v.toFixed(2)} s` }),
    { note: 'What breathes, and how much, is under Responses: by default everything does.' },
  ] },
  { id: 'pulse', label: 'Taps &amp; bursts', icon: 'pulse', off: ['pulse', 'flareEvery'], items: [
    S('pulse', 'Tap strength', 0, 3, .01, { off: .6, idle: 1, working: 1 }, { fmt: offOr(times) }),
    { note: 'Tap the orb (without dragging): she swells in greeting, and a soft shockwave runs out through her.' },
    { sub: 'Bursts', hint: 'everything flares at once' },
    S('flareEvery', 'How often', 0, 30, .5, { off: 0, idle: 8, working: 4 }, { fmt: v => v <= 0 ? 'only on Burst now' : `about every ${v} s` }),
    S('flareLen', 'Length', .2, 4, .05, 1, { fmt: v => `${v.toFixed(1)} s`, when: bursting }),
    S('flareAmount', 'Burst strength', 0, 3, .01, .8, { fmt: v => `up to +${Math.round(v * 100)} %` }),
    { button: 'burstNow', label: 'Burst now', when: bursting },
    { note: 'A burst flashes in the core, sends a shockwave out through the air and the plates, and flares every part by its Burst response.', when: bursting },
  ] },
  { id: 'responses', label: 'Responses', icon: 'responses', items: [
    { note: 'How strongly each part follows the breath, a tap and a burst. 1 is the usual amount, 0 is none. The bars at the top show the drivers live.' },
    { responses: true },
  ] },
  { id: 'backdrop', label: 'Background', icon: 'backdrop', off: [], items: [
    B('backdrop', 'Globe lines', 0, 3, .01, .13, { fmt: v => v < .01 ? 'hidden' : times(v) }),
    { note: 'Faint lines of latitude and longitude around her that turn with the whole orb (right-drag), so you can see which way the scene is turned.' },
    B('orbY', 'Orb height', .25, .65, .005, .5, { fmt: v => Math.abs(v - .5) < .003 ? 'centred' : `${Math.round(v * 100)} % from the top` }),
  ] },
  { id: 'performance', label: 'Performance', icon: 'performance', items: [
    sel('quality', 'Quality', [[0, 'Auto: High, Low when frames are slow'], [1, 'High: volume rays, every particle'], [2, 'Low: screen rays, fewer particles']], 0),
    sel('resolution', 'Resolution', [[0, 'Auto: fewer pixels when frames are slow'], [2, 'Sharp · 2×'], [1.5, '1.5×'], [1, '1×'], [.75, '0.75× (fastest)']], 0),
    { note: 'Auto starts at High and as sharp as the screen (up to 2×), then lowers the resolution, and finally the quality, while the frame rate stays low. What is in use is shown top right.' },
  ] },
];

// the response sliders, as state values (their own page lays them out as a table)
const RESPONSE_ITEMS = RESPONSES.flatMap(({ row, label }) => DRIVERS.map(([d, dl]) =>
  S(rxKey(row, d), `${label} · ${dl}`, 0, 4, .01, 1, { fmt: v => v < .01 ? 'none' : times(v), row, driver: d })));

// ---------------------------------------------------------------- derived
const flat = items => items.flatMap(it => it.fold ? [it, ...flat(it.items)] : [it]);
/** Every value, by key: { key, label, min, max, step, def, build, options, group, ... }. */
export const PARAMS = {};
for (const g of GROUPS) for (const it of flat(g.items)) if (it.key) {
  if (PARAMS[it.key]) throw new Error(`schema: ${it.key} twice`);
  PARAMS[it.key] = { ...it, group: g.id, build: !!it.build };
}
for (const it of RESPONSE_ITEMS) PARAMS[it.key] = { ...it, group: 'responses', build: false };

export const STATE_KEYS = Object.keys(PARAMS).filter(k => !PARAMS[k].build);
export const BUILD_KEYS = Object.keys(PARAMS).filter(k => PARAMS[k].build);
export const REBUILDS_SHELL = BUILD_KEYS.filter(k => PARAMS[k].rebuild);

const defOf = (p, st) => typeof p.def === 'object' ? p.def[st] : p.def;
/** The defaults: { off: {..}, idle: {..}, working: {..} } for the state values, and the build values. */
export const STATE_DEFAULTS = Object.fromEntries(STATES.map(st => [st, Object.fromEntries(STATE_KEYS.map(k => [k, defOf(PARAMS[k], st)]))]));
export const BUILD_DEFAULTS = Object.fromEntries(BUILD_KEYS.map(k => [k, PARAMS[k].def]));
// Off rests: no tap or burst response wakes the energy there
for (const d of ['tap', 'burst']) STATE_DEFAULTS.off[rxKey('energy', d)] = .3;
// Idle breathes deep: the orb swells and opens, the core glows and the air moves strongly with each breath
Object.assign(STATE_DEFAULTS.idle, { rx_swell_breath: 3.25, rx_open_breath: 2.69, rx_core_breath: 3.59, rx_air_breath: 3.33 });

/** The groups that have an on/off switch, and what they switch off (drawn as 0 in the frame; the presets are kept). */
export const GROUP_OFF = Object.fromEntries(GROUPS.filter(g => g.off).map(g => [g.id, g.off]));

/** Keep a value inside its slider's range (and a select to one of its options). */
export function clampParam(key, v) {
  const p = PARAMS[key];
  v = +v;
  if (!p || !Number.isFinite(v)) return undefined;
  if (p.options) return p.options.some(([o]) => +o === v) ? v : undefined;
  return Math.min(p.max, Math.max(p.min, v));
}
