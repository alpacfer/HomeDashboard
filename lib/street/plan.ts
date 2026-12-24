import { CROSS, NORTH_BENDS, WEST, roadPose, type Pose } from './traffic';

// Local metres. Origin at the Ellegårdsvej crossing, +z down Lyngbyvej.
// Approximate bearings, frontage lengths and offsets read from the Google
// Maps aerial scale and checked against Street View. No runtime tile fetch.
// Façades run from left to right when viewed from the pavement. The two
// ends of the market join the other fronts, even when the wing angle changes.
const frontage = (x: number, z: number, angle: number, length: number) => ({
  x,
  z,
  angle,
  length,
  at(u: number, depth = 0) {
    return { x: x + u * Math.cos(angle) - depth * Math.sin(angle), z: z + u * Math.sin(angle) + depth * Math.cos(angle) };
  },
});
export const market = frontage(-17, -18, -Math.atan2(6, 8), 10);
const westEnd = market.at(0);
const wingLength = 32.5;
export const fronts = {
  ellegardsvej: frontage(westEnd.x - wingLength * Math.cos(WEST), westEnd.z - wingLength * Math.sin(WEST), WEST, wingLength),
  lyngbyvej: frontage(-9, -24, -Math.PI / 2, 33),
  parking: frontage(-9, -57, Math.PI, 32),
};
export const entrances = {
  parking: [7.6, 24.7],
  lyngbyvej: [17.6],
  ellegardsvej: [5.2, 16.8, 24.7],
};
export const shops = {
  market: { front: market, u: 5 },
  salon: { front: fronts.ellegardsvej, u: 22.7 },
  waxing: { front: fronts.lyngbyvej, u: 21.4 },
  wellness: { front: fronts.lyngbyvej, u: 26.4 },
};
export const stations = [
  { name: 'CIRCLE K', x: 68, z: -37, angle: 0, depth: 9, width: 24, canopy: 23 },
  { name: 'SHELL', x: 108, z: 32, angle: Math.PI, depth: 10, width: 28, canopy: 14 },
];
// Along the Kildegårdsvej axis, before rotation into the world.
export const school = { x: 168, z: 50 };
// Approximate local metres from the Kildegårds Plads map. © OpenStreetMap
// contributors (ODbL), https://www.openstreetmap.org/copyright
// North-up reference https://www.openstreetmap.org/#map=17/55.7379/12.5391
// The diagonal and the stepped flat roof share the same party wall.
export const opposite = {
  flats: [
    [-43, -3.1],
    [-24.7, 4.55],
    [-23.8, 5.25],
    [-21.45, 16],
    [-31, 17.4],
    [-32.1, 12.4],
    [-46.9, 6.15],
  ],
  shop: [
    [-21.45, 16],
    [-19.1, 29.9],
    [-10.6, 28.6],
    [-9, 39.7],
    [-19.1, 41.35],
    [-19.9, 37.14],
    [-29.3, 38.5],
    [-31.9, 22.7],
    [-30.1, 22.36],
    [-31, 17.4],
  ],
} as const;

