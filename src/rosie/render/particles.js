// Drawing what the simulation moves (world/sim.js): the swirls with their short trails, the dust, the sparks, and
// the small hit flashes where any of them struck a plate. Every
// drawing reads the particle's place from the simulation's textures, so nothing is copied on the CPU.
import * as THREE from 'three';
import { HIDE_GLSL, pointsMaterial, points, ADDITIVE, SIM_READ_GLSL } from './common.js';
import { SIM_W, SIM_H, ROWS, TRAIL_MAX } from '../world/sim.js';
import { PATHS_GLSL, PALETTE_GLSL, RIB_PER, DUST_MAX } from '../world/paths.js';
import { HASH_GLSL } from '../world/random.js';
import { MARGIN_GLSL } from '../world/plates.js';
import { MAX_RIBBONS } from '../brain/schema.js';

const SIM = SIM_READ_GLSL(SIM_W);
const ids = (n, trail = 1) => {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * trail), k = new Float32Array(n * trail);
  for (let i = 0; i < n; i++) for (let j = 0; j < trail; j++) { a[i * trail + j] = i; k[i * trail + j] = j; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * trail * 3), 3));
  g.setAttribute('aI', new THREE.BufferAttribute(a, 1)); g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
  return g;
};
const OFF = 'gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vCol = vec3(0.); vHot = 0.; return;';

// ---------------------------------------------------------------- swirls (ribbons)
const RIBBON_VERT = `
  attribute float aI, aK;
  uniform float uTime, uPower, uSize, uPx, uDist, uBreath;
  uniform int uBand;
  uniform float uRibN[${MAX_RIBBONS}];
  varying vec3 vCol; varying float vHot;
  ${SIM} ${HASH_GLSL} ${PATHS_GLSL} ${PALETTE_GLSL}
  void main(){
    int b = uBand;
    float id = float(b * ${ROWS.ribbonRows * SIM_W}) + aI;
    vec4 D = uBandD[b];
    if (aI >= uRibN[b] || D.w < .5) { ${OFF} }
    float rel = ribRel(b, id), arc = pow(1. - rel, 1.1) * min(1., rel / .03) * 1.5;
    float e = ribOut(b, id);
    vec4 s0 = sim0(id);
    if (arc * D.x < .01 || e <= 0. || s0.w <= 0.) { ${OFF} }
    float tw = .88 + .12 * sin(uTime * 1.3 + hash(id, 5.) * 125.6);
    float fade = min(1., e * 3.) * s0.w;
    vec3 p = s0.xyz + (ribbonPath(b, id, aK, uBreath) - ribbonPath(b, id, 0., uBreath)) * e;
    float bright = 1.5 * D.y * arc * D.x * (.6 + .4 * hash(id, 6.)) * tw * fade * (aK > .5 ? .5 / aK : 1.);
    vec4 E = uBandE[b];
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float near = clamp(.5 - (-mv.z - uDist) * .45, 0., 1.);
    vCol = pal(hash(id, 7.) < .6 ? E.x : E.y) * bright * uPower * mix(.4, 1., near) * .5;
    vHot = min(bright, 1.) * .6;
    gl_Position = projectionMatrix * mv;
    vCol *= 1. - plateHide(gl_Position, -mv.z);
    gl_PointSize = (1.3 + hash(id, 8.) * 1.8) * 1.9 * (1. - aK * .18) * uSize * uPx * (uDist / -mv.z);
  }`;

