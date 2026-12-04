// The shell: stippled denim plates with hot rolled hems and orange double topstitching, each plate opening like a
// petal on a hinge along one of its edges. The plates can also be metal (steel, gold or copper): the same twill
// points then read as brushed streaks that mirror a studio around her, and the stitches become rivets.
import * as THREE from 'three';
import { commonUniforms, pointsMaterial, mulberry32 } from '../sprites.js';
import { PlateLayout } from '../plates.js';

const V3 = THREE.Vector3;
const KIND = { cloth: 0, inner: 1, hem: 2, stitch: 3 };

// Points on a plate are placed by angle, not through a flat tangent plane: `expAt(c, U, W)(x, y)` is the point on the
// unit sphere at an angle of |(x, y)| from the centre c, in the direction x U + y W. A tangent plane only reaches
// part of the way to 90°, and big plates (few of them, or shapes bigger than their cell) reach further: their cloth
// stopped at a square with straight sides and sharp corners, and their hem at a circle inside the plate.
const expAt = (c, U, W) => (x, y) => {
  const th = Math.hypot(x, y), s = th > 1e-9 ? Math.sin(th) / th : 1;
  return new V3().copy(c).multiplyScalar(Math.cos(th)).addScaledVector(U, x * s).addScaledVector(W, y * s);
};

// How far from the plate's centre, along `pointAt(angle)`, it stays `inside` (bisection), up to just short of the
// opposite side of the sphere.
function reach(pointAt, inside) {
  let lo = 0, hi = 3.1;
  for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (inside(pointAt(mid))) lo = mid; else hi = mid; }
  return lo;
}

function buildPlate(layout, i, gap, density, rnd) {
  const c = layout.centres[i], U = layout.U[i], W = layout.W[i];
  const margin = p => layout.marginAt(p, i, gap);
  const pos = [], kind = [], seed = [], bri = [], edge = [], phase = [];
  const push = (p, r, k, b, e, ph) => { pos.push(p.x * r, p.y * r, p.z * r); kind.push(k); seed.push(rnd()); bri.push(b); edge.push(e); phase.push(ph); };
  const at = expAt(c, U, W);
  // how far out the plate reaches, at its farthest: the cloth is laid over a square just that big
  let ext = 0;
  for (let s = 0; s < 96; s++) { const a = s / 96 * Math.PI * 2; ext = Math.max(ext, reach(r => at(Math.cos(a) * r, Math.sin(a) * r), p => margin(p) > 0)); }
  ext = Math.min(3.1, ext * 1.04 + .02);

  // cloth: points laid along diagonal twill lines, with the weave's raised ribs brighter
  const dw = .026 / Math.sqrt(density), da = .0105 / Math.sqrt(density);
  let line = 0;
  for (let w = -ext; w <= ext; w += dw, line++) {
    let step = 0;
    for (let a = -ext; a <= ext; a += da, step++) {
      const x = (a - w) * .7071 + (rnd() - .5) * da * .7, y = (a + w) * .7071 + (rnd() - .5) * dw * .35;
      const p = at(x, y), m = margin(p);
      if (m <= 0) continue;
      const rib = ((step >> 1) + line) % 4 < 2 ? 1 : .32;        // 2/2 twill: ribs run diagonally
      const b = Math.min(1, rib * (.8 + rnd() * .4));
      const e = Math.min(1, m / .12);
      const lift = 1 + .016 * Math.max(0, 1 - m / .035);        // raised hem along the edge
      push(p, lift, KIND.cloth, b, e, 0);
      if ((step & 1) === 0 && (line & 1) === 0) push(p, .962, KIND.inner, b, e, 0);
    }
  }

  // contours: march out from the centre to where the margin hits `level`
  const contour = level => {
    const pts = [], N = Math.round(Math.max(180, 720 * ext / 1.5));   // smaller plates need fewer steps round
    for (let s = 0; s < N; s++) {
      const ang = s / N * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
      const d = reach(r => at(dx * r, dy * r), p => margin(p) > level);
      pts.push(at(dx * d, dy * d));
    }
    pts.push(pts[0]);
    return pts;
  };
  // call fn every ds along a closed contour, with the distance travelled
  const along = (pts, ds, fn) => {
    let L = 0, next = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], seg = a.distanceTo(b);
      while (next <= L + seg) { const t = (next - L) / seg; fn(new V3().lerpVectors(a, b, t).normalize(), next); next += ds; }
      L += seg;
    }
  };

  // hem: a hot rolled edge that wraps from the outer face down to the inner one, so the plate has thickness
  const hem = contour(0);
  const hemDs = .0042 / Math.sqrt(density);
  [[1.016, 1], [1.004, .85], [.99, .6], [.976, .4]].forEach(([r, b]) =>
    along(hem, hemDs, (p, L) => push(p, r + (rnd() - .5) * .004, KIND.hem, b, 0, L)));

  // stitches: two rows of dashes, like the orange double topstitch on the jeans
  for (const level of [.065, .092]) along(contour(level), .0036 / Math.sqrt(density), (p, L) => {
    if ((L / .034) % 1 < .58) push(p, 1.009, KIND.stitch, 1, 0, L);
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const [k, v] of [['aKind', kind], ['aSeed', seed], ['aB', bri], ['aEdge', edge], ['aPhase', phase]])
    g.setAttribute(k, new THREE.Float32BufferAttribute(v, 1));
  return { g, c, U, W, ext };
}