// Secondary streets in world coordinates, endpoint to endpoint.
export const streets = [
  [-5, -174, -175, -247],
  [-5, 54, -239, -18],
  [-5, 119, -261, 41],
  [-5, 188, -248, 113],
  [-200, -158, -275, 34],
  [-127, -226, -146, -181],
  [54, -31, 101, -66],
  [101, -66, 104, -93],
  [101, -66, 271, 43],
  [54, -197, 320, -34],
  [271, 43, 217, 131],
  [246, 149, 181, 257],
] as const;
export type Plot = [x: number, z: number, width: number, depth: number, angle: number, floors: number, roof: number];
export const westBlocks: Plot[] = [
  [-86, -86, 11, 29, 0.41, 2, 1],
  [-105, -95, 11, 31, 0.41, 2, 1],
  [-121, -101, 11, 32, 0.41, 2, 1],
  [-138, -112, 11, 20, 0.41, 2, 0],
  [-157, -114, 11, 31, 0.41, 2, 0],
  [-175, -122, 11, 32, 0.41, 2, 1],
  [-190, -125, 11, 23, 0.41, 2, 1],
  [-222, -134, 10, 20, 0.41, 2, 1],
  [-66, -127, 13, 24, 0.41, 2, 0],
  [-86, -136, 13, 25, 0.41, 2, 0],
  [-113, -150, 13, 29, 0.41, 2, 1],
  [-134, -162, 13, 25, 0.41, 2, 1],
  [-153, -166, 13, 25, 0.41, 2, 1],
  [-179, -172, 13, 17, 0.41, 2, 0],
  [-59, -42, 10, 11, 0.38, 1, 1],
  [-87, -51, 11, 10, 0.38, 2, 1],
  [-108, -61, 12, 9, 0.38, 1, 0],
  [-142, -75, 30, 9, 0.38, 2, 1],
  [-166, -85, 11, 11, 0.38, 1, 1],
  [-181, -88, 12, 10, 0.38, 1, 1],
  [-62, -4, 10, 10, 0.32, 1, 0],
  [-77, -9, 11, 10, 0.32, 2, 1],
  [-89, -14, 12, 9, 0.32, 1, 1],
  [-110, -22, 10, 8, 0.32, 1, 1],
  [-129, -27, 11, 11, 0.32, 1, 0],
  [-147, -34, 12, 10, 0.32, 1, 0],
  [-173, -43, 10, 10, 0.32, 2, 1],
  [-192, -49, 11, 9, 0.32, 1, 1],
  [-208, -54, 12, 12, 0.32, 1, 1],
  [-46, 22, 10, 9, 0.29, 1, 1],
  [-63, 18, 11, 12, 0.29, 2, 0],
  [-80, 11, 12, 11, 0.29, 1, 0],
  [-96, 5, 10, 10, 0.29, 1, 1],
  [-116, 5, 11, 9, 0.29, 1, 1],
  [-132, -3, 12, 12, 0.29, 1, 1],
  [-146, -10, 10, 11, 0.29, 2, 0],
  [-161, -17, 11, 10, 0.29, 1, 0],
  [-176, -22, 12, 9, 0.29, 1, 1],
  [-196, -27, 10, 12, 0.29, 1, 1],
  [-221, -35, 11, 11, 0.29, 1, 1],
  [-40, 71, 10, 10, 0.29, 1, 1],
  [-60, 63, 11, 9, 0.29, 2, 1],
  [-76, 53, 12, 12, 0.29, 1, 1],
  [-92, 45, 10, 11, 0.29, 1, 0],
  [-109, 41, 11, 10, 0.29, 1, 0],
  [-127, 33, 12, 9, 0.29, 1, 1],
  [-144, 27, 10, 12, 0.29, 2, 1],
  [-163, 20, 11, 11, 0.29, 1, 1],
  [-178, 19, 12, 10, 0.29, 1, 0],
  [-192, 14, 10, 9, 0.29, 1, 0],
  [-206, 10, 11, 12, 0.29, 1, 1],
  [-224, 2, 12, 11, 0.29, 2, 1],
  [-31, 92, 10, 11, 0.31, 1, 0],
  [-50, 88, 11, 10, 0.31, 2, 0],
  [-68, 84, 12, 9, 0.31, 1, 1],
  [-86, 80, 10, 12, 0.31, 1, 1],
  [-106, 74, 11, 11, 0.31, 1, 1],
  [-122, 69, 12, 10, 0.31, 1, 0],
  [-139, 62, 10, 9, 0.31, 2, 0],
  [-159, 58, 11, 12, 0.31, 1, 1],
  [-179, 48, 12, 11, 0.31, 1, 1],
  [-203, 40, 10, 10, 0.31, 1, 1],
  [-218, 36, 11, 9, 0.31, 1, 0],
  [-239, 29, 12, 12, 0.31, 2, 0],
  [-17, -159, 10, 12, 0.41, 1, 1],
  [-17, -142, 11, 11, 0.41, 2, 1],
  [-42, -170, 12, 10, 0.41, 1, 0],
  [-72, -186, 10, 9, 0.41, 1, 0],
  [-94, -194, 11, 12, 0.41, 1, 1],
  [-116, -205, 12, 11, 0.41, 1, 1],
  [-154, -210, 10, 10, 0.41, 2, 1],
  [-16, -194, 10, 9, 0.41, 1, 0],
  [-29, -204, 12, 12, 0.41, 1, 0],
  [-44, -209, 10, 11, 0.41, 1, 1],
  [-57, -229, 11, 10, 0.41, 1, 1],
  [-77, -237, 12, 9, 0.41, 2, 1],
  [-99, -241, 10, 12, 0.41, 1, 0],
  [-17, -220, 11, 11, 0.41, 1, 0],
  [-17, -235, 12, 9, 0.41, 1, 1],

  [-19, 133, 14, 12, 0.31, 2, 0],
  [74, -68, 12, 30, 0.86, 3, 1],
  [68, -129, 12, 16, -0.56, 2, 0],
  [94, -119, 13, 10, CROSS, 1, 1],
  [76, -28, 12, 8, CROSS, 1, 1],
];
// Eastern plots are in the axes of Kildegårdsvej, perpendicular to the school.
export const eastBlocks: Plot[] = [
  [91, -45, 15, 10, 0, 1, 1],
  [115, -44, 14, 10, 0, 1, 0],
  [134, -40, 11, 20, 0, 1, 0],
  [147, -44, 11, 11, 0, 1, 0],
  [163, -45, 16, 10, 0, 1, 0],
  [193, -39, 15, 17, -0.4, 1, 0],
  [132, 20, 12, 11, 0, 1, 1],
  [150, 20, 11, 10, 0, 1, 1],
  [167, 20, 12, 10, 0, 1, 0],
  [184, 24, 10, 16, 0, 1, 1],
  [202, 20, 14, 10, 0, 1, 0],
  [220, 21, 13, 11, 0, 1, 1],
];

