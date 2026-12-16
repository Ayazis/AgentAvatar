// Rosie: the avatar, and the API to use her in a page.
//
//   const rosie = await Rosie.create(canvas);
//   rosie.setState('working');          // 'off' | 'idle' | 'working'
//   rosie.tap(); rosie.burst();         // greet her; a burst
//   rosie.pause(); rosie.resume(); rosie.destroy();
//
// Each frame runs in a fixed order, each part only updating itself:
//   brain (the frame: every value after the glide and the drivers) -> the world (the turn and drag, the air, the
//   shell, the wisps' heads, the swirls' paths) -> the particle simulation -> the drawing (stage.js).
import * as THREE from 'three';
import { Settings } from './brain/settings.js';
import { Brain } from './brain/brain.js';
import { STATES } from './brain/schema.js';
import { Shell } from './world/shell.js';
import { Air } from './world/air.js';
import { Paths } from './world/paths.js';
import { Sim } from './world/sim.js';
import { Stage } from './render/stage.js';
import { Plates } from './render/plates.js';
import { Denim } from './render/denim.js';
import { Core } from './render/core.js';
import { Particles } from './render/particles.js';
import { Wisps } from './render/wisps.js';
import { WispHits, Arcs } from './render/arcs.js';
import { Backdrop } from './render/backdrop.js';
import { Resolution, Tier } from './render/quality.js';

