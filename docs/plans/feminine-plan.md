# Rosie, feminine: plan

> **Status, 8 Dec 2026 (build 131):** plan only, nothing built. Reference art, all in `assets/source/feminine-rosie/`:
> - [idle-wrapped-concept.webp](../../assets/source/feminine-rosie/idle-wrapped-concept.webp): Idle, the wrapped ball with ribbons.
> - [working-bloom-concept.png](../../assets/source/feminine-rosie/working-bloom-concept.png): Working, the bloom.
> - [embroidery-concept.webp](../../assets/source/feminine-rosie/embroidery-concept.webp): blue denim with embroidered
>   patches (orange circuit traces, a silver leaf sprig), a stitched denim sash and folded corners. The user likes this
>   too; not in the steps below yet. It fits on the denim patches and could combine with the silk.
>
> The decisions marked **Decide** below are the user's; the recommendation next to each is only a starting point.

## In one paragraph

A softer, more feminine Rosie in plum, lilac and gold, made of two fabrics: the **denim patches** she already has
(darker, solid, stitched, recognisably her) and new **silk patches** (lilac, see-through, glowing at the edges) that
do most of the moving. At **Idle** she is wrapped up: a compact ball, the silk lying close over the gaps, a soft glow
inside. At **Working** she **blooms like a rose**: the silk patches lean out in a pinwheel and curl back at their tips,
the core bursts gold through the gaps and throws sparks. The change between the two is the heart of it: going to
Working she opens from the core outward, and going back she folds closed. Everything stays tunable with sliders, as
in v2 ([rebuild-plan.md](rebuild-plan.md)): the concepts are a mood board, not geometry to copy.

## What the concepts show

| | Idle (concept 1) | Working (concept 2, in the repo) |
|---|---|---|
| Shape | Compact ball, patches close to the core | Petals leaning out in one direction like a pinwheel, tips curling back |
| Denim | A few large patches, mostly flat | The same, still the most solid shapes; maybe tilted a little |
| Silk | Wrapped over and between the denim | Curled open, see-through, edges bright where they turn away |
| Core | Soft warm glow through the gaps | Bright gold burst, sparks streaming out through the gaps |
| Ribbons | Several, wrapped around the ball | Two wide sweeping sashes |
| Dust | Gold, drifting | Gold, swept along the ribbons and out in a spiral |

**Approximate colours** (by eye and sampled from the concept; tune in the panel):
background `#260c23`, denim `#3a1a3a` to `#4b2b4e`, stitching orange `#e07a3a`, silk lilac `#b48ac8` with pink
`#e9a0d0` at the edges, ribbon pink `#e88ad0`, core `#fff0d0` to gold `#ffb860`, dust gold `#ffb860`.

## What v2 already has that this builds on

- **Plates open like petals** (Shell > Opening, Petal opening, Hinges: *Pinwheel, overlap like roof tiles*). This is
  already most of the bloom motion; the default Idle even has the petal swing on.
- **A Petals plate shape** (`SHAPES` 7 in [plates.js](../../src/rosie/world/plates.js)).
- **Stitched denim**: stippled faces, hot hems, orange double topstitching with light running along it
  ([render/plates.js](../../src/rosie/render/plates.js)). Today the denim colours are blue constants in the shader.
- **Swirls, wisps, sparks, dust**, all in one air, so bursts and the breath already travel through everything.
- **States glide** into each other, so Idle → Working is already a smooth change; it isn't staggered per plate yet.

What is new: per-plate materials (denim or silk), the plum palette as settings instead of constants, curled silk, a
staggered bloom, and (maybe) ribbon sashes.

## Decide first

1. **Variant or new Rosie?** Recommendation: a **Look** setting (*Denim blue* / *Rose*) in the main Rosie, so it
   shares every improvement and every slider; not a frozen copy in `versions/`. The blue look stays one click away.
2. **How many silk patches?** Recommendation: a **Silk share** slider (0 to 100 %), starting around two silk per
   denim, like the concept.
3. **One layer or two?** In the concept the silk sits *around and over* the denim, like an outer layer of petals.
   - *A: one shell*, some plates denim and some silk. Simplest: the plate code stays as it is.
   - *B: two shells*, denim inside and a slightly bigger silk shell outside with its own count, shape and opening.
     Closer to the concept and the bloom reads better, but it's more work (a second set of plates, see-through hiding).
   Recommendation: build A first (steps 1 to 3), look at it, then decide on B.