const DUST_VERT = `
  attribute float aI;
  uniform float uTime, uPower, uSize, uPx, uDist, uDustBright, uDustN, uDustMin, uDustMax, uDustSpread;
  varying vec3 vCol; varying float vHot;
  ${SIM} ${HASH_GLSL} ${PALETTE_GLSL}
  void main(){
    float id = ${ROWS.dust * SIM_W}. + aI;
    vec4 s0 = sim0(id);
    if (aI >= uDustN || s0.w <= 0.) { ${OFF} }
    // its size between Size min and max; Spread 0 puts them all in the middle, .5 evenly, 1 mostly at either end
    float u = hash(id, 24.) * 2. - 1.;
    float e = uDustSpread < .5 ? mix(4., 1., uDustSpread * 2.) : mix(1., .2, uDustSpread * 2. - 1.);
    float t = sign(u) * pow(abs(u), e) * .5 + .5;
    float size = mix(uDustMin, uDustMax, t);
    float seed = hash(id, 33.), tw = .55 + .45 * pow(.5 + .5 * sin(uTime * (1.2 + seed * 3.) + seed * 90.), 2.);
    float r = length(s0.xyz);
    vec4 mv = modelViewMatrix * vec4(s0.xyz, 1.);
    float near = clamp(.5 - (-mv.z - uDist) * .45, 0., 1.);
    // big motes are soft and out of focus: dimmer per pixel, so a few large ones read as haze, not blobs
    float soft = 1. / (1. + max(size - 2., 0.) * .35);
    vCol = vec3(.55 + .45 * hash(id, 23.)) * uDustBright * (.35 + .45 * hash(id, 22.)) * tw * smoothstep(0., .15, s0.w) * (.55 + .45 * smoothstep(1.9, .9, r))
         * mix(.4, 1., near) * uPower * .5 * soft;
    vHot = min(uDustBright, 1.) * .6 * soft;
    gl_Position = projectionMatrix * mv;
    vCol *= 1. - plateHide(gl_Position, -mv.z);
    gl_PointSize = size * 1.7 * uSize * uPx * (uDist / -mv.z);
  }`

// the dust's trails: a mote moving fast (in a plate's backdraft or edge vortex) draws a streak back to its trail's
// tail, which chases it along the path it took, so the swirls behind the plates show; a calm mote draws nothing here
const DUST_TRAIL_VERT = `
  attribute float aI, aK;
  uniform float uPower, uDustBright, uDustN, uDustTrail;
  varying float vB;
  ${HIDE_GLSL} ${SIM} ${HASH_GLSL}
  void main(){
    float id = ${ROWS.dust * SIM_W}. + aI;
    vec4 s0 = sim0(id), s2 = sim2(id);
    vec3 back = s2.xyz - s0.xyz;                                          // to its tail, which chases it along its path
    float len = length(back);
    if (aI >= uDustN || s0.w <= 0. || uDustTrail <= 0. || len < .03) { gl_Position = vec4(2., 2., 2., 1.); vB = 0.; return; }
    vec3 p = s0.xyz + back * min(uDustTrail, 3.) * aK;                    // head (aK 0) -> tail (aK 1)
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    vB = smoothstep(.03, .15, len) * (1. - aK) * uDustBright * uPower * min(uDustTrail, 1.) * .9 * (.5 + .5 * hash(id, 22.))
       * smoothstep(0., .15, s0.w) * (1. - plateHide(gl_Position, -mv.z));
  }`
const DUST_TRAIL_FRAG = `varying float vB; void main(){ gl_FragColor = vec4(vec3(.85, .88, .95) * vB, 0.); }`;

// ---------------------------------------------------------------- edge trails
// the contrails the plates' edge vortices leave (sim.js): a soft streak from each one back to its tail, fading over its
// life, as bright as its plate moved across its face where it was shed
const EDGE_TRAIL_VERT = `
  attribute float aI, aK;
  uniform float uPower, uTrailN, uTrailBright;
  varying float vB;
  ${HIDE_GLSL} ${SIM} ${HASH_GLSL}
  void main(){
    float id = ${ROWS.trail * SIM_W}. + aI;
    vec4 s0 = sim0(id), s1 = sim1(id), s2 = sim2(id);
    if (aI >= uTrailN || s0.w < 0. || s1.w <= .01) { gl_Position = vec4(2., 2., 2., 1.); vB = 0.; return; }
    vec3 p = mix(s0.xyz, s2.xyz, aK);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    float life = s0.w, fade = smoothstep(0., .08, life) * pow(1. - life, 1.5);
    vB = min(s1.w, 2.) * fade * (1. - aK * .85) * uTrailBright * uPower * .55 * (.6 + .4 * hash(id, 45.))
       * (1. - plateHide(gl_Position, -mv.z));
  }`;
const EDGE_TRAIL_FRAG = `varying float vB; void main(){ gl_FragColor = vec4(vec3(.8, .86, 1.) * vB, 0.); }`;

