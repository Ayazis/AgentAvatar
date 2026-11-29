// The mechanism inside the shell: the solid parts from the armillary artwork, with a brachytherapy twist.
//
//   - a planetary gear set around the core: a copper sun, three brass planets and a copper ring gear, meshing
//   - the tandem: the main axle through the core, square to the gears, with collars and a lens pod at each end, and two
//     more axles at an angle (the armillary's shafts)
//   - two armillary bands, each turning about its own axle like a gimbal (a ring applicator around its tandem)
//   - seed strands: thin cyan catheters curving round the core, each threaded with titanium seed capsules, and a hot
//     stepping source that moves from seed to seed, dwells, steps on and retracts, like an afterloader
//
// "Semi-solid": the metal is shaded like the plates' sheet metal and lit by the core from inside, but drawn with a
// screen-door share of its pixels (Presence), so the particles still read through it. It writes depth, so particles
// behind a gear are hidden by it, and the shell's backing hides the mechanism in turn.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { commonUniforms, ADDITIVE, mulberry32 } from '../sprites.js';

const V3 = THREE.Vector3;
const TINT = { copper: [.98, .5, .3], brass: [.95, .7, .36], bronze: [.62, .46, .32], steel: [.74, .77, .82], titanium: [.82, .85, .9] };

const METAL_VERT = `
  attribute float aStrand, aU;
  uniform float uDist;
  varying vec3 vN, vV, vL; varying float vNear, vStrand, vU; varying vec2 vUv;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vN = normalize(normalMatrix * normal);
    vV = mv.xyz; vL = position; vUv = uv;
    vStrand = aStrand; vU = aU;
    vNear = clamp(.5 - (-mv.z - uDist) * .55, 0., 1.);
    gl_Position = projectionMatrix * mv;
  }`;

// The studio the plates mirror (see shell.js SHEET_FRAG), plus a warm point light at the core, which is inside.
// SEED: the seed capsules, which warm up while the source dwells next to them.
const METAL_FRAG = `
  uniform float uTime, uPower, uCore, uGain, uLightMul, uOpacity, uShine, uSeedGlow, uAlive;
  uniform vec3 uTint, uCoreV; uniform vec4 uSrcU;
  varying vec3 vN, vV, vL; varying float vNear, vStrand, vU; varying vec2 vUv;
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main(){
    // screen door: Presence keeps that share of the pixels (a fixed, even pattern, so it doesn't crawl)
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (ign > uOpacity) discard;
    vec3 v = normalize(-vV);
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    float f = dot(n, v), fres = pow(1. - abs(f), 2.2);
    vec3 r = reflect(-v, n);
    vec3 env = mix(vec3(.02), vec3(.3), smoothstep(-.5, .9, r.y));
    env += vec3(1.6) * pow(max(0., 1. - abs(r.y - .38) * 2.8), 4.);
    env += vec3(.8) * pow(max(0., 1. - abs(r.x + .42) * 2.2), 4.) * smoothstep(-.5, .2, r.y);
    float spec = pow(max(0., dot(r, normalize(vec3(.35, .6, .72)))), 50.) * 2.5;
    vec3 F = uTint + (1. - uTint) * pow(1. - abs(f), 5.);
    float grain = .85 + .3 * h3(floor(vL * 400.));
    vec3 col = (env * F * grain + uTint * spec) * .5 * uShine;
    // the core lights the parts from inside: warm, falling off with distance, wrapping a little round the edges
    vec3 toCore = uCoreV - vV; float d = length(toCore);
    float wrap = max(0., (dot(n, toCore / d) + .35) / 1.35);
    float heat = uCore / (1. + d * d * 7.);
    col += uTint * vec3(1., .42, .12) * wrap * heat * 1.6;
    col += vec3(1., .38, .1) * fres * heat * .35;
    #ifdef SEED
    float s = vStrand < .5 ? uSrcU.x : vStrand < 1.5 ? uSrcU.y : vStrand < 2.5 ? uSrcU.z : uSrcU.w;
    float near = exp(-pow((vU - s) * 26., 2.)) * uAlive;
    col += vec3(1.3, .6, .2) * near * uSeedGlow * 1.2 + vec3(.25, .6, .8) * .05 * uSeedGlow;
    #endif
    col *= gl_FrontFacing ? 1. : .4;
    float k = uGain * uPower * mix(.4, 1., vNear) * uLightMul;
    gl_FragColor = vec4(col * k, .06 * dot(col, vec3(.3, .59, .11)) * k);
  }`;

