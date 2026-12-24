// The roads of the street, and every way that leads through them: in at one edge of the
// map and out at another, with a bend wherever it changes from one road to the next.
import { CROSS, EAST, NORTH, SKEW, islands, keepRight, norm, roadPose, type Pose } from '@/lib/street/traffic';
import { wrap } from '../body';
import { INNER, LANE, pave, type Row, type Way } from './ways';

const halfPi = Math.PI / 2;
const span = EAST / Math.cos(CROSS);

// The six roads that lead somewhere, each in one direction: where `d` metres along it
// is, `off` to the right of the lane by the middle, and at which `d` it meets the
// roads across.
type Road = {
  first: number; last: number; lanes: number; limit: number; far: boolean;
  pose: (d: number, off: number, out: Pose) => Pose; over: (d: number) => boolean;
};
const service = (side: number): Road['pose'] => (d, off, out) => {
  out.x = (side > 0 ? 0 : EAST) - side * off;
  out.z = side * d;
  out.angle = side * halfPi;
  return out;
};
const bridge = (dir: number, far: boolean): Road['pose'] => (d, off, out) => {
  roadPose(d * dir, dir * keepRight(d * dir, INNER + off, far), far, out);
  if (dir < 0) out.angle = wrap(out.angle + Math.PI);
  return out;
};
// Whether there is no island in the way of somebody who borrows the other lane.
const open = (dir: number, far: boolean) => (d: number) =>
  !islands.some((o) => o.far === far && Math.abs(o.at - d * dir) < o.length / 2 + 7);
const KMH = 1 / 3.6;
export const roads = {
  south: { first: -250, last: 252, lanes: 2, limit: 52 * KMH, far: false, pose: service(1), over: () => false },
  north: { first: -272, last: 250, lanes: 2, limit: 52 * KMH, far: false, pose: service(-1), over: () => false },
  east: { first: -262, last: 288, lanes: 2, limit: 46 * KMH, far: false, pose: bridge(1, false), over: open(1, false) },
  west: { first: -288, last: 262, lanes: 2, limit: 46 * KMH, far: false, pose: bridge(-1, false), over: open(-1, false) },
  farEast: { first: -245, last: 284, lanes: 1, limit: 43 * KMH, far: true, pose: bridge(1, true), over: open(1, true) },
  farWest: { first: -284, last: 230, lanes: 1, limit: 43 * KMH, far: true, pose: bridge(-1, true), over: open(-1, true) },
} satisfies Record<string, Road>;
export type RoadName = keyof typeof roads;
// Where one road crosses another, along the first.
const meets = (from: RoadName, to: RoadName) => {
  const far = to.startsWith('far') || from.startsWith('far');
  if (from === 'south') return far ? NORTH : 0;
  if (from === 'north') return far ? -NORTH : -EAST * SKEW;
  const at = to === 'north' ? (far ? EAST : span) : 0;
  return from === 'east' || from === 'farEast' ? at : -at;
};

// A bend as a car takes it: the wheel goes over, stays there, and comes back. The
// points of it for one radian per unit of length, from heading 0 on.
const POINTS = 24, TURNING = 0.28;
function bendOf(angle: number, turning: number) {
  const x = [0], z = [0];
  let heading = 0, u = 0, v = 0;
  for (let i = 0; i < POINTS; i++) {
    const t = (i + 0.5) / POINTS, lock = Math.min(1, t / turning, (1 - t) / turning) / (1 - turning);
    const mid = heading + (lock * angle) / POINTS / 2;
    heading += (lock * angle) / POINTS;
    u += Math.cos(mid);
    v += Math.sin(mid);
    x.push(u);
    z.push(v);
  }
  // Of a size that takes one metre of road to either side of the corner.
  const size = (2 * Math.cos(angle / 2)) / norm(u, v);
  return { x: x.map((p) => p * size), z: z.map((p) => p * size) };
}

// A way while it is being laid, point after point: along the roads, round the corners
// and across the yards.
export class Draft {
  readonly row: Row = { x: [], z: [], limit: [], left: [], right: [], over: [] };

  private add(x: number, z: number, limit: number, left = 0, right = 0, over = 0) {
    const { row } = this;
    row.x.push(x);
    row.z.push(z);
    row.limit.push(limit);
    row.left.push(left);
    row.right.push(right);
    row.over.push(over);
  }

  // One lane of a road, from one place on it to another: 0 is the lane by the middle.
  road(name: RoadName, lane: 0 | 1, from: number, to: number) {
    const road: Road = roads[name], off = lane * LANE;
    for (let d = from; ; d = Math.min(to, d + 1)) {
      const p = road.pose(d, off, spot);
      this.add(p.x, p.z, road.limit, off, (road.lanes - 1) * LANE - off, off + (road.over(d) ? 2 * INNER : 0));
      if (d >= to) return this;
    }
  }

  // From the last point, which looks along `angle`, round a corner that lies `size`
  // ahead. `turning` is the part of the bend in which the wheel goes over, or back.
  bend(angle: number, turn: number, size: number, limit: number, turning = TURNING) {
    const { row } = this, { x, z } = bendOf(turn, turning), c = Math.cos(angle), s = Math.sin(angle);
    const ax = row.x[row.x.length - 1], az = row.z[row.z.length - 1];
    for (let i = 1; i < POINTS; i++) this.add(ax + size * (x[i] * c - z[i] * s), az + size * (x[i] * s + z[i] * c), limit);
    return this;
  }

