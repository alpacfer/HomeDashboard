// The hedges and the trees round the square: those of the gardens from ./gardens, and these.
// The hedges here are off the map
// (© OpenStreetMap contributors, ODbL). The trees are not on it, so each was
// placed by eye from an aerial picture, to about two metres.

import { crowns, lines } from './gardens';
import { streets } from './houses';

type Corner = readonly [x: number, z: number];
export type Hedge = { height: number; width: number; line: readonly Corner[] };
// Behind a pavement one looks over them, and between two gardens one does not.
const behind = (x: number, z: number) => streets.some(([a, b, u, v]) => {
  const dx = u - a, dz = v - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a - t * dx, z - b - t * dz) < 8;
});
const measured = lines.map(([x, z, u, v], i): Hedge => ({
  height: (behind((x + u) / 2, (z + v) / 2) ? 1.2 : 1.65) + 0.09 * ((i * 5) % 6), width: 0.75 + 0.08 * ((i * 3) % 5), line: [[x, z], [u, v]],
}));
export const hedges: readonly Hedge[] = [
  ...measured,
  // West of the car park, clipped level. There is none on its other sides, only grass.
  { height: 1.7, width: 1.9, line: [[-45.4, -87.2], [-45.2, -67]] },
  // Round the gardens to the west.
  { height: 1.9, width: 1, line: [[-49, -47.3], [-47.4, -56]] },
  { height: 1.5, width: 1, line: [[-58.7, -35.6], [-69.9, -39], [-71.5, -39.5], [-99.3, -48.3]] },
  { height: 1.6, width: 0.9, line: [[-66.1, -54], [-71.5, -39.5]] },
  { height: 1.6, width: 0.9, line: [[-52.4, -48.3], [-66.1, -54], [-89.3, -63.8], [-106.8, -71.1], [-124.7, -78.7]] },
  { height: 1.6, width: 0.9, line: [[-103, -49.7], [-97, -67]] },
  { height: 1.6, width: 0.9, line: [[-107.7, -51.1], [-131.6, -58.7], [-125.2, -77.3]] },
  { height: 1.6, width: 0.9, line: [[-57.6, 34], [-54.8, 25], [-53.4, 16]] },
  // Across Lyngbyvej, round the gardens behind Circle K.
  { height: 1.6, width: 1.1, line: [[72, -47], [82, -58], [92, -63]] },
  { height: 1.8, width: 1.1, line: [[84, 32], [100, 43], [112, 51]] },
];

// How wide the crown is, how high the tree, and for one that hangs over a pavement, from
// how far up it has leaves.
export type Tree = readonly [x: number, z: number, crown: number, height: number, clear?: number];
// The higher the wider, and a fir higher than that.
const grown = crowns.map(([x, z, wide, evergreen], i): Tree => [x, z, evergreen ? 0.8 * wide : wide, 2.2 + (evergreen ? 1.25 : 0.95) * wide + 0.3 * ((i * 5) % 4)]);
export const trees: readonly Tree[] = [
  // The two old ones by Kongelysvej, whose crowns have grown into one, the third
  // across the driveway and the two young ones in the grass by Lyngbyvej.
  [-24.2, -85.6, 12.5, 15.5],
  [-17, -84.9, 12.5, 14.5],
  [-43.2, -86, 10, 12.5],
  [-9.6, -76.2, 5.4, 7, 2.25],
  [-9.4, -70.8, 5.2, 6.4, 2.25],
  // The garden beyond the yard, and along the flats in Kongelysvej.
  [-70.5, -52, 8, 9],
  [-72, -43.5, 6.5, 7],
  [-48.6, -86, 5, 7],
  // The plane at the way in beside the gym, which leans out over the road.
  [-12.8, -126.4, 6.5, 11],
  [-73.5, -75.5, 6, 7],
  [-81.5, -99.5, 6.5, 12],
  // Behind the flats in Ellegårdsvej.
  [-65, 0.5, 9, 9],
  [-58, 5.5, 6, 7],
  [-53, 9.5, 7, 8],
  [-38, 13, 8, 9],
  [-37, 21, 13, 13],
  [-42.5, 33, 11, 10],
  [-50, 35.5, 5, 6, 2],
  // On the corner of Baldrianvej and round the car park of the pizzeria.
  [-34.5, 65, 6, 7.5],
  // The round ones along the steel wall of the motorway.
  ...[-77, -64, -52, -39, -27, -15, 47, 59, 71, 83, 96, 110, 124].map((z): Tree => [36.1, z, 4.6, 5.6]),
  // The corner of Gentoftegade.
  [55, -85, 13, 13],
  [51.5, -57.5, 7.5, 9],
  [65, -36, 6, 7],
  // The gardens behind the fuel station.
  [85, -56, 10, 10],
  [79.5, -47, 8, 8],
  [104, -54, 9, 9],
  [103, -19, 11, 11],
  [96, -13, 8, 9],
  [82.5, 11, 7, 7.5],
  [85, 27, 11, 11],
  [95, 24, 9, 10],
  [104, 41, 9, 10],
  // Round the sports ground.
  [50.5, 101, 7, 8],
  [50.5, 113, 7, 9],
  [51, 127, 7, 8],
  [52, 143, 7, 9],
  [60, -108, 7, 8],
  [56.5, -125, 8, 9],
  ...grown,
];
// And those that are of a kind one knows: the white stems round the car park of the pizzeria, the
// dark ones behind its firewood, and what looks over the black boards at Merianvej.
export type Specimen = { kind: 'birch' | 'spruce' | 'round' | 'fruit' | 'bush'; x: number; z: number; height: number };
export const specimens: readonly Specimen[] = ([
  ['birch', -28.6, 53.9, 7.4], ['birch', -16.4, 54.6, 7], ['birch', -14.9, 57.6, 8], ['birch', -15.4, 62.2, 7.2], ['birch', -16, 66.4, 7.8], ['birch', -35, 63.6, 8], ['bush', -15.4, 55.8, 1.7], ['bush', -15.1, 60.2, 1.4], ['bush', -15.6, 64.6, 1.6],
  ['spruce', -15.6, 88.7, 6.6], ['spruce', -17.4, 90.2, 5.2], ['round', -23.6, 88.6, 8.6],
  ['fruit', -14.6, 108.9, 4.2], ['round', -24.3, 104.6, 8], ['fruit', -20.6, 107.9, 6.4], ['birch', -26.9, 107.6, 9], ['bush', -17.3, 108, 2.1], ['bush', -22.6, 108.4, 2.3],
] as const).map(([kind, x, z, height]) => ({ kind, x, z, height }));
// The beds in front of Røverkøb: where, how big and which way they lie. All of
// them are low, with a young tree in two.
export const beds: readonly (readonly [x: number, z: number, width: number, depth: number, angle: number, tree?: number])[] = [
  [-18.4, 5.4, 5.4, 3.6, 0.6, 1],
  [-9.7, 9.4, 2.2, 1.9, 1.5],
  [-16.8, 14.8, 5.8, 4.6, 1.1],
  [-9.7, 17.6, 6.6, 1.9, 1.5],
  [-17.3, 22, 3.8, 3, 1.3, 1],
];
