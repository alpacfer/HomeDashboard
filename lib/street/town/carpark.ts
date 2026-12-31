// The car park of the Lidl: its asphalt, the bays painted on it, what stands about, and the
// stand for bicycles by the door. Whoever draws it and whoever drives there read the same.
import { arms, armHalf, ENTRY, onArm } from './crossings';
import { ordinary } from './places';

type Corner = readonly [x: number, z: number];
const PI = Math.PI;

// By rows: where the bays are, and which way their cars look. They are 2.5 m wide, and 4.8 m
// long from the line across their end. A `make` is a car that stays there: those who work in
// the shop have to put theirs somewhere.
export const PITCH = 2.5, DEEP = 4.8;
export const rows = [
  { x: -808.4, from: -639, to: -596, angle: 0 }, { x: -820, from: -628, to: -600, angle: PI }, { x: -825.1, from: -626, to: -600, angle: 0 }, { x: -836.2, from: -620, to: -600, angle: PI },
] as const;
export const lidlBays = rows.flatMap(({ x, from, to, angle }, row) => Array.from({ length: Math.floor((to - from) / PITCH) }, (_, i) => ({
  x, z: from + (i + 0.5) * PITCH, angle, make: (i * 7 + row * 5) % 11 < 4 ? ordinary[(i * 5 + row * 3) % ordinary.length] : undefined,
})));

// Where nobody finds a place, since the same cars stand there all day: on red paving in front
// of the shops in the wing, in two rows with a lane between them, and on the south edge. By
// the middle of each, the way its car looks, and the car.
const row = (count: number, x: number, z: number, dx: number, dz: number, angle: number, cars: readonly (number | undefined)[]) =>
  Array.from({ length: count }, (_, i) => ({ x: x + i * dx, z: z + i * dz, angle: angle + (i % 3 === 2 ? PI : 0), make: cars[i] === undefined ? undefined : ordinary[cars[i]! % ordinary.length] }));
export const redRows = [
  // Along the hedge by the allé, the first of them by the crossing.
  { bays: row(8, -815.4, -661.6, -0.99, -2.295, 2.735, [3, undefined, 7, 11, undefined, 1, 14, 5]), angle: 2.735 },
  { bays: row(3, -828.7, -665.2, 0.8, 2.37, -0.325, [8, 2, 12]), angle: -0.325 },
] as const;
export const southRow = row(4, -817.6, -591.1, 2.5, 0, PI / 2, [6, 15, undefined, 9]);
export const standing = [...redRows.flatMap(({ bays }) => bays), ...southRow].filter((o) => o.make !== undefined);

// Where one can drive, each piece convex: between the rows, and in front of the doors.
export const asphalt: readonly (readonly Corner[])[] = [
  [[-823, -640.3], [-806.5, -642.6], [-805, -590], [-838.6, -594], [-840, -625.6]],
  [[-805.9, -658.2], [-803.4, -646.4], [-806.5, -642.6], [-823, -640.3], [-827, -649.5], [-816, -655.4]],
];
// The kerb is low between the road south and the allé, for those who go in and out. Seen from
// the crossing: the middle of the lane in, on the right, and that of the lane out.
const edge = (share: number) => {
  const south = arms.lidl.find((a) => a.road.name === 'south')!, allé = arms.lidl.find((a) => a.road.name === 'allé')!;
  const a = onArm(south, 0, armHalf(south, 0)), b = onArm(allé, 0, -armHalf(allé, 0));
  return { x: a.x + share * (b.x - a.x), z: a.z + share * (b.z - a.z), angle: Math.atan2(a.x - b.x, b.z - a.z) };
};
const quarter = (ENTRY.to - ENTRY.from) / 4;
export const wayIn = edge(ENTRY.to - quarter), wayOut = (({ x, z, angle }) => ({ x, z, angle: angle + PI }))(edge(ENTRY.from + quarter));
// How one drives round it, and round again for whoever found nothing: past the doors, down
// between the two rows by the shop, and up again between the other two. Who comes in joins it
// at its first corner, and leaves it at its last. Nobody has to cross the way of anybody else.
export const round: readonly Corner[] = [
  [-819.6, -646], [-827, -633.6], [-830.5, -624], [-830.5, -602], [-826.5, -596.9], [-818.5, -596.9], [-814.4, -601], [-814.4, -632], [-815.6, -643.6],
];

// What stands on it: the lamps, and the clipped hedges round it, which grow with the rest of
// what is planted there.
export const lamps: readonly Corner[] = [[-822.6, -632], [-822.6, -610], [-834, -596.5]];
export { clipped } from './grounds';

// The house of glass for the trolleys, beside the kiosk: its middle, how long and how wide it is.
export const trolleys = { x: -833.6, z: -652.3, angle: Math.atan2(-0.894, 0.448), long: 6, wide: 4.6 } as const;

// The stand for bicycles, between that and the way in: seven places side by side. `stays` is
// one that is always there.
export const stand = { x: -826.6, z: -652.8, angle: 0, every: 0.6, count: 7 } as const;
export const racks = Array.from({ length: stand.count }, (_, i) => {
  const u = i * stand.every + 0.2, v = 0.45, c = Math.cos(stand.angle), s = Math.sin(stand.angle);
  return { x: stand.x + u * c - v * s, z: stand.z + u * s + v * c, angle: stand.angle + PI / 2, stays: i % 3 === 0 };
});
