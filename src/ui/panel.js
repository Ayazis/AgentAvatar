// The Tune panel: the state buttons, the control groups (built from controls.js), and reset / copy.
// Sliders edit the preset of the state on screen; build settings are shared by every state.
import { STATES, REBUILDS_SHELL, tempoOf } from '../rosie/config.js';
import { controls, num } from './controls.js';
import { DEMOS } from './demos.js';

const title = s => s[0].toUpperCase() + s.slice(1);

// the nav icons, one per group (24×24, stroked)
const ICONS = {
  shell: '<path d="M12 4 3 8.5l9 4.5 9-4.5z"/><path d="m3 12.5 9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>',
  core: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  particles: '<circle cx="12" cy="4" r="1.3"/><circle cx="6" cy="10" r="1.3"/><circle cx="18" cy="10" r="1.3"/><circle cx="12" cy="13" r="1.3"/><circle cx="4" cy="17" r="1.3"/><circle cx="20" cy="17" r="1.3"/><circle cx="12" cy="20" r="1.3"/>',
  wisps: '<path d="M4 18c2-6 6-9 10-8 3 .8 3.6 4.4 1 5.4-2 .8-3.6-1-2.8-2.6"/><path d="M8 21c3-2 7-2 11-6"/>',
  ribbons: '<path d="M3 10c3-3 6-3 9 0s6 3 9 0M3 15c3-3 6-3 9 0s6 3 9 0"/>',
  mood: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  pulse: '<path d="M2 12h5l2.5-6 4 13 3-7H22"/>',
  scarf: '<path d="M3 9c3-3 5 1 9-1s6-3 9 0v6c-3-3-5-2-9 0s-6-2-9 1z"/>',
  flow: '<circle cx="12" cy="12" r="2.5"/><path d="M12 2v5m0 10v5M9 5l3 3 3-3M9 19l3-3 3 3M7 9c-4 1-4 5 0 6M17 9c4 1 4 5 0 6"/>',
  breath: '<path d="M12 3v7M12 10c-2 0-4 2-5 5-1 3-3 5-4 5 0-6 2-12 6-12M12 10c2 0 4 2 5 5 1 3 3 5 4 5 0-6-2-12-6-12"/>',
  physics: '<circle cx="7" cy="16" r="4"/><path d="M11 13l6-6M14 7h3v3M3 5h4M2 9h3"/>',
  electric: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
  backdrop: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M4.5 7.5h15M4.5 16.5h15"/>',
  performance: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h.1a2 2 0 1 1 0 4z"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;

function itemHTML(it) {
  if (it.stepper) return `<div class="row stepper"><span>${it.label}</span><div class="stepval"><output id="o-${it.slider}"></output><div class="step"><button type="button" data-step="-1" aria-label="Fewer">−</button><input id="${it.slider}" type="number" min="${it.min}" max="${it.max}" step="${it.step}"><button type="button" data-step="1" aria-label="More">+</button></div></div></div>`;
  if (it.slider) return `<label>${it.label} <output id="o-${it.slider}"></output><input id="${it.slider}" type="range" min="${it.min}" max="${it.max}" step="${it.step}"></label>`;
  if (it.select) return `<label class="row${it.bare ? ' bare' : ''}">${it.label} <select id="${it.select}">${it.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  if (it.lockRays) return `<label class="check"><input id="lockRays" type="checkbox" checked> ${it.lockRays}</label>`;
  if (it.sub) return `<div class="sub">${it.sub}${it.hint ? ` <span>${it.hint}</span>` : ''}</div>`;
  if (it.note) return `<div class="note">${it.note}</div>`;
  if (it.fold) return `<button type="button" class="fold" data-fold="${it.fold}" aria-expanded="false">${it.label}</button>`;
  if (it.flares) return `<div class="ticks">${Object.entries(it.flares).map(([k, t]) => `<label class="check"><input type="checkbox" data-flare="${k}"> ${t}</label>`).join('')}</div>`;
  if (it.button) return `<div class="actions inline"><button id="${it.button}" type="button">${it.label}</button></div>`;
  throw new Error(`Unknown control: ${JSON.stringify(it)}`);
}

const LINKED = ['core', 'rays', 'hemRays'];   // the sliders the ray lock keeps together

export class Panel {
  #sliders = {};     // id → { el, show }
  #ratios = {};      // with the lock on: each linked slider's value over the core's
  #conditional = [];  // { el, when }: controls that do something only under some settings (see controls.js)

  /**
   * @param root      the .app element: it holds the .states buttons, #nav, #editing, #controls and the reset / copy buttons
   * @param settings  a Settings
   * @param orb       the Orb, rebuilt when a build setting changes and boosted by Boost now
   */
  constructor(root, settings, orb) {
    this.root = root; this.settings = settings; this.orb = orb;
    const groups = controls(tempoOf);
    root.querySelector('#nav').innerHTML = groups.map((g, i) =>
      `<div class="navitem" data-page="${i}">${g.onoff ? `<label class="switch" title="Switch ${g.group} on or off"><input type="checkbox" data-group="${g.onoff}" aria-label="${g.group} on"><i></i></label>` : '<span class="switch"></span>'}` +
      `<button type="button" role="tab">${icon(g.icon)}<span>${g.group}</span></button></div>`).join('');
    root.querySelectorAll('#controls .page').forEach((el, i) => { if (groups[i].onoff) el.dataset.group = groups[i].onoff; });
    root.querySelector('#controls').innerHTML = groups.map((g, i) =>
      `<section class="page" data-page="${i}" role="tabpanel">${g.items[0].sub ? '' : `<div class="sub">${g.group}</div>`}${g.items.map(itemHTML).join('')}</section>`).join('');
    const $ = id => root.querySelector('#' + id);
    // each item is one element of its page (after the group-name heading, when the page has one): keep the ones that
    // only work under some settings
    root.querySelectorAll('#controls .page').forEach((d, gi) => [...d.children].slice(groups[gi].items[0].sub ? 0 : 1).forEach((el, i) => {
      const { when, inFold } = groups[gi].items[i];
      if (when) this.#conditional.push({ el, when });
      if (inFold) el.dataset.inFold = inFold;
    }));

    // folds (Per swirl settings, Per wisp settings): closed until opened, and remembered between visits
    const folds = (() => { try { return JSON.parse(localStorage.getItem('rosie.folds')) || {}; } catch { return {}; } })();
    const showFold = b => {
      const open = !!folds[b.dataset.fold];
      b.setAttribute('aria-expanded', open);
      root.querySelectorAll(`[data-in-fold="${b.dataset.fold}"]`).forEach(el => el.classList.toggle('folded', !open));
    };
    root.querySelectorAll('#controls .fold').forEach(b => {
      showFold(b);
      b.onclick = () => { folds[b.dataset.fold] = !folds[b.dataset.fold]; showFold(b); try { localStorage.setItem('rosie.folds', JSON.stringify(folds)); } catch {} };
    });

    // one group at a time, picked from the nav; remembered between visits
    const showPage = i => {
      root.querySelectorAll('[data-page]').forEach(el => el.classList.toggle('on', el.dataset.page === String(i)));
      root.querySelector('#controls').scrollTop = 0;
      try { localStorage.setItem('rosie.tunePage', i); } catch {}
    };
    root.querySelectorAll('#nav button').forEach(b => b.onclick = () => showPage(b.parentElement.dataset.page));

    // the on/off switch beside each group: off, its values are drawn as 0 (the presets are kept), see GROUP_OFF
    const showOnOff = () => root.querySelectorAll('[data-group]').forEach(el => {
      const on = !!settings.tune.groupOn[el.dataset.group];
      if (el.type === 'checkbox') { el.checked = on; el.closest('.navitem').classList.toggle('off', !on); } else el.classList.toggle('off', !on);
    });
    root.querySelectorAll('#nav input[data-group]').forEach(box => box.addEventListener('change', () => {
      settings.tune.groupOn[box.dataset.group] = box.checked; settings.save(); showOnOff();
      if (box.dataset.group === 'shell') orb.rebuildShell();
    }));
    showOnOff();
    let page = 0; try { page = +localStorage.getItem('rosie.tunePage') || 0; } catch {}
    showPage(Math.min(page, groups.length - 1));

    // steppers: − and + nudge the number by one step
    root.querySelectorAll('.step').forEach(box => {
      const input = box.querySelector('input');
      box.querySelectorAll('button').forEach(b => b.onclick = () => {
        const v = Math.min(+input.max, Math.max(+input.min, +input.value + b.dataset.step * +input.step));
        if (v !== +input.value) { input.value = v; input.dispatchEvent(new Event('input')); }
      });
      input.addEventListener('change', () => { input.value = Math.min(+input.max, Math.max(+input.min, Math.round(+input.value) || +input.min)); input.dispatchEvent(new Event('input')); });
    });

    for (const it of groups.flatMap(g => g.items)) {
      const id = it.slider || it.select;
      const fmt = it.fmt || num;   // a stepper shows its number already: its readout keeps only the words (“· cube”)
      if (id) this.#bindValue(id, $(id), $('o-' + id), it.stepper ? v => fmt(v).replace(/^\d+\s*(·\s*)?/, '') : fmt);
    }

    // The core's light is what makes the rays, so by default the two sliders move together, keeping the ratio they
    // had when the lock was switched on (or when the state was picked). Unlocked, each works alone.
    this.lockRays = $('lockRays');
    this.lockRays.addEventListener('change', () => this.#keepRayRatio());

    // the boost targets: ticks, shared by all states
    for (const box of root.querySelectorAll('[data-flare]')) {
      box.checked = !!settings.tune.flareOn[box.dataset.flare];
      box.addEventListener('change', () => { settings.tune.flareOn[box.dataset.flare] = box.checked; settings.save(); this.#showWhen(); });
    }
    $('boostNow').onclick = () => orb.boost();

    root.querySelectorAll('.states button').forEach(b => b.onclick = () => this.setState(b.dataset.state));
    addEventListener('keydown', e => { const s = STATES[['1', '2', '3'].indexOf(e.key)]; if (s) this.setState(s); });
    $('resetState').onclick = () => { settings.resetState(); this.#showPreset(); };
    $('resetAll').onclick = () => { settings.resetAll(); this.#showPreset(); };
    $('copySettings').onclick = async e => {
      const text = JSON.stringify(settings, null, 2);
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { prompt('Copy the settings (JSON):', text); }
      setTimeout(() => e.target.textContent = 'Copy settings', 1500);
    };
    // settings copied in another window: from the clipboard, or typed into a box where the browser won't let us read it
    $('pasteSettings').onclick = async e => {
      const b = e.target, say = t => { b.textContent = t; setTimeout(() => b.textContent = 'Paste settings', 1500); };
      let text;
      try { text = await navigator.clipboard.readText(); } catch { text = prompt('Paste the settings (JSON):'); }
      if (!text) return;
      try { settings.paste(text); } catch { say('Not valid'); return; }
      location.reload();   // every control, switch and group shows the pasted values
    };
    // demos: ready-made settings (see demos.js), loaded like pasted settings
    const demo = $('demo');
    demo.innerHTML = '<option value="">Pick one…</option>' + DEMOS.map((d, i) => `<option value="${i}" title="${d.about}">${d.name}</option>`).join('');
    demo.onchange = () => {
      const d = DEMOS[+demo.value];
      if (!d) return;
      if (!confirm(`${d.name}: ${d.about}\n\nThis replaces your settings. Copy settings first to keep them.`)) { demo.value = ''; return; }
      settings.loadDemo(d);
      location.reload();
    };
    this.#showPreset();
  }

  /** Show and edit another state; the orb glides to its preset. */
  setState(s) {
    this.settings.editing = s;
    this.root.querySelectorAll('.states button').forEach(b => b.classList.toggle('on', b.dataset.state === s));
    this.root.querySelector('#editing').textContent = title(s);
    this.#showPreset();
  }

  #bindValue(id, el, out, fmt) {
    const { settings } = this;
    const show = () => {
      if (out) out.textContent = fmt(+el.value);
      if (el.type === 'range') el.style.setProperty('--fill', `${(el.value - el.min) / (el.max - el.min) * 100}%`);
    };
    this.#sliders[id] = { el, show };
    let rebuild;
    el.addEventListener('input', () => {
      const v = +el.value; show();
      if (id in settings.tune) {                                   // build settings: the same for every state
        settings.tune[id] = v;
        if (REBUILDS_SHELL.includes(id)) { clearTimeout(rebuild); rebuild = setTimeout(() => this.orb.rebuildShell(), 120); }
      } else {                                                     // the state on screen: change it now, no glide
        settings.set(id, v);
        if (this.lockRays.checked && LINKED.includes(id)) this.#linkRays(id);
      }
      settings.save();
      this.#showWhen();
    });
  }

  #set(id, v) { const s = this.#sliders[id]; s.el.value = v; s.show(); }

  #showPreset() {
    const { tune, target } = this.settings;
    for (const id in this.#sliders) this.#set(id, id in tune ? tune[id] : target[id]);
    this.#keepRayRatio();
    this.#showWhen();
  }

  /** Hide every control that would do nothing under the current settings, and show it again once it would. */
  #showWhen() {
    const { tune, target } = this.settings;
    for (const { el, when } of this.#conditional) el.hidden = !when(target, tune);
  }

  #keepRayRatio() {
    const p = this.settings.target, core = Math.max(p.core, .01);
    for (const id of LINKED) this.#ratios[id] = p[id] / core;
  }

  // the core's light makes the rays and the hem rays: with the lock on, moving any of them moves the others with it
  #linkRays(changed) {
    const p = this.settings.target, { live } = this.settings;
    const maxOf = id => +this.#sliders[id].el.max;
    // one that was at nothing has no ratio to keep: it just takes its new one
    if (changed !== 'core' && this.#ratios[changed] < .01) { this.#keepRayRatio(); return; }
    const core = changed === 'core' ? p.core : p[changed] / Math.max(this.#ratios[changed], .01);
    for (const id of LINKED) {
      if (id === changed) continue;
      p[id] = live[id] = Math.min(maxOf(id), core * this.#ratios[id]);
      this.#set(id, p[id]);
    }
  }
}
