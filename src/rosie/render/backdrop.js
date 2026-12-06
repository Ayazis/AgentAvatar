// A faint globe of latitude and longitude lines round the camera, centred on the orb, turning with the whole orb
// (right-drag), so which way the scene is turned reads at a glance. The equator is a little brighter and a short spike
// marks the pole above her. Hidden behind the plates like everything else.
import * as THREE from 'three';
import { HIDE_GLSL, ADDITIVE } from './common.js';

const R = 30, STEP = 5;

export class Backdrop {
  /** @param G  the globals (see common.js) */
  constructor(G) {
    const pts = [], col = [];
    const add = (a, b, k) => { pts.push(...a, ...b); col.push(k, k); };
    const at = (lat, lon) => { const la = lat * Math.PI / 180, lo = lon * Math.PI / 180; return [R * Math.cos(la) * Math.sin(lo), R * Math.sin(la), R * Math.cos(la) * Math.cos(lo)]; };
    for (let lat = -90 + STEP; lat < 90; lat += STEP) for (let lon = 0; lon < 360; lon += 3) add(at(lat, lon), at(lat, lon + 3), lat === 0 ? 1 : lat % 15 ? .3 : .6);
    for (let lon = 0; lon < 360; lon += STEP) for (let lat = -90; lat < 90; lat += 3) add(at(lat, lon), at(lat + 3, lon), lon === 0 ? .9 : lon % 15 ? .3 : .6);
    add([0, R, 0], [0, R * .8, 0], 1.4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(col, 1));
    this.uniforms = { uBright: { value: .5 } };
    this.object = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: { ...G, ...this.uniforms }, transparent: true, depthTest: false, depthWrite: false, ...ADDITIVE,
      // hidden per pixel, not per vertex: a segment is long, and per vertex the hiding was blended along it, so lines
      // ran across the plates near their edges
      vertexShader: `attribute float aK; uniform float uBright; varying float vK; varying vec4 vClip; varying float vDepth;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = vClip = projectionMatrix * mv; vDepth = -mv.z; vK = aK * uBright; }`,
      // alpha is extra bloom in the plates' blue (see stage.js), as v1's lines had: that is what made them glow
      fragmentShader: `uniform float uBright; varying float vK; varying vec4 vClip; varying float vDepth; ${HIDE_GLSL}
        void main(){ float k = vK * (1. - plateHide(vClip, vDepth)); gl_FragColor = vec4(vec3(.2, .15, .22) * k, min(uBright, 1.) * step(.001, k) * .5); }`,
    }));
    this.object.frustumCulled = false;
  }

  /** Follow the orb's turn (not its breathing or bob), at the given brightness (0 hides it). */
  update(orb, brightness) {
    this.object.visible = brightness > 0;
    this.object.position.copy(orb.position);
    this.object.quaternion.copy(orb.quaternion);
    this.uniforms.uBright.value = brightness;
  }
}
