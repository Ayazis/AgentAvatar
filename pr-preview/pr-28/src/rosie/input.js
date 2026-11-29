// Drag to turn the shell (the plates and the wisps in them); right-drag to turn the whole orb, core, particles and all,
// which stays where it is put; the wheel zooms (see ui/zoom.js).
// A tap (a press that doesn't move) greets her with a pulse. Let go while still moving and
// she keeps spinning at the speed of the throw, slowing down by herself (see Orb.frame): flick her round, or over.
const TAP_SLOP = 8;     // px a press may move and still count as a tap
const PER_PX = .008;    // radians the orb turns per px dragged
const WINDOW = 90;      // ms of movement before the release that set the throw's speed
const THROW = .35;      // how much of the pointer's speed she takes on
const MAX_SPIN = 8;     // radians per second, the fastest throw

export function bindInput(canvas, orb) {
  const drag = orb.drag;
  let lastX = 0, lastY = 0, downX = 0, downY = 0, trail = [], whole = false;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    whole = e.button === 2;
    if (whole) { lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); return; }
    drag.active = true; drag.vx = drag.vy = 0;   // catching her stops the spin
    lastX = downX = e.clientX; lastY = downY = e.clientY; trail = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (whole) {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      orb.view.dx += (e.clientX - lastX) * PER_PX; orb.view.dy += (e.clientY - lastY) * PER_PX;
      lastX = e.clientX; lastY = e.clientY;
      return;
    }
    if (!drag.active) return;
    drag.dx += (e.clientX - lastX) * PER_PX; drag.dy += (e.clientY - lastY) * PER_PX;   // turned about the screen's axes in Orb.frame
    lastX = e.clientX; lastY = e.clientY;
    trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    while (trail.length > 2 && e.timeStamp - trail[0].t > WINDOW) trail.shift();
  });
  canvas.addEventListener('pointerup', e => {
    if (whole) { whole = false; return; }
    drag.active = false;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < TAP_SLOP) { orb.tap(); return; }
    // the throw: how fast the pointer moved just before it let go (nothing if it was held still first)
    const first = trail[0], dt = (e.timeStamp - first.t) / 1000;
    if (e.timeStamp - trail[trail.length - 1].t > WINDOW || dt <= 0) return;
    const clamp = v => Math.max(-MAX_SPIN, Math.min(MAX_SPIN, v));
    drag.vx = clamp((e.clientX - first.x) / dt * PER_PX * THROW);
    drag.vy = clamp((e.clientY - first.y) / dt * PER_PX * THROW);
  });
  canvas.addEventListener('pointercancel', () => { drag.active = false; });
}
