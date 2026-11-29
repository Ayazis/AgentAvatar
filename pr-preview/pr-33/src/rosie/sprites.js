// What every particle layer shares: the point sprite, the common uniforms, and helpers to build point geometry.
import * as THREE from 'three';
import { DIST } from './config.js';

/** Seeded random numbers, so every build lays the particles out the same way. */
export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** A random unit vector (from three draws in a cube, normalised). */
export const randomDir = rnd => new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();

// A soft gaussian with a hot pinpoint centre: reads as a light, not a flat dot.
// Alpha carries extra bloom: how much a sprite glows in the bloom beyond what its own brightness gives (the plates
// use it, so their faces glow too, not only their rims; see Orb's bloom). Every other sprite writes 0.
const SPRITE_FRAG = `
  uniform float uSize, uLightMul;
  varying vec3 vCol; varying float vHot;
  #ifndef EXTRA_BLOOM
  varying float vSizeFade;
  #endif
  #ifdef EXTRA_BLOOM
  varying float vBloom;
  #endif
  void main(){
    vec2 c = gl_PointCoord * 2. - 1.; float d = dot(c, c);
    if (d > 1.) discard;
    float a = exp(-d * 5.) * (1. - d) + vHot * exp(-d * 40.);
    float k = a * min(1., pow(uSize, -1.4)) * uLightMul;   // big sprites dim so they don't flood the bloom; small ones just shrink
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

/** The uniforms every layer has; the orb sets them each frame. Each layer gets its own set. */
export const commonUniforms = () => ({
  uTime: { value: 0 }, uPower: { value: 1 }, uCore: { value: 1 }, uEnergy: { value: 0 },
  uSize: { value: 1 }, uPx: { value: 1 }, uDist: { value: DIST }, uHalo: { value: 1 }, uGain: { value: 1 }, uLightMul: { value: 1 },
});

// A point under a few pixels is drawn as one or two whole pixels at full brightness: a hard square, and as it moves
// it snaps from pixel to pixel, so the bloom (which picks out exactly these hot pixels) shows blinking squares. Draw
// every sprite at least MIN_SPRITE_PX wide, so it is a soft round dot, and dim it by the area it gained, so it gives
// the same light. (The plates do their own version of this in shell.js.)
const MIN_SPRITE_PX = 3.;
const minPointSize = vs => `
  varying float vSizeFade;
  float spriteSize(float px) { vSizeFade = min(1., px * px / ${MIN_SPRITE_PX.toFixed(1)} / ${MIN_SPRITE_PX.toFixed(1)}); return max(px, ${MIN_SPRITE_PX.toFixed(1)}); }
` + vs.replace(/gl_PointSize\s*=\s*([^;]+);/g, 'gl_PointSize = spriteSize($1);');

/**
 * Additive glowing sprites. The vertex shader sets gl_PointSize, vCol and vHot, and with extraBloom also vBloom.
 */
export const pointsMaterial = (uniforms, vertexShader, extraBloom = false) => new THREE.ShaderMaterial({
  uniforms, vertexShader: extraBloom ? vertexShader : minPointSize(vertexShader), fragmentShader: SPRITE_FRAG, defines: extraBloom ? { EXTRA_BLOOM: 1 } : {},
  ...ADDITIVE, depthTest: true, depthWrite: false, transparent: true,
});

/**
 * Point geometry whose positions are computed in the shader: an empty position buffer for `count` points plus
 * one attribute per entry of `attrs` ({ name: [values] }); the item size is worked out from the count.
 */
export function shaderPointsGeometry(count, attrs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, v.length / count));
  return g;
}

/** Points that are always drawn: their real positions come from the shader, so three can't cull them. */
export function points(geometry, material) {
  const obj = new THREE.Points(geometry, material);
  obj.frustumCulled = false;
  return obj;
}

