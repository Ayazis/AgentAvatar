// The Tune panel's controls, group by group: what each slider is called, its range, and how its value reads.
// Keys are preset values (see config.js DEFAULTS) or build settings (TUNE_DEFAULTS); the panel tells them apart.
import { SHAPES } from '../rosie/plates.js';
import { aliveOf, MAX_RIBBONS, MAX_WISPS } from '../rosie/config.js';
import { FLOW_MODES, FLOW_AXES, ARC_TARGETS } from '../rosie/parts/flow.js';

// When a control does something: `when(p, t)` gets the preset on screen (p) and the build settings (t). A control whose
// `when` is false would have no effect under the current settings, so the panel hides it (see Panel.#showWhen).
const metal = (p, t) => +t.shellMaterial > 0;
const flakes = (p, t) => metal(p, t) && !+t.metalSheet;
const sheet = (p, t) => metal(p, t) && !!+t.metalSheet;
const awake = p => aliveOf(p.power) > 0;                    // Brightness above Off's level: ribbons and swirl dust are drawn
const ribbonsOn = p => awake(p) && Math.round(p.ribCount) > 0;
const scarfOn = (p, t) => !!+t.showScarf;
const scarfCode = (p, t) => scarfOn(p, t) && !!+t.scarfMode;
const boosting = (p, t) => p.flareAmount > 0 && Object.values(t.flareOn).some(Boolean);

const pace = v => v < .05 ? 'still' : v < .45 ? 'very slow' : v < .8 ? 'slow' : v < 1.3 ? 'normal' : v < 2.2 ? 'fast' : 'very fast';
const times = v => `× ${v.toFixed(2)}`;
const off = v => v < .01 ? 'off' : times(v);
const paced = v => `${pace(v)} · ${v.toFixed(2)}`;
const length = v => `${v < .35 ? 'short' : v < .7 ? 'medium' : 'long'} · ${Math.round(v * 100)} %`;
const count = (one, many) => v => `${Math.round(v)} ${Math.round(v) === 1 ? one : many}`;
const particles = v => `${Math.round(v)} particles`;
export const num = v => v.toFixed(2);

