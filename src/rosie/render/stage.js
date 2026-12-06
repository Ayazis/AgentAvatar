// The render pipeline, declared in one place. Each frame:
//   1. the plate view: the plates' sheets, how far away the nearest one is at each pixel (see common.js: every layer
//      hides what is behind a plate by looking it up here)
//   2. the hem mask: the hot hems alone, for the hem rays
//   3. the rays: volume (High) or screen (Low), and the hem rays (rays.js)
//   4. the picture: everything additive on black, bloomed (the plate faces glow in their own colour through the
//      bloom's alpha), then the background and the rays under and over it, tone mapped
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FOV, DIST, LAYER, makeGlobals } from './common.js';
import { Rays } from './rays.js';
import { PLATE_GLOW } from './plates.js';

const COMPOSITE_FRAG = `
  varying vec2 vUv;
  uniform sampler2D tDiffuse, tRays, tVol, tPlateView;
  uniform vec2 uLight; uniform float uAspect, uLit, uCoreLight, uOpacity, uCoreDepth;
  vec3 soft(sampler2D t){
    vec2 px = 1. / vec2(textureSize(t, 0)); vec3 c = vec3(0.);
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++)
      c += texture2D(t, vUv + vec2(float(i), float(j)) * px).rgb * (3. - abs(float(i))) * (3. - abs(float(j)));
    return c / 81.;
  }
  void main(){
    vec2 q = (vUv - uLight) * vec2(uAspect, 1.);
    float r = length(q * vec2(1.35 / 1.5, 1.));
    vec3 bg = mix(vec3(.016, .004, .013), vec3(.002, .001, .003), smoothstep(.05, .95, r));
    bg += vec3(.045, .014, .007) * exp(-dot(q * vec2(1., 1.6), q * vec2(1., 1.6)) * 2.2) * min(uLit, 2.) * min(uCoreLight, 2.);   // her warm light on the dark behind her
    // the plate view is half size and unfiltered: average a few taps so the plate edges come out smooth, not stepped
    vec2 px = 1. / vec2(textureSize(tPlateView, 0)); float front = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec4 pv = texture2D(tPlateView, vUv + vec2(float(i), float(j)) * px * .75);
      front += pv.a > .5 && pv.r < uCoreDepth ? 1. : 0.;
    }
    front *= mix(.8, 1., uOpacity) * uOpacity / 9.;
    // both kinds of rays are drawn at half size with a different start offset per pixel (the march, the hem smear),
    // which leaves grain: blur it away here (the shafts are soft, so nothing sharp is lost)
    vec3 vol = soft(tVol), rays = soft(tRays);
    gl_FragColor = vec4(bg + texture2D(tDiffuse, vUv).rgb + rays * (1. - front) + vol, 1.);
  }`;

export class Stage {
  zoom = 1;
  orbY = .5;
  #glowS = -1;

  constructor(canvas) {
    this.canvas = canvas;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1.5, .1, 100);
    this.camera.position.set(0, 0, DIST);
    this.camera.layers.enableAll();

    this.plateView = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    /** The uniforms every layer shares (see common.js). */
    this.G = makeGlobals();
    this.G.tPlateView.value = this.plateView.texture;

