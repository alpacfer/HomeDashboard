// The car park behind the corner block: its bays, and who stands in them for good. The
// one driveway is in Kongelysvej. There is no way in from Lyngbyvej, only a footpath.
// Measured on an aerial picture, where the paint of the bays can be read, to a hand's breadth.
//
// The model of it is lib/street/model/carpark.ts. Whoever comes to park there finds a
// way in for themselves: lib/street/physics/cars/visits.ts.
import { STREET_LANE, roadPose } from '../traffic';

// Ten bays along the block, nose to the grass, and an aisle behind them.
const FIRST = -42.3, BAY = 2.35;
export const lot = { west: FIRST - 0.4, east: -16.5, south: -67.8, north: -84, aisle: -76.2, bays: 10, bay: BAY, deep: 4.6 } as const;
export const bayZ = -70.15;
// Four more on either side of the driveway, with their noses to the street. The last one
// before it is for the disabled. And two that look at Lyngbyvej.
export const short = { west: -42.4, east: -28.2, bays: 4, bay: BAY, open: -78.9, z: -81.4 } as const;
export const side = { north: -79.05, east: -12.1, bays: 2, bay: 2.65, open: -16.5, x: -14.2 } as const;
// The lanes of Kongelysvej where the driveway is, and where the first car in it waits for the light.
const middle = roadPose(-30, 0, true).z;
export const lanes = { in: middle - STREET_LANE, out: middle + STREET_LANE, line: -16.3 } as const;
export const parkingBay = (index: number) => FIRST + BAY * (index + 0.5);
export const shortBay = (index: number, east: boolean) => (east ? short.east : short.west) + BAY * (index + 0.5);
export const sideBay = (index: number) => side.north + side.bay * (index + 0.5);
const NARROW = 4.6;
export const driveway = { west: -32.6, east: -28.6, kerb: middle + NARROW } as const;

type Spot = readonly [x: number, z: number, angle: number];
const down = Math.PI / 2, along = 3.6;
// At the kerb of Kongelysvej, so far along it: on the right as one drives in, and on the other side.
const atKerb = (at: number, hand: 1 | -1): Spot => {
  const { x, z, angle } = roadPose(at, hand * along, true);
  return [x, z, hand > 0 ? angle : angle + Math.PI];
};
// In the long row the first and the fifth are free for whoever comes, and two at the end, and
// in each of the short ones two side by side: a long car does not get in between two others.
export const parked: readonly Spot[] = [
  ...Array.from({ length: lot.bays }, (_, i): Spot => [parkingBay(i) + (i === 5 ? 0.14 : 0), bayZ, down]).filter((_, i) => ![0, 4, 8, 9].includes(i)),
  [shortBay(3, false), short.z, -down],
  [shortBay(2, false), short.z, -down],
  [shortBay(0, true), short.z, -down],
  [shortBay(1, true), short.z, down],
  [side.x, sideBay(0), 0],
  // In Kongelysvej, most of them on the side of the gym.
  atKerb(-44.7, -1), atKerb(-39, -1), atKerb(-40.5, 1),
  // And past the flats, down to the circle at its end.
  atKerb(-74.2, -1), atKerb(-80, -1), atKerb(-88, 1), atKerb(-95, 1), atKerb(-118, -1), atKerb(-124, -1), atKerb(-149, 1), atKerb(-171, -1), atKerb(-177.5, -1), atKerb(-184, 1), atKerb(-191, 1),
];
