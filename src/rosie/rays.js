// Light shafts. Two kinds of rays, each from its own small mask:
//  - core rays: the core's light with the front plates as black silhouettes over it. Smeared outward from the core,
//    it gives shafts that only escape through the gaps between the plates.
//  - hem rays: just the glowing hems of the front plates, as thin bright lines. Smeared outward, they give streaks
//    that run on from the plate edges.
// Each has its own amount, intensity and length, and fades out over a distance tied to its length.
// The masks are drawn from camera layer 1: the plates' ray-mask copies (see Shell) and the light behind them.
//
// Ray model "volume" replaces the core rays with real light shafts, marched in 3D (see volume.js); the hem rays stay
// as they are. Its result is a texture of its own, `volume`, added over the picture next to the smeared rays.
import * as THREE from 'three';
import { commonUniforms } from './sprites.js';
import { VolumeRays } from './volume.js';

const FULLSCREEN_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const OCC_VERT = `
  attribute float aKind, aPhase;
  uniform float uSize, uPx, uDist, uPower, uHemPass, uHemAmount, uDensity;
  varying vec3 vCol;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    vec3 n = normalize(normalMatrix * normalize(position));
    float f = dot(n, normalize(-mv.xyz));
    vCol = vec3(0.);
    // the plate as a black silhouette: points just big enough that the stipple closes into a solid plate. They follow
    // the spacing of the points (Density), so a plate always closes but its edge doesn't creep into the gaps, and not
    // the Particle size, which only changes how the plate looks
    float size = max(1.8, 5. * inversesqrt(uDensity)) / max(uSize, .01);
    bool hem = aKind > 1.5 && aKind < 2.5;
    if (uHemPass > .5) {
      // hem pass: only the hems, and only the stretches that Amount lets through (all of it at 1, short bits near 0)
      float g = .5 + .5 * sin(aPhase * 7.3 + sin(aPhase * 2.1) * 2.);
      float on = smoothstep(1. - uHemAmount - .08, 1. - uHemAmount + .08, g);
      vCol = hem ? vec3(1., .38, .07) * 1.1 * uPower * step(0., f) * on : vec3(0.);
      size = hem ? 2. : 0.;                                  // the hems glow as wide as they look (Particle size)
    } else if (hem) size = 2. / max(uSize, .01);              // core pass: the hems are part of the plate, black
    if (-mv.z > uDist) size = 0.;                              // only what is in front of the core blocks its light
    gl_PointSize = size * uSize * uPx * .5 * (uDist / -mv.z);
    // a point of size 0 is still drawn a pixel wide (GPUs clamp the size to at least 1), so move it off screen
    if (size <= 0.) gl_Position = vec4(2., 2., 2., 1.);
  }`;

// the light behind the plates: a hot centre and a wide glow, broken into slowly turning beams
const LIGHT_FRAG = `
  varying vec2 vUv; uniform float uTime, uCore, uPower, uEnergy, uRayAmount;
  void main(){
    vec2 p = vUv * 2. - 1.; float r = length(p), a = atan(p.y, p.x);
    float k1 = floor(uRayAmount + .5), k2 = floor(uRayAmount * 1.6 + .5);    // shafts: a few broad ones .. many thin ones
    float beams = .5 + .5 * sin(a * k1 + uTime * .3) * sin(a * k2 - uTime * (.2 + .4 * uEnergy) + 1.3);
    beams = .08 + pow(beams, 4.) * 1.6;                       // separate shafts, not a fog
    float light = exp(-r * r * 16.) * .35 + exp(-r * r * 2.6) * .7 * beams;
    vec3 col = mix(vec3(1., .4, .09), vec3(1., .78, .5), exp(-r * r * 30.)) * light;
    gl_FragColor = vec4(col * uCore * uPower * smoothstep(1., .75, r), 0.);
  }`;

const SMEAR_FRAG = `
  varying vec2 vUv; uniform sampler2D tOcc, tHem; uniform vec2 uLight; uniform float uLen, uGain, uHemLen, uHemGain, uZoom;
  const int N = 64;
  // smear one mask outward from the core, over len of the way to it, then fade with distance from the shell:
  // the shorter the rays, the sooner they fade, so they end softly instead of at a hard edge
  vec3 smear(sampler2D t, float len, float jit){
    vec2 d = (vUv - uLight) * len / float(N);
    vec2 uv = vUv - d * jit;
    vec3 acc = vec3(0.); float w = 1.;
    for (int i = 0; i < N; i++) { acc += texture2D(t, uv).rgb * w; w *= .962; uv -= d; }
    float out_ = max(0., length((vUv - uLight) * vec2(1.5, 1.)) / uZoom - .2);   // distance past the shell, in stage heights
    return acc * 3. / float(N) * exp(-out_ / (len * .55 + .02));
  }
  void main(){
    float jit = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);   // jittered start: no banding
    gl_FragColor = vec4(smear(tOcc, uLen, jit) * uGain + smear(tHem, uHemLen, jit) * uHemGain, 1.);
  }`;