    this.composer = new EffectComposer(renderer);
    const main = new RenderPass(this.scene, this.camera, null, new THREE.Color(0), 0);
    this.composer.addPass(main);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .45, .3, .25);
    const hp = this.bloom.materialHighPassFilter;
    hp.uniforms.uPlateGlow = { value: new THREE.Vector3(...PLATE_GLOW) };
    hp.uniforms.uGlowK = { value: 1 }; hp.uniforms.uPlateK = { value: 1 };
    // what blooms: everything brighter than the threshold, plus the plates' faces (their extra bloom is in alpha)
    hp.fragmentShader = `
      uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; uniform vec3 uPlateGlow; uniform float uGlowK, uPlateK; varying vec2 vUv;
      void main(){
        vec4 t = texture2D(tDiffuse, vUv);
        if (any(isnan(t)) || any(isinf(t))) t = vec4(0.);   // one bad pixel would spread through the blur
        float l = dot(t.rgb, vec3(.299, .587, .114));
        gl_FragColor = vec4(uGlowK * t.rgb * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, l) + uPlateK * uPlateGlow * max(t.a, 0.), 1.);
      }`;
    hp.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.composite = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, tRays: { value: null }, tVol: { value: null }, tPlateView: { value: null }, uLight: { value: new THREE.Vector2(.5, .5) },
                  uAspect: { value: 1.5 }, uLit: { value: 1 }, uCoreLight: { value: 1 }, uOpacity: { value: 1 }, uCoreDepth: { value: DIST } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: COMPOSITE_FRAG,
    });
    this.composer.addPass(this.composite);
    this.composer.addPass(new OutputPass());
    this.lightUV = new THREE.Vector2();
    this.halfUV = new THREE.Vector2();
    this._v = new THREE.Vector3();
  }

  /** Set up the rays once the shell exists (they read its plates). */
  attach(shell) {
    this.rays = new Rays(shell, this.plateView, this.G);
    const u = this.composite.material.uniforms;           // ShaderPass copies its uniforms: render targets go in after
    u.tRays.value = this.rays.raysRT.texture; u.tVol.value = this.rays.volumeRT.texture; u.tPlateView.value = this.plateView.texture;
    this.rays.light.uLight.value = this.lightUV; this.rays.light.uHalf.value = this.halfUV;
    u.uLight.value = this.lightUV;
  }

  setPixelRatio(r) {
    if (Math.abs(r - this.renderer.getPixelRatio()) < .01) return false;
    this.renderer.setPixelRatio(r); this.composer.setPixelRatio(r); this.resize();
    return true;
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w, h);
    const db = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.plateView.setSize(Math.ceil(db.x / 2), Math.ceil(db.y / 2));
    this.rays?.setSize(db.x, db.y);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, (.5 - this.orbY) * h, w, h);   // the orb at Orb height, not always mid-frame
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
    this.composite.material.uniforms.uAspect.value = w / h;
    this.px = this.renderer.getPixelRatio() * h / 820 * this.zoom;       // particles grow with the zoom, so it stays as dense
    this.G.uPx.value = this.px;
  }

  /**
   * Draw a frame.
   * @param F     the frame (see brain.js)
   * @param orb   the orb's group (the core is at its origin)
   * @param zap   how hard the arcs burn (the glow stutters with it)
   */
  render(F, orb, zap = 0) {
    const { v, dt, drivers } = F, r = this.renderer, cam = this.camera;
    // where the core is on screen, and how big one orb unit is there (for the screen rays and the background)
    orb.updateMatrixWorld(); cam.updateMatrixWorld();
    const p = this._v.setFromMatrixPosition(orb.matrixWorld);
    const depth = p.clone().applyMatrix4(cam.matrixWorldInverse).z * -1;
    p.project(cam);
    this.lightUV.set(p.x * .5 + .5, p.y * .5 + .5);
    const P = cam.projectionMatrix.elements, s = orb.scale.x * 1.15;
    this.halfUV.set(s * P[0] / depth * .5, s * P[5] / depth * .5);
    this.coreDepth = depth;
    this.rays.light.uCoreDepth.value = depth;
    const u = this.composite.material.uniforms;
    u.uCoreDepth.value = depth; u.uOpacity.value = Math.min(1, Math.max(0, v.shellOpacity));
    u.uLit.value = v.lit; u.uCoreLight.value = v.core * v.power * (.96 + .04 * Math.sin(F.t * 2.1) * Math.sin(F.t * .73 + 1));

    // the bloom: Bloom and Plate bloom apart (the pass runs at the stronger, the high pass weighs each by its share);
    // the strength eases, so breathing and bursts swell the glow calmly, and stutters while arcs burn
    const glowS = .45 * Math.pow(Math.max(v.bloom, 0), 1.6);
    this.#glowS = this.#glowS < 0 ? glowS : this.#glowS + (glowS - this.#glowS) * (1 - Math.exp(-dt * 1.5));
    const plateS = v.plateBloom > 0 ? .45 : 0, S = Math.max(this.#glowS, plateS, 1e-4);
    const hp = this.bloom.materialHighPassFilter.uniforms;
    hp.uGlowK.value = this.#glowS / S; hp.uPlateK.value = plateS / S;
    const z = Math.min(2, zap) * v.flicker, stutter = z > 0 ? 1 + z * (Math.random() - .3) * .5 : 1;
    this.bloom.strength = S * stutter;
    u.uCoreLight.value *= stutter;

    // 1. the plate view
    r.setRenderTarget(this.plateView); r.setClearColor(0, 0); r.clear();
    cam.layers.set(LAYER.plateView); r.render(this.scene, cam);
    // 2. the hem mask
    r.setRenderTarget(this.rays.hemRT); r.clear();
    cam.layers.set(LAYER.hems); r.render(this.scene, cam);
    r.setRenderTarget(null); r.setClearColor(0, 1);
    // 3. the rays
    this.rays.update(F);
    this.rays.render(r, cam, orb);
    // 4. the picture
    cam.layers.set(LAYER.main);
    this.composer.render();
    cam.layers.enableAll();
  }
}