// Glowing parts (lens faces, catheters): additive light, like the particles.
const GLOW_VERT = `
  uniform float uDist;
  varying vec2 vUv; varying float vNear; varying float vFres;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vec3 n = normalize(normalMatrix * normal);
    vFres = pow(1. - abs(dot(n, normalize(-mv.xyz))), 1.5);
    vUv = uv; vNear = clamp(.5 - (-mv.z - uDist) * .55, 0., 1.);
    gl_Position = projectionMatrix * mv;
  }`;
const LENS_FRAG = `
  uniform float uTime, uPower, uCore, uGain, uLightMul, uSeedGlow, uPhase; uniform vec3 uColor;
  varying vec2 vUv; varying float vNear;
  void main(){
    float r = length(vUv * 2. - 1.);
    float glow = exp(-r * r * 5.) * 1.2 + exp(-r * r * 60.) * 2.;
    float flick = .85 + .15 * sin(uTime * 3.1 + uPhase) * sin(uTime * 1.7 + uPhase * 2.);
    vec3 col = uColor * glow * flick * uSeedGlow * uGain * uPower * mix(.4, 1., vNear) * (.4 + .6 * min(uCore, 2.)) * .45;
    gl_FragColor = vec4(col * uLightMul * smoothstep(1., .8, r), 0.);
  }`;
const CATHETER_FRAG = `
  uniform float uTime, uPower, uGain, uLightMul, uSeedGlow, uSrc, uAlive, uOpacity;
  varying vec2 vUv; varying float vNear; varying float vFres;
  void main(){
    float run = exp(-pow((vUv.x - uSrc) * 18., 2.)) * uAlive;   // the source passing through lights the tube
    float flow = .75 + .25 * pow(.5 + .5 * sin(vUv.x * 60. - uTime * 2.), 6.);
    vec3 col = vec3(.18, .75, 1.1) * (.12 + .5 * vFres) * flow + vec3(1.4, .7, .25) * run * .5;
    col *= uSeedGlow * uGain * uPower * mix(.35, 1., vNear) * (.5 + .5 * uOpacity);
    gl_FragColor = vec4(col * uLightMul, 0.);
  }`;
