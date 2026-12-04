# Rosie: code assessment and rebuild plan

> **Status, 4 Dec 2026 (build 88):** rebuilt on `claude/rosie-v2`, steps 0 to 7 and part of 8. Not done: type
> checking (step 1); the comparison with v1's reference frames is by eye, side by side, not an automated screenshot
> test; the Low tier has not been tried on a phone yet; old branches and the jacket assets are left as they are.
> Two decisions changed while building, see "Changed while building" at the end.
> Measured on the same machine, same window (1012 x 675 at 1.25x): a whole frame (CPU and GPU) takes **1.8 ms** in v2
> against **~20 ms** in v1; the CPU's share is **0.7 ms** against **12.6 ms**. `checks.html` passes: every shader
> compiles, JS and GLSL agree, no NaN at the sliders' extremes, and a burst moves the swirls, swirl dust, flow dust,
> sparks, halo dust, plates and wisps.

Written at build 86 (main, 4 Dec 2026). Covers the particle orb in `index.html` + `src/`, not the older versions in `versions/`.

## In one paragraph

Rosie looks good, and a lot of the work behind the look is worth keeping: the plate and denim shaders, the scarf
lighting, the volume rays, the warm-up and auto resolution. What feels disconnected comes from the **skeleton**, not
the organs. Every feature was added as a separate layer with its own sliders, and then wired to the others one by one
inside `Orb.frame`. Nothing in the code describes *what Rosie is feeling or doing*: there are only 188 slider values per
state. A rebuild should keep the shaders and the look, and replace the skeleton with three shared things that every
part plugs into: **one state model** (her mood and events), **one particle simulation**, and **one render pipeline**.

## Goals, and how we'll know

The rebuild is done when all three hold. Each has a check, so it isn't a matter of feeling alone.

| Goal | What it means | How we check it |
|---|---|---|
| **Fewer bugs** | A change in one part can't quietly break another; problems show up before you see them | Screenshot tests against the v1 reference frames on every push; type checking; a test that every shader compiles within the GPU's limits; a test that no frame produces NaN values; no code that changes shared values mid-frame |
| **Runs more efficiently** | Smooth on a laptop at full quality, and on a phone at Low | A frame-time budget per Quality level measured in a test run (target: 60 fps on High on a laptop, 30+ on Low on a phone), and the CPU's share of a frame shown in the FPS readout. The heavy per-particle work moves from JavaScript to the GPU |
| **Everything affects everything** | A burst, a tap, a breath or a state change is felt by *every* part: all particles, the plates, the core, the rays | Every part has a row in the response table with defaults above 0 for every driver and event; a test fires a burst and a breath and checks that every layer's output changed |

### What "everything affects everything" looks like

Not everything flashing at the same moment: that reads as a brightness change, not as one body. It should feel like
**cause and effect travelling through her**:

- **A burst** starts in the core (a flash), travels outwards as a shockwave through the air, scatters the dust and
  bends the swirls as it passes, knocks each plate outward and sets it wobbling as the wave reaches it, flares the rays
  through the widened gaps, then everything settles back.
- **Breathing** is the same air moving: on the in-breath the air is drawn towards the core, the particles drift in
  with it, the plates close a little and the core gathers light; on the out-breath it all flows out again, the plates
  part, the rays lengthen.
- **A state change** runs through the same chain more slowly: Working speeds up the air, so everything in it speeds up.

This comes from the shared air (one flow field that every particle rides) and the response table: the burst and the
breath are events on the drivers *and* forces in the air. The response sliders set how strongly each part takes part,
so it never turns into mush.

## The numbers

| | |
|---|---|
| History | 243 commits in 14 days, builds 1 → 86, 3 direction changes (Muse particles → painted jacket → particle orb) |
| Code | ~4,300 lines / 263 KB of JS in `src/` (long, dense lines); the biggest files are `flow.js` (31 KB), `shell.js` (31 KB), `controls.js` (24 KB), `Orb.js` (22 KB) |
| Settings | **188 values per state** × 3 states, plus 30 build settings and 13 group switches |
| Of which | 100 are per-swirl / per-wisp multipliers (`rib1Bright` … `wisp10Reach`) |
| Tune panel | 102 sliders, 14 selects, 27 explanatory notes, 13 groups |
| "Model" switches | 9 selects that pick between two or more ways of doing the same thing (see below) |
| Tests | none; no build step, no type checking; three.js r160 from unpkg |
| Branches | 45 remote branches, 41 already merged |

