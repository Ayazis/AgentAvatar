# Rosie — AI presence console

Open `index.html` through a local server (ES modules don't load from `file://`):

```
python tools/serve.py
```

(`python -m http.server 8765` works too, but the browser may keep old copies of the modules after you change them.)

then go to http://localhost:8765.

## Layout

The latest version is the particle orb over the scarf, in `index.html` + `src/` + `styles/`. Every earlier version is in `versions/`.

| Folder | What's in it |
|---|---|
| `index.html` | Page markup: the canvas and the Tune panel's frame |
| `styles/` | `base.css` (page and stage), `panel.css` (Tune panel) |
| `src/main.js` | Entry point: wires the orb, its input and the panel together; exposes `window.rosieOrb` for capture and testing |
| `src/rosie/` | The particle orb (three.js from unpkg). See below |
| `src/ui/` | The Tune panel: `controls.js` lists every control (label, range, how its value reads), `panel.js` builds and wires them |
| `assets/base/` | Scarf base images (`scarf-unlit`, `-lit`, `-bright`, `-normal`, `-reach`) built from `assets/source/rosie-scarf-*.png` |
| `assets/` | Also the jacket artwork used by `versions/presence-console/` (`atlas.webp`, `depth.webp`, `bounds.bin`, `poses.json`, `knot/`, `scarf/`, `hoodie/`) |
| `assets/source/` | Inputs for the builds: ChatGPT's artwork, masks and poses |
| `tools/build_poses.py` | Rebuilds the jacket assets from `assets/source/` (`python tools/build_poses.py [scale] [centreY]`) |
| `tools/scarf_normals.py` | Builds the scarf normal map |
| `tools/knot/` | Blender knot animation (motion approved, look not started). See [tools/knot/README.md](tools/knot/README.md) |
| `tools/orb/` | Blender builds of the armillary orb (renders go to `tools/orb/out/`, not committed) |
| `versions/` | Every earlier and experimental version. Open `versions/index.html` for the overview |
| `versions/presence-console/` | The previous modular jacket console (its own `index.html`, `src/`, `styles/`) |

## The particle orb, file by file

| File | What it does |
|---|---|
| `src/rosie/config.js` | Layout, the presets for Off / Idle / Working, build settings, `tempoOf` |
| `src/rosie/settings.js` | `Settings`: presets, build settings and live values, saved in the browser |
| `src/rosie/Orb.js` | `Orb`: renderer, scene graph and the frame loop; the order of the render passes |
| `src/rosie/parts/` | The particle layers: `shell.js` (plates, hems, stitches), `core.js` (spiral and heart), `dust.js` (halo and sparks), `swirls.js`, `ribbons.js` (ribbons and swirl dust) |
| `src/rosie/plates.js` | Where the plates sit and their shape: any count (regular solids at 4, 6, 8, 12, 20), cells or round, polygon and petal shapes |
| `src/rosie/barrier.js` | The plates as solid walls: swirls, sparks, ribbons, dust and halo only cross the shell through the gaps |
| `src/rosie/sprites.js` | The shared glowing point sprite, common uniforms, geometry helpers, seeded random |
| `src/rosie/rays.js` | Light shafts through the gaps and off the hems |
| `src/rosie/lightBuffer.js` | The orb drawn small, so the scarf can be lit by it |
| `src/rosie/scarf.js` | The background and scarf pass (painted or lit in code) |
| `src/rosie/motion.js` | Breathing, the tap pulse and random boosts |
| `src/rosie/input.js` | Drag to turn, tap to greet |

### What's in front of what

The particles are additive sprites that **don't write depth**, so what hides what is set by the draw order
(`renderOrder`, low first) and by the few things that do write depth. Within one frame of the main pass:

| Order | What | Writes depth | Why |
|---|---|---|---|
| -20 | Backdrop globe lines (`backdrop.js`) | no | behind everything |
| -10 | Plate backing (`shell.js`), at Opacity 100 % only | yes | hides what is behind a plate: the core, inner particles, the far side |
| 0 | Core, rays light, and the **inside half** of every particle layer | no | drawn before the plates' sheets, so the sheets tint it and the backing hides it |
| 5 | Plate sheets ("film", `shell.js`) | no | lays the plate's dark tint over everything drawn so far that's behind it… and over anything else drawn so far |
| 6 | Plate glow sprites (the denim) | yes | on top of their sheet |
| 7 | The **outside half** of every particle layer, hits, arc lines | no | after the plates, so particles in front of the denim show in front of it |

The split into halves is `splitAtShell` in `sprites.js`: each layer gets a twin, and the vertex shader drops a point
from one of the two depending on whether it is inside or outside the shell (`uShellC`, `uShellR`, set every frame in
`Orb.frame`). **A new particle layer that can be outside the shell must go through `splitAtShell`** (or, if it is
always outside, get `renderOrder = 7`); drawn in one go at 0, the plate sheets paint over its front half and it looks
as if it runs behind the denim. Its vertex shader must set `gl_Position = projectionMatrix * mv;` for the split to hook in.

The plates are also solid walls for the particles (`barrier.js`): moving particles slide to a seam (`constrain`,
`follow`), shader-placed ones keep to their side (`keepSide`), and the swirls' trails are pushed back out when a
moving plate sweeps over them (`pushOut`).

To add a slider: add its default to `DEFAULTS` (per state) or `TUNE_DEFAULTS` (shared) in `config.js`, add a line to `src/ui/controls.js`, and read it from `live` (or `tune`) where it's used. If it only does something under some settings (a metal-only slider, say), give it a `when(preset, tune)`: the panel hides it whenever that is false, so every slider shown has an effect.

## Using the presence console in an app

The jacket console keeps its API in `versions/presence-console/src/rosie/`:

```js
import { Rosie } from './versions/presence-console/src/rosie/Rosie.js';
const rosie = await Rosie.create(canvas);
rosie.setState('working');   // 'off' | 'idle' | 'working'
rosie.setIntensity(.4);      // intensity 0…1 (setLevel still works)
rosie.pause(); rosie.resume(); rosie.destroy();
```

## Live version

Every push to `main` is published by `.github/workflows/pages.yml` to the `gh-pages` branch, which GitHub Pages serves at https://ayazis.github.io/AgentAvatar/. Only the runtime files go out (`index.html`, `src/`, `styles/`, `versions/`, `assets/` without `assets/source/`). Don't push to `gh-pages` by hand; it is overwritten on each deploy.