// The stepping source: one hot point per catheter.
const SOURCE_VERT = `
  attribute float aBright;
  uniform float uPx, uSize, uDist, uPower, uGain, uSeedGlow;
  varying vec3 vCol; varying float vHot;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = 10. * uSize * uPx * (uDist / -mv.z) * (.4 + .6 * aBright);
    vCol = vec3(2.2, 1.25, .55) * aBright * uSeedGlow * uGain * uPower * .9;
    vHot = 1.;
    if (aBright <= .001) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const SOURCE_FRAG = `
  uniform float uLightMul;
  varying vec3 vCol; varying float vHot;
  void main(){
    vec2 c = gl_PointCoord * 2. - 1.; float d = dot(c, c);
    if (d > 1.) discard;
    float a = exp(-d * 6.) * (1. - d) + exp(-d * 50.) * 1.5;
    gl_FragColor = vec4(vCol * a * uLightMul, .3 * a * uLightMul);
  }`;

// ---------------------------------------------------------------- geometry

const circlePath = (r, cx = 0, cy = 0) => {
  const p = new THREE.Path();
  p.absarc(cx, cy, r, 0, Math.PI * 2, true);
  return p;
};

/** The outline of a toothed rim: Z teeth, roots at rRoot, tips at rTip (tips inward for a ring gear). */
function toothRing(Z, rRoot, rTip) {
  const pts = [], step = Math.PI * 2 / Z, wr = step * .56, wt = step * .28;
  for (let k = 0; k < Z; k++) {
    const a = k * step;
    for (const [r, da] of [[rRoot, -wr / 2], [rTip, -wt / 2], [rTip, wt / 2], [rRoot, wr / 2]])
      pts.push(new THREE.Vector2(Math.cos(a + da) * r, Math.sin(a + da) * r));
  }
  return pts;
}

const EXTRUDE = depth => ({ depth, bevelEnabled: true, bevelThickness: .003, bevelSize: .0025, bevelSegments: 1, curveSegments: 20 });
function extrude(shape, depth) {
  const g = new THREE.ExtrudeGeometry(shape, EXTRUDE(depth));
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A spur gear: Z teeth of module m, a bore, and `holes` round windows between hub and rim. */
function spurGear(Z, m, depth, holes, bore) {
  const R = m * Z / 2, shape = new THREE.Shape(toothRing(Z, R - 1.25 * m, R + m));
  shape.holes.push(circlePath(bore));
  const hr = (R - 1.25 * m - bore) * .32, hc = bore + (R - 1.25 * m - bore) * .5;
  for (let i = 0; i < holes; i++) { const a = (i + .5) / holes * Math.PI * 2; shape.holes.push(circlePath(hr, Math.cos(a) * hc, Math.sin(a) * hc)); }
  return extrude(shape, depth);
}

/** A ring gear: teeth on the inside, a plain rim outside. */
function ringGear(Z, m, depth) {
  const R = m * Z / 2, shape = new THREE.Shape();
  shape.absarc(0, 0, R + 2.4 * m, 0, Math.PI * 2, false);
  const hole = new THREE.Path(toothRing(Z, R + 1.25 * m, R - m));
  shape.holes.push(hole);
  return extrude(shape, depth);
}

/** A capsule along y from y0 to y1 (CapsuleGeometry is centred, its length the straight part). */
function rod(r, y0, y1, seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
}

/** The lens pod at the end of an axle: a turned brass body, its lens facing out along +y. */
function podGeometry() {
  const prof = [[0, 0], [.018, 0], [.03, .012], [.036, .03], [.036, .058], [.03, .066], [.026, .066], [.026, .07], [0, .07]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(prof, 20);
}

// ---------------------------------------------------------------- the mechanism

const SUN = 18, PLANET = 12, RING = SUN + 2 * PLANET, MOD = .02, GEAR_DEPTH = .03;
const STRANDS = 4, SEEDS = 7;

export class Mechanism {
  constructor() {
    const u = this.uniforms = commonUniforms();
    Object.assign(u, { uOpacity: { value: 1 }, uShine: { value: 1 }, uSeedGlow: { value: 1 }, uAlive: { value: 1 },
      uCoreV: { value: new V3() }, uSrcU: { value: new THREE.Vector4() } });
    const metal = (tint, defines = {}) => new THREE.ShaderMaterial({
      uniforms: { ...u, uTint: { value: new V3(...TINT[tint]) } }, vertexShader: METAL_VERT, fragmentShader: METAL_FRAG, defines,
      side: THREE.DoubleSide, blending: THREE.NoBlending, depthTest: true, depthWrite: true, transparent: false });
    const mat = {};
    for (const k in TINT) mat[k] = metal(k);
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

    this.group = new THREE.Group();               // the mechanism's own lean inside the shell
    this.group.rotation.set(-.55, .35, .2);

    // the gears, square to the main axle (local z)
    const gears = this.gears = new THREE.Group();
    this.sun = mesh(spurGear(SUN, MOD, GEAR_DEPTH, 5, .03), mat.copper);
    this.ring = mesh(ringGear(RING, MOD, GEAR_DEPTH * .8), mat.copper);
    gears.add(this.sun, this.ring);
    const planetGeo = spurGear(PLANET, MOD, GEAR_DEPTH, 4, .016), pinGeo = rod(.012, -.04, .04, 8).rotateX(Math.PI / 2);
    const carrierR = MOD * (SUN + PLANET) / 2;
    this.planets = [0, 1, 2].map(i => {
      const phi = i / 3 * Math.PI * 2, p = mesh(planetGeo, mat.brass), pin = mesh(pinGeo, mat.steel);
      p.position.set(Math.cos(phi) * carrierR, Math.sin(phi) * carrierR, 0);
      pin.position.copy(p.position);
      gears.add(p, pin);
      // the turn that meshes it with the sun at rest (tooth against gap at the contact point)
      p.userData.offset = phi + Math.PI - (Math.PI * 2 / PLANET) * (.5 - phi * SUN / (Math.PI * 2));
      return p;
    });
    // the ring's turn that meshes with the first planet: its tooth sits in the planet's gap
    const p0 = this.planets[0].userData.offset, uP = ((0 - p0) * PLANET / (Math.PI * 2)) % 1;
    this.ringOffset = -(uP + .5) * (Math.PI * 2 / RING);
    // a carrier behind the planets, holding their pins
    const carrier = new THREE.Shape();
    carrier.absarc(0, 0, .05, 0, Math.PI * 2, false);
    carrier.holes.push(circlePath(.022));
    const spokes = [0, 1, 2].map(i => new THREE.BoxGeometry(carrierR, .026, .01).translate(carrierR / 2, 0, 0).rotateZ(i / 3 * Math.PI * 2).toNonIndexed());
    const carrierGeo = mergeGeometries([extrude(carrier, .012), ...spokes]);
    const carrierMesh = mesh(carrierGeo, mat.bronze);
    carrierMesh.position.z = -.032;
    gears.add(carrierMesh);
    this.group.add(gears);

    // the axles: the tandem along z through the core, two more at an angle; collars and a lens pod at each end
    this.axles = [];
    const lenses = this.lenses = [];
    const axleDirs = [new V3(0, 0, 1), new V3(.85, .2, .5).normalize(), new V3(-.55, .75, .35).normalize()];
    axleDirs.forEach((dir, i) => {
      const a = new THREE.Group();
      a.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
      const L = i ? .42 : .81;                   // the tandem reaches past the bands; the others stay inside the strands
      a.add(mesh(rod(i ? .011 : .015, -L, L), mat.steel));
      for (const y of i ? [-.2, .2] : [-.12, .12, -.5, .5]) {
        const c = mesh(rod(i ? .022 : .028, y - .012, y + .012, 16), mat.brass);
        a.add(c);
      }
      for (const s of [1, -1]) {
        const pod = mesh(podGeometry(), mat.brass);
        pod.position.y = s * L; if (s < 0) pod.rotation.x = Math.PI;
        a.add(pod);
        const cyan = i === 1 && s > 0;           // one cyan lens, as in the artwork
        const lens = mesh(new THREE.CircleGeometry(.03, 20), new THREE.ShaderMaterial({
          uniforms: { ...u, uColor: { value: new V3(...(cyan ? [.35, 1.1, 1.6] : [1.6, .75, .25])) }, uPhase: { value: i * 2.1 + s } },
          vertexShader: GLOW_VERT, fragmentShader: LENS_FRAG, ...ADDITIVE, depthTest: true, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
        lens.rotation.x = -Math.PI / 2; lens.position.y = .0705;
        pod.add(lens); lenses.push(lens);
      }
      this.group.add(a);
      this.axles.push(a);
    });

    // the armillary bands: nested, both turning about the tandem like a gimbal, each its own way
    this.bands = [[0, .72, .045, 'bronze'], [0, .78, .035, 'steel']].map(([ax, r, h, tint]) => {
      const g = new THREE.CylinderGeometry(r, r, h, 120, 1, true).rotateZ(Math.PI / 2);   // axis across the axle
      const inner = new THREE.CylinderGeometry(r - .012, r - .012, h, 120, 1, true).rotateZ(Math.PI / 2);
      const band = new THREE.Group();
      band.add(mesh(g, mat[tint]), mesh(inner, mat[tint]));
      // bearings where the band meets its axle
      for (const s of [1, -1]) { const b = mesh(rod(.024, -.018, .018, 14), mat.brass); b.position.y = s * (r - .006); band.add(b); }
      this.axles[ax].add(band);
      return band;
    });

    // the seed strands: catheters curving round the core between the gears and the bands, each with its seeds
    const rnd = mulberry32(23);
    this.strands = [];
    const seedGeos = [], seedAt = [];
    for (let s = 0; s < STRANDS; s++) {
      const n = new V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      const e1 = new V3().crossVectors(n, Math.abs(n.y) < .9 ? new V3(0, 1, 0) : new V3(1, 0, 0)).normalize(), e2 = new V3().crossVectors(n, e1);
      const r0 = .57 + .06 * s / STRANDS, a0 = rnd() * Math.PI * 2, span = 2.2 + rnd() * .9, wob = rnd() * 6;
      const pts = [];
      for (let k = 0; k <= 48; k++) {
        const t = k / 48, a = a0 + span * t, r = r0 + .025 * Math.sin(t * 7 + wob);
        pts.push(new V3().addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r).addScaledVector(n, .05 * Math.sin(t * 3.1 + wob)));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeU = { ...u, uSrc: { value: -1 } };
      const tube = mesh(new THREE.TubeGeometry(curve, 160, .006, 6, false), new THREE.ShaderMaterial({
        uniforms: tubeU, vertexShader: GLOW_VERT, fragmentShader: CATHETER_FRAG, ...ADDITIVE, depthTest: true, depthWrite: false, transparent: true }));
      this.group.add(tube);
      // seeds sit at the dwell positions, a little apart, like a strand with spacers
      const dwell = [];
      for (let j = 0; j < SEEDS; j++) {
        const t = .12 + .76 * j / (SEEDS - 1); dwell.push(t);
        const g = new THREE.CapsuleGeometry(.0105, .036, 3, 10);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), curve.getTangentAt(t)));
        g.translate(...curve.getPointAt(t).toArray());
        const cnt = g.attributes.position.count;
        g.setAttribute('aStrand', new THREE.Float32BufferAttribute(new Float32Array(cnt).fill(s), 1));
        g.setAttribute('aU', new THREE.Float32BufferAttribute(new Float32Array(cnt).fill(t), 1));
        seedGeos.push(g);
      }
      this.strands.push({ curve, tube: tubeU, dwell, rate: .55 + .3 * rnd(), phase: rnd() * SEEDS });
    }
    const seedMat = metal('titanium', { SEED: 1 });
    this.seeds = mesh(mergeGeometries(seedGeos), seedMat);
    this.group.add(this.seeds);

    // the stepping sources
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(STRANDS * 3), 3));
    sg.setAttribute('aBright', new THREE.Float32BufferAttribute(new Float32Array(STRANDS), 1));
    this.sources = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SOURCE_VERT, fragmentShader: SOURCE_FRAG,
      ...ADDITIVE, depthTest: true, depthWrite: false, transparent: true }));
    this.sources.frustumCulled = false;
    this.group.add(this.sources);

    this.sunAngle = 0; this.bandAngle = 0; this.step = 0;
  }

  get object() { return this.group; }

  /**
   * Turn the gears and bands, step the sources, and set the look. Takes the frame (see Orb.frame) and where the core
   * is in view space (it lights the parts from inside).
   */
  update({ dt, live, tempo }, coreView, alive) {
    const u = this.uniforms;
    const presence = Math.max(0, Math.min(1, live.mech));
    this.group.visible = presence > .005;
    u.uOpacity.value = presence;
    u.uSeedGlow.value = live.seedGlow;
    u.uShine.value = 1;
    u.uAlive.value = alive;
    u.uCoreV.value.copy(coreView);
    const speed = live.mechSpeed * tempo;

    // the gears: the sun drives, the carrier holds still, the planets and the ring follow
    this.sunAngle += dt * .45 * speed;
    this.sun.rotation.z = this.sunAngle;
    for (const p of this.planets) p.rotation.z = p.userData.offset - this.sunAngle * SUN / PLANET;
    this.ring.rotation.z = this.ringOffset - this.sunAngle * SUN / RING;
    // the bands swing about their axles, slowly and each its own way
    this.bandAngle += dt * .16 * speed;
    this.bands[0].rotation.y = this.bandAngle;
    this.bands[1].rotation.y = -this.bandAngle * 1.37 + 1;

    // the sources: dwell at each seed, step quickly to the next, and retract at the end of the strand
    this.step += dt * speed * alive;
    const pos = this.sources.geometry.attributes.position, bright = this.sources.geometry.attributes.aBright;
    const src = [-1, -1, -1, -1];
    this.strands.forEach((s, i) => {
      const ph = (this.step * s.rate + s.phase) % (SEEDS + 1);   // one extra beat out of the strand, retracted
      const k = Math.floor(ph), fr = ph - k;
      let b = 0, t = -1;
      if (k < SEEDS) {
        const move = k < SEEDS - 1 ? THREE.MathUtils.smoothstep(fr, .72, 1) : 0;
        t = s.dwell[k] + (k < SEEDS - 1 ? (s.dwell[k + 1] - s.dwell[k]) * move : 0);
        b = Math.min(1, ph * 3, (SEEDS - ph) * 3) * alive;   // fades in at the first seed, out after the last
      }
      src[i] = t;
      s.tube.uSrc.value = t;
      bright.setX(i, b);
      if (t >= 0) pos.setXYZ(i, ...s.curve.getPointAt(t).toArray());
    });
    u.uSrcU.value.set(...src);
    pos.needsUpdate = bright.needsUpdate = true;
  }
}
