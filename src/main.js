// The page: Rosie on the canvas, the Tune panel beside her.
import { Rosie } from './rosie/Rosie.js';
import { bindInput } from './ui/input.js';
import { Panel } from './ui/panel.js';
import { bindZoom } from './ui/zoom.js';
import { bindView } from './ui/view.js';
import { BUILD } from './build.js';

const canvas = document.getElementById('c');
const app = document.querySelector('.app');

// Shader problems on screen: a layer whose shader fails to build is left out by three.js without a word, so show the
// error (and the GPU's vertex uniform limit) in a box at the bottom of the page, where it can be read on a phone.
function shaderErrors(renderer) {
  const box = Object.assign(document.createElement('pre'), { className: 'shader-errors' });
  document.body.append(box);
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n');
    box.style.display = 'block';
    box.textContent += `Shader error (max vertex uniform vectors ${gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)}):\n${log.trim().slice(0, 1500)}\n`;
  };
}

// the build number, and the frame rate in front of it (and the slowest frame: a steady 60 with an occasional 200 ms
// frame still feels like stutter), the resolution and the quality in use
function frameRate(rosie) {
  const tag = document.getElementById('build');
  tag.innerHTML = `<span class="fps"></span> · build ${BUILD}`;
  const fps = tag.querySelector('.fps');
  let frames = 0, since = performance.now(), last = since, worst = 0;
  requestAnimationFrame(function count(now) {
    frames++; worst = Math.max(worst, now - last); last = now;
    if (now - since >= 500) {
      const f = frames * 1000 / (now - since);
      fps.textContent = `${Math.round(f)} fps · worst ${Math.round(worst)} ms · ${+rosie.renderer.getPixelRatio().toFixed(2)}× · ${rosie.tier.high ? 'High' : 'Low'}`;
      fps.className = 'fps' + (f < 25 ? ' slow' : f < 45 ? ' meh' : '');
      frames = 0; since = now; worst = 0;
    }
    requestAnimationFrame(count);
  });
}

const rosie = await Rosie.create(canvas, { autostart: false });
shaderErrors(rosie.renderer);
frameRate(rosie);
const setZoom = bindZoom(document.getElementById('zoom'), rosie, canvas);
bindInput(canvas, rosie, setZoom);
bindView(app);
new Panel(app, rosie);
rosie.resume();

// for capture and testing: step the animation by hand (a hidden tab gets no animation frames)
window.rosie = rosie;
window.rosieStep = (seconds, fps = 30) => { for (let i = 0; i < seconds * fps; i++) rosie.frame(1 / fps); };
