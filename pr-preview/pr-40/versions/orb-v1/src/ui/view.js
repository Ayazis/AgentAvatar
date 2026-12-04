// How much of the page shows: the Tune panel can be hidden (remembered in this browser), and the stage can go full
// screen. Full screen uses the browser's own where it can; where it can't (an iPhone), the stage just fills the window.
const KEY = 'rosie-hide-tune';

export function bindView(app) {
  const tune = app.querySelector('#tuneToggle'), fs = app.querySelector('#fullscreen'), stage = app.querySelector('.stage');
  const showTune = on => {
    app.classList.toggle('notune', !on);
    tune.setAttribute('aria-pressed', on);
    try { localStorage.setItem(KEY, on ? '' : '1'); } catch {}
  };
  let hidden = false;
  try { hidden = !!localStorage.getItem(KEY); } catch {}
  showTune(!hidden);
  tune.onclick = () => showTune(app.classList.contains('notune'));

  const native = !!(stage.requestFullscreen || stage.webkitRequestFullscreen);
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || app.classList.contains('full');
  const mark = () => fs.classList.toggle('on', isFull());
  fs.onclick = async () => {
    if (isFull()) {
      if (app.classList.contains('full')) app.classList.remove('full');
      else await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      try {
        if (!native) throw 0;
        // some embedded browsers neither grant nor refuse it: give it half a second
        await Promise.race([(stage.requestFullscreen || stage.webkitRequestFullscreen).call(stage, { navigationUI: 'hide' }),
                            new Promise(r => setTimeout(r, 500))]);
        if (!isFull()) throw 0;
      } catch { app.classList.add('full'); }
    }
    mark();
  };
  document.addEventListener('fullscreenchange', mark);
  document.addEventListener('webkitfullscreenchange', mark);
  addEventListener('keydown', e => { if (e.key === 'Escape' && app.classList.contains('full')) { app.classList.remove('full'); mark(); } });
}
