// The Tune panel's controls, group by group: what each slider is called, its range, and how its value reads.
// Keys are preset values (see config.js DEFAULTS) or build settings (TUNE_DEFAULTS); the panel tells them apart.
import { SHAPES } from '../rosie/plates.js';

const pace = v => v < .05 ? 'still' : v < .45 ? 'very slow' : v < .8 ? 'slow' : v < 1.3 ? 'normal' : v < 2.2 ? 'fast' : 'very fast';
const paced = v => `${pace(v)} · ${v.toFixed(2)}`;
const length = v => `${v < .35 ? 'short' : v < .7 ? 'medium' : 'long'} · ${Math.round(v * 100)} %`;
const count = (one, many) => v => `${Math.round(v)} ${Math.round(v) === 1 ? one : many}`;
const particles = v => `${Math.round(v)} particles`;
const times = v => `× ${v.toFixed(2)}`;
export const num = v => v.toFixed(2);

// tempoOf is passed in so this file stays free of the renderer
export const controls = tempoOf => [
  { group: 'Shell', items: [
    { select: 'shellMaterial', label: 'Material', options: [[0, 'Denim'], [1, 'Brushed steel'], [2, 'Gold'], [3, 'Copper']] },
    { sub: 'Metal', hint: 'steel, gold and copper only' },
    { select: 'metalSheet', label: 'Made of', options: [[0, 'Flakes'], [1, 'One sheet per plate']] },
    { slider: 'flakeSize', label: 'Flake size', min: 1, max: 8, step: .05, fmt: times },
    { slider: 'flakeAmount', label: 'Flake amount', min: .05, max: 1, step: .01, fmt: v => `${Math.round(v * 100)} % of the points` },
    { slider: 'metalShine', label: 'Shine', min: 0, max: 3, step: .01, fmt: times },
    { slider: 'metalPolish', label: 'Polish', min: .2, max: 4, step: .01, fmt: v => `${v < .6 ? 'satin' : v < 1.6 ? 'polished' : 'mirror'} · ${v.toFixed(2)}` },
    { slider: 'metalHammer', label: 'Hammering', min: 0, max: .8, step: .01, fmt: v => v < .01 ? 'flat' : num(v) },
    { slider: 'metalBrush', label: 'Brushed streaks', min: 0, max: .9, step: .01, fmt: v => v < .01 ? 'none' : num(v) },
    { slider: 'metalSparkle', label: 'Sparkle', min: 0, max: 4, step: .01, fmt: times },
    { slider: 'metalGlow', label: 'Glow', min: 0, max: 5, step: .01, fmt: v => v < .01 ? 'none' : times(v) },
    { note: 'Fewer, bigger flakes read as scales; more, smaller ones as smooth sheet metal (Flake size and amount do nothing on One sheet). Polish sharpens the reflections, Hammering tilts each flake its own way.' },
    { sub: 'All plates' },
    { slider: 'shellOpacity', label: 'Opacity', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'see-through' : v > .99 ? 'solid' : `${Math.round(v * 100)} % solid` },
    { slider: 'open', label: 'Opening', min: 0, max: 1.6, step: .01, fmt: v => v < .01 ? 'sealed' : `${Math.round(v * 100)} % open` },
    { slider: 'tilt', label: 'Angle deviation', min: 0, max: 45, step: .5, fmt: v => v < .25 ? 'aligned' : `up to ${v.toFixed(1)}°` },
    { slider: 'spin', label: 'Turn speed', min: 0, max: 1.2, step: .005, fmt: v => `${pace(v / .12)} · ${v.toFixed(2)}` },
    { slider: 'count', label: 'Plates', min: 2, max: 40, step: 1, fmt: v => `${Math.round(v)}${{ 4: ' · tetrahedron', 6: ' · cube', 8: ' · octahedron', 12: ' · dodecahedron', 20: ' · icosahedron' }[Math.round(v)] || ''}` },
    { select: 'shape', label: 'Plate shape', options: SHAPES },
    { slider: 'shapeSize', label: 'Shape size', min: .4, max: 1.6, step: .01, fmt: v => `× ${v.toFixed(2)}${v >= 1.25 ? ' · cut by its neighbours' : ''}` },
    { note: 'Shape size is for the drawn shapes: Cells always fill their cell, so it does nothing there.' },
    { select: 'solidPlates', label: 'Plates are', options: [[1, 'Solid: through the gaps only'], [0, 'Ghosts: pass straight through']] },
    { slider: 'gap', label: 'Plate gap', min: .005, max: .12, step: .005, fmt: v => v.toFixed(3) },
    { slider: 'density', label: 'Density', min: .3, max: 8, step: .05, fmt: times },
    { note: 'More density lays more particles in each plate. Above 2 it is for big screens and zooming in; rebuilding takes a moment.' },
  ] },
  { group: 'Mechanism', items: [
    { slider: 'mech', label: 'Presence', min: 0, max: 1, step: .01, fmt: v => v < .01 ? 'hidden' : v > .99 ? 'solid' : `${Math.round(v * 100)} % solid` },
    { slider: 'mechSpeed', label: 'Speed', min: 0, max: 3, step: .01, fmt: paced },
    { slider: 'seedGlow', label: 'Seeds &amp; lenses', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'dark' : times(v) },
    { note: 'Gears, axles and armillary bands inside the shell, and seed strands: catheters threaded with seeds, and a hot source stepping from seed to seed. Below solid, the particles show through the metal.' },
  ] },
  { group: 'Core &amp; rays', items: [
    { slider: 'core', label: 'Core glow', min: 0, max: 2.5, step: .01 },
    { lockRays: 'Core rays follow core glow' },
    { sub: 'Core rays', hint: 'through the gaps' },
    { select: 'rayModel', label: 'Ray model', options: [[1, 'Volume: real shafts in 3D haze'], [0, 'Screen: smeared from the core']] },
    { slider: 'rayAmount', label: 'Shafts (screen)', min: 2, max: 14, step: 1, fmt: v => `${Math.round(v)} · ${v < 4 ? 'broad' : v < 9 ? 'mixed' : 'fine'}` },
    { slider: 'rays', label: 'Intensity', min: 0, max: 3, step: .01 },
    { slider: 'rayLength', label: 'Length', min: .1, max: 1, step: .01, fmt: length },
    { sub: 'Hem rays', hint: 'from the plate edges' },
    { slider: 'hemAmount', label: 'Amount', min: 0, max: 1, step: .01, fmt: v => `${Math.round(v * 100)} % of the edge` },
    { slider: 'hemRays', label: 'Intensity', min: 0, max: 3, step: .01 },
    { slider: 'hemLength', label: 'Length', min: .1, max: 1, step: .01, fmt: length },
  ] },
  { group: 'Particles &amp; glow', items: [
    { slider: 'size', label: 'Particle size', min: .4, max: 2.5, step: .01, fmt: times },
    { slider: 'swirls', label: 'Swirls', min: 0, max: 7, step: 1, fmt: count('wisp', 'wisps') },
    { slider: 'swirlSpeed', label: 'Swirl speed', min: 0, max: 3, step: .01, fmt: paced },
    { slider: 'bloom', label: 'Bloom', min: 0, max: 1.6, step: .005 },
    { slider: 'plateBloom', label: 'Plate bloom', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'rims only' : times(v) },
    { note: 'How much the plates facing you glow in the bloom. Their rims glow anyway.' },
  ] },
  { group: 'Ribbons &amp; swirl dust', items: [
    { sub: 'Ribbons', hint: 'from the main console' },
    { slider: 'ribCount', label: 'Count', min: 0, max: 3, step: 1, fmt: count('ribbon', 'ribbons') },
    { slider: 'ribAmount', label: 'Amount', min: 0, max: 4000, step: 50, fmt: particles },
    { slider: 'ribBright', label: 'Brightness', min: 0, max: 3, step: .01 },
    { slider: 'ribSpeed', label: 'Speed', min: 0, max: 4, step: .01, fmt: paced },
    { slider: 'ribWidth', label: 'Width', min: 0, max: 3, step: .01 },
    { slider: 'ribOrbit', label: 'Orbit size', min: .5, max: 1.8, step: .01 },
    { sub: 'Swirl dust' },
    { slider: 'dustAmount', label: 'Amount', min: 0, max: 3000, step: 50, fmt: particles },
    { slider: 'dustBright', label: 'Brightness', min: 0, max: 3, step: .01 },
    { slider: 'dustSpeed', label: 'Speed', min: 0, max: 4, step: .01, fmt: paced },
  ] },
  { group: 'Mood', items: [
    { slider: 'power', label: 'Brightness', min: 0, max: 1.6, step: .01 },
    { slider: 'energy', label: 'Energy', min: 0, max: 1.5, step: .01,
      fmt: v => `${v < .1 ? 'asleep' : v < .4 ? 'calm' : v < .8 ? 'lively' : v < 1.2 ? 'busy' : 'frantic'} · tempo ×${tempoOf(v).toFixed(2)}` },
    { note: 'The tempo of everything that moves: the turning shell, swirls, ribbons, dust, core spiral, sparks, sheen and stitch light. Higher also brings more sparks. The other speed sliders are relative to it.' },
    { slider: 'halo', label: 'Dust', min: 0, max: 2, step: .01 },
    { slider: 'breathRate', label: 'Breathing rate', min: 0, max: 3, step: .01, fmt: v => v < .02 ? 'held' : `${(5.2 / v).toFixed(1)} s per breath` },
    { slider: 'breathDepth', label: 'Breathing depth', min: 0, max: 3, step: .01 },
    { note: 'One breath takes about 5 seconds at rate 1. Depth sets how much the shell, core, dust, rays, ribbons and scarf light swell with it.' },
  ] },
  { group: 'Pulse &amp; random boosts', items: [
    { slider: 'pulse', label: 'Tap pulse', min: 0, max: 3, step: .01 },
    { note: 'Tap the orb (without dragging) to greet her.' },
    { sub: 'Random boosts', hint: 'a value rises for a moment' },
    { slider: 'flareEvery', label: 'How often', min: 0, max: 30, step: .5, fmt: v => v <= 0 ? 'off' : `about every ${v} s` },
    { slider: 'flareLen', label: 'Length', min: .2, max: 4, step: .05, fmt: v => `${v.toFixed(1)} s` },
    { slider: 'flareAmount', label: 'Strength', min: 0, max: 3, step: .01, fmt: v => `up to +${Math.round(v * 100)} %` },
    { flares: { bloom: 'Bloom', core: 'Core glow', rays: 'Core rays', hemRays: 'Hem rays', open: 'Opening', swirls: 'Swirls',
                ribBright: 'Ribbons', dustBright: 'Swirl dust', energy: 'Energy' } },
    { button: 'boostNow', label: 'Boost now' },
  ] },
  { group: 'Scarf', items: [
    { select: 'showScarf', label: 'Scarf', options: [[1, 'Shown'], [0, 'Hidden']] },
    { select: 'scarfMode', label: 'Scarf light', options: [[1, 'Code: lit by the orb'], [0, 'Painted: lit / bright images']] },
    { slider: 'scarfLight', label: 'Scarf light strength', min: 0, max: 2.5, step: .01 },
    { slider: 'scarfRelief', label: 'Relief', min: 0, max: 4, step: .01, fmt: v => v < .01 ? 'flat' : times(v) },
    { note: 'How strongly the folds, weave and stitching catch the light. 1 is the light alone; higher also shades the fabric itself.' },
    { sub: 'Lit by', hint: 'code light only' },
    { slider: 'scarfCore', label: 'Core glow', min: 0, max: 3, step: .01, fmt: times },
    { slider: 'scarfRays', label: 'Rays', min: 0, max: 3, step: .01, fmt: times },
    { slider: 'scarfBloom', label: 'Bloom', min: 0, max: 3, step: .01, fmt: times },
    { slider: 'scarfDots', label: 'Particles', min: 0, max: 3, step: .01, fmt: times },
    { note: 'Each follows its source: brighter core glow, rays or bloom in the orb lights the scarf more by the same amount.' },
    { slider: 'scarfShimmer', label: 'Scarf shimmer', min: 0, max: 3, step: .01, fmt: v => v < .01 ? 'steady' : num(v) },
    { note: 'How much the core’s flicker and passing sparks and wisps flash on the folds.' },
    { slider: 'lit', label: 'Painted light level', min: 0, max: 2, step: .01 },
    { note: 'Painted mode only: 0 unlit, 1 lit, 2 bright.' },
  ] },
  { group: 'Performance', items: [
    { select: 'resolution', label: 'Resolution', options: [[0, 'Auto: fewer pixels when frames are slow'], [2, 'Sharp · 2×'], [1.5, '1.5×'], [1, '1×'], [.75, '0.75× (fastest)']] },
    { note: 'Auto starts as sharp as the screen (up to 2×) and steps down when the frame rate drops, but only while that makes it faster. The resolution in use is shown next to the frame rate, top right.' },
  ] },
];