// One continuous sheet for a plate (the metal's "One sheet" form): rings from the centre out to just inside the hem,
// following the plate's own outline, so the rim sits on its edge. Uses no random numbers, so the layout stays put.
function buildSheet(layout, i, gap) {
  const c = layout.centres[i], U = layout.U[i], W = layout.W[i];
  const at = expAt(c, U, W);
  const N = 160, K = 14, pos = [c.x, c.y, c.z], idx = [];
  for (let s = 0; s < N; s++) {
    const ang = s / N * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
    const d = reach(r => at(dx * r, dy * r), p => layout.marginAt(p, i, gap) > .004);
    for (let k = 1; k <= K; k++) { const t = k / K; const p = at(dx * d * t, dy * d * t); pos.push(p.x, p.y, p.z); }
  }
  const v = (s, k) => k === 0 ? 0 : 1 + (s % N) * K + (k - 1);
  for (let s = 0; s < N; s++) for (let k = 0; k < K; k++) {
    if (k === 0) { idx.push(0, v(s, 1), v(s + 1, 1)); continue; }
    idx.push(v(s, k), v(s, k + 1), v(s + 1, k + 1), v(s, k), v(s + 1, k + 1), v(s + 1, k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// The sheet's look: the same studio the flakes mirror, worked out per pixel, with fine brushed streaks across the
// plate and a hammered ripple from a little noise in the normal. Solid and opaque, like the flakes.
const SHEET_VERT = `
  uniform float uDist;
  varying vec3 vN, vV, vL; varying float vNear;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vN = normalize(normalMatrix * normalize(position));
    vV = mv.xyz; vL = position;
    vNear = clamp(.5 - (-mv.z - uDist) * .55, 0., 1.);
    gl_Position = projectionMatrix * mv;
  }`;
const SHEET_FRAG = `
  uniform float uTime, uPower, uCore, uEnergy, uGain, uLightMul, uMaterial, uShine, uPolish, uHammer, uBrush, uMetalGlow, uPlateBloom;
  varying vec3 vN, vV, vL; varying float vNear;
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main(){
    vec3 tint = uMaterial < 1.5 ? vec3(.78, .8, .84) : uMaterial < 2.5 ? vec3(1., .7, .22) : vec3(.98, .45, .25);
    vec3 v = normalize(-vV);
    // hammered: the normal ripples with a soft noise, as much as Hammering says
    vec3 q = vL * 55.;
    vec3 bump = vec3(noise(q), noise(q + 17.3), noise(q + 41.7)) - .5;
    vec3 n = normalize(normalize(vN) + bump * uHammer * .8);
    if (!gl_FrontFacing) n = -n;
    float f = dot(n, v), fres = pow(1. - abs(f), 2.2);
    vec3 r = reflect(-v, n);
    vec3 env = mix(vec3(.015), vec3(.32), smoothstep(-.5, .9, r.y));
    env += vec3(2.) * pow(max(0., 1. - abs(r.y - .38) * 2.8), 4. * uPolish);
    env += vec3(1.1) * pow(max(0., 1. - abs(r.x + .42) * 2.2), 4. * uPolish) * smoothstep(-.5, .2, r.y);
    env += vec3(1., .4, .1) * .5 * uCore * pow(max(0., -r.y), 2.);
    float spec = pow(max(0., dot(r, normalize(vec3(.35, .6, .72)))), 60. * uPolish) * 3. * sqrt(uPolish);
    vec3 F = tint + (1. - tint) * pow(1. - abs(f), 5.);
    // brushed: fine streaks along one direction across the plate, a little uneven along their length
    float streak = noise(vec3(dot(vL, vec3(.7, .1, -.7)) * 900., dot(vL, vec3(.1, .99, .1)) * 12., 0.));
    float brush = mix(1. - uBrush, 1. + uBrush * .33, streak);
    vec3 col = (env * F * brush + tint * spec * streak) * .42 * uShine;
    vec3 wn = normalize(vN);
    col += tint * .08 * pow(.5 + .5 * sin(dot(r, normalize(vec3(.55, .8, .25))) * 6. - uTime * (.5 + uEnergy * 1.5)), 7.);
    col *= gl_FrontFacing ? 1. : .3;
    float k = uGain * uPower * mix(.38, 1., vNear) * uLightMul;
    gl_FragColor = vec4(col * k, .15 * uMetalGlow * uPlateBloom * dot(col, vec3(.3, .59, .11)) * (1. - .7 * fres) * k);
  }`;

const PLATE_VERT = `
  attribute float aKind, aSeed, aB, aEdge, aPhase;
  uniform float uTime, uPower, uCore, uEnergy, uSize, uPx, uDist, uGain, uPlateBloom, uMaterial, uFlakeSize, uFlakeKeep,
    uShine, uPolish, uHammer, uBrush, uSparkle, uMetalGlow, uSheet, uDensity;
  varying vec3 vCol; varying float vHot, vBloom;
  const float MIN_PX = 2.5;   // the smallest glowing point drawn, in device pixels (see the end)
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vec3 n = normalize(normalMatrix * normalize(position));
    vec3 v = normalize(-mv.xyz);
    float f = dot(n, v);
    float fres = pow(1. - abs(f), 2.2);
    float near = clamp(.5 - (-mv.z - uDist) * .55, 0., 1.);         // 1 at the front of the orb, 0 at the back
    float tw = .72 + .28 * sin(uTime * (1.1 + aSeed * 3.3) + aSeed * 61.);
    float glint = pow(max(0., sin(uTime * (.3 + aSeed * .5) + aSeed * 137.)), 70.) * 3.;
    vec3 wn = normalize(mat3(modelMatrix) * normalize(position));
    float sheen = pow(.5 + .5 * sin(dot(wn, normalize(vec3(.55, .8, .25))) * 6. - uTime * (.5 + uEnergy * 1.5)), 7.);
    vec3 col; float size = 1.; vHot = 0.; vBloom = 0.;
    // metal: 0 denim, 1 steel, 2 gold, 3 copper
    bool metal = uMaterial > .5;
    vec3 tint = uMaterial < 1.5 ? vec3(.78, .8, .84) : uMaterial < 2.5 ? vec3(1., .7, .22) : vec3(.98, .45, .25);
    if (aKind < .5 && metal) {                          // brushed metal: mirrors a dim studio with a bright softbox band
      // each flake sits at its own slight angle, like hammered metal
      vec3 jit = fract(vec3(aSeed * 91.7, aSeed * 47.3, aSeed * 13.1) * 7.13) - .5;
      vec3 r = reflect(-v, normalize(n + jit * uHammer));   // in view space, so the reflections slide as the shell turns
      vec3 env = mix(vec3(.015), vec3(.32), smoothstep(-.5, .9, r.y));                      // dark floor, grey ceiling
      env += vec3(2.) * pow(max(0., 1. - abs(r.y - .38) * 2.8), 4. * uPolish);                      // softbox band overhead
      env += vec3(1.1) * pow(max(0., 1. - abs(r.x + .42) * 2.2), 4. * uPolish) * smoothstep(-.5, .2, r.y);   // a side strip light
      env += vec3(1., .4, .1) * .5 * uCore * pow(max(0., -r.y), 2.);                        // the warm glow below
      float spec = pow(max(0., dot(r, normalize(vec3(.35, .6, .72)))), 60. * uPolish) * 3. * sqrt(uPolish);   // sharper and hotter when polished
      vec3 F = tint + (1. - tint) * pow(1. - abs(f), 5.);  // Schlick: metals go white at grazing angles
      float brush = mix(1. - uBrush, 1. + uBrush * .33, aB);                 // the twill ribs become brushed streaks
      col = (env * F * brush + tint * spec * aB) * .42 * uShine;   // solid, so no overlap adds up: keep it under the bloom
      col += tint * sheen * .08 * aB;
      col += vec3(1., .35, .08) * .05 * uCore * (1. - smoothstep(0., .3, aEdge));   // warmed by the hem near the edge
      col *= f > 0. ? 1. : .3;
      col *= .85 + .15 * tw;
      col += vec3(1.) * glint * aB * .25 * uSparkle;
      vHot = 0.;
      size = aSeed < uFlakeKeep && uSheet < .5 ? uFlakeSize : 0.;   // fewer, bigger flakes (Flake amount, Flake size), drawn solid (METAL_FRAG); none on One sheet
      vBloom = .15 * uMetalGlow * uPlateBloom * dot(col, vec3(.3, .59, .11)) * (1. - .7 * fres) * step(0., f);   // metal glows less
    } else if (aKind < .5) {                            // cloth stipple
      vec3 deep = vec3(.012, .045, .19), mid = vec3(.04, .24, .9), hi = vec3(.42, .86, 1.7);
      col = mix(deep, mid, aB) * .75;
      col = mix(col, hi, fres * .75);
      col *= .35 + 1.6 * fres + .5 * (1. - smoothstep(0., .3, aEdge));
      col += hi * sheen * .2 * aB;
      col *= f > 0. ? 1. : .3;                          // the shell's far side, seen through, stays faint
      col *= tw;
      col += vec3(.8, .95, 1.4) * glint * aB * .6;
      vHot = .35 * aB + glint;
      size = 1.35 + .7 * aB;
      // the faces glow in the bloom too: the rims already pass its threshold, so mostly where the plate faces us
      vBloom = uPlateBloom * dot(col, vec3(.3, .59, .11)) * (1. - .7 * fres) * step(0., f);
    } else if (aKind < 1.5 && metal) {                  // the flakes cover the inner face
      col = vec3(0.); size = 0.;
    } else if (aKind < 1.5) {                           // inner face, lit by the core
      col = vec3(1., .3, .05) * .1 * uCore * (.6 + .4 * tw) + vec3(.01, .03, .1);
      size = 1.3;
    } else if (aKind < 2.5 && metal) {                  // a crisp bevelled rim, not a rolled fabric hem
      // the hem's four rings run from the outer face (aB 1) down to the inner one (aB .4): the top of the bevel catches
      // the light, the rest falls away into shadow
      vec3 r = reflect(-v, n);
      float spec = pow(max(0., dot(r, normalize(vec3(.35, .6, .72)))), 24. * uPolish);
      float band = pow(max(0., 1. - abs(r.y - .38) * 2.8), 2. * uPolish);
      col = tint * (.22 + .6 * band + 1.5 * spec) * pow(aB, 3.) * uShine;   // a bright top line, dark below
      col += vec3(1., .35, .08) * .05 * uCore * (1. - aB);   // a faint warmth from the core on the inner rings
      col *= f > 0. ? 1. : .3;
      size = 1.5;
    } else if (aKind < 2.5) {                           // hot hem
      col = mix(vec3(1.1, .26, .03), vec3(1.9, .75, .22), aB * aB) * (.7 + .6 * fres) * (.85 + .15 * tw) * .32;
      col *= f > 0. ? 1. : .3;
      vHot = aB;
      size = 1.5 + 1.1 * aB;
    } else if (metal) {                                 // rivets along the stitch rows
      float k = fract(aPhase / .05);
      vec3 r = reflect(-v, n);
      float spec = pow(max(0., dot(r, normalize(vec3(.45, .7, .55)))), 30.);
      col = k < .1 ? (tint * (.35 + .6 * fres) + vec3(1.4) * spec) * .6 : vec3(0.);
      col *= f > 0. ? 1. : .2;
      vHot = .3 + spec;
      size = k < .1 ? 2.3 : 0.;
    } else {                                            // stitches, with light running along them
      float run = pow(.5 + .5 * sin(aPhase * 9. - uTime * (1.2 + 3.5 * uEnergy)), 10.);
      col = (vec3(1.25, .4, .06) * (.55 + .5 * fres) + vec3(2.2, 1.1, .4) * run * (.4 + uEnergy)) * .6;
      col *= f > 0. ? 1. : .2;
      vHot = .5 + run;
      size = 1.7;
    }
    col *= uGain * uPower * mix(.38, 1., near);
    vBloom *= uGain * uPower * mix(.38, 1., near);
    gl_Position = projectionMatrix * mv;
    // Density lays more points, closer together, so the plate keeps its look: the face points (cloth, inner face,
    // flakes) shrink as they pack in, and the edge lines (hem, stitches), which only get more points along their
    // length, dim instead, since glowing points add up. Metal is solid, so its lines don't add up and stay as they are.
    float px = size * uSize * uPx * (uDist / -mv.z) * mix(1.25, 1., near);   // on screen, before Density
    if (aKind < 1.5) {
      float s = px * inversesqrt(uDensity);
      // a point smaller than a pixel still lights a whole one, so once they shrink that far, dim them to match
      if (!metal) { float k = max(px, 1.) * max(px, 1.) / (uDensity * max(s, 1.) * max(s, 1.)); col *= k; vBloom *= k; }
      px = s;
    } else if (!metal) col *= inversesqrt(uDensity);
    // Glowing points smaller than about 2.5 pixels flicker as they move: each frame one lands a little differently on
    // the pixel grid, and a soft dot that small is lit on one, two or four pixels by turns. At 2x they are big enough;
    // at lower resolutions they weren't. So draw them at least that big, dimmed by the area they grew by (a sprite's
    // light goes with its area), which keeps the same light, spread smoothly over the pixels it falls on.
    if (!metal && px > 0. && px < MIN_PX) { float k = max(px, 1.) / MIN_PX; col *= k * k; vBloom *= k * k; px = MIN_PX; }
    gl_PointSize = px;
    // a point of size 0 is still drawn a pixel wide (GPUs clamp the size to at least 1): hidden flakes and rivets would
    // leave solid dots, so move them off screen instead
    if (px <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    vCol = col;
  }`;

// Metal flakes: solid discs, not glowing sprites, so overlapping flakes cover each other instead of adding up into a
// glow. Each is a little darker at its rim, like a domed scale. Alpha carries the extra bloom, as in sprites.js.
const METAL_FRAG = `
  uniform float uLightMul;
  varying vec3 vCol; varying float vHot, vBloom;
  void main(){
    vec2 c = gl_PointCoord * 2. - 1.; float d = dot(c, c);
    if (d > 1.) discard;
    gl_FragColor = vec4(vCol * (1. - .4 * d) * uLightMul, vBloom * uLightMul);
  }`;

// Shell opacity: a backing just inside each plate. Solid (opacity 1) it is the plate's sheet, writing only depth,
// and hides whatever is behind the plate (the core, the inner wisps, the far side of the shell, ribbons passing
// behind); it is drawn before everything else. Its colour comes from the film (below), drawn just in front of it,
// so 100 % looks like 99 % with nothing showing through, instead of jumping to black.
const backingMaterial = plateUniforms => new THREE.ShaderMaterial({
  uniforms: { ...plateUniforms, uOpacity: { value: 0 }, uBackSize: { value: 8 } },
  depthTest: true, depthWrite: true, transparent: false, colorWrite: false, side: THREE.DoubleSide,
  vertexShader: `
    uniform float uOpacity;
    void main(){
      // just behind the film, with the plate's exact edges (points here stuck out past the edges as dark scallops)
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position * .945, 1.);
      if (uOpacity < .999) gl_Position = vec4(2., 2., 2., 1.);   // part see-through: nothing hidden
    }`,
  fragmentShader: `void main(){ gl_FragColor = vec4(0.); }`,
});

// Part see-through, each plate is a translucent film instead (the plate's sheet, just inside it): drawn after the
// inside of the orb and without writing depth, it lays the plate's own dark tint over what is behind it at the
// opacity's strength, so the core, rings and particles show through, tinted, instead of as black speckle. It is one
// sheet per plate, so nothing stacks up; only the near side's is drawn, so the core is covered once; and the plates'
// own glow is drawn after it, on top. Alpha (the extra bloom, see sprites.js) is dimmed the same way.
const filmMaterial = plateUniforms => new THREE.ShaderMaterial({
  uniforms: { ...plateUniforms, uOpacity: { value: 0 }, uBackTint: { value: new THREE.Color(.02, .05, .14) }, uInnerTint: { value: new THREE.Color(.11, .08, .13) } },
  depthTest: true, depthWrite: false, transparent: true, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `
    uniform float uOpacity; varying float vFace;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position * .955, 1.);
      vFace = dot(normalMatrix * normalize(position), -mv.xyz);   // > 0 on the near side of the shell
      gl_Position = projectionMatrix * mv;
      if (uOpacity <= .001) gl_Position = vec4(2., 2., 2., 1.);
    }`,
  fragmentShader: `
    uniform float uOpacity; uniform vec3 uBackTint; varying float vFace;
    uniform vec3 uInnerTint;
    void main(){
      // the plate's inside (an open plate seen from within, or the far side through a gap): its lining, lit warm by
      // the core. Added, not laid over (alpha 0), so it never covers the core's glow drawn before it; it was left
      // unpainted, and the solid backing showed there as black
      if (vFace < 0.) { gl_FragColor = vec4(uInnerTint * min(uOpacity, 1.), 0.); return; }
      gl_FragColor = vec4(uBackTint, min(uOpacity, 1.));
    }`,
});

// The metal settings (build settings, see config.js), and the shader uniform each one sets.
export const METAL_UNIFORMS = { flakeSize: ['uFlakeSize'], flakeAmount: ['uFlakeKeep'], metalShine: ['uShine'],
  metalPolish: ['uPolish'], metalHammer: ['uHammer'], metalBrush: ['uBrush'], metalSparkle: ['uSparkle'], metalGlow: ['uMetalGlow'] };

// The colour the plate faces glow in the bloom, for each material: denim, steel, gold, copper.
export const PLATE_GLOW = [[.3, .62, 1.3], [.75, .8, .9], [1.1, .72, .25], [1.1, .5, .28]];

const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4();

export class Shell {
  /** @param occMaterial the ray mask material (see Rays): each plate is also drawn into the ray mask with it */
  constructor(occMaterial) {
    this.uniforms = commonUniforms();
    this.uniforms.uPlateBloom = { value: 1 };
    this.uniforms.uMaterial = { value: 0 };     // 0 denim, 1 steel, 2 gold, 3 copper
    // metal only, set from the Tune panel (see METAL_UNIFORMS): flake size and share, reflection brightness, how sharp
    // the reflections are, how much each flake leans its own way, the brushed streaks, the sparkle, and the bloom
    for (const [u] of Object.values(METAL_UNIFORMS)) this.uniforms[u] = { value: 1 };
    this.uniforms.uSheet = { value: 0 };
    this.uniforms.uDensity = { value: 1 };      // the Density build setting (see PLATE_VERT)        // metal as one sheet per plate instead of flakes
    this.sheetMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG,
      side: THREE.DoubleSide, blending: THREE.NoBlending, depthTest: true, depthWrite: true, transparent: false });
    this.denimMaterial = this.material = pointsMaterial(this.uniforms, PLATE_VERT, true);
    this.metalMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: PLATE_VERT, fragmentShader: METAL_FRAG,
      defines: { EXTRA_BLOOM: 1 }, blending: THREE.NoBlending, depthTest: true, depthWrite: true, transparent: false });
    this.backing = backingMaterial(this.uniforms);
    this.film = filmMaterial(this.uniforms);
    this.occMaterial = occMaterial;
    this.group = new THREE.Group();             // the shell's tilt; the orb turns and floats it
    this.group.rotation.set(.42, 0, .28);
    this.plates = [];
  }

  /** (Re)build the plates from the build settings: count, shape, shape size, gap and density. */
  build({ count, shape, shapeSize, gap, density, petalLayout = 1 }, open) {
    this.pinwheel = +petalLayout === 1;
    for (const p of this.plates) { this.group.remove(p.obj, p.occ, p.back, p.sheet, p.film); p.obj.geometry.dispose(); p.sheet.geometry.dispose(); }
    const layout = this.layout = new PlateLayout(count, +shape, shapeSize), rnd = mulberry32(11), tiltRnd = mulberry32(17);
    const inside = i => p => layout.marginAt(p, i, gap) > 0;
    this.gap = gap;
    this.plates = layout.centres.map((_, i) => {
      const { g, c, U, W, ext } = buildPlate(layout, i, gap, density, rnd);
      const at = expAt(c, U, W);
      // how wide the plate is: the angle from its centre to its farthest corner (for the barrier, see barrier.js)
      const alpha = Math.min(Math.PI, (ext - .02) / 1.04);
      const obj = this.#plateObject(g, this.material);
      const occ = this.#plateObject(g, this.occMaterial);    // the same plate, drawn into the ray mask
      occ.layers.set(1);
      const sheet = new THREE.Mesh(buildSheet(layout, i, gap), this.sheetMaterial);   // the plate as one metal sheet
      const back = new THREE.Mesh(sheet.geometry, this.backing);   // the plate's exact outline, as a solid backing
      back.matrixAutoUpdate = false; back.frustumCulled = false; back.renderOrder = -10;
      sheet.matrixAutoUpdate = false; sheet.frustumCulled = false; sheet.visible = this.uniforms.uSheet.value > .5;
      const film = new THREE.Mesh(sheet.geometry, this.film);   // part see-through: the plate as a tinted film
      film.matrixAutoUpdate = false; film.frustumCulled = false; film.renderOrder = 5;   // after the orb's inside
      obj.renderOrder = 6;                                                          // the plate's glow on top of it
      this.group.add(obj, occ, back, sheet, film);
      // each plate opens like a petal: it swings out about a hinge on one of its edges
      // Pinwheel: every plate hinges on the side it turns towards about the shell's axis, so each free edge lifts over
      // its neighbour's hinged edge, like roof tiles, and no two plates swing into each other. Random: any edge.
      let ang = rnd() * Math.PI * 2;
      if (this.pinwheel) {
        const t = new V3(0, 1, 0).cross(c);
        if (t.lengthSq() < .02) t.set(1, 0, 0).cross(c);   // at the poles: any steady way round
        ang = Math.atan2(t.dot(W), t.dot(U));
      }
      const dir = new V3().addScaledVector(U, Math.cos(ang)).addScaledVector(W, Math.sin(ang));
      const d = reach(r => at(Math.cos(ang) * r, Math.sin(ang) * r), inside(i));
      const pivot = at(Math.cos(ang) * d, Math.sin(ang) * d);
      // its own lean, for Angle deviation: a random axis across the plate and how much of the slider it takes
      const ta = tiltRnd() * Math.PI * 2;
      const tiltAxis = new V3().addScaledVector(U, Math.cos(ta)).addScaledVector(W, Math.sin(ta));
      return { obj, occ, back, sheet, film, c, alpha, pivot, tiltAxis, tiltK: .35 + .65 * tiltRnd(), hinge: new V3().crossVectors(c, dir).normalize(),
               k: rnd(), k2: rnd(), lag: .9 + rnd() * 1.4, open: open, phase: rnd() * 6.28 };
    });
  }

  /** 0 denim, 1 steel, 2 gold, 3 copper: denim glows (additive sprites), metal is solid flakes. */
  setMaterial(id, sheet) {
    this.uniforms.uMaterial.value = id;
    const g = PLATE_GLOW[Math.round(id)] || PLATE_GLOW[0];       // the film takes the plate's own colour, deep
    this.film.uniforms.uBackTint.value.setRGB(g[0] * .06, g[1] * .06, g[2] * .06);
    const on = id > .5 && !!sheet;            // One sheet: metal only
    if (on !== this.uniforms.uSheet.value > .5) {
      this.uniforms.uSheet.value = on ? 1 : 0;
      for (const p of this.plates) p.sheet.visible = on;
    }
    const m = id > .5 ? this.metalMaterial : this.denimMaterial;
    if (m === this.material) return;
    this.material = m;
    for (const p of this.plates) p.obj.material = m;
  }

  #plateObject(g, material) {
    const o = new THREE.Points(g, material);
    o.matrixAutoUpdate = false; o.frustumCulled = false;
    return o;
  }

  /**
   * Open the plates towards the target's `open`, each at its own pace, place them, and set the backing.
   * Takes the frame (see Orb.frame) and the build's density; returns the shell opacity drawn.
   */
  update({ t, live, target, breath, openBoost, ease }, density) {
    for (const p of this.plates) {
      p.open += (target.open - p.open) * ease(p.lag * 1.3);
      this.#place(p, t, live.power, breath * live.breathPlates, openBoost, live.tilt * Math.PI / 180, live.petal);
      p.occ.matrix.copy(p.obj.matrix); p.back.matrix.copy(p.obj.matrix); p.sheet.matrix.copy(p.obj.matrix); p.film.matrix.copy(p.obj.matrix);
    }
    const opacity = Math.min(1, Math.max(0, live.shellOpacity));
    this.backing.uniforms.uOpacity.value = opacity; this.film.uniforms.uOpacity.value = opacity;
    this.backing.uniforms.uBackSize.value = 8 / Math.sqrt(density);
    this.uniforms.uDensity.value = density;   // the stipple lines spread out at low density
    return opacity;
  }

  #place(p, t, power, breath, openBoost, tilt, petal) {
    const o = p.open * openBoost;
    // Petals (0 .. 1): how much opening swings each plate out on a hinge and turns it a little, like a flower.
    // At 0 the plates lift straight out along their centres, facing out and keeping their place among their
    // neighbours. Angle deviation brings the swing in too (full from 15 degrees): either one is enough.
    const lean = Math.min(1, Math.max(petal, Math.abs(tilt) / (15 * Math.PI / 180)));
    const pushOut = o * (.03 + .1 * p.k) * (1 + 1.2 * (1 - lean)) + .006 * Math.sin(t * .9 + p.phase) * power + .012 * breath;   // plates part on the in-breath
    const flap = lean * (o * (.26 + .38 * p.k) + .02 * Math.sin(t * .7 + p.phase) * o);
    const twirl = lean * o * .3 * (p.k2 - .5) * (this.pinwheel ? .2 : 1);   // turning in place runs into the neighbours
    // a plate leaning askew dips one edge into the shell: lift it by as much, so that edge clears its neighbours
    const lift = this.pinwheel ? Math.abs(Math.sin(tilt * p.tiltK)) * Math.min(p.alpha, 1) * .6 + lean * o * .05 * p.k : 0;
    const M = p.obj.matrix, P = p.pivot;
    M.makeRotationAxis(p.c, twirl);                                                    // turn a little in place
    if (tilt) {                                                                        // lean askew, about its centre
      const c = p.c;
      m2.makeRotationAxis(p.tiltAxis, tilt * p.tiltK);
      m1.makeTranslation(-c.x, -c.y, -c.z); m3.makeTranslation(c.x, c.y, c.z);
      M.premultiply(m1).premultiply(m2).premultiply(m3);
    }
    m1.makeTranslation(-P.x, -P.y, -P.z);
    m2.makeRotationAxis(p.hinge, flap);
    const out = pushOut + lift;
    m3.makeTranslation(P.x + p.c.x * out, P.y + p.c.y * out, P.z + p.c.z * out);
    M.premultiply(m1).premultiply(m2).premultiply(m3);                                 // swing out on the hinge, lift off
  }
}