## What works well (keep this)

- **States as presets that glide.** Off / Idle / Working as full presets, with every value easing to the next state,
  is a good core idea. Keep it, but on top of a smaller, meaningful set of values (see Plan, step 2).
- **The shaders.** Plate stipple and hems, the denim and metal looks, the scarf lighting, the volume rays. These are
  the look you like and they can be ported almost as they are.
- **Production touches.** Warm-up before the first frame (`Orb.start`), auto resolution, the shader-error box, the FPS
  readout, the build number. Keep all of them.
- **Data-driven panel.** `controls.js` as a list, and `when()` hiding controls that do nothing: right idea, keep it.
- **`window.rosieOrb.step()`**: stepping the animation by hand is the start of a test harness.
- **Documentation.** The README's draw-order table and the comments explain *why*, which made this assessment easy.

## What makes it feel disconnected

### 1. Nothing describes Rosie herself, only her layers

Each part (shell, core, halo, sparks, swirls, ribbons, flow dust, hits, arcs, rays, scarf, backdrop) reads its own raw
slider values. Where parts *do* respond to each other, it is a hand-made wire:

- Breathing has a separate strength slider for each thing that breathes (`breathPlates`, `breathCore`, `breathHalo`,
  `breathRays`, `breathGlow`, `breathRibbons`, `breathScarf`, `breathSwell`).
- The tap pulse raises a fixed list of keys by fixed amounts (`PULSE` in `motion.js`); random boosts pick one key at
  random from `FLARE_TARGETS`.
- How much each layer lights the scarf is a hard-coded weight list in `Orb.js` (`lightLayers`).
- The scarf's core light is assembled in `Orb.frame` from `core × power × breath × heart flicker × scarfCore × 2.1`.
- Hits are wired in by assignment: `sparks.hits = swirls.hits = ribbons.hits = this.hits`.

So when you add a feature, it reacts to nothing until someone wires it up, and each wire is one-off. That is exactly
"features that don't feel connected". A character feels alive when *one* inner state (calm, alert, busy, startled)
shows through everything at once.

### 2. A flat bag of 188 values, mutated during the frame

- `settings.live` is one object that every part reads. During a frame it is changed in place: switched-off groups
  are set to 0, boosts multiply values, then both are put back at the end (`boosts.restore`, `Object.assign(live,
  offSaved)`). This works only because of the exact order of the lines in `Orb.frame`; a part that reads `live` at
  another moment sees other numbers.
- Names have drifted: *ribbons* are called **Swirls** in the panel, *swirls* are called **Wisps**, the keys are still
  `rib*` and `swirl*`. `settings.js` already carries migrations for renamed keys and two storage versions.
- Preset values and build settings are told apart only by which object they live in.

### 3. `Orb.js` does everyone's work

`Orb.frame` (~130 lines) eases the values, applies group switches, runs breathing, boosts, flow, physics, the drag
and throw maths, the recoil spring, the material switch, the metal uniforms, the bloom high-pass weights, the arc
flicker, and sets a dozen of the scarf's uniforms itself. Each new feature added lines here, so every feature touches the
same file and the same order of operations: the place where most regressions came from.

### 4. The plates are implemented three times

The plate geometry and the "plates are walls" rule exist in:

- JavaScript: `PlateLayout.margin` and `Barrier.constrain / follow / pushOut` (CPU particles),
- GLSL: `MARGIN_GLSL` and `BARRIER_GLSL keepSide` (shader particles, volume rays),
- and per layer, a texture of plate matrices rebuilt and inverted on the CPU every frame (`Barrier.update`).

A change to how plates move (petals, hinges, tilt lift: builds 36, 86) has to stay in step across all three.

### 5. Three different kinds of particle

