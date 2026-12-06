// Light shafts. The core is the light; the plates cast its shadows.
//  - High quality, VolumeRays: real shafts marched through haze in 3D. A visibility map says, for every direction out of
//    the core, how much light gets past the plates and how far out it is stopped (like a shadow map for a point
//    light), then each pixel's camera ray gathers the light the haze scatters towards it.
//  - Low quality, ScreenRays: the core's light with the plates in front as silhouettes, smeared outward on screen.
//  - Hem rays (both): the hot hems alone, smeared outward, so streaks run on from the plate edges.
import * as THREE from 'three';
import { WALLS_GLSL } from '../world/shell.js';
import { MAX_PLATES } from '../world/plates.js';

const FULLSCREEN_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const quad = material => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)); return s; };
const CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const MAP_SIZE = 768;

const OCT_GLSL = `
  vec2 octEncode(vec3 n){
    n /= abs(n.x) + abs(n.y) + abs(n.z);
    vec2 p = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.);
    return p * .5 + .5;
  }
  vec3 octDecode(vec2 uv){
    vec2 f = uv * 2. - 1.;
    vec3 n = vec3(f, 1. - abs(f.x) - abs(f.y));
    float t = max(-n.z, 0.);
    n.xy += vec2(n.x >= 0. ? -t : t, n.y >= 0. ? -t : t);
    return normalize(n);
  }`;

const VIS_FRAG = `
  varying vec2 vUv;
  ${WALLS_GLSL}
  uniform float uPlateCos[MAX_PLATES];
  uniform float uOpacity, uSoft;
  ${OCT_GLSL}
  void main(){
    vec3 u = octDecode(vUv);
    vec3 T = vec3(1.); float hit = 1., best = 0.;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      float k = length(M[0].xyz);                       // the plate's frame is scaled by 1 / Shell size
      vec3 a = M[3].xyz, d = mat3(M) * u / k;
      float b = dot(a, d), c = dot(a, a) - 1., disc = b * b - c;
      if (disc < 0.) continue;
      float t = -b + sqrt(disc);
      if (t <= 0.) continue;
      vec3 s = a + d * t;
      if (dot(s, plateC(i)) < uPlateCos[i]) continue;
      float cov = smoothstep(-.004 - .05 * uSoft, .03 + .12 * uSoft, plateMargin(s, i));
      if (cov <= 0.) continue;
      T *= 1. - cov * mix(vec3(.72, .62, .45), vec3(1.), uOpacity);
      if (cov > best) { best = cov; hit = t / k; }
    }
    gl_FragColor = vec4(T, hit);
  }`;

