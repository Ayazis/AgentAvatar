// Rosie's particle orb: a shell of stippled denim plates with glowing stitched hems around a burning particle core,
// floating over the scarf. Everything except the scarf is particles.
//
// Each frame: the live values glide towards the preset, breathing and boosts move them, the parts update, then
//   1. the ray masks and the shafts (rays.js), or the shafts marched in 3D (volume.js)
//   2. the light buffer, so the scarf can be lit by the orb (lightBuffer.js)
//   3. the orb on black, bloomed, then the scarf and background under it and the shafts over it (scarf.js)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Backdrop } from './backdrop.js';
import { splitAtShell } from './sprites.js';
import { ORB_Y, FOV, DIST, tempoOf, GROUP_OFF } from './config.js';
import { Shell, PLATE_GLOW, METAL_UNIFORMS } from './parts/shell.js';
import { Core } from './parts/core.js';
import { Halo, Sparks } from './parts/dust.js';
import { Swirls } from './parts/swirls.js';
import { Ribbons } from './parts/ribbons.js';
import { FlowField, FlowDust, Hits, Arcs } from './parts/flow.js';
import { Rays } from './rays.js';
import { LightBuffer } from './lightBuffer.js';
import { createScarfPass } from './scarf.js';
import { Breath, Boosts } from './motion.js';
import { Resolution } from './resolution.js';

const _q = new THREE.Quaternion(), _twist = new THREE.Quaternion(), _inv = new THREE.Quaternion(), _a = new THREE.Vector3();
const _shellC = new THREE.Vector3();
const _e = new THREE.Euler(), _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _p = new THREE.Vector3(), _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0), _right = new THREE.Vector3(1, 0, 0);   // the screen's axes: the camera looks straight down -z
import { Barrier } from './barrier.js';

export class Orb {
  t = 0;
  /** The view zoom, about the orb: 1 shows the whole stage (see setZoom). */
  zoom = 1;
  tempo = 1;
  #turn = 0;
  #glowS = -1;   // the bloom strength as eased (see frame)

  /**
   * @param canvas    the canvas to draw into; the orb follows its size
   * @param settings  a Settings (presets, build settings and live values)
   */
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.resolution = new Resolution();        // Auto: drawn at fewer pixels when the frames come too slowly
    renderer.setPixelRatio(this.resolution.ratio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1.5, .1, 100);
    this.camera.position.set(0, 0, DIST);

    // the parts, and how much each lights the scarf (see LightBuffer). The plates are walls the moving parts
    // can't pass through (see barrier.js); the swirls are drawn in the shell's turning frame.
    this.spin = new THREE.Group();
    this.barrier = new Barrier();
    this.rays = new Rays(this.barrier);
    this.shell = new Shell(this.rays.occMaterial);
    this.core = new Core();
    this.halo = new Halo(this.barrier);
    this.sparks = new Sparks(this.barrier);
    // the wisps keep their own paths in the orb: dragging turns the plates past them, not them with the plates
    this.swirlFrame = new THREE.Group();
    this.swirls = new Swirls(this.barrier, this.swirlFrame);
    this.ribbons = new Ribbons(this.barrier);
    this.flow = new FlowField();
    this.hits = new Hits(this.barrier);
    this.sparks.hits = this.hits; this.swirls.hits = this.hits; this.ribbons.hits = this.hits;
    this.flowDust = new FlowDust(this.barrier, this.hits);
    this.arcs = new Arcs(this.hits);
    this.lightLayers = [
      { uniforms: this.shell.uniforms, weight: .3 }, { uniforms: this.core.uniforms, weight: .15 },   // the core's glow lights the scarf on its own
      { uniforms: this.halo.uniforms, weight: 1.8 }, { uniforms: this.sparks.uniforms, weight: 3 },
      { uniforms: this.swirls.uniforms, weight: 3.5 }, { uniforms: this.ribbons.uniforms, weight: 2.5 },
      { uniforms: this.flowDust.uniforms, weight: 2.5 }, { uniforms: this.hits.uniforms, weight: 3 }, { uniforms: this.arcs.uniforms, weight: 3 },
    ];
    this.allUniforms = [...this.lightLayers.map(l => l.uniforms), this.rays.uniforms];

