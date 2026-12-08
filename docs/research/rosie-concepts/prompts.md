# Rosie concepts: the prompts

Every prompt went to ChatGPT in a **new chat** (one image per chat), so no image could influence the next.
Each prompt is the shared brief plus one core idea. The ideas were chosen to be far apart: different medium,
different physics, different metaphor. The research's own directions (particle veil, braids, bloom, filigree)
are deliberately left out.

## Shared brief

Every prompt started with "Create an image. Ignore any earlier Rosie designs you may remember and start from
scratch." (ChatGPT can read its memory of earlier Rosie chats.) From prompt 10 onwards it also said "Choose your
own colour palette, but do NOT use violet, purple or gold", because 01–09 had all drifted to violet and gold.

> I'm designing "Rosie", an animated avatar for an AI coding assistant. She is an abstract, living entity, not a
> human, not a face, not a robot, not a mascot. She sits on a dark screen, breathes slowly while idle and gets busy
> while working. She should feel feminine through design language (grace, craft, fluidity, care), never through
> anatomy, and geeky, curious and warm in character. Avoid: faces, eyes, bodies, hearts, bows, lots of pink, and
> the cliché glowing sci-fi orb with HUD rings. Be bold and unexpected; I want a striking art-direction image, not
> a safe one. Make ONE square image on a dark background, no text. Interpretation for this image:

## The 12 ideas

| # | Name | Idea (appended to the brief) |
|---|---|---|
| 01 | Ink in Water | Rosie as ink dropped into still water: a suspended cloud of curling ink tendrils in deep violet and gold, captured mid-unfurl like a macro photograph. No shell, no solid surface, she *is* the diffusion. |
| 02 | Murmuration | Rosie as a murmuration: thousands of tiny luminous origami birds flocking into one soft, shifting shape that is about to swirl apart. The shape is a moment, not an object. |
| 03 | The Mobile | Rosie as a hanging kinetic balance sculpture: thin wire arms, delicate counterweights of coloured glass and brass, one glowing pearl as her centre of gravity, everything in precarious, elegant equilibrium. Studio photograph. |
| 04 | Siphonophore | Rosie as a deep-sea colonial organism: a chain of small translucent lanterns, bells and fronds drifting in black water, each part glowing in its own rhythm, bioluminescent cyan, violet and amber. |
| 05 | String Figure | Rosie as a cat's-cradle string figure floating in the dark: one continuous luminous thread tensioned between a few floating glowing pins, forming an intricate geometric web that could be re-strung into another figure at any moment. |
| 06 | Molten Glass | Rosie as a gather of molten glass at the moment of being shaped: glowing orange-gold at the heart cooling into lilac and smoky violet at the edges, trapped air bubbles, honey-like drips, the heat almost visible. |
| 07 | Cocoon | Rosie as a silk cocoon lit from inside: loosely wound threads of pale silk with warm light shining through, a few threads unravelling and drifting off into the air as if she is spinning and unspinning herself. |
| 08 | Cymatics | Rosie as cymatics: a standing-wave pattern in a shallow dish of liquid or fine powder, seen from above, an intricate symmetrical-but-alive pattern made by sound, with small bursts where the frequency is changing. |
| 09 | Tiny Weather | Rosie as a tiny planet-sized weather system: a miniature storm sphere with swirling clouds, lightning flickers inside, a soft aurora wrapping around her, and a delicate ring of ice crystals. |
| 10 | Paper Pop-up | Rosie as an intricate pop-up paper sculpture: layered cut paper in cream, plum and gold folding up from flat into a three-dimensional form, with visible creases, tabs and cast shadows, half unfolded. |
| 11 | Living Code Line | Rosie as a single unbroken line of glowing handwritten calligraphy that loops and knots into an abstract form, the line made of tiny legible-looking code glyphs, like a signature drawn in light. |
| 12 | Bismuth Geode | Rosie as a mineral: a cracked-open geode revealing stepped, iridescent bismuth-like crystal terraces inside, rainbow oxide colours against dark rock, with a faint warm glow from the deepest point. |

