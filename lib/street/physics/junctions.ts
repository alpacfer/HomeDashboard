// Where a driver has to wait at a junction: at a red light, and at a green one for
// as long as there is no room on the other side. The timetable of those who are on
// time never crosses a line on red. This is for whoever was held up. Without it a
// street that is full once stays full, because those who cross block each other in
// a ring that nobody can leave.
import { CROSS, CUT, NORTH, SIGNAL_OFFSET, WEST, junctions, northSignal, signal } from '@/lib/street/traffic';
import type { ObjectState } from './body';

// One way into a junction. `c` and `s` are its heading on the way in, and `outC`
// and `outS` on the way out. The middle of a car stops `stop` metres before the
// middle of the junction, and is clear of it, zebra included, `far` metres after.
export type Approach = {
  x: number; z: number; c: number; s: number; outC: number; outS: number;
  stop: number; far: number; deck: boolean; north: boolean; east: boolean; open: boolean;
  // For each lane from left to right: where the first of those who stand on the
  // other side has its rear bumper, and how much of the room before that is taken
  // by those who are driving into it.
  room: Float64Array; taken: Float64Array;
};
// How far the lanes are to the right of the middle line of a road, or of the lane
// beside the motorway. The south bridge has two each way, and its last is the cycle
// track, which the northern bridge has not.
const ROAD = [0, 3.55, 6.15], DECK = [1.75, 5.3, 8.2], NARROW = [1.75];
// A car stands a little short of the line that it may not cross.
const SLACK = 0.7;
const SLOW = 1.5;

const approach = (x: number, z: number, way: number, out: number, stop: number, far: number, deck: boolean, north: boolean): Approach => ({
  x, z, c: Math.cos(way), s: Math.sin(way), outC: Math.cos(out), outS: Math.sin(out),
  stop, far, deck, north, east: x > CUT.middle, open: true,
  room: new Float64Array(3), taken: new Float64Array(3),
});
// Coming over the bridge there is no zebra before Lyngbyvej, and going onto it none
// behind it: so many metres are the lane beside the motorway and a bit.
const INNER = 8, ACROSS = 3;
// The ways into each of the four junctions: the service road, which is one way,
// and the bridge from either side. The zebra over the bridge is on the outside.
export const approaches = junctions.map(({ x, z, side, north, arms, walk, slope, stop, deckStop }) => {
  const road = (side * Math.PI) / 2, west = north ? 0 : WEST, east = north ? 0 : CROSS;
  const before = side > 0 ? west : east, after = east;
  const outside = walk * Math.hypot(1, slope) + 1.2, first = side > 0;
  return [
    approach(x, z, road, road, -stop, Math.abs(arms[first ? 1 : 0]) + 1.5, false, north),
    approach(x, z, before, after, first ? -deckStop : INNER, first ? ACROSS : outside, true, north),
    approach(x, z, after + Math.PI, before + Math.PI, first ? INNER : -deckStop, first ? outside : ACROSS, true, north),
  ];
});
const at = (x: number, z: number) => approaches[(z < NORTH / 2 ? 2 : 0) + (x > CUT.middle ? 1 : 0)];

// Look at the lights, and at who stands behind each junction.
export function watch(time: number, movers: ObjectState[]) {
  const t = time + SIGNAL_OFFSET;
  const road = signal(t, false).colour === 'green', deck = signal(t, true).colour === 'green';
  for (let i = 0; i < approaches.length; i++) for (let k = 0; k < 3; k++) {
    const way = approaches[i][k];
    way.open = way.north ? northSignal(t, way.east, way.deck) === 'green' : way.deck ? deck : road;
    way.room.fill(Infinity);
    way.taken.fill(0);
  }
  for (let i = 0; i < movers.length; i++) {
    const o = movers[i];
    // One that has broken down is an obstacle to go round, not a queue.
    if ((o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'bike') || o.disabled) continue;
    const ways = at(o.x, o.z), dx = o.x - ways[0].x, dz = o.z - ways[0].z;
    if (Math.abs(dx) > 36 || Math.abs(dz) > 36) continue;
    for (let k = 0; k < 3; k++) stands(ways[k], o, dx, dz);
  }
}

function stands(way: Approach, o: ObjectState, dx: number, dz: number) {
  const beyond = dx * way.c + dz * way.s > 0;
  const c = beyond ? way.outC : way.c, s = beyond ? way.outS : way.s;
  const d = dx * c + dz * s, right = dz * c - dx * s;
  if (d < 3 - way.stop || d > way.far + 16) return;
  const u = Math.abs(o.c * c + o.s * s), v = Math.abs(o.s * c - o.c * s);
  const half = (u * o.length + v * o.width) / 2, wide = (v * o.length + u * o.width) / 2;
  const speed = o.vx * c + o.vz * s, lanes = !way.deck ? ROAD : way.north ? NARROW : DECK;
  for (let k = 0; k < lanes.length; k++) {
    if (Math.abs(right - lanes[k]) > wide + (k === lanes.length - 1 && !way.north ? 0.3 : 0.85)) continue;
    if (Math.abs(o.vx) + Math.abs(o.vz) < SLOW) way.room[k] = Math.min(way.room[k], d - half);
    else if (speed > SLOW) way.taken[k] += o.length + 1.5;
  }
}

// How far it is to the line where this driver has to wait, or Infinity.
export function lineAhead(o: ObjectState) {
  const ways = at(o.x, o.z), dx = o.x - ways[0].x, dz = o.z - ways[0].z;
  if (Math.abs(dx) > 60 || Math.abs(dz) > 60) return Infinity;
  // Riders stop further back, on their own track, and find room on the other side.
  const bike = o.kind === 'bike', back = SLACK - (bike ? 1.5 : 0) - (o.length - 4.24) / 2;
  const outer = bike ? 10 : 7.2;
  for (let k = 0; k < 3; k++) {
    const way = ways[k], { c, s } = way;
    if (o.goalC * c + o.goalS * s < 0.85 || o.c * c + o.s * s < 0.6) continue;
    const left = back - way.stop - (dx * c + dz * s), right = dz * c - dx * s;
    if (left < -0.6 || left > 45 || (way.deck ? right < 0 || right > (way.north ? 3.6 : outer) : right < -1.9 || right > outer)) continue;
    const speed = o.vx * c + o.vz * s;
    // Too late to stop. Those in a hurry do not even try.
    if (left < (speed * speed) / 14 - 0.4) continue;
    if (!way.open && !o.reckless) return Math.max(0, left);
    if (way.open && !(bike && way.north)) {
      // A right turn ends on the bridge, on the far side of the zebra.
      const exit = o.turn && !bike ? ways[way.east ? 1 : 2] : way;
      const lane = bike ? 2 : o.turn ? 0 : Number(right > (way.deck ? 3.55 : 1.78));
      if (exit.room[lane] - exit.taken[lane] < exit.far + o.length + 0.8) return Math.max(0, left);
    }
  }
  return Infinity;
}
