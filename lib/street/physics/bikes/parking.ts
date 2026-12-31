// Where a bicycle can be left. Nothing here says who leaves one where, or how they get
// there: these are only the places that the street has for it, read off what stands in
// it. In the stand by the pizzeria and at the hoops of the paved place, against any wall
// that has no door or shop window there, and against any lamp beside a track, as
// everybody does who is only going to be a minute.
import { rack, rackAt } from '@/lib/street/plan/gym';
import { pizzaDoor, pizzaFront, pizzaHome, pizzaRack, pizzaStand } from '@/lib/street/pizza';
import { entrances, fronts, shops } from '@/lib/street/plan';
import { streetLights, type Pose } from '@/lib/street/traffic';
import { wrap } from '../body';
import type { Box } from '../cars/ground';
import { REAR, STEP, lines, type Line, type Track } from './tracks';

export type Spot = Pose & {
  index: number;
  kind: 'rack' | 'wall' | 'lamp';
  // The track that it is beside, to the right of it.
  line: Line;
  // Which way it leans when nobody holds it: 1 is to the right.
  lean: -1 | 0 | 1;
  // Beside it, where the bicycle comes to a stop before it is pushed up against the wall.
  stopX: number; stopZ: number;
  // Where its rider walks up to it.
  footX: number; footZ: number;
  // For one out in the town, which no line of the square goes by (./cycles): what stands near it,
  // and which way they turn it by hand before they ride off.
  things?: readonly Box[]; turns?: number;
};
export const spots: Spot[] = [];
// `right` is how far to the right of the middle of it somebody stands, and `behind` how
// far behind. It stops `aside` metres that way too.
function put(kind: Spot['kind'], line: Line, { x, z, angle }: Pose, lean: Spot['lean'], right: number, behind: number, aside = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  spots.push({
    index: spots.length, kind, line, x, z, angle: wrap(angle), lean, stopX: x - aside * s, stopZ: z + aside * c,
    footX: x - right * s - behind * c, footZ: z + right * c - behind * s,
  });
}

// How near a track comes to a place, as metres to the right of it, and the way it goes
// there. The track is left in `at`.
const at: Pose = { x: 0, z: 0, angle: 0 };
function beside(line: Line, x: number, z: number) {
  const { from, to } = lines[line];
  let best = from, least = Infinity;
  for (let step = 4, a = from, b = to; step > 0.01; step /= 8) {
    for (let d = a; d <= b; d += step) {
      lines[line].at(d, at);
      const gap = (x - at.x) ** 2 + (z - at.z) ** 2;
      if (gap >= least) continue;
      least = gap;
      best = d;
    }
    a = best - step;
    b = best + step;
  }
  lines[line].at(best, at);
  return (z - at.z) * Math.cos(at.angle) - (x - at.x) * Math.sin(at.angle);
}
const all = Object.keys(lines) as Line[];

// From the middle of a lamp to that of the bicycle, and from a wall. The people walk on
// the other side.
const POST = 0.46, WALL = 0.35, FOOT = 0.72, PUSH = 0.62;
// Further from the square than this there is nothing to stop for.
const FAR = 95;
for (const { x, z } of streetLights) for (const line of all) {
  if (Math.abs(x - 20) > FAR || Math.abs(z) > FAR + 25) continue;
  const off = beside(line, x, z);
  if (off < 0.9 || off > 2 || Math.hypot(x - at.x, z - at.z) > 2) continue;
  const c = Math.cos(at.angle), s = Math.sin(at.angle);
  put('lamp', line, { x: x - POST * s - 0.1 * c, z: z + POST * c - 0.1 * s, angle: at.angle }, -1, FOOT, 0);
}

