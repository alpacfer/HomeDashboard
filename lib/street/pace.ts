// When the street paints, and what time it is when it does. Pure: the page
// hands in the browser's frame timestamps and clocks.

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
const FIRST_TRY_MS = 10_000;
const LAST_TRY_MS = 600_000;

// How often to paint. A steady 20 looks smoother than a 30 that keeps missing,
// so every rate is a whole number of the screen's own refreshes, and the test
// of a rate is whether its frames arrive on time. That counts what the script
// cannot see: compositing, the graphics driver, a data refresh. A faster rate
// is tried again when the work would fit, after a wait that doubles each time
// the try fails, so a device on the edge of two rates settles on the lower.
export class StreetCadence {
  private level = 0;
  private refresh = 1000 / 60;
  private every = 2;
  private painted = -Infinity;
  private called = 0;
  private idle = false;
  private gaps: number[] = [];
  private work = 0;
  private late = 0;
  private since = 0;
  private judging = 0;
  private wait = FIRST_TRY_MS;
  private tried = false;
  private frozen = false;

  get rate() { return 1000 / (this.every * this.refresh); }
  get hertz() { return 1000 / this.refresh; }

  due(stamp: number, reduced: boolean) {
    if (this.idle) this.listen(stamp - this.called);
    this.called = stamp;
    const gap = stamp - this.painted;
    const resumed = reduced !== this.frozen || gap > 2000;
    // The nearest refresh, counted from the last paint. Making up for a late
    // frame with a short one would be a second hitch.
    this.idle = !resumed && gap < (reduced ? 1000 : this.every * this.refresh) - this.refresh / 2;
    if (this.idle) return false;
    this.painted = stamp;
    this.frozen = reduced;
    if (resumed) {
      // The first frames after a pause are slow on any device.
      this.since = stamp;
      this.judging = stamp + 3000;
      this.late = 0;
    } else if (!reduced && stamp > this.judging) this.judge(stamp, gap);
    return true;
  }

  record(milliseconds: number) {
    if (!this.frozen) this.work += (Math.min(100, milliseconds) - this.work) / 30;
  }

  private judge(stamp: number, gap: number) {
    // Six late frames in a row, or one in twenty for some seconds: work a little
    // over the limit slips by a refresh only now and then, and that shows.
    this.late += (Number(gap > (this.every + 0.5) * this.refresh) - this.late) / 150;
    if (this.late > 0.039 && this.level < RATES.length - 1) {
      if (this.tried) this.wait = stamp - this.since > 120_000 ? FIRST_TRY_MS : Math.min(LAST_TRY_MS, this.wait * 2);
      this.change(stamp, this.level + 1);
    } else if (
      this.level && stamp - this.since > this.wait &&
      this.work < 0.9 * this.refreshes(this.level - 1) * this.refresh
    ) this.change(stamp, this.level - 1);
  }

  private change(stamp: number, level: number) {
    this.tried = level < this.level;
    this.level = level;
    this.every = this.refreshes(level);
    this.since = stamp;
    this.judging = stamp + 500;
    this.late = 0;
  }

  // Refreshes per frame: 2, 3 and 4 at 60 Hz and at 50, always one more than
  // the rate before.
  private refreshes(level: number) {
    let every = 0;
    for (let i = 0; i <= level; i++) every = Math.max(every + 1, Math.ceil(this.hertz / RATES[i] - 0.2));
    return every;
  }

  // After a callback that did nothing the next one comes a refresh later, bar
  // the odd delay. Televisions run at 50 Hz as well as 60.
  private listen(gap: number) {
    if (gap < 4 || gap > 45 || this.gaps.push(gap) < 31) return;
    this.refresh = this.gaps.sort((a, b) => a - b)[15];
    this.gaps.length = 0;
    this.every = this.refreshes(this.level);
  }
}