const _q = new THREE.Quaternion(), _twist = new THREE.Quaternion(), _inv = new THREE.Quaternion(), _a = new THREE.Vector3(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
/** The woven denim's size against the stage (its shell is about 1.2 across, Rosie's 1). */
const DENIM_SCALE = .85;
const _core = new THREE.Vector3();
const REBUILD = ['count', 'shape', 'shapeSize', 'gap', 'density', 'petalLayout'];

export class Rosie {
  /**
   * Make Rosie in a canvas and start her. Waits until her shaders are compiled, so the first seconds run smoothly.
   * @param canvas   the canvas to draw into; she follows its size
   * @param options  { settings: a Settings (default: saved in this browser), random: for repeatable runs, autostart }
   */
  static async create(canvas, options = {}) {
    const r = new Rosie(canvas, options);
    await r.#warm();
    if (options.autostart !== false) r.resume();
    return r;
  }

  /** The view zoom (1: the whole stage). */
  get zoom() { return this.stage.zoom; }
  /** The drag (input.js): dx, dy turns since the last frame, vx, vy the spin after a throw, q how she is turned. */
  drag = { dx: 0, dy: 0, vx: 0, vy: 0, active: false, q: new THREE.Quaternion() };
  /** The right-drag: turns the whole orb, which stays where it is put. */
  view = { dx: 0, dy: 0 };

  #turn = 0; #running = false; #clock = new THREE.Clock(false); #shellKey = '';
  #recoil = { p: new THREE.Vector3(), v: new THREE.Vector3() };

  constructor(canvas, { settings, random } = {}) {
    this.canvas = canvas;
    this.settings = settings || new Settings();
    this.brain = new Brain(this.settings, { random });
    this.stage = new Stage(canvas);
    this.renderer = this.stage.renderer;
    this.resolution = new Resolution();
    this.tier = new Tier();
    this.stage.setPixelRatio(this.resolution.ratio);

    // the world
    this.shell = new Shell();
    this.air = new Air();
    this.paths = new Paths();
    this.sim = new Sim(this.renderer, this.shell, this.air, this.paths);
    this.stage.attach(this.shell);

    // the drawing: orb (floats, swells, the right-drag) > spin (her turn, the drag, the wobble) > shell > plates
    this.orb = new THREE.Group();
    this.spin = new THREE.Group();
    this.orb.add(this.spin);
    this.spin.add(this.shell.group);
    const G = this.stage.G;
    this.plates = new Plates(this.shell, G);
    this.shell.group.add(this.plates.group);
    // the woven denim and the silk flower (render/denim.js) replace the particle plates; the shell stays, as the walls
    this.plates.group.visible = false;
    this.denim = new Denim(this.plates.viewMaterial, new URL('assets/rosie-indigo-twill.jpg', document.baseURI).href);
    this.denim.snap(this.settings.state);
    this.denimTurn = new THREE.Group();
    this.denimTurn.add(this.denim.group);
    this.denim.group.scale.setScalar(DENIM_SCALE);
    this.core = new Core(G);
    this.particles = new Particles(this.sim, this.shell, this.paths, G);
    this.wispHits = new WispHits(this.shell, this.particles.uniforms);
    this.wisps = new Wisps(this.shell, this.air, this.wispHits, G);
    this.arcs = new Arcs(this.wispHits, G);
    this.orb.add(...this.core.objects, this.particles.group, this.wisps.object, this.wispHits.object, ...this.arcs.objects);
    this.backdrop = new Backdrop(G);
    this.orb.add(this.denimTurn);
    this.stage.scene.add(this.backdrop.object, this.orb, ...this.denim.lights);

    this.#rebuildShell();
    this.#off = this.settings.onChange(what => { if (REBUILD.includes(what) || what === 'all' || what === 'group:shell') this.#rebuildShell(); });
    this.#resizeObserver = new ResizeObserver(() => this.stage.resize());
    this.#resizeObserver.observe(canvas);
    this.stage.resize();
  }
  #off; #resizeObserver;

  // ---------------------------------------------------------------- the API
  /** 'off' | 'idle' | 'working': every value glides to that state's preset. */
  setState(s) { if (!STATES.includes(s)) throw new Error(`Rosie: no state ${s}`); this.settings.setState(s); }
  get state() { return this.settings.state; }
  /** Greet her: a slow swell and a soft shockwave through everything. */
  tap() { this.brain.greet(); }
  /** A burst: everything flares at once, and a shockwave runs out through the air and the plates. */
  burst() { this.brain.burst(); }
  pause() { this.#running = false; this.renderer.setAnimationLoop(null); this.#clock.stop(); }
  resume() {
    if (this.#running) return;
    this.#running = true; this.#clock.start();
    this.renderer.setAnimationLoop(() => {
      const dt = this.#clock.getDelta();
      if (!+this.settings.build.resolution) this.stage.setPixelRatio(this.resolution.update(dt));
      else this.stage.setPixelRatio(+this.settings.build.resolution);
      this.frame(Math.min(dt, .05));
    });
  }
  /** Stop and free everything on the GPU. The canvas stays. */
  destroy() {
    this.pause();
    this.#off?.(); this.#resizeObserver.disconnect();
    this.sim.dispose();
    this.stage.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.stage.composer.dispose?.();
    this.renderer.dispose();
  }
  /** Zoom the view about the orb (> 1 in). */
  setZoom(z) { this.stage.zoom = z; this.stage.resize(); }

  // ---------------------------------------------------------------- the frame
  #rebuildShell() {
    const b = this.settings.build, on = this.settings.groupOn.shell !== false;
    const key = JSON.stringify([on, ...REBUILD.map(k => b[k])]);
    if (key === this.#shellKey) return;
    this.#shellKey = key;
    this.shell.build(on ? b : { ...b, count: 0 });
  }

  async #warm() {
    const F = this.brain.update(0);
    this.#world(F); this.#draw(F);
    try { await this.renderer.compileAsync(this.stage.scene, this.stage.camera); } catch (e) { console.warn('shader warm-up', e); }
    this.frame(0); this.frame(0);
  }

  /** Advance by dt seconds and draw (also for capture and tests: the animation can be stepped by hand). */
  frame(dt) {
    const F = this.brain.update(dt);
    this.#world(F);
    this.#draw(F);
    return F;
  }

  #world(F) {
    const { dt, v, b, t, tempo, mod } = F;
    this.stage.orbY = +b.orbY;
    if (Math.abs(this.stage.camera.view?.offsetY - (.5 - b.orbY) * (this.canvas.clientHeight || 1)) > .5) this.stage.resize();
    // her turn, the drag and the throw: each about the screen's axes, on top of how she is already turned
    this.#turn += dt * v.spin * tempo;
    const drag = this.drag, ease = k => 1 - Math.exp(-dt * k);
    if (!drag.active) { drag.dx += drag.vx * dt; drag.dy += drag.vy * dt; const f = 1 - ease(1.4); drag.vx *= f; drag.vy *= f; }
    _inv.copy(this.orb.quaternion).invert();
    _q.setFromAxisAngle(_a.copy(UP).applyQuaternion(_inv), drag.dx); drag.q.premultiply(_q);
    _q.setFromAxisAngle(_a.copy(RIGHT).applyQuaternion(_inv), drag.dy); drag.q.premultiply(_q);
    drag.dx = drag.dy = 0;
    const twist = _twist.set(0, drag.q.y, 0, drag.q.w);
    if (twist.lengthSq() < 1e-8) twist.set(0, 0, 0, 1); else twist.normalize();
    if (!drag.active) drag.q.slerp(twist, ease(1.5 * Math.exp(-Math.hypot(drag.vx, drag.vy) * 1.5)));   // comes to rest upright
    const yaw = 2 * Math.atan2(twist.y, twist.w);
    this.spin.quaternion.copy(drag.q).multiply(_q.setFromAxisAngle(UP, this.#turn));
    this.core.group.rotation.y = -this.#turn * .6 + yaw;

    // the air, then the recoil: shockwaves jolt her, the flow's exhaust pushes her, a spring brings her back
    this.air.update(F);
    const rc = this.#recoil;
    for (const a of F.shocks) { const s = .5 * a * v.recoil; rc.v.x += (Math.random() - .5) * s; rc.v.y += (Math.random() - .3) * s; rc.v.z += (Math.random() - .5) * s; }
    const A = this.air, thrust = A.mode === 0 ? 0 : A.strength * .04 * v.recoil * (A.mode === 1 ? .3 : 1);
    rc.v.x += (-18 * rc.p.x - 3.2 * rc.v.x - A.ax * thrust) * dt; rc.v.y += (-18 * rc.p.y - 3.2 * rc.v.y - A.ay * thrust) * dt; rc.v.z += (-18 * rc.p.z - 3.2 * rc.v.z - A.az * thrust) * dt;
    rc.p.addScaledVector(rc.v, dt).clampLength(0, .25);
    this.orb.position.set(rc.p.x, .025 * Math.sin(t * .8) + rc.p.y, rc.p.z);
    _q.setFromEuler(_e.set(rc.v.z * .35 - rc.p.z * .6, 0, -rc.v.x * .35 + rc.p.x * .6)); this.spin.quaternion.premultiply(_q);
    this.orb.scale.setScalar(mod.scale);
    _q.setFromAxisAngle(UP, this.view.dx); this.orb.quaternion.premultiply(_q);
    _q.setFromAxisAngle(RIGHT, this.view.dy); this.orb.quaternion.premultiply(_q);
    this.view.dx = this.view.dy = 0;

    // the shell, the swirls' paths, the wisps' heads, then the simulation
    this.shell.update(F, this.spin, this.air.waves);
    const counts = this.paths.update(F);
    const high = this.tier.update(b.quality, this.resolution, this.resolution.fps);
    const lo = high ? 1 : .5;
    this.counts = {
      ribbons: counts.ribbons.map(n => Math.ceil(n * lo)), dust: Math.round(counts.dust * lo),
      spark: high ? 1100 : 700,
    };
    this.wispHits.update(F);
    this.wisps.update(F);
    this.arcs.update(F);
    this.sim.step(F, this.counts);
    this.stage.rays.model = high ? 1 : 0;
  }

  #draw(F) {
    const { v, b, dt } = F, g = this.stage.G;
    g.uTime.value = F.t; g.uEClock.value += dt * v.energy;
    g.uPower.value = v.power; g.uCore.value = v.core; g.uEnergy.value = v.energy; g.uSize.value = v.size;
    g.uOpacity.value = Math.min(1, Math.max(0, v.shellOpacity));
    this.backdrop.update(this.orb, F.groupOn.backdrop === false ? 0 : +b.backdrop);
    this.core.heart.quaternion.copy(this.orb.quaternion).invert().multiply(this.stage.camera.quaternion);
    this.plates.update(F);
    this.denimTurn.quaternion.copy(this.drag.q);       // turns with the drag, not her slow turn: the knot stays behind
    this.denim.update(dt, this.settings.state, Math.min(1.2, v.power / 1.6));   // tuned at Idle's brightness
    this.orb.updateMatrixWorld(); this.stage.camera.updateMatrixWorld();
    this.denim.prepare(this.renderer, this.stage.scene, this.stage.camera, this.orb.getWorldPosition(_core), DENIM_SCALE * this.orb.scale.x);
    this.core.update(F, this.stage.coreDepth ?? this.stage.camera.position.z);
    this.particles.update(F);
    this.stage.render(F, this.orb, this.arcs.zap);
  }
}
