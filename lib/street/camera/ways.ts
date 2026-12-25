// Ways through the air for a camera that is on its own: along the roads of the town and the
// one that leads there from the square, from any place on them to any other, and how it gets
// along such a way without being late for a bend.
import { EDGE, land } from '@/lib/street/land';
import { along, lidl, nearest, roads, type RoadName } from '@/lib/street/town';
import { JOIN, roadPose } from '@/lib/street/traffic';
import { clamp, mix, type Place } from './stage';

export type Spot = { x: number; z: number };
// A place on the roads: which one, and how many metres along it. The avenue goes on past its
// beginning to the crossing on the square.
export type Mark = { road: RoadName; d: number };

// Up to there the avenue is Ellegårdsvej, as lib/street/traffic.ts has it.
export const SQUARE = JOIN;
export type Near = Mark & { away: number };
export function markOf({ x, z }: Spot): Near {
  let best: Near = { road: 'avenue', d: 0, away: Infinity };
  for (const road of Object.keys(roads) as RoadName[]) {
    const { d, away } = nearest(roads[road], x, z);
    if (away < best.away) best = { road, d, away };
  }
  // East of where it begins.
  const start = roads.avenue;
  if (x > start.x[0]) best = { road: 'avenue', d: Math.max(SQUARE, start.x[0] - x), away: Math.abs(z - at({ road: 'avenue', d: Math.max(SQUARE, start.x[0] - x) }).z) };
  return best;
}
export function at({ road, d }: Mark, off = 0): Spot & { angle: number } {
  if (road !== 'avenue' || d >= 0) return along(roads[road], d, off);
  // The other way round there: it is measured from the crossing, to the east.
  const { x, z, angle } = roadPose(JOIN - d, -off);
  return { x, z, angle: angle + Math.PI };
}

// Which road one comes from, on the way out from the square: each begins where that one ends.
const before: Record<RoadName, RoadName | undefined> = { avenue: undefined, north: 'avenue', bridge: 'avenue', allé: 'bridge', south: 'bridge' };
// All of them from the square to this one.
const down = (road: RoadName): RoadName[] => (before[road] ? [...down(before[road]), road] : [road]);

// From one place on the roads to another, a point every so many metres.
const EVERY = 4;
export function way(from: Mark, to: Mark, off = 0): Spot[] {
  const a = down(from.road), b = down(to.road), points: Spot[] = [];
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  const run = (road: RoadName, start: number, end: number) => {
    const count = Math.max(1, Math.round(Math.abs(end - start) / EVERY)), side = end < start ? -off : off;
    for (let i = 0; i <= count; i++) {
      const { x, z } = at({ road, d: mix(start, end, i / count) }, side);
      points.push({ x, z });
    }
  };
  if (from.road === to.road) run(from.road, from.d, to.d);
  else {
    // Back up to the crossing where the two part, and down the other one.
    if (same === a.length) run(from.road, from.d, roads[from.road].length);
    else for (let i = a.length - 1; i >= same; i--) run(a[i], i === a.length - 1 ? from.d : roads[a[i]].length, 0);
    if (same === b.length) run(to.road, roads[to.road].length, to.d);
    else for (let i = same; i < b.length; i++) run(b[i], 0, i === b.length - 1 ? to.d : roads[b[i]].length);
  }
  return points;
}
// Corners are cut: each point is the middle of those around it.
const AROUND = 4;
const rounded = (points: readonly Spot[]) => points.map((point, i) => {
  const r = Math.min(AROUND, i, points.length - 1 - i);
  let x = 0, z = 0;
  for (let j = i - r; j <= i + r; j++) [x, z] = [x + points[j].x, z + points[j].z];
  return r ? { x: x / (2 * r + 1), z: z / (2 * r + 1) } : point;
});

// A way that one can fly: how long it is, where one is so far along, and how sharply it bends.
export class Airway {
  readonly length: number;
  private readonly points: readonly Spot[];
  private readonly from: number[] = [0];

