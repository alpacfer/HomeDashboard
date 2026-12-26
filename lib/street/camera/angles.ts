// From where one can look at somebody who is on their way: a table of angles, each with a
// slow drift of its own, and what lies between two of them. A long take goes from one to
// another without a cut (./rigs/voyage). To add one, add a line to `angles`.
//
// Everything is told from the one it is about: `round` is where the camera is, in radians,
// from 0 right behind them over their left-hand side to pi in front of them, `far` how many
// metres off and `up` how high above the ground they are on. It looks at a point `ahead` of
// them and `over` that ground. `off` moves both of the two so far to the right.
import { clamp, mix, turn, type Rig } from './stage';
import type { Focus, Gait, Kind } from './focus';

export type Wish = { round: number; far: number; up: number; ahead: number; over: number; off: number; tele: number };
// A number for somebody on foot, on a bicycle, in a car and in a bus. Whoever is longer or
// shorter than these, or on the way from one to the other, gets one in between.
type Four = readonly [foot: number, bike: number, car: number, bus: number];
const LENGTHS: Four = [0.44, 1.8, 4.5, 12];
export function by(four: Four, length: number) {
  let i = 1;
  while (i < 3 && length > LENGTHS[i]) i++;
  return mix(four[i - 1], four[i], clamp((length - LENGTHS[i - 1]) / (LENGTHS[i] - LENGTHS[i - 1])));
}
// Where it begins and where it has got to at the end.
type Span = readonly [from: Four, to: Four];

export type Angle = {
  family: Rig['family'];
  round: readonly [number, number];
  far: Span;
  up: Span;
  ahead: Four;
  over: Four;
  tele?: readonly [number, number];
  // So far beside the flank of what they are in, on the side the camera is on.
  flank?: number;
  // How quickly it comes round after them when they turn: a crane is slow, a car mount quick.
  rate: number;
  // How many seconds it is good for: at least, and how much more.
  holds: readonly [number, number];
  // For whom, and what they are doing.
  who: readonly Kind[];
  gaits: readonly Gait[];
  // How much there is to see, next to the others.
  worth: number;
  // It is fixed to what they are on, and goes wherever that goes.
  fixed?: boolean;
  // Through their own eyes: they are not in the picture themselves.
  own?: boolean;
};

const all: readonly Kind[] = ['foot', 'bike', 'car', 'bus'], wheels: readonly Kind[] = ['bike', 'car', 'bus'];
const any: readonly Gait[] = ['still', 'slow', 'going'], moving: readonly Gait[] = ['slow', 'going'], going: readonly Gait[] = ['going'], waiting: readonly Gait[] = ['still', 'slow'];
const same = (...four: Four): Span => [four, four];

