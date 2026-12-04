# Physics mechanics: ideas, ranked by CPU / GPU cost

Ideas for making the orb, the air and the particles behave more physically. They build on the flow field and flow
dust (`src/rosie/parts/flow.js`) and the shell barrier (`src/rosie/barrier.js`).

Costs are estimates from how the code runs today, not profiled. The particle movement happens in JavaScript on the
CPU, up to 4000 flow-dust particles per frame. The GPU cost is mostly the extra additive points and lines being
blended.

## Ranked, cheapest first

| # | Mechanic | CPU | GPU | Why |
|---|---|---|---|---|
| 1 | **Thrust and recoil**: the orb drifts and wobbles against the core's blowing, then settles back on a spring; plates can flutter in strong flow | ~0 | 0 | One spring on the whole orb, not per particle. |
| 2 | **Shockwave on boosts**: a flare sends out a pressure ring that pushes the dust and bends the swirls, then lets them fall back in | Very low | 0 | One expanding radius; each particle adds a push only while a ring is passing. |
| 3 | **Pointer stirs the air**: moving the pointer bends the streaks round the cursor | Very low | 0 | One extra term in `vel()` per particle: a distance check and a push. |
| 4 | **Shell drags the air**: the spinning shell carries the nearby air round with it (a boundary layer) | Very low | 0 | A spin term near the shell, about the same cost as the existing twist. |
| 5 | **Inertia and drag**: particles keep their own velocity and are pulled towards the air's speed (`v += (flow − v)·drag·dt`), so they overshoot bends and lag behind the breath; heavy sparks and light dust behave differently | Low | 0 | 3 extra floats and one blend step per particle. |
| 6 | **Heat rising**: warm particles rise near a hot core, then cool and sink as they move away | Low | ~0 | A temperature per particle and an up/down force; the colour shift is free in the shader. |
| 7 | **Bouncing off the plates**: particles bounce instead of only stopping, losing some speed (restitution) and sideways slide (friction); bounces feed the hit flashes | Low–medium | 0 | `barrier.constrain` already does the expensive test; bouncing only reflects the velocity. Cost grows with how many particles touch the shell. |
| 8 | **Turbulence (curl noise)**: small eddies on top of the smooth flow, stronger near the core and shell edges | Medium | 0 | Curl noise means several noise lookups per particle. A cached 3D grid would bring it down to low. |
| 9 | **Arcs follow charged dust**: arcs prefer paths along dense dust, and kick nearby particles outwards in a shockwave | Medium | Low | Each arc has to search for nearby dense dust; it needs a coarse grid. A few arcs at a time, so it stays manageable. |
| 10 | **Wake behind the plates**: air speeds up through the gaps between plates (the Venturi effect) and swirls in an eddy behind each plate | Medium–high | 0 | Each particle needs its distance to the nearest plate edge, for every plate, every frame. It's cheap if done only near the shell or from a baked lookup. |
| 11 | **Clumping and fading**: particles leave a faint trace in the air that fades over time, and others are drawn slightly towards it, growing smoke-like tendrils | High | Low–medium | It needs a density grid filled and read every frame, and possibly drawn too. It's the only one that would be worth moving to the GPU. |

## Budget

Today's flow loop is about 4000 particles × one `vel()` call plus one `constrain()` call per frame.

- Items 1–7 together add maybe 20–40% to that loop.
- Items 8 and 10 could each roughly double it unless they use a cached lookup grid.
- Item 11 is the first one that would really call for moving the particles to the GPU.

## Status

Built (build 75 and 77), each with a slider in the Physics group of the Tune panel (off at 0, and the group has an
on/off switch): 1 recoil, 2 shockwave, 3 pointer stirs, 4 shell drags the air, 5 inertia, 6 heat rises, 7 bounce off
the plates, 8 turbulence (an analytic curl field of two wave layers instead of a noise grid: no grid, a few cosines per
particle). Still open: 9, 10, 11.

## Suggested order

1. Cheapest set with the biggest visible change: inertia (5), pointer stirring (3), shockwave (2) and recoil (1), all
   nearly free.
2. Then turbulence (8) with a cached noise grid.
3. Each mechanic gets its own Tune slider, so it can be switched off or scaled.