// Rows beyond the surveyed plots. Keep the larger public sites clear,
// including the schoolyard, both petrol stations and the hospital.
const rows: [number, number, number, number, number][] = [
  [-40, 121, 0.3, 13, 19],
  [-14, 161, 0.3, 15, 19],
  [-15, 204, 0.31, 14, 19],
  [-14, 230, 0.31, 14, 19],
  [-16, 263, 0.31, 14, 19],
  [-15, -267, 0.41, 12, 21],
  [-215, -132, 0.41, 6, 20],
  [-242, -94, 0.32, 6, 19],
  [-262, -55, 0.3, 5, 21],
  [-250, -6, 0.3, 6, 20],
  [-280, 48, 0.3, 5, 19],
];
const worldPlot = ([x, z, w, d, a, n, r]: Plot): Plot => [
  x * Math.cos(CROSS) - z * Math.sin(CROSS),
  x * Math.sin(CROSS) + z * Math.cos(CROSS),
  w,
  d,
  a + CROSS,
  n,
  r,
];
export const roadBounds: Plot[] = [];
function roadBox(x: number, z: number, u: number, v: number, half: number) {
  roadBounds.push([(x + u) / 2, (z + v) / 2, Math.hypot(u - x, v - z), half * 2, Math.atan2(v - z, u - x), 0, 0]);
}
for (const [x, z, u, v] of streets) roadBox(x, z, u, v, 4.8);
roadBox(24.5, -320, 24.5, 320, 33);
for (const north of [true, false]) {
  const ends = north ? [-270, ...NORTH_BENDS, 285] : [-270, 0, 280];
  for (let i = 1; i < ends.length; i++) {
    const a = roadPose(ends[i - 1], 0, north),
      b = roadPose(ends[i], 0, north);
    roadBox(a.x, a.z, b.x, b.z, north ? 7.4 : 10.7);
  }
}

// Separating axes for oriented rectangles. Include the eaves and verge
// when checking a plot, even where an angled wall just grazes a road.
const extent = (p: Plot, angle: number) =>
  (Math.abs(Math.cos(angle - p[4])) * p[2] + Math.abs(Math.sin(angle - p[4])) * p[3]) / 2;
export function overlaps(a: Plot, b: Plot, pad = 0.6) {
  const x = a[0] - b[0],
    z = a[1] - b[1];
  for (let i = 0; i < 4; i++) {
    const angle = (i < 2 ? a[4] : b[4]) + (i % 2 ? Math.PI / 2 : 0);
    if (Math.abs(x * Math.cos(angle) + z * Math.sin(angle)) >= extent(a, angle) + extent(b, angle) + pad) return false;
  }
  return true;
}
export const plots: Plot[] = [...westBlocks, ...eastBlocks.map(worldPlot)];
const reserved: Plot[] = [
  [-30, -111, 36, 22, 0, 0, 0],
  [-60, -69, 33, 31, 0.41, 0, 0],
  [-28, -39, 42, 39, 0, 0, 0],
  [-27, 17, 39, 44, 0, 0, 0],
  [-22, 70, 26, 27, 0, 0, 0],
  worldPlot([209, 96, 164, 103, 0, 0, 0]),
  worldPlot([69, -30, 37, 34, 0, 0, 0]),
  worldPlot([108, 31, 35, 32, 0, 0, 0]),
];
function addRow(x: number, z: number, a: number, count: number, spacing: number, east = false) {
  for (let i = 0; i < count; i++) {
    const dir = east ? 1 : -1;
    const p: Plot = [
      x + dir * i * spacing * Math.cos(a),
      z + dir * i * spacing * Math.sin(a) + ((i * 7) % 5) * 0.8,
      10 + (i % 4),
      10 + (i % 3),
      a,
      i % 4 === 0 ? 2 : 1,
      (i * 7 + count) % 5 < 3 ? 1 : 0,
    ];
    const plot = east ? worldPlot(p) : p;
    if (
      !roadBounds.some((b) => overlaps(plot, b, 2)) &&
      !reserved.some((b) => overlaps(plot, b)) &&
      !plots.some((b) => overlaps(plot, b, 2))
    )
      plots.push(plot);
  }
}
for (const row of rows) addRow(...row);
for (const [z, x, n] of [
  [-84, 69, 10],
  [-127, 65, 10],
  [-151, 43, 11],
  [-177, 0, 13],
  [-213, -45, 16],
  [-240, -55, 19],
  [-266, -60, 17],
  [-31, 212, 7],
  [20, 267, 6],
  [162, 174, 10],
  [191, 194, 9],
  [222, 184, 9],
  [253, 208, 8],
])
  addRow(x, z, 0, n, 19, true);

