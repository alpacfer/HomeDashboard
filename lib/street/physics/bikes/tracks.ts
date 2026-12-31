// The ways of those who ride: along the cycle tracks beside the service roads and over
// the bridge, and round the corners from one to the other. They are made like those of
// the cars (../cars/ways), and have lights of their own, because a cyclist stops with
// the front wheel at the zebra, and turns left in two goes.
//
// `at` on such a way is where the back wheel is.
import { CROSS, EAST, JOIN, bridgeLane, cycleLane, junctions, trackWidth, type Pose } from '@/lib/street/traffic';
import { wrap } from '../body';
import { Draft } from '../cars/network';
import { curve, type Way } from '../cars/ways';
import { approaches, type Approach } from '../junctions';
import { corner as meets, type At } from './corner';
import { fromCreek, toCreek } from './creek';
import { inward, outward, townStops } from './town';

// From the back wheel to the middle of the bicycle, to the front of its front wheel, and
// back to the end of the other one.
export const REAR = 0.54, NOSE = 1.46, TAIL = 0.36;
// Between the hubs.
export const BASE = 1.1;
// How far to either side of the middle of the track the wheels can be.
export const EDGE = trackWidth / 2 - 0.3;
// What somebody asks of a bend, and how soon they brake for one, in metres a second and
// second. And how fast it goes on the flat, for those who can.
const LEANS = 2.4, EASES = 1.1, LIMIT = 9;
export const STEP = 0.5;
const halfPi = Math.PI / 2, span = EAST / Math.cos(CROSS);

// A light that somebody comes to: the back wheel stops at `line`, and is over the
// junction at `clear`. `side` is that of the road where it is, for when the power is
// out. In a `box` somebody waits who has crossed one road and wants to cross the other.
// Where they have to get over a road by themselves they look first: `looks`.
export type Light = { line: number; clear: number; way: Approach; side: number; box: boolean; looks?: boolean };
// Between `begins` and `ends` it is on the square, and before and after that in the town.
export type Track = Way & { lights: Light[]; begins: number; ends: number };

// The four tracks, each the way it is ridden: a place `d` metres along it.
export type Line = 'south' | 'north' | 'east' | 'west';
type Row = { from: number; to: number; at: At };
const service = (side: number) => (d: number, out: Pose) => {
  out.z = side * d;
  out.x = cycleLane(out.z, side);
  out.angle = side * halfPi;
  return out;
};
const deck = (side: number) => (d: number, out: Pose) => {
  bridgeLane(side * d, side, out);
  if (side < 0) out.angle = wrap(out.angle + Math.PI);
  return out;
};
export const lines: Record<Line, Row> = {
  south: { from: -250, to: 250, at: service(1) },
  north: { from: -270, to: 250, at: service(-1) },
  // At this end these two go on out in the town (./town).
  east: { from: JOIN, to: 288, at: deck(1) },
  west: { from: -290, to: -JOIN, at: deck(-1) },
};
const spot: Pose = { x: 0, z: 0, angle: 0 };

// How far to the left of the track somebody may go who has no other way past: into the
// lane beside it, where there is one, and not onto an island with people on it.
const beyond = (line: Line, x: number) => {
  if (line === 'south' || line === 'north') return Math.abs(Math.abs(x - (line === 'south' ? 0 : EAST)) - 6.22) < 0.05 ? 1.5 : 0;
  return 1.1;
};
function along(draft: Draft, line: Line, from: number, to: number, creek = false) {
  const { at } = lines[line];
  if (line === 'east' && from === lines.east.from) (creek ? fromCreek : inward)(draft, STEP, LIMIT, EDGE);
  for (let d = from; ; d = Math.min(to, d + STEP)) {
    const { x, z } = at(d, spot);
    draft.add(x, z, LIMIT, EDGE, EDGE, beyond(line, x));
    if (d >= to) break;
  }
  if (line === 'west' && to === lines.west.to) (creek ? toCreek : outward)(draft, STEP, LIMIT, EDGE);
}

