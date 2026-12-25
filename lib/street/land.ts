// The lie of the land. The square is on a slope: Lyngbyvej climbs towards
// Copenhagen, and west of the corner block the ground falls away towards the
// lake. Two flat planes with one crease between them follow a laser scan of the
// place to about 10 cm on the service roads and 40 cm in the side streets
// (© Mapterhorn, terrain of Denmark).
//
// Further west, past EDGE, the ground goes down into a dip, up again to the station in
// Vangede and down the other side. That is a net of triangles, whose corners are heights
// from the same scan: see `npm run town:build`.
//
// Everything that moves is worked out as if the street were level. This is added
// when something is drawn: by the block as it is built (see `Model` in ./render),
// by the renderer for what stands on it, and by the camera.
import { heights } from './town/heights';

export type Land = (x: number, z: number) => number;
export const flat: Land = () => 0;

export const CREASE = -9;
// South of here the climb is over.
export const TOP = 205;
export const CLIMB = 0.0186, FALL = 0.033;

// Metres above the ground at the crossing, round the square.
export const home: Land = (x, z) => CLIMB * (z < TOP ? z : TOP) + (x < CREASE ? FALL * (x - CREASE) : 0);

// The net: squares of so many metres, each cut in two from its north-western to its
// south-eastern corner. Its eastern edge lies on the planes of the square. Beyond the
// others the ground goes on as it is there.
export const GRID = 32, COLUMNS = 28, ROWS = 43;
export const EDGE = -160, NORTH = -1024;
const WEST = EDGE - GRID * (COLUMNS - 1);
// How high each corner is, and for each triangle, the one above its diagonal first, how
// much it climbs to the east and to the south, and its height where x and z are 0.
const net = new Float64Array((COLUMNS - 1) * (ROWS - 1) * 6);
{
  const all = heights(COLUMNS * ROWS);
  for (let j = 0; j < ROWS; j++) all[j * COLUMNS + COLUMNS - 1] = home(EDGE, NORTH + GRID * j);
  for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < COLUMNS - 1; i++) {
    const at = j * COLUMNS + i, a = all[at], b = all[at + 1], c = all[at + COLUMNS], d = all[at + COLUMNS + 1];
    const x = WEST + GRID * i, z = NORTH + GRID * j;
    [[b - a, d - b], [d - c, c - a]].forEach(([east, south], half) => {
      const n = (j * (COLUMNS - 1) + i) * 6 + half * 3;
      net[n] = east / GRID;
      net[n + 1] = south / GRID;
      net[n + 2] = a - (east * x + south * z) / GRID;
    });
  }
}

// How high the ground is past EDGE: into `found`, for a loop over every pixel, where an
// answer that is a fraction would be an object each time.
export const found = new Float64Array(1);
export function sink(x: number, z: number) {
  const u = (x - WEST) / GRID, v = (z - NORTH) / GRID;
  let i = u | 0, j = v | 0, f = u - i, g = v - j;
  if (u < 0) i = f = 0;
  else if (i > COLUMNS - 2) {
    i = COLUMNS - 2;
    f = 1;
  }
  if (v < 0) j = g = 0;
  else if (j > ROWS - 2) {
    j = ROWS - 2;
    g = 1;
  }
  const n = (j * (COLUMNS - 1) + i) * 6 + (f > g ? 0 : 3);
  found[0] = net[n] * (WEST + GRID * (i + f)) + net[n + 1] * (NORTH + GRID * (j + g)) + net[n + 2];
}

export const land: Land = (x, z) => {
  if (x >= EDGE) return home(x, z);
  sink(x, z);
  return found[0];
};

// The same for a loop over every pixel. The loop writes the sum out:
//   const [climb, fall, top, crease, none, edge] = slope(land);
//   if (x < edge) sink(x, z), and the answer is in `found[0]`; or else
//   climb * (z < top ? z : top) + (x < crease ? fall * (x - crease) : none)
// They come out of an array of fractions so that none is a whole number to the
// compiler, `none` least of all: a choice between a fraction and a plain 0 is an
// object too, and at night that was half a megabyte a frame.
const SLOPE = Float64Array.of(CLIMB, FALL, TOP, CREASE, 0, EDGE), LEVEL = Float64Array.of(0, 0, TOP, CREASE, 0, -Infinity);
export const slope = (land: Land) => land === flat ? LEVEL : SLOPE;

// The lines that the ground bends along between two values of x, of z and of x - z: what
// is laid over one of them has to bend there too.
export function creases(x0: number, x1: number, z0: number, z1: number) {
  const across: number[] = [], down: number[] = [], slant: number[] = [], west = x0 < EDGE;
  if (x0 < CREASE && x1 > CREASE) across.push(CREASE);
  if (z0 < TOP && z1 > TOP && x1 > EDGE) down.push(TOP);
  if (!west) return { across, down, slant, west };
  const between = (list: number[], from: number, to: number, least: number, most: number) => {
    for (let v = Math.max(least, Math.ceil(from / GRID) * GRID); v <= Math.min(most, to); v += GRID) if (v > from && v < to) list.push(v);
  };
  between(across, x0, x1, WEST, EDGE);
  between(down, z0, z1, NORTH, NORTH + GRID * (ROWS - 1));
  // NORTH and EDGE both lie on the net, so x - z does as well on every diagonal.
  between(slant, x0 - z1, Math.min(x1, EDGE) - z0, -Infinity, Infinity);
  return { across, down, slant, west };
}
