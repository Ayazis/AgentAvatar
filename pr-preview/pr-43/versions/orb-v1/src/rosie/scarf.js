// The last pass: the dark background and the scarf under the orb, with the bloomed orb and the rays added on top.
// The scarf is either painted (ChatGPT's unlit / lit / bright images, blended by light level) or lit in code by
// everything the orb draws.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FULLSCREEN_VERT } from './rays.js';
import { ORB_Y } from './config.js';

const SCARF_FRAG = `
  varying vec2 vUv; uniform sampler2D tDiffuse, tLit, tUnlit, tBright, tRays, tVol, tOcc, tNormal, tShadow, tReach, tLight, tGlow;
  uniform float uLit, uRays, uLightGain, uCode, uBloomK, uShellOpacity, uShowScarf; uniform vec2 uLightUV;
  // the view zoom (see Orb.setZoom), about the orb's place on the stage. The scarf and the background are worked out
  // on the stage (the unzoomed picture); the orb's own buffers are on screen, so they are read through V().
  uniform float uZoom; uniform vec2 uAnchor;
  vec2 V(vec2 st){ return uAnchor + (st - uAnchor) * uZoom; }
  uniform float uRelief, uShimmer, uCoreLight, uRayLight, uBloomLight, uDotLight;
  float shade(vec3 N, vec2 d, float z){ return max((dot(N, normalize(vec3(d, z))) + .15) / 1.15, 0.); }
  void main(){
    vec2 p = uAnchor + (vUv - uAnchor) / uZoom;               // where on the stage
    vec2 lightUV = uAnchor + (uLightUV - uAnchor) / uZoom;
    float onStage = step(0., p.x) * step(p.x, 1.) * step(0., p.y) * step(p.y, 1.);   // zoomed out: no scarf past its edges
    float r = length((p - vec2(.5, .66)) * vec2(1.35, 1.));
    vec3 bg = mix(vec3(.016, .004, .013), vec3(.002, .001, .003), smoothstep(.05, .95, r));
    bg += vec3(.04, .012, .006) * exp(-pow(length((p - vec2(.5, .14)) * vec2(1., 2.6)), 2.) * 3.) * min(uLit, 1.5);   // warm floor
    vec4 u = texture2D(tUnlit, p), l = texture2D(tLit, p), b = texture2D(tBright, p);
    u.a *= onStage; l.a *= onStage; b.a *= onStage;
    vec4 painted = uLit < 1. ? mix(u, l, uLit) : mix(l, b, smoothstep(0., 1., uLit - 1.));   // more light: lit, then bright

    // code light: the unlit scarf lit by the orb, from four sources, each tracked on its own so the scarf rises and
    // falls with exactly what lights it. The normals shape the folds; the reach mask (where ChatGPT's bright version
    // has light) keeps the light out of places the painting leaves dark.
    //  - the core: a warm point light at the core, as bright as the core glow and flickering with its heart
    //  - the rays: the shafts themselves, read where they fall on the scarf, so their pattern crosses the folds
    //  - the bloom: the orb's glow as it spills over the scarf, read there and on the way up to the orb
    //  - the particles: the orb drawn small into a light buffer (without the core's glow); a grid of spots over
    //    its lower half, each lighting the scarf from its own direction in its own colour. Shimmer: each spot
    //    also reads the buffer almost sharp, so a spark or a wisp's head passing over it flashes on the folds.
    // Relief: how much the normals count. 1 is the light alone; higher tilts the light more steeply over the folds and
    // the weave, and also shades the art itself, as if lit softly from the front and above, so the relief shows
    // even where the orb's light is faint. 0 is flat.
    vec3 n0 = normalize(texture2D(tNormal, p).rgb * 2. - 1.);
    vec3 N = normalize(vec3(n0.xy * uRelief, n0.z));
    float relief = 1. + clamp(dot(n0, vec3(0., .45, .89)) - .89, -.6, .3) * 1.5 * max(uRelief - 1., 0.);
    float reach = texture2D(tReach, p).r;
    vec2 toCore = (lightUV - p) * vec2(1.5, 1.);              // in stage heights
    float dist2 = dot(toCore, toCore);

    vec3 core = vec3(1., .5, .17) * uCoreLight * shade(N, toCore, .35) / (1. + dist2 * 9.);

    vec3 rays = vec3(0.);
    for (int i = 0; i < 4; i++) {                             // the shaft here and a little way up towards the core
      vec2 q = V(mix(p, lightUV, float(i) * .1));
      rays += texture2D(tRays, q).rgb + texture2D(tVol, q).rgb;
    }
    rays *= uRayLight * 7.8 * shade(N, toCore, .2);

    vec3 glow = vec3(0.);
    for (int i = 0; i < 4; i++) glow += texture2D(tGlow, V(mix(p, lightUV, float(i) * .18))).rgb * (1. - float(i) * .2);
    glow *= uBloomK * uBloomLight * 14. * shade(N, toCore, .5);

    vec3 dots = vec3(0.); float spec = 0.;
    for (int i = 0; i < 20; i++) {                           // a 5 x 4 grid over the orb's lower half and just below it
      vec2 o = vec2(float(i - (i / 5) * 5) - 2., -float(i / 5)) * vec2(.075, .095);
      vec2 q = lightUV + o;
      vec3 c = textureLod(tLight, V(q), 2.6).rgb;
      vec3 flash = max(textureLod(tLight, V(q), 1.).rgb - c, 0.);   // what's brighter there right now than its surroundings
      vec2 d = (q - p) * vec2(1.5, 1.);
      float att = 1. / (1. + dot(d, d) * 14.);                // close light counts most: a wisp dipping low lights the folds under it
      dots += (c + flash * 1.6 * uShimmer) * shade(N, d, .2) * att;
      spec += pow(max(dot(N, normalize(normalize(vec3(d, .2)) + vec3(0., 0., 1.))), 0.), 20.) * att * dot(c + flash, vec3(.33));
    }
    dots *= uDotLight * .18;
    spec *= uDotLight * .18;

    // ChatGPT's shadow map: dark where a fold hides the fabric behind it from the orb, so the light stops at the edge
    float shadow = texture2D(tShadow, p).r;
    vec3 light = (core + rays + glow + dots) * uLightGain * mix(.1, 1.3, reach) * shadow;
    spec *= uLightGain * mix(.2, 1., reach) * shadow;
    vec3 albedo = mix(u.rgb, vec3(dot(u.rgb, vec3(.3, .59, .11))), .55) * 3. + .03;   // denim takes the light's colour, as in the painted bright version
    vec4 code = vec4(u.rgb + albedo * light + light * spec * .12, u.a);
    vec4 s = mix(painted, code, uCode);
    s.rgb *= max(relief, 0.);
    s.a *= uShowScarf;                                         // Show scarf: off leaves the orb over the background alone
    gl_FragColor = vec4(mix(bg, s.rgb, s.a) + texture2D(tDiffuse, vUv).rgb + texture2D(tRays, vUv).rgb * uRays * (1. - mix(.8, 1., uShellOpacity) * texture2D(tOcc, vUv).a)
                        + texture2D(tVol, vUv).rgb * uRays, 1.);   // the volume rays know which plates hide them
  }`;

