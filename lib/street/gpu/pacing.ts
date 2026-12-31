// How often the street is worked out, and how large and how often it is drawn, by what the
// device manages. The two have nothing to do with each other: the page works out moments, and
// the graphics chip draws the pictures between them (./timeline).

// Moments a second, from the most to the fewest, and how much of its time the page may take for
// them. The rest is for the clock, the weather, the bus times and whatever the browser does.
const RATES = [30, 20, 15], SHARE = 0.4, SLOWER = 0.55;
// How many milliseconds of the street are ready ahead of the screen. The dearest moment there is
// takes a quarter of a second on the stick, and nobody presses a button that has to be answered.
const LEAD = 420;
// When the screen runs behind the clock on the wall the street catches up at this part of its
// speed, and past so many milliseconds it is a pause: then it goes on from now.
const CATCH = 0.05, PAUSE = 1000;
// Nothing has come on for so long, but the page is awake: the screen is not. Wait for it.
const SILENT = 1200;

export class Moments {
  private at = 0;
  private rate = RATES.length - 1;
  private cost = 0;
  private made = 0;
  // The clock of the timeline when it was last heard of, and when that was.
  private t = 0;
  private heard = -Infinity;
  // From the clock of the timeline to that of the page.
  private offset?: number;

  get every() {
    return 1000 / RATES[this.rate];
  }
  get perSecond() {
    return RATES[this.rate];
  }

  // The screen was at `t` when the clock of the page was at `stamp`.
  on(t: number, stamp: number) {
    this.t = t;
    this.heard = stamp;
  }

  // The next moment to work out: where it is on the timeline, and when that will be on. Nothing
  // if there are enough of them.
  next(now: number): { at: number; stamp: number } | undefined {
    const begun = this.heard > -Infinity, since = Math.max(0, now - this.heard);
    // Before anything has come on, no more than the screen begins with.
    if (this.at - (begun ? this.t + Math.min(since, SILENT) : 0) > LEAD) return undefined;
    const at = this.made ? this.at : 0, wanted = begun ? this.heard - this.t : now + LEAD / 2;
    if (this.offset === undefined || Math.abs(wanted - this.offset) > PAUSE) this.offset = wanted;
    else if (begun) {
      const most = this.every * CATCH;
      this.offset += Math.max(-most, Math.min(most, wanted - this.offset));
    }
    this.at = at + this.every;
    return { at, stamp: at + this.offset };
  }

  // What it took to work one out.
  took(milliseconds: number) {
    this.made++;
    // The first ones are of code that has never run before.
    this.cost += (Math.min(120, milliseconds) - this.cost) / Math.min(40, this.made);
    if (this.made % 40) return;
    if (this.rate && this.cost < (SHARE * 1000) / RATES[this.rate - 1]) this.rate--;
    else if (this.rate < RATES.length - 1 && this.cost > (SLOWER * 1000) / RATES[this.rate]) this.rate++;
  }

  // Everything that was on its way is gone.
  lose() {
    this.at = this.made = 0;
    this.t = 0;
    this.heard = -Infinity;
    this.offset = undefined;
  }
}

// How large the street is drawn, and on how many refreshes of the screen in a row a picture
// stays. First it gives up every second picture, because thirty a second between which everybody
// glides are nearly as smooth, and only then its size. Never less than thirty.
type Step = { width: number; height: number; rate: number };
export const STEPS: readonly Step[] = [
  { width: 1280, height: 720, rate: 60 }, { width: 1280, height: 720, rate: 30 }, { width: 960, height: 540, rate: 30 }, { width: 640, height: 360, rate: 30 },
];
// So many milliseconds at the start are no judge of anything: the chip gets its programs and the
// whole street. How many pictures are looked at together, and how many of them may be late.
const COLD = 6000, WARM = 1500, LOOKED = 90, LATE = 0.07;
// What a refresh takes on the screens there are, the slowest first.
const SCREENS = [1000 / 50, 1000 / 60, 1000 / 120];
const FIRST_TRY = 30_000, LAST_TRY = 1_200_000, HELD = 120_000;

export class Ladder {
  private readonly waits = STEPS.map(() => FIRST_TRY);
  private stamp = -Infinity;
  private drawn = -Infinity;
  private begun = -Infinity;
  private since = 0;
  private seen = 0;
  private late = 0;
  private tried = false;
  private readonly gaps: number[] = [];
  refresh = 1000 / 60;

  // `least` and `most` hold it between two of the steps.
  constructor(private level = 0, private readonly least = 0, private readonly most = STEPS.length - 1) {
    this.level = Math.max(least, Math.min(most, level));
  }

  get step() {
    return STEPS[this.level];
  }
  get every() {
    return Math.max(1, Math.round(1000 / this.step.rate / this.refresh - 0.2));
  }

  // At a refresh of the screen: whether there is a new picture on this one.
  turn(stamp: number): boolean {
    const gap = stamp - this.stamp;
    this.stamp = stamp;
    if (gap > 500) {
      this.settle(stamp, this.begun === -Infinity ? COLD : WARM);
      if (this.begun === -Infinity) this.begun = stamp;
      this.drawn = stamp;
      return true;
    }
    this.listen(gap);
    const away = stamp - this.drawn, due = this.every * this.refresh;
    if (away < due - this.refresh / 2) return false;
    this.drawn = stamp;
    this.judge(stamp, away > due + this.refresh / 2);
    return true;
  }

  // Televisions run at 50 as well as at 60. A chip that is behind makes the gaps longer and never
  // shorter, so the short ones say what the screen does. One that is always behind makes every gap two
  // refreshes long or three: it is the screen that goes into them.
  private listen(gap: number) {
    if (gap < 4 || this.gaps.push(gap) < 40) return;
    const short = this.gaps.sort((a, b) => a - b)[4], off = (one: number) => Math.abs(short - one * Math.max(1, Math.round(short / one)));
    this.gaps.length = 0;
    const best = Math.min(...SCREENS.map(off));
    this.refresh = SCREENS.find((one) => off(one) < best + 1)!;
  }

  private judge(stamp: number, late: boolean) {
    if (stamp < this.since) return;
    this.seen++;
    this.late += Number(late);
    if (this.seen < LOOKED && this.late < 0.25 * LOOKED) return;
    const bad = this.late > LATE * this.seen, { level, waits } = this;
    this.seen = this.late = 0;
    if (bad && level < this.most) {
      if (this.tried) waits[level] = stamp - this.since > HELD ? FIRST_TRY : Math.min(LAST_TRY, waits[level] * 2);
      this.change(stamp, level + 1);
    } else if (!bad && level > this.least && stamp - this.since > waits[level - 1]) this.change(stamp, level - 1);
  }

  private change(stamp: number, level: number) {
    this.tried = level < this.level;
    this.level = level;
    this.settle(stamp, WARM);
  }

  private settle(stamp: number, wait: number) {
    this.since = stamp + wait;
    this.seen = this.late = 0;
  }
}
