// The ways of those who call at the car park behind the corner block or at one of the
// two fuel stations: off the road, across the pavement, up to where they stop, and back
// into the traffic. Whoever comes by them drives like everybody else.
import { stations } from '@/lib/street/plan';
import { bayZ, driveway, lanes, parkingBay } from '@/lib/street/plan/lot';
import { roadPose, type Pose } from '@/lib/street/traffic';
import type { Approach } from '../junctions';
import { Draft, follow } from './network';
import { INNER, LANE, pave, type Foe, type Way } from './ways';

export type Destination = 'parking' | 'circle' | 'shell';
// One way after the other, and where on the first of them the car is left, and how it
// stands there: its middle.
export type Yard = { ways: readonly Way[]; stand: Pose };

const SLOW = 4.6, BACK = 1.7, STEP = 0.5;
const KERB = INNER + LANE, RIDERS = 7.9;
// Somewhere without lights: whoever has the right of way may come at any time.
const free: Approach = {
  x: 0, z: 0, c: 1, s: 0, outC: 1, outS: 0, stop: 0, far: 0, deck: false, north: true, east: false, open: true,
  room: new Float64Array(3), taken: new Float64Array(3),
};

// Those who come along the line through `p`, and have to be let past before a car may
// go on from `hold` metres in front of them.
type Stream = { p: Pose; bikes: boolean };
function mind(way: Way, after: number, turn: -1 | 1, streams: Stream[]) {
  const foes: Foe[] = [];
  for (const { p, bikes } of streams) {
    const c = Math.cos(p.angle), s = Math.sin(p.angle);
    let i = Math.round(after / way.step);
    while (i < way.count - 1 && Math.abs((way.z[i] - p.z) * c - (way.x[i] - p.x) * s) > 0.8) i++;
    foes.push({ at: i * way.step, x: way.x[i], z: way.z[i], c, s, bikes });
  }
  const first = Math.min(...foes.map((f) => f.at)), last = Math.max(...foes.map((f) => f.at));
  const hold = first - (turn > 0 ? 1.6 : 2.3);
  way.gates.push({ line: hold, hold, clear: last + 3, turn, way: free, side: 1, foes });
  way.gates.sort((a, b) => a.line - b.line);
}
// Where on the way a place is, between `from` and `to` for one that it passes twice.
export function reach(way: Way, x: number, z: number, from = 0, to = Infinity) {
  let best = Math.round(from / way.step), least = Infinity;
  for (let i = best; i < Math.min(way.count, to / way.step); i++) {
    const away = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
    if (away < least) {
      least = away;
      best = i;
    }
  }
  return best * way.step;
}
const deck = (u: number, v: number, dir: 1 | -1): Pose => {
  const p = roadPose(u, v);
  return dir > 0 ? p : { ...p, angle: p.angle + Math.PI };
};

// Into the car park from Kongelysvej, nose to the grass, and out again backwards. One
// bay is nearly straight ahead of the driveway and the other round a bend.
function parking(odd: boolean): Yard {
  const x = parkingBay(odd ? 8 : 4), middle = (driveway.west + driveway.east) / 2, stop = bayZ - 1.3;
  const come = follow(new Draft(), [['south', 1], ['farWest', 0, 8]], -(middle + 8));
  come.yard(odd
    ? [[middle, lanes.in, 6.2], [middle, -87.4, 3.4], [x, -79.4, 4], [x, stop + 2.5]]
    : [[middle, lanes.in, 6.2], [middle, -86.5, 2.6], [x, -79, 2.6], [x, stop + 2.5]], SLOW);
  const into = pave('parking' + Number(odd), come.row, STEP);
  mind(into, reach(into, middle + 6, lanes.in), -1, [{ p: { x: middle, z: lanes.out, angle: 0 }, bikes: false }]);
  // Straight back until the nose is clear of the cars beside, and then round, with the
  // tail where nobody parks and the nose to the driveway.
  const back = -80.7, tail = x + (odd ? 6.2 : 8);
  const out = pave('parking-back' + Number(odd), new Draft().yard([[x, stop + 2.5], [x, back, 4.6], [tail, back]], BACK).row, STEP, -1);
  const gate = middle + 0.2;
  const away = new Draft().yard([[tail, back], [gate, back, 4.7], [gate, lanes.out, 5.6], [gate + 6, lanes.out]], SLOW);
  follow(away, [['farEast', 0], ['south', 1, 7]], undefined, gate + 6.5);
  const home = pave('parking-out' + Number(odd), away.row, STEP);
  mind(home, reach(home, gate, -88), 1, [{ p: { x: gate, z: lanes.out, angle: 0 }, bikes: false }]);
  return { ways: [into, out, home], stand: { x, z: bayZ, angle: Math.PI / 2 } };
}

