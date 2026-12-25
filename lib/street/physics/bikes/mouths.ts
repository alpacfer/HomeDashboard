// Where the cycle tracks come to the crossings of the town and go on from them, and where one
// rides straight on over the mouth of another road, for those who ride there (./rides) and for
// the drivers who turn off across them (../cars/town).
import { arms, armHalf, onArm, TRACK, ZEBRA, ZEBRA_WIDTH, type Arm, type CrossingName, type RoadName } from '@/lib/street/town';
import { wayIn } from '@/lib/street/town/carpark';

type Spot = { x: number; z: number };
export const MIDDLE = TRACK / 2;
export const armOf = (crossing: CrossingName, road: RoadName) => arms[crossing].find((arm) => arm.road.name === road)!;
// `out` metres before the crossing, or beyond it: the one that one comes by, and the one that
// one leaves by.
export const comes = (arm: Arm, out: number) => onArm(arm, out, -armHalf(arm, Math.max(0, out)) - MIDDLE);
export const goes = (arm: Arm, out: number) => onArm(arm, out, armHalf(arm, Math.max(0, out)) + MIDDLE);
// The front wheel stops there, before the zebra.
export const LINE = ZEBRA + ZEBRA_WIDTH / 2 + 0.3;

// To one side of a place, seen the way one goes there, and some way on.
export const aside = ({ x, z, angle }: Spot & { angle: number }, by: number, on = 0) => ({ x: x - by * Math.sin(angle) + on * Math.cos(angle), z: z + by * Math.cos(angle) + on * Math.sin(angle) });
// Into the car park of the Lidl and out of it they go on the right of the cars.
export const BESIDE = 1.95;

// From the bridge straight on: past the allé into the car park, and past the avenue to the north.
const from = (crossing: CrossingName) => comes(armOf(crossing, 'bridge'), 0);
export const straight: Record<CrossingName, readonly [Spot, Spot]> = {
  lidl: [from('lidl'), aside(wayIn, BESIDE)], station: [from('station'), goes(armOf('station', 'north'), 0)],
};
