// Core rays in 3D: real light shafts, marched through haze (see docs/plans/volumetric-rays.md).
//
// Two passes, every frame:
//  1. The visibility map: for every direction out of the core, how much of its light gets past the plates, and how
//     far out it is stopped. Like a shadow map for a point light: an octahedral map of directions, where each texel
//     follows its direction out of the core, through the unit sphere in every plate's own rest frame, and asks the
//     plate's margin there (the same test the barrier uses). So the shadows follow the real plates: their count,
//     shape, size, tilt, opening and turn. Plates on every side block, the back ones too.
//  2. The march: for each pixel (at half resolution), the camera ray through the haze around the orb. At each step
//     the core's light reaches the haze unless a plate is between them (read from the map), falls off with the
//     square of the distance, and scatters a little forward towards the camera. The haze thins out away from the
//     shell (Length sets how far it reaches) and stops above the scarf. Where the camera ray crosses a plate, the
//     haze behind it is hidden as much as the shell is solid.
// The result: side gaps give long shafts, a gap facing the camera a short bright burst, gaps facing away dim
// shafts behind the orb, and the plates cast dark wedges into the haze on every side.
import * as THREE from 'three';
import { BARRIER_GLSL } from './barrier.js';
import { MAX_PLATES } from './plates.js';

const MAP_SIZE = 384;
const FULLSCREEN_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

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

// rgb: the share of the core's light that gets out in this direction (tinted blue where see-through plates let some
// through); a: how far out from the core it is stopped (1 where nothing stops it)
const VIS_FRAG = `
  varying vec2 vUv;
  ${BARRIER_GLSL}
  uniform float uPlateCos[MAX_PLATES];   // skip plates whose centre is farther than this from the direction
  uniform float uOpacity, uSoft;
  ${OCT_GLSL}
  void main(){
    vec3 u = octDecode(vUv);
    vec3 T = vec3(1.); float hit = 1., best = 0.;
    for (int i = 0; i < MAX_PLATES; i++) {
      if (i >= uPlateCount) break;
      mat4 M = plateIn(i);
      vec3 a = M[3].xyz, d = mat3(M) * u;            // the core and the direction, in the plate's rest frame
      float b = dot(a, d), c = dot(a, a) - 1., disc = b * b - c;
      if (disc < 0.) continue;
      float t = -b + sqrt(disc);                      // where the light leaves the plate's sphere
      if (t <= 0.) continue;
      vec3 s = a + d * t;
      if (dot(s, plateC(i)) < uPlateCos[i]) continue;
      // Shadow softness: the core is a glowing ball, not a point, so a plate's shadow edge blurs (a penumbra)
      float cov = smoothstep(-.004 - .05 * uSoft, .03 + .12 * uSoft, plateMargin(s, i));
      if (cov <= 0.) continue;
      T *= 1. - cov * mix(vec3(.72, .62, .45), vec3(1.), uOpacity);
      if (cov > best) { best = cov; hit = t; }
    }
    gl_FragColor = vec4(T, hit);
  }`;

