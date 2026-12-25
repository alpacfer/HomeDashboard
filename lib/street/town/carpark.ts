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
  { x: -808.4, from: -634, to: -596, angle: 0 }, { x: -820, from: -628, to: -600, angle: PI }, { x: -825.1, from: -626, to: -600, angle: 0 }, { x: -836.2, from: -620, to: -600, angle: PI },
] as const;
export const lidlBays = rows.flatMap(({ x, from, to, angle }, row) => Array.from({ length: Math.floor((to - from) / PITCH) }, (_, i) => ({
  x, z: from + (i + 0.5) * PITCH, angle, make: (i * 7 + row * 5) % 11 < 2 ? ordinary[(i * 5 + row * 3) % ordinary.length] : undefined,
})));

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

// What stands on it: the lamps, and the clipped hedges along the road by the middle of each.
export const lamps: readonly Corner[] = [[-822.6, -632], [-822.6, -610], [-834, -596.5]];
export const clipped = [
  { x: -809.5, z: -643.2, w: 5.8, d: 0.8 }, { x: -805.6, z: -613.2, w: 0.6, d: 40.2 }, { x: -822, z: -593.15, w: 32, d: 0.9 },
] as const;

// The stand for bicycles, by the way in: seven places side by side. `stays` is one that is
// always there.
const ALONG = Math.atan2(-0.824, 0.567);
export const stand = { x: -829.4, z: -648.6, angle: ALONG, every: 0.6, count: 7 } as const;
export const racks = Array.from({ length: stand.count }, (_, i) => {
  const u = i * stand.every + 0.2, v = 0.45, c = Math.cos(ALONG), s = Math.sin(ALONG);
  return { x: stand.x + u * c - v * s, z: stand.z + u * s + v * c, angle: ALONG + PI / 2, stays: i % 3 === 0 };
});
