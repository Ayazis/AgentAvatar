# Rosie — AI presence avatar

A shell of stippled denim plates around a burning particle core, in three.js (WebGL2). Rosie v2 is the rebuild of the
particle orb on one state model, one particle simulation on the GPU and one render pipeline, so everything she does
(breathing, a tap, a burst, a state change) runs through every part of her. Why and how: [docs/plans/rebuild-plan.md](docs/plans/rebuild-plan.md).

```
npm install
npm run dev        # http://localhost:8770 (the checks: http://localhost:8770/checks.html)
npm test           # unit tests (brain, settings)
npm run build      # the site, into _site/
```

## Layout

| Folder | What's in it |
|---|---|
| `index.html`, `src/main.js` | The page: Rosie on the canvas, the Tune panel beside her |
| `src/rosie/Rosie.js` | Rosie herself, and the API to use her in a page (below). Runs each frame in a fixed order |
| `src/rosie/brain/` | **The state model.** `schema.js`: every slider, declared once. `settings.js`: the saved presets (v1 settings carried over). `brain.js`: the glide, the drivers (breath, tap, burst) and the frame |
| `src/rosie/world/` | **What moves.** `plates.js` + `shell.js`: the plates, their motion and the walls (one definition, JS and GLSL). `air.js`: the air every particle lives in. `paths.js`: the swirls' paths. `sim.js`: the one GPU particle simulation |
| `src/rosie/render/` | **What is drawn.** `stage.js`: the render pipeline. `common.js`: sprites and plate hiding. One file per layer: `plates`, `core`, `particles`, `wisps`, `arcs`, `rays`, `backdrop`; `quality.js`: Auto resolution and the High / Low tier |
| `src/ui/` | The Tune panel (built from the schema), pointer and touch input, zoom, full screen, demos |
| `src/checks.js`, `checks.html` | Checks that need a GPU: shaders compile, JS and GLSL agree, no NaN, a burst moves everything, the frame budget |
| `tests/` | Unit tests (`npm test`), run on every push |
| `docs/reference/` | v1's look, captured, to compare v2 with |
| `versions/` | Every earlier version, one page each. `versions/orb-v1/` is the particle orb as it was at build 86 |
| `assets/`, `tools/` | Artwork and the build scripts for the earlier versions (the jacket, the scarf, Blender) |

## How a frame runs

1. **Brain** (`brain.js`): every value glides towards the preset of the state she is in; the drivers run (the breath,
   the swell of a tap, the flare of a burst); the frame is resolved: a fresh set of values with each part's
   **response** to each driver applied (the Responses page of the Tune panel). Nothing changes values in place.
2. **World**: the turn and drag, the air (flow, turbulence, the pointer, **shockwaves** from taps and bursts), the
   plates (they open, breathe, and rock on their springs when a shockwave reaches them), the swirls' paths, the wisps'
   heads, and then the **simulation**: one GPU pass moves the swirls, swirl dust, flow dust, sparks and halo dust,
   all in the same air, against the same walls, leaving hit flashes where they strike a plate.
3. **Drawing** (`stage.js`): the plate view (how near the nearest plate is at each pixel), the hem mask, the rays
   (volume on High, screen on Low), then the picture, bloomed, over the background.

**What's in front of what**: every layer looks itself up in the plate view and hides what is behind a plate, as much
as the shell is solid (`plateHide` in `common.js`). There is no draw order to keep track of: a new layer just calls
`plateHide` in its shader.

**To add a slider**: add it to `GROUPS` in `schema.js` (its range, readout, default per state, and `when` it does
something), then read it from the frame (`F.v.yourKey`). It appears in the panel, is saved, copied and pasted. To make
a new part respond to the breath, taps and bursts, add a row to `RESPONSES` and use its push in `resolve`.

## Using Rosie in an app

```js
import { Rosie } from './src/rosie/Rosie.js';
const rosie = await Rosie.create(canvas);   // starts running; { autostart: false } to start it yourself
rosie.setState('working');                  // 'off' | 'idle' | 'working'
rosie.tap();                                // greet her
rosie.burst();                              // everything flares, a shockwave runs out
rosie.pause(); rosie.resume(); rosie.destroy();
```

Several Rosies can share a page. Her settings are kept in the browser (`localStorage`, `rosie-v2-settings`), or pass
your own: `Rosie.create(canvas, { settings: new Settings(storage) })`.

## Live version

Every push to `main` is tested, built and published by `.github/workflows/pages.yml` to the `gh-pages` branch, which
GitHub Pages serves at https://ayazis.github.io/AgentAvatar/ (pull requests get a preview under `/pr-preview/pr-N/`).
Don't push to `gh-pages` by hand; it is overwritten on each deploy.