// tempoOf is passed in so this file stays free of the renderer
export const controls = tempoOf => nest([
  { group: 'Shell', icon: 'shell', onoff: 'shell', items: [
    { sub: 'Material' },
    { select: 'shellMaterial', label: '', bare: true, options: [[0, 'Denim'], [1, 'Brushed steel'], [2, 'Gold'], [3, 'Copper']] },
    { sub: 'Metal', when: metal },
    { select: 'metalSheet', label: 'Made of', options: [[0, 'Flakes'], [1, 'One sheet per plate']], when: metal },
    { slider: 'flakeSize', label: 'Flake size', min: 1, max: 8, step: .05, fmt: times, when: flakes },
    { slider: 'flakeAmount', label: 'Flake amount', min: .05, max: 1, step: .01, fmt: v => `${Math.round(v * 100)} % of the points`, when: flakes },
    { slider: 'metalShine', label: 'Shine', min: 0, max: 3, step: .01, fmt: times, when: metal },
    { slider: 'metalPolish', label: 'Polish', min: .2, max: 4, step: .01, fmt: v => `${v < .6 ? 'satin' : v < 1.6 ? 'polished' : 'mirror'} · ${v.toFixed(2)}`, when: metal },
    { slider: 'metalHammer', label: 'Hammering', min: 0, max: .8, step: .01, fmt: v => v < .01 ? 'flat' : num(v), when: metal },
    { slider: 'metalBrush', label: 'Brushed streaks', min: 0, max: .9, step: .01, fmt: v => v < .01 ? 'none' : num(v), when: metal },
    { slider: 'metalSparkle', label: 'Sparkle', min: 0, max: 4, step: .01, fmt: times, when: flakes },
    { slider: 'metalGlow', label: 'Glow', min: 0, max: 5, step: .01, fmt: v => v < .01 ? 'none' : times(v), when: metal },
    { note: 'Fewer, bigger flakes read as scales; more, smaller ones as smooth sheet metal. Polish sharpens the reflections, Hammering tilts each flake its own way.', when: flakes },
    { note: 'Polish sharpens the reflections, Hammering ripples the sheet.', when: sheet },
    { sub: 'Plates' },
    { slider: 'shellOpacity', label: 'Opacity', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'see-through' : v > .99 ? 'solid' : `${Math.round(v * 100)} % solid` },
    { slider: 'shellSize', label: 'Size', min: .5, max: 1.8, step: .01, fmt: times },
    { slider: 'open', label: 'Opening', min: 0, max: 1.6, step: .01, fmt: v => v < .01 ? 'sealed' : `${Math.round(v * 100)} % open` },
    { select: 'petalLayout', label: 'Hinges', options: [[1, 'Pinwheel: overlap like roof tiles'], [0, 'Random: any edge (may pass through)']] },
    { slider: 'petal', label: 'Petal opening', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'straight out' : `${Math.round(v * 100)} % petal`, when: p => p.open > 0 },
    { note: 'How the plates open: straight out along their centres at 0, swinging out on a hinge like petals at 100 %. Angle deviation adds the swing as well.', when: p => p.open > 0 },
    { slider: 'tilt', label: 'Angle deviation', min: 0, max: 45, step: .5, fmt: v => v < .25 ? 'aligned' : `up to ${v.toFixed(1)}°` },
    { slider: 'spin', label: 'Turn speed', min: 0, max: 1.2, step: .005, fmt: v => `${pace(v / .12)} · ${v.toFixed(2)}` },
    { sub: 'Geometry' },
    { slider: 'count', stepper: true, label: 'Plate count', min: 0, max: 40, step: 1, fmt: v => Math.round(v) < 1 ? 'no plates' : `${Math.round(v)}${{ 4: ' · tetrahedron', 6: ' · cube', 8: ' · octahedron', 12: ' · dodecahedron', 20: ' · icosahedron' }[Math.round(v)] || ''}` },
    { select: 'shape', label: 'Plate shape', options: SHAPES },
    { slider: 'shapeSize', label: 'Shape size', min: .4, max: 1.6, step: .01, fmt: v => `× ${v.toFixed(2)}${v >= 1.25 ? ' · cut by its neighbours' : ''}`, when: (p, t) => +t.shape !== 0 },
    { select: 'solidPlates', label: 'Plates are', options: [[1, 'Solid: through the gaps only'], [0, 'Ghosts: pass straight through']] },
    { slider: 'gap', label: 'Plate gap', min: .005, max: .12, step: .005, fmt: v => v.toFixed(3) },
    { slider: 'density', label: 'Density', min: .3, max: 8, step: .05, fmt: times },
    { note: 'More density lays more particles in each plate. Above 2 it is for big screens and zooming in; rebuilding takes a moment.' },
  ] },
  { group: 'Core &amp; rays', icon: 'core', onoff: 'core', items: [
    { slider: 'core', label: 'Core glow', min: 0, max: 2.5, step: .01 },
    { lockRays: 'Core rays and hem rays follow core glow' },
    { sub: 'Core rays', hint: 'through the gaps' },
    { select: 'rayModel', label: 'Ray model', options: [[1, 'Volume: real shafts in 3D haze'], [0, 'Screen: smeared from the core']] },
    { slider: 'rayAmount', label: 'Shafts (screen)', min: 2, max: 14, step: 1, stepper: true, fmt: v => `${Math.round(v)} · ${v < 4 ? 'broad' : v < 9 ? 'mixed' : 'fine'}`, when: (p, t) => !+t.rayModel && p.rays > 0 },
    { slider: 'rays', label: 'Intensity', min: 0, max: 3, step: .01 },
    { slider: 'rayLength', label: 'Length', min: .1, max: 1, step: .01, fmt: length, when: p => p.rays > 0 },
    { slider: 'raySoft', label: 'Shadow softness', min: 0, max: 2, step: .01, fmt: v => v < .01 ? 'hard' : times(v), when: (p, t) => +t.rayModel && p.rays > 0 },
    { sub: 'Hem rays', hint: 'from the plate edges' },
    { slider: 'hemAmount', label: 'Amount', min: 0, max: 1, step: .01, fmt: v => `${Math.round(v * 100)} % of the edge`, when: p => p.hemRays > 0 },
    { slider: 'hemRays', label: 'Intensity', min: 0, max: 3, step: .01 },
    { slider: 'hemLength', label: 'Length', min: .1, max: 1, step: .01, fmt: length, when: p => p.hemRays > 0 },
  ] },
  { group: 'Particles &amp; glow', icon: 'particles', onoff: 'particles', items: [
    { slider: 'size', label: 'Particle size', min: .4, max: 2.5, step: .01, fmt: times },
    { slider: 'bloom', label: 'Bloom', min: 0, max: 1.6, step: .005 },
    { slider: 'plateBloom', label: 'Plate bloom', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'rims only' : times(v) },
    { note: 'How much the plates facing you glow, also with Bloom at 0. Their rims glow with the Bloom slider.' },
  ] },
  { group: 'Wisps', icon: 'wisps', onoff: 'wisps', items: [
    { note: 'Smoky wisps of light curling round the core and through the seams: a bright head with fine strands fanning out behind it.' },
    { slider: 'swirls', label: 'Wisps', min: 0, max: MAX_WISPS, step: 1, stepper: true, fmt: count('wisp', 'wisps') },
    { slider: 'wispBright', label: 'Brightness', min: 0, max: 3, step: .01, when: p => Math.round(p.swirls) > 0 },
    { slider: 'swirlReach', label: 'Wisp reach', min: .6, max: 2, step: .01, fmt: v => `× ${v.toFixed(2)}`, when: p => Math.round(p.swirls) > 0 },
    { slider: 'swirlSpeed', label: 'Wisp speed', min: 0, max: 3, step: .01, fmt: paced, when: p => Math.round(p.swirls) > 0 },
  ] },
  { group: 'Per wisp settings', parent: 'wisps', items: [
    { note: 'No wisps to tune: set Wisps above 0.', when: p => Math.round(p.swirls) < 1 },
    { note: 'Each wisp on its own: every value multiplies the shared one under Wisps (1 = as shared).' },
    ...Array.from({ length: MAX_WISPS }, (_, i) => {
      const n = i + 1, when = p => Math.round(p.swirls) >= n;
      return [
        { sub: `Wisp ${n}`, when },
        { slider: `wisp${n}Bright`, label: 'Brightness', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `wisp${n}Speed`, label: 'Speed', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `wisp${n}Reach`, label: 'Reach', min: .5, max: 1.6, step: .01, fmt: times, when },
      ];
    }).flat(),
  ] },
  { group: 'Swirls &amp; swirl dust', icon: 'ribbons', onoff: 'ribbons', items: [
    { note: 'No swirls or swirl dust while Brightness (in Mood) is at Off’s level, 0.16 or lower: raise it to tune them.', when: p => !awake(p) },
    { sub: 'Swirls', hint: 'from the main console', when: awake },
    { slider: 'ribCount', label: 'Count', min: 0, max: MAX_RIBBONS, step: 1, stepper: true, fmt: count('swirl', 'swirls'), when: awake },
    { slider: 'ribAmount', label: 'Amount', min: 0, max: 4000, step: 50, fmt: particles, when: ribbonsOn },
    { slider: 'ribBright', label: 'Brightness', min: 0, max: 3, step: .01, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { slider: 'ribSpeed', label: 'Speed', min: 0, max: 4, step: .01, fmt: paced, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { slider: 'ribWidthMin', label: 'Width min', min: 0, max: 3, step: .01, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { slider: 'ribWidthMax', label: 'Width max', min: 0, max: 3, step: .01, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { slider: 'ribOrbitMin', label: 'Orbit size min', min: .5, max: 1.8, step: .01, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { slider: 'ribOrbitMax', label: 'Orbit size max', min: .5, max: 1.8, step: .01, when: p => ribbonsOn(p) && p.ribAmount > 0 },
    { sub: 'Swirl dust', when: awake },
    { slider: 'dustAmount', label: 'Amount', min: 0, max: 3000, step: 50, fmt: particles, when: awake },
    { slider: 'dustBright', label: 'Brightness', min: 0, max: 3, step: .01, when: p => awake(p) && p.dustAmount > 0 },
    { slider: 'dustSpeed', label: 'Speed', min: 0, max: 4, step: .01, fmt: paced, when: p => awake(p) && p.dustAmount > 0 },
  ] },
  { group: 'Per swirl settings', parent: 'ribbons', items: [
    { note: 'No swirls to tune: raise Brightness (in Mood) above Off’s level and set Swirls above 0.', when: p => !(ribbonsOn(p) && p.ribAmount > 0) },
    { note: 'Each swirl on its own: every value multiplies the shared one under Swirls & swirl dust (1 = as shared).' },
    ...Array.from({ length: MAX_RIBBONS }, (_, i) => {
      const n = i + 1, when = p => ribbonsOn(p) && p.ribAmount > 0 && Math.round(p.ribCount) >= n;
      return [
        { sub: `Swirl ${n}`, when },
        { slider: `rib${n}Bright`, label: 'Brightness', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `rib${n}Speed`, label: 'Speed', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `rib${n}WidthMin`, label: 'Width min', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `rib${n}WidthMax`, label: 'Width max', min: 0, max: 3, step: .01, fmt: times, when },
        { slider: `rib${n}OrbitMin`, label: 'Orbit size min', min: 0.5, max: 1.6, step: .01, fmt: times, when },
        { slider: `rib${n}OrbitMax`, label: 'Orbit size max', min: 0.5, max: 1.6, step: .01, fmt: times, when },
        { slider: `rib${n}Amount`, label: 'Amount share', min: 0, max: 2, step: .01, fmt: times, when },
      ];
    }).flat(),
  ] },
  { group: 'Flow', icon: 'flow', onoff: 'flow', items: [
    { sub: 'The core as a vacuum' },
    { select: 'flowMode', label: 'Mode', options: FLOW_MODES },
    { select: 'flowAxis', label: 'Axis', options: FLOW_AXES },
    { slider: 'flowStrength', label: 'Strength', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'still' : times(v) },
    { slider: 'flowSwirl', label: 'Spiral', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'straight' : times(v) },
    { note: 'Breathe mode: the breath sets the way it goes. How much the flow swells with the breath in the other modes is under Breathing.' },
    { sub: 'Flow dust' },
    { slider: 'flowAmount', label: 'Amount', min: 0, max: 20000, step: 100, fmt: particles },
    { slider: 'flowSpeed', label: 'Speed', min: 0, max: 4, step: .01, fmt: paced, when: p => p.flowAmount > 0 },
    { slider: 'flowBright', label: 'Brightness', min: 0, max: 3, step: .01, when: p => p.flowAmount > 0 },
    { slider: 'flowTrail', label: 'Streaks', min: 0, max: 4, step: .01, fmt: v => v < .01 ? 'dots only' : times(v), when: p => p.flowAmount > 0 },
    { sub: 'What else follows it' },
    { slider: 'flowSparks', label: 'Sparks', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'ignore it' : times(v) },
    { slider: 'flowRibbons', label: 'Swirls & swirl dust bend', min: 0, max: 2, step: .01, fmt: v => v < .01 ? 'ignore it' : times(v) },
    { slider: 'flowPull', label: 'Wisps bend', min: 0, max: 2, step: .01, fmt: v => v < .01 ? 'ignore it' : times(v) },
  ] },
  { group: 'Physics', icon: 'physics', onoff: 'physics', items: [
    { sub: 'The air', hint: 'each one off at 0' },
    { slider: 'flowTurb', label: 'Turbulence', min: 0, max: 2, step: .01, fmt: off },
    { slider: 'shellDrag', label: 'Shell drags the air', min: 0, max: 3, step: .01, fmt: off },
    { slider: 'flowStir', label: 'Pointer stirs', min: 0, max: 3, step: .01, fmt: off },
    { slider: 'flowShock', label: 'Shockwave', min: 0, max: 3, step: .01, fmt: off },
    { sub: 'The flow dust' },
    { slider: 'flowInertia', label: 'Inertia', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'off' : num(v) },
    { slider: 'flowBounce', label: 'Bounce off plates', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'off' : num(v), when: p => p.flowInertia > 0 },
    { slider: 'flowHeat', label: 'Heat rises', min: 0, max: 2, step: .01, fmt: off },
    { sub: 'The orb' },
    { slider: 'recoil', label: 'Recoil', min: 0, max: 3, step: .01, fmt: off },
    { note: 'Shockwaves and a jolt come with every boost and tap; recoil also pushes her against the flow. Bounce needs Inertia. These ride the Flow group: with Flow off they do nothing.' },
  ] },
  { group: 'Hits &amp; arcs', icon: 'electric', onoff: 'electric', items: [
    { sub: 'Hits', hint: 'small flashes where wisps and swirls run across a plate' },
    { slider: 'hitGlow', label: 'Glow', min: 0, max: 4, step: .01, fmt: v => v < .01 ? 'off' : times(v) },
    { slider: 'hitChance', label: 'Chance', min: 0, max: 1, step: .01, fmt: v => `${Math.round(v * 100)} % of hits`, when: p => p.hitGlow > 0 },
    { slider: 'hitSize', label: 'Size', min: .2, max: 4, step: .01, fmt: times, when: p => p.hitGlow > 0 },
    { slider: 'hitLife', label: 'Fade', min: .05, max: 2, step: .01, fmt: v => `${v.toFixed(2)} s`, when: p => p.hitGlow > 0 },
    { select: 'hitColor', label: 'Colour', options: [[0, 'Blue-white'], [1, 'Warm']], when: p => p.hitGlow > 0 },
    { sub: 'Arcs', hint: 'more with bloom and fresh hits' },
    { slider: 'arcRate', label: 'How often', min: 0, max: 8, step: .05, fmt: v => v < .01 ? 'off' : `about ${v.toFixed(1)} a second` },
    { select: 'arcTarget', label: 'Jump', options: ARC_TARGETS, when: p => p.arcRate > 0 },
    { slider: 'arcLength', label: 'Reach', min: .05, max: 1.5, step: .01, fmt: length, when: p => p.arcRate > 0 },
    { slider: 'arcJitter', label: 'Jaggedness', min: 0, max: 3, step: .01, fmt: times, when: p => p.arcRate > 0 },
    { slider: 'arcBranch', label: 'Branches', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'none' : num(v), when: p => p.arcRate > 0 },
    { slider: 'arcBright', label: 'Brightness', min: 0, max: 4, step: .01, fmt: times, when: p => p.arcRate > 0 },
    { slider: 'arcWidth', label: 'Thickness', min: .2, max: 4, step: .01, fmt: times, when: p => p.arcRate > 0 },
    { select: 'arcColor', label: 'Colour', options: [[0, 'Blue-white'], [1, 'Warm']], when: p => p.arcRate > 0 },
    { slider: 'flicker', label: 'Interference', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'none' : times(v), when: p => p.arcRate > 0 },
    { note: 'Interference: while arcs burn, the bloom, core light and floor glow stutter.', when: p => p.arcRate > 0 },
  ] },
  { group: 'Mood', icon: 'mood', onoff: 'mood', items: [
    { slider: 'power', label: 'Brightness', min: 0, max: 1.6, step: .01 },
    { slider: 'energy', label: 'Energy', min: 0, max: 1.5, step: .01,
      fmt: v => `${v < .1 ? 'asleep' : v < .4 ? 'calm' : v < .8 ? 'lively' : v < 1.2 ? 'busy' : 'frantic'} · tempo ×${tempoOf(v).toFixed(2)}` },
    { note: 'The tempo of everything that moves: the turning shell, wisps, swirls, dust, core spiral, sparks, sheen and stitch light. Higher also brings more sparks. The other speed sliders are relative to it.' },
    { slider: 'halo', label: 'Halo dust', min: 0, max: 5, step: .01 },
    { note: 'The fine dust orbiting the shell. Swirl dust (under Swirls) is the loose dust the swirls sweep along.' },
  ] },
  { group: 'Breathing', icon: 'breath', onoff: 'breath', items: [
    { sub: 'The breath' },
    { slider: 'breathDepth', label: 'Depth', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'off' : times(v) },
    { slider: 'breathRate', label: 'Rate', min: 0, max: 3, step: .01, fmt: v => v < .02 ? 'held' : `${(5.2 / v).toFixed(1)} s in and out` },
    { slider: 'breathIn', label: 'In-breath share', min: .1, max: .9, step: .01, fmt: v => `${Math.round(v * 100)} % in · ${Math.round(100 - v * 100)} % out` },
    { slider: 'breathHoldIn', label: 'Hold at the top', min: 0, max: 4, step: .05, fmt: v => v < .01 ? 'none' : `${v.toFixed(2)} s` },
    { slider: 'breathHoldOut', label: 'Hold at the bottom', min: 0, max: 4, step: .05, fmt: v => v < .01 ? 'none' : `${v.toFixed(2)} s` },
    { note: 'Depth scales everything below; Rate is the speed of the in and out, the holds come on top.' },
    { sub: 'What breathes', hint: '1 is the usual amount, 0 is off' },
    { slider: 'breathSwell', label: 'Orb swells', min: 0, max: 10, step: .01, fmt: off },
    { slider: 'breathPlates', label: 'Plates part', min: 0, max: 10, step: .01, fmt: off },
    { slider: 'breathCore', label: 'Core brightens', min: 0, max: 5, step: .01, fmt: off },
    { slider: 'breathRays', label: 'Rays brighten', min: 0, max: 5, step: .01, fmt: off },
    { slider: 'breathHalo', label: 'Halo dust brightens', min: 0, max: 5, step: .01, fmt: off },
    { slider: 'breathGlow', label: 'Bloom swells', min: 0, max: 10, step: .01, fmt: off },
    { slider: 'breathRibbons', label: 'Swirls widen', min: 0, max: 5, step: .01, fmt: off },
    { slider: 'breathScarf', label: 'Scarf light', min: 0, max: 5, step: .01, fmt: off },
    { slider: 'flowBreath', label: 'Flow swells', min: 0, max: 2, step: .01, fmt: off },
    { note: 'Flow swells: in the Flow modes other than Breathe, the pull grows on the in-breath. In Breathe mode the breath sets the way the air goes.' },
  ] },
  { group: 'Pulse &amp; random boosts', icon: 'pulse', onoff: 'pulse', items: [
    { slider: 'pulse', label: 'Tap pulse', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'off' : times(v) },
    { note: 'How strongly she swells in greeting when you tap the orb (without dragging): core, rays, bloom, dust and swirls rise for a moment, and the shell opens a little.' },
    { sub: 'Random boosts', hint: 'a value rises for a moment' },
    { slider: 'flareEvery', label: 'How often', min: 0, max: 30, step: .5, fmt: v => v <= 0 ? 'off' : `about every ${v} s` },
    { slider: 'flareLen', label: 'Length', min: .2, max: 4, step: .05, fmt: v => `${v.toFixed(1)} s`, when: boosting },
    { slider: 'flareAmount', label: 'Strength', min: 0, max: 3, step: .01, fmt: v => `up to +${Math.round(v * 100)} %` },
    { flares: { bloom: 'Bloom', core: 'Core glow', rays: 'Core rays', hemRays: 'Hem rays', open: 'Opening', swirls: 'Wisps',
                ribBright: 'Swirls', dustBright: 'Swirl dust', energy: 'Energy' } },
    { button: 'boostNow', label: 'Boost now', when: boosting },
  ] },
  { group: 'Scarf', icon: 'scarf', onoff: 'scarf', items: [
    { select: 'showScarf', label: 'Scarf', options: [[1, 'Shown'], [0, 'Hidden']] },
    { select: 'scarfMode', label: 'Scarf light', options: [[1, 'Code: lit by the orb'], [0, 'Painted: lit / bright images']], when: scarfOn },
    { slider: 'scarfLight', label: 'Scarf light strength', min: 0, max: 2.5, step: .01, when: scarfCode },
    { slider: 'scarfRelief', label: 'Relief', min: 0, max: 4, step: .01, fmt: v => v < .01 ? 'flat' : times(v), when: scarfOn },
    { note: 'How strongly the folds, weave and stitching catch the light. 1 is the light alone; higher also shades the fabric itself.', when: scarfCode },
    { note: 'Painted: only above 1 does anything, shading the fabric itself.', when: (p, t) => scarfOn(p, t) && !scarfCode(p, t) },
    { sub: 'Lit by', when: scarfCode },
    { slider: 'scarfCore', label: 'Core glow', min: 0, max: 3, step: .01, fmt: times, when: scarfCode },
    { slider: 'scarfRays', label: 'Rays', min: 0, max: 3, step: .01, fmt: times, when: scarfCode },
    { slider: 'scarfBloom', label: 'Bloom', min: 0, max: 3, step: .01, fmt: times, when: scarfCode },
    { slider: 'scarfDots', label: 'Particles', min: 0, max: 3, step: .01, fmt: times, when: scarfCode },
    { note: 'Each follows its source: brighter core glow, rays or bloom in the orb lights the scarf more by the same amount.', when: scarfCode },
    { slider: 'scarfShimmer', label: 'Scarf shimmer', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'steady' : num(v), when: scarfCode },
    { note: 'How much the core’s flicker and passing sparks and wisps flash on the folds.', when: scarfCode },
    { slider: 'lit', label: 'Light level', min: 0, max: 2, step: .01 },
    { note: 'The warm glow on the floor; on the painted scarf also which image: 0 unlit, 1 lit, 2 bright.', when: (p, t) => scarfOn(p, t) && !scarfCode(p, t) },
    { note: 'The warm glow on the floor behind her.', when: (p, t) => !scarfOn(p, t) || scarfCode(p, t) },
  ] },
  { group: 'Background', icon: 'backdrop', onoff: 'backdrop', items: [
    { slider: 'backdrop', label: 'Globe lines', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'hidden' : times(v) },
    { note: 'Faint lines of latitude and longitude around her that turn with the whole orb (right-drag), so you can see which way the scene is turned. The brighter ring is level with the floor; the spike marks up.' },
  ] },
  { group: 'Performance', icon: 'performance', items: [
    { select: 'resolution', label: 'Resolution', options: [[0, 'Auto: fewer pixels when frames are slow'], [2, 'Sharp · 2×'], [1.5, '1.5×'], [1, '1×'], [.75, '0.75× (fastest)']] },
    { note: 'Auto starts as sharp as the screen (up to 2×) and steps down when the frame rate drops, but only while that makes it faster. The resolution in use is shown next to the frame rate, top right.' },
  ] },
]);

// A group with `parent` is a fold inside its parent's page, not a menu item of its own: a header that opens and
// closes it, then its items, each marked with the fold it belongs to (see Panel).
function nest(groups) {
  const out = groups.filter(g => !g.parent);
  for (const g of groups.filter(g => g.parent)) {
    const host = out.find(h => h.onoff === g.parent), fold = g.parent + 'Fold';
    host.items.push({ fold, label: g.group }, ...g.items.map(it => ({ ...it, inFold: fold })));
  }
  return out;
}