4. **Does the denim open too?** Recommendation: a **Denim opening** share (0 to 100 % of the shared Opening),
   starting low (around 30 %), so the silk does most of the blooming and the denim keeps her shape.
5. **Ribbons in both states, or Working only?** Recommendation: build them last and decide when you can see them;
   default thin in Idle and wide in Working, as in the concepts.

## Steps

Each step is a build of its own, on its own branch and PR, so you can look at it and tune before the next.

### 1. Palette as settings
- Move the plate, hem, stitch, lining, core, dust, spark and backdrop colours out of the shaders into uniforms,
  filled from a **Look** setting (decision 1). *Denim blue* reproduces today's colours exactly.
- *Rose*: the colours above. Sliders for the few that matter most to tune by eye: denim tint, silk tint, core
  warmth, background.
- Check: with *Denim blue* every frame looks as it does now (side by side with build 124).

### 2. Silk patches (one shell)
- Each plate gets a **fabric**: denim or silk, from **Silk share**, spread evenly over the shell (not clumped).
- Silk is drawn with the same plate particles, in a lighter way: lilac, fewer and finer points, a strong edge glow
  (fresnel) that turns pink, a slow sheen sliding across it, faint stitching and a thin bright rim.
- **See-through**: silk hides what is behind it only partly (a per-plate opacity in the plate view, read by
  `plateHide`), so the core's glow and the dust show through it. Sliders: *Silk opacity*, *Silk glow*.
- Particles: silk plates as *ghosts* at first (the dust passes through them), denim stays solid. Revisit if it looks
  wrong.

### 3. The bloom
- Per-fabric opening: the silk follows Opening fully, the denim by *Denim opening* (decision 4).
- **Curl**: the silk petals bend back at their tips as they open (bending each plate's points in its own frame,
  by distance from the hinge). Slider *Curl*, per state: 0 at Idle, high at Working.
- **Staggered bloom**: when the state changes, the plates start opening one after another, from the ones nearest the
  core's light outward, or round the pinwheel. Slider *Bloom ripple* (how spread out in time). The same delay makes
  them fold closed in turn on the way back.
- Working preset: open, curled, pinwheel lean, core bright, sparks up. Idle preset: closed, silk lying over the
  gaps, slow turn, soft glow.
- Responses: a burst or tap pushes the silk open further and longer than the denim (a row *Silk opens* in
  `RESPONSES`), so a tap makes her flutter.

### 4. Idle wrapped, Working bloomed: tuning pass
- Tune both presets against the two concepts, side by side, with you. This is where most of the look is found;
  expect a few rounds.
- Check the Off state still reads (dim, closed, still).

### 5. Ribbon sashes (optional)
- A new layer, `render/sashes.js`: a few long, soft, see-through strips that circle the orb on wide paths
  (reusing `paths.js`), wider and faster at Working. Pink, brighter at the edges, shedding gold dust into the air.
- Drawn as smooth strips, not particles: earlier particle trails read as fur.
- Sliders: *Sashes* (count), *Width*, *Brightness*, *Speed*, per state. Calls `plateHide` like every layer.

### 6. Two shells (only if decision 3 says so after step 4)
- A second, outer set of plates for the silk with its own count, shape, size and opening; the inner set stays
  denim. Needs the plate view to carry two depths (or the silk to be drawn without hiding) and the checks to cover
  both shells.

### 7. Phone and checks
- Low tier on a phone with the Rose look (the extra see-through and the sashes are the cost).
- `checks.html`: shaders compile with both looks; silk share at 0 and 100 %; curl at its extremes gives no NaN; a
  burst moves the silk and the sashes.

## What ChatGPT could make

- Optional: a **transition strip**, 4 to 6 frames from wrapped to bloomed, to show how the opening should travel.
- Optional: a close-up of **one silk patch and one denim patch** side by side, at a size where the weave, stitching and
  edge glow are clear.

## Risks

- **Busy at small sizes.** The concepts are dense; at avatar size on a phone, fine stitching and many petals turn into
  texture. Keep the silk count and detail tunable, and look at it small at every step.
- **The denim looking heavy.** In the concept the dark triangles can read as bruised. The silk around them and the
  gold rims are what balance them; tune the denim tint in step 1.
- **Curled plates and the walls.** The particle walls assume plates lie on the sphere. Curled silk as ghosts avoids
  that; solid curled silk would need the walls to follow the curl.
- **Cost.** See-through silk and sashes add drawing; measure the frame budget after steps 2 and 5.