const MARCH_FRAG = `
  varying vec2 vUv;
  uniform sampler2D tVis;
  uniform sampler2D tOcc;            // the front plates as the camera sees them (the rays' core mask, see rays.js)
  uniform mat4 uClipToOrb;           // clip space -> the orb's frame
  uniform vec3 uCamOrb;              // the camera, in the orb's frame
  uniform float uGain, uLen, uOpacity, uFloor, uG, uS, uSoft;   // uS: the shell's radius (Shell size)
  ${OCT_GLSL}
  const int N = 48;
  vec4 vis(vec3 p){ return texture2D(tVis, octEncode(p)); }
  vec2 sphere(vec3 o, vec3 d, float R){            // entry and exit along the ray; x > y if it misses
    float b = dot(o, d), c = dot(o, o) - R * R, h = b * b - c;
    if (h < 0.) return vec2(1e9, -1e9);
    h = sqrt(h); return vec2(-b - h, -b + h);
  }
  // where the ray crosses the plates, and how much they hide of what is behind: first at the unit sphere, then
  // again at the radius the map says the plate is at there (they lift off and swing out as they open)
  float crossing(vec3 o, vec3 d, float t, bool back, out float tc){
    vec4 v = vis(o + d * t);
    vec2 s = sphere(o, d, v.a);
    if (s.x <= s.y) { t = back ? s.y : s.x; v = vis(o + d * t); }
    tc = t;
    return 1. - (1. - dot(v.rgb, vec3(.3, .59, .11))) * uOpacity;
  }
  void main(){
    vec4 far = uClipToOrb * vec4(vUv * 2. - 1., 1., 1.);
    vec3 ro = uCamOrb, rd = normalize(far.xyz / far.w - ro);
    float R = 1.2 * uS + 2.6 * uLen;                                 // how far the haze can reach
    vec2 span = sphere(ro, rd, R);
    if (span.x > span.y) { gl_FragColor = vec4(0.); return; }
    span.x = max(span.x, 0.);
    if (rd.y < 0.) span.y = min(span.y, (uFloor - ro.y) / rd.y);     // stop at the scarf
    if (span.x >= span.y) { gl_FragColor = vec4(0.); return; }

    // the shell as seen from the camera: what is behind the front plates, then the back ones, is hidden. The front
    // plates come from the camera's own view of them (the mask), so the haze is hidden in their real shape however
    // far they have swung open: worked out from the core instead, an open plate covers less of the sky than it
    // covers on screen, and the haze washed over the rest of it. The mask has no depth, so the haze is hidden from
    // where the ray comes within reach of the plates (they lift and swing out to about 1.3), or past that, from its
    // closest point to the core; the little haze in front of a plate is in its shadow anyway.
    float tf = 1e9, tb = 1e9, Vf = 1., Vb = 1.;
    vec2 sh = sphere(ro, rd, uS), reachS = sphere(ro, rd, 1.3 * uS);
    float front = texture2D(tOcc, vUv).a;
    if (front > 0.) { Vf = 1. - front; tf = reachS.x <= reachS.y ? reachS.x : -dot(ro, rd); }
    if (sh.x <= sh.y) Vb = crossing(ro, rd, sh.y, true, tb);

    float dt = (span.y - span.x) / float(N);
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));   // no banding
    float g2 = uG * uG;
    vec3 acc = vec3(0.);
    for (int i = 0; i < N; i++) {
      float t = span.x + (float(i) + jit) * dt;
      vec3 x = ro + rd * t;
      float r = max(length(x), 1e-4);
      vec4 v = vis(x);
      vec3 light = r < v.a ? vec3(1.) : v.rgb;                       // past a plate, only what it lets through
      light = mix(light, vec3(1.), .18 * uSoft);                     // light bounced round the haze: shadows aren't black
      // the haze: none inside the shell (the core's own glow is drawn there), thinning out away from it
      // (and fading out to nothing before the edge of its reach, so the shafts never end on a circle)
      float dens = smoothstep(.95 * uS, 1.3 * uS, r) * exp(-max(r - uS, 0.) / (uLen * .8 + .05)) * smoothstep(uFloor, uFloor + .35, x.y)
                 * smoothstep(R, R * .6, r);
      float cosT = dot(x / r, -rd);                                  // light scattered towards the camera
      float phase = (1. - g2) / pow(1. + g2 - 2. * uG * cosT, 1.5);
      vec3 col = mix(vec3(1., .4, .09), vec3(1., .74, .44), exp(-max(r - uS, 0.) * 2.5));
      float seen = t > tb ? Vf * Vb : t > tf ? Vf : 1.;
      // the light falls off with the square of the distance in shell radii, so a small shell is as bright at its
      // plates as a full one (in orb units a small shell's haze sat so close to the core that it saturated into a
      // flat disc with a hard edge)
      float rs = r / uS;
      acc += col * light * (dens * phase * seen / (rs * rs + .04));
    }
    acc *= dt * uGain;
    // a gentle shoulder: bright haze rolls off slowly instead of flattening into a disc
    float L = dot(acc, vec3(.3, .59, .11));
    gl_FragColor = vec4(acc * (1. - exp(-L * 1.6)) / max(L * 1.6, 1e-4) * .9, 1.);   // a gap facing the camera glows, not floods
  }`;

export class VolumeRays {
  /** @param barrier  the plates as walls: its uniforms say where each plate is (see barrier.js) */
  constructor(barrier) {
    const quad = material => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)); return s; };
    const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.visRT = new THREE.WebGLRenderTarget(MAP_SIZE, MAP_SIZE, { ...rtOpts, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.target = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.visMaterial = new THREE.ShaderMaterial({
      uniforms: { ...barrier.uniformsFor(null), uPlateCos: { value: new Array(MAX_PLATES).fill(1) }, uOpacity: { value: 1 }, uSoft: { value: .5 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: VIS_FRAG,
    });
    this.march = new THREE.ShaderMaterial({
      uniforms: { tVis: { value: this.visRT.texture }, tOcc: { value: null }, uClipToOrb: { value: new THREE.Matrix4() }, uCamOrb: { value: new THREE.Vector3() },
                  uGain: { value: 1 }, uLen: { value: .85 }, uOpacity: { value: 1 }, uFloor: { value: -1.15 }, uG: { value: .3 }, uS: { value: 1 }, uSoft: { value: .5 } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERT, fragmentShader: MARCH_FRAG,
    });
    this.visScene = quad(this.visMaterial);
    this.marchScene = quad(this.march);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._m = new THREE.Matrix4();
  }

  get texture() { return this.target.texture; }
  setSize(w, h) { this.target.setSize(w, h); }

  /** After a rebuild of the shell: how wide each plate is, to skip the plates far from a direction. */
  setShell(shell) {
    const cos = this.visMaterial.uniforms.uPlateCos.value;
    shell.plates.slice(0, MAX_PLATES).forEach((p, i) => cos[i] = Math.cos(Math.min(Math.PI, p.alpha + .06)));
  }

  /**
   * @param gain     how strong the shafts are
   * @param length   the Length slider: how far the haze reaches
   * @param opacity  how solid the shell is: solid plates stop all light and hide what is behind them
   */
  update(gain, length, opacity, shellSize = 1, soft = .5) {
    const u = this.march.uniforms;
    u.uS.value = shellSize; u.uSoft.value = soft; this.visMaterial.uniforms.uSoft.value = soft;
    u.uGain.value = gain * .55; u.uLen.value = length; u.uOpacity.value = opacity;
    this.visMaterial.uniforms.uOpacity.value = opacity;
  }

  /** @param orb  the orb's group: the core is at its origin, and the plates are placed in its frame */
  render(renderer, camera, orb) {
    orb.updateMatrixWorld();
    const u = this.march.uniforms;
    u.uClipToOrb.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(orb.matrixWorld).invert();
    u.uCamOrb.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this._m.copy(orb.matrixWorld).invert());
    renderer.setRenderTarget(this.visRT); renderer.render(this.visScene, this.cam);
    renderer.setRenderTarget(this.target); renderer.render(this.marchScene, this.cam);
    renderer.setRenderTarget(null);
  }
}
