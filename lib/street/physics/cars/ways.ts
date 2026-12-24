// The ways through the street: from one edge of the map to another, as a row of
// points that the back axle of a car follows. A way knows what its road is like and
// nothing about who is on it. Who goes where is in ./arrivals.
//
// The place to the side of a way is counted to the right, in metres.
import { CROSS, EAST, NORTH, SKEW, islands, keepRight, norm, roadPose, type Pose } from '@/lib/street/traffic';
import { wrap } from '../body';
import { approaches, type Approach } from '../junctions';

// From one lane to the next.
export const LANE = 3.55;
const INNER = 1.75;
const halfPi = Math.PI / 2;
const span = EAST / Math.cos(CROSS);

// Somebody whose way crosses that of a car that turns: cyclists who go straight on,
// or the traffic from ahead. They come along `c` and `s`, past `x` and `z`, which the
// way of the car reaches at `at`. Nobody comes while `gate` is shut to them.
export type Foe = { at: number; x: number; z: number; c: number; s: number; bikes: boolean; gate?: Approach };
// A junction on a way. The front bumper stops at `line`, and the back one is clear of
// it at `clear`. Whoever turns waits for the foes with the bumper at `hold`.
export type Gate = {
  line: number; hold: number; clear: number; turn: -1 | 0 | 1; way: Approach; side: number; foes: Foe[];
};
export type Way = {
  name: string;
  // How far apart the points are, how many, and which way the car goes: -1 is backing.
  step: number; count: number; gear: 1 | -1;
  x: Float32Array; z: Float32Array; c: Float32Array; s: Float32Array;
  // One part in so many metres, more than 0 to the right.
  bend: Float32Array;
  // The speed that the road allows, in bends as well, for somebody who takes them at
  // `LEANS` and brakes for them in good time.
  pace: Float32Array;
  // How far to either side there is another lane the same way, and how far to the
  // left somebody can go who borrows the lane of the others.
  left: Float32Array; right: Float32Array; over: Float32Array;
  gates: Gate[];
  };
// What a bend asks of the tyres at `pace`, in metres a second and second, and how
// soon the brakes come on for it.
export const LEANS = 3;
const EASES = 1.7;

// A row of places turned into a way. `limit` is how fast one may go at each.
type Row = { x: number[]; z: number[]; limit: number[]; left: number[]; right: number[]; over: number[] };
export function pave(name: string, row: Row, step: number, gear: 1 | -1 = 1): Way {
  const along = [0];
  for (let i = 1; i < row.x.length; i++) along.push(along[i - 1] + norm(row.x[i] - row.x[i - 1], row.z[i] - row.z[i - 1]));
  const count = Math.max(4, Math.floor(along[along.length - 1] / step) + 1);
  const of = () => new Float32Array(count);
  const way: Way = {
    name, step, count, gear, x: of(), z: of(), c: of(), s: of(), bend: of(), pace: of(), left: of(), right: of(), over: of(), gates: [],
  };
  const limit = of(), angle = new Float64Array(count);
  for (let i = 0, k = 1; i < count; i++) {
    while (k < along.length - 1 && along[k] < i * step) k++;
    const f = Math.min(1, Math.max(0, (i * step - along[k - 1]) / Math.max(1e-6, along[k] - along[k - 1])));
    way.x[i] = row.x[k - 1] + f * (row.x[k] - row.x[k - 1]);
    way.z[i] = row.z[k - 1] + f * (row.z[k] - row.z[k - 1]);
    const near = f < 0.5 ? k - 1 : k;
    limit[i] = row.limit[near];
    way.left[i] = row.left[near];
    way.right[i] = row.right[near];
    way.over[i] = row.over[near];
  }
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1);
    const heading = Math.atan2(gear * (way.z[b] - way.z[a]), gear * (way.x[b] - way.x[a]));
    angle[i] = i ? angle[i - 1] + wrap(heading - angle[i - 1]) : heading;
    way.c[i] = Math.cos(heading);
    way.s[i] = Math.sin(heading);
  }
  const reach = Math.max(1, Math.round(1.5 / step));
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - reach), b = Math.min(count - 1, i + reach);
    way.bend[i] = (gear * (angle[b] - angle[a])) / ((b - a) * step);
  }
  for (let i = count - 1; i >= 0; i--) {
    const next = i < count - 1 ? way.pace[i + 1] : Infinity;
    way.pace[i] = Math.min(limit[i], Math.sqrt(LEANS / Math.max(1e-4, Math.abs(way.bend[i]))), Math.sqrt(next * next + 2 * EASES * step));
  }
  for (const [n, junction] of approaches.entries()) for (let k = 0; k < 3; k++) gate(way, junction, k, n);
  way.gates.sort((a, b) => a.line - b.line);
  return way;
}

