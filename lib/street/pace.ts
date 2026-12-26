// How often the street paints and how large, and what time it is when it does. Pure: the
// page hands in the browser's frame timestamps and clocks. For which moment a picture is
// made, and when it comes on, is in ./reel.
import type { Quality } from '@/lib/shared/debug-flags';

// Past this the clock was set or the device slept. The street cuts to the new
// time. It is as long as the physics and the camera need to start afresh.
const CUT_MS = 1000;
// Within this the two clocks agree. Date.now() only counts whole milliseconds.
const SLACK_MS = 20;

// One timeline for everything that moves. It runs on the timestamps of the
// frames, which are as even as the screen, and is held to the wall clock: an
// animation callback starts a little late by a different amount every time, and
// a street that reads Date.now() there shudders by that amount.
export class StreetClock {
  now = 0;
  seconds = 0;
  private start = 0;
  private offset?: number;
  private stamp = 0;

  // `wall` is Date.now() and `running` is performance.now(), read together, so
  // the lateness of the callback cancels out between them.
  tick(stamp: number, wall: number, running: number) {
    const offset = wall - running;
    if (this.offset === undefined) {
      this.offset = offset;
      this.start = stamp + offset;
    }
    const error = offset - this.offset;
    if (Math.abs(error) > CUT_MS) {
      this.offset = offset;
      // The street never runs backwards. A clock set back is a cut forwards.
      if (error < 0) this.start = stamp + offset - this.seconds * 1000 - (stamp - this.stamp) - 2 * CUT_MS;
    } else if (Math.abs(error) > SLACK_MS) {
      // Catch up at a twentieth of real speed, which nobody can see.
      const most = (stamp - this.stamp) / 20;
      this.offset += Math.max(-most, Math.min(most, error - Math.sign(error) * SLACK_MS));
    }
    this.stamp = stamp;
    this.now = stamp + this.offset;
    this.seconds = Math.max(0, (this.now - this.start) / 1000);
    return this;
  }
}

const RATES = [30, 20, 15];
// The first frames are slow on any device: for a few seconds after a pause, and
// for longer when the page has only just been loaded and its code runs cold.
// Judged by those, a stick that is fast enough would begin with the small picture.
const COLD_MS = 10_000, WARM_MS = 3000;
const FIRST_TRY_MS = 10_000;
const LAST_TRY_MS = 600_000;
// A better step that held for so long was worth it, and is tried again as soon as before.
const HELD_MS = 30_000;
// How much of a frame the work may fill for a faster rate to be tried, and for
// the full picture: that is half as much work again as the small one.
const FASTER = 0.9, SHARPER = 0.65;
// With no more pictures in hand than this, and the usual one taking all of its time, they are
// about to run out. The smaller size takes a few pictures to come: these are for that.
const FEW = 3;

// `rate` is a place in RATES.
type Step = { rate: number; full: boolean };

// How often to paint, and how large. A device that falls behind first gives up
// the full picture, 640 x 360 for 320 x 180, and only then the rate: 30 frames a
// second matter more than small pixels.
//
// A steady 20 looks smoother than a 30 that keeps missing, so every rate is a
// whole number of the screen's own refreshes, and the test of a step is whether
// its pictures come on in time. That counts what the script cannot see: compositing,
// the graphics driver, a data refresh. A few are made ahead, so a single slow one is
// not late: they are when the usual one takes too long. The size goes before any is late,
// when there are only a few left in hand and those that are made do not keep up. A better step is tried again
// when the work would fit, after a wait of its own that doubles each time the try
// fails, so a device on the edge of two steps settles on the lower.
export class StreetCadence {
  private readonly steps: Step[];
  private readonly waits: number[];
  private level = 0;
  private refresh = 1000 / 60;
  private every = 2;
  private painted = -Infinity;
  private work = 0;
  private late = 0;
  private since = 0;
  private judging = 0;
  private tried = false;
  private frozen = false;
  // The size asked for is not on screen yet. A larger one waits until the camera moves.
  private waiting = false;

