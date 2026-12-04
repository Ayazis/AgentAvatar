// What every drawn layer shares: the glowing point sprite, the additive blending, one set of global uniforms (set once
// a frame by the stage), and plate hiding.
//
// Plate hiding replaces v1's draw-order rules: the stage first draws the plates' sheets into a small texture, the
// plate view, holding how far away the nearest plate is at each pixel. Every particle and glow then looks up its own
// spot there: if a plate is nearer than it is, it is behind that plate and is hidden as much as the shell is solid
// (Opacity). So a layer can be drawn in any order, inside or outside the shell, with nothing to remember.
import * as THREE from 'three';

export const FOV = 30;
export const ORB_R = .24;                                         // the shell's radius, as a fraction of the stage height
export const DIST = 1 / (Math.tan(FOV * Math.PI / 360) * 2 * ORB_R);   // the camera distance that gives that radius
/** Camera layers: the main picture, the plate view, the hem mask (for the hem rays). */
export const LAYER = { main: 0, plateView: 2, hems: 3 };

/** The uniforms every layer reads, the same objects in every material of one Rosie: her stage sets them once a frame. */
export const makeGlobals = () => ({
  uTime: { value: 0 }, uPower: { value: 1 }, uCore: { value: 1 }, uEnergy: { value: 0 }, uSize: { value: 1 }, uPx: { value: 1 },
  uDist: { value: DIST }, uHalo: { value: 1 }, uLightMul: { value: 1 },
  // the energy, summed over time: anything that turns faster with more energy takes its phase from this
  // (t x energy jumps a long way when the energy changes late in a session: v1 flickered after a while)
  uEClock: { value: 0 },
  tPlateView: { value: null }, uOpacity: { value: 1 },
});

/** GLSL: plateHide(clip, depth): how much a point at this clip position and view depth is hidden by a plate, 0 .. 1. */
export const HIDE_GLSL = `
  uniform sampler2D tPlateView; uniform float uOpacity;
  float plateHide(vec4 clip, float depth){
    if (uOpacity <= .001 || clip.w <= 0.) return 0.;
    vec2 uv = clip.xy / clip.w * .5 + .5;
    vec4 pv = texture2D(tPlateView, uv);
    return pv.a > .5 && depth > pv.r + .015 ? min(uOpacity, 1.) : 0.;
  }`;

// A soft gaussian with a hot pinpoint centre: reads as a light, not a flat dot. Alpha carries extra bloom: how much a
// sprite glows in the bloom beyond what its brightness gives (the plates use it, so their faces glow, not only their
// rims); every other sprite writes 0.
export const SPRITE_FRAG = `
  uniform float uSize, uLightMul;
  varying vec3 vCol; varying float vHot;
  #ifdef EXTRA_BLOOM
  varying float vBloom;
  #else
  varying float vSizeFade;
  #endif
  void main(){
    vec2 c = gl_PointCoord * 2. - 1.; float d = dot(c, c);
    if (d > 1.) discard;
    float a = exp(-d * 5.) * (1. - d) + vHot * exp(-d * 40.);
    float k = a * min(1., pow(uSize, -1.4)) * uLightMul;
    #ifdef EXTRA_BLOOM
    gl_FragColor = vec4(vCol * k, vBloom * k);
    #else
    gl_FragColor = vec4(vCol * k * vSizeFade, 0.);
    #endif
  }`;

/** Additive light: colours add up, and so does alpha (the extra bloom), without alpha scaling the colour. */
export const ADDITIVE = {
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
};

// Points under a few pixels snap from pixel to pixel as they move, and the bloom shows them as blinking squares: draw
// every sprite at least MIN_SPRITE_PX wide, dimmed by the area it gained, so it gives the same light.
const MIN_SPRITE_PX = 3.;
const minPointSize = vs => `
  varying float vSizeFade;
  float spriteSize(float px) { vSizeFade = min(1., px * px / ${MIN_SPRITE_PX.toFixed(1)} / ${MIN_SPRITE_PX.toFixed(1)}); return max(px, ${MIN_SPRITE_PX.toFixed(1)}); }
` + vs.replace(/gl_PointSize\s*=\s*([^;]+);/g, 'gl_PointSize = spriteSize($1);');

/**
 * A layer of glowing sprites (its uniforms include the globals). The vertex shader sets gl_PointSize, vCol and vHot (and vBloom with extraBloom), and
 * can call plateHide (HIDE_GLSL is included).
 */
export const pointsMaterial = (uniforms, vertexShader, extraBloom = false) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms },
  vertexShader: HIDE_GLSL + (extraBloom ? vertexShader : minPointSize(vertexShader)), fragmentShader: SPRITE_FRAG,
  defines: extraBloom ? { EXTRA_BLOOM: 1 } : {},
  ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true,
});

/** Points that are always drawn: their real positions come from a shader, so three can't cull them. */
export function points(geometry, material) {
  const obj = new THREE.Points(geometry, material);
  obj.frustumCulled = false;
  return obj;
}

/** A geometry of `count` points with an index attribute (aId) and any others ({ name: [values] }). */
export function indexGeometry(count, attrs = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, v.length / count));
  return g;
}

/** GLSL: read particle `id`'s state from the simulation (see world/sim.js). */
export const SIM_READ_GLSL = w => `
  uniform sampler2D tS0, tS1, tS2, tS3;
  ivec2 simPx(float id){ return ivec2(int(mod(id, ${w}.)), int(id / ${w}.)); }
  vec4 sim0(float id){ return texelFetch(tS0, simPx(id), 0); }
  vec4 sim1(float id){ return texelFetch(tS1, simPx(id), 0); }
  vec4 sim2(float id){ return texelFetch(tS2, simPx(id), 0); }
  vec4 sim3(float id){ return texelFetch(tS3, simPx(id), 0); }`;