// How far to the right of its own line somebody comes along who goes straight on:
// cyclists beside the service roads, and those from ahead on the bridges.
const RIDERS = 6.22, BRIDGE_RIDERS = 7.9;
// Look for the place where a way comes to a junction, and for what it meets there.
function gate(way: Way, ways: Approach[], k: number, junction: number) {
  const from = ways[k], { x, z, c, s } = from;
  const ahead = (i: number) => (way.x[i] - x) * c + (way.z[i] - z) * s;
  const aside = (i: number) => (way.z[i] - z) * c - (way.x[i] - x) * s;
  // The middle of an ordinary car stands `stop` short of the middle of the junction.
  const front = 2.82 - from.stop;
  let i = 0;
  const enters = (i: number) => {
    const right = aside(i);
    return way.c[i] * c + way.s[i] * s > 0.85 && right > (from.deck ? 0 : -2) && right < 7;
  };
  while (i < way.count - 1 && !(ahead(i) <= front && ahead(i + 1) > front && enters(i))) i++;
  if (i >= way.count - 2) return;
  const line = (i + front - ahead(i)) * way.step;
  // Off it again: past the zebra on the other side, or on the road that crosses.
  let j = i;
  const out = (i: number) => {
    for (const { x, z, outC, outS, far } of ways) {
      if (way.c[i] * outC + way.s[i] * outS > 0.92 && (way.x[i] - x) * outC + (way.z[i] - z) * outS > far + 1) return true;
    }
    return false;
  };
  while (j < way.count - 1 && !out(j)) j++;
  const round = Math.min(way.count - 1, j + Math.round(8 / way.step));
  const turned = wrap(Math.atan2(way.s[round], way.c[round]) - Math.atan2(way.s[i], way.c[i]));
  const turn = Math.abs(turned) < 0.6 ? 0 : turned > 0 ? 1 : -1;
  const foes: Foe[] = [];
  const meet = (right: number, back: number, bikes: boolean) => {
    const sign = Math.sign(right - aside(i)) || 1;
    let n = i;
    while (n < j && (right - aside(n)) * sign > 0) n++;
    if (n >= j) return;
    foes.push({ at: n * way.step, x: way.x[n], z: way.z[n], c: back * c, s: back * s, bikes, gate: back < 0 ? ways[3 - k] : undefined });
  };
  if (turn > 0 && !(from.deck && from.north)) meet(from.deck ? BRIDGE_RIDERS : RIDERS, 1, true);
  // The service roads are one way, so nobody comes from ahead there.
  if (turn < 0 && from.deck) {
    meet(-INNER, -1, false);
    if (!from.north) {
      meet(-INNER - LANE, -1, false);
      meet(-BRIDGE_RIDERS, -1, true);
    }
  }
  const first = foes.reduce((least, foe) => Math.min(least, foe.at), Infinity);
  way.gates.push({
    line, turn, way: from, side: junction % 2 ? -1 : 1, foes,
    hold: Math.max(line, first - (turn > 0 ? 1.5 : 2.3)), clear: j * way.step,
  });
}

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
const roads = {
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
function bendOf(angle: number) {
  const x = [0], z = [0];
  let heading = 0, u = 0, v = 0;
  for (let i = 0; i < POINTS; i++) {
    const t = (i + 0.5) / POINTS, lock = Math.min(1, t / TURNING, (1 - t) / TURNING) / (1 - TURNING);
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

// A leg of a way: a road, the lane by the middle (0) or the kerb (1), and how much
// room the bend into it takes, to either side of the corner.
type Leg = [road: RoadName, lane?: 0 | 1, bend?: number];
const spot: Pose = { x: 0, z: 0, angle: 0 };
function lay(name: string, legs: Leg[]): Way {
  const row: Row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
  const add = (x: number, z: number, road: Road, off = NaN, d = 0) => {
    row.x.push(x);
    row.z.push(z);
    row.limit.push(road.limit);
    row.left.push(off || 0);
    row.right.push(off >= 0 ? (road.lanes - 1) * LANE - off : 0);
    row.over.push(off >= 0 ? off + (road.over(d) ? 2 * INNER : 0) : 0);
  };
  let from: number = roads[legs[0][0]].first;
  legs.forEach(([key, lane = 0], i) => {
    const road: Road = roads[key], off = lane * LANE, next = legs[i + 1];
    let to = road.last, corner: undefined | { c: number; s: number; bend: number; angle: number; u: number; to: Road };
    if (next) {
      // Where the two lanes would cross, and from there as far back as the bend takes.
      const [other, side = 0, bend = 8] = next, exit: Road = roads[other];
      const at = meets(key, other), on = meets(other, key);
      const a = { ...road.pose(at - 14, off, spot) }, b = { ...exit.pose(on + 14, side * LANE, spot) };
      const c = Math.cos(a.angle), s = Math.sin(a.angle), u = Math.cos(b.angle), v = Math.sin(b.angle);
      const reach = ((b.x - a.x) * v - (b.z - a.z) * u) / (c * v - s * u);
      const passed = (a.x + reach * c - b.x) * u + (a.z + reach * s - b.z) * v;
      to = at - 14 + reach - bend;
      corner = { c, s, bend, angle: wrap(b.angle - a.angle), u: on + 14 + passed + bend, to: exit };
    }
    for (let d = from; d < to; d++) {
      const p = road.pose(d, off, spot);
      add(p.x, p.z, road, off, d);
    }
    const p = road.pose(to, off, spot), ax = p.x, az = p.z;
    add(ax, az, road, off, to);
    if (!corner) return;
    const { c, s, bend } = corner, { x, z } = bendOf(corner.angle);
    for (let i = 1; i < POINTS; i++) add(ax + bend * (x[i] * c - z[i] * s), az + bend * (x[i] * s + z[i] * c), corner.to);
    from = corner.u;
  });
  return pave(name, row, 1);
}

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

// Read the way `at` so many metres along it. One object for whoever asks last.
export const here = { x: 0, z: 0, c: 1, s: 0, bend: 0 };
export function read(way: Way, at: number) {
  const f = Math.max(0, Math.min(way.count - 1.001, at / way.step)), i = Math.floor(f), t = f - i;
  const { x, z, c, s, bend } = way;
  here.x = x[i] + t * (x[i + 1] - x[i]);
  here.z = z[i] + t * (z[i + 1] - z[i]);
  const u = c[i] + t * (c[i + 1] - c[i]), v = s[i] + t * (s[i + 1] - s[i]), size = 1 / Math.sqrt(u * u + v * v);
  here.c = u * size;
  here.s = v * size;
  here.bend = bend[i] + t * (bend[i + 1] - bend[i]);
  return here;
}

// How far along a way a place is, looking near `guess`, and how far to the right. That
// is Infinity for a place that is beside no part of the way near there, such as one
// behind the middle of a bend.
export const found = { at: 0, off: 0 };
export function locate(way: Way, x: number, z: number, guess: number) {
  const { step, count, gear } = way;
  let i = Math.round(Math.max(0, Math.min(count - 1, guess / step)));
  for (let k = 0; k < 7; k++) {
    const dx = x - way.x[i], dz = z - way.z[i], c = way.c[i], s = way.s[i];
    const off = dz * c - dx * s, ahead = (gear * (dx * c + dz * s)) / (step * Math.max(0.4, 1 - way.bend[i] * off));
    const next = Math.round(Math.max(0, Math.min(count - 1, i + ahead)));
    if (next === i) {
      found.at = Math.max(0, i + ahead) * step;
      found.off = off;
      return found;
    }
    i = next;
  }
  found.at = i * step;
  found.off = Infinity;
  return found;
}
