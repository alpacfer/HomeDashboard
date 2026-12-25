// What has been on lately. Whatever was shown a moment ago, who it was about, where that was
// and from which angle counts against showing it again, and whatever has not been seen for a
// while counts for it. It also keeps the time shared between the square, where the display
// hangs, and the town, and has the station and the Lidl at the end of it seen often.
import { EDGE } from '@/lib/street/land';
import type { AngleName } from './angles';
import { clamp, type Offer, type Rig } from './stage';

// What a shot loses for being of the same family as the last one or the one before that, for
// being the very same kind, and for being about the same one, unless it is a story.
const ALIKE = 34, NEARLY = 9, SAME = 26, AGAIN = 40;
// What it gains for not having been seen for a while, a second of that at a time.
const MISSED = 21, EVERY = 13;
// How long a flight or a place stays stale, in seconds, and what it loses. Another police car
// is not the same one, but it is one more: that wears off sooner.
const STALE = 420, OLD = 34, SORT = 150, MORE = 14;
// How near two places are the same one, and what that costs.
const NEAR = 60, HERE = 9;
// From how near a flight goes over the same roofs as another, whoever it is to.
const ROOFS = 150;
// How much of the time the square has by right, over how many seconds that is counted, and how
// much a shot may gain or lose for it.
const SQUARE = 0.27, OVER = 210, TILT = 24;

// The end of the way: the station, the Lidl and what lies between them.
const VANGEDE = { x: -772, z: -646, reach: 118 } as const;
export const atVangede = (x: number, z: number) => Math.hypot(x - VANGEDE.x, z - VANGEDE.z) < VANGEDE.reach;
// How much of all the time is spent there, if there is anything to see, and what a shot from
// there gains at the most while it is less. On the way between the two a shot loses half of that.
const THERE = 0.65, DRAW = 30;

type Take = { family: Rig['family']; rig: string; about: string; where?: { x: number; z: number } };

const sortOf = (about: string) => about.split(':', 1)[0];

export class Shown {
  private readonly takes: Take[] = [];
  private readonly rigs = new Map<string, number>();
  private readonly abouts = new Map<string, number>();
  private readonly sorts = new Map<string, number>();
  private readonly angles = new Map<AngleName, number>();
  // Where the last flights began.
  private readonly flown: { x: number; z: number; t: number }[] = [];
  private share = SQUARE;
  private there = THERE;
  private t = 0;

  forget() {
    this.takes.length = 0;
    this.rigs.clear();
    this.abouts.clear();
    this.sorts.clear();
    this.angles.clear();
    this.flown.length = 0;
    this.share = SQUARE;
    this.there = THERE;
  }

  // The camera is here, for so long.
  tick(t: number, dt: number, x: number, z = 0) {
    const part = Math.min(1, dt / OVER);
    this.t = t;
    this.share += (Number(x > EDGE) - this.share) * part;
    this.there += (Number(atVangede(x, z)) - this.there) * part;
  }
  // How much of the last minutes was on the square.
  get square() {
    return this.share;
  }

  begin({ rig, family, about, where }: Offer) {
    const { takes, t } = this;
    takes.push({ rig, family, about, where });
    if (takes.length > 6) takes.shift();
    this.rigs.set(rig, t);
    this.abouts.delete(about);
    this.abouts.set(about, t);
    this.sorts.set(sortOf(about), t);
    if (family === 'flight' && where) {
      this.flown.push({ ...where, t });
      if (this.flown.length > 6) this.flown.shift();
    }
    // Those who drive by are a different one each time.
    if (this.abouts.size > 60) this.abouts.delete(this.abouts.keys().next().value!);
  }
  // What a take has come to since it began: a long one ends in another way than it begins.
  now(family: Rig['family']) {
    const last = this.takes[this.takes.length - 1];
    if (last) last.family = family;
  }
  // A shot that stands still: nothing is like it.
  rest() {
    this.takes.push({ family: 'tripod', rig: 'still', about: 'still' });
    if (this.takes.length > 6) this.takes.shift();
  }

  // For how many seconds a kind of shot, or somebody, has not been seen.
  since = (rig: string) => this.t - (this.rigs.get(rig) ?? -Infinity);
  told = (about: string) => this.takes.slice(-4).some((take) => take.about === about);
  // The same of an angle within a long take, and that it is on now.
  readonly unseen = (angle: AngleName) => this.t - (this.angles.get(angle) ?? -Infinity);
  readonly seen = (angle: AngleName) => {
    this.angles.set(angle, this.t);
  };

  // What an offer gains or loses for all this.
  bias({ rig, family, about, story, where, hot }: Offer) {
    const { takes, t } = this, last = takes[takes.length - 1], before = takes[takes.length - 2];
    let sum = Math.min(MISSED, this.since(rig) / EVERY);
    if (last?.family === family) sum -= ALIKE;
    else if (before?.family === family) sum -= NEARLY;
    if (last?.rig === rig) sum -= SAME;
    if (!story) {
      const again = takes.slice(-4).findIndex((take) => take.about === about);
      sum -= MORE * clamp(1 - (t - (this.sorts.get(sortOf(about)) ?? -Infinity)) / SORT);
      if (again >= 0) sum -= AGAIN + 5 * again;
      else sum -= OLD * clamp(1 - (t - (this.abouts.get(about) ?? -Infinity)) / STALE);
      if (where) sum -= HERE * takes.slice(-4).filter((take) => take.where && Math.hypot(take.where.x - where.x, take.where.z - where.z) < NEAR).length;
    }
    if (family === 'flight' && where) {
      let stale = 0;
      for (const one of this.flown) if (Math.hypot(one.x - where.x, one.z - where.z) < ROOFS) stale = Math.max(stale, 1 - (t - one.t) / STALE);
      sum -= OLD * stale;
    }
    const tilt = clamp((SQUARE - this.share) * 90, -TILT, TILT), pull = clamp((THERE - this.there) * 100, 0, DRAW);
    // What cannot wait, like two who talk, is worth as much wherever it is.
    if (hot && !story) return sum + pull;
    if (where) sum += pull * (atVangede(where.x, where.z) ? 1 : -0.5);
    return sum + (where ? -tilt * (story ? 0.4 : 1) : tilt);
  }
}
