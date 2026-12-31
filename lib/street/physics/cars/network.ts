// The roads of the street, and every way that leads through them: in at one edge of the
// map and out at another, with a bend wherever it changes from one road to the next.
import { CIRCLE, CROSS, EAST, NORTH, SKEW, STREET_LANE, islands, keepRight, narrowed, norm, roadPose, type Pose } from '@/lib/street/traffic';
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
// Kongelysvej is narrower than the bridge it comes from.
const inner = (at: number, far: boolean) => {
  const u = far ? Math.max(0, Math.min(1, (-at - 4) / 22)) : 0;
  return INNER + (STREET_LANE - INNER) * u * u * (3 - 2 * u);
};
const bridge = (dir: number, far: boolean): Road['pose'] => (d, off, out) => {
  roadPose(d * dir, dir * keepRight(d * dir, inner(d * dir, far) + off, far), far, out);
  if (dir < 0) out.angle = wrap(out.angle + Math.PI);
  return out;
};
// Whether there is no island in the way of somebody who borrows the other lane.
const open = (dir: number, far: boolean) => (d: number) =>
  !islands.some((o) => o.far === far && Math.abs(o.at - d * dir) < o.length / 2 + 7);
const KMH = 1 / 3.6;
// Round the circle at the end of Kongelysvej: a little to the right, all the way round to the
// left at `turn` metres from its middle, and to the right again onto the street. `off` is how far
// from the middle that begins.
const ROUNDS = (() => {
  const turn = 4.9, ease = 8.5, far = turn + ease, aside = ease + STREET_LANE;
  const off = Math.sqrt(far * far - aside * aside);
  return { turn, ease, aside, off, half: Math.asin(off / far), from: Math.atan2(aside, -off), limit: 13 / 3.6 } as const;
})();
export const roads = {
  south: { first: -250, last: 252, lanes: 2, limit: 52 * KMH, far: false, pose: service(1), over: () => false },
  north: { first: -272, last: 250, lanes: 2, limit: 52 * KMH, far: false, pose: service(-1), over: () => false },
  east: { first: -262, last: 288, lanes: 2, limit: 46 * KMH, far: false, pose: bridge(1, false), over: open(1, false) },
  west: { first: -288, last: 262, lanes: 2, limit: 46 * KMH, far: false, pose: bridge(-1, false), over: open(-1, false) },
  farEast: { first: CIRCLE.at + ROUNDS.off, last: 284, lanes: 1, limit: 43 * KMH, far: true, pose: bridge(1, true), over: open(1, true) },
  farWest: { first: -284, last: -CIRCLE.at - ROUNDS.off, lanes: 1, limit: 43 * KMH, far: true, pose: bridge(-1, true), over: open(-1, true) },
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

// Past the bend Ellegårdsvej has one lane each way: how much of the second one there is.
// The rest of that road is in ./town.
const wide = (road: Road, d: number) => (road === roads.east ? 1 - narrowed(d) : road === roads.west ? 1 - narrowed(-d) : 1);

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

  add(x: number, z: number, limit: number, left = 0, right = 0, over = 0) {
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
    const road: Road = roads[name];
    for (let d = from; ; d = Math.min(to, d + 1)) {
      const share = wide(road, d), off = lane * LANE * share, p = road.pose(d, off, spot), beside = share > 0.5 ? LANE : 0;
      this.add(p.x, p.z, road.limit, lane * beside, (road.lanes - 1 - lane) * beside, lane * beside + (beside && road.over(d) ? 2 * INNER : 0));
      if (d >= to) return this;
    }
  }

  // Round the circle, from the end of `farWest` to the beginning of `farEast`.
  round() {
    const { turn, ease, aside, off, half, from, limit } = ROUNDS, { x, z, angle } = roadPose(CIRCLE.at, 0, true, { x: 0, z: 0, angle: 0 });
    const c = Math.cos(angle), s = Math.sin(angle), n = 8, steps = 40;
    // As one comes: `u` ahead and `v` to the right.
    const put = (u: number, v: number) => this.add(x - u * c + v * s, z - u * s - v * c, limit);
    for (let i = 1; i <= n; i++) put(-off + ease * Math.sin((half * i) / n), aside - ease * Math.cos((half * i) / n));
    for (let i = 1; i < steps; i++) put(turn * Math.cos(from * (1 - (2 * i) / steps)), turn * Math.sin(from * (1 - (2 * i) / steps)));
    for (let i = n; i > 0; i--) put(-off + ease * Math.sin((half * i) / n), ease * Math.cos((half * i) / n) - aside);
    return this;
  }

  // From the last point, which looks along `angle`, round a corner that lies `size`
  // ahead. `turning` is the part of the bend in which the wheel goes over, or back.
  bend(angle: number, turn: number, size: number, limit: number, turning = TURNING) {
    const { row } = this, { x, z } = bendOf(turn, turning), c = Math.cos(angle), s = Math.sin(angle);
    const ax = row.x[row.x.length - 1], az = row.z[row.z.length - 1];
    for (let i = 1; i < POINTS; i++) this.add(ax + size * (x[i] * c - z[i] * s), az + size * (x[i] * s + z[i] * c), limit);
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
function lay(name: string, legs: Leg[]) {
  const dead = legs.findIndex(([road], i) => road === 'farWest' && legs[i + 1]?.[0] === 'farEast') + 1, last = legs[legs.length - 1][0];
  // Whoever goes into Kongelysvej comes to the end of it, turns round and drives out again.
  const draft = follow(new Draft(), dead ? legs.slice(0, dead) : legs);
  if (dead) follow(draft.round(), legs.slice(dead));
  const way = pave(name, draft.row, 1);
  if (last === 'west') way.onward = 'town';
  return way;
}

// Every way that somebody can come in by, and how many take each.
type Choice = { name: string; way: () => Way; share: number };
const laid = new Map<string, Way>();
const kept = (name: string, legs: Leg[]) => {
  let way = laid.get(name);
  if (!way) laid.set(name, (way = lay(name, legs)));
  return way;
};
const choice = (share: number, name: string, ...legs: Leg[]): Choice => ({ share, name, way: () => kept(name, legs) });
export type Entry = 'south' | 'north' | 'east' | 'west' | 'farEast' | 'farWest';
export const choices: Record<Entry, Choice[]> = {
  // Down Lyngbyvej: straight on, right into Ellegårdsvej, left over the bridge and
  // perhaps back up the other side, or off at the northern bridge already.
  south: [
    choice(0.56, 'south', ['south']),
    choice(0.17, 'south-west', ['south', 1], ['west', 1, 10.5]),
    choice(0.1, 'south-east', ['south', 0], ['east', 0, 10]),
    choice(0.03, 'south-east-north', ['south', 0], ['east', 0, 10], ['north', 0, 9.3]),
    choice(0.055, 'south-farWest', ['south', 1], ['farWest', 0, 8], ['farEast']),
    choice(0.035, 'south-farWest-south', ['south', 1], ['farWest', 0, 8], ['farEast', 0], ['south', 1, 7]),
    choice(0.05, 'south-farEast', ['south', 0], ['farEast', 0, 9]),
  ],
  north: [
    choice(0.58, 'north', ['north']),
    choice(0.15, 'north-east', ['north', 1], ['east', 1, 10.5]),
    choice(0.1, 'north-west', ['north', 0], ['west', 0, 10]),
    choice(0.03, 'north-west-south', ['north', 0], ['west', 0, 10], ['south', 0, 9.3]),
    choice(0.05, 'north-farEast', ['north', 1], ['farEast', 0, 8]),
    choice(0.09, 'north-farWest', ['north', 0], ['farWest', 0, 9], ['farEast', 0], ['north', 0, 8]),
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
    choice(0.2, 'farWest', ['farWest'], ['farEast']),
    choice(0.12, 'farWest-farEast-south', ['farWest'], ['farEast', 0], ['south', 1, 7]),
    choice(0.4, 'farWest-north', ['farWest', 0], ['north', 1, 7]),
    choice(0.28, 'farWest-south', ['farWest', 0], ['south', 0, 8]),
  ],
};
// Each of the roads by itself, without what comes after its end.
export const alone = (entry: Entry) => kept('alone ' + entry, [[entry]]);