export class Rays {
  /** 0: the core rays smeared on screen, 1: marched through haze in 3D */
  model = 1;

  /** @param barrier  where the plates are (for the volume model) */
  constructor(barrier) {
    this.volume = new VolumeRays(barrier);
    this.uniforms = { ...commonUniforms(), uHemPass: { value: 0 }, uHemAmount: { value: 1 }, uRayAmount: { value: 1 },
                     uDensity: { value: 1 }, uOpacity: { value: 1 } };
    // the plates are drawn into the masks with this (black silhouettes, or just the hems)
    this.occMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, vertexShader: OCC_VERT,
      // a see-through shell (Opacity) blocks only that share of the pixels, like a screen door, so that much of the
      // core's light gets past the plates; the hem pass is not affected
      fragmentShader: `
        uniform float uHemPass, uOpacity; varying vec3 vCol;
        void main(){
          vec2 c = gl_PointCoord * 2. - 1.; if (dot(c, c) > 1.) discard;
          if (uHemPass < .5 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > uOpacity) discard;
          gl_FragColor = vec4(vCol, step(dot(vCol, vec3(1.)), 0.));
        }`,
    });
    this.light = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: LIGHT_FRAG,
    }));
    this.light.layers.set(1);
    this.light.renderOrder = -1;                 // the light first, then the plates black it out

    const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.occRT = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.hemRT = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.raysRT = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.volume.march.uniforms.tOcc.value = this.occRT.texture;   // the haze hides behind the front plates as seen
    this.smear = new THREE.ShaderMaterial({
      uniforms: { tOcc: { value: this.occRT.texture }, tHem: { value: this.hemRT.texture }, uLight: { value: new THREE.Vector2(.5, .7) },
                  uLen: { value: .85 }, uGain: { value: 1 }, uHemLen: { value: .85 }, uHemGain: { value: 1 }, uZoom: { value: 1 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: SMEAR_FRAG,
    });
    this.quadScene = new THREE.Scene();
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.smear));
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._lightPos = new THREE.Vector3();
  }

  hemScale = 1;   // set by the orb: metal plates have no hot hems, so they throw much less light off their edges

  /** The masks and the rays are drawn at half the drawing buffer. */
  setSize(w, h) { for (const rt of [this.occRT, this.hemRT, this.raysRT, this.volume]) rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }

  /** After a rebuild of the shell. */
  setShell(shell) { this.volume.setShell(shell); }

  /** Where the core is on screen, 0..1: the rays smear outward from it, and the scarf is lit from it. */
  get lightUV() { return this.smear.uniforms.uLight.value; }

  update({ live, breath }) {
    const u = this.smear.uniforms, gain = live.rays * (1 + .18 * breath * live.breathRays);
    u.uLen.value = live.rayLength;
    u.uHemLen.value = live.hemLength;
    u.uGain.value = this.model ? 0 : gain;      // the volume model draws the core rays itself
    this.volume.update(this.model ? gain : 0, live.rayLength, Math.min(1, Math.max(0, live.shellOpacity)), live.shellSize, live.raySoft);
    // .52: until build 22, size-0 points of the fabric were drawn as black pixels over the hems and ate about half
    // of the hem rays; the presets were tuned like that, so the hem rays keep the strength they had
    u.uHemGain.value = live.hemRays * .52 * this.hemScale * (1 + .18 * breath * live.breathRays);
    this.uniforms.uHemAmount.value = live.hemAmount;
    this.uniforms.uRayAmount.value = live.rayAmount;
    this.uniforms.uOpacity.value = Math.min(1, Math.max(0, live.shellOpacity));
    this.uniforms.uCore.value = 1;              // the Intensity slider alone sets how strong the shafts are
  }

  /** @param orb  the orb's group: the core is at its origin */
  render(renderer, scene, camera, orb) {
    this.light.quaternion.copy(camera.quaternion);
    this._lightPos.copy(orb.position).project(camera);   // the core, wherever the recoil has pushed her
    this.lightUV.set(this._lightPos.x * .5 + .5, this._lightPos.y * .5 + .5);
    camera.layers.set(1);
    renderer.setRenderTarget(this.occRT); renderer.setClearColor(0x000000, 0); renderer.clear();
    this.uniforms.uHemPass.value = 0; this.light.visible = true;
    renderer.render(scene, camera);
    renderer.setRenderTarget(this.hemRT); renderer.clear();
    this.uniforms.uHemPass.value = 1; this.light.visible = false;
    renderer.render(scene, camera);
    this.light.visible = true;
    renderer.setRenderTarget(this.raysRT);
    renderer.render(this.quadScene, this.quadCam);
    if (this.model) this.volume.render(renderer, camera, orb);
    else { renderer.setRenderTarget(this.volume.target); renderer.clear(); }
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    camera.layers.set(0);
  }
}

export { FULLSCREEN_VERT };