// ---------------------------------------------------------------- sparks
const SPARK_VERT = `
  attribute float aI;
  uniform float uPower, uEnergy, uCore, uSize, uPx, uDist, uSparkGlow, uSparkN;
  varying vec3 vCol; varying float vHot;
  ${SIM} ${HASH_GLSL}
  void main(){
    float id = ${ROWS.spark * SIM_W}. + aI;
    vec4 s0 = sim0(id);
    if (aI >= uSparkN) { ${OFF} }
    float life = clamp(s0.w, 0., 1.), seed = hash(id, 26.);
    float on = step(seed, .12 + .88 * uEnergy);
    float b = pow(max(sin(life * 3.1416), 0.), 1.5) * on;
    vec3 col = seed < .2 ? vec3(.4, .9, 1.8) : mix(vec3(2.2, 1.4, .6), vec3(1.4, .35, .05), life);
    col *= b * uPower * min(1., uCore) * .7 * uSparkGlow;
    vec4 mv = modelViewMatrix * vec4(s0.xyz, 1.);
    gl_Position = projectionMatrix * mv;
    col *= 1. - plateHide(gl_Position, -mv.z);
    gl_PointSize = (1.4 + 1.6 * (1. - life)) * uSize * uPx * (uDist / -mv.z);
    vHot = b;
    vCol = col;
  }`;
// ---------------------------------------------------------------- hits
// A hit is a small spark lying on the plate's face, foreshortened towards the rim: a hot pinpoint and a soft glow
// that fade, clipped to the plate it lies on so it never spills into a gap.
const HIT_VERT = `
  attribute float aI;
  uniform float uPower, uSize, uPx, uDist, uHitGlow, uHitSize;
  varying float vAge, vE, vRad;
  varying vec3 vP, vE1, vE2; varying vec2 vS1, vS2;
  ${HIDE_GLSL} ${SIM}
  void main(){
    vec4 s0 = sim0(aI), s2 = sim2(aI);
    if (s2.w <= 0. || s0.w < 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vE = 0.; return; }
    float r = length(s0.xyz);
    vec3 pos = s0.xyz * (r < 1. ? 1.13 : 1.);                   // a strike from inside shows on the outer face
    vec4 mv = modelViewMatrix * vec4(pos, 1.);
    gl_Position = projectionMatrix * mv;
    mat3 R = mat3(modelViewMatrix); float sc = length(R[0]);
    float small = floor(aI / ${SIM_W}.) >= ${ROWS.dust}. && floor(aI / ${SIM_W}.) < ${ROWS.spark}. ? .25 : .4;
    vRad = .16 * small * uHitSize * uSize;
    gl_PointSize = 2. * vRad * sc * projectionMatrix[1][1] * 410. * uPx / -mv.z;
    vec3 n = normalize(R * normalize(pos));
    vec3 e1 = cross(n, vec3(0., 0., 1.));
    e1 = length(e1) > 1e-3 ? normalize(e1) : vec3(1., 0., 0.);
    vec3 e2 = cross(n, e1);
    vS1 = e1.xy; vS2 = e2.xy / max(length(e2.xy), 1e-4) * max(length(e2.xy), .22);
    mat3 Ri = transpose(R) / (sc * sc);
    vE1 = Ri * e1; vE2 = Ri * e2; vP = pos;
    vAge = clamp(s2.w, 0., 1.);
    vE = .8 * uHitGlow * uPower * smoothstep(0., .25, n.z) * (1. - plateHide(gl_Position, -mv.z));
  }`;
export const HIT_FRAG = `
  uniform float uWarm, uLightMul;
  ${MARGIN_GLSL}
  varying float vAge, vE, vRad;
  varying vec3 vP, vE1, vE2; varying vec2 vS1, vS2;
  float onPlate(vec3 p){
    float cov = 0.;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      vec3 q = normalize((plateIn(i) * vec4(p, 1.)).xyz);
      if (dot(q, plateC(i)) < .45) continue;
      cov = max(cov, smoothstep(.004, .03, plateMargin(q, i)));
    }
    return cov;
  }
  void main(){
    if (vE <= 0.) discard;
    vec2 c = (gl_PointCoord * 2. - 1.) * vec2(1., -1.);
    float det = vS1.x * vS2.y - vS1.y * vS2.x;
    vec2 q = vec2(c.x * vS2.y - c.y * vS2.x, vS1.x * c.y - vS1.y * c.x) / det;
    float d = length(q);
    if (d > 1.) discard;
    float cov = onPlate(vP + vRad * (q.x * vE1 + q.y * vE2));
    if (cov <= 0.) discard;
    float a = vAge;
    float glow = exp(-d * d * 14.) * pow(1. - a, 2.) * .6;
    float spark = exp(-d * d * 120.) * pow(1. - a, 3.) * 2.2;
    vec3 tint = mix(vec3(.55, 1., 2.4), vec3(2.4, 1.2, .45), uWarm);
    gl_FragColor = vec4((tint * glow + mix(tint, vec3(2.), .5) * spark) * vE * cov * uLightMul * .9, 0.);
  }`;