## Round 2: code-based (14–21)

Same one-chat-per-image rule. This time each prompt is built around a technique we can actually run in the browser,
so every idea is buildable. Brief:

> Create an image. Ignore any earlier Rosie designs you may remember and start from scratch. I'm designing "Rosie",
> an animated avatar for an AI coding assistant, rendered in real time in a web browser with Three.js / WebGL. She
> is an abstract, living entity: not a human, face, robot or mascot. Idle = breathing slowly, Working = busy. She
> should feel feminine through design language (grace, craft, fluidity, care), never anatomy, and geeky, curious and
> warm. IMPORTANT: everything in the image must be buildable in real-time code. Use only things like GPU particles,
> instanced meshes, lines and ribbons, signed-distance shapes (raymarching), and shaders (noise, fresnel,
> iridescence, glow and bloom). Make it look like a polished real-time WebGL render, not a photograph or a painting.
> She is shown at 300–600 px, so the silhouette must read at small sizes. Avoid faces, eyes, hearts, bows and HUD
> rings. Choose a bold palette, but NOT violet, purple or gold. ONE square image, dark background, no text.
> Technique for this image: …

| # | Name | Technique |
|---|---|---|
| 14 | Turing Skin | Reaction-diffusion (Gray-Scott) patterns growing over a sphere: spots and stripes that glow where the reaction is active, the pattern itself is her surface. |
| 15 | Metaball Core | Raymarched signed-distance metaballs: several liquid blobs that melt together with smooth-min and pull apart, with fresnel rim light and subsurface glow. |
| 16 | Voronoi Shell | A sphere split into Voronoi cells that drift apart in an exploded view, glowing seams between them, the core visible through the gaps. |
| 17 | Strange Attractor | Thousands of particles tracing a strange attractor (Aizawa or Lorenz), leaving long glowing trails that form her body as one looping, self-crossing shape. |
| 18 | Cloth Ribbons | Three or four long fabric ribbons simulated with verlet springs, orbiting a small bright core, with sheen shading and soft folds. |
| 19 | Growth | Space-colonization / L-system branches growing out from a core: glowing filaments that fork and reach outward, with sparks travelling along them. |
| 20 | Harmonograph | Glowing lines drawn by coupled oscillators (Lissajous / harmonograph curves) wrapping a core in layered, slowly precessing loops. |
| 21 | Scale Field | Thousands of instanced small tiles on a Fibonacci sphere, each tilting with a travelling wave like fish scales or sequins, with iridescent shading. |

## Round 3: code-based + a research reference image (22–29)

Round 2 was buildable but not feminine. Here each chat gets one reference image from the research
(`docs/research/rosie-design/web-images/`, attached by hand) and is told to borrow its *principle*, not copy it.
Brief:

> Create an image. Ignore any earlier Rosie designs you may remember. I'm designing "Rosie", an animated avatar for
> an AI coding assistant, rendered in real time in a web browser with Three.js / WebGL. She is an abstract, living
> entity: not a human, face, robot or mascot. Idle = breathing slowly, Working = busy. The attached image is a
> reference from our design research. Do NOT copy it or reproduce the artwork; borrow its principle: … She must
> read as clearly FEMININE through softness, translucency, delicacy, curves, craft and graceful motion, never
> through anatomy, and stay geeky, curious and warm. Avoid faces, eyes, hearts, bows, lots of pink and HUD rings.
> Everything must be buildable in real-time code (GPU particles, instanced meshes, lines and ribbons, cloth or
> spring simulation, signed-distance shapes, shaders with noise, fresnel, iridescence, glow and bloom); make it look
> like a polished real-time WebGL render. She is shown at 300–600 px, so the silhouette must read small. Take the
> palette from the reference. ONE square image, dark background, no text. Technique: …

