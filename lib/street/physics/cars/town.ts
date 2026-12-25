// The ways through the town, on from where Ellegårdsvej leaves the square: over the
// crossing in front of the station and the one in front of the Lidl, and out at the edge
// of the map. They are ways like those of ./network, with gates like theirs, so whoever
// drives on them needs to know nothing new.
//
// Nobody changes lanes out here. Where a road has two each way, in front of the lights and
// on the bridge, a way keeps to the one that is for where it goes: the right one to turn
// right, and in front of the station and coming from the south to go straight on as well,
// so that whoever waits to turn left holds up nobody.
import { along, arms, gapAt, halfAt, haltOf, nearest, onArm, roads as lines, zebras as unlit, ZEBRA, ZEBRA_WIDTH, stops, type CrossingName, type Road, type RoadName, type StopName } from '@/lib/street/town';
import { JOIN, type Pose } from '@/lib/street/traffic';
import { wrap } from '../body';
import { straight } from '../bikes/mouths';
import { approachOf, LINE, PAST } from '../crossings';
import { Draft } from './network';
import { INNER, LANE, locate, pave, type Foe, type Gate, type Way, type Zebra } from './ways';

const KMH = 1 / 3.6;
const limits: Record<RoadName, number> = { avenue: 46 * KMH, north: 50 * KMH, bridge: 46 * KMH, allé: 46 * KMH, south: 50 * KMH };
// How far from the middle of the road one drives where there is one lane: a hand's breadth
// nearer to it than on the square, because of the cars at the kerb. And how far from the
// edge of an island, which has a post on it.
const KEEP = 1.6, CLEAR = 1.5;
// A bus swings out in a bend, so it stays further away yet where there is one.
const SWING = 0.45;
const ease = (u: number) => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};
// The middle of the lane, `share` of the way over into the second one, where there is one.
export function laneAt(road: Road, d: number, share = 0, swing = 0) {
  const first = Math.max(KEEP, gapAt(road, d) * (1 + swing) + CLEAR);
  // Out of the square it starts where the lane of the square ends, which is as wide there yet
  // as if there were two of them.
  const joint = road === lines.avenue && d < 24, own = joint ? INNER + (first - INNER) * ease(d / 24) : first;
  return share && !joint ? own + share * LANE * ease((halfAt(road, d) - 6) / 1.5) : own;
}

// A part of a way: a road, 1 along it and -1 against it, from one place on it to another.
// `share` is which lane, 0 being the one by the middle, and `off` another rule for that.
type Leg = { road: RoadName; dir: 1 | -1; from: number; to: number; share: (d: number) => number; off?: (d: number) => number };
// Whether somebody can go round a bus at its stop or a car that does not go: not where there
// is an island, nor near a zebra or the lights.
const passable = (road: Road, d: number) => gapAt(road, d) < 0.05 && halfAt(road, d) < 5.6 && d > 26 &&
  !(road === lines.avenue && (d > road.length - 60 || unlit.some((at) => Math.abs(at - d) < 14)));
const spot: Pose = { x: 0, z: 0, angle: 0 };
function strip(draft: Draft, { road: name, dir, from, to, share, off }: Leg) {
  const road = lines[name];
  for (let d = from; ; d = dir > 0 ? Math.min(to, d + 1) : Math.max(to, d - 1)) {
    const p = along(road, d, dir * (off ? off(d) : laneAt(road, d, share(d))), spot);
    draft.add(p.x, p.z, limits[name], 0, 0, passable(road, d) ? 2 * INNER : 0);
    if (d === to) return;
  }
}

// Round a corner: a curve from where the way ends now to where the next part begins.
const POINTS = 26;
export function round(draft: Draft, to: Pose, angle: number, limit: number) {
  const { x, z } = draft.row, n = x.length - 1, [ax, az] = [x[n], z[n]], turn = Math.abs(wrap(to.angle - angle));
  const far = Math.hypot(to.x - ax, to.z - az), arm = turn < 0.05 ? far / 3 : (far * (4 / 3) * Math.tan(turn / 4)) / (2 * Math.sin(turn / 2));
  const bx = ax + arm * Math.cos(angle), bz = az + arm * Math.sin(angle), cx = to.x - arm * Math.cos(to.angle), cz = to.z - arm * Math.sin(to.angle);
  for (let i = 1; i < POINTS; i++) {
    const t = i / POINTS, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    draft.add(a * ax + b * bx + c * cx + d * to.x, a * az + b * bz + c * cz + d * to.z, limit);
  }
}

