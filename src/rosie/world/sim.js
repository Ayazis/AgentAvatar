// One particle simulation, on the GPU, for every particle that moves on its own: the swirls (ribbons), the dust and
// the sparks. Each particle is one texel of three float textures, updated in one
// pass a frame (ping-pong): every kind lives in the same air (air.js), meets the same walls (shell.js) and leaves the
// same hit flashes where it strikes a plate. A kind is a block of rows; its own rules are only how it wants to move.
//
// Textures, per particle:   T0 = position (orb frame), and life (sparks) or how far grown (the rest)
//                           T1 = where its path or home was last frame (velocity unused), and held by a plate
//                           T2 = the hit flash in w: 0 none, else how far it has faded; the dust's trail tail in xyz
//                           T3 = velocity (dust), the plates' lean, eased (swirls)
import * as THREE from 'three';
import { MAX_RIBBONS } from '../brain/schema.js';
import { WALLS_GLSL } from './shell.js';
import { AIR_GLSL } from './air.js';
import { PATHS_GLSL, RIB_PER, DUST_MAX } from './paths.js';
import { HASH_GLSL } from './random.js';

export const SIM_W = 256;
const rows = n => Math.ceil(n / SIM_W);
// the blocks, in rows: each kind's first row and how many particles it can have
export const KINDS = { ribbon: 0, dust: 1, spark: 2, trail: 3 };
export const TRAIL_MAX = 4096;
export const BLOCKS = (() => {
  const b = [], add = (kind, max) => { const row = b.length ? b[b.length - 1].row + rows(b[b.length - 1].max) : 0; b.push({ kind, row, max }); };
  for (let i = 0; i < MAX_RIBBONS; i++) add(KINDS.ribbon, RIB_PER);
  add(KINDS.dust, DUST_MAX); add(KINDS.spark, 1100); add(KINDS.trail, TRAIL_MAX);
  return b;
})();
export const SIM_H = (() => { const l = BLOCKS[BLOCKS.length - 1]; return l.row + rows(l.max); })();
const ROW = k => BLOCKS.find(b => b.kind === k).row;
export const ROWS = { ribbon: 0, dust: ROW(KINDS.dust), spark: ROW(KINDS.spark), trail: ROW(KINDS.trail), end: SIM_H, ribbonRows: rows(RIB_PER) };

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = `
  precision highp float; precision highp int;
  in vec2 vUv;
  layout(location = 0) out vec4 o0;
  layout(location = 1) out vec4 o1;
  layout(location = 2) out vec4 o2;
  layout(location = 3) out vec4 o3;
  uniform sampler2D tS0, tS1, tS2, tS3;
  uniform float uDt, uTime, uSeed, uInit, uEnergy, uTempo, uFollowSparks, uFollowRibbons, uFollowDust,
    uHitChance, uHitLife, uHitOn, uSparkK;
  uniform float uRibN[${MAX_RIBBONS}];
  uniform float uDustN, uSparkN, uTrailN;
  ${HASH_GLSL}
  ${WALLS_GLSL}
  ${AIR_GLSL}
  ${PATHS_GLSL}

  // a hit flash, as often as Hits > Chance says, scaled per kind so that each gives about as many flashes a second
  // as v1 did (it capped them at ~60 a second; thousands of particles striking at once washed the plates white)
  void flash(inout vec4 s2, float chance, float id){
    if (uHitOn > .5 && s2.w <= 0. && hash(id, uSeed) < chance * uHitChance) s2.w = 1e-3;
  }
  void fade(inout vec4 s2){ if (s2.w > 0.) { s2.w += uDt / max(uHitLife, .05); if (s2.w >= 1.) s2.w = 0.; } }

  // a particle that follows a path: it moves with the path, held back by the plates, and catches up once free
  void follow(vec3 raw, float id, float rate, float slide, float chance, inout vec4 s0, inout vec4 s1, inout vec4 s2){
    if (s0.w <= 0. || uInit > .5) { s0.xyz = raw; s1 = vec4(raw, 0.); return; }
    vec3 t = s0.xyz + raw - s1.xyz;
    if (s1.w < .5) t += (raw - t) * (1. - exp(-uDt * rate));
    float held, outside;
    vec3 p = constrainStep(s0.xyz, t, slide, hashDir(id, 9.), held, outside);
    if (held > .5 && s1.w < .5 && outside > .5) flash(s2, chance, id);
    s0.xyz = p; s1 = vec4(raw, held);
  }

  void main(){
    ivec2 px = ivec2(gl_FragCoord.xy);
    vec4 s0 = texelFetch(tS0, px, 0), s1 = texelFetch(tS1, px, 0), s2 = texelFetch(tS2, px, 0), s3 = texelFetch(tS3, px, 0);
    float row = float(px.y), id = float(px.y * ${SIM_W} + px.x);
    fade(s2);
    if (row < ${ROWS.dust}.) {                                              // ---- swirls
      int b = int(row) / ${ROWS.ribbonRows};
      float i = id - float(b * ${ROWS.ribbonRows * SIM_W});
      if (i >= uRibN[b] || uBandD[b].w < .5) { s0 = vec4(0.); s1 = vec4(0.); s2.w = 0.; s3 = vec4(0.); }
      else {
        float e = ribOut(b, id);
        vec3 raw = ribbonPath(b, id, 0., 0.) * e;
        // the moving plates lean the path too, eased in and out (T3) so passing an edge or a vortex doesn't jerk it
        float stir; vec3 wind = plateWind(raw, stir);
        s3.xyz += (wind * min(1., uFollowRibbons * 2.) * .3 - s3.xyz) * (1. - exp(-uDt * 1.5));
        raw += airFlow(raw) * uFollowRibbons * .4 + s3.xyz + airShock(raw) * .3;
        follow(raw, id, 3., uDt * .5 * max(.3, uTempo), .02, s0, s1, s2);
        s0.w = min(1., s0.w + uDt / .5);
      }
    } else if (row < ${ROWS.spark}.) {                                      // ---- dust
      // each mote has a home (a direction and a radius, pushed out by breaths, taps and bursts), drifts a little round
      // it and turns slowly round the up axis with Swirl (all one way). It also has a weight and a velocity (T3): the
      // air (the flow, and the air right beside a moving plate) speeds it up, light motes quickly and heavy
      // ones slowly; near the moving shell it is stirred by eddies of its own (the wake); out of the moving air it
      // coasts on, slows down and settles back home. The plates stop it.
      float i = id - ${ROWS.dust * SIM_W}.;
      if (i >= uDustN) { s0 = vec4(0.); s1 = vec4(0.); s2.w = 0.; s3 = vec4(0.); }
      else {
        float seed = hash(id, 33.), aR = (.45 + pow(hash(id, 31.), 1.3) * 1.3) * uDustOut;
        vec3 d = hashDir(id, 32.);
        float ang = uDustClock * uDustSwirl * (.05 + .08 * seed) / aR, ca = cos(ang), sa = sin(ang);
        d = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);
        float kk = hash(id, 34.) * TAU, dc = uDustClock * .25;
        vec3 want = d * aR + vec3(sin(dc * .9 + kk), sin(dc * .7 + kk * 1.7), sin(dc * .8 + kk * 2.3)) * .05;
        float g = min(1., max(s0.w, 0.) + uDt / 1.6);
        if (uInit > .5 || s0.w <= 0.) { s0 = vec4(want * (uInit > .5 ? 1. : .2), max(uInit, 1e-3)); s1 = vec4(want, 0.); s2.xyz = s0.xyz; s3 = vec4(0.); }
        else {
          vec3 p = s0.xyz, vel = s3.xyz;
          float light = pow(hash(id, 36.), 1.5), grab = .7 + 7. * light;      // how fast it takes on the air, 1/s
          // the air the plates drag along (only right beside a plate), and its wake: eddies of each mote's own, as
          // strong as the air moving there
          float stir; vec3 wind = plateWind(p, stir);
          float T = uTime * (2. + 3. * hash(id, 37.)), ph = hash(id, 38.) * TAU;
          vec3 eddy = vec3(sin(T + ph), sin(T * 1.31 + ph * 2.1), sin(T * .87 + ph * 3.7)) * stir * uPlateDrag * .6;
          vec3 air = airFlow(p) * uFollowDust + (wind + eddy) * min(1., uFollowDust * 2.);
          vel += (air - vel) * (1. - exp(-uDt * grab));
          vec3 t = p + want - s1.xyz + vel * uDt + airShock(p) * .5 * uDt;
          t += (want - t) * (1. - exp(-uDt * (.35 + 2. * (1. - g))));                   // settles home, slowly
          float held, outside;
          vec3 q = constrainStep(p, t, uDt * .4, hashDir(id, 35.), held, outside);
          if (held > .5) { vel *= .5; if (s1.w < .5 && outside > .5) flash(s2, .02, id); }
          s2.xyz += (q - s2.xyz) * (1. - exp(-uDt * 5.));                  // its trail's tail, chasing it along its path
          s0 = vec4(q, g); s1 = vec4(want, held); s3 = vec4(vel, 0.);
        }
      }
    } else if (row < ${ROWS.trail}.) {                                      // ---- sparks
      float i = id - ${ROWS.spark * SIM_W}.;
      vec3 d = hashDir(id, 21.), ax = normalize(cross(hashDir(id, 22.), d) + 1e-4);
      float spd = hash(id, 23.);
      float life = uInit > .5 ? fract(hash(id, 24.) * 13.7) : s0.w;
      float dl = uDt * (.12 + .25 * spd) * (.6 + uEnergy);
      life += dl;
      if (uInit > .5 || life >= 1. || i >= uSparkN) {
        life = fract(life);
        float th = life * (1.2 + spd), rr = .12 + life * (1.1 + .7 * spd);
        s0 = vec4((cross(ax, d) * sin(th) + d * cos(th)) * rr, life); s1 = vec4(0.);
      } else {
        vec3 p = s0.xyz; float r = max(length(p), 1e-3);
        float out_ = dl * (1.1 + .7 * spd) / r * uSparkK, turn = dl * (1.2 + spd);
        float stir; vec3 wind = plateWind(p, stir);                       // the moving plates sweep them along
        vec3 n = p + p * out_ + turn * cross(ax, p) + (airFlow(p) * uFollowSparks + wind * min(1., uFollowSparks * 2.) + airShock(p) * .8) * uDt;
        float held, outside;
        vec3 q = constrainStep(p, n, uDt * (.5 + .6 * uEnergy), hashDir(id, 25.), held, outside);
        if (held > .5 && s1.w < .5 && outside > .5) flash(s2, .15, id);
        s0 = vec4(q, life); s1.w = held;
      }
    } else {                                                                 // ---- edge trails
      // a wingtip vortex made visible. Each one is shed just past the trailing edge of a plate (each its own plate and
      // spot on the rim) and then stays where it was shed, as the air there does once the plate has passed, circling
      // round the way the plate was going in a slowly widening spiral, and fading over its life (about a second and a
      // half). Shed one after another, they make a spiralling tube along the path the edge took. Bright as that bit of
      // the plate moved across its face (only a plate moving at an angle sheds a vortex), turning the way the air
      // spills round the edge.  T1: the plate's face (xyz), brightness (w); T2: where it was shed; T3: which way the
      // plate went (xyz), and the spin's start angle and sense (w)
      float i = id - ${ROWS.trail * SIM_W}.;
      float L = 1.1 + .8 * hash(id, 41.), life = fract(uTime / L + hash(id, 42.));
      if (i >= uTrailN || uPlateCount < 1) { s0 = vec4(0., 0., 0., -1.); s1 = vec4(0.); s2 = vec4(0.); s3 = vec4(0.); }
      else if (uInit > .5 || s0.w < 0. || life < s0.w) {
        int k = int(mod(i, float(uPlateCount)));
        mat4 M = plateIn(k); vec3 c = plateC(k); vec4 sh = plateShape(k);
        vec3 U = sh.xyz, W = cross(c, U);
        float th = hash(id, 43. + floor(uTime / L)) * TAU, kk = length(M[0].xyz);
        vec3 rim = U * cos(th) + W * sin(th);
        vec3 q = normalize(c + rim * sh.w * 1.02);
        vec3 now = transpose(mat3(M)) * (q - M[3].xyz) / (kk * kk), before = (platePrev(k) * vec4(q, 1.)).xyz;
        vec3 vel = (now - before) / uPlateDt, cen = transpose(mat3(M)) * (c - M[3].xyz) / (kk * kk);
        if (dot(now - cen, vel) > 0.) {                                      // shed from the trailing edge only
          q = normalize(c - rim * sh.w * 1.02);
          now = transpose(mat3(M)) * (q - M[3].xyz) / (kk * kk); before = (platePrev(k) * vec4(q, 1.)).xyz;
          vel = (now - before) / uPlateDt;
        }
        vec3 N = normalize(transpose(mat3(M)) * q);
        float sp = length(vel), vn = dot(vel, N);
        float b = sp < 8. && sp > 1e-4 ? abs(vn) : 0.;
        s0 = vec4(now, life); s1 = vec4(N, b); s2 = vec4(now, 0.);
        s3 = vec4(sp > 1e-4 ? vel / sp : vec3(0.), (hash(id, 46.) * TAU + 1.) * (vn < 0. ? -1. : 1.));
      } else {
        float age = life * L, ph = abs(s3.w) - 1., turn = s3.w < 0. ? -1. : 1.;
        vec3 A = s3.xyz, N = s1.xyz, O = normalize(cross(A, N) + 1e-5);
        float spin = ph + turn * age * (7. + 5. * hash(id, 47.)) * min(1. + s1.w, 2.);
        float rad = (.012 + .07 * sqrt(age)) * (.6 + .8 * hash(id, 48.));
        vec3 p = s2.xyz + (N * cos(spin) + O * sin(spin)) * rad - A * age * .04 + airShock(s2.xyz) * .2 * age;
        s0 = vec4(p, life);
      }
    }
    o0 = s0; o1 = s1; o2 = s2; o3 = s3;
  }`;

