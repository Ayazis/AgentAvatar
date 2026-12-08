# Rosie concepts: 34 impressions in 4 rounds

## Your picks (8 Dec 2026)

| # | What you like about it |
|---|---|
| 01 Ink in Water | The elaborate, stylish swirls and the smokiness |
| 07 Cocoon | The thick, transparent strands |
| 22 Silk Veil, 23 Unfolding Canopies | The silky, transparent veils |
| 26 Leaf Veins | The leaves and their curves: calm and feminine |
| 29 Stitched Shards | The denim works really well this way, and there seem to be silky petals inside, like the earlier feminine concept (denim patches balanced by silk) |

Together that points to one Rosie: **stitched denim shards outside, silky translucent petals and veils inside, wrapped
in thick transparent strands, with smoky swirls and calm leaf curves.**

## Round 4: the picks combined, one image per state (30–33)

Each chat got a [reference sheet](combine-reference-sheet.png) of the picks (29, 23b, 22 / 07, 26, 01) and one state
to show. Prompts in [prompts.md](prompts.md).

![Off, Idle, Waking, Working](combined-states-strip.png)

| # | State | What it shows |
|---|---|---|
| 30 | Off | Closed spiral of stitched denim plates, a faint ember inside, one thin wisp of smoke. Calm and asleep. |
| 31 | Idle | The plates closed but loose, silk with leaf veins glowing through the gaps, translucent strands wrapping around her, plum smoke trailing off. |
| 32 | Waking | The plates part one after another, the first leaf-shaped silk petals push out, strands loosen, smoke curls out. |
| 33 | Working | Full bloom: the plates spread into an outer ring, a rose of veined silk petals around a bright core, strands and smoke streaming around her. |

The four read as one character moving through her states, so this works as a target for the build: the plates keep
the spiral layout of today's shell; the silk petals, strands and smoke are new layers on top.

### Feasibility in code (decided 8 Dec 2026)

- Today's Rosie is all additive glowing points; the image's plates are dark, solid fabric in front of the light, so
  the plates must become real surfaces (meshes).
- Spiral layout, motion through the states, denim plates with stitching, strands: feasible.
- Silk petals with veins: feasible, but glowing (additive) rather than truly layered see-through, so flatter.
- **Smoke: assumed not to work at this quality in real time. Nice to have, to try at the very end.**
- The plates in the image are curved, pointed and look like they could morph. As procedural meshes their shape is a
  set of numbers (curl, twist, taper, tip, width, openness) that can change every frame, so they can morph between
  the states.

### After the plate morph test (versions/plate-morph.html)

- **Morphing works** in code, well enough.
- **The look doesn't yet:** nowhere near the concept images or Rosie's current denim. What the images have and the
  test lacks: real fabric texture, padded (cushion-like) plates with a thick seam, light and shadow between the
  plates, bloom on edges and stitches.
- **Light from the top:** the concept images have a clean **white light from above** that catches the tops of the
  plates, on top of the warm core lighting them from inside. Keep both in any look pass.

---

## Round 1: 12 out-of-the-box impressions

Twelve art-direction images from ChatGPT, each from its **own new chat**, so no image could influence the next.
Each one takes a different medium and metaphor, on purpose. The research's directions (particle veil, braids,
bloom, filigree; see [../rosie-design/](../rosie-design/)) were left out. The prompts are in
[prompts.md](prompts.md). Open [index.html](index.html) for the gallery.

The images are screenshots of ChatGPT's full-size viewer (582 × 582), so they're a mood board, not final art.

## What each one could give Rosie

| # | Concept | What we could use | Fit |
|---|---|---|---|
| 01 | Ink in Water | No shell at all: Rosie as a volumetric fluid with gold-lit edges. Curl-noise density in the particles. Risk: reads as generic smoke. | ★★ |
| 02 | Murmuration | Particles become tiny folded triangles (echoing the denim plates) that **flock**. The shape is only a moment: tight at Idle, swirling apart at Working. Boids on our particle system. | ★★★ |
| 03 | The Mobile | A whole new silhouette: asymmetric arms, counterweights, a pearl core, everything in balance. Idle = slow sway, Working = spinning arms. | ★★★ |
| 04 | Siphonophore | A chain of glowing bells on a spine, each pulsing **in its own rhythm**, which is the research's "multiple rhythms" (6.1) made visible. Elongated, so it needs a curled-up form to fit an avatar. | ★★ |
| 05 | String Figure | One luminous thread strung between a few glowing pins. A state change = re-stringing into a new figure. Geeky (a graph), and cheap to render (lines). | ★★★ |
| 06 | Molten Glass | Mainly a material: translucent, refractive, heat glowing from the core, slow drips. Shape leans toward a heart, so take the material, not the form. | ★★ |
| 07 | Cocoon | Translucent silk ribbons wound around a warm light, a few threads unravelling. Closest to the "wrapped Idle" concept: Working = unwinding. | ★★★ |
| 08 | Cymatics | A standing-wave pattern: particles settle on nodal lines, and the pattern changes with "frequency". Activity level could pick the mode number. | ★★★ |
| 09 | Tiny Weather | A storm sphere with aurora and an ice-crystal ring. The most "fantasy orb" of the set; the aurora ribbon is the only new idea. | ★ |
| 10 | Paper Pop-up | Flat → 3D unfolding as the Off → Working transition, with creases, tabs and cut-out `{ }` `< >` symbols. First one with a free palette (coral, teal, cream). | ★★★ |
| 11 | Living Code Line | One glowing line, its body made of code glyphs, looping into a signature. Could be a particle stream that leaves text in its trail. | ★★ |
| 12 | Bismuth Geode | Off = a dull closed rock, Working = cracked open, glowing stepped crystal terraces inside. A strong state metaphor, and the steps echo the plates. | ★★★ |