// The images are decoded off the main thread (createImageBitmap), so a big one doesn't freeze the page while it
// decodes; browsers without it decode them the usual way.
const bitmaps = typeof createImageBitmap === 'function';
const loader = bitmaps
  ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  : new THREE.TextureLoader();
const baseTexture = (name, srgb = true, onLoad) => {
  const url = new URL(`../../../../assets/base/scarf-${name}.webp`, import.meta.url).href;
  let t;
  if (bitmaps) {
    t = new THREE.Texture();
    t.flipY = false;                            // flipped while decoding instead
    loader.load(url, bmp => { t.image = bmp; t.needsUpdate = true; onLoad?.(t); }, undefined, () => {
      new THREE.TextureLoader().load(url, img => {          // this browser can't decode it that way: the usual way then
        t.image = img.image; t.flipY = true; t.needsUpdate = true; onLoad?.(t);
      });
    });
  } else t = loader.load(url, onLoad);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// The scarf art, its normals and its shadow map come in three sizes (tools/build_scarf_hires.py). The page starts on the base size
// and loads a bigger one only when the scarf is drawn big enough on screen to show it: its height in device pixels
// (the canvas, times the zoom) is what the texture's height should match. Never smaller again once loaded, and
// never bigger than the GPU takes.
const DETAIL = [{ suffix: '', h: 1024, w: 1536 }, { suffix: '@2x', h: 2048, w: 3072 }, { suffix: '@4x', h: 4096, w: 6144 }];

// The bigger sizes wait until the page has settled after loading, and then go to the GPU one per frame, so the
// first seconds stay smooth.
const SETTLE_MS = 3500;

function bindDetail(pass) {
  const u = pass.material.uniforms;
  let level = 0, later = null;
  /**
   * @param pixelsTall  how tall the whole stage is drawn, in device pixels (canvas height x zoom)
   * @param maxTexture  the GPU's largest texture side
   * @param renderer    to upload the new images one at a time before they are used
   */
  pass.setDetail = (pixelsTall, maxTexture, renderer) => {
    const wait = SETTLE_MS - performance.now();
    if (wait > 0) { clearTimeout(later); later = setTimeout(() => pass.setDetail(pixelsTall, maxTexture, renderer), wait); return; }
    let want = 0;
    while (want + 1 < DETAIL.length && DETAIL[want].h < pixelsTall * .85 && DETAIL[want + 1].w <= maxTexture) want++;
    if (want <= level) return;
    level = want;
    const { suffix } = DETAIL[want];
    let left = 3;
    const unlit = baseTexture('unlit' + suffix, true, () => --left || swap());
    const normal = baseTexture('normal' + suffix, false, () => --left || swap());
    const shadow = baseTexture('shadow' + suffix, false, () => --left || swap());
    const swap = () => {
      if (level !== want) { unlit.dispose(); normal.dispose(); shadow.dispose(); return; }   // a bigger one was asked for meanwhile
      // one upload per frame, then all three in use at once (so the art, normals and shadows always match)
      const queue = [unlit, normal, shadow];
      const next = () => {
        if (level !== want) { unlit.dispose(); normal.dispose(); shadow.dispose(); return; }
        if (queue.length) { renderer?.initTexture(queue.shift()); requestAnimationFrame(next); return; }
        for (const [k, t] of [['tUnlit', unlit], ['tNormal', normal], ['tShadow', shadow]]) { const old = u[k].value; u[k].value = t; if (old !== t) old.dispose(); }
        pass.detail = DETAIL[want].h;
      };
      requestAnimationFrame(next);
    };
  };
  pass.detail = DETAIL[0].h;
}

/**
 * @param rays       the Rays (their result, the ray mask and where the core is on screen)
 * @param lightTex   the light buffer: the orb drawn small, with mipmaps (see LightBuffer)
 * @param glowTex    the bloom's blurred glow, before its strength is applied
 */
export function createScarfPass(rays, lightTex, glowTex) {
  // ready: resolves when the six base images are in (or after a few seconds whatever happens), so the orb can wait
  // for them instead of uploading them to the GPU one by one while it is already moving
  let left = 6, done;
  const ready = new Promise(r => { done = r; setTimeout(r, 4000); });
  const scarfTexture = (name, srgb) => baseTexture(name, srgb, () => --left || done());
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tUnlit: { value: scarfTexture('unlit') }, tLit: { value: scarfTexture('lit') }, tBright: { value: scarfTexture('bright') },
      tNormal: { value: scarfTexture('normal', false) }, tShadow: { value: scarfTexture('shadow', false) }, tReach: { value: scarfTexture('reach', false) },
      tLight: { value: null }, tGlow: { value: null }, tRays: { value: null }, tVol: { value: null }, tOcc: { value: null }, uLightUV: { value: null },
      uZoom: { value: 1 }, uAnchor: { value: new THREE.Vector2(.5, 1 - ORB_Y) },
      uRelief: { value: 1 }, uShimmer: { value: 1 }, uCoreLight: { value: 1 }, uRayLight: { value: 1 }, uBloomLight: { value: 1 }, uDotLight: { value: 1 },
      uLit: { value: 0 }, uLightGain: { value: 1 }, uCode: { value: 1 }, uBloomK: { value: 1 }, uShellOpacity: { value: 0 }, uRays: { value: 1 }, uShowScarf: { value: 1 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: SCARF_FRAG,
  });
  // ShaderPass clones its uniforms (render target textures would come out null), so these are wired in afterwards
  const u = pass.material.uniforms;
  u.tLight.value = lightTex; u.tGlow.value = glowTex;
  u.tRays.value = rays.raysRT.texture; u.tVol.value = rays.volume.texture; u.tOcc.value = rays.occRT.texture;
  u.uLightUV.value = rays.lightUV;              // shared: follows the core every frame
  bindDetail(pass);
  pass.ready = ready;
  return pass;
}
