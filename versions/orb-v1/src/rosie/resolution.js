// Auto resolution: how many pixels the orb is drawn at, lowered when the frames come too slowly and raised again
// when there is room. Most of the work is per pixel (the bloom, the ray masks and haze, the scarf and the sprites
// themselves), so on a phone at 2x this is where the frame time goes.
//
// Every second it looks at the frame rate. Two slow seconds in a row: one step down. After a step down it checks the
// next two seconds: if it got no faster, the pixels weren't the problem (the phone is busy elsewhere), so it goes back
// up and stays there. After fifteen good seconds it tries one step up; if that is slow again it goes back down and
// doesn't try that step again (nor if it passed but turned slow later).
const STEPS = [2, 1.75, 1.5, 1.25, 1, .75];

export class Resolution {
  constructor(max = Math.min(devicePixelRatio || 1, 2)) {
    this.levels = [max, ...STEPS.filter(s => s < max - .01)];
    this.level = 0;
    this.top = 0;                              // don't raise above this (a raise there was slow)
    this.bottom = this.levels.length - 1;      // don't lower below this (lowering there didn't help)
    this.frames = 0; this.time = 0; this.skip = 3;
    this.slow = 0; this.good = 0; this.check = null; this.raised = -1;
  }

  get ratio() { return this.levels[this.level]; }

  /** Count a frame of dt seconds; returns the pixel ratio to draw at. */
  update(dt) {
    if (dt > .25) { this.frames = 0; this.time = 0; return this.ratio; }   // a hidden tab or a stall, not a frame rate
    this.frames++; this.time += dt;
    if (this.time < 1) return this.ratio;
    const fps = this.frames / this.time;
    this.frames = 0; this.time = 0;
    if (this.skip > 0) { this.skip--; return this.ratio; }   // the first seconds, and the second after a change
    // 54 fps. A screen held at 30 Hz (power saving) never gets there, but no step down makes it faster either, so
    // the first one is undone and it stays sharp.
    const target = 54;

    if (this.check) {
      const c = this.check;
      c.sum += fps;
      if (--c.left > 0) return this.ratio;
      const after = c.sum / 2;
      if (c.down && after < c.before * 1.06) { this.bottom = this.level = c.from; this.skip = 1; }   // no faster: undo
      else if (!c.down && after < target) { this.top = this.level = c.from; this.skip = 1; }        // too slow: back down
      else if (!c.down) this.raised = this.level;
      this.check = null; this.slow = this.good = 0;
      return this.ratio;
    }

    if (fps < target) { this.slow++; this.good = 0; } else { this.good++; this.slow = 0; }
    if (this.slow >= 2 && this.level < this.bottom) {
      if (this.level === this.raised) this.top = this.level + 1;   // raised to, then slow after all: not again
      this.#move(+1, fps);
    }
    else if (this.good >= 15 && this.level > this.top) this.#move(-1, fps);
    return this.ratio;
  }

  #move(by, fps) {
    this.check = { from: this.level, before: fps, down: by > 0, left: 2, sum: 0 };
    this.level += by;
    this.skip = 1; this.slow = this.good = 0;
  }
}
