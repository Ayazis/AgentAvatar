// Rosie's checks in a real browser (checks.html): what the unit tests can't reach because it runs on the GPU.
//   1. every shader compiles and links (three.js drops a failing one without a word)
//   2. the air and the plates are the same in JavaScript and in GLSL (they are written twice)
//   3. no particle ends up NaN or infinite, even at the sliders' extremes
//   4. everything affects everything: a burst moves every kind of particle and every plate
import * as THREE from 'three';
import { Rosie } from './rosie/Rosie.js';
import { Settings } from './rosie/brain/settings.js';
import { PARAMS, STATE_KEYS } from './rosie/brain/schema.js';
import { AIR_GLSL } from './rosie/world/air.js';
import { MARGIN_GLSL } from './rosie/world/plates.js';
import { WALLS_GLSL } from './rosie/world/shell.js';
import { ROWS, SIM_W } from './rosie/world/sim.js';
import { mulberry32 } from './rosie/world/random.js';

const list = document.getElementById('results');
const results = [];
const report = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  const li = document.createElement('li');
  li.className = ok ? 'ok' : 'fail';
  li.textContent = `${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`;
  list.append(li);
};
const memory = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };

const canvas = document.getElementById('c');
const settings = new Settings(memory());
settings.set('quality', 1);
const errors = [];
const rosie = await Rosie.create(canvas, { settings, autostart: false, random: mulberry32(7) });
const R = rosie.renderer;
R.debug.onShaderError = (gl, program, vs, fs) => errors.push([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n').slice(0, 400));

// 1. shaders: compile everything (both ray models)
for (const model of [1, 0]) { rosie.stage.rays.model = model; rosie.frame(1 / 30); }
settings.set('quality', 1);
R.compile(rosie.stage.scene, rosie.stage.camera);
// a shader that failed while Rosie was being made (before onShaderError was set) is only marked on its program
for (const pr of R.info.programs || []) if (pr.diagnostics && !pr.diagnostics.runnable)
  errors.push([pr.diagnostics.programLog, pr.diagnostics.vertexShader?.log, pr.diagnostics.fragmentShader?.log].filter(Boolean).join('\n').slice(0, 400));
report('every shader compiles and links', errors.length === 0, errors.join(' | '));

// 2. JS and GLSL agree: run the GLSL on sample points in a float render target and compare
async function gpuEval(glsl, fnBody, uniforms, points) {
  const n = points.length, tex = new THREE.DataTexture(new Float32Array(n * 4), n, 1, THREE.RGBAFormat, THREE.FloatType);
  points.forEach((p, i) => tex.image.data.set([p[0], p[1], p[2], 1], i * 4));
  tex.needsUpdate = true;
  const rt = new THREE.WebGLRenderTarget(n, 1, { type: THREE.FloatType, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, tIn: { value: tex } },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D tIn; ${glsl} void main(){ vec3 p = texelFetch(tIn, ivec2(gl_FragCoord.xy), 0).xyz; ${fnBody} }` });
  const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  R.setRenderTarget(rt); R.render(scene, new THREE.OrthographicCamera()); R.setRenderTarget(null);
  const out = new Float32Array(n * 4); R.readRenderTargetPixels(rt, 0, 0, n, 1, out);
  rt.dispose(); mat.dispose(); tex.dispose();
  return out;
}
const rnd = mulberry32(3), pts = Array.from({ length: 64 }, () => [rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2]);
rosie.air.shock(1); rosie.air.waves[0].r = 1;
settings.set('flowTurb', 1);
for (let i = 0; i < 3; i++) rosie.frame(1 / 30);
const airGPU = await gpuEval(AIR_GLSL, 'gl_FragColor = vec4(airFlow(p) + airShock(p), 1.);', rosie.air.uniforms, pts);
let worst = 0;
pts.forEach((p, i) => { rosie.air.vel(...p); const A = rosie.air; worst = Math.max(worst, Math.hypot(A.vx + A.sx - airGPU[i * 4], A.vy + A.sy - airGPU[i * 4 + 1], A.vz + A.sz - airGPU[i * 4 + 2])); });
report('the air is the same in JavaScript and on the GPU', worst < 1e-3, `largest difference ${worst.toExponential(1)}`);

// directions round the first plates' centres, so most fall on a plate or near its edge; the margin is compared only
// there (above -.3): further out JavaScript sums only the nearest plates and the GPU all of them, and nothing uses it
const sh = rosie.shell, dirs = pts.map((p, i) => {
  const c = sh.layout.centres[i % Math.min(4, sh.count)], q = [c.x + p[0] * .25, c.y + p[1] * .25, c.z + p[2] * .25], l = Math.hypot(...q);
  return q.map(x => x / l);
});
const marginGPU = await gpuEval(MARGIN_GLSL, 'vec4 m; for (int i = 0; i < 4; i++) m[i] = i < uPlateCount ? plateMargin(normalize(p), i) : 0.; gl_FragColor = m;', sh.uniforms, dirs);
worst = 0;
dirs.forEach((d, i) => { for (let k = 0; k < Math.min(4, sh.count); k++) { const m = sh.layout.margin(...d, k, sh.gap); if (m > -.3) worst = Math.max(worst, Math.abs(m - marginGPU[i * 4 + k])); } });
report('the plates are the same in JavaScript and on the GPU', worst < 2e-3, `largest difference ${worst.toExponential(1)}`);

// the plates' drag: turn and open the shell for a few frames so they move, then compare beside the plates
settings.set('shellDrag', 2); settings.set('spin', 1); settings.set('open', .8);
for (let i = 0; i < 5; i++) rosie.frame(1 / 30);
// points in each plate's own frame, near its centre and out past its edges, just off either face, in the orb's frame
const beside = pts.map((p, i) => {
  const P = sh.plates[i % sh.count], o = P.toOrb, c = P.c, r = 1 + ((i % 5) - 2) * .04;
  const s = i % 2 ? .45 : .1, q = [c.x + p[0] * s, c.y + p[1] * s, c.z + p[2] * s], l = Math.hypot(...q), [x, y, z] = q.map(v => v / l * r);
  return [o[0] * x + o[4] * y + o[8] * z + o[12], o[1] * x + o[5] * y + o[9] * z + o[13], o[2] * x + o[6] * y + o[10] * z + o[14]];
});
const windGPU = await gpuEval(WALLS_GLSL, 'float st; gl_FragColor = vec4(plateWind(p, st), 1.);', sh.uniforms, beside);
worst = 0; let fastest = 0;
beside.forEach((p, i) => { sh.plateWind(...p); fastest = Math.max(fastest, Math.hypot(sh.wx, sh.wy, sh.wz)); worst = Math.max(worst, Math.hypot(sh.wx - windGPU[i * 4], sh.wy - windGPU[i * 4 + 1], sh.wz - windGPU[i * 4 + 2])); });
report('the plates drag the air the same in JavaScript and on the GPU', worst < 1e-3 && fastest > .05, `largest difference ${worst.toExponential(1)}, fastest ${fastest.toFixed(2)}`);
settings.resetAll(); settings.set('quality', 1);

// 3. no NaN: every slider at its maximum, then its minimum, with bursts and taps
const blocks = [['swirls', 0, ROWS.ribbonRows], ['dust', ROWS.dust, ROWS.spark - ROWS.dust], ['sparks', ROWS.spark, ROWS.trail - ROWS.spark], ['edge trails', ROWS.trail, ROWS.end - ROWS.trail]];
const bad = [];
for (const end of ['max', 'min']) {
  for (const k of STATE_KEYS) settings.set(k, PARAMS[k][end]);
  settings.set('power', 1); settings.set('ribCount', 3);
  rosie.burst(); rosie.tap();
  for (let i = 0; i < 40; i++) rosie.frame(1 / 30);
  for (const [name, row, n] of blocks) for (const which of [0, 1, 2, 3]) {
    const a = rosie.sim.read(row, n, which);
    if (a.some(x => !Number.isFinite(x))) bad.push(`${name} at ${end} (texture ${which})`);
  }
}
report('no particle ends up NaN or infinite at the sliders’ extremes', bad.length === 0, bad.join(', '));
settings.resetAll(); settings.set('quality', 1); settings.set('flareEvery', 0);

// 4. a burst moves everything: two runs, the same up to a moment, one with a burst there
async function run(burst) {
  const s = new Settings(memory()); s.set('quality', 1); s.set('flareEvery', 0); s.set('ribCount', 3); s.set('dustAmount', 1500);
  const r = await Rosie.create(document.createElement('canvas'), { settings: s, autostart: false, random: mulberry32(11) });
  r.stage.renderer.setSize(320, 214, false);
  for (let i = 0; i < 60; i++) r.frame(1 / 30);
  if (burst) r.burst();
  for (let i = 0; i < 12; i++) r.frame(1 / 30);
  const kinds = Object.fromEntries(blocks.map(([name, row, n]) => [name, r.sim.read(row, Math.min(n, 4), 0)]));
  const plates = r.shell.plates.map(p => [...p.toOrb]);
  const wisps = r.wisps.streams.map(st => [st.ax, st.ay, st.az]);
  r.destroy();
  return { kinds, plates, wisps };
}
const quiet = await run(false), loud = await run(true);
const moved = (a, b) => { let d = 0, n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] !== 0 || a[i] !== 0) { d += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); n++; } return n ? d / n : 0; };
for (const [name] of blocks) {
  const d = moved(quiet.kinds[name], loud.kinds[name]);
  report(`a burst moves the ${name}`, d > 1e-3, `on average ${d.toFixed(3)}`);
}
const pd = quiet.plates.reduce((s, m, i) => s + Math.hypot(m[12] - loud.plates[i][12], m[13] - loud.plates[i][13], m[14] - loud.plates[i][14]), 0) / quiet.plates.length;
report('a burst moves the plates', pd > 1e-3, `on average ${pd.toFixed(3)}`);
const wd = quiet.wisps.reduce((s, w, i) => s + (w[0] === undefined ? 0 : Math.hypot(w[0] - loud.wisps[i][0], w[1] - loud.wisps[i][1], w[2] - loud.wisps[i][2])), 0);
report('a burst moves the wisps', wd > 1e-3, `in all ${wd.toFixed(3)}`);

// 5. the frame budget: CPU time a frame at the defaults
settings.resetAll(); settings.set('quality', 1);
for (let i = 0; i < 30; i++) rosie.frame(1 / 60);
const t0 = performance.now();
for (let i = 0; i < 60; i++) rosie.frame(1 / 60);
R.getContext().finish?.();
const ms = (performance.now() - t0) / 60;
report('a frame (CPU side, defaults, High) takes under 8 ms', ms < 8, `${ms.toFixed(2)} ms`);

document.body.dataset.done = results.every(r => r.ok) ? 'pass' : 'fail';
window.checkResults = results;