    // the scene graph: orb (floats, breathes) > spin (turns, drags) > shell (tilt) > plates
    this.orb = new THREE.Group();
    this.spin.add(this.shell.group);
    this.swirlFrame.add(this.swirls.object);
    this.orb.add(this.spin, this.swirlFrame, ...this.core.objects, this.halo.group, this.sparks.object, this.ribbons.object, this.rays.light,
             this.flowDust.object, this.flowDust.streaks, this.hits.object, ...this.arcs.objects);
    this.scene.add(this.orb);
    // the particles outside the shell are drawn after the plates, so they show in front of them (see splitAtShell)
    for (const obj of [this.ribbons.object, this.swirls.object, this.sparks.object, this.flowDust.object, this.arcs.dots, this.halo.group.children[0]])
      splitAtShell(obj);
    this.hits.object.renderOrder = 7; this.arcs.lines.renderOrder = 7;   // on the outer face / jumping over the shell: always on top
    this.backdrop = new Backdrop();   // faint globe lines, to see which way the scene is turned
    this.scene.add(this.backdrop.object);

    // the orb is drawn alone on black and bloomed, then added over the scarf, so the scarf itself never blooms
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera, null, new THREE.Color(0), 0));   // alpha starts at 0
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .45, .3, .25);
    // What blooms: everything brighter than the threshold, plus the extra bloom the sprites write in alpha (the plate
    // faces, which are too dim to pass the threshold, while their rims do), in the plates' colour (see PLATE_GLOW).
    const hp = this.bloom.materialHighPassFilter;
    hp.uniforms.uPlateGlow = { value: new THREE.Vector3(...PLATE_GLOW[0]) };
    hp.uniforms.uGlowK = { value: 1 }; hp.uniforms.uPlateK = { value: 1 };   // each one's share of the bloom strength
    hp.fragmentShader = `
      uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; uniform vec3 uPlateGlow; uniform float uGlowK, uPlateK; varying vec2 vUv;
      void main(){
        vec4 t = texture2D(tDiffuse, vUv);
        // one NaN or infinite pixel would spread through the blur into a black square: drop it
        if (any(isnan(t)) || any(isinf(t))) t = vec4(0.);
        float l = dot(t.rgb, vec3(.299, .587, .114));
        gl_FragColor = vec4(uGlowK * t.rgb * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, l) + uPlateK * uPlateGlow * max(t.a, 0.), 1.);
      }`;
    hp.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.lightBuffer = new LightBuffer();
    this.scarf = createScarfPass(this.rays, this.lightBuffer.texture, this.bloom.renderTargetsVertical[2].texture);
    this.composer.addPass(this.scarf);
    this.composer.addPass(new OutputPass());

    this.breath = new Breath();
    this.boosts = new Boosts(settings.tune.flareOn);
    this.#seen = { flares: 0, taps: 0 };
    /** Where the pointer is over the canvas, in -1 .. 1 (set by input.js), or null when it's away. */
    this.pointer = null;
    // Recoil: the orb hangs on a spring; thrust and shockwaves knock it off centre and it wobbles back
    this.recoil = { p: new THREE.Vector3(), v: new THREE.Vector3() };
    // set by the input (see input.js): dx, dy are the turns dragged since the last frame, vx, vy the spin after a throw,
    // all in radians about the screen's axes (dx about the vertical, dy about the horizontal). q is how she's turned.
    this.drag = { dx: 0, dy: 0, vx: 0, vy: 0, active: false, q: new THREE.Quaternion() };
    // right-drag turns the whole orb (core, particles, ribbons and all), and it stays where it is put: dx, dy as above
    this.view = { dx: 0, dy: 0 };

    this.rebuildShell();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  /** Rebuild the plates after a change to the layout, gap or density. */
  rebuildShell() { const { tune } = this.settings; this.shell.build(tune.groupOn.shell ? tune : { ...tune, count: 0 }, this.settings.live.open); this.barrier.setShell(this.shell); this.rays.setShell(this.shell); }

  /** Zoom the view in (> 1) or out (< 1), about the orb: the orb, its particles and the scarf all scale together. */
  setZoom(z) { this.zoom = z; this.resize(); }

  /** Greet her: a pulse through everything. */
  tap() { this.boosts.tap(); }
  #seen;
  #stirLast = null;

  /** Start a random boost now. */
  boost() { this.boosts.flare(this.t, this.settings.live); }

  // shockwaves on boosts and taps, the pointer stirring the air, and the recoil spring
  #physics(dt, live, tune) {
    const B = this.boosts, flow = this.flow, rc = this.recoil;
    const kick = a => {   // a shockwave, and the orb jolted a little in a random direction
      flow.shock(a * live.flowShock);
      const s = .5 * a * live.recoil;
      rc.v.x += (Math.random() - .5) * s; rc.v.y += (Math.random() - .3) * s; rc.v.z += (Math.random() - .5) * s;
    };
    const fl = tune.groupOn.flow;   // with the flow off there is no air to push
    if (B.flares !== this.#seen.flares) { this.#seen.flares = B.flares; if (fl) kick(1); }
    if (B.taps !== this.#seen.taps) { this.#seen.taps = B.taps; if (fl) kick(.7); }
    // the shell's spin, for the air it drags round: her own slow turn plus a throw, about her up axis
    flow.spinAx.set(0, 1, 0).applyQuaternion(this.spin.quaternion);
    flow.dragRate = fl ? live.shellDrag * (live.spin * this.tempo + this.drag.vx) * 1.5 : 0;

    // the pointer: a ray from the camera, turned into orb space; its speed from where it was last frame
    const s = flow.stir;
    if (this.pointer && tune.groupOn.flow) {
      this.orb.updateMatrixWorld();
      _ray.setFromCamera(_ndc.set(this.pointer.x, this.pointer.y), this.camera);
      _m.copy(this.orb.matrixWorld).invert();
      s.o.copy(_ray.ray.origin).applyMatrix4(_m);
      s.d.copy(_ray.ray.direction).transformDirection(_m);
      // where the ray passes the orb's centre plane, for the speed
      _p.copy(s.o).addScaledVector(s.d, -s.o.dot(s.d));
      if (this.#stirLast && dt > 0) s.v.subVectors(_p, this.#stirLast).divideScalar(dt).clampLength(0, 6);
      else s.v.set(0, 0, 0);
      this.#stirLast = (this.#stirLast || new THREE.Vector3()).copy(_p);
      s.on = true;
    } else { s.on = false; this.#stirLast = null; }

    // the spring: thrust from the flow's exhaust (Out and Dipole push her the other way), damped
    const thrust = flow.mode === 0 ? 0 : flow.strength * .04 * live.recoil * (flow.mode === 1 ? .3 : 1);
    const k = 18, c = 3.2;
    const ax = -k * rc.p.x - c * rc.v.x - flow.ax * thrust, ay = -k * rc.p.y - c * rc.v.y - flow.ay * thrust, az = -k * rc.p.z - c * rc.v.z - flow.az * thrust;
    rc.v.x += ax * dt; rc.v.y += ay * dt; rc.v.z += az * dt;
    rc.p.addScaledVector(rc.v, dt).clampLength(0, .25);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w, h);
    const db = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rays.setSize(db.x, db.y);
    this.lightBuffer.setSize(db.x, db.y);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, (.5 - ORB_Y) * h, w, h);   // put the orb above the scarf, not mid-frame
    this.camera.zoom = this.zoom;              // the view offset keeps the orb where it is
    this.camera.updateProjectionMatrix();
    this.scarf.uniforms.uZoom.value = this.rays.smear.uniforms.uZoom.value = this.zoom;
    this.scarf.setDetail(db.y * this.zoom, this.renderer.capabilities.maxTextureSize, this.renderer);   // a sharper scarf on big screens
    this.px = this.renderer.getPixelRatio() * h / 820 * this.zoom;   // particles grow with the zoom, so it stays as dense
    for (const u of this.allUniforms) u.uPx.value = this.px;
  }

  /**
   * Get everything onto the GPU first, then run. Doing it in the first frames (shaders compiled and images uploaded
   * one by one as they came up) made the first seconds stutter: 4, 16, 36 fps before it settled. So: wait for the
   * scarf images, compile the shaders (in parallel where the browser can: KHR_parallel_shader_compile), then draw two
   * whole frames, standing still, which compiles every pass and uploads every texture before anything moves.
   */
  async start() {
    const { tune } = this.settings;
    this.shell.setMaterial(+tune.shellMaterial, +tune.metalSheet);   // the material in use is the one to compile
    await this.scarf.ready;
    try { await this.renderer.compileAsync(this.scene, this.camera); } catch (e) { console.warn('shader warm-up', e); }
    this.frame(0); this.frame(0);
    const clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => {
      const dt = clock.getDelta();
      this.#setRatio(+this.settings.tune.resolution || this.resolution.update(dt));
      this.frame(Math.min(dt, .05));
    });
  }

  /** Draw at this many pixels per CSS pixel (the Resolution setting, or Auto: see resolution.js). */
  #setRatio(r) {
    if (Math.abs(r - this.renderer.getPixelRatio()) < .01) return;
    this.renderer.setPixelRatio(r);
    this.composer.setPixelRatio(r);
    this.resize();
  }
  stop() { this.renderer.setAnimationLoop(null); }

  /** Advance by dt seconds and draw. */
  frame(dt) {
    const { live, target, tune } = this.settings;
    const t = this.t += dt;
    const ease = rate => 1 - Math.exp(-dt * rate);

    // the values for this frame
    for (const k in live) live[k] += (target[k] - live[k]) * ease(k === 'open' ? 1.6 : 1.3);
    // groups switched off in the panel: their values are drawn as 0 this frame, and put back after
    const offSaved = {};
    for (const g in GROUP_OFF) if (!tune.groupOn[g]) for (const k of GROUP_OFF[g]) { offSaved[k] = live[k]; live[k] = 0; }
    const breath = this.breath.update(dt, live);
    this.boosts.apply(dt, t, live);
    const { pulse, openBoost } = this.boosts;
    const tempo = this.tempo = tempoOf(live.energy);
    /** Everything a part needs to move this frame. */
    const f = { dt, t, live, target, tempo, breath, pulse, openBoost, ease, flow: this.flow };
    this.flow.update(f, tune);
    this.#physics(dt, live, tune);

    // the shell, and how it turns and floats
    const opacity = this.shell.update(f, tune.density);
    this.scarf.uniforms.uShellOpacity.value = opacity;
    this.#turn += dt * live.spin * tempo;
    const drag = this.drag;
    if (!drag.active) {
      // after a throw she keeps spinning, slowing down over a few seconds
      drag.dx += drag.vx * dt; drag.dy += drag.vy * dt;
      const friction = 1 - ease(1.4);
      drag.vx *= friction; drag.vy *= friction;
    }
    // Each turn is about the screen's axes, applied on top of how she's already turned, so dragging left always turns
    // her left and dragging up always tips her up, however she's turned (Euler angles would swap them once she's over).
    // (the screen's axes as seen inside the orb, however the right button has turned it)
    _inv.copy(this.orb.quaternion).invert();
    _q.setFromAxisAngle(_a.copy(_up).applyQuaternion(_inv), drag.dx); drag.q.premultiply(_q);
    _q.setFromAxisAngle(_a.copy(_right).applyQuaternion(_inv), drag.dy); drag.q.premultiply(_q);
    drag.dx = drag.dy = 0;
    // her turn about her own up axis (the twist); the rest is how far she's tipped over
    const twist = _twist.set(0, drag.q.y, 0, drag.q.w);
    if (twist.lengthSq() < 1e-8) twist.set(0, 0, 0, 1); else twist.normalize();
    if (!drag.active) {
      // once she has slowed down enough she comes to rest upright, keeping the way she faces
      drag.q.slerp(twist, ease(1.5 * Math.exp(-Math.hypot(drag.vx, drag.vy) * 1.5)));
    }
    const yaw = 2 * Math.atan2(twist.y, twist.w);
    this.spin.quaternion.copy(drag.q).multiply(_q.setFromAxisAngle(_up, this.#turn));   // her own slow turn, then the drag
    this.core.group.rotation.y = -this.#turn * .6 + yaw;
    this.halo.group.rotation.y = this.#turn * .3 + yaw;
    const rc = this.recoil;
    this.orb.position.set(rc.p.x, .025 * Math.sin(t * .8) + rc.p.y, rc.p.z);
    // the wobble: she leans the way she's thrown, and swings back with the spring
    _q.setFromEuler(_e.set(rc.v.z * .35 - rc.p.z * .6, 0, -rc.v.x * .35 + rc.p.x * .6)); this.spin.quaternion.premultiply(_q);
    this.orb.scale.setScalar(1 + .014 * breath * live.breathSwell + .05 * pulse);                 // the shell swells as she breathes in
    // the whole orb, as turned with the right button
    const view = this.view;
    _q.setFromAxisAngle(_up, view.dx); this.orb.quaternion.premultiply(_q);
    _q.setFromAxisAngle(_right, view.dy); this.orb.quaternion.premultiply(_q);
    view.dx = view.dy = 0;
    this.backdrop.update(this.orb, tune.groupOn.backdrop ? +tune.backdrop : 0);
    this.core.heart.quaternion.copy(this.orb.quaternion).invert().multiply(this.camera.quaternion);   // still facing the camera
    this.barrier.solid = !!+tune.solidPlates;
    this.rays.model = +tune.rayModel;
    this.rays.hemScale = +tune.shellMaterial > .5 ? .15 : 1;
    this.rays.uniforms.uDensity.value = tune.density;
    this.shell.group.scale.setScalar(live.shellSize); this.shell.group.updateMatrix();   // Shell size: the plates only, not the core
    this.barrier.update(this.shell, this.spin);                                // where the plates are, as walls

    // where the shell is, for the sprite layers split at it (see splitAtShell)
    this.orb.updateMatrixWorld(); this.camera.updateMatrixWorld();
    _shellC.setFromMatrixPosition(this.orb.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
    const shellR = this.orb.scale.x * live.shellSize;
    for (const u of this.allUniforms) {
      if (u.uShellC) { u.uShellC.value.copy(_shellC); u.uShellR.value = shellR; }
      u.uTime.value = t; u.uPower.value = live.power; u.uCore.value = live.core * (1 + .14 * breath * live.breathCore);
      u.uEnergy.value = live.energy; u.uSize.value = live.size; u.uHalo.value = live.halo * (1 + .2 * breath * live.breathHalo);
    }

    // the scarf and the glow
    const flick = .96 + .04 * Math.sin(t * 2.1) * Math.sin(t * .73 + 1);
    const su = this.scarf.uniforms;
    su.uLit.value = Math.min(2, live.lit) * flick;
    su.uLightGain.value = 1.1 * live.scarfLight;
    // what lights the scarf, each source as strong as it is in the orb right now (see scarf.js). The core's light
    // flickers with its heart; Scarf shimmer deepens that and the flashes of passing sparks.
    su.uShimmer.value = live.scarfShimmer;
    const heart = 1 + live.scarfShimmer * 1.5 * (.08 * Math.sin(t * 2.1) * Math.sin(t * .73 + 1));
    su.uCoreLight.value = live.core * live.power * (1 + .14 * breath * live.breathScarf) * heart * live.scarfCore * 2.1;
    su.uRayLight.value = live.scarfRays;
    su.uBloomLight.value = live.scarfBloom;
    su.uDotLight.value = live.scarfDots;
    su.uCode.value = tune.scarfMode;
    su.uShowScarf.value = +tune.showScarf && tune.groupOn.scarf ? 1 : 0;
    su.uRelief.value = tune.scarfRelief;
    this.shell.uniforms.uPlateBloom.value = live.plateBloom * 3;
    this.shell.setMaterial(+tune.shellMaterial, +tune.metalSheet);
    for (const k in METAL_UNIFORMS) this.shell.uniforms[METAL_UNIFORMS[k][0]].value = tune[k];
    const hp = this.bloom.materialHighPassFilter;
    hp.uniforms.uPlateGlow.value.set(...(PLATE_GLOW[+tune.shellMaterial] || PLATE_GLOW[0]));
    // Bloom and Plate bloom are separate: the pass runs at the stronger of the two, and the high pass weighs each
    // source by its own share, so Plate bloom still makes the plate faces glow with Bloom at 0. (The plate share is
    // what it was at Bloom 1; how much the plates glow is Plate bloom, already in the sprites' alpha.)
    // The strength follows its target slowly, so boosts and breathing swell the glow calmly instead of jumping.
    const glowS = .45 * Math.pow(Math.max(live.bloom, 0), 1.6) * (1 + .06 * breath * live.breathGlow);   // gentle near 1, lower ceiling
    this.#glowS = this.#glowS < 0 ? glowS : this.#glowS + (glowS - this.#glowS) * ease(1.5);
    const plateS = live.plateBloom > 0 ? .45 : 0;
    const S = Math.max(this.#glowS, plateS, 1e-4);
    hp.uniforms.uGlowK.value = this.#glowS / S; hp.uniforms.uPlateK.value = plateS / S;
    // electric interference: while the arcs burn, the glow and the core's light stutter
    const zap = Math.min(2, this.arcs.zap) * live.flicker;
    const stutter = zap > 0 ? 1 + zap * (Math.random() - .3) * .5 : 1;
    this.bloom.strength = S * stutter;
    su.uLit.value *= 1 + (stutter - 1) * .6;
    su.uCoreLight.value *= stutter;
    su.uBloomK.value = this.bloom.strength;

    this.sparks.update(f);
    this.swirls.update(f);
    this.ribbons.update(f);
    this.flowDust.update(f);
    this.hits.update(f, tune);
    this.arcs.update(f, tune);
    this.rays.update(f);

    this.rays.render(this.renderer, this.scene, this.camera, this.orb);
    this.lightBuffer.render(this.renderer, this.scene, this.camera, this.lightLayers, this.px, live.size);
    this.composer.render();
    this.boosts.restore(live);
    Object.assign(live, offSaved);
  }
}
