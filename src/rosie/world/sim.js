// One particle simulation, on the GPU, for every particle that moves on its own: the swirls (ribbons), the swirl dust,
// the flow dust, the sparks and the halo dust. Each particle is one texel of three float textures, updated in one
// pass a frame (ping-pong): every kind lives in the same air (air.js), meets the same walls (shell.js) and leaves the
// same hit flashes where it strikes a plate. A kind is a block of rows; its own rules are only how it wants to move.
//
// Textures, per particle:   T0 = position (orb frame), and life (flow dust, sparks) or how far grown (the rest)
//                           T1 = velocity (flow dust, sparks) or where its path was last frame (the rest), and heat / held
//                           T2 = the middle of its trail (flow dust), and the hit flash: 0 none, else how far it has faded
//                           T3 = the end of its trail (flow dust): each point of the trail chases the one before, so it bends
import * as THREE from 'three';
import { MAX_RIBBONS, MAX_FLOW } from '../brain/schema.js';
import { WALLS_GLSL } from './shell.js';
import { AIR_GLSL } from './air.js';
import { PATHS_GLSL, RIB_PER, DUST_MAX } from './paths.js';
import { HASH_GLSL } from './random.js';

export const SIM_W = 256;
const rows = n => Math.ceil(n / SIM_W);
// the blocks, in rows: each kind's first row and how many particles it can have
export const KINDS = { ribbon: 0, dust: 1, flow: 2, spark: 3, halo: 4 };
export const BLOCKS = (() => {
  const b = [], add = (kind, max) => { const row = b.length ? b[b.length - 1].row + rows(b[b.length - 1].max) : 0; b.push({ kind, row, max }); };
  for (let i = 0; i < MAX_RIBBONS; i++) add(KINDS.ribbon, RIB_PER);
  add(KINDS.dust, DUST_MAX); add(KINDS.flow, MAX_FLOW); add(KINDS.spark, 1100); add(KINDS.halo, 4200);
  return b;
})();
export const SIM_H = (() => { const l = BLOCKS[BLOCKS.length - 1]; return l.row + rows(l.max); })();
const ROW = k => BLOCKS.find(b => b.kind === k).row;
export const ROWS = { ribbon: 0, dust: ROW(KINDS.dust), flow: ROW(KINDS.flow), spark: ROW(KINDS.spark), halo: ROW(KINDS.halo), ribbonRows: rows(RIB_PER) };
export const HALO_BIG = 70;      // the first halo particles are big soft out-of-focus motes

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = `
  precision highp float; precision highp int;
  in vec2 vUv;
  layout(location = 0) out vec4 o0;
  layout(location = 1) out vec4 o1;
  layout(location = 2) out vec4 o2;
  layout(location = 3) out vec4 o3;
  uniform sampler2D tS0, tS1, tS2, tS3;
  uniform float uDt, uTime, uSeed, uInit, uEnergy, uTempo, uFlowSpeed, uInertia, uHeat, uBounce, uFollowSparks, uFollowRibbons, uFollowHalo,
    uHitChance, uHitLife, uHitOn, uSparkK, uHaloClock;
  uniform float uRibN[${MAX_RIBBONS}];
  uniform float uDustN, uFlowN, uSparkN, uHaloN;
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
      if (i >= uRibN[b] || uBandD[b].w < .5) { s0 = vec4(0.); s1 = vec4(0.); s2.w = 0.; }
      else {
        float e = ribOut(b, id);
        vec3 raw = ribbonPath(b, id, 0., 0.) * e;
        raw += airFlow(raw) * uFollowRibbons * .4 + airShock(raw) * .3;
        follow(raw, id, 3., uDt * .5 * max(.3, uTempo), .02, s0, s1, s2);
        s0.w = min(1., s0.w + uDt / .5);
      }
    } else if (row < ${ROWS.flow}.) {                                       // ---- swirl dust
      float i = id - ${ROWS.dust * SIM_W}.;
      if (i >= uDustN) { s0 = vec4(0.); s1 = vec4(0.); s2.w = 0.; }
      else {
        float g = min(1., max(s0.w, 0.) + uDt / 1.6);
        vec3 raw = dustPath(id, 0.) * smooth01(g);
        raw += airFlow(raw) * uFollowRibbons * .4 + airShock(raw) * .3;
        follow(raw, id, 3., uDt * .5 * max(.3, uTempo), .05, s0, s1, s2);
        s0.w = max(g, 1e-3);
      }
    } else if (row < ${ROWS.spark}.) {                                      // ---- flow dust
      float i = id - ${ROWS.flow * SIM_W}.;
      vec3 p = s0.xyz; float r = length(p);
      bool spawn = uInit > .5 || i >= uFlowN || s0.w >= 1. || r > 2.6 || (r < .07 && uAirMode != 2) || (uAirMode == 1 && r > 2.2) || s0.w < 0.;
      if (spawn) {
        vec3 d = hashDir(id, uSeed + 3.);
        float rr = uAirMode == 2 ? .3 + hash(id, uSeed + 4.) * 1.8 : uAirSign > 0. ? .08 + hash(id, uSeed + 4.) * .15 : 1.3 + hash(id, uSeed + 4.) * .9;
        s0 = vec4(d * rr, uInit > .5 ? hash(id, 5.) : 0.); s1 = vec4(0.); s2 = vec4(d * rr, 0.); s3 = vec4(d * rr, 0.);
        if (i >= uFlowN) s0.w = -1.;                                         // not in use: spawns fresh when it is
      } else {
        s0.w += uDt / (2.5 + hash(id, 6.) * 5.);
        if (uAirMode == 2 && r < .06) p += uAirAxis * .15;                  // through the core: out of the other side
        float k = uDt * uFlowSpeed * uTempo;
        float H = s1.w, lift = 0.;
        if (uHeat > 0.) { H = H * exp(-uDt * .8) + (r < .5 ? uDt * 3. * (1. - r * 2.) : 0.); H = min(H, 1.); lift = uHeat * (H - .15) * .9; } else H = 0.;
        float catchUp = 1. - exp(-uDt * uFlowSpeed * uTempo * (1.2 + 40. * pow(1. - min(1., uInertia), 2.)));
        vec3 air = airFlow(p) + airShock(p) + vec3(0., lift, 0.);
        vec3 v = s1.xyz + (air - s1.xyz) * catchUp;
        float held, outside;
        vec3 q = constrainStep(p, p + v * k, uDt * .5, hashDir(id, 7.), held, outside);
        if (held > .5) {
          if (uBounce > 0.) {
            vec3 n = p / max(r, 1e-4); float vr = dot(v, n);
            if (outside > .5 ? vr < 0. : vr > 0.) {
              v = (v - (1. + min(1., uBounce)) * vr * n) * .85;
              if (abs(vr) > .4 && outside > .5) flash(s2, .04, id);
            }
          } else v *= .6;
        }
        if (length(q - s0.xyz) > .5) { s2.xyz = q; s3.xyz = q; }       // jumped (through the core): no streak across
        else { s3.xyz += (s2.xyz - s3.xyz) * (1. - exp(-uDt * 9.)); s2.xyz += (q - s2.xyz) * (1. - exp(-uDt * 9.)); }
        s0.xyz = q; s1 = vec4(v, H);
      }
    } else if (row < ${ROWS.halo}.) {                                       // ---- sparks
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
        vec3 n = p + p * out_ + turn * cross(ax, p) + (airFlow(p) * uFollowSparks + airShock(p) * .8) * uDt;
        float held, outside;
        vec3 q = constrainStep(p, n, uDt * (.5 + .6 * uEnergy), hashDir(id, 25.), held, outside);
        if (held > .5 && s1.w < .5 && outside > .5) flash(s2, .15, id);
        s0 = vec4(q, life); s1.w = held;
      }
    } else {                                                                 // ---- halo dust
      float i = id - ${ROWS.halo * SIM_W}.;
      bool big = i < ${HALO_BIG}.;
      float aR = big ? 1.15 + hash(id, 31.) * .9 : 1.04 + pow(hash(id, 31.), 2.2) * .55;
      float aY = (hash(id, 32.) * 2. - 1.) * (big ? .9 : .97), seed = hash(id, 33.);
      float ang = hash(id, 34.) * TAU + uHaloClock * (.04 + .12 * seed) / aR, s = sqrt(1. - aY * aY);
      vec3 want = vec3(cos(ang) * s, aY, sin(ang) * s) * aR;
      if (uInit > .5 || s0.w <= 0. || i >= uHaloN) { s0 = vec4(want, i >= uHaloN ? 0. : 1.); s1 = vec4(want, 0.); }
      else {
        vec3 t = s0.xyz + want - s1.xyz + (airFlow(s0.xyz) * uFollowHalo + airShock(s0.xyz) * .5) * uDt;
        t += (want - t) * (1. - exp(-uDt * 1.2));
        float held = 0., outside;
        vec3 q = big ? t : constrainStep(s0.xyz, t, uDt * .4, hashDir(id, 35.), held, outside);
        if (!big) q = keepSide(q, q);                                       // a plate swinging out pushes the dust ahead of it
        s0 = vec4(q, 1.); s1 = vec4(want, held);
      }
    }
    o0 = s0; o1 = s1; o2 = s2; o3 = s3;
  }`;