// Between the pumps, round the front of the shop and out past the eastern ones.
function circle(): Yard {
  const { x, z, canopy, forecourt } = stations[0];
  const pump = x + forecourt[0] + canopy * 0.31 - 2.42, exit = pump + 10.2, islands = z + forecourt[1], front = z + 4.1;
  const at = (u: number, v: number, bend?: number) => {
    const p = roadPose(u, v);
    return [p.x, p.z, bend] as const;
  };
  const draft = follow(new Draft(), [['west', 1]], -(pump + 7));
  draft.yard([at(pump, -KERB, 6), at(pump, front, 5.1), at(exit, front, 5.1), at(exit, -KERB, 6), at(exit - 6.4, -KERB)], SLOW);
  draft.road('west', 1, -(exit - 6.8), 262);
  const way = pave('circle', draft.row, STEP), stand = deck(pump, islands, 1);
  stand.angle -= Math.PI / 2;
  const rests = reach(way, stand.x, stand.z);
  mind(way, reach(way, ...pair(pump + 5, -KERB), 0, rests), 1, [{ p: deck(pump, -RIDERS, -1), bikes: true }]);
  mind(way, reach(way, ...pair(exit, -14), rests), 1,
    [{ p: deck(exit, -RIDERS, -1), bikes: true }, { p: deck(exit, -KERB, -1), bikes: false }]);
  return { ways: [way], stand };
}
const pair = (u: number, v: number): [number, number] => {
  const { x, z } = roadPose(u, v);
  return [x, z];
};
// Along the kerb of the forecourt, past the pump on the near side of the first island.
function shell(): Yard {
  const { x, z, canopy, forecourt } = stations[1];
  const middle = x - forecourt[0], pump = z - forecourt[1] - canopy * 0.31 + 2.42, first = middle - 10, last = middle + 12;
  const at = (u: number, v: number, bend?: number) => {
    const p = roadPose(u, v);
    return [p.x, p.z, bend] as const;
  };
  const draft = follow(new Draft(), [['east', 1]], first - 7);
  draft.yard([at(first, KERB, 6), at(first, pump, 4.8), at(last, pump, 4.8), at(last, KERB, 6), at(last + 6.4, KERB)], SLOW);
  draft.road('east', 1, last + 6.8, 288);
  const way = pave('shell', draft.row, STEP), stand = deck(middle, pump, 1);
  const rests = reach(way, stand.x, stand.z);
  mind(way, reach(way, ...pair(first - 5, KERB), 0, rests), 1, [{ p: deck(first, RIDERS, 1), bikes: true }]);
  mind(way, reach(way, ...pair(last, 14), rests), 1,
    [{ p: deck(last, RIDERS, 1), bikes: true }, { p: deck(last, KERB, 1), bikes: false }]);
  return { ways: [way], stand };
}

const built = new Map<string, Yard>();
// Every other minute it is the other bay.
export function yardOf(destination: Destination, minute: number) {
  const odd = destination === 'parking' && (minute & 1) === 1, key = destination + Number(odd);
  let yard = built.get(key);
  if (!yard) built.set(key, (yard = destination === 'parking' ? parking(odd) : destination === 'circle' ? circle() : shell()));
  return yard;
}
