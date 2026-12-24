// The hedges and the trees round the square. The hedges are off the map
// (© OpenStreetMap contributors, ODbL). The trees are not on it, so each was
// placed by eye from an aerial picture, to about two metres.

type Corner = readonly [x: number, z: number];
export type Hedge = { height: number; width: number; line: readonly Corner[] };
export const hedges: readonly Hedge[] = [
  // Round the car park. The one to the west is clipped into a tall green wall.
  { height: 3.4, width: 1.7, line: [[-46.3, -67.3], [-45.2, -86.6]] },
  { height: 1.1, width: 0.9, line: [[-44.6, -87.3], [-34.2, -87.3]] },
  { height: 1.1, width: 0.9, line: [[-28.4, -87.3], [-18, -86.9], [-14, -83.9], [-10.9, -81.8], [-10.5, -72.8]] },
  { height: 1.2, width: 0.8, line: [[-12.2, -66.9], [-18, -66.9]] },
  { height: 1.2, width: 0.8, line: [[-20.4, -66.9], [-33.5, -66.9]] },
  { height: 1.2, width: 0.8, line: [[-35.9, -66.9], [-46, -66.9]] },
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
export const trees: readonly Tree[] = [
  // The two old ones by Kongelysvej, whose crowns have grown into one, the third
  // across the driveway and the two young ones in the grass by Lyngbyvej.
  [-24.4, -85, 13, 15.5],
  [-17.2, -84.6, 13, 14.5],
  [-41.6, -86, 10, 12.5],
  [-9.6, -76.2, 5.4, 7, 2.25],
  [-9.4, -70.8, 5.2, 6.4, 2.25],
  // The garden beyond the yard, and along the flats in Kongelysvej.
  [-70.5, -52, 8, 9],
  [-72, -43.5, 6.5, 7],
  [-47.8, -87.4, 5, 7],
  [-70, -74, 6, 7],
  // Behind the flats in Ellegårdsvej.
  [-65, 0.5, 9, 9],
  [-58, 5.5, 6, 7],
  [-53, 9.5, 7, 8],
  [-38, 13, 8, 9],
  [-37, 21, 13, 13],
  [-42.5, 33, 11, 10],
  [-50, 35.5, 5, 6, 2],
  // On the corner of Baldrianvej and round the car park of the pizzeria.
  [-29.5, 54, 5.5, 7],
  [-15.6, 55.5, 5.5, 6.5],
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
];
// The beds in front of Røverkøb: where, how big and which way they lie. All of
// them are low, with a young tree in two.
export const beds: readonly (readonly [x: number, z: number, width: number, depth: number, angle: number, tree?: number])[] = [
  [-18.4, 5.4, 5.4, 3.6, 0.6, 1],
  [-9.7, 9.4, 2.2, 1.9, 1.5],
  [-16.8, 14.8, 5.8, 4.6, 1.1],
  [-9.7, 17.6, 6.6, 1.9, 1.5],
  [-17.3, 22, 3.8, 3, 1.3, 1],
];
