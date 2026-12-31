// Round the back of the Lidl: Dalstrøget with its bumps and the cars at its kerb, the
// kindergarten across it with its playground, and the small pitch behind the shop. Measured in
// pictures from the air; the hedges, the trees and the asphalt are in ./grounds.
import { ordinary } from './places';

type Pose = { readonly x: number; readonly z: number; readonly angle: number };
const PI = Math.PI;
// Which way the lane along the wing runs, and the street.
export const LANE = Math.atan2(-0.884, 0.468), STREET = 0.3;
// The houses of the kindergarten: the middle of each, how long and how deep, and how high its wall.
export const nursery: readonly (Pose & { long: number; deep: number; wall: number })[] = [
  { x: -839.6, z: -556.8, angle: STREET, long: 38, deep: 8.4, wall: 2.7 }, { x: -839.8, z: -566.2, angle: STREET + PI / 2, long: 12.6, deep: 9.1, wall: 2.6 },
  { x: -845, z: -549.6, angle: STREET + PI / 2, long: 11, deep: 9.1, wall: 2.6 }, { x: -875.6, z: -574, angle: STREET + PI / 2, long: 20, deep: 10.4, wall: 2.8 },
  { x: -880.4, z: -561.6, angle: STREET, long: 12, deep: 8.6, wall: 2.6 },
];
// The pitch: green all over, with a goal and a high net at either end.
export const pitch = { x: -858.4, z: -674.6, angle: LANE, long: 17, wide: 9 } as const;
// Two rows of white checks across the street, with a bump between them.
export const bumps: readonly Pose[] = [{ x: -839.6, z: -588.9, angle: STREET }, { x: -833.6, z: -587, angle: STREET }];
// Cars that stand there: at the kerb of the street, in the few bays across it, and in the lane.
export const waiting: readonly (Pose & { make: number })[] = ([
  [-868.4, -600, STREET - 0.05, 9], [-855.6, -597.4, STREET, 1], [-846.6, -594.7, STREET + PI, 9], [-822, -580, STREET, 4],
  [-877.4, -588.4, STREET + PI / 2, 5], [-873.8, -587.4, STREET - PI / 2, 12], [-870.4, -586.4, STREET + PI / 2, 2],
  [-822.6, -571.4, STREET, 7], [-820.6, -564.6, STREET + PI, 10],
  [-866.2, -643.6, LANE - 0.22, 9], [-858.4, -656.3, LANE, 6], [-855.4, -662, LANE, 3], [-848.2, -675.8, LANE + PI, 13], [-844.8, -682.2, LANE, 0],
] as const).map(([x, z, angle, n]) => ({ x, z, angle, make: ordinary[n % ordinary.length] }));