// Where the arm of a crossing ends, and how a road goes on from there.
const endOf = (crossing: CrossingName, road: RoadName) => arms[crossing].find((a) => a.road === lines[road])!;
const outOf = (crossing: CrossingName, road: RoadName, out: number) => {
  const { end, road: { length, trim } } = endOf(crossing, road);
  return end ? length - trim[1] - out : trim[0] + out;
};

// How far before the edge of the crossing a bend begins, and how far beyond it ends.
type Bend = readonly [before: number, beyond: number];
const BEND: Bend = [1, 3];
type Plan = {
  // The roads, and in between them the crossings that lead from one to the next.
  roads: readonly RoadName[]; crossings: readonly CrossingName[];
  share: readonly ((d: number) => number)[]; off?: readonly (((d: number) => number) | undefined)[];
  bends?: readonly (Bend | undefined)[];
  // Out of the square, back into it, or neither.
  joins?: 'out' | 'in';
  // Where there is something that leads off a crossing and is no road (./lot): the first road
  // begins there, or the last one ends there, with this bend.
  comes?: Joint; goes?: Joint;
};
type Joint = { crossing: CrossingName; bend: Bend };

// How far on either side of JOIN a way of the town and one of the square run together.
const TOGETHER = 74;
function trace({ roads, crossings, share, off, bends, joins, comes, goes }: Plan, before?: (draft: Draft) => void, after?: (draft: Draft) => void) {
  const draft = new Draft();
  if (before) before(draft);
  else if (joins === 'out') draft.road('west', 0, -JOIN - TOGETHER, -JOIN);
  roads.forEach((road, i) => {
    const last = i === roads.length - 1, into = crossings[i - 1], next = crossings[i];
    const turns = into ? { crossing: into, bend: bends?.[i - 1] ?? BEND } : comes, ends = last ? goes : { crossing: next, bend: bends?.[i] ?? BEND };
    const starts = turns ? endOf(turns.crossing, road).end : joins === 'out' ? 0 : 1, dir = starts ? -1 : 1, length = lines[road].length;
    const from = turns ? outOf(turns.crossing, road, turns.bend[1]) : starts ? length : 0, to = ends ? outOf(ends.crossing, road, ends.bend[0]) : starts ? 0 : length;
    const leg: Leg = { road, dir, from, to, share: share[i], off: off?.[i] };
    if (turns) {
      const place = along(lines[road], from, dir * (leg.off ? leg.off(from) : laneAt(lines[road], from, leg.share(from))));
      const n = draft.row.x.length - 1;
      place.angle = dir > 0 ? place.angle : wrap(place.angle + Math.PI);
      round(draft, place, Math.atan2(draft.row.z[n] - draft.row.z[n - 1], draft.row.x[n] - draft.row.x[n - 1]), limits[road]);
    }
    if (!turns && joins === 'out') leg.from = 1;
    strip(draft, leg);
  });
  if (after) after(draft);
  else if (joins === 'in') draft.road('east', 0, JOIN + 1, JOIN + TOGETHER);
  return draft.row;
}
export function build(name: string, plan: Plan, before?: (draft: Draft) => void, after?: (draft: Draft) => void): Way {
  const way = pave(name, trace(plan, before, after), 1), { roads, crossings, joins, comes, goes } = plan;
  way.town = true;
  // The bus knows its way all through the square.
  if (joins === 'in' && !after) way.onward = 'square';
  crossings.forEach((crossing, i) => gate(way, crossing, roads[i], roads[i + 1]));
  way.gates.sort((a, b) => a.line - b.line);
  for (const at of unlit) zebra(way, 'avenue', at, true);
  crossings.forEach((crossing, i) => {
    for (const road of [roads[i], roads[i + 1]]) zebra(way, road, outOf(crossing, road, ZEBRA), false);
  });
  if (comes) zebra(way, roads[0], outOf(comes.crossing, roads[0], ZEBRA), false);
  if (goes) zebra(way, roads[roads.length - 1], outOf(goes.crossing, roads[roads.length - 1], ZEBRA), false);
  way.zebras.sort((a, b) => a.line - b.line);
  return way;
}

// How far along a way it is to a place that it goes past. Ways are looked at whole, once.
export function reaches(way: Way, x: number, z: number) {
  let best = 0, least = Infinity;
  for (let i = 0; i < way.count; i++) {
    const far = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (far < least) [least, best] = [far, i];
  }
  return locate(way, x, z, best * way.step).at;
}

// Whoever turns left waits for those on these: how wide a place both need, and how near one
// of them comes to a place of a way.
const opposite: Record<CrossingName, readonly Route[]> = { station: ['south-north', 'allé-north'], lidl: ['south-allé'] };
// Whom somebody meets there, and whose way it is that they must not stand in.
export type Meets = { from: RoadName; routes: readonly Route[] };
const ROOM = 2.9, BIKES = 2.2;
const traced = new Map<Route, ReturnType<typeof trace>>();
function apart(way: Way, i: number, route: Route) {
  let row = traced.get(route), least = Infinity;
  if (!row) traced.set(route, (row = trace(plans[route])));
  for (let k = 0; k < row.x.length; k++) least = Math.min(least, Math.hypot(row.x[k] - way.x[i], row.z[k] - way.z[i]));
  return least;
}