  // On from the last point to each of these in turn, the corners cut by `bend` metres on
  // either side. The last of them is where it ends.
  yard(places: readonly (readonly [x: number, z: number, bend?: number])[], limit: number) {
    const { row } = this;
    if (!row.x.length) this.add(places[0][0], places[0][1], limit);
    for (let i = 0; i < places.length; i++) {
      const [x, z, bend = 0] = places[i], next = places[i + 1];
      const from = row.x.length - 1, dx = x - row.x[from], dz = z - row.z[from], far = norm(dx, dz);
      if (far < 0.01) continue;
      const ax = row.x[from], az = row.z[from], to = next ? far - bend : far;
      for (let d = 0.5; d < to; d += 0.5) this.add(ax + (dx * d) / far, az + (dz * d) / far, limit);
      this.add(ax + (dx * to) / far, az + (dz * to) / far, limit);
      if (next) {
        const angle = Math.atan2(dz, dx);
        this.bend(angle, wrap(Math.atan2(next[1] - z, next[0] - x) - angle), bend, limit, 0.16);
      }
    }
    return this;
  }
}

// A leg of a way: a road, the lane by the middle (0) or the kerb (1), and how much
// room the bend into it takes, to either side of the corner.
type Leg = [road: RoadName, lane?: 0 | 1, bend?: number];
const spot: Pose = { x: 0, z: 0, angle: 0 };
// All of these roads one after the other, the first one from `start` and the last one
// up to `until`.
export function follow(
  draft: Draft, legs: readonly Leg[], until: number = roads[legs[legs.length - 1][0]].last,
  start: number = roads[legs[0][0]].first,
) {
  let from = start;
  legs.forEach(([key, lane = 0], i) => {
    const road: Road = roads[key], off = lane * LANE, next = legs[i + 1];
    if (!next) return void draft.road(key, lane, from, until);
    // Where the two lanes would cross, and from there as far back as the bend takes.
    const [other, side = 0, bend = 8] = next, exit: Road = roads[other];
    const at = meets(key, other), on = meets(other, key);
    const a = { ...road.pose(at - 14, off, spot) }, b = { ...exit.pose(on + 14, side * LANE, spot) };
    const c = Math.cos(a.angle), s = Math.sin(a.angle), u = Math.cos(b.angle), v = Math.sin(b.angle);
    const reach = ((b.x - a.x) * v - (b.z - a.z) * u) / (c * v - s * u);
    const passed = (a.x + reach * c - b.x) * u + (a.z + reach * s - b.z) * v;
    draft.road(key, lane, from, at - 14 + reach - bend);
    draft.bend(a.angle, wrap(b.angle - a.angle), bend, exit.limit);
    from = on + 14 + passed + bend;
  });
  return draft;
}
const lay = (name: string, legs: Leg[]) => pave(name, follow(new Draft(), legs).row, 1);

// Every way that somebody can come in by, and how many take each.
type Choice = { name: string; way: () => Way; share: number };
const laid = new Map<string, Way>();
const choice = (share: number, name: string, ...legs: Leg[]): Choice => ({
  share, name,
  way: () => {
    let way = laid.get(name);
    if (!way) laid.set(name, (way = lay(name, legs)));
    return way;
  },
});
export type Entry = 'south' | 'north' | 'east' | 'west' | 'farEast' | 'farWest';
export const choices: Record<Entry, Choice[]> = {
  // Down Lyngbyvej: straight on, right into Ellegårdsvej, left over the bridge and
  // perhaps back up the other side, or off at the northern bridge already.
  south: [
    choice(0.6, 'south', ['south']),
    choice(0.17, 'south-west', ['south', 1], ['west', 1, 10.5]),
    choice(0.1, 'south-east', ['south', 0], ['east', 0, 10]),
    choice(0.03, 'south-east-north', ['south', 0], ['east', 0, 10], ['north', 0, 9.3]),
    choice(0.05, 'south-farWest', ['south', 1], ['farWest', 0, 8]),
    choice(0.05, 'south-farEast', ['south', 0], ['farEast', 0, 9]),
  ],
  north: [
    choice(0.62, 'north', ['north']),
    choice(0.15, 'north-east', ['north', 1], ['east', 1, 10.5]),
    choice(0.1, 'north-west', ['north', 0], ['west', 0, 10]),
    choice(0.03, 'north-west-south', ['north', 0], ['west', 0, 10], ['south', 0, 9.3]),
    choice(0.05, 'north-farEast', ['north', 1], ['farEast', 0, 8]),
    choice(0.05, 'north-farWest', ['north', 0], ['farWest', 0, 9]),
  ],
  east: [
    choice(0.66, 'east', ['east']),
    choice(0.18, 'east-south', ['east', 1], ['south', 1, 9]),
    choice(0.16, 'east-north', ['east', 0], ['north', 0, 9.3]),
  ],
  west: [
    choice(0.66, 'west', ['west']),
    choice(0.18, 'west-north', ['west', 1], ['north', 1, 9]),
    choice(0.16, 'west-south', ['west', 0], ['south', 0, 9.3]),
  ],
  farEast: [
    choice(0.62, 'farEast', ['farEast']),
    choice(0.2, 'farEast-south', ['farEast', 0], ['south', 1, 7]),
    choice(0.18, 'farEast-north', ['farEast', 0], ['north', 0, 8]),
  ],
  farWest: [
    choice(0.62, 'farWest', ['farWest']),
    choice(0.2, 'farWest-north', ['farWest', 0], ['north', 1, 7]),
    choice(0.18, 'farWest-south', ['farWest', 0], ['south', 0, 8]),
  ],
};
