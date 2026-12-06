// The Tune panel, built from the schema (src/rosie/brain/schema.js): the state buttons, one page per group with its
// on/off switch, the response table, and reset / copy / paste / demos. Every slider edits the state on screen (or
// the build, for build values); a thin marker under each slider shows the value she is drawn with right now, after
// the breath, taps and bursts, so you see what the drivers do while you tune.
import { GROUPS, PARAMS, STATES, RESPONSES, DRIVERS, rxKey, num, GROUP_OFF } from '../rosie/brain/schema.js';
import { DEMOS } from './demos.js';

const title = s => s[0].toUpperCase() + s.slice(1);
const ICONS = {
  shell: '<path d="M12 4 3 8.5l9 4.5 9-4.5z"/><path d="m3 12.5 9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>',
  core: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  particles: '<circle cx="12" cy="4" r="1.3"/><circle cx="6" cy="10" r="1.3"/><circle cx="18" cy="10" r="1.3"/><circle cx="12" cy="13" r="1.3"/><circle cx="4" cy="17" r="1.3"/><circle cx="20" cy="17" r="1.3"/><circle cx="12" cy="20" r="1.3"/>',
  wisps: '<path d="M4 18c2-6 6-9 10-8 3 .8 3.6 4.4 1 5.4-2 .8-3.6-1-2.8-2.6"/><path d="M8 21c3-2 7-2 11-6"/>',
  ribbons: '<path d="M3 10c3-3 6-3 9 0s6 3 9 0M3 15c3-3 6-3 9 0s6 3 9 0"/>',
  dust: '<circle cx="5" cy="7" r=".9"/><circle cx="11" cy="4" r=".9"/><circle cx="17" cy="8" r=".9"/><circle cx="8" cy="13" r=".9"/><circle cx="15" cy="14" r=".9"/><circle cx="20" cy="15" r=".9"/><circle cx="6" cy="19" r=".9"/><circle cx="12" cy="20" r=".9"/><circle cx="18" cy="20" r=".9"/>',
  mood: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  pulse: '<path d="M2 12h5l2.5-6 4 13 3-7H22"/>',
  flow: '<circle cx="12" cy="12" r="2.5"/><path d="M12 2v5m0 10v5M9 5l3 3 3-3M9 19l3-3 3 3M7 9c-4 1-4 5 0 6M17 9c4 1 4 5 0 6"/>',
  breath: '<path d="M12 3v7M12 10c-2 0-4 2-5 5-1 3-3 5-4 5 0-6 2-12 6-12M12 10c2 0 4 2 5 5 1 3 3 5 4 5 0-6-2-12-6-12"/>',
  physics: '<circle cx="7" cy="16" r="4"/><path d="M11 13l6-6M14 7h3v3M3 5h4M2 9h3"/>',
  electric: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
  responses: '<circle cx="5" cy="12" r="2.2"/><path d="M7.2 12h3M13 6h8M13 12h8M13 18h8M10 12l3-6M10 12l3 6"/>',
  backdrop: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M4.5 7.5h15M4.5 16.5h15"/>',
  performance: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;
const LINKED = ['core', 'rays', 'hemRays'];   // the sliders the ray lock keeps together

function itemHTML(it) {
  if (it.key && it.options) return `<label class="row">${it.label} <select id="${it.key}">${it.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  if (it.key && it.stepper) return `<div class="row stepper"><span>${it.label}</span><div class="stepval"><output id="o-${it.key}"></output><div class="step"><button type="button" data-step="-1" aria-label="Fewer">−</button><input id="${it.key}" type="number" min="${it.min}" max="${it.max}" step="${it.step}"><button type="button" data-step="1" aria-label="More">+</button></div></div></div>`;
  if (it.key) return `<label class="slider">${it.label} <output id="o-${it.key}"></output><input id="${it.key}" type="range" min="${it.min}" max="${it.max}" step="${it.step}"><i class="live"></i></label>`;
  if (it.sub) return `<div class="sub">${it.sub}${it.hint ? ` <span>${it.hint}</span>` : ''}</div>`;
  if (it.note) return `<div class="note">${it.note}</div>`;
  if (it.lockRays) return `<label class="check"><input id="lockRays" type="checkbox" checked> ${it.lockRays}</label>`;
  if (it.button) return `<div class="actions inline"><button id="${it.button}" type="button">${it.label}</button></div>`;
  if (it.fold) return `<button type="button" class="fold" data-fold="${it.fold}" aria-expanded="false">${it.label}</button>`;
  if (it.responses) return `<div class="drivers">${DRIVERS.map(([d, l]) => `<div class="driver"><span>${l}</span><i data-driver="${d}"></i></div>`).join('')}</div>
    <div class="rx"><div class="rxhead"><span></span>${DRIVERS.map(([, l]) => `<span>${l}</span>`).join('')}</div>
    ${RESPONSES.map(({ row, label }) => `<div class="rxrow"><span>${label}</span>${DRIVERS.map(([d]) =>
      `<label class="rxcell" title="${label} · ${d}"><input id="${rxKey(row, d)}" type="range" min="0" max="4" step=".01"><output id="o-${rxKey(row, d)}"></output></label>`).join('')}</div>`).join('')}</div>`;
  throw new Error(`Unknown control: ${JSON.stringify(it)}`);
}
// a page's items in order, with a fold's items after its header, each marked with its fold
const pageItems = g => g.items.flatMap(it => it.fold ? [it, ...it.items.map(x => ({ ...x, inFold: it.fold }))] : [it]);

export class Panel {
  #inputs = {};      // key -> { el, out, show }
  #ratios = {};
  #conditional = [];

  /**
   * @param root   the .app element (state buttons, #nav, #controls, #editing, the footer buttons)
   * @param rosie  a Rosie (see src/rosie/Rosie.js)
   */
  constructor(root, rosie) {
    this.root = root; this.rosie = rosie; this.settings = rosie.settings;
    const S = this.settings, $ = id => root.querySelector('#' + id);
    root.querySelector('#nav').innerHTML = GROUPS.map((g, i) =>
      `<div class="navitem" data-page="${i}">${g.id in GROUP_OFF ? `<label class="switch" title="Switch ${g.label} on or off"><input type="checkbox" data-group="${g.id}" aria-label="${g.label} on"><i></i></label>` : '<span class="switch"></span>'}` +
      `<button type="button" role="tab">${icon(g.icon)}<span>${g.label}</span></button></div>`).join('');
    root.querySelector('#controls').innerHTML = GROUPS.map((g, i) =>
      `<section class="page" data-page="${i}" data-group="${g.id}" role="tabpanel">${pageItems(g).map(it =>
        itemHTML(it).replace(/^<(\w+)/, `<$1 data-item${it.inFold ? ` data-in-fold="${it.inFold}"` : ''}`)).join('')}</section>`).join('');
    GROUPS.forEach((g, i) => {
      const els = root.querySelectorAll(`.page[data-page="${i}"] > [data-item]`);
      pageItems(g).forEach((it, j) => { if (it.when) this.#conditional.push({ el: els[j], when: it.when }); });
    });

    // folds: closed until opened, remembered between visits
    const folds = (() => { try { return JSON.parse(localStorage.getItem('rosie.folds')) || {}; } catch { return {}; } })();
    const showFold = b => { const open = !!folds[b.dataset.fold]; b.setAttribute('aria-expanded', open); root.querySelectorAll(`[data-in-fold="${b.dataset.fold}"]`).forEach(el => el.classList.toggle('folded', !open)); };
    root.querySelectorAll('#controls .fold').forEach(b => { showFold(b); b.onclick = () => { folds[b.dataset.fold] = !folds[b.dataset.fold]; showFold(b); try { localStorage.setItem('rosie.folds', JSON.stringify(folds)); } catch {} }; });

    // one page at a time, remembered
    const showPage = i => {
      root.querySelectorAll('[data-page]').forEach(el => el.classList.toggle('on', el.dataset.page === String(i)));
      root.querySelector('#controls').scrollTop = 0;
      this.page = +i;
      try { localStorage.setItem('rosie.tunePage', i); } catch {}
    };
    root.querySelectorAll('#nav button').forEach(b => b.onclick = () => showPage(b.parentElement.dataset.page));
    let page = 0; try { page = +localStorage.getItem('rosie.tunePage') || 0; } catch {}
    showPage(Math.min(page, GROUPS.length - 1));

    // the group switches
    root.querySelectorAll('#nav input[data-group]').forEach(box => box.addEventListener('change', () => S.setGroup(box.dataset.group, box.checked)));

    // steppers
    root.querySelectorAll('.step').forEach(box => {
      const input = box.querySelector('input');
      box.querySelectorAll('button').forEach(b => b.onclick = () => {
        const v = Math.min(+input.max, Math.max(+input.min, +input.value + b.dataset.step * +input.step));
        if (v !== +input.value) { input.value = v; input.dispatchEvent(new Event('input')); }
      });
      input.addEventListener('change', () => { input.value = Math.min(+input.max, Math.max(+input.min, Math.round(+input.value) || +input.min)); input.dispatchEvent(new Event('input')); });
    });

    for (const key in PARAMS) {
      const el = $(key);
      if (!el) continue;
      const p = PARAMS[key], out = $('o-' + key), fmt = p.fmt || num;
      const read = p.stepper ? v => fmt(v).replace(/^\d+\s*(·\s*)?/, '') : fmt;
      const show = () => {
        if (out) out.textContent = read(+el.value);
        if (el.type === 'range') el.style.setProperty('--fill', `${(el.value - el.min) / (el.max - el.min) * 100}%`);
      };
      this.#inputs[key] = { el, show, live: el.parentElement.querySelector('.live') };
      el.addEventListener('input', () => {
        show();
        S.set(key, +el.value);
        if (this.lockRays?.checked && LINKED.includes(key)) this.#linkRays(key);
      });
    }

    this.lockRays = $('lockRays');
    this.lockRays.addEventListener('change', () => this.#keepRayRatio());
    $('burstNow').onclick = () => rosie.burst();
    root.querySelectorAll('.states button').forEach(b => b.onclick = () => rosie.setState(b.dataset.state));
    addEventListener('keydown', e => {
      if (e.target.closest?.('input, select, textarea')) return;
      const s = STATES[['1', '2', '3'].indexOf(e.key)]; if (s) rosie.setState(s);
      if (e.key === 'b') rosie.burst();
    });
    $('resetState').onclick = () => S.resetState();
    $('resetAll').onclick = () => { if (confirm('Reset every state and the build to the defaults?')) S.resetAll(); };
    $('copySettings').onclick = async e => {
      const text = JSON.stringify(S, null, 2);
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { prompt('Copy the settings (JSON):', text); }
      setTimeout(() => e.target.textContent = 'Copy settings', 1500);
    };
    $('pasteSettings').onclick = async e => {
      const b = e.target, say = t => { b.textContent = t; setTimeout(() => b.textContent = 'Paste settings', 1500); };
      let text;
      try { text = await navigator.clipboard.readText(); } catch { text = prompt('Paste the settings (JSON, from v2 or v1):'); }
      if (!text) return;
      try { S.load(text); say('Pasted'); } catch { say('Not valid'); }
    };
    const demo = $('demo');
    demo.innerHTML = '<option value="">Pick one…</option>' + DEMOS.map((d, i) => `<option value="${i}" title="${d.about}">${d.name}</option>`).join('');
    demo.onchange = () => {
      const d = DEMOS[+demo.value];
      if (d && confirm(`${d.name}: ${d.about}\n\nThis replaces your settings. Copy settings first to keep them.`)) S.load({ presets: { idle: d.preset, working: d.preset }, tune: d.tune });
      demo.value = '';
    };
    if (S.imported) {
      const n = document.createElement('div');
      n.className = 'note imported';
      n.textContent = 'Your settings from Rosie v1 were carried over (the breathing sliders are now under Responses).';
      root.querySelector('#controls').prepend(n);
    }

    S.onChange(what => {
      if (what === 'state' || what === 'all' || what.startsWith('group:')) this.#show();
      else this.#showWhen();
    });
    this.#show();
    this.#tick();
  }

  #set(key, v) { const i = this.#inputs[key]; if (i) { i.el.value = v; i.show(); } }

  #show() {
    const S = this.settings;
    for (const key in this.#inputs) this.#set(key, S.get(key));
    this.root.querySelectorAll('.states button').forEach(b => b.classList.toggle('on', b.dataset.state === S.state));
    this.root.querySelector('#editing').textContent = title(S.state);
    this.root.querySelectorAll('[data-group]').forEach(el => {
      const on = S.groupOn[el.dataset.group] !== false;
      if (el.type === 'checkbox') { el.checked = on; el.closest('.navitem').classList.toggle('off', !on); }
      else if (el.classList.contains('page')) el.classList.toggle('off', !on);
    });
    this.#keepRayRatio();
    this.#showWhen();
  }

  #showWhen() {
    const { target, build } = this.settings;
    for (const { el, when } of this.#conditional) if (el) el.hidden = !when(target, build);
  }

  #keepRayRatio() { const p = this.settings.target, core = Math.max(p.core, .01); for (const id of LINKED) this.#ratios[id] = p[id] / core; }
  #linkRays(changed) {
    const S = this.settings, p = S.target;
    if (changed !== 'core' && this.#ratios[changed] < .01) { this.#keepRayRatio(); return; }
    const core = changed === 'core' ? p.core : p[changed] / Math.max(this.#ratios[changed], .01);
    for (const id of LINKED) {
      if (id === changed) continue;
      const v = Math.min(PARAMS[id].max, core * this.#ratios[id]);
      S.set(id, v); this.#set(id, v);
    }
  }

  // the live markers and the driver bars, ten times a second, for the page on screen
  #tick() {
    setInterval(() => {
      const F = this.rosie.brain.frame;
      if (!F) return;
      const page = this.root.querySelector('.page.on');
      if (!page || this.root.classList.contains('notune')) return;
      for (const el of page.querySelectorAll('input[type=range]')) {
        const i = this.#inputs[el.id], p = PARAMS[el.id];
        if (!i?.live || p.build) continue;
        const v = F.v[el.id];
        i.live.style.setProperty('--at', `${Math.min(1, Math.max(0, (v - p.min) / (p.max - p.min))) * 100}%`);
        i.live.classList.toggle('moved', Math.abs(v - F.target[el.id]) > (p.max - p.min) * .004);
      }
      for (const el of page.querySelectorAll('[data-driver]')) {
        const d = F.drivers[el.dataset.driver];
        el.style.setProperty('--at', `${Math.min(1, Math.abs(d) / 1.5) * 100}%`);
        el.classList.toggle('neg', d < 0);
      }
    }, 100);
  }
}