export class Sim {
  #a; #b; #mat; #scene; #cam; #seed = 1; #init = true;

  /**
   * @param renderer  the WebGLRenderer
   * @param shell     the plates (its uniforms carry the walls)
   * @param air       the air (its uniforms carry the field)
   * @param paths     the swirls' paths (their uniforms)
   */
  constructor(renderer, shell, air, paths) {
    this.renderer = renderer;
    const target = () => new THREE.WebGLRenderTarget(SIM_W, SIM_H, { count: 4, type: THREE.FloatType, format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.#a = target(); this.#b = target();
    this.uniforms = {
      tS0: { value: null }, tS1: { value: null }, tS2: { value: null }, tS3: { value: null },
      uDt: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 1 }, uInit: { value: 1 }, uEnergy: { value: 0 }, uTempo: { value: 1 },
      uFollowSparks: { value: 0 }, uFollowRibbons: { value: 0 }, uFollowDust: { value: 0 }, uHitChance: { value: .35 }, uHitLife: { value: .5 }, uHitOn: { value: 1 },
      uSparkK: { value: 1 },
      uRibN: { value: new Array(MAX_RIBBONS).fill(0) }, uDustN: { value: 0 }, uSparkN: { value: 1100 }, uTrailN: { value: 0 },
      ...shell.uniforms, ...air.uniforms, ...paths.uniforms,
    };
    this.#mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.#scene = new THREE.Scene();
    this.#scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#mat));
    this.#cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.counts = { ribbons: new Array(MAX_RIBBONS).fill(0), dust: 0, spark: 1100 };
  }

  /** The state textures as they are after the last step: [T0, T1, T2, T3] (for the drawing). */
  get textures() { return this.#a.textures; }
  get material() { return this.#mat; }

  /**
   * One step.
   * @param F       the frame (see brain.js)
   * @param counts  how many of each kind are in use: { ribbons: [per swirl], dust, spark, trail }
   */
  step(F, counts) {
    const { v, dt, t, tempo } = F, u = this.uniforms;
    this.counts = counts;
    Object.assign(this.#values, {
      uDt: Math.min(dt, .05), uTime: t, uSeed: (this.#seed = (this.#seed * 1.618 + .37) % 97), uInit: this.#init ? 1 : 0, uEnergy: v.energy, uTempo: tempo,
      uFollowSparks: v.flowSparks,
      uFollowRibbons: v.flowRibbons, uFollowDust: v.flowDust, uHitChance: v.hitChance, uHitLife: v.hitLife, uHitOn: v.hitGlow > 0 ? 1 : 0,
      uSparkK: Math.min(2, F.mod.sparks), uDustN: counts.dust, uSparkN: counts.spark, uTrailN: counts.trail ?? 0,
    });
    for (const k in this.#values) u[k].value = this.#values[k];
    u.uRibN.value = counts.ribbons;
    this.#init = false;
    u.tS0.value = this.#a.textures[0]; u.tS1.value = this.#a.textures[1]; u.tS2.value = this.#a.textures[2]; u.tS3.value = this.#a.textures[3];
    const r = this.renderer, prev = r.getRenderTarget();
    r.setRenderTarget(this.#b);
    r.render(this.#scene, this.#cam);
    r.setRenderTarget(prev);
    [this.#a, this.#b] = [this.#b, this.#a];
  }
  #values = {};

  /** Read a kind's positions back (slow: for tests and checks only). Returns a Float32Array of RGBA. */
  read(kindRow, nRows, which = 0) {
    const out = new Float32Array(SIM_W * nRows * 4);
    this.renderer.readRenderTargetPixels(this.#a, 0, kindRow, SIM_W, nRows, out, undefined, which);
    return out;
  }

  dispose() { this.#a.dispose(); this.#b.dispose(); this.#mat.dispose(); }
}
