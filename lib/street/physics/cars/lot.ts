// The ways into the car park of the Lidl from the three roads at its crossing, round between
// the rows of bays, and out again to any of them. One comes in with the light of one's road.
// Out of it there is none, so whoever leaves lets everybody else go first.
//
// All of them take the same line round the car park. So somebody who found nothing drives on
// round it, and whoever leaves is on the way out from wherever they were.
import { TRACK, WALK, ZEBRA, onArm, arms, type RoadName } from '@/lib/street/town';
import { round as corners, wayIn, wayOut } from '@/lib/street/town/carpark';
import { wrap } from '../body';
import type { Approach } from '../junctions';
import type { Draft } from './network';
import { build, inner, LEFT, lit, outer, over, reaches, RIGHT, round, type Meets, type Route } from './town';
import type { Way } from './ways';

// How fast one drives there, and over the crossing.
const SLOW = 4, CROSSING = 7;
type Corner = readonly [x: number, z: number];

// From where the last line ended, along these, with every corner cut as wide as there is room
// for, and no wider than `WIDE`.
const WIDE = 7.5;
function through(draft: Draft, points: readonly Corner[], limit: number) {
  const { x, z } = draft.row, all: Corner[] = [[x[x.length - 1], z[z.length - 1]], ...points];
  const long = all.slice(1).map(([bx, bz], i) => Math.hypot(bx - all[i][0], bz - all[i][1])), way = all.slice(1).map(([bx, bz], i) => Math.atan2(bz - all[i][1], bx - all[i][0]));
  const half = way.slice(1).map((a, i) => Math.tan(Math.abs(wrap(a - way[i])) / 2));
  // What a corner takes of the lines before and behind it, which the next one needs as well.
  const cut = half.map((t, i) => {
    const before = i ? (long[i] * t) / (t + half[i - 1] || 1) : long[i] - 0.5, behind = i < half.length - 1 ? (long[i + 1] * t) / (t + half[i + 1] || 1) : long[i + 1] - 0.5;
    return Math.min(before, behind, WIDE * t);
  });
  way.forEach((a, i) => {
    const from = i ? cut[i - 1] : 0, to = long[i] - (cut[i] ?? 0), c = Math.cos(a), s = Math.sin(a), [ax, az] = all[i];
    for (let d = from; ; d = Math.min(to, d + 1)) {
      if (i || d) draft.add(ax + d * c, az + d * s, limit);
      if (d >= to) break;
    }
    if (i === way.length - 1) return;
    const turn = wrap(way[i + 1] - a), radius = cut[i] / Math.max(1e-6, half[i]), n = Math.ceil(radius * Math.abs(turn)), side = Math.sign(turn);
    const mx = ax + to * c - side * radius * s, mz = az + to * s + side * radius * c;
    for (let k = 1; k < n; k++) {
      const b = a + (turn * k) / n;
      draft.add(mx + side * radius * Math.sin(b), mz - side * radius * Math.cos(b), limit);
    }
  });
}
const past = ({ x, z, angle }: typeof wayIn, far: number) => [x + far * Math.cos(angle), z + far * Math.sin(angle)] as const;
// Round again: by way of the asphalt in front of the doors.
const again: readonly Corner[] = [[-815.4, -646.6], [-822.7, -647.4]];
const lap = corners.slice(1, -1), end = corners[corners.length - 1];

