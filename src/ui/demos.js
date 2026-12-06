// Demos: ready-made combinations of settings that show off one feature each. Picking one replaces the settings
// (Idle and Working get the same overrides on top of their defaults; Off stays as it is). Written in v1's shape
// ({ preset, tune }), which the settings carry over. Copy settings first to keep your own.
export const DEMOS = [
  { name: 'Physics playground', about: 'No swirls, ribbons or arcs: the sparks and halo dust riding the air hard, with every physics mechanic on. Tap, spin her.',
    preset: { flowStrength: .9, flowSparks: 1.5, flowHalo: 1.5, swirls: 0, flareEvery: 6,
              flowTurb: .5, shellDrag: 1.5, flowShock: 1.5, recoil: 1.2 },
    tune: { flowMode: 2, groupOn: { wisps: false, ribbons: false, dust: false, electric: false } } },
  { name: 'Wind tunnel', about: 'A strong dipole stream: the air in, through the core and round again.',
    preset: { flowStrength: 2.2, flowSwirl: .3, flowSparks: 1.5, flowHalo: 1.2, swirls: 2, arcRate: 0 },
    tune: { flowMode: 2, flowAxis: 0 } },
  { name: 'Whirlpool', about: 'The core sucks and the air spirals in like water down a drain, dragging the sparks with it.',
    preset: { flowStrength: 1.6, flowSwirl: 2.5, flowSparks: 1.5, flowRibbons: 1.2 },
    tune: { flowMode: 0, flowAxis: 1 } },
  { name: 'Deep breaths', about: 'Breathe mode: in on the in-breath, out on the out-breath.',
    preset: { breathRate: .7, breathDepth: 1.6, flowBreath: 1.5, flowStrength: 1.4 },
    tune: { flowMode: 3 } },
  { name: 'Shockwaves', about: 'A burst every second or two: a pressure ring blasts the dust out and she recoils. Tap her too.',
    preset: { flareEvery: 1.5, flareAmount: 1.2, flowShock: 3, recoil: 3, flowStrength: .6 },
    tune: {} },
  { name: 'Electric storm', about: 'Arcs everywhere, hits on every plate, the glow stuttering, with shockwaves on top.',
    preset: { arcRate: 4, arcBranch: .9, arcLength: .9, arcBright: 1.4, hitChance: .8, hitGlow: 2, flicker: 1.2, flareEvery: 2, flowShock: 2, recoil: 2, flowStrength: 1.4, swirls: 7 },
    tune: { arcTarget: 3 } },
  { name: 'Wandering magnet', about: 'The dipole axis drifts slowly; sparks, swirls and wisps all bend with the field.',
    preset: { flowStrength: 1.5, flowRibbons: 1.5, flowPull: 1.5, flowSparks: 1.5 },
    tune: { flowMode: 2, flowAxis: 3 } },
];
