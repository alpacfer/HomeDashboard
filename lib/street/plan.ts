// Where everything on the square stands: the fronts, doors, windows and balconies
// of the corner block, the block opposite, the fuel stations and the houses.
import { houses, streets, type Plot } from './plan/houses';
import { land } from './land';
import { CROSS, JOIN, NORTH_BENDS, WEST_BEND, roadPose, type Pose } from './traffic';

export { streets, type Plot };

// Local metres. Origin at the Ellegårdsvej crossing, +z down Lyngbyvej. The
// outlines are those of OpenStreetMap, and what is on the fronts was measured in
// street-level pictures from three sides. No runtime tile fetch.
// Façades run from left to right when viewed from the pavement, and each ends
// where the next begins.
const frontage = (x: number, z: number, angle: number, length: number) => ({
  x,
  z,
  angle,
  length,
  at(u: number, depth = 0) {
    return { x: x + u * Math.cos(angle) - depth * Math.sin(angle), z: z + u * Math.sin(angle) + depth * Math.cos(angle) };
  },
});
type Corner = readonly [x: number, z: number];
const between = ([x, z]: Corner, [u, v]: Corner) => frontage(x, z, Math.atan2(v - z, u - x), Math.hypot(u - x, v - z));

// The corner block, clockwise from the car park. The first floor is cut back
// from the corner further than the ground floor, which leaves a terrace.
const noseEast: Corner = [-10, -25.4], noseWest: Corner = [-13.9, -22.5];
const farWest: Corner = [-48.6, -35.9], gableWest: Corner = [-44.3, -47];
const yardSouth: Corner = [-20.6, -37.85], yardEast: Corner = [-20.6, -51.2], yardWest: Corner = [-42, -51.2];
const lotEast: Corner = [-10, -62.2], lotWest: Corner = [-42, -62.2];
export const terraceEnds: readonly [Corner, Corner] = [[-10, -28.2], [-16.9, -23.66]];
export const block = {
  ground: [lotEast, noseEast, noseWest, farWest, gableWest, yardSouth, yardEast, yardWest, lotWest],
  upper: [lotEast, ...terraceEnds, farWest, gableWest, yardSouth, yardEast, yardWest, lotWest],
  // Its floors are level while the pavement falls away to the west and north.
  // This is the height of the pavement at number 315A, from which the heights
  // on the fronts are counted.
  level: land(-10, -46.4),
} as const;
export const market = between(noseWest, noseEast);
export const fronts = {
  ellegardsvej: between(farWest, noseWest),
  lyngbyvej: between(noseEast, lotEast),
  parking: between(lotEast, lotWest),
};
export const yard = {
  parking: between(yardWest, yardEast),
  lyngbyvej: between(yardEast, yardSouth),
  ellegardsvej: between(yardSouth, gableWest),
};
export const entrances = {
  parking: [9.2, 24.7],
  lyngbyvej: [20.8],
  ellegardsvej: [6.7, 18, 29.1],
};
export const shops = {
  market: { front: market, u: 2.6 },
  salon: { front: fronts.ellegardsvej, u: 27.3 },
  waxing: { front: fronts.lyngbyvej, u: 25 },
  wellness: { front: fronts.lyngbyvej, u: 29.8 },
};
// Along the Kildegårdsvej axis, before rotation into the world. `forecourt` is
// the middle of the canopy and `sign` the price pylon, as seen from the middle of
// the shop front.
export const stations = [
  { name: 'CIRCLE K', x: 62.5, z: -42.2, angle: 0, depth: 9.9, width: 24.2, canopy: 24.8, forecourt: [-4.5, 13.3], sign: [-23, 8] },
  { name: 'SHELL', x: 101, z: 31.3, angle: Math.PI, depth: 10.7, width: 28.2, canopy: 15.6, forecourt: [6.4, 7.6], sign: [-10, 17] },
];
export const school = { x: 163, z: 52 };
// The flats at Ellegårdsvej 1 and the stepped flat roof share a party wall.
export const opposite = {
  flats: [
    [-45.4, -8.4],
    [-27.1, 0.4],
    [-26.2, 1.5],
    [-24.3, 12.35],
    [-32.8, 13.8],
    [-33.8, 8.2],
    [-49.7, 0.7],
  ],
  shop: [
    [-24.3, 12.35],
    [-21.4, 29.4],
    [-13, 28],
    [-11.1, 39.1],
    [-21.4, 40.9],
    [-22.2, 36.3],
    [-31.5, 37.9],
    [-34.2, 22],
    [-31.5, 21.6],
    [-32.8, 13.8],
  ],
} as const;