// The door occupies one end of a shared window frame. Its outer jamb
// is the pivot. Residents walk towards the fixed pane, away from the swing.
const balconyBay = (
  front: typeof market,
  start: number,
  width: number,
  hand: 1 | -1,
  lit: boolean,
  resident?: [number, number, number, number],
) => {
  const opening = Math.min(2.84, width - 0.28);
  const centre = start + width / 2;
  const u = centre - hand * (opening / 2 - 0.54);
  return { front, start, width, opening, hand, lit, resident, u, ...front.at(u), angle: front.angle };
};
const yardFront = frontage(-20, -46, Math.PI / 2, 18);
export const balconyBays = [
  balconyBay(fronts.lyngbyvej, 6.1, 3.4, 1, true, [1.05, 11, 7, 0]),
  balconyBay(fronts.lyngbyvej, 9.5, 3.4, -1, false),
  balconyBay(fronts.lyngbyvej, 22.55, 3.4, 1, false),
  balconyBay(fronts.lyngbyvej, 25.95, 3.4, -1, true, [-1.1, 8, 9, 7]),
  balconyBay(fronts.parking, 2.7, 2, 1, true),
  balconyBay(fronts.parking, 11.5, 2, 1, true, [0.41, 8, 6, 3]),
  balconyBay(fronts.parking, 18.5, 2, -1, false),
  balconyBay(fronts.parking, 28.1, 2, -1, false),
  balconyBay(fronts.ellegardsvej, 0.38, 3.11, 1, true),
  balconyBay(fronts.ellegardsvej, 6.91, 4, -1, true),
  balconyBay(fronts.ellegardsvej, 10.91, 4, 1, false),
  balconyBay(fronts.ellegardsvej, 18.5, 4, -1, false),
  balconyBay(yardFront, 9.45, 3.1, 1, false, [1.1, 12, 5, 4]),
];
export const windowLeafWidth = 0.88;
export function windowPose(
  bay: (typeof balconyBays)[number], open: number, out: Pose = { x: 0, z: 0, angle: 0 },
) {
  const { hand, x, z, angle } = bay;
  const pivot = (-hand * windowLeafWidth) / 2;
  const t = Math.max(0, Math.min(1, open));
  const swing = hand * t * t * (3 - 2 * t) * Math.PI * 0.475;
  out.x = x + Math.cos(angle) * pivot - Math.sin(angle) * 0.114;
  out.z = z + Math.sin(angle) * pivot + Math.cos(angle) * 0.114;
  out.angle = angle + swing;
  return out;
}

const door = (
  x: number,
  y: number,
  z: number,
  angle: number,
  reach: number,
  along: number,
  pause: number,
  inside: number,
  offset: number,
  bay?: (typeof balconyBays)[number],
) => ({ x, y, z, angle, reach, along, pause, inside, offset, bay, kind: bay ? ('window' as const) : ('shop' as const) });
function shopVisit(shop: typeof shops.market, along: number, offset: number) {
  const { front, u } = shop;
  const { x, z } = front.at(u);
  return door(x, 0.18, z, front.angle, front === market ? 2.3 : 1.55, along, 3, 6, offset);
}
export const visits = [
  shopVisit(shops.market, -4.5, 2.95),
  shopVisit(shops.salon, -6, 2),
  shopVisit(shops.waxing, -4.2, 1),
  shopVisit(shops.wellness, 5.3, 7),
  ...balconyBays.flatMap((bay) => (bay.resident ? [door(bay.x, 3.85, bay.z, bay.angle, 0.65, ...bay.resident, bay)] : [])),
  ...stations.map(({ x, z, angle }, i) =>
    door(
      x * Math.cos(CROSS) - z * Math.sin(CROSS),
      0.17,
      x * Math.sin(CROSS) + z * Math.cos(CROSS),
      angle + CROSS,
      8.5,
      2.8,
      4,
      // Visitors are in the shop when the Circle K car passes the door.
      i ? 6 : 26 - (2 * (8.5 + 0.65 + 2.8)) / 1.35,
      i ? 6 : 11,
    ),
  ),
];
