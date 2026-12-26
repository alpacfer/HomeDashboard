// What has been on lately. Whatever was shown a moment ago, who it was about, where that was
// and from which angle counts against showing it again, and whatever has not been seen for a
// while counts for it. Where the film is and for how long is up to ./journey.
import type { AngleName } from './angles';
import { clamp, turn, type Eye, type Offer, type Rig } from './stage';

// What a shot loses for being of the same family as the last one or the one before that, for
// being the very same kind, and for being about the same one, unless it is a story.
const ALIKE = 34, NEARLY = 9, SAME = 26, AGAIN = 40;
// What it gains for not having been seen for a while, a second of that at a time.
const MISSED = 21, EVERY = 13;
// How long a flight or a place stays stale, in seconds, and what it loses. Another police car
// is not the same one, but it is one more: that wears off sooner.
const STALE = 420, OLD = 34, SORT = 150, MORE = 14;
// What a look through somebody's own eyes gains once there has been none for so many seconds:
// nobody is to be seen in such a picture, so by itself it would lose to nearly any other.
const WITHIN = 46, HEADS = [60, 240] as const;
// How near two places are the same one, and what that costs.
const NEAR = 60, HERE = 9;
// From how near a flight goes over the same roofs as another, whoever it is to.
const ROOFS = 150;
// The end of the way: the station, the Lidl and what lies between them.
const VANGEDE = { x: -772, z: -646, reach: 118 } as const;
export const atVangede = (x: number, z: number) => Math.hypot(x - VANGEDE.x, z - VANGEDE.z) < VANGEDE.reach;

type Take = { family: Rig['family']; rig: string; about: string; where?: { x: number; z: number } };

// From how many places it remembers to have looked, for how long, and what one of them loses.
const PLACES = 90, FORGETS = 1500, STOOD = 5;
// How much two places are the same, from 1 to nothing.
const alike = (a: Pick<Eye, 'x' | 'z' | 'height' | 'angle'>, b: Pick<Eye, 'x' | 'z' | 'height' | 'angle'>) =>
  clamp(1.25 - Math.hypot(a.x - b.x, a.z - b.z, 1.5 * (a.height - b.height)) / 16) * clamp(1.3 - Math.abs(turn(a.angle - b.angle)) / 1.4);

const sortOf = (about: string) => about.split(':', 1)[0];

export class Shown {
  private readonly takes: Take[] = [];
  private readonly rigs = new Map<string, number>();
  private readonly abouts = new Map<string, number>();
  private readonly sorts = new Map<string, number>();
  private readonly angles = new Map<AngleName, number>();
  // Where the last flights began.
  private readonly flown: { x: number; z: number; t: number }[] = [];
  // Where the camera has stood, from the first shot on.
  private readonly stood: { eye: Eye; t: number }[] = [];
  // When it last had somebody's eyes.
  private within = -Infinity;
  private t = 0;

  forget() {
    this.takes.length = 0;
    this.rigs.clear();
    this.abouts.clear();
    this.sorts.clear();
    this.angles.clear();
    this.flown.length = 0;
    this.within = -Infinity;
  }

  tick(t: number) {
    this.t = t;
  }

  begin({ rig, family, about, where }: Offer) {
    const { takes, t } = this;
    takes.push({ rig, family, about, where });
    if (takes.length > 6) takes.shift();
    this.rigs.set(rig, t);
    if (family === 'inside') this.within = t;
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
  // It has looked from here, and how much that takes from another look from about there.
  stands(eye: Eye) {
    this.stood.push({ eye: { ...eye }, t: this.t });
    if (this.stood.length > PLACES) this.stood.shift();
  }
  stale(eye: Eye) {
    let most = 0;
    for (const one of this.stood) most = Math.max(most, alike(one.eye, eye) * clamp(1 - (this.t - one.t) / FORGETS));
    return STOOD * most;
  }
  // For how many seconds a kind of shot, or somebody, has not been seen.
  since = (rig: string) => this.t - (this.rigs.get(rig) ?? -Infinity);
  told = (about: string) => this.takes.slice(-4).some((take) => take.about === about);
  // The same of an angle within a long take, and that it is on now.
  readonly unseen = (angle: AngleName) => this.t - (this.angles.get(angle) ?? -Infinity);
  readonly seen = (angle: AngleName) => {
    this.angles.set(angle, this.t);
    if (angle === 'eyes') this.within = this.t;
  };

  // What an offer gains or loses for all this.
  bias({ rig, family, about, story, where }: Offer) {
    const { takes, t } = this, last = takes[takes.length - 1], before = takes[takes.length - 2];
    let sum = Math.min(MISSED, this.since(rig) / EVERY);
    if (family === 'inside') sum += WITHIN * clamp((t - this.within - HEADS[0]) / (HEADS[1] - HEADS[0]));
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
    return sum;
  }
}
