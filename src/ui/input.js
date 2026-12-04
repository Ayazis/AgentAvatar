// Drag to turn the shell (the plates and the wisps in them); right-drag to turn the whole orb, core, particles and all,
// which stays where it is put; the wheel zooms (see ui/zoom.js).
// On a touch screen: press and hold, then drag, for the right-drag (the whole orb); pinch with two fingers to zoom.
// A tap (a press that doesn't move) greets her with a pulse. Let go while still moving and
// she keeps spinning at the speed of the throw, slowing down by herself (see Rosie.js): flick her round, or over.
const TAP_SLOP = 8;     // px a press may move and still count as a tap
const PER_PX = .008;    // radians the orb turns per px dragged
const WINDOW = 90;      // ms of movement before the release that set the throw's speed
const THROW = .35;      // how much of the pointer's speed she takes on
const MAX_SPIN = 8;     // radians per second, the fastest throw
const HOLD = 380;       // ms a touch must stay still to become a right-drag

/** @param orb  a Rosie (its drag, view, pointer, zoom and tap) */
export function bindInput(canvas, orb, setZoom) {
  const drag = orb.drag;
  const touches = new Map();   // pointerId -> { x, y }
  let lastX = 0, lastY = 0, downX = 0, downY = 0, trail = [], whole = false, primary = -1, hold = 0, pinch = null;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const cancelHold = () => { clearTimeout(hold); hold = 0; };

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {   // a second finger: a pinch, and whatever the first one was doing stops
        cancelHold(); drag.active = false; whole = false; primary = -1;
        pinch = { d: spread(), z: orb.zoom };
        return;
      }
      if (touches.size > 2) return;
    }
    primary = e.pointerId;
    whole = e.button === 2;
    lastX = downX = e.clientX; lastY = downY = e.clientY;
    if (whole) return;
    drag.active = true; drag.vx = drag.vy = 0;   // catching her stops the spin
    trail = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    if (e.pointerType === 'touch') hold = setTimeout(() => {   // held still: from here on it turns the whole orb
      hold = 0; drag.active = false; whole = true; canvas.classList.add('holding');
      navigator.vibrate?.(15);
    }, HOLD);
  });
  canvas.addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId);
    if (t) { t.x = e.clientX; t.y = e.clientY; }
    if (pinch && touches.size >= 2) { setZoom(pinch.z * spread() / pinch.d); return; }
    if (e.pointerId !== primary) return;
    if (hold && Math.hypot(e.clientX - downX, e.clientY - downY) >= TAP_SLOP) cancelHold();
    if (whole) {
      orb.view.dx += (e.clientX - lastX) * PER_PX; orb.view.dy += (e.clientY - lastY) * PER_PX;
      lastX = e.clientX; lastY = e.clientY;
      return;
    }
    if (!drag.active) return;
    drag.dx += (e.clientX - lastX) * PER_PX; drag.dy += (e.clientY - lastY) * PER_PX;   // turned about the screen's axes in Rosie.js
    lastX = e.clientX; lastY = e.clientY;
    trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    while (trail.length > 2 && e.timeStamp - trail[0].t > WINDOW) trail.shift();
  });
  const up = e => {
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }   // the fingers left after a pinch do nothing
    if (e.pointerId !== primary) return;
    primary = -1; canvas.classList.remove('holding');
    const wasHold = !hold && e.pointerType === 'touch' && whole;
    cancelHold();
    if (whole || wasHold) { whole = false; return; }
    if (!drag.active) return;
    drag.active = false;
    if (e.type === 'pointercancel') return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < TAP_SLOP) { orb.tap(); return; }
    // the throw: how fast the pointer moved just before it let go (nothing if it was held still first)
    const first = trail[0], dt = (e.timeStamp - first.t) / 1000;
    if (e.timeStamp - trail[trail.length - 1].t > WINDOW || dt <= 0) return;
    const clamp = v => Math.max(-MAX_SPIN, Math.min(MAX_SPIN, v));
    drag.vx = clamp((e.clientX - first.x) / dt * PER_PX * THROW);
    drag.vy = clamp((e.clientY - first.y) / dt * PER_PX * THROW);
  };
  canvas.addEventListener('pointerup', up);
  // where the pointer is, for stirring the air (see FlowField.stir)
  const at = e => { const r = canvas.getBoundingClientRect(); orb.pointer = { x: (e.clientX - r.left) / r.width * 2 - 1, y: -((e.clientY - r.top) / r.height * 2 - 1) }; };
  canvas.addEventListener('pointermove', at);
  canvas.addEventListener('pointerdown', at);
  canvas.addEventListener('pointerleave', () => { orb.pointer = null; });
  canvas.addEventListener('pointercancel', up);
}