- **Moved on the CPU** in JavaScript loops: flow dust (up to 20,000 points, each checked against the plates every
  frame), sparks, ribbons.
- **Placed by the shader**: core, halo.
- **History textures**: the swirls' trails.

Each kind needed its own way to respect the plates, react to the flow, leave hits and split at the shell. Physics
(build 75–77) had to be added per kind. One simulation that all particles share would get flow, walls, inertia,
turbulence and hits once, for everything.

### 6. Draw order is held together by convention

The particles don't write depth, so what is in front is decided by `renderOrder` (−20 … 7) and by `splitAtShell`,
which clones every particle layer into an inside and outside twin and patches its shader by searching for the text
`gl_Position = projectionMatrix * mv;`. Every new layer must follow the convention or it looks as if it runs behind
the denim (build 57). This was a reasonable fix late on; designed up front it would be part of the pipeline, not a
rule each layer has to remember.

### 7. Experiments were never decided

These selects each keep two or more complete implementations alive, and each one doubles what has to be checked
after a change:

| Setting | Options |
|---|---|
| Ray model | Volume (3D) / Screen (smear) |
| Scarf mode | Painted / lit in code |
| Shell material | Denim / steel / gold / copper |
| Metal made of | Flakes / one sheet |
| Plates are | Solid / ghosts |
| Hinges | Pinwheel / random |
| Flow mode | In / Out / Dipole / Breathe |
| Flow axis | Up / towards you / sideways / wandering |
| Plate shape | 7 shapes, at any count 0–40 |

Plus 9 demos, which are themselves combinations of these.

### 8. It isn't an avatar yet

The jacket version had an app API (`Rosie.create`, `setState`, `setIntensity`, `pause`, `resume`, `destroy`). The orb
has only the `window.rosieOrb` debug handle: no pause, no destroy (the `ResizeObserver` is never disconnected), and the
state can only be set through the Tune panel (`panel.setState`), so Rosie can't run in another page without it.

### 9. No safety net

No tests, no types, no build step. Bugs were found by eye, often after the fact: the GPU uniform limit that silently
dropped the swirls (builds 64–66), NaN pixels turning the bloom into a black square, stutter in the first seconds.
three.js r160 comes from unpkg on every load, and the page busts its own cache with `?v=Date.now()`.

### 10. Repository weight

`Summary.md` still describes the jacket (rosie_v10). `assets/` holds the jacket artwork that only `versions/` uses.
45 remote branches, 41 of them merged. `tools/orb/out` holds ~490 MB of Blender renders on disk (ignored by git, so only local).

## Decided (4 Dec 2026)

| Question | Decision |
|---|---|
| Rays | **Volumetric** is the look. The screen-space rays stay as the **low-spec** option. |
| Scarf | **Dropped**, with everything that lights it (`scarf.js`, `lightBuffer.js`, the scarf sliders, `assets/base/`, the scarf build tools). |
| Material | **Denim only.** Steel, gold, copper, flakes and sheets go. |
| Knot animation | **Not in v2.** |
| States | **Off, Idle, Working.** No extra agent states. |
| Sliders | **One state model, and the sliders stay.** Sliders are how Rosie gets shaped: they tune the state model, they aren't replaced by it. |
| Where | v2 is built in `src/` on `claude/rosie-v2`; v1 (build 86) is kept as it is in `versions/orb-v1/`; merge when v2 matches the references. |

That removes 21 controls from the panel (11 scarf, 10 metal) and two of the nine "model" switches; the ray switch
becomes a quality setting instead of a look setting.

## The rebuild, in short

**Rebuild the skeleton, port the organs.** Not a blank page: the shaders and the look carry over. What changes is how
the parts are driven, simulated, drawn and tuned.

