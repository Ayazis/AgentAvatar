// Drawing the plates: stippled denim with hot rolled hems and orange double topstitching (each plate's particles, from
// world/shell.js), the warm lining seen through an open plate, and two helper drawings for the stage: the plate view
// (how near the nearest plate is at each pixel, for hiding what is behind the plates) and the hem mask (the hot hems
// alone, for the hem rays).
import * as THREE from 'three';
import { HIDE_GLSL, pointsMaterial, ADDITIVE, LAYER } from './common.js';

/** The colour the plate faces glow in the bloom (see the stage's bloom). */
export const PLATE_GLOW = [.3, .62, 1.3];

const PLATE_VERT = `
  attribute float aKind, aSeed, aB, aEdge, aPhase;
  uniform float uTime, uEClock, uPower, uCore, uEnergy, uSize, uPx, uDist, uPlateBloom, uDensity;
  varying vec3 vCol; varying float vHot, vBloom;
  const float MIN_PX = 2.5;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vec3 n = normalize(normalMatrix * normalize(position));
    vec3 v = normalize(-mv.xyz);
    float f = dot(n, v), fres = pow(1. - abs(f), 2.2);
    float near = clamp(.5 - (-mv.z - uDist) * .55, 0., 1.);
    float tw = .72 + .28 * sin(uTime * (1.1 + aSeed * 3.3) + aSeed * 61.);
    float glint = pow(max(0., sin(uTime * (.3 + aSeed * .5) + aSeed * 137.)), 70.) * 3.;
    vec3 wn = normalize(mat3(modelMatrix) * normalize(position));
    float sheen = pow(.5 + .5 * sin(dot(wn, normalize(vec3(.55, .8, .25))) * 6. - uTime * .5 - uEClock * 1.5), 7.);
    vec3 col; float size = 1.; vHot = 0.; vBloom = 0.;
    if (aKind < .5) {                                    // cloth stipple
      vec3 deep = vec3(.012, .045, .19), mid = vec3(.04, .24, .9), hi = vec3(.42, .86, 1.7);
      col = mix(deep, mid, aB) * .75;
      col = mix(col, hi, fres * .75);
      col *= .35 + 1.6 * fres + .5 * (1. - smoothstep(0., .3, aEdge));
      col += hi * sheen * .2 * aB;
      col *= f > 0. ? 1. : .3;
      col *= tw;
      col += vec3(.8, .95, 1.4) * glint * aB * .6;
      vHot = .35 * aB + glint;
      size = 1.35 + .7 * aB;
      vBloom = uPlateBloom * dot(col, vec3(.3, .59, .11)) * (1. - .7 * fres) * step(0., f);
    } else if (aKind < 1.5) {                            // inner face, lit by the core
      col = vec3(1., .3, .05) * .1 * uCore * (.6 + .4 * tw) + vec3(.01, .03, .1);
      size = 1.3;
    } else if (aKind < 2.5) {                            // hot hem
      col = mix(vec3(1.1, .26, .03), vec3(1.9, .75, .22), aB * aB) * (.7 + .6 * fres) * (.85 + .15 * tw) * .32;
      col *= f > 0. ? 1. : .3;
      vHot = aB;
      size = 1.5 + 1.1 * aB;
    } else {                                             // stitches, with light running along them
      float run = pow(.5 + .5 * sin(aPhase * 9. - uTime * 1.2 - uEClock * 3.5), 10.);
      col = (vec3(1.25, .4, .06) * (.55 + .5 * fres) + vec3(2.2, 1.1, .4) * run * (.4 + uEnergy)) * .6;
      col *= f > 0. ? 1. : .2;
      vHot = .5 + run;
      size = 1.7;
    }
    col *= uPower * mix(.38, 1., near);
    vBloom *= uPower * mix(.38, 1., near);
    gl_Position = projectionMatrix * mv;
    float hide = 1. - plateHide(gl_Position, -mv.z);
    col *= hide; vBloom *= hide;
    // Density lays more points, closer together: the face points shrink as they pack in, the edge lines dim instead
    float px = size * uSize * uPx * (uDist / -mv.z) * mix(1.25, 1., near);
    if (aKind < 1.5) {
      float s = px * inversesqrt(uDensity);
      float k = max(px, 1.) * max(px, 1.) / (uDensity * max(s, 1.) * max(s, 1.)); col *= k; vBloom *= k;
      px = s;
    } else col *= inversesqrt(uDensity);
    // glowing points under ~2.5 px flicker as they move: draw them at least that big, dimmed by the area they grew by
    if (px > 0. && px < MIN_PX) { float k = max(px, 1.) / MIN_PX; col *= k * k; vBloom *= k * k; px = MIN_PX; }
    gl_PointSize = px;
    vCol = col;
  }`;

