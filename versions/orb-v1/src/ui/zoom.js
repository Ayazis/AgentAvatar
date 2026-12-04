// The zoom handle on the stage: drag it up to zoom in, down to zoom out (the wheel over it works too), double-click
// to go back to the whole stage. The view zooms about the orb (see Orb.setZoom) and is remembered in this browser.
const KEY = 'rosie-view-zoom';
const MIN = .5, MAX = 4;

/** @param canvas  the stage: the wheel over it zooms too */
export function bindZoom(button, orb, canvas) {
  const label = button.querySelector('output');
  const set = z => {
    z = Math.min(MAX, Math.max(MIN, z));
    orb.setZoom(z);
    label.textContent = `×${z.toFixed(z < 1 ? 2 : 1)}`;
    button.classList.toggle('zoomed', Math.abs(z - 1) > .01);
    try { localStorage.setItem(KEY, z); } catch {}
  };
  let saved = 1;
  try { saved = +localStorage.getItem(KEY) || 1; } catch {}
  set(saved);

  let startY = 0, startZ = 1;
  button.addEventListener('pointerdown', e => {
    startY = e.clientY; startZ = orb.zoom;
    button.setPointerCapture(e.pointerId); button.classList.add('dragging');
    e.preventDefault();
  });
  button.addEventListener('pointermove', e => {
    if (button.hasPointerCapture(e.pointerId)) set(startZ * Math.exp((startY - e.clientY) / 160));   // 160 px up: about ×2.7
  });
  const end = e => { if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId); button.classList.remove('dragging'); };
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  const wheel = e => { e.preventDefault(); set(orb.zoom * Math.exp(-e.deltaY / 500)); };
  button.addEventListener('wheel', wheel, { passive: false });
  canvas?.addEventListener('wheel', wheel, { passive: false });
  button.addEventListener('dblclick', () => set(1));
  return set;
}
