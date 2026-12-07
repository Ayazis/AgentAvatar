// Seeded random numbers, so every build lays the particles out the same way (and tests can repeat a run).
import * as THREE from 'three';

/** A fast seeded generator: returns a function giving numbers in [0, 1). */
export function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** A random unit vector (from three draws in a cube, normalised). */
export const randomDir = rnd => new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();

/** GLSL: hash(id, salt) in [0, 1): the GPU's seeded random numbers, one per particle and purpose. */
export const HASH_GLSL = `
  float hash(float id, float salt){
    uvec2 q = uvec2(uint(id), uint(salt * 1013.));
    q = 1103515245U * ((q >> 1U) ^ q.yx);
    uint n = 1103515245U * (q.x ^ (q.y >> 3U));
    return float(n >> 8U) / 16777216.;
  }
  vec3 hashDir(float id, float salt){
    vec3 d = vec3(hash(id, salt), hash(id, salt + .37), hash(id, salt + .71)) * 2. - 1.;
    return d / max(length(d), 1e-4);
  }`;