export const angles = {
  // Behind them, and a little round to one side.
  behind: {
    family: 'behind', round: [0.18, 0.42], far: [[2.8, 4.4, 8, 13], [2.4, 3.6, 6.6, 11.5]], up: [[1.95, 2.1, 2.9, 4.9], [1.75, 1.6, 1.85, 3.3]],
    ahead: [3, 2.5, 3.2, 3.5], over: [1, 0.75, 0.5, 1.3], rate: 2.3, holds: [5, 5], who: all, gaits: moving, worth: 6,
  },
  // At their side, as if one went along there.
  beside: {
    family: 'behind', round: [1.35, 1.65], far: [[2.9, 3.8, 6.4, 10], [2.5, 3.5, 5.8, 9.4]], up: [[1.35, 1.15, 1.2, 2.2], [1.6, 1.5, 1.7, 2.8]],
    ahead: [0.2, 0.2, 0.4, 0.5], over: [1.15, 0.85, 0.65, 1.4], rate: 2, holds: [5, 4], who: all, gaits: any, worth: 9,
  },
  // In front of them, going backwards.
  face: {
    family: 'behind', round: [2.65, 2.9], far: [[3.1, 4.2, 7.4, 12.5], [2.4, 3.5, 6.6, 11.6]], up: [[1.45, 1.3, 1.15, 2.2], [1.6, 1.65, 1.6, 2.9]],
    ahead: [0, 0, 0, 0], over: [1.25, 1, 0.55, 1.4], rate: 1.9, holds: [5, 4], who: all, gaits: any, worth: 8,
  },
  // Close to the driver's window.
  window: {
    family: 'behind', round: [1.95, 1.6], far: [[2.6, 2.6, 3.5, 5], [2.4, 2.4, 3.2, 5]], up: [[1.5, 1.4, 1.35, 2.2], [1.5, 1.4, 1.42, 2.2]],
    ahead: [0, 0, 0.35, 2], over: [1.2, 1.2, 0.95, 1.8], rate: 4, holds: [4, 3], who: ['car'], gaits: any, worth: 4,
  },
  // Low by a wheel, with the ground rushing past underneath.
  wheel: {
    family: 'low', round: [0, 0], far: [[1.5, 1.9, 2.75, 5.2], [1.4, 1.7, 2.4, 4.2]], up: [[0.4, 0.42, 0.62, 0.9], [0.4, 0.42, 0.55, 0.8]],
    ahead: [3, 3.5, 4.6, 10], over: [0.1, 0.05, 0.05, 0.1], tele: [0.84, 0.84], flank: 0.75, rate: 7, holds: [4, 4], who: wheels, gaits: moving, worth: 6, fixed: true,
  },
  // Out of the basket on the handlebars, up at whoever rides, with the road going away behind.
  basket: {
    family: 'low', round: [2.98, 3.1], far: same(1.3, 1.32, 3, 7), up: same(1, 0.98, 1, 1.4), ahead: [-0.4, -0.4, 0, 0], over: [1.5, 1.42, 1, 1.6],
    tele: [0.72, 0.76], rate: 9, holds: [4, 4], who: ['bike'], gaits: going, worth: 7, fixed: true,
  },
  // Low by the front wheel, looking back along the flank.
  hub: {
    family: 'low', round: [Math.PI, Math.PI], far: [[1.6, 2.2, 3.3, 7.2], [1.4, 1.9, 2.9, 6.6]], up: [[0.4, 0.4, 0.5, 0.8], [0.42, 0.5, 0.62, 0.9]],
    ahead: [-1.5, -1.5, -3, -8], over: [0.1, 0.15, 0, 0.1], tele: [0.86, 0.9], flank: 0.7, rate: 7, holds: [4, 3], who: wheels, gaits: moving, worth: 5, fixed: true,
  },
  // At the height of their shoes, or of a dog.
  shoes: {
    family: 'low', round: [0.5, 1], far: same(2.3, 2.6, 5, 8), up: [[0.32, 0.4, 0.5, 0.8], [0.42, 0.4, 0.5, 0.8]],
    ahead: [0.9, 1, 1, 1], over: [0.4, 0.4, 0.4, 1], rate: 2.4, holds: [4, 3], who: ['foot'], gaits: going, worth: 5,
  },
  // Low by a corner of the bumper, for whoever creeps into a bay.
  bumper: {
    family: 'low', round: [0.62, 0.95], far: same(2.5, 2.6, 4.6, 8), up: [[0.5, 0.5, 0.4, 0.7], [0.5, 0.5, 0.62, 0.8]],
    ahead: [0, 0, 1.4, 3], over: [0.4, 0.4, 0.12, 0.5], tele: [0.9, 0.95], rate: 1.6, holds: [5, 4], who: ['car'], gaits: waiting, worth: 9,
  },
  // Over their heads and behind them, among the lamps.
  over: {
    family: 'above', round: [0.55, 0.2], far: [[6.5, 8, 12, 17], [5, 6.8, 10.5, 15]], up: [[5, 5.8, 8.5, 11], [4, 4.8, 7, 9.5]],
    ahead: [1, 1.5, 2.5, 3], over: [0.3, 0.2, -0.4, -0.4], rate: 1.5, holds: [6, 5], who: all, gaits: any, worth: 7,
  },
  // The same from ahead, as they come.
  ahead: {
    family: 'above', round: [2.5, 2.85], far: [[7.5, 9, 13, 18], [6, 7.5, 11, 16]], up: [[5.4, 6, 7.4, 10], [4, 4.6, 6, 8.4]],
    ahead: [0, 0, 0.5, 1], over: [0.7, 0.5, 0, 0.4], rate: 1.3, holds: [5, 5], who: all, gaits: any, worth: 7,
  },
  // Strictly from above, as on a plan, with where they are going at the top.
  plan: {
    family: 'above', round: [0, 0], far: [[0.8, 0.9, 1.3, 1.6], [0.9, 1, 1.5, 1.9]], up: [[8.5, 11, 18, 25], [10.5, 13.5, 23, 31]],
    ahead: [0.8, 1.2, 2.2, 2.8], over: [0, 0, 0, 0], rate: 1, holds: [6, 5], who: all, gaits: any, worth: 8,
  },
  // High up behind them, with the road and all the gardens round it.
  drone: {
    family: 'above', round: [0.4, 0.1], far: [[12, 16, 30, 36], [9, 12, 22, 26]], up: [[10, 13, 25, 30], [6.5, 8.5, 14, 16]],
    ahead: [2, 3.5, 7, 8], over: [0, 0, 0, 0], tele: [0.95, 0.95], rate: 0.9, holds: [7, 6], who: all, gaits: moving, worth: 8,
  },
  // Out over the gardens beside them, with the houses going by in between.
  gardens: {
    family: 'flight', round: [1.3, 1.65], far: [[10.5, 13, 23, 25], [8, 10, 18, 20]], up: [[6.8, 7.8, 13, 14], [5.2, 6, 9.5, 11]],
    ahead: [1.5, 2, 4, 5], over: [0.6, 0.6, 0.6, 0.8], rate: 1.2, holds: [7, 6], who: all, gaits: going, worth: 9,
  },
  // Some of the way round them, up over the roofs.
  round: {
    family: 'flight', round: [0.9, 2], far: [[7.5, 9.5, 16, 20], [6.5, 8.5, 14, 18]], up: [[7, 8.5, 14, 17], [5.5, 6.8, 11, 14]],
    ahead: [0, 0.5, 1, 1], over: [0.5, 0.4, 0, 0], rate: 0.8, holds: [8, 3], who: all, gaits: any, worth: 8,
  },
  // What they see themselves.
  eyes: {
    family: 'inside', round: [0, 0], far: same(-0.12, -0.1, -0.25, -0.25), up: same(1.62, 1.66, 1.24, 1.7), ahead: [14, 14, 14, 14], over: [0.75, 0.2, 0, 0.3],
    rate: 8, holds: [6, 5], who: ['foot', 'bike', 'car'], gaits: moving, worth: 7, fixed: true, own: true,
  },
} satisfies Record<string, Angle>;
export type AngleName = keyof typeof angles;
export const names = Object.keys(angles) as AngleName[];
const table: Record<AngleName, Angle> = angles;
export const angleOf = (name: AngleName) => table[name];