```
         setState(off | idle | working) · tap() · pointer
                       │
               ┌───────▼────────┐
               │   Rosie brain  │  the state's sliders, gliding  +  drivers: energy · openness ·
               │                │  glow · breath · pulse · boost   (each eased)
               └───────┬────────┘
                       │  one read-only Frame per frame (values after glide, breath and boosts)
          ┌────────────┼─────────────────────┐
   ┌──────▼─────┐  ┌───▼────────────┐  ┌─────▼──────────────┐
   │ Shell      │─▶│ Particle sim   │  │ Light: core, rays  │
   │ geometry   │  │ one for all    │  │ volume (high) or   │
   │ one source │  │ particles:     │  │ screen (low spec)  │
   │ JS + GLSL  │  │ flow, walls,   │  └─────┬──────────────┘
   └──────┬─────┘  │ hits, swirls   │        │
          │        └───┬────────────┘        │
          └────────────┼─────────────────────┘
               ┌───────▼───────┐
               │ Render graph  │  plate depth → inside particles → plates → outside particles
               │               │  → rays → bloom → output
               └───────────────┘
```

### One state model, still shaped with sliders

The sliders stay; what changes is that they are organised around one state model, so the connections between the
parts become sliders too instead of hidden lines in `Orb.frame`. Three kinds:

1. **State sliders** (per state, glide on a state change, as today). How Off, Idle and Working look and move: core
   glow, opening, turn speed, swirl count, flow strength, breathing rate and depth… plus a few **drivers** that sum up
   the state: *energy* (tempo of everything), *openness*, *glow*.
2. **Response sliders** (shared by all states). How strongly each part follows each driver and event: *Core ←
   breath*, *Plates ← breath*, *Swirl speed ← energy*, *Core ← tap*, *Rays ← boost*… Today these are spread around the
   code: the 8 `breath*` sliders, the fixed `PULSE` table, the `FLARE_TARGETS` ticks, the hard-coded weights. Put
   together in one table (part × driver), you can see and tune every connection in one place, and a new part gets a
   row in the table instead of new wiring.
3. **Build sliders** (shared). Plate count, shape, gap, density, particle counts, quality.

A part never reads a raw slider and a modulation separately: it gets the **resolved** value from the Frame (state
value × its responses to breath, pulse and boosts this frame). The panel can show that live value moving next to each
slider, so you see what the breath or a tap is doing to it while you tune.

Every slider is declared once in a schema (name, range, unit, group, per-state or shared, which drivers it responds
to). The panel, the save format, copy / paste and the `when()` hiding are all built from it. Per-swirl and per-wisp
settings stay, folded away as today.

### What makes it feel connected

1. **Shared drivers.** Energy makes the core burn brighter *and* the swirls run faster *and* the plates open, together,
   with a response slider per part. One breath, one pulse, one boost path for everything.
2. **Events through the same path.** A tap, a random boost and a state change are short envelopes on the drivers, so
   every part that responds to a driver responds to them, without being wired up one by one.
3. **One air.** The flow field is the medium everything lives in: flow dust, sparks, swirls and ribbons all ride it,
   so a shockwave or the pointer stirring the air moves *everything*. Today only some layers bend with it.
4. **One light.** The core is the only light source: rays, plate rims and hits are all lit from it in one place, so a
   brighter core always means more light everywhere.

### Quality: high and low spec

One **Quality** setting (Auto / High / Low) picks the expensive options together, instead of each one being its own
look switch:

| | High | Low |
|---|---|---|
| Rays | Volume: shafts marched in 3D haze | Screen: smeared from the core |
| Particles | full counts | fewer (the sim scales its counts) |
| Resolution | up to 2× | 1× or lower |
| Renderer | WebGPU | WebGL2 fallback |

Auto starts from what the device supports and steps down when frames come too slowly (the logic in `resolution.js`,
extended). Both ray models get the same inputs from the Frame, so the sliders work the same in both.

### Step by step