export class Sim {
  #a; #b; #mat; #scene; #cam; #seed = 1; #haloClock = 0; #init = true;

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
      uFlowSpeed: { value: 1 }, uInertia: { value: .5 }, uHeat: { value: 0 }, uBounce: { value: 0 }, uFollowSparks: { value: 0 },
      uFollowRibbons: { value: 0 }, uFollowHalo: { value: 0 }, uHitChance: { value: .35 }, uHitLife: { value: .5 }, uHitOn: { value: 1 },
      uSparkK: { value: 1 }, uHaloClock: { value: 0 },
      uRibN: { value: new Array(MAX_RIBBONS).fill(0) }, uDustN: { value: 0 }, uFlowN: { value: 0 }, uSparkN: { value: 1100 }, uHaloN: { value: 4200 },
      ...shell.uniforms, ...air.uniforms, ...paths.uniforms,
    };
    this.#mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.#scene = new THREE.Scene();
    this.#scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.#mat));
    this.#cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.counts = { ribbons: new Array(MAX_RIBBONS).fill(0), dust: 0, flow: 0, spark: 1100, halo: 4200 };
  }

  /** The state textures as they are after the last step: [T0, T1, T2, T3] (for the drawing). */
  get textures() { return this.#a.textures; }
  get material() { return this.#mat; }

  /**
   * One step.
   * @param F       the frame (see brain.js)
   * @param counts  how many of each kind are in use: { ribbons: [per swirl], dust, flow, spark, halo }
   */
  step(F, counts) {
    const { v, dt, t, tempo } = F, u = this.uniforms;
    this.counts = counts;
    this.#haloClock += dt * (1 + 2 * v.energy);
    Object.assign(this.#values, {
      uDt: Math.min(dt, .05), uTime: t, uSeed: (this.#seed = (this.#seed * 1.618 + .37) % 97), uInit: this.#init ? 1 : 0, uEnergy: v.energy, uTempo: tempo,
      uFlowSpeed: v.flowSpeed, uInertia: v.flowInertia, uHeat: v.flowHeat, uBounce: v.flowBounce, uFollowSparks: v.flowSparks,
      uFollowRibbons: v.flowRibbons, uFollowHalo: v.flowHalo ?? .3, uHitChance: v.hitChance, uHitLife: v.hitLife, uHitOn: v.hitGlow > 0 ? 1 : 0,
      uSparkK: Math.min(2, F.mod.sparks), uHaloClock: this.#haloClock, uDustN: counts.dust, uFlowN: counts.flow, uSparkN: counts.spark, uHaloN: counts.halo,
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