const MARCH_FRAG = `
  varying vec2 vUv;
  uniform sampler2D tVis, tPlateView;
  uniform mat4 uClipToOrb;
  uniform vec3 uCamOrb;
  uniform float uGain, uLen, uOpacity, uG, uS, uSoft;
  ${OCT_GLSL}
  const int N = 64;
  // the plate edges in the map are about a texel wide: four taps a texel apart smooth out the steps that the
  // shadows would otherwise show where they run far out past the plates
  const float TX = ${(1 / MAP_SIZE).toFixed(6)};
  vec4 vis(vec3 p){
    vec2 uv = octEncode(p);
    return .25 * (texture2D(tVis, uv + vec2(TX, TX)) + texture2D(tVis, uv + vec2(-TX, TX)) + texture2D(tVis, uv + vec2(TX, -TX)) + texture2D(tVis, uv - vec2(TX, TX)));
  }
  vec2 sphere(vec3 o, vec3 d, float R){
    float b = dot(o, d), c = dot(o, o) - R * R, h = b * b - c;
    if (h < 0.) return vec2(1e9, -1e9);
    h = sqrt(h); return vec2(-b - h, -b + h);
  }
  float crossing(vec3 o, vec3 d, float t, out float tc){
    vec4 v = vis(o + d * t);
    vec2 s = sphere(o, d, v.a);
    if (s.x <= s.y) { t = s.y; v = vis(o + d * t); }
    tc = t;
    return 1. - (1. - dot(v.rgb, vec3(.3, .59, .11))) * uOpacity;
  }
  void main(){
    vec4 far = uClipToOrb * vec4(vUv * 2. - 1., 1., 1.);
    vec3 ro = uCamOrb, rd = normalize(far.xyz / far.w - ro);
    float R = 1.2 * uS + 2.6 * uLen;
    vec2 span = sphere(ro, rd, R);
    if (span.x > span.y) { gl_FragColor = vec4(0.); return; }
    span.x = max(span.x, 0.);
    // what is behind the front plates, then the back ones, is hidden as much as the shell is solid
    float tf = 1e9, tb = 1e9, Vf = 1., Vb = 1.;
    vec2 sh = sphere(ro, rd, uS), reachS = sphere(ro, rd, 1.3 * uS);
    vec2 px = 1. / vec2(textureSize(tPlateView, 0)); float front = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) front += texture2D(tPlateView, vUv + vec2(float(i), float(j)) * px * .75).a;
    front *= min(uOpacity, 1.) / 9.;
    if (front > 0.) { Vf = 1. - front; tf = reachS.x <= reachS.y ? reachS.x : -dot(ro, rd); }
    if (sh.x <= sh.y) Vb = crossing(ro, rd, sh.y, tb);
    float dt = (span.y - span.x) / float(N);
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float g2 = uG * uG;
    vec3 acc = vec3(0.);
    for (int i = 0; i < N; i++) {
      float t = span.x + (float(i) + jit) * dt;
      vec3 x = ro + rd * t;
      float r = max(length(x), 1e-4);
      vec4 v = vis(x);
      vec3 light = r < v.a ? vec3(1.) : v.rgb;
      light = mix(light, vec3(1.), .18 * uSoft);
      float dens = smoothstep(.95 * uS, 1.3 * uS, r) * exp(-max(r - uS, 0.) / (uLen * .8 + .05)) * smoothstep(R, R * .6, r);
      float cosT = dot(x / r, -rd);
      float phase = (1. - g2) / pow(1. + g2 - 2. * uG * cosT, 1.5);
      vec3 col = mix(vec3(1., .4, .09), vec3(1., .74, .44), exp(-max(r - uS, 0.) * 2.5));
      float seen = t > tb ? Vf * Vb : t > tf ? Vf : 1.;
      float rs = r / uS;
      acc += col * light * (dens * phase * seen / (rs * rs + .04));
    }
    acc *= dt * uGain;
    gl_FragColor = vec4(acc / (1. + dot(acc, vec3(.3, .59, .11)) * 1.2), 1.);
  }`;

// Low quality: the core's light (a hot centre and a wide glow, broken into slowly turning beams), blocked where a
// plate in front of the core covers it
const SOURCE_FRAG = `
  varying vec2 vUv;
  uniform sampler2D tPlateView;
  uniform vec2 uLight, uHalf;
  uniform float uTime, uEClock, uCore, uPower, uRayAmount, uCoreDepth, uOpacity;
  void main(){
    vec2 p = (vUv - uLight) / uHalf; float r = length(p), a = atan(p.y, p.x);
    float k1 = floor(uRayAmount + .5), k2 = floor(uRayAmount * 1.6 + .5);
    float beams = .5 + .5 * sin(a * k1 + uTime * .3) * sin(a * k2 - uTime * .2 - uEClock * .4 + 1.3);
    beams = .08 + pow(beams, 4.) * 1.6;
    float light = exp(-r * r * 16.) * .35 + exp(-r * r * 2.6) * .7 * beams;
    vec3 col = mix(vec3(1., .4, .09), vec3(1., .78, .5), exp(-r * r * 30.)) * light * smoothstep(1., .75, r);
    vec2 px = 1. / vec2(textureSize(tPlateView, 0)); float block = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec4 pv = texture2D(tPlateView, vUv + vec2(float(i), float(j)) * px * .75);
      block += pv.a > .5 && pv.r < uCoreDepth ? 1. : 0.;
    }
    block *= min(uOpacity, 1.) / 9.;
    gl_FragColor = vec4(col * uCore * uPower * (1. - block), 0.);
  }`;

const SMEAR_FRAG = `
  varying vec2 vUv; uniform sampler2D tOcc, tHem; uniform vec2 uLight, uHalf; uniform float uLen, uGain, uHemLen, uHemGain;
  const int N = 64;
  vec3 smear(sampler2D t, float len, float jit){
    vec2 d = (vUv - uLight) * len / float(N);
    vec2 uv = vUv - d * jit;
    vec3 acc = vec3(0.); float w = 1.;
    for (int i = 0; i < N; i++) { acc += texture2D(t, uv).rgb * w; w *= .962; uv -= d; }
    float out_ = max(0., length((vUv - uLight) / uHalf) * 1.15 * .24 - .2);   // how far past the shell, in stage heights
    return acc * 3. / float(N) * exp(-out_ / (len * .55 + .02));
  }
  void main(){
    // interleaved gradient noise, not a white-noise hash: it averages out over a few pixels instead of clumping into grain
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    gl_FragColor = vec4((uGain > 0. ? smear(tOcc, uLen, jit) * uGain : vec3(0.)) + smear(tHem, uHemLen, jit) * uHemGain, 1.);
  }`;