// What an angle asks for `u` of its way along, from 0 to 1, on one side or the other.
export function wishOf(angle: Angle, { length, width, high, tall }: Pick<Focus, 'length' | 'width' | 'high' | 'tall'>, u: number, side: 1 | -1): Wish {
  const { round, far, up, ahead, over, tele = [1, 1], flank, own } = angle, along = clamp(u), of = ([a, b]: Span) => mix(by(a, length), by(b, length), along);
  // A child is looked at from lower down, and a van is as high as two cars.
  const small = length < 1 ? tall : 1, van = own && width > 2 ? 1.05 : own ? 0 : Math.max(0, high - 1.8) * (length > 8 ? 0 : 0.5);
  return {
    round: side * mix(round[0], round[1], along), far: of(far) * (length < 1 ? mix(1, tall, 0.6) : 1), up: of(up) * small + van,
    ahead: by(ahead, length), over: by(over, length) * small, tele: mix(tele[0], tele[1], along),
    off: flank === undefined ? (own && length > 3 ? -0.34 : 0) : -side * (width / 2 + flank),
  };
}
// Above the head of somebody, or over the roof of their car, where it is out of the picture:
// the way into their eyes and out again goes by there.
export const crown = (who: Pick<Focus, 'length' | 'width' | 'high' | 'tall'>, u: number): Wish => {
  const eyes = wishOf(table.eyes, who, u, 1);
  return { ...eyes, far: 0, up: who.high + (who.length > 3 ? 0.95 : 0.6), over: eyes.over + 0.5, off: 0 };
};