// The hem mask: only the hot hems facing us, in the stretches Amount lets through, as wide as they look
const HEM_VERT = `
  attribute float aKind, aPhase;
  uniform float uSize, uPx, uDist, uPower, uHemAmount;
  varying vec3 vCol;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    vec3 n = normalize(normalMatrix * normalize(position));
    float f = dot(n, normalize(-mv.xyz));
    float g = .5 + .5 * sin(aPhase * 7.3 + sin(aPhase * 2.1) * 2.);
    float on = smoothstep(1. - uHemAmount - .08, 1. - uHemAmount + .08, g);
    bool hem = aKind > 1.5 && aKind < 2.5;
    vCol = hem ? vec3(1., .38, .07) * 1.1 * uPower * step(0., f) * on : vec3(0.);
    float hide = 1. - plateHide(gl_Position, -mv.z);
    vCol *= hide;
    gl_PointSize = hem ? 2. * uSize * uPx * .5 * (uDist / -mv.z) : 0.;
    // only the hems in front of the core throw rays (the rim's would smear outward as spikes)
    if (!hem || dot(vCol, vec3(1.)) <= 0. || -mv.z > uDist) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const HEM_FRAG = `varying vec3 vCol; void main(){ vec2 c = gl_PointCoord * 2. - 1.; if (dot(c, c) > 1.) discard; gl_FragColor = vec4(vCol, 1.); }`;

// The plate view: each plate's sheet, writing how far away it is (set back a little, so the plate's own particles
// stay in front). The nearest plate wins (depth test).
// The sheet keeps the plate's full outline (shrinking it pulled its edge inwards on screen, so a band along every edge
// let what is behind show through); the plate's own particles stay in front through the depth it writes, set back.
const VIEW_VERT = `varying float vDepth; void main(){ vec4 mv = modelViewMatrix * vec4(position * .995, 1.); vDepth = -mv.z + .045; gl_Position = projectionMatrix * mv; }`;
const VIEW_FRAG = `varying float vDepth; void main(){ gl_FragColor = vec4(vDepth, 0., 0., 1.); }`;

// The lining: an open plate seen from inside (or the far side through a gap) shows its inner face, lit warm by the core
// (hidden per pixel, not per vertex: per vertex the hiding was blended across each triangle and cut the edge into teeth)
const LINING_VERT = `varying float vFace; varying vec4 vClip; varying float vDepth;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position * .955, 1.);
    vFace = dot(normalMatrix * normalize(position), -mv.xyz);
    gl_Position = vClip = projectionMatrix * mv;
    vDepth = -mv.z - .03;
  }`;
const LINING_FRAG = `uniform float uCore, uPower; varying float vFace; varying vec4 vClip; varying float vDepth;
  ${HIDE_GLSL}
  void main(){
    if (vFace >= 0.) discard;
    // a few taps on the half-size plate view, so the edge of a front plate crosses the lining smoothly
    vec2 px = 1. / vec2(textureSize(tPlateView, 0)) * vClip.w * 1.5; float hide = 0.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) hide += plateHide(vClip + vec4(vec2(float(i), float(j)) * px, 0., 0.), vDepth);
    gl_FragColor = vec4(vec3(.11, .08, .13) * min(uOpacity, 1.) * (.4 + .6 * min(uCore * uPower, 1.5)) * (1. - hide / 9.), 0.);
  }`;

/** The plate-view material: anything drawn with it hides what is behind it from every layer (see common.js). */
export const plateViewMaterial = () => new THREE.ShaderMaterial({ vertexShader: VIEW_VERT, fragmentShader: VIEW_FRAG, side: THREE.DoubleSide, depthTest: true, depthWrite: true });

export class Plates {
  /**
   * @param shell  the plates (world/shell.js); rebuilt here whenever it is
   * @param G      the globals (see common.js)
   */
  constructor(shell, G) {
    this.shell = shell;
    this.group = new THREE.Group();
    this.uniforms = { ...G, uPlateBloom: { value: 1 }, uDensity: { value: 1 }, uHemAmount: { value: 1 } };
    this.material = pointsMaterial(this.uniforms, PLATE_VERT, true);
    this.hemMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: HIDE_GLSL + HEM_VERT, fragmentShader: HEM_FRAG,
      ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true });
    this.viewMaterial = new THREE.ShaderMaterial({ vertexShader: VIEW_VERT, fragmentShader: VIEW_FRAG, side: THREE.DoubleSide, depthTest: true, depthWrite: true });
    this.liningMaterial = new THREE.ShaderMaterial({ uniforms: G, vertexShader: LINING_VERT, fragmentShader: LINING_FRAG, side: THREE.DoubleSide,
      ...ADDITIVE, depthTest: false, depthWrite: false, transparent: true });
    this.objects = [];
    shell.onBuild.add(() => this.#build());
  }

  #build() {
    for (const o of this.objects) this.group.remove(o);
    this.objects = [];
    for (const p of this.shell.plates) {
      const mk = (Kind, g, m, layer) => { const o = new Kind(g, m); o.matrixAutoUpdate = false; o.frustumCulled = false; o.matrix = p.matrix; o.layers.set(layer); this.group.add(o); this.objects.push(o); return o; };
      mk(THREE.Points, p.geometry, this.material, LAYER.main);
      mk(THREE.Points, p.geometry, this.hemMaterial, LAYER.hems);
      mk(THREE.Mesh, p.sheet, this.viewMaterial, LAYER.plateView);
      mk(THREE.Mesh, p.sheet, this.liningMaterial, LAYER.main);
    }
  }

  update(F) {
    const u = this.uniforms;
    u.uPlateBloom.value = F.v.plateBloom * 3;
    u.uDensity.value = F.b.density;
    u.uHemAmount.value = F.v.hemAmount;
  }
}