// Along a front, but not across a door or a window that somebody looks into.
type Front = { angle: number; length: number; at: (u: number, depth?: number) => { x: number; z: number } };
function against(front: Front, line: Line, from: number, to: number, keep: readonly (readonly [u: number, room: number])[]) {
  for (let u = from; u <= to; u += 2.6) {
    if (keep.some(([v, room]) => Math.abs(u - v) < room + 0.95)) continue;
    const { x, z } = front.at(u, WALL);
    beside(line, x, z);
    const along = Math.cos(front.angle - at.angle) > 0 ? front.angle : front.angle + Math.PI;
    put('wall', line, { x, z, angle: along }, 1, -FOOT - 0.2, 0, -PUSH);
  }
}
const DOOR = 0.9, WINDOW = 0.8;
against(fronts.lyngbyvej, 'south', 3.4, 35.6, [
  ...entrances.lyngbyvej.map((u) => [u, DOOR] as const), [shops.waxing.u, DOOR], [shops.wellness.u, DOOR],
  [23.1, WINDOW], [27.6, WINDOW], [32.4, WINDOW],
]);
// Benches as well as doors.
against(fronts.ellegardsvej, 'west', 3.2, 36, [
  ...entrances.ellegardsvej.map((u) => [u, DOOR] as const), [shops.salon.u, DOOR], [10.2, 1], [14.6, 1], [24.2, WINDOW], [30.4, WINDOW],
]);
const pizzeria: Front = {
  angle: pizzaFront.angle, length: pizzaFront.length,
  at: (u, depth = 0) => ({ x: pizzaFront.x + depth, z: pizzaFront.z - u }),
};
// Not behind the tables, where nobody gets through with a bicycle.
against(pizzeria, 'south', 1.6, 5.6, [[pizzaFront.z - pizzaDoor.z, DOOR], [pizzaFront.z - pizzaHome.z, DOOR]]);

// At the hoops where Gentoftegade used to come out: between two of them.
for (let i = 0; i < 5; i++) put('rack', 'north', { x: 50.38 + 0.7 * i, z: -38.25 - 0.6 * i, angle: -Math.PI / 2 }, 0, -0.1, 1.25);
// In the covered stand by the pizzeria (lib/street/model/pizzeria.ts) they stand side by
// side with the front wheel in, where there is no post of the roof.
export const stand: Pose = { x: pizzaStand.x, z: pizzaStand.z, angle: pizzaStand.angle };
for (const i of pizzaRack.free) {
  const c = Math.cos(stand.angle), s = Math.sin(stand.angle), u = pizzaRack.at(i), v = 0.42;
  put('rack', 'south', { x: stand.x + u * c - v * s, z: stand.z + u * s + v * c, angle: stand.angle - Math.PI / 2 }, 0, 0, 1.3);
}

// Along the terrace of the gym, with the front wheel to its wall.
for (let i = 0; i < rack.count; i++) put('rack', 'south', rackAt(i), 0, 0, 1.3);

// Where on a way the back wheel is level with that of a bicycle that stands at a place,
// or -1 if the way does not go by there.
const passes = new WeakMap<Track, Float32Array>();
const reaches = new WeakMap<Spot, { way: Track; at: number }>();
function reachOf(way: Track, spot: Spot) {
  let one = reaches.get(spot);
  if (one?.way === way) return one.at;
  const x = spot.stopX - REAR * Math.cos(spot.angle), z = spot.stopZ - REAR * Math.sin(spot.angle);
  let best = -1, least = 5 ** 2;
  for (let i = 0; i < way.count; i++) {
    const gap = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (gap >= least) continue;
    least = gap;
    best = i * STEP;
  }
  reaches.set(spot, (one = { way, at: best }));
  return one.at;
}
export function passing(way: Track, spot: Spot) {
  if (spot.things) return reachOf(way, spot);
  let list = passes.get(way);
  if (!list) passes.set(way, (list = new Float32Array(spots.length).fill(NaN)));
  if (Number.isNaN(list[spot.index])) {
    const x = spot.x - REAR * Math.cos(spot.angle), z = spot.z - REAR * Math.sin(spot.angle);
    beside(spot.line, x, z);
    let best = -1, least = 0.5;
    for (let i = 0; i < way.count; i++) {
      const gap = (way.x[i] - at.x) ** 2 + (way.z[i] - at.z) ** 2;
      if (gap >= least || way.c[i] * Math.cos(at.angle) + way.s[i] * Math.sin(at.angle) < 0.9) continue;
      least = gap;
      best = i * STEP;
    }
    list[spot.index] = best;
  }
  return list[spot.index];
}
