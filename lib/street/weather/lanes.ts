// Where the wheels go on the roads of the town, for the snow that they keep off them. The
// roads bend, so there is no sum that says how far a place is from a lane. A coarse map
// says which piece of which road is the nearest, and across that it is one.
import { LANE, NEXT, roads } from '@/lib/street/town';

// Metres to a cell of the map, and how far from the middle of a road it says anything.
const CELL = 4, WIDE = 13;
// Kerbs this far out leave room for a second lane.
const TWO = 6.8;
// Where there is no road.
const NOWHERE = 99;

type Map = { west: number; north: number; across: number; down: number; near: Int16Array; x: Float32Array; z: Float32Array; c: Float32Array; s: Float32Array; half: Float32Array };
let map: Map | undefined;

// The pieces of all the roads in one list, with an empty one between two roads so that a
// step never leads from one to another.
function draw(): Map {
  const all = Object.values(roads), size = all.reduce((sum, { count }) => sum + count + 2, 0), list = () => new Float32Array(size).fill(NaN);
  const x = list(), z = list(), c = list(), s = list(), half = list();
  let n = 1;
  for (const road of all) {
    x.set(road.x, n);
    z.set(road.z, n);
    c.set(road.c, n);
    s.set(road.s, n);
    half.set(road.half, n);
    n += road.count + 2;
  }
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
  for (let i = 0; i < size; i++) if (x[i] === x[i]) {
    west = Math.min(west, x[i] - WIDE);
    east = Math.max(east, x[i] + WIDE);
    north = Math.min(north, z[i] - WIDE);
    south = Math.max(south, z[i] + WIDE);
  }
  const across = Math.ceil((east - west) / CELL), down = Math.ceil((south - north) / CELL), near = new Int16Array(across * down), least = new Float32Array(near.length).fill(WIDE + CELL);
  for (let i = 0; i < size; i++) if (x[i] === x[i]) {
    const u = Math.floor((x[i] - west) / CELL), v = Math.floor((z[i] - north) / CELL), r = Math.ceil(WIDE / CELL);
    for (let j = Math.max(0, v - r); j <= Math.min(down - 1, v + r); j++) for (let k = Math.max(0, u - r); k <= Math.min(across - 1, u + r); k++) {
      const away = Math.hypot(west + (k + 0.5) * CELL - x[i], north + (j + 0.5) * CELL - z[i]), at = j * across + k;
      if (away < least[at]) [least[at], near[at]] = [away, i];
    }
  }
  return { west, north, across, down, near, x, z, c, s, half };
}

// How far a place is from the middle of the nearest lane. It is handed over in a list, as in
// ./maps and for the same reason: x and z come first.
export function offLane(spot: Float64Array) {
  const { west, north, across, down, near, x, z, c, s, half } = (map ??= draw());
  const u = Math.floor((spot[0] - west) / CELL), v = Math.floor((spot[1] - north) / CELL);
  if (u < 0 || v < 0 || u >= across || v >= down) return NOWHERE;
  const i = near[v * across + u];
  if (!i) return NOWHERE;
  // The middle of the cell may be nearest to another piece than the place itself. In the
  // sharpest bend that makes nine centimetres, and a cell of the snow is twenty.
  const dx = spot[0] - x[i], dz = spot[1] - z[i];
  const off = Math.abs(dz * c[i] - dx * s[i]), lane = Math.abs(off - LANE);
  return half[i] > TWO ? Math.min(lane, Math.abs(off - LANE - NEXT)) : lane;
}
