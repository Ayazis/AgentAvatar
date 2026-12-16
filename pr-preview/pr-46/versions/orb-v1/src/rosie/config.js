// Layout, the per-state presets and the build settings. Every number here is something the panel can change.

// ---------------------------------------------------------------- layout
export const ORB_Y = .315;   // orb centre, fraction of stage height from the top
export const ORB_R = .24;    // shell radius, fraction of stage height
export const FOV = 30;
export const DIST = 1 / (Math.tan(FOV * Math.PI / 360) * 2 * ORB_R);   // camera distance that gives that radius

/** The most swirls (ribbons, see parts/ribbons.js) and wisps (parts/swirls.js) the sliders go to. */
export const MAX_RIBBONS = 10, MAX_WISPS = 10;
const PER_RIBBON = Object.fromEntries(Array.from({ length: MAX_RIBBONS }, (_, i) =>
  ['Bright', 'Speed', 'WidthMin', 'WidthMax', 'OrbitMin', 'OrbitMax', 'Amount'].map(k => [`rib${i + 1}${k}`, 1])).flat());
const PER_WISP = Object.fromEntries(Array.from({ length: MAX_WISPS }, (_, i) =>
  ['Bright', 'Speed', 'Reach'].map(k => [`wisp${i + 1}${k}`, 1])).flat());

// ---------------------------------------------------------------- states
// Each state is a full preset: every value it has is on a slider, and the panel edits the state on screen.
// Switching state glides every value to the other preset. Presets are saved in this browser.
export const STATES = ['off', 'idle', 'working'];

const SHARED = {
  shellOpacity: 1, shellSize: 1, tilt: 0, petal: 0, size: 1, bloom: 1, rayLength: .85, raySoft: .5, rayAmount: 7, hemLength: .85, hemAmount: 1, swirlSpeed: 1, swirlReach: 1, wispBright: 1, scarfLight: 1, scarfShimmer: 1,
  plateBloom: 1, scarfCore: 1, scarfRays: 1, scarfBloom: 1, scarfDots: 1,
  breathRate: 1, breathDepth: 1, breathIn: .42, breathHoldIn: 0, breathHoldOut: 0,
  breathSwell: 1, breathPlates: 1, breathCore: 1, breathHalo: 1, breathRays: 1, breathGlow: 1, breathRibbons: 1, breathScarf: 1, pulse: 1, flareEvery: 8, flareLen: 1, flareAmount: .8,
  ribCount: 3, ribAmount: 1500, ribSpeed: 1, ribBright: 1, ribWidthMin: 1, ribWidthMax: 1, ribOrbitMin: 1, ribOrbitMax: 1,
  dustAmount: 700, dustSpeed: 1, dustBright: 1,
  ...PER_RIBBON, ...PER_WISP,   // per ribbon (Swirl details): rib1Bright .. rib10Amount, × the shared values
  // the flow (the core as a vacuum), the hits on the plates and the arcs: see parts/flow.js
  flowStrength: 1, flowAmount: 1600, flowSpeed: 1.4, flowSwirl: .7, flowBreath: .6, flowBright: 1.4, flowTrail: 1.5, flowInertia: .5, flowStir: 1, flowShock: 1, recoil: 1, flowTurb: .3, shellDrag: 1, flowHeat: .5, flowBounce: .4, flowSparks: .5, flowPull: .3, flowRibbons: .3,
  hitChance: .35, hitGlow: 1, hitSize: 1, hitLife: .5,
  arcRate: .8, arcLength: .5, arcJitter: 1, arcBranch: .4, arcBright: 1, arcWidth: 1, flicker: .5,
};
export const DEFAULTS = {
  off:     { ...SHARED, breathDepth: .6, pulse: .6, flareEvery: 0, open: 0, spin: .058, core: .05, rays: .02, hemRays: .45, swirls: 0,
             power: .16, halo: .12, energy: 0, lit: 0, bloom: .7, flowStrength: .25, flowAmount: 400, arcRate: 0 },
  idle:    { ...SHARED, open: .32, spin: .12, core: 1, rays: .66, hemRays: .66, swirls: 3, power: 1, halo: .7, energy: .25, lit: 1 },
  working: { ...SHARED, breathRate: 1.37, flareEvery: 4, ribSpeed: 1.07, ribWidthMin: 1.25, ribWidthMax: 1.25, dustSpeed: 1.07, dustBright: 1.6,
             flowStrength: 1.4, arcRate: 1.6, open: 1, spin: .156, core: 1.55, rays: 2, hemRays: 1.3, swirls: 7, power: 1.1, halo: 1.15, energy: 1, lit: 1.75 },
};

// ---------------------------------------------------------------- build settings
// These belong to the build, not to a state: the same in every state.
export const FLARE_TARGETS = ['bloom', 'core', 'rays', 'hemRays', 'open', 'swirls', 'ribBright', 'dustBright', 'energy'];
export const TUNE_DEFAULTS = {
  backdrop: .5, showScarf: 1, scarfMode: 1, scarfRelief: 1, rayModel: 1, count: 6, shape: 0, shapeSize: 1, gap: .03, density: 1, solidPlates: 1, shellMaterial: 0, flakeSize: 3.6, flakeAmount: .4,
  petalLayout: 1, flowMode: 2, flowAxis: 0, hitColor: 0, arcTarget: 3, arcColor: 0,
  resolution: 0, metalSheet: 0, metalShine: 1, metalPolish: 1, metalHammer: .22, metalBrush: .45, metalSparkle: 1, metalGlow: 1,
  groupOn: { shell: true, core: true, particles: true, wisps: true, ribbons: true, mood: true, pulse: true, scarf: true, backdrop: true, flow: true, physics: true, breath: true, electric: true },
  flareOn: { bloom: true, core: true, rays: true, hemRays: true, open: false, swirls: true, ribBright: true, dustBright: true, energy: false },
};
// The on/off switch beside each group in the Tune panel. Off, a group's preset values are drawn as 0 (the presets
// themselves are kept); the shell is rebuilt with no plates and the scarf is hidden (see Orb.js).
export const GROUP_OFF = {
  shell: [], core: ['core', 'rays', 'hemRays'], particles: ['bloom', 'plateBloom'], wisps: ['swirls'], ribbons: ['ribBright', 'dustBright'],
  mood: ['halo'], breath: ['breathDepth'], pulse: ['pulse', 'flareEvery'], scarf: [], backdrop: [],
  flow: ['flowStrength', 'flowAmount', 'flowSparks', 'flowPull', 'flowRibbons'],
  physics: ['flowInertia', 'flowStir', 'flowShock', 'recoil', 'flowTurb', 'shellDrag', 'flowHeat', 'flowBounce'], electric: ['hitGlow', 'arcRate', 'flicker'],
};
export const REBUILDS_SHELL = ['gap', 'density', 'count', 'shape', 'shapeSize', 'petalLayout'];

export const STORE = 'rosie-particle-orb-presets-v4';   // v4: the shell is solid by default
export const OLD_STORE = 'rosie-particle-orb-presets-v3';   // carried over into v4, with the shell made solid

// Energy is the tempo of everything that moves: x1 at Idle's 0.25, about x0.5 asleep, about x2.4 at 1.
export const tempoOf = e => (.35 + 1.3 * e) / .675;

// How awake she is, from Brightness: 0 when off, 1 at Idle and above.
export const aliveOf = power => Math.min(1, Math.max(0, (power - .16) / .84));
