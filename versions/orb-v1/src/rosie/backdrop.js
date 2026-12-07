// A simple backdrop to see which way the scene is turned: a faint globe of latitude and longitude lines around the
// camera, centred on the orb, that turns with the whole orb (right-drag). The equator is the floor's level and drawn a
// little brighter, and the pole above her is marked with a short spike, so up and the spin both read at a glance.
import * as THREE from 'three';

const R = 30;          // the globe's radius: well outside the camera
const STEP = 5;        // degrees between lines (the view is only about 30 degrees wide); every third is stronger

export class Backdrop {
  constructor() {
    const pts = [], col = [];
    const add = (a, b, k) => { pts.push(...a, ...b); col.push(k, k, k, k, k, k); };
    const at = (lat, lon) => {
      const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
      return [R * Math.cos(la) * Math.sin(lo), R * Math.sin(la), R * Math.cos(la) * Math.cos(lo)];
    };
    for (let lat = -90 + STEP; lat < 90; lat += STEP)            // latitude rings
      for (let lon = 0; lon < 360; lon += 3) add(at(lat, lon), at(lat, lon + 3), lat === 0 ? 1 : lat % 15 ? .3 : .6);
    for (let lon = 0; lon < 360; lon += STEP)                    // meridians, the one facing the camera at the start brighter
      for (let lat = -90; lat < 90; lat += 3) add(at(lat, lon), at(lat + 3, lon), lon === 0 ? .9 : lon % 15 ? .3 : .6);
    add([0, R, 0], [0, R * .8, 0], 1.4);                         // the pole above her
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.material = new THREE.LineBasicMaterial({ vertexColors: true, color: new THREE.Color(.2, .15, .22),
      transparent: true, depthWrite: false, fog: false });
    this.object = new THREE.LineSegments(g, this.material);
    this.object.renderOrder = -20; this.object.frustumCulled = false;
  }

  /** Follow the orb's turn (not its breathing or bob), at the given brightness (0 hides it). */
  update(orb, brightness) {
    this.object.visible = brightness > 0;
    this.object.position.copy(orb.position);
    this.object.quaternion.copy(orb.quaternion);
    this.material.opacity = Math.min(1, brightness);
    this.material.color.setRGB(.2, .15, .22).multiplyScalar(Math.max(1, brightness));
  }
}
