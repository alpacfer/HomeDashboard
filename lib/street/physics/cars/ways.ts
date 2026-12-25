// The ways through the street: from one edge of the map to another, as a row of
// points that the back axle of a car follows. A way knows what its road is like and
// nothing about who is on it. What ways there are is in ./network and ./yards, and who
// takes them in ./journeys.
//
// The place to the side of a way is counted to the right, in metres.
import { norm } from '@/lib/street/traffic';
import { wrap } from '../body';
import { approaches, type Approach } from '../junctions';

// From one lane to the next.
export const LANE = 3.55;
// From the middle of a road with traffic both ways to that of its first lane.
export const INNER = 1.75;

// Somebody whose way crosses that of a car that turns: cyclists who go straight on,
// or the traffic from ahead. They come along `c` and `s`, past `x` and `z`, which the
// way of the car reaches at `at`. Nobody comes while `gate` is shut to them.
export type Foe = { at: number; x: number; z: number; c: number; s: number; bikes: boolean; gate?: Approach };
// A junction on a way. The front bumper stops at `line`, and the back one is clear of
// it at `clear`. Whoever turns waits for the foes with the bumper at `hold`.
export type Gate = {
  line: number; hold: number; clear: number; turn: -1 | 0 | 1; way: Approach; side: number; foes: Foe[];
};
// A zebra that somebody drives over, where the lights do not keep people off it: one that
// has none, and those round the corner of a crossing. The front bumper stops at `line`. Its
// middle is at `x` and `z`, it leads over the road along `c` and `s`, and the kerbs are
// `half` to either side. The way of the car crosses it `aside` from the middle. Where
// people have no light of their own, they are `asked` to step out.
export type Zebra = { line: number; x: number; z: number; c: number; s: number; half: number; aside: number; asked: boolean };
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
  zebras: Zebra[];
  // Whether it is one of those out in the town (./town), where there are cars parked right
  // beside the lane; and where one drives on from its end: into the town, or back out of it
  // into the square.
  town: boolean; onward: 'town' | 'square' | undefined;
  // Whether it points at each place exactly the way a car stands there (./arcs): nothing has to be
  // smoothed for whoever goes along it, and at its end they stand as they were meant to.
  exact: boolean;
};
// What a bend asks of the tyres at `pace`, in metres a second and second, and how
// soon the brakes come on for it.
export const LEANS = 3;
export const EASES = 1.7;

// So many points, with nothing in them yet.
export function unlaid(name: string, step: number, count: number, gear: 1 | -1): Way {
  const of = () => new Float32Array(count);
  return {
    name, step, count, gear, x: of(), z: of(), c: of(), s: of(), bend: of(), pace: of(), left: of(), right: of(), over: of(), gates: [], zebras: [], town: false, onward: undefined, exact: false,
  };
}

// A row of places turned into a way. `limit` is how fast one may go at each.
export type Row = { x: number[]; z: number[]; limit: number[]; left: number[]; right: number[]; over: number[] };
export function pave(name: string, row: Row, step: number, gear: 1 | -1 = 1): Way {
  const way = curve(name, row, step, gear);
  for (const [n, junction] of approaches.entries()) for (let k = 0; k < 3; k++) gate(way, junction, k, n);
  way.gates.sort((a, b) => a.line - b.line);
  return way;
}
// The same without its junctions, which are others for whoever is not in a car. `leans`
// and `eases` are what somebody asks of the tyres in a bend, and of the brakes before it.
export function curve(name: string, row: Row, step: number, gear: 1 | -1 = 1, leans = LEANS, eases = EASES): Way {
  const along = [0];
  for (let i = 1; i < row.x.length; i++) along.push(along[i - 1] + norm(row.x[i] - row.x[i - 1], row.z[i] - row.z[i - 1]));
  const count = Math.max(4, Math.floor(along[along.length - 1] / step) + 1);
  const way = unlaid(name, step, count, gear), limit = new Float32Array(count), angle = new Float64Array(count);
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
    way.pace[i] = Math.min(limit[i], Math.sqrt(leans / Math.max(1e-4, Math.abs(way.bend[i]))), Math.sqrt(next * next + 2 * eases * step));
  }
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
    // Past the end of it there is no bend any more.
    const off = dz * c - dx * s, on = gear * (dx * c + dz * s), ahead = on / (step * (i === count - 1 && on > 0 ? 1 : Math.max(0.4, 1 - way.bend[i] * off)));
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