| # | Step | Size | Done when |
|---|---|---|---|
| 0 | **Freeze.** Copy build 86 to `versions/orb-v1/` and tag it. Record reference frames and short clips of each state with `rosieOrb.step()` (scarf hidden, denim). Export your current settings: they become v2's starting presets. | S | References in `docs/reference/`, your presets saved |
| 1 | **Foundations.** Vite + TypeScript (or JS with JSDoc checked by `tsc`), three.js installed at the current version instead of unpkg, a fixed seed and clock for repeatable frames, a screenshot test that compares frames against the references, FPS budgets for High and Low. Pages deploy keeps working. | S | `npm run dev`, `npm test` and the deploy work on an empty Rosie |
| 2 | **The brain and the schema.** State machine (Off / Idle / Working), glide, drivers, breath, pulse, boosts, the resolved Frame. The slider schema, the save format (versioned, v1 presets imported) and the Tune panel built from it, with the response table. No graphics yet: a debug view plots the drivers. | M | Tuning a slider or tapping shows the right curves; v1 presets load |
| 3 | **Shell geometry, once.** Plate layout, opening, petals, hinges and tilt in one module that both the JS and the shaders read (one data texture). | M | Plates move as in the references; walls come from here |
| 4 | **Render graph.** The passes declared in one place, with plate depth written first so particles are hidden properly (and softly) by the plates, without twin layers or `renderOrder` rules. Bloom without the alpha-channel trick, if possible. | M | Plates and one test particle layer draw correctly in front and behind |
| 5 | **One particle simulation on the GPU.** Flow, walls, inertia, turbulence and hits as shared forces; each layer (core, halo, dust, sparks, swirls, ribbons) is an emitter plus a drawing style. Counts scale with Quality. | L | All particle layers on it, 20,000+ particles at 60 fps on a laptop (High) |
| 6 | **Port the look.** Denim shell shaders, core, volume rays and screen rays, arcs, backdrop, one at a time, each compared with the reference frames. | L | Side by side, v2 matches the references on High; Low looks right on your phone |
| 7 | **The app API.** `Rosie.create(canvas, { presets, quality })`, `setState('off' \| 'idle' \| 'working')`, `tap()`, `pause()`, `resume()`, `destroy()`. The Tune panel becomes optional, so Rosie can be dropped into another page without it. | S | Rosie runs in a bare test page, driven from code |
| 8 | **Tidy the repository.** Remove the scarf and metal code and assets, delete merged branches, update `Summary.md` and the README, move the jacket assets next to `versions/`. | S | |

Steps 2 and 3 can run side by side; 5 depends on 3 and 4; 6 depends on 4 and 5.

### What gets simpler

- **Code paths:** one particle system instead of three, one plate geometry instead of three, one way to order
  layers, one modulation path instead of breath / pulse / boosts / group switches each changing `live` in place.
- **`Orb.frame`:** replaced by a fixed sequence (brain → sim → light → render) where each part only updates itself.
- **Panel:** 21 controls fewer, and the hidden connections become one visible response table.
- **Save format:** versioned and checked against the schema, so a rename is a schema change, not migration code.

## Still open

1. **WebGPU first, or WebGL2 only.** Recommendation: three.js's WebGPU renderer, whose WebGL2 fallback doubles as
   the Low tier. Needs a check on your phone early (step 1).
2. **Where the orb sits** now that the scarf is gone: centred on the stage, or kept high as now?
3. **The other experiments** from §7: solid or ghost plates, Pinwheel or Random hinges, the 4 flow modes and 4 flow
   axes, the 7 plate shapes. Keep all as sliders (they're cheap once the sim and geometry are shared), or pick?

## Changed while building

1. **WebGL2, not WebGPU.** three.js's WebGPU renderer only runs shaders written in its own node language (TSL), so
   every GLSL shader that makes Rosie's look (denim stipple, hems, volume rays) would have had to be rewritten, which is
   the opposite of "keep the look". The simulation runs on WebGL2 instead (float textures, one pass a frame), and the
   Low tier is the screen rays and half the particles, not a different renderer.
2. **Responses are per state**, like every other slider, not shared by all states. v1's breathing sliders were per
   state, so the values tuned there carry over exactly, and every slider works the same way: it edits the state on
   screen.
3. **Orb height** is a slider (Background > Orb height), centred by default now the scarf is gone.
4. Found and fixed on the way: the shell's tilt and Shell size broke the plate walls and the volume shadows when Shell
   size was not 1 (the plate frame's scale was ignored); anything that turned faster with more energy jumped its phase
   when the energy changed late in a session (now a summed clock); several Rosies on one page shared their uniforms.
