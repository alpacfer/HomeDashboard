// Whom a long take is with. On the way they may get out of one thing and into another, and
// the camera may turn to somebody else who comes by. Then it goes over from the one to the
// other, and whoever asks where they are is told a place in between.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { clamp, ease, mix, Subject, tallness, turn, type Stage } from './stage';

// Who it is just now, for somebody who changes over: themselves, or what they are in or on.
export type Who = (stage: Stage) => Actor | undefined;

// How long it takes to go over to what somebody gets into, and how long there may be neither
// of the two: whoever moves them takes the one away before the other one says that it is them.
const INTO = 1.5, BETWEEN = 0.5;

export class Focus {
  x = 0;
  z = 0;
  // Above the ground there.
  y = 0;
  angle = 0;
  speed = 0;
  length = 0;
  width = 0;
  high = 1.8;
  // Next to an adult, for whoever is on foot.
  tall = 1;
  // Whom it was with before, since when it is not, and how long going over takes.
  private from?: { x: number; z: number; y: number; angle: number; speed: number; length: number; width: number; high: number; tall: number; subject?: Subject };
  private since = 0;
  private takes = INTO;
  private at = -Infinity;
  private missing = 0;

  constructor(public subject: Subject, private readonly who?: Who) {}

  // Whether it has not arrived yet at whom it is with now.
  get changing() {
    return !!this.from;
  }

  // Go over to somebody else. The one before is followed on the way, as long as they are there.
  change(to: Subject, t: number, takes = INTO, together = false) {
    const { x, z, y, angle, speed, length, width, high, tall, subject } = this;
    this.from = { x, z, y, angle, speed, length, width, high, tall, subject: together ? subject : undefined };
    this.subject = to;
    this.since = t;
    this.takes = takes;
  }

  // Says whether they are still there.
  follow(stage: Stage) {
    const { t } = stage, dt = t - this.at;
    if (!dt) return true;
    const first = this.at === -Infinity;
    this.at = t;
    if (this.who) {
      const now = this.who(stage);
      if (!now) return !first && (this.missing += dt) < BETWEEN;
      this.missing = 0;
      if (now.key !== this.subject.actor.key) {
        const to = new Subject(now);
        if (first) this.subject = to;
        // Out of a coat and into a bus: that is another size of picture, and takes longer.
        else this.change(to, t, clamp(INTO + 0.17 * Math.abs(to.length - this.length) + 0.05 * Math.hypot(to.x - this.x, to.z - this.z), INTO, 3.6));
      }
    }
    const { subject: s } = this;
    if (!s.follow(stage)) return false;
    const high = tallness(s.actor);
    const { from } = this, k = from ? ease((t - this.since) / this.takes) : 1;
    if (!from || k >= 1) {
      this.from = undefined;
      [this.x, this.z, this.y, this.angle, this.speed] = [s.x, s.z, s.y, s.angle, s.speed];
      [this.length, this.width, this.high, this.tall] = [s.length, s.width, high, s.tall];
      return true;
    }
    if (from.subject?.follow(stage)) [from.x, from.z, from.y, from.angle] = [from.subject.x, from.subject.z, from.subject.y, from.subject.angle];
    else from.subject = undefined;
    this.x = mix(from.x, s.x, k);
    this.z = mix(from.z, s.z, k);
    this.y = mix(from.y, s.y, k);
    this.angle = from.angle + turn(s.angle - from.angle) * k;
    this.speed = mix(from.speed, s.speed, k);
    // From a person to a car is as far as from a car to three buses in a row.
    this.length = from.length && s.length ? from.length * (s.length / from.length) ** k : mix(from.length, s.length, k);
    this.width = mix(from.width, s.width, k);
    this.high = mix(from.high, high, k);
    this.tall = mix(from.tall, s.tall, k);
    return true;
  }

  // A place seen from here: so far ahead, and so far to the right.
  place(ahead: number, aside: number, angle = this.angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return { x: this.x + ahead * c - aside * s, z: this.z + ahead * s + aside * c };
  }

  // Height above the sea, of so much above the wheels.
  up(metres: number) {
    return land(this.x, this.z) + this.y + metres;
  }
}

// What they are at, as far as a camera minds: on foot or in what, and whether they get on.
export type Kind = 'foot' | 'bike' | 'car' | 'bus';
export type Gait = 'still' | 'slow' | 'going';
export const kindOf = ({ subject: { actor } }: Focus): Kind =>
  actor.kind === 'walker' ? 'foot' : actor.kind === 'bike' ? 'bike' : (actor.length ?? 0) > 8 ? 'bus' : 'car';
export const gaitOf = (focus: Focus): Gait => {
  const { speed } = focus, foot = kindOf(focus) === 'foot';
  return speed < (foot ? 0.35 : 0.5) ? 'still' : speed < (foot ? 0.6 : 3.4) ? 'slow' : 'going';
};
