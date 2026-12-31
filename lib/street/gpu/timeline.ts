// The pictures between two moments of the street. The page works out where everybody is some
// fifteen times a second, a few moments ahead, and the screen wants sixty pictures: so everybody
// goes from where they are at one moment to where they are at the next along a curve that has no
// corner at either of them, and the camera does the same. Both by the same sums, or whoever the
// camera follows would tremble in front of it.
import { PART, POSE } from './pose';

// Where the camera is: x, height, z, angle, pitch and tele.
export type Eye = [x: number, height: number, z: number, angle: number, pitch: number, tele: number];
export type Moment = {
  // On the clock of the timeline, in milliseconds.
  at: number;
  eye: Eye;
  parts: Float32Array;
};

// Farther than this nobody gets from one moment to the next: they are somewhere else then.
const LEAP = 9, CUT = 30;
const { PI } = Math;
export const shortest = (turn: number) => turn - 2 * PI * Math.round(turn / (2 * PI));

// Between `a` and `b`, a share `u` of the way, with how it goes at either end.
const curve = (a: number, b: number, from: number, to: number, u: number) => {
  const d = b - a;
  return a + u * (from + u * (3 * d - 2 * from - to + u * (from + to - 2 * d)));
};

// One moment, and which part of it is which of the one before.
type Held<M> = { moment: M; index: Map<number, number>; before?: Int32Array };

export class Timeline<M extends Moment> {
  private readonly held: Held<M>[] = [];
  // The parts of the picture now, POSE and all, as many as `count`.
  parts = new Float32Array(256 * PART);
  count = 0;
  eye: Eye = [0, 0, 0, 0, 0, 1];
  // Where the clock is.
  t = -Infinity;
  private stamp = -Infinity;
  // How much longer it takes than it should, all in all.
  behind = 0;

  add(moment: M) {
    const { parts } = moment, index = new Map<number, number>(), last = this.held[this.held.length - 1];
    for (let i = 0, k = 0; k < parts.length; i++, k += PART) index.set(parts[k], i);
    const one: Held<M> = { moment, index };
    if (last) {
      one.before = new Int32Array(index.size).fill(-1);
      for (const [id, i] of index) one.before[i] = last.index.get(id) ?? -1;
    }
    this.held.push(one);
  }

  // How many milliseconds are still to come.
  get left() {
    return this.held.length ? this.held[this.held.length - 1].moment.at - this.t : 0;
  }
  get waiting() {
    return this.held.length;
  }

  // On to the next picture, at this moment on the clock of the screen. Gives the moment that it
  // comes from, or nothing while there is none.
  turn(stamp: number): M | undefined {
    const { held } = this;
    if (!held.length) return undefined;
    const gap = stamp - this.stamp;
    this.stamp = stamp;
    if (this.t === -Infinity) this.t = held[0].moment.at;
    else {
      // When the page is late the street slows down before it has to stand still, and nobody can
      // tell. After a pause it goes on from where it was.
      const pace = Math.min(1, 0.25 + this.left / SCARCE), step = gap > PAUSE ? 0 : gap, on = Math.min(this.left, step * pace);
      this.behind += gap - on;
      this.t += Math.max(0, on);
    }
    while (held.length > 2 && held[2].moment.at <= this.t) held.shift();
    // The first of them is the one before that it comes from.
    const at = held.length > 1 && held[1].moment.at <= this.t ? 1 : 0, from = held[at], to = held[at + 1];
    if (!to) this.still(from.moment);
    else this.between(held[at - 1], from, to, held[at + 2]);
    return from.moment;
  }

  private still({ eye, parts }: Moment) {
    this.eye = [...eye];
    this.room(parts.length);
    this.parts.set(parts);
    this.count = parts.length / PART;
  }

  private room(size: number) {
    if (this.parts.length < size) this.parts = new Float32Array(size * 2);
  }

  private between(before: Held<M> | undefined, from: Held<M>, to: Held<M>, after: Held<M> | undefined) {
    const a = from.moment, b = to.moment, long = b.at - a.at, u = Math.max(0, Math.min(1, (this.t - a.at) / long)), { eye } = this;
    // How far one goes in this time at the speed that one has at either end.
    const early = before && a.at - before.moment.at < 4 * long ? long / (b.at - before.moment.at) : 0, late = after && after.moment.at - b.at < 4 * long ? long / (after.moment.at - a.at) : 0;
    const p = before?.moment.eye, q = after?.moment.eye, cut = Math.hypot(b.eye[0] - a.eye[0], b.eye[1] - a.eye[1], b.eye[2] - a.eye[2]) > CUT;
    for (let k = 0; k < 6; k++) {
      const v = a.eye[k], turns = k === 3, way = (one: number, other: number) => (turns ? shortest(other - one) : other - one), d = way(v, b.eye[k]);
      const leaves = p && early && Math.hypot(a.eye[0] - p[0], a.eye[2] - p[2]) < CUT ? (way(p[k], v) + d) * early : d;
      const comes = q && late && Math.hypot(q[0] - b.eye[0], q[2] - b.eye[2]) < CUT ? (d + way(b.eye[k], q[k])) * late : d;
      eye[k] = cut ? v : curve(v, v + d, leaves, comes, u);
    }
    const { parts: one } = a, { parts: two } = b, zero = before?.moment.parts, three = after?.moment.parts;
    this.room(one.length);
    const out = this.parts;
    out.set(one);
    this.count = one.length / PART;
    for (let i = 0, k = 0; k < one.length; i++, k += PART) {
      const j = to.index.get(one[k]);
      if (j === undefined) continue;
      const m = j * PART;
      if (Math.abs(two[m + POSE] - one[k + POSE]) + Math.abs(two[m + POSE + 2] - one[k + POSE + 2]) > LEAP) continue;
      const first = early && from.before && from.before[i] >= 0 ? from.before[i] * PART : -1, next = late ? after!.index.get(one[k]) : undefined, last = next === undefined ? -1 : next * PART;
      for (let n = POSE; n < POSE + 4; n++) {
        const v = one[k + n], turns = n === POSE + 3, d = turns ? shortest(two[m + n] - v) : two[m + n] - v;
        const back = first < 0 ? d : turns ? shortest(v - zero![first + n]) : v - zero![first + n], on = last < 0 ? d : turns ? shortest(three![last + n] - two[m + n]) : three![last + n] - two[m + n];
        const wild = Math.abs(back) > LEAP || Math.abs(on) > LEAP;
        out[k + n] = curve(v, v + d, wild || first < 0 ? d : (back + d) * early, wild || last < 0 ? d : (d + on) * late, u);
      }
      // A wheel may turn half round in this time and more.
      const spin = two[m + POSE + 4] - one[k + POSE + 4];
      out[k + POSE + 4] += (Math.abs(spin) > PI ? shortest(spin) : spin) * u;
      for (let n = POSE + 5; n < POSE + 7; n++) out[k + n] += (two[m + n] - one[k + n]) * u;
      out[k + 4] += (two[m + 4] - one[k + 4]) * u;
    }
  }

  // What comes at the end of the one that `turn` gave: something that goes along with it.
  get share() {
    const { held } = this, at = held.length > 1 && held[1].moment.at <= this.t ? 1 : 0, from = held[at]?.moment, to = held[at + 1]?.moment;
    return { to, u: from && to ? Math.max(0, Math.min(1, (this.t - from.at) / (to.at - from.at))) : 0 };
  }
}
// With less than this in hand the street begins to slow down, and a longer gap than this between
// two pictures is a screen that was off.
const SCARCE = 130, PAUSE = 400;