export class Particles {
  /**
   * @param sim    the simulation (its textures are read here)
   * @param shell  the plates (for the hits' clipping)
   * @param paths  the swirls' paths (their uniforms)
   * @param G      the globals (see common.js)
   */
  constructor(sim, shell, paths, G) {
    this.sim = sim;
    const S = { tS0: { value: null }, tS1: { value: null }, tS2: { value: null }, tS3: { value: null } };
    this.simUniforms = S;
    this.uniforms = { ...G, ...S, ...paths.uniforms, uRibN: sim.uniforms.uRibN, uBreath: { value: 0 }, uDustBright: { value: 1 },
      uSparkGlow: { value: 1 }, uSparkN: { value: 1100 },
      uDustN: { value: 0 }, uDustTrail: { value: 1 }, uTrailN: { value: 0 }, uTrailBright: { value: 1 }, uDustMin: { value: 1 }, uDustMax: { value: 3 }, uDustSpread: { value: .5 },
      uHitGlow: { value: 1 }, uHitSize: { value: 1 }, uWarm: { value: 0 } };
    this.group = new THREE.Group();
    this.ribbons = Array.from({ length: MAX_RIBBONS }, (_, b) => {
      const m = pointsMaterial({ ...this.uniforms, uBand: { value: b } }, RIBBON_VERT);
      return points(ids(RIB_PER, 3), m);
    });
    this.dust = points(ids(DUST_MAX), pointsMaterial(this.uniforms, DUST_VERT));
    this.dustTrails = new THREE.LineSegments(ids(DUST_MAX, 2), new THREE.ShaderMaterial({ uniforms: this.uniforms,
      vertexShader: DUST_TRAIL_VERT, fragmentShader: DUST_TRAIL_FRAG, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true }));
    this.dustTrails.frustumCulled = false;
    this.edgeTrails = new THREE.LineSegments(ids(TRAIL_MAX, 2), new THREE.ShaderMaterial({ uniforms: this.uniforms,
      vertexShader: EDGE_TRAIL_VERT, fragmentShader: EDGE_TRAIL_FRAG, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true }));
    this.edgeTrails.frustumCulled = false;
    this.sparks = points(ids(1100), pointsMaterial(this.uniforms, SPARK_VERT));
    this.hits = points(ids(SIM_W * SIM_H), new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, ...shell.uniforms },
      vertexShader: HIT_VERT, fragmentShader: HIT_FRAG, ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true }));
    this.group.add(...this.ribbons, this.dust, this.dustTrails, this.edgeTrails, this.sparks, this.hits);
  }

  update(F) {
    const { v, b, mod, drivers } = F, u = this.uniforms, c = this.sim.counts;
    const [t0, t1, t2, t3] = this.sim.textures;
    this.simUniforms.tS0.value = t0; this.simUniforms.tS1.value = t1; this.simUniforms.tS2.value = t2; this.simUniforms.tS3.value = t3;
    u.uBreath.value = drivers.breath;
    u.uDustBright.value = v.dustBright;
    u.uSparkN.value = c.spark; u.uDustN.value = c.dust;
    u.uDustMin.value = Math.min(v.dustSizeMin, v.dustSizeMax); u.uDustMax.value = Math.max(v.dustSizeMin, v.dustSizeMax); u.uDustSpread.value = v.dustSpread;
    u.uSparkGlow.value = mod.sparks;
    u.uHitGlow.value = v.hitGlow; u.uHitSize.value = v.hitSize; u.uWarm.value = +b.hitColor;
    this.ribbons.forEach((o, i) => { o.visible = c.ribbons[i] > 0; o.geometry.setDrawRange(0, c.ribbons[i] * 3); });
    this.dust.geometry.setDrawRange(0, c.dust);
    u.uDustTrail.value = v.dustTrail ?? 1;
    this.dustTrails.visible = u.uDustTrail.value > 0;
    this.dustTrails.geometry.setDrawRange(0, c.dust * 2);
    u.uTrailN.value = c.trail ?? 0; u.uTrailBright.value = v.shellTrails ?? 1;
    this.edgeTrails.visible = u.uTrailN.value > 0 && u.uTrailBright.value > 0;
    this.edgeTrails.geometry.setDrawRange(0, u.uTrailN.value * 2);
    this.sparks.geometry.setDrawRange(0, c.spark);
    this.hits.visible = v.hitGlow > 0;
  }
}