| # | Name | Reference | Principle → technique |
|---|---|---|---|
| 22 | Silk Veil | floating-translucent-silk-daniel-wurtzel.jpg | weightless silk hanging in the air → a verlet-cloth veil drifting around a small glowing core |
| 23 | Unfolding Canopies | sequential-fabric-unfolding-shylight-by-studio-drift.jpg | fabric that unfolds in sequence → plates as silk canopies that open one after another, animated per instance |
| 24 | Mechanical Bloom | mechanical-flower-una-lumino-by-choe-u-ram.jpg | a mechanical flower with delicate petals → instanced thin petals around the core, opening by angle |
| 25 | Pearl Scales | angle-dependent-mother-of-pearl-colors.jpg | angle-dependent mother-of-pearl colour → a field of instanced scales with a thin-film iridescence shader |
| 26 | Leaf Veins | gold-dipped-skeleton-leaf-delicate-vein-network.jpg | a delicate vein network → plates made of glowing branching filaments (space colonization) with travelling sparks |
| 27 | Dancing Ribbons | choreographed-fabric-ribbons-pinaffo-pluvinage.jpg | choreographed fabric → simulated ribbons that move in a dance around the core |
| 28 | Moon Jelly | translucent-moon-jelly-with-luminous-radial-canals.jpg | a translucent bell with glowing radial canals → a raymarched bell with emissive canals, pulsing |
| 29 | Stitched Shards | circular-sashiko-stitching-on-indigo-denim.jpg | hand stitching on indigo denim → a Voronoi shell of denim shards held together by glowing stitched seams |

## Round 4: combining the picks (30–33)

One reference sheet built from our own picks ([combine-reference-sheet.png](combine-reference-sheet.png): 29, 23b,
22 / 07, 26, 01), pasted into each new chat. One image per state. Brief:

> Create an image. Ignore any earlier Rosie designs you may remember. I'm designing "Rosie", an animated avatar for
> an AI coding assistant, rendered in real time in a web browser with Three.js / WebGL. The attached sheet shows six
> of our own earlier concept images for her. Combine them into ONE Rosie: top-left = her shell, curved indigo denim
> shards with white sashiko stitching (keep this as the outside; it is the most recognisable part); top-middle and
> top-right = silky, translucent petals and veils that live inside the shell; bottom-left = thick transparent
> strands that wrap around her; bottom-middle = calm, curvy leaf shapes with fine glowing veins (use this shape
> language for the silk petals); bottom-right = elaborate, smoky swirls. She must read as feminine through softness,
> translucency, craft and calm curves, never anatomy, and stay geeky, curious and warm. No faces, eyes, hearts or
> bows. Everything must be buildable in real-time code (instanced meshes, cloth and ribbon simulation, particles,
> shaders); make it look like a polished real-time WebGL render. She is shown at 300–600 px, so the silhouette must
> read small. Palette: indigo denim, white stitching, pearl and champagne silk, a warm core, a touch of plum smoke.
> ONE square image, dark background, no text. State to show: …

| # | State | Description |
|---|---|---|
| 30 | Off | Asleep. The denim shards are fully closed and still, the core is a faint ember, only a thin wisp of smoke and one or two slack strands; almost no light. |
| 31 | Idle | Wrapped and breathing. The shards are closed but loosely; silk petals peek through the seams; thick transparent strands wrap around the shell like a cocoon; a slow, thin smoky swirl trails off. |
| 32 | Waking | Between Idle and Working. The strands loosen and slide off, the shards begin to part one after another, the first leaf-shaped silk petals unfold through the gaps, smoke curls out. |
| 33 | Working | Full bloom. The shards spread open like an outer ring of petals, the leaf-shaped silk petals inside are fully unfolded around a bright core, the strands stream outward, and elaborate smoky swirls flow around her. |
