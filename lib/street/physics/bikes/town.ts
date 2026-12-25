// The cycle tracks out in the town, which go on from those of Ellegårdsvej: on the right of
// it up to the station and round the corner into Vangedevej, and back from beyond the Lidl
// over the bridge. Both are right turns all the way, for which there is a light but nobody
// to give way to but those on foot.
import {
  along, arms, armHalf, halfAt, onArm, roads as streets, TRACK, ZEBRA, ZEBRA_WIDTH, type CrossingName, type Road, type RoadName,
} from '@/lib/street/town';
import type { Pose } from '@/lib/street/traffic';
import { Draft } from '../cars/network';
import { approachOf } from '../crossings';
import type { Approach } from '../junctions';
import { corner, type At } from './corner';

const { avenue, north, south, bridge } = streets, spot: Pose = { x: 0, z: 0, angle: 0 };
// A stretch of track: a place `d` metres along it, and from where to where it is used.
type Leg = { at: At; from: number; to: number };
// Beside a road, from end to end but for what belongs to a crossing: `dir` is 1 for the way
// that the road is counted.
const beside = (road: Road, dir: 1 | -1): Leg => ({
  at: (d, out) => {
    const at = dir > 0 ? d : road.length - d, p = along(road, at, dir * (halfAt(road, at) + TRACK / 2));
    out.x = p.x;
    out.z = p.z;
    out.angle = dir > 0 ? p.angle : p.angle + Math.PI;
    return out;
  },
  from: road.trim[dir > 0 ? 0 : 1], to: road.length - road.trim[dir > 0 ? 1 : 0],
});
// And straight from the end of one to the beginning of the next, round the corner of a crossing.
function across(a: Leg, b: Leg): Leg {
  const p = { ...a.at(a.to, spot) }, q = { ...b.at(b.from, spot) }, angle = Math.atan2(q.z - p.z, q.x - p.x);
  return {
    at: (d, out) => {
      out.x = p.x + d * Math.cos(angle);
      out.z = p.z + d * Math.sin(angle);
      out.angle = angle;
      return out;
    },
    from: 0, to: Math.hypot(q.x - p.x, q.z - p.z),
  };
}
// How much of either side a bend takes.
const BEND = 3.5;
// One after the other, from the beginning of the first to the end of the last. The places
// are `step` metres apart.
function lay(draft: Draft, roads: readonly Leg[], step: number, limit: number, wide: number) {
  const legs = roads.flatMap((leg, i) => (i ? [across(roads[i - 1], leg), leg] : [leg]));
  let { from } = legs[0];
  legs.forEach(({ at, to }, i) => {
    const next = legs[i + 1], turn = next && corner(at, to - 1, next.at, next.from + 1), until = turn ? turn.on - BEND : to;
    for (let d = from; ; d = Math.min(until, d + step)) {
      const p = at(d, spot);
      draft.add(p.x, p.z, limit, wide, wide, 0);
      if (d >= until) break;
    }
    if (!turn) return;
    draft.bend(turn.angle, turn.turn, BEND, limit);
    from = turn.off + BEND;
  });
}
const out = [beside(avenue, 1), beside(north, 1)], home = [beside(south, -1), beside(bridge, -1), beside(avenue, -1)];
export const outward = (draft: Draft, step: number, limit: number, wide: number) => lay(draft, out, step, limit, wide);
export const inward = (draft: Draft, step: number, limit: number, wide: number) => lay(draft, home, step, limit, wide);

// The lights on the way: where the front wheel stops, before the zebra, and where one is over
// the one round the corner.
type Stop = { way: Approach; from: { x: number; z: number }; past: { x: number; z: number } };
const stopAt = (crossing: CrossingName, road: RoadName, into: RoadName): Stop => {
  const [a, b] = [road, into].map((name) => arms[crossing].find((arm) => arm.road.name === name)!);
  const before = ZEBRA + ZEBRA_WIDTH / 2 + 0.3, after = before + 0.4;
  return { way: approachOf(crossing, road), from: onArm(a, before, -armHalf(a, before) - TRACK / 2), past: onArm(b, after, armHalf(b, after) + TRACK / 2) };
};
export const townStops: readonly Stop[] = [stopAt('station', 'avenue', 'north'), stopAt('lidl', 'south', 'bridge'), stopAt('station', 'bridge', 'avenue')];
