// The car park behind the corner block: its bays, who stands in them, and what a
// car has to keep clear of on the way in and out. The one driveway is in
// Kongelysvej. There is no way in from Lyngbyvej, only a footpath.
//
// The model of it is lib/street/model/carpark.ts, and whoever parks there comes
// by lib/street/drives.ts.
import { trees } from './greenery';
import type { Plot } from './houses';

// Eleven bays along the block, nose to the grass, and an aisle behind them.
const FIRST = -44.2, BAY = 2.55;
export const lot = { west: FIRST, east: -10.4, south: -68, north: -84.6, aisle: -76.2, bays: 11, bay: BAY } as const;
export const bayZ = -70.5;
// The lanes of Kongelysvej, which runs along z = NORTH here, and where the first
// car in it waits for the light.
export const lanes = { in: -98.2, out: -94.75, line: -16.3 } as const;
export const parkingBay = (index: number) => FIRST + BAY * (index + 0.5);
export const driveway = { west: -33.4, east: -29.4, kerb: -89.6 } as const;

type Spot = readonly [x: number, z: number, angle: number];
const down = Math.PI / 2;
// Every fourth bay of the long row is free. Two of those are for who comes home.
export const parked: readonly Spot[] = [
  ...Array.from({ length: lot.bays }, (_, i): Spot => [parkingBay(i), bayZ, down]).filter((_, i) => i % 4),
  [-42.5, -82.2, -down],
  [-37.45, -82.2, -down],
  [-12.9, -76.6, 0],
  [-12.9, -79.1, Math.PI],
  // In Kongelysvej, at the kerb across from the driveway.
  [-41.4, -100.75, Math.PI],
  [-36, -100.75, Math.PI],
];

const block = (x: number, z: number, width: number, depth: number, angle = 0): Plot => [x, z, width, depth, angle, 0, 0];
export const lotObstacles: readonly Plot[] = [
  ...parked.map(([x, z, angle]) => block(x, z, 4.2, 1.8, angle)),
  // The kerb of Kongelysvej on both sides of the driveway, and that of Lyngbyvej.
  block(-47, -88.9, 26, 0.6),
  block(-22.6, -88.9, 12.4, 0.6),
  block(-8.4, -52, 0.6, 64),
  // The trunks of the three old trees by Kongelysvej.
  ...trees.slice(0, 3).map(([x, z]) => block(x, z, 0.9, 0.9)),
];