  // `quality` holds the picture at one size, and only the rate gives way.
  constructor(quality: Quality | null = null) {
    const at = (full: boolean) => RATES.map((_, rate) => ({ rate, full }));
    this.steps = quality ? at(quality === 'full') : [{ rate: 0, full: true }, ...at(false)];
    this.waits = this.steps.map(() => FIRST_TRY_MS);
  }

  // Whether to paint the full picture, as soon as that can be done unseen.
  get full() { return this.steps[this.level].full; }
  get rate() { return 1000 / (this.every * this.refresh); }
  get hertz() { return 1000 / this.refresh; }

  // How many refreshes of the screen a picture stays, and how long one of those is.
  get stays() { return this.every; }
  get beat() { return this.refresh; }

  // The screen says how long a refresh takes. Televisions run at 50 Hz as well as 60.
  heard(refresh: number) {
    if (refresh === this.refresh) return;
    this.refresh = refresh;
    this.every = this.refreshes(this.steps[this.level].rate);
  }

  // A picture has come on. `reduced` is whether they are only wanted once a second, and
  // `left` how many are in hand after it.
  shown(stamp: number, reduced = false, left = Infinity) {
    const gap = stamp - this.painted, resumed = reduced !== this.frozen || gap > 2000;
    this.painted = stamp;
    this.frozen = reduced;
    if (resumed) {
      this.since = stamp;
      this.judging = stamp + (gap === Infinity ? COLD_MS : WARM_MS);
      this.late = 0;
    } else if (!reduced && stamp > this.judging) this.judge(stamp, gap, left);
  }

  // What a frame cost, and whether it was the full picture.
  record(milliseconds: number, full = this.full) {
    if (this.frozen) return;
    this.work += (Math.min(100, milliseconds) - this.work) / 30;
    if (!this.waiting || full !== this.full) return;
    this.waiting = false;
    this.settle(this.painted);
  }

  private judge(stamp: number, gap: number, left: number) {
    // The smaller picture is on its way.
    if (this.waiting && !this.full) return;
    // Six late frames in a row, or one in twenty for some seconds: work a little
    // over the limit slips by a refresh only now and then, and that shows.
    this.late += (Number(gap > (this.every + 0.5) * this.refresh) - this.late) / 150;
    const { level, steps, waits } = this, smaller = steps[level + 1]?.rate === steps[level].rate;
    const short = smaller && left <= FEW && this.work > FASTER * this.every * this.refresh;
    if ((this.late > 0.039 || short) && level < steps.length - 1) {
      // A try that was still waiting for that has not failed.
      if (this.tried && !this.waiting)
        waits[level] = stamp - this.since > HELD_MS ? FIRST_TRY_MS : Math.min(LAST_TRY_MS, waits[level] * 2);
      this.change(stamp, level + 1);
    } else if (level && stamp - this.since > waits[level - 1]) {
      const { rate, full } = steps[level - 1], share = full === this.full ? FASTER : SHARPER;
      if (this.work < share * this.refreshes(rate) * this.refresh) this.change(stamp, level - 1);
    }
  }

  private change(stamp: number, level: number) {
    // Back from a size that never came on screen, there is nothing to wait for.
    this.waiting = this.steps[level].full !== this.full && !this.waiting;
    this.tried = level < this.level;
    this.level = level;
    this.every = this.refreshes(this.steps[level].rate);
    this.settle(stamp);
  }

  private settle(stamp: number) {
    this.since = stamp;
    this.judging = stamp + 500;
    this.late = 0;
  }

  // Refreshes per frame: 2, 3 and 4 at 60 Hz and at 50, always one more than
  // the rate before.
  private refreshes(rate: number) {
    let every = 0;
    for (let i = 0; i <= rate; i++) every = Math.max(every + 1, Math.ceil(this.hertz / RATES[i] - 0.2));
    return every;
  }
}