const corner = (a: Line, near: number, b: Line, by: number) => meets(lines[a].at, near, lines[b].at, by);
// A right turn: round the near corner, `size` metres of either track taken by the bend.
function right(name: string, a: Line, near: number, b: Line, by: number, size: number) {
  const draft = new Draft(), { on, off, angle, turn } = corner(a, near, b, by);
  along(draft, a, lines[a].from, on - size);
  draft.bend(angle, turn, size, LIMIT);
  along(draft, b, off + size, lines[b].to);
  return lay(name, draft);
}
// A left turn, as it is done here: straight over with the others, off the track into the
// corner on the far side, round to face the road that crosses, and on with its green.
// The bend begins at `leaves`, and somebody waits `box` metres along the other track.
function left(name: string, a: Line, leaves: number, b: Line, turns: number, box: number) {
  const draft = new Draft(), at = { ...lines[a].at(leaves, spot) }, to = { ...lines[b].at(turns, spot) };
  along(draft, a, lines[a].from, leaves - 1.6);
  const out = Math.atan2(to.z - at.z, to.x - at.x);
  draft.bend(at.angle, wrap(out - at.angle), 1.6, 3.2);
  const far = Math.hypot(to.x - at.x, to.z - at.z), size = 1.7;
  for (let d = 1.6 + STEP; d < far - size; d += STEP) draft.add(at.x + d * Math.cos(out), at.z + d * Math.sin(out), 3.2);
  draft.add(to.x - size * Math.cos(out), to.z - size * Math.sin(out), 2);
  draft.bend(out, wrap(to.angle - out), size, 2);
  along(draft, b, turns + size, lines[b].to);
  const track = lay(name, draft), i = nearest(track, lines[b].at(box, spot)), n = b === 'east' ? 0 : 1;
  const way = approaches[n][b === 'east' ? 1 : 2], line = i * STEP - NOSE;
  track.lights = track.lights.filter((light) => light.line < line - 8 || light.line > line + 8);
  track.lights.push({ line, clear: line + 12, way, side: junctions[n].side, box: true });
  track.lights.sort((p, q) => p.line - q.line);
  return track;
}
const nearest = (way: Way, { x, z }: { x: number; z: number }) => {
  let best = 0, least = Infinity;
  for (let i = 0; i < way.count; i++) {
    const d = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
};

// `gear` is -1 for a way that is taken backwards, pushing.
export function lay(name: string, draft: Draft, gear: 1 | -1 = 1): Track {
  const track = { ...curve(name, draft.row, STEP, gear, LEANS, EASES), lights: [] as Light[], begins: 0, ends: Infinity };
  town(track);
  for (const [n, j] of junctions.entries()) {
    const { side, slope } = j;
    // Before the zebra over the service road, and past the one on the other side.
    const into = j.arms[side > 0 ? 0 : 1], out = j.arms[side > 0 ? 1 : 0];
    const over = (arm: number) => (i: number) => side * (track.z[i] - (j.z + arm + (track.x[i] - j.x) * slope));
    const rides = (i: number) => side * track.s[i] > 0.85 && Math.abs(track.x[i] - j.x + side * 6.22) < 1.6;
    light(track, approaches[n][0], side, over(into), rides, 1.75, over(out), 1.4);
    if (j.north) continue;
    // Over the bridge: before the zebra on the outside, or before the road itself for
    // those who come from the other junction.
    for (const dir of [1, -1]) {
      const outside = dir === side, x = outside ? j.walkX : j.x - dir * 1.8;
      const deck = (i: number) => dir * track.c[i] > 0.7 && Math.abs(track.z[i] - j.z) < 26 && dir * (track.z[i] - j.z - (track.x[i] - j.x) * slope) > 4;
      light(track, approaches[n][dir > 0 ? 1 : 2], side, (i) => dir * (track.x[i] - x), deck, outside ? 1.45 : 0.8, (i) => dir * (track.x[i] - j.x), 8);
    }
  }
  track.lights.sort((a, b) => a.line - b.line);
  return track;
}
// Looks for the place where `before` changes sign on a way that `rides` there: that is
// where the zebra is. The front wheel stops `short` of it. Whoever turns off is over the
// junction once they are round the corner.
function light(
  track: Track, way: Approach, side: number, before: (i: number) => number, rides: (i: number) => boolean, short: number,
  after: (i: number) => number, past: number,
) {
  for (let i = 1; i < track.count; i++) {
    if (!(before(i - 1) < 0 && before(i) >= 0 && rides(i))) continue;
    let j = i;
    while (j < track.count - 1 && after(j) < past && track.c[j] * track.c[i] + track.s[j] * track.s[i] > 0.75) j++;
    const line = (i - before(i) / Math.max(0.1, before(i) - before(i - 1))) * STEP - short - NOSE;
    track.lights.push({ line, clear: j * STEP + TAIL, way, side, box: false });
    return;
  }
}

// Where a way comes in from the town or goes on out there, and the lights that it meets.
function town(track: Track) {
  const { count, x } = track;
  if (count < 2 || Math.min(x[0], x[count - 1]) > GATE) return;
  let i = 0, last = count - 1;
  while (i < last && x[i] < GATE) i++;
  while (last > i && x[last] < GATE) last--;
  track.begins = i * STEP;
  track.ends = last < count - 1 ? last * STEP : Infinity;
  for (const { way, from, past } of townStops) {
    const at = nearest(track, from), over = nearest(track, past);
    if (Math.hypot(track.x[at] - from.x, track.z[at] - from.z) < 0.6 && over > at) track.lights.push({ line: at * STEP - NOSE, clear: over * STEP + TAIL, way, side: 0, box: false });
  }
}
const GATE = -168;

// Every way that somebody can ride in by, and how many take each.
type Choice = { name: string; way: () => Track; share: number };
const laid = new Map<string, Track>();
const choice = (share: number, name: string, make: () => Track): Choice => ({
  share, name,
  way: () => {
    let way = laid.get(name);
    if (!way) laid.set(name, (way = make()));
    return way;
  },
});
const straight = (line: Line, creek = false) => {
  const draft = new Draft();
  along(draft, line, lines[line].from, lines[line].to, creek);
  return lay(creek ? line + '-creek' : line, draft);
};
const alongZ = (z: number) => -z;
export const choices: Record<Line, Choice[]> = {
  south: [
    choice(0.68, 'south', () => straight('south')),
    choice(0.13, 'south-west', () => right('south-west', 'south', -14, 'west', 14, 3.3)),
    choice(0.19, 'south-east', () => left('south-east', 'south', -5, 'east', -7.7, -4.6)),
  ],
  north: [
    choice(0.69, 'north', () => straight('north')),
    choice(0.21, 'north-east', () => right('north-east', 'north', alongZ(40), 'east', span + 16, 3.3)),
    choice(0.1, 'north-west', () => left('north-west', 'north', alongZ(29), 'west', -span - 7.7, -span - 4.4)),
  ],
  east: [
    choice(0.64, 'east', () => straight('east')),
    // Up from the south beside the creek.
    choice(0.1, 'east-creek', () => straight('east', true)),
    choice(0.26, 'east-south', () => right('east-south', 'east', -8, 'south', 12, 3.3)),
  ],
  west: [
    choice(0.38, 'west', () => straight('west')),
    // And north beside it.
    choice(0.1, 'west-creek', () => straight('west', true)),
    choice(0.52, 'west-north', () => right('west-north', 'west', -span - 8, 'north', alongZ(12), 3.3)),
  ],
};
export const entries = Object.keys(choices) as Line[];

// Which of the ways from here somebody takes who is `at` metres along the track, for a
// number of their own from 0 to 1. Past the corner it is too late to want to turn.
export function onward(line: Line, at: number, luck: number): Track {
  const list = choices[line];
  let left = luck;
  for (const one of list) if ((left -= one.share) < 0) {
    const way = one.way();
    return one === list[0] || at < turnOf(way) - 15 ? way : list[0].way();
  }
  return list[0].way();
}
const turns = new WeakMap<Track, number>();
function turnOf(way: Track) {
  let at = turns.get(way);
  if (at === undefined) {
    let i = Math.round(way.begins / way.step);
    while (i < way.count && Math.abs(way.bend[i]) < 0.15) i++;
    turns.set(way, (at = i * way.step));
  }
  return at;
}