export const roadBounds: Plot[] = [];
function roadBox(x: number, z: number, u: number, v: number, half: number) {
  roadBounds.push([(x + u) / 2, (z + v) / 2, Math.hypot(u - x, v - z), half * 2, Math.atan2(v - z, u - x), 0, 0]);
}
for (const [x, z, u, v] of streets) roadBox(x, z, u, v, 4.8);
roadBox(19.7, -320, 19.7, 320, 27.4);
// The straights of the two roads across, and half the width of each.
export const straights = {
  north: [[-270, NORTH_BENDS[0], 6.4], [...NORTH_BENDS, 7.4], [NORTH_BENDS[1], 285, 7.4]],
  south: [[JOIN, WEST_BEND, 8.7], [WEST_BEND, 0, 10.7], [0, 280, 10.7]],
} as const;
for (const north of [true, false])
  for (const [from, to, half] of straights[north ? 'north' : 'south']) {
    const a = roadPose(from, 0, north),
      b = roadPose(to, 0, north);
    roadBox(a.x, a.z, b.x, b.z, half);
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
export const plots: Plot[] = houses;

// The door occupies one end of a shared window frame. Its outer jamb
// is the pivot. Residents walk towards the fixed pane, away from the swing.
// `glass` is where that frame starts and ends along the front.
// The floor is level, so it is further above the pavement where that is low.
export const FLOOR = 3.85;
type Resident = [walk: number, pause: number, inside: number, offset: number];
const balconyBay = (
  front: typeof market,
  start: number,
  width: number,
  glass: [number, number],
  hand: 1 | -1,
  lit: boolean,
  resident?: Resident,
) => {
  const opening = glass[1] - glass[0];
  const u = (glass[0] + glass[1]) / 2 - hand * (opening / 2 - 0.54);
  return { front, start, width, opening, hand, lit, resident, u, ...front.at(u), angle: front.angle };
};
export const balconyBays = [
  balconyBay(fronts.lyngbyvej, 9.7, 3.8, [10.05, 12.5], 1, true, [1.05, 11, 7, 0]),
  balconyBay(fronts.lyngbyvej, 13.5, 3.1, [14.1, 16.2], -1, false),
  balconyBay(fronts.lyngbyvej, 25.5, 3.4, [25.9, 27.9], 1, false),
  balconyBay(fronts.lyngbyvej, 28.9, 3.3, [29.7, 31.9], -1, true, [-1.1, 8, 9, 7]),
  balconyBay(fronts.parking, 2.7, 2.3, [2.85, 4.85], 1, true),
  balconyBay(fronts.parking, 12.3, 2.1, [12.4, 14.3], 1, true, [0.41, 8, 6, 3]),
  balconyBay(fronts.parking, 19.1, 2.1, [19.2, 21.1], -1, false),
  balconyBay(fronts.parking, 28.3, 2.1, [28.4, 30.3], -1, false),
  balconyBay(fronts.ellegardsvej, 0.7, 3.9, [1.85, 4.2], 1, true),
  balconyBay(fronts.ellegardsvej, 7.9, 3.95, [8.65, 11], -1, true),
  balconyBay(fronts.ellegardsvej, 11.85, 3.95, [13.2, 15.45], 1, false),
  balconyBay(fronts.ellegardsvej, 20, 3.95, [20.2, 22.6], -1, false),
  balconyBay(fronts.ellegardsvej, 23.95, 3.85, [24.9, 27.3], 1, true),
  balconyBay(yard.lyngbyvej, 3.7, 4.4, [4.3, 6.9], 1, false, [1.1, 12, 5, 4]),
  balconyBay(yard.parking, 4.8, 5, [5.6, 8.2], 1, false),
  balconyBay(yard.parking, 14, 4, [14.7, 16.9], -1, true),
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
  ...balconyBays.flatMap((bay) => (bay.resident ? [door(bay.x, FLOOR + block.level - land(bay.x, bay.z), bay.z, bay.angle, 0.65, ...bay.resident, bay)] : [])),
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