  // `high` is how high above the ground, by the part of the way that is behind one.
  constructor(points: readonly Spot[], private readonly high: (u: number) => number) {
    this.points = rounded(rounded(points));
    for (let i = 1; i < this.points.length; i++) this.from.push(this.from[i - 1] + Math.hypot(this.points[i].x - this.points[i - 1].x, this.points[i].z - this.points[i - 1].z));
    this.length = this.from[this.from.length - 1];
  }

  at(gone: number): Place {
    const { points, from, length } = this, d = clamp(gone, 0, length);
    let i = Math.max(1, Math.min(points.length - 1, Math.floor((d / (length || 1)) * (points.length - 1))));
    while (i < points.length - 1 && from[i] < d) i++;
    while (i > 1 && from[i - 1] > d) i--;
    const u = clamp((d - from[i - 1]) / (from[i] - from[i - 1] || 1)), a = points[i - 1], b = points[i], x = mix(a.x, b.x, u), z = mix(a.z, b.z, u);
    return { x, z, y: land(x, z) + this.high(d / (length || 1)) };
  }

  // Radians to a metre, over the next so many of them.
  bend(gone: number, ahead = 24) {
    const a = this.at(gone), b = this.at(gone + ahead / 2), c = this.at(gone + ahead);
    const first = Math.atan2(b.z - a.z, b.x - a.x), then = Math.atan2(c.z - b.z, c.x - b.x), by = Math.abs(Math.atan2(Math.sin(then - first), Math.cos(then - first)));
    return gone + ahead > this.length ? 0 : (2 * by) / ahead;
  }
}

// Where the town and the square end for whoever drives there: they are gone in a moment. A
// camera that is with them stays behind.
const dead: readonly Spot[] = (['north', 'allé', 'south'] as const).map((name) => at({ road: name, d: roads[name].length }));
export const ends = ({ x, z }: Spot, room = 24) => (x > EDGE ? x > 128 || Math.abs(z) > 140 : dead.some((end) => Math.hypot(end.x - x, end.z - z) < room));
// Whether they are still there after so many seconds, going on along the road they are on.
export function staysOn(who: Spot & { vx: number; vz: number }, seconds: number, mark = who.x > EDGE ? undefined : markOf(who)) {
  const { x, z, vx, vz } = who, speed = Math.hypot(vx, vz);
  if (ends(who)) return false;
  if (speed < 0.3) return true;
  if (!mark) return x + vx * seconds < EDGE || !ends({ x: x + vx * seconds, z: z + vz * seconds });
  const { angle } = at(mark), on = Math.sign(vx * Math.cos(angle) + vz * Math.sin(angle));
  // The avenue and the bridge lead on to other roads.
  return on < 0 || mark.road === 'avenue' || mark.road === 'bridge' || mark.away > 14 || mark.d + speed * seconds < roads[mark.road].length;
}

// The roof before the doors of the Lidl is as thin as a board, and so not among what stands in
// a camera's way (see `shop` in lib/street/model/town/lidl.ts). In metres from the door: how far
// it goes to the left and to the right of whoever comes out, how far out, and how high it is.
const { door } = lidl, PORCH = { left: 6.6, right: 10.5, out: 2.6, up: 3.2 };
// Whether it is between somebody under it and a camera above it.
export function roofed(from: Place, to: Place) {
  if (Math.abs(from.x - door.x) + Math.abs(from.z - door.z) > 18) return false;
  const y = land(door.x, door.z) + PORCH.up, u = (y - from.y) / (to.y - from.y);
  if (from.y >= y || to.y <= y) return false;
  const x = mix(from.x, to.x, u) - door.x, z = mix(from.z, to.z, u) - door.z, c = Math.cos(door.angle), s = Math.sin(door.angle), out = x * c + z * s, left = x * s - z * c;
  return out > -0.3 && out < PORCH.out && left > -PORCH.right && left < PORCH.left;
}
