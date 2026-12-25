// The car park behind the corner block: its bays, and who stands in them for good. The
// one driveway is in Kongelysvej. There is no way in from Lyngbyvej, only a footpath.
//
// The model of it is lib/street/model/carpark.ts. Whoever comes to park there finds a
// way in for themselves: lib/street/physics/cars/visits.ts.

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
// Every fourth bay of the long row is free, for whoever comes.
export const parked: readonly Spot[] = [
  ...Array.from({ length: lot.bays }, (_, i): Spot => [parkingBay(i), bayZ, down]).filter((_, i) => i % 4),
  [-34.45, -82.2, -down],
  [-13.45, -76.6, 0],
  [-13.45, -79.1, Math.PI],
  // In Kongelysvej, at the kerb across from the driveway.
  [-41.4, -100.75, Math.PI],
  [-36, -100.75, Math.PI],
];