export class Rays {
  /** 1: volume (High), 0: screen (Low) */
  model = 1;

  /**
   * @param shell      the plates (their uniforms)
   * @param plateView  the plate view render target (see stage.js)
   * @param globals    the shared uniforms (see common.js)
   */
  constructor(shell, plateView, globals) {
    const rt = (w = 1, h = 1, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.visRT = rt(MAP_SIZE, MAP_SIZE, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.volumeRT = rt(); this.occRT = rt(); this.hemRT = rt(); this.raysRT = rt();
    this.visMaterial = new THREE.ShaderMaterial({
      uniforms: { ...shell.uniforms, uPlateCos: { value: new Array(MAX_PLATES).fill(1) }, uOpacity: { value: 1 }, uSoft: { value: .5 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: VIS_FRAG,
    });
    this.march = new THREE.ShaderMaterial({
      uniforms: { tVis: { value: this.visRT.texture }, tPlateView: { value: plateView.texture }, uClipToOrb: { value: new THREE.Matrix4() }, uCamOrb: { value: new THREE.Vector3() },
                  uGain: { value: 1 }, uLen: { value: .85 }, uOpacity: { value: 1 }, uG: { value: .3 }, uS: { value: 1 }, uSoft: { value: .5 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: MARCH_FRAG,
    });
    this.light = { uLight: { value: new THREE.Vector2(.5, .5) }, uHalf: { value: new THREE.Vector2(.2, .3) }, uCoreDepth: { value: 1 } };
    this.source = new THREE.ShaderMaterial({
      uniforms: { ...globals, ...this.light, tPlateView: { value: plateView.texture }, uRayAmount: { value: 7 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: SOURCE_FRAG,
    });
    this.smear = new THREE.ShaderMaterial({
      uniforms: { ...this.light, tOcc: { value: this.occRT.texture }, tHem: { value: this.hemRT.texture }, uLen: { value: .85 }, uGain: { value: 1 }, uHemLen: { value: .85 }, uHemGain: { value: 1 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: SMEAR_FRAG,
    });
    this.scenes = { vis: quad(this.visMaterial), march: quad(this.march), source: quad(this.source), smear: quad(this.smear) };
    shell.onBuild.add(s => { const cos = this.visMaterial.uniforms.uPlateCos.value; s.plates.slice(0, MAX_PLATES).forEach((p, i) => cos[i] = Math.cos(Math.min(Math.PI, p.alpha + .06))); });
    this._m = new THREE.Matrix4();
  }

  /** The masks and rays are drawn at half the drawing buffer. */
  setSize(w, h) { for (const r of [this.volumeRT, this.occRT, this.hemRT, this.raysRT]) r.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }

  update(F) {
    const { v } = F, opacity = Math.min(1, Math.max(0, v.shellOpacity));
    const s = this.smear.uniforms, m = this.march.uniforms;
    s.uLen.value = v.rayLength; s.uHemLen.value = v.hemLength;
    s.uGain.value = this.model ? 0 : v.rays;
    s.uHemGain.value = v.hemRays * .52;
    m.uS.value = v.shellSize; m.uSoft.value = v.raySoft; m.uGain.value = (this.model ? v.rays : 0) * .55; m.uLen.value = v.rayLength; m.uOpacity.value = opacity;
    this.visMaterial.uniforms.uSoft.value = v.raySoft; this.visMaterial.uniforms.uOpacity.value = opacity;
    this.source.uniforms.uRayAmount.value = v.rayAmount;
  }

  /**
   * Draw the rays for this frame (after the plate view and the hem mask).
   * @param orb  the orb's group: the core is at its origin
   */
  render(renderer, camera, orb) {
    if (this.model) {
      orb.updateMatrixWorld();
      const m = this.march.uniforms;
      m.uClipToOrb.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(orb.matrixWorld).invert();
      m.uCamOrb.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this._m.copy(orb.matrixWorld).invert());
      renderer.setRenderTarget(this.visRT); renderer.render(this.scenes.vis, CAM);
      renderer.setRenderTarget(this.volumeRT); renderer.render(this.scenes.march, CAM);
    } else {
      renderer.setRenderTarget(this.volumeRT); renderer.setClearColor(0, 0); renderer.clear();
      renderer.setRenderTarget(this.occRT); renderer.render(this.scenes.source, CAM);
    }
    renderer.setRenderTarget(this.raysRT); renderer.render(this.scenes.smear, CAM);
    renderer.setRenderTarget(null);
  }
}