export type Gateway = 'avenue' | 'north' | 'south' | 'allé';
const into: Record<Gateway, Parameters<typeof build>[1]> = {
  avenue: { roads: ['avenue', 'bridge'], crossings: ['station'], share: [inner, outer], bends: [LEFT], joins: 'out', goes: { crossing: 'lidl', bend: [1, 3] } },
  north: { roads: ['north', 'bridge'], crossings: ['station'], share: [outer, outer], goes: { crossing: 'lidl', bend: [1, 3] } },
  south: { roads: ['south'], crossings: [], share: [inner], goes: { crossing: 'lidl', bend: [-3, 3] } },
  allé: { roads: ['allé'], crossings: [], share: [inner], goes: { crossing: 'lidl', bend: [-5, 3] } },
};
const outOf: Record<Gateway, Parameters<typeof build>[1]> = {
  avenue: { roads: ['bridge', 'avenue'], crossings: ['station'], share: [outer, inner], bends: [RIGHT], joins: 'in', comes: { crossing: 'lidl', bend: [1, 4] } },
  north: { roads: ['bridge', 'north'], crossings: ['station'], share: [over(1, -1), inner], comes: { crossing: 'lidl', bend: [1, 4] } },
  south: { roads: ['south'], crossings: [], share: [inner], comes: { crossing: 'lidl', bend: [1, 8] } },
  allé: { roads: ['allé'], crossings: [], share: [inner], comes: { crossing: 'lidl', bend: [1, 8] } },
};
// By which road they get to the crossing, and whom they meet on it who has green as well.
const roadTo: Record<Gateway, RoadName> = { avenue: 'bridge', north: 'bridge', south: 'south', allé: 'allé' };
const ahead: Meets = { from: 'allé', routes: ['allé-south', 'allé-avenue'] satisfies Route[] };

// Whether whoever stands first at the way out can go. See ./trips, which looks.
export const exit: Approach = { x: 0, z: 0, c: 1, s: 0, outC: 1, outS: 0, stop: 0, far: 0, deck: false, north: true, east: false, open: false, mouth: true };

// Where on such a way the car park begins, where the round of it does, and where that ends:
// nobody turns off into a bay before or after.
export type Lap = { enters: number; from: number; to: number };
const laps = new Map<Way, Lap>();
export const lapOf = (way: Way) => laps.get(way);
const laid = new Map<string, Way>();
const once = (name: string, make: () => Way) => {
  let way = laid.get(name);
  if (!way) laid.set(name, (way = make()));
  return way;
};
const mark = (way: Way) => {
  const at = ([x, z]: Corner) => reaches(way, x, z), [first] = corners;
  laps.set(way, { enters: at(past(wayIn, TRACK + WALK)), from: at(first), to: at([end[0] + 0.6, end[1] + 5]) });
  return way;
};

export const lotWay = (from: Gateway) => once('in ' + from, () => {
  const plan = into[from], road = roadTo[from], arm = arms.lidl.find((a) => a.road.name === road)!;
  const way = build(from + '-lidl', plan, undefined, (draft) => {
    const { x, z } = draft.row, n = x.length - 1;
    round(draft, wayIn, Math.atan2(z[n] - z[n - 1], x[n] - x[n - 1]), CROSSING);
    draft.add(wayIn.x, wayIn.z, CROSSING);
    // Once round, and as far again as somebody needs who goes on looking.
    through(draft, [past(wayIn, 4), ...corners.slice(0, 1), ...lap, ...again, ...lap.slice(0, 5)], SLOW);
  });
  const turned = wrap(wayIn.angle - arm.heading - Math.PI), turn = Math.abs(turned) < 0.6 ? 0 : turned > 0 ? 1 : -1, [px, pz] = past(wayIn, TRACK + WALK + 1);
  lit(way, 'lidl', road, turn, { x: px, z: pz }, from === 'south' ? ahead : undefined);
  return mark(way);
});
export const lotExit = (to: Gateway) => once('out ' + to, () => {
  const plan = outOf[to];
  const way = build('lidl-' + to, plan, (draft) => {
    const [first] = corners;
    draft.add(first[0] + 6, first[1] - 4.2, SLOW);
    through(draft, [first, ...lap, end, past(wayOut, -(TRACK + WALK) - 0.5), [wayOut.x, wayOut.z]], SLOW);
  });
  // With the bumper behind the pavement they look, and then they have to get over all of it.
  const [bx, bz] = past(wayOut, -(TRACK + WALK) - 0.4), line = reaches(way, bx, bz), road = roadTo[to], arm = arms.lidl.find((a) => a.road.name === road)!;
  const { x, z } = onArm(arm, ZEBRA + 2, 0), turned = wrap(arm.heading - wayOut.angle);
  way.gates.push({ line, hold: line, clear: reaches(way, x, z), turn: Math.abs(turned) < 0.6 ? 0 : turned > 0 ? 1 : -1, way: exit, side: 0, foes: [] });
  way.gates.sort((a, b) => a.line - b.line);
  return mark(way);
});
