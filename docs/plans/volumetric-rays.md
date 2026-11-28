# Plan: real light shafts (volumetric core rays)

Status: step 1 in progress. The volume model is in [src/rosie/volume.js](../../src/rosie/volume.js), behind
Tune → Core & rays → Ray model (volume by default; screen is the old one). It differs from the plan in one way: the
plate test isn't run at every step of the march. Each frame a 384² octahedral **visibility map** is drawn first
(per direction out of the core: how much light gets past the plates, and the radius where it's stopped, like a
shadow map for a point light), and the march reads it. That makes the march 48 texture reads per pixel, like the
smear, and the plate loop runs once per map texel instead of once per step. Back plates block too, so they cast
shafts behind the orb, and the march stops at a floor just above the scarf (orb y = -1.15).

Still to do in step 1: measure the frame cost on a real GPU (only checked in software GL here), calibrate the
strength with the user (Working's rays = 2 overexposes the open shell), and look at it in motion.

Originally: Branch `claude/volumetric-rays`, based on `claude/scarf-shimmer` (PR #20), which has the
latest ray fix and the plate layout. Retarget to `main` once #19 and #20 are merged.

## Why

An assessment of the current rays ([src/rosie/rays.js](../../src/rosie/rays.js)) found the core rays are a
convincing 2D trick with a few made-up parts. The hem rays are pure style, with no physical basis.

How it works now: a mask is drawn at half resolution (a light disc at the core, with the front plates in black; or
only the front hems). For every pixel the mask is added up in 64 steps along the line towards the core on screen,
each step a little weaker. The result fades past the shell and is added over the picture, except where a front plate
covers it. It only knows screen positions plus one depth test: is this plate dot in front of the core?

### Core rays: what's realistic

- Light only gets out where nothing blocks it: through the gaps and past the rims, with dark wedges behind plates.
- Shafts point away from the light and fade with distance, like light scattering in haze.
- Since `a58f55a`, plates behind the core no longer block it, so shafts start at the core.

### Core rays: what isn't

1. **Most of the shaft pattern is made up.** The light disc is split into beams that turn by themselves
   (`LIGHT_FRAG`: `beams = .08 + pow(...) * 1.6`). Real shafts come only from the gaps, so there are two separate
   motions: the shell turning and the beams turning.
2. **It can't tell where a gap faces.** A gap at the side should give a long shaft. A gap facing the camera should
   look like a bright opening with a short burst. A gap facing away should light the haze behind the orb, showing as
   dim shafts around the far rim. In 2D every gap gives the same shaft, straight out from the core on screen.
3. **Light hitting the back plates is ignored.** They really cast shadows into the haze behind and beside the orb.
4. **The ray strength isn't tied to the core.** Rays have their own Intensity (`uCore` is set to 1); "follow core
   glow" only moves the panel slider. Boosts, the tap pulse and the Off state don't change the rays.
5. **The fade with distance is a style choice**: an exponential tied to Length, not spreading plus absorption.
6. **Rays are painted in front of the scarf** instead of stopping where they hit it (the scarf light now partly covers
   this).
7. **Half resolution blurs small gaps**, and plates that aren't fully solid only dim the light instead of tinting it.

### Hem rays

A glowing hem gives off light in every direction, so in haze it makes a soft halo (what bloom already shows), not
streaks away from the core. Light grazing a plate edge is the edge of a core shaft, which the core rays already draw.
Also:
- **Other plates don't block them.** Their mask has only hems, so a streak runs under a front plate and comes out the
  other side.
- **They don't follow the visible hems.** The mask uses a fixed colour, not the hems' flicker and brightness.
- **Amount** picks pieces of hem with a sine pattern that has no physical meaning.

## The plan

### 1. Core rays in 3D (the real change)

A new full-screen pass at half resolution, replacing the occ mask + smear for the core rays.

For each pixel:
1. Build the camera ray and clip it to a sphere around the orb (radius about 2.5 shell radii: as far as shafts reach).
2. March 32–48 jittered steps along it, from near to far.
3. At each sample point `x`, ask whether the core's light reaches it:
   - Inside the shell (`|x|` below the plates), it's lit.
   - Outside, the line from the core to `x` crosses the shell. For each plate, move the core and `x` into the plate's
     rest frame with the barrier's `uPlateIn` transforms (these already include opening, tilt and turn). Find where the
     segment crosses the unit sphere, and the light is blocked there if `plateMargin(normalize(s), i) > 0` (the same
     test the barrier uses, from [plates.js](../../src/rosie/plates.js)).
   - Skip plates whose cap is far from the segment's direction, to keep it cheap (compare with the plate's centre).
4. Add up `light(x) × haze(x) × phase(angle)` along the ray:
   - `light`: the core's live brightness (glow × brightness × heart flicker) over distance squared, softened near the
     core.
   - `haze`: a density that thins out with distance from the orb, so shafts fade naturally. Length sets how far it
     reaches, instead of today's screen fade.
   - `phase`: slightly forward-scattering (Henyey-Greenstein, g about 0.3), so gaps facing the camera glow brighter
     and gaps facing away are dimmer, as in real haze.
5. Stop the march at the scarf's depth below the orb, so shafts end on the scarf instead of crossing it.
6. Stop the march at an opaque front plate (the backing already writes depth: read it, or test the plate shell along
   the camera ray). See-through plates let a share through, tinted by the denim.

Result: side gaps give long shafts, front gaps a burst, back gaps shafts behind the orb. Back plates cast shadows.
Shafts turn exactly with the shell and work at every count, shape, size and tilt, and with the shell opened.

Cost: like today's smear (64 texture reads per pixel at half resolution). Plate tests are maths, not texture reads,
so the cost is in the plate loop. Budget: under 1 ms at 1280×853 on the dev machine. If it's over, march at quarter
resolution with a depth-aware upsample.

### 2. Drop the made-up beams

The light is a smooth glow; shafts come only from the gaps. The Shafts slider (`rayAmount`) goes, or becomes a
subtle noise in the haze (drifting dust), which is a real effect. Ask before removing it.

### 3. Tie the rays to the live core

The ray strength is the live core (glow × brightness × flicker, with boosts and pulse), and Intensity is a
multiplier on top (default 1). The "follow core glow" checkbox is no longer needed. Saved presets: map the old
`rays` value to a multiplier (old rays / old core), in a store migration like v3 → v4.

### 4. Hem rays

Two options, to ask the user:
- **a. Keep the style, make it consistent:** the plates block hem streaks (draw the front plates black in the hem
  mask too), and the mask uses the hems' real colour and flicker.
- **b. Make it physical:** replace the streaks with a soft haze glow around each hem (a short, wide blur of the hem
  mask, added like the rays). That's what a glowing edge does in haze.

### 5. Scarf

The scarf's ray light reads the rays texture ([scarf.js](../../src/rosie/scarf.js)). With step 1 it can be lit by the
3D light directly: whether the core's light reaches the scarf point past the plates (the same test as step 1.3).
Plates then cast real shadows on the scarf.

## Order and checks

1. Step 1 next to the current rays, behind a "Ray model: screen / volume" select, so the two can be compared.
2. Check by eye with the user, in motion: default 6 plates, 2 large plates, 20 plates, opened, tilted.
   Probes: a gap facing the camera shows a burst, not a long shaft; plates behind the core cast shafts behind it;
   no light through solid plates.
3. Measure the frame cost of the new pass.
4. Steps 2 and 3, then step 4 (after the user picks a or b), then step 5.
5. Remove the old screen-space core rays once the user is happy with the volume model.

## Open questions for the user

- Do the hem rays stay as a style (4a) or become a haze glow (4b)?
- Remove the Shafts slider, or keep it as drifting dust in the haze?
- Keep a cap on how far shafts reach (the Length slider), or let the haze decide?
