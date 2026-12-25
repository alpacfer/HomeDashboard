// The houses out in the town that somebody lives in who comes and goes: those beside the main
// roads with a drive that a car fits into, and a front door that one can walk to from there.
// Whoever moves reads where they can leave a car and which way they go in, and whoever builds
// keeps that clear and lays the path.
//
// Nothing here says who lives there, or what they do: see lib/street/people. The table is
// written by `npm run town:homes`, off the map (© OpenStreetMap contributors, ODbL).
import { along, halfAt, roads, type Road, type RoadName } from './roads';

type Spot = { x: number; z: number };
export type Home = {
  index: number;
  // The middle of the house.
  house: Spot;
  // The road in front of it: how far along that the drive comes out, and on which side.
  road: Road;
  at: number;
  side: 1 | -1;
  // From the back of the pavement into the garden, along `angle`, for as far as a car gets.
  drive: Spot & { angle: number; length: number };
  // The front door, in the wall, the way one faces going out, and how high its sill is above the
  // land in front of it. `riseAt` has the steps.
  door: Spot & { angle: number; foot: number };
  // On foot from the pavement to the foot of the steps, beside whatever stands in the drive.
  walk: readonly Spot[];
};
// How wide a drive is.
export const DRIVE = 2.8;

type Four = readonly [number, number, number, number];
type Line = readonly [road: RoadName, at: number, side: 1 | -1, x: number, z: number, drive: Four, door: Four, walk: readonly (readonly [number, number])[]];
const table: readonly Line[] = [
  ['avenue', 91.99, 1, -231.8, -112.35, [-244.6, -94.2, 5.02, 13], [-233.94, -106.8, 1.94, 0.16], [[-243.93, -93.67], [-242.99, -95.16], [-239.51, -106.23], [-234.58, -105.13]]],
  ['avenue', 304.99, -1, -455.05, -177.1, [-437.15, -186.2, 2.38, 12], [-449.89, -179.86, 5.79, 0.51], [[-437.49, -186.98], [-439.44, -186.56], [-446.54, -179.74], [-447.76, -181.01]]],
  ['avenue', 353.01, -1, -493.05, -217, [-464.45, -228.6, 2.65, 14], [-483.82, -218.3, 5.79, 0.65], [[-464.56, -229.45], [-465.71, -227.99], [-476.82, -222.05], [-481.47, -219.56]]],
  ['avenue', 408, -1, -494.1, -263, [-491.1, -276.15, 2.6, 11], [-492.21, -269.33, 5.79, 0.25], [[-490.43, -275.62], [-491.35, -273.84], [-492.3, -273.27], [-490.49, -270.25]]],
  ['avenue', 482.03, -1, -533.2, -329.2, [-524.35, -342.9, 2.66, 14], [-526.4, -335.83, 5.8, 0.44], [[-523.71, -342.33], [-524.85, -340.83], [-526.08, -340.2], [-524.37, -336.89]]],
  ['avenue', 497.01, 1, -499.7, -378.65, [-515.75, -364.5, 5.78, 12.5], [-504.07, -374.82, 2.66, 0.27], [[-516.4, -365.06], [-515.42, -366.8], [-505.7, -372.16], [-505.83, -373.89]]],
  ['avenue', 600.98, -1, -586.2, -433.6, [-581.35, -447.15, 2.65, 14], [-580.4, -436.65, 5.8, 0.31], [[-580.71, -446.59], [-581.7, -444.86], [-582.32, -444.52], [-578.58, -437.61]]],
  ['avenue', 598, 1, -545.95, -467.5, [-564.2, -453.05, 5.79, 13.5], [-550.01, -460.49, 2.65, 0.79], [[-564.08, -452.2], [-562.87, -453.53], [-552.57, -459.11]]],
  ['avenue', 637.99, 1, -560.55, -499.6, [-582.75, -488, 5.83, 14], [-566.32, -494.89, 2.66, 0.64], [[-582.67, -487.15], [-581.05, -487.69], [-569.69, -493.15], [-568.66, -493.65]]],
  ['avenue', 700.01, 1, -599.9, -559.2, [-610.35, -543.9, 5.8, 14], [-601.84, -553.54, 2.65, 0.39], [[-610.99, -544.47], [-609.97, -546.19], [-602.52, -550.11], [-603.77, -552.5]]],
  ['north', 204.01, -1, -632.65, -890.5, [-616.85, -890.6, 3.63, 6.25], [-623.82, -891.05, 6.77, 0.17], [[-616.96, -889.75], [-618.67, -890.15], [-621.48, -891.63], [-622.23, -890.21]]],
  ['north', 193.98, 1, -597.3, -861.15, [-606.4, -873.75, 0.49, 14], [-604.84, -861.72, 3.65, 0.9], [[-607.04, -873.18], [-606.03, -871.46], [-603.83, -870.3], [-607.55, -863.25]]],
  ['north', 217.03, -1, -629.65, -906.05, [-610.75, -902.1, 3.63, 7], [-623.64, -897.88, 6.76, 0.32], [[-610.86, -901.25], [-612.57, -901.65], [-617.52, -904.26], [-621.79, -896.93]]],
  ['avenue', 750.01, -1, -651.7, -565.8, [-649.5, -579.8, 2.66, 14], [-649.44, -570.75, 5.77, 0.13], [[-648.86, -579.23], [-649.99, -577.73], [-650.89, -577.26], [-647.92, -571.61]]],
  ['north', 123, -1, -662.65, -829.9, [-654.75, -819, 3.63, 14], [-656.17, -826.54, 6.76, 0.05], [[-654.11, -819.57], [-655.13, -821.29], [-656.56, -822.04], [-654.61, -825.73]]],
  ['south', 258.98, -1, -838.3, -402.75, [-851.6, -406.65, 0.49, 5.5], [-843.48, -404.22, 3.71, 0.11], [[-851.48, -407.5], [-849.49, -407.61], [-845.88, -405.67], [-844.95, -405.16]]],
  ['south', 87.99, 1, -824.5, -545.8, [-804.6, -569.6, 3.28, 9.75], [-812.49, -559.88, 6.57, 0.14], [[-804.41, -568.77], [-806.24, -567.96], [-809.54, -568.42], [-810.81, -559.38]]],
  ['allé', 173.01, -1, -893.9, -789.8, [-887.05, -803.05, 2.62, 14], [-884.26, -792.15, 5.77, 0.18], [[-886.39, -802.51], [-887.34, -800.75], [-882.67, -793.04]]],
  ['allé', 191, -1, -906.15, -806.55, [-896, -818.6, 2.62, 6.5], [-903.02, -812.81, 5.73, 0.26], [[-895.34, -818.06], [-896.49, -816.66], [-900.9, -814.1], [-901.35, -813.84]]],
  ['allé', 196.99, 1, -879.7, -846.15, [-884.1, -832.55, 5.75, 14], [-885.14, -843.67, 2.61, 0.12], [[-884.77, -833.08], [-883.84, -834.86], [-882.44, -835.69], [-886.65, -842.77]]],
  ['allé', 236.01, 1, -886.3, -868.2, [-904.3, -866, 5.74, 9], [-890.64, -865.72, 2.62, 0.18], [[-904.14, -865.16], [-902.46, -865.65], [-895.95, -869.58], [-892.22, -864.82]]],
];
export const homes: readonly Home[] = table.map(([road, at, side, x, z, drive, door, walk], index) => ({
  index, house: { x, z }, road: roads[road], at, side,
  drive: { x: drive[0], z: drive[1], angle: drive[2], length: drive[3] },
  door: { x: door[0], z: door[1], angle: door[2], foot: door[3] },
  walk: walk.map(([x, z]) => ({ x, z })),
}));

// Whether somebody lives in a house of the map who comes and goes.
const lived = new Set(homes.map(({ house }) => house.x + ',' + house.z));
export const isHome = ({ x, z }: Spot) => lived.has(x + ',' + z);

// Where the drive of a house meets the kerb of its road.
export const kerbOf = ({ road, at, side }: Home) => along(road, at, side * halfAt(road, at));

// How high somebody stands above the land who is so far out from the wall of a house, straight
// in front of its door: on the block before it, on a step, or on the path. Steps go 0.3 down for
// every 0.55 out, as lib/street/model/town/homes/openings.ts builds them.
export function riseAt({ door: { foot } }: Home, out: number) {
  return out <= 1.1 ? foot : Math.max(0, Math.min(foot, foot - 0.18 - ((out - 1.1) * 0.3) / 0.55));
}