// What lies between two of them. A crane goes up before it goes out over the gardens, and
// comes in over the road before it goes down. `swing` is how far it goes round on the way, for
// one that has set out already: both ends may move, and it does not turn back for that.
const later = (u: number) => soft((u - 0.22) / 0.78), sooner = (u: number) => soft(u / 0.78);
export function between(a: Wish, b: Wish, u: number, swing = turn(b.round - a.round)): Wish {
  const rises = b.up > a.up, k = soft(u), near = rises ? later(u) : sooner(u), high = rises ? sooner(u) : later(u);
  return {
    round: a.round + swing * k, far: mix(a.far, b.far, near), up: mix(a.up, b.up, high), ahead: mix(a.ahead, b.ahead, k),
    over: mix(a.over, b.over, k), off: mix(a.off, b.off, k), tele: mix(a.tele, b.tele, k),
  };
}
// Something heavy that starts and stops: no jerk at either end.
export const soft = (u: number) => {
  const v = clamp(u);
  return v * v * v * (v * (6 * v - 15) + 10);
};
// Out from over somebody's head, when they are not in the picture yet: it looks for them first,
// and gets some way off before it goes up.
export const outOf = (over: Wish, b: Wish, u: number): Wish => {
  const k = soft(2.2 * u), wish = between(over, b, u);
  return { ...wish, far: mix(over.far, b.far, soft(1.3 * u)), ahead: mix(over.ahead, 0, k) + b.ahead * soft(u), over: mix(over.over, b.over, k) };
};
// And the same the other way: it keeps an eye on them until it is right above them.
export const into = (a: Wish, over: Wish, u: number) => outOf(over, a, 1 - u);
// Whether it may go over from the one to the other: not across somebody's bonnet, and into
// their eyes and out again only from behind them, where that is what they see too.
export function goes(from: Angle, a: Wish, to: Angle, b: Wish) {
  const swing = Math.abs(turn(b.round - a.round));
  // Nor straight up out of them or down, or there is nothing of them to see for too long.
  const other = from.own ? b : a;
  if (from.own || to.own) return Math.abs(other.round) < 1.35 && other.far > other.up / 3;
  if (from.flank === undefined && to.flank === undefined) return true;
  // Nor under it, on the way from the one flank to the other.
  return swing < 2 && a.off * b.off >= 0;
}
// How many seconds it takes to go over, so that nobody gets dizzy and the town ahead can be
// built: a turn costs more than a way straight on. See docs/ARCHITECTURE.md.
export function timeFor(a: Wish, b: Wish) {
  const swing = Math.abs(turn(b.round - a.round)), r = Math.max(Math.abs(a.far), Math.abs(b.far));
  return clamp(Math.max(swing / 0.3, (swing * r) / 5, Math.abs(b.up - a.up) / 3, Math.abs(b.far - a.far) / 3), 3, 9);
}

// Down between the hedges there is room for so many metres to either side of somebody on the
// road. Over them there is more, the higher the better.
const ROOM = 7.4, HEDGES = 5.5, WIDER = 2.4;
export function kept(wish: Wish): Wish {
  const aside = Math.abs(wish.far * Math.sin(wish.round)), most = ROOM + Math.max(0, wish.up - HEDGES) * WIDER;
  return aside > most ? { ...wish, far: (wish.far * most) / aside } : wish;
}