// The lights on a way, for whoever drives there.
function gate(way: Way, crossing: CrossingName, from: RoadName, to: RoadName) {
  const into = approachOf(crossing, from), away = approachOf(crossing, to), past = onArm(away.arm, PAST, 0);
  const turned = wrap(Math.atan2(away.outS, away.outC) - Math.atan2(into.s, into.c)), turn = Math.abs(turned) < 0.6 ? 0 : turned > 0 ? 1 : -1;
  // Whoever turns left meets those who come from ahead on the same green. Coming out of the
  // side road nobody does.
  const facing = turn < 0 ? crossing === 'station' ? from === 'north' ? 'bridge' : undefined : from === 'allé' ? 'south' : undefined : undefined;
  lit(way, crossing, from, turn, past, facing && { from: facing, routes: opposite[crossing] });
}
// The same for a way off the crossing at `past`, whatever that is.
export function lit(way: Way, crossing: CrossingName, from: RoadName, turn: -1 | 0 | 1, past: { x: number; z: number }, meets?: Meets) {
  const into = approachOf(crossing, from), near = onArm(into.arm, LINE, 0), line = reaches(way, near.x, near.z), clear = reaches(way, past.x, past.z), foes: Foe[] = [];
  if (meets) {
    const facing = meets.from, other = approachOf(crossing, facing), d = outOf(crossing, facing, 0);
    for (const share of [0, 1]) {
      const p = onArm(other.arm, 0, -laneAt(lines[facing], d, share));
      const aside = (i: number) => (way.z[i] - p.z) * other.c - (way.x[i] - p.x) * other.s;
      for (let i = Math.ceil(line); i < clear; i++) if (aside(i) * aside(i + 1) <= 0) {
        foes.push({ at: i, x: way.x[i], z: way.z[i], c: other.c, s: other.s, bikes: false, gate: other });
        break;
      }
    }
  }
  // They wait with the bumper as far on as nobody who comes from there touches it.
  let hold = line;
  // Whoever turns off to the right lets those go first who ride straight on beside them.
  if (turn > 0 && from === 'bridge') {
    const [p, q] = straight[crossing], long = Math.hypot(q.x - p.x, q.z - p.z), c = (q.x - p.x) / long, s = (q.z - p.z) / long;
    const aside = (i: number) => (way.z[i] - p.z) * c - (way.x[i] - p.x) * s;
    for (let i = Math.ceil(line); i < clear; i++) if (aside(i) * aside(i + 1) <= 0) {
      foes.push({ at: i, x: way.x[i], z: way.z[i], c, s, bikes: true, gate: into });
      hold = Math.max(line, i - BIKES);
      break;
    }
  }
  if (meets && foes.length) while (hold < clear && meets.routes.every((route) => apart(way, Math.round(hold) + 1, route) > ROOM)) hold++;
  const one: Gate = { line, hold, clear, turn, way: into, side: 0, foes };
  way.gates.push(one);
  way.gates.sort((a, b) => a.line - b.line);
}

function zebra(way: Way, name: RoadName, d: number, asked: boolean) {
  const road = lines[name], p = along(road, d, 0), at = reaches(way, p.x, p.z), i = Math.min(way.count - 1, Math.round(at));
  const c = -Math.sin(p.angle), s = Math.cos(p.angle), aside = (way.x[i] - p.x) * c + (way.z[i] - p.z) * s, half = halfAt(road, d);
  if (Math.abs(aside) > half || Math.abs((way.x[i] - p.x) * s - (way.z[i] - p.z) * c) > 1.5) return;
  const one: Zebra = { line: at - (asked ? 3.7 : ZEBRA_WIDTH / 2 + 0.7), x: p.x, z: p.z, c, s, half, aside, asked };
  way.zebras.push(one);
}

