# Concept renders

Procedural mood images for the directions in [rosie-design.md](../../rosie-design.md), drawn with canvas 2D in
headless Chromium (no image model). `engine.js` is a small 3D renderer (stitched denim and silk plates that open and
curl, particle streams, sashes, filigree, glow), `scenes.js` sets up the seven images.

```
node run.js <out-folder> [name-filter]    # writes PNGs; needs Playwright
```

The files in `../` are those PNGs converted to WebP.
