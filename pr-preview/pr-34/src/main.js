// The page: the orb on the canvas, the Tune panel beside it.
import { Settings } from './rosie/settings.js';
import { Orb } from './rosie/Orb.js';
import { bindInput } from './rosie/input.js';
import { Panel } from './ui/panel.js';
import { bindZoom } from './ui/zoom.js';
import { bindView } from './ui/view.js';
import { BUILD } from './build.js';

// the build number, and the frame rate in front of it: frames per second over the last half second, and the slowest
// frame in that time (a steady 60 fps with an occasional 200 ms frame still feels like stutter)
const buildTag = document.getElementById('build');
buildTag.innerHTML = `<span class="fps"></span> · build ${BUILD}`;
const fpsTag = buildTag.querySelector('.fps');
let orb, frames = 0, since = performance.now(), last = since, worst = 0;
requestAnimationFrame(function count(now) {
  frames++; worst = Math.max(worst, now - last); last = now;
  if (now - since >= 500) {
    const fps = frames * 1000 / (now - since);
    fpsTag.textContent = `${Math.round(fps)} fps · worst ${Math.round(worst)} ms · ${+orb.renderer.getPixelRatio().toFixed(2)}×`;
    fpsTag.className = 'fps' + (fps < 25 ? ' slow' : fps < 45 ? ' meh' : '');
    frames = 0; since = now; worst = 0;
  }
  requestAnimationFrame(count);
});
const canvas = document.getElementById('c');
const settings = new Settings();
orb = new Orb(canvas, settings);
const setZoom = bindZoom(document.getElementById('zoom'), orb, canvas);
bindInput(canvas, orb, setZoom);
bindView(document.querySelector('.app'));
const panel = new Panel(document.querySelector('.app'), settings, orb);
orb.start();

// for capture and testing: step the animation by hand (a hidden tab gets no animation frames)
window.rosieOrb = {
  orb, settings, resolution: orb.resolution,
  setState: s => panel.setState(s),
  tap: () => orb.tap(),
  boost: () => orb.boost(),
  step(seconds, fps = 30) { for (let i = 0; i < seconds * fps; i++) orb.frame(1 / fps); },
  debug: { bloom: orb.bloom, bgMat: orb.scarf.material, renderer: orb.renderer, raysRT: orb.rays.raysRT, raysMat: orb.rays.smear },
};