// On the bridge from one lane over to the other, in the middle of it.
export const inner = () => 0, outer = () => 1;
export const over = (from: 0 | 1, dir: 1 | -1) => (d: number) => {
  const u = ease(((dir > 0 ? d : lines.bridge.length - d) - 34) / 30);
  return from + (1 - 2 * from) * u;
};
// How they take the corners: to the left deep into the crossing, to the right a long way out.
export const LEFT: Bend = [-5, 8], RIGHT: Bend = [-2, 12];
const plans = {
  'avenue-north': { roads: ['avenue', 'north'], crossings: ['station'], share: [outer, inner], bends: [RIGHT], joins: 'out' },
  'avenue-south': { roads: ['avenue', 'bridge', 'south'], crossings: ['station', 'lidl'], share: [inner, inner, inner], bends: [LEFT, LEFT], joins: 'out' },
  'avenue-allé': { roads: ['avenue', 'bridge', 'allé'], crossings: ['station', 'lidl'], share: [inner, outer, inner], bends: [LEFT, RIGHT], joins: 'out' },
  'north-avenue': { roads: ['north', 'avenue'], crossings: ['station'], share: [inner, inner], bends: [LEFT], joins: 'in' },
  'south-avenue': { roads: ['south', 'bridge', 'avenue'], crossings: ['lidl', 'station'], share: [outer, outer, inner], bends: [undefined, RIGHT], joins: 'in' },
  'allé-avenue': { roads: ['allé', 'bridge', 'avenue'], crossings: ['lidl', 'station'], share: [inner, outer, inner], bends: [LEFT, RIGHT], joins: 'in' },
  'north-south': { roads: ['north', 'bridge', 'south'], crossings: ['station', 'lidl'], share: [outer, over(1, 1), inner], bends: [undefined, LEFT] },
  'north-allé': { roads: ['north', 'bridge', 'allé'], crossings: ['station', 'lidl'], share: [outer, outer, inner], bends: [undefined, RIGHT] },
  'south-north': { roads: ['south', 'bridge', 'north'], crossings: ['lidl', 'station'], share: [outer, over(1, -1), inner] },
  'allé-north': { roads: ['allé', 'bridge', 'north'], crossings: ['lidl', 'station'], share: [inner, inner, inner], bends: [LEFT] },
  'south-allé': { roads: ['south', 'allé'], crossings: ['lidl'], share: [inner, inner] },
  'allé-south': { roads: ['allé', 'south'], crossings: ['lidl'], share: [outer, inner] },
} satisfies Record<string, Plan>;
export type Route = keyof typeof plans;
const laid = new Map<string, Way>();
const once = (name: string, make: () => Way) => {
  let way = laid.get(name);
  if (!way) laid.set(name, (way = make()));
  return way;
};
export const townWay = (route: Route): Way => once(route, () => build(route, plans[route]));

// --- The 164, all the way: from one edge of the square to the far end of the allé, and back.

// The two stops right behind a corner are where the road is still wide, so the bus stays by
// the kerb from there on until it narrows, front first.
const NOSE = 9;
// How much of the way out from the kerb is still to go, `d` metres after the stop. The back
// axle comes over so late that the nose, which points to where it goes, never gets further out
// than the lane: somebody may come the other way.
const pulls = (d: number) => (d > 0 ? (1 + d / NOSE) * Math.exp(-d / NOSE) : 1);
const beside = (stop: StopName) => {
  const { road, at, side } = stops[stop], halt = Math.abs(nearest(road, haltOf(stops[stop]).x, haltOf(stops[stop]).z).off);
  return (d: number) => {
    const own = laneAt(road, d, 0, SWING), kerb = Math.min(halt, halfAt(road, d + side * NOSE) - 1.6);
    return own + Math.max(0, kerb - own) * pulls((d - at) * side);
  };
};
const swung = (road: Road) => (d: number) => laneAt(road, d, 0, SWING);
// Where Ellegårdsvej bends two of them would brush past each other. So each keeps further to
// the right there, on its way out and on its way home, but not where a car is parked.
const BOWS = [{ at: 114, out: 0.12, home: 0.12 }, { at: 411, out: 0, home: 0.16 }], REACH = 24;
const bowed = (lane: (d: number) => number, to: 'out' | 'home') => (d: number) =>
  BOWS.reduce((sum, bow) => sum + bow[to] * ease(1.6 - (1.6 * Math.abs(d - bow.at)) / REACH), lane(d));
// Twelve metres need more room in a corner than a car does.
const coaches = {
  out: { ...plans['avenue-allé'], share: [inner, () => 0.9, inner], bends: [[-6, 5], [1, 7]], off: [bowed(swung(lines.avenue), 'out'), undefined, beside('lidl')] },
  home: { ...plans['allé-avenue'], bends: [[-7, 5], [3, 2]], off: [undefined, undefined, bowed(beside('stationEast'), 'home')] },
} satisfies Record<string, Plan>;
export const coachWay = (home: boolean) => once(home ? 'coach-home' : 'coach-out', () => home
  ? build('coach-home', coaches.home, undefined, (draft) => draft.road('east', 0, JOIN + 1, 288))
  : build('coach-out', coaches.out, (draft) => draft.road('west', 0, -288, -JOIN)));