## 13: Murmuration, starting from today's Rosie

The murmuration idea again, this time with a screenshot of the current Rosie ([rosie-current.png](rosie-current.png))
attached and the brief "reinvent her boldly while she stays recognisable". Four large stitched denim plates stay
around a coral core, and the rest of the shell has broken into a flock of teal and coral triangles that swirls
around her. Of the whole set, this is the clearest bridge between today's Rosie and something new: the plates stay,
and the particles become the plates. ★★★

## Round 2: code-based (14–21)

Each prompt named a real-time technique and said that everything must be buildable in Three.js / WebGL and look
like a WebGL render (see [prompts.md](prompts.md)). These are much closer to something we can build.

| # | Concept | Technique → what Rosie could do | Fit |
|---|---|---|---|
| 14 | Turing Skin | Reaction-diffusion on the sphere (ping-pong render target). The pattern grows slowly at Idle and reacts fast at Working. Organic, but reads as a patterned ball. | ★★ |
| 15 | Metaball Core | Raymarched SDF blobs with smooth-min. Soft and very easy as a shader, but drops all of Rosie's identity. Better as a liquid **core** than as the whole of her. | ★★ |
| 16 | Voronoi Shell | The plates as Voronoi shards with glowing seams. Idle = closed shell, Working = exploded view with the core showing. The most direct evolution of today's plates. | ★★★ |
| 17 | Strange Attractor | GPU particles following an attractor, with long trails. Cheap and alive; Working = more particles, faster. Abstract figure-eight, so it needs a core to feel like "her". | ★★ |
| 18 | Cloth Ribbons | Three translucent verlet ribbons orbiting a small bright core. Ties straight into the ribbon/sash ideas from the research. | ★★★ |
| 19 | Growth | Branching filaments (space colonization) with sparks travelling along them, woven with ribbons. Working = growing outward. | ★★ |
| 20 | Harmonograph | Line bands from coupled oscillators wrapping a soft core. Very cheap (lines only); slow precession = breathing. | ★★★ |
| 21 | Scale Field | Thousands of instanced scales on a Fibonacci sphere, tilting with a travelling wave like sequins. Today's plates × 1000; the wave can carry Idle/Working. | ★★★ |

Round 2 palette: with violet/purple/gold banned, ChatGPT settled on cyan + coral almost every time. 21 also banned
those and got magenta + blue (purple-ish anyway).

## Round 3: code-based + a research reference image (22–29)

Round 2 was buildable but didn't read as feminine. Here every chat got one reference image from the research,
attached by hand, with the instruction to borrow its principle, not copy it. The palettes follow the references, so
the cyan/coral drift is gone, and the results read as much softer and more feminine.

| # | Concept | Reference → technique | What Rosie could do | Fit |
|---|---|---|---|---|
| 22 | Silk Veil | Floating silk → verlet cloth | One translucent veil drifts around a soft core. Very feminine, but has no structure of its own; best as a layer. | ★★ |
| 23a/b | Unfolding Canopies | Sequential fabric unfolding → per-instance plates | Layered translucent silk "petals" around a light: a rose made of fabric. 23b is the more closed version (Idle), 23a the open one (Working): both states in one idea. | ★★★ |
| 24 | Mechanical Bloom | Mechanical flower → instanced petals | Satin petals with fine ribbing around a filigree core of wire stamens with light beads. Mechanical and feminine at once. | ★★★ |
| 25 | Pearl Scales | Mother-of-pearl → instanced scales + thin-film shader | Iridescent pearl scales swirling into a sphere like feathers. Directly the scale field (21) made feminine. | ★★★ |
| 26 | Leaf Veins | Skeleton leaf → branching filaments | Translucent leaf-shaped plates with glowing veins and travelling sparks. | ★★ |
| 27 | Dancing Ribbons | Choreographed fabric → ribbon simulation | Silk ribbons swirling around a bright core. Graceful, but close to 18. | ★★ |
| 28 | Moon Jelly | Moon jelly → raymarched bell | Translucent bell with glowing canals and a frilled edge. Beautiful, but it's a jellyfish, not Rosie. | ★ |
| 29 | Stitched Shards | Sashiko on denim → Voronoi shell | Curved indigo denim plates in a spiral, with white sashiko running stitches and a few honeycomb stitches, glowing core between them. **The closest to today's Rosie: her denim plates, made feminine by craft.** | ★★★ |

## Notes on the process

- **Palette drift**: images 01–09 all drifted toward violet and gold, even when the prompt didn't ask for it. That's
  probably ChatGPT's memory of earlier Rosie chats. From 10 onwards the prompt said "choose your own palette, but do
  NOT use violet, purple or gold", and the colours opened up straight away.
- ChatGPT's temporary chats can't generate images, so these are regular chats in the account's history.
- [rosie-current.png](rosie-current.png) is Rosie as she is today (build 131, Idle), used for image 13. That one
  was sent in a chat that already held the same murmuration text, so it wasn't a fully fresh chat.
- ChatGPT shares an unsent draft across all its tabs, so prompts in parallel tabs have to be typed and sent one
  at a time.
