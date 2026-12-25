// The slabs between Vangede station and Vangedevej: where the bicycles stand, where the
// railing on the bridge has its ends, and how one walks from there to the door. Whoever
// draws it and whoever walks there read the same.
import { house } from './rail';

// Seen from the corner of the house: u along its front, towards Ellegårdsvej, and v into it,
// so that what is less than nothing is in front of the door.
const c = Math.cos(house.angle), s = Math.sin(house.angle);
export const inFront = (u: number, v: number) => ({ x: house.x + c * u - s * v, z: house.z + s * u + c * v });

// How far along the bridge the railing begins and ends: one comes in past either end of it.
export const railing = { from: 25, to: 74 } as const;
export const ways = { east: { d: 21.6, by: [[45.6, -5.6], [32, -4.5]] }, west: { d: 81, by: [[-7, -4.9], [3, -4.4]] } } as const;

// Rows of bicycles, by the first of each and how many there is room for: on either side of the
// door against the glass, along the railing, and under a roof of their own past the corner.
// `out` are those that stand with their front wheel towards the road. `free`: so many of ten.
export const EVERY = 0.62;
export const stands = [
  { u: 1.8, v: -1.2, count: 17, out: false, free: 2 }, { u: 23.6, v: -1.2, count: 16, out: false, free: 3 },
  { u: 9, v: -7.8, count: 30, out: true, free: 3 }, { u: -8.6, v: 3.4, count: 11, out: false, free: 2 },
] as const;
// The lamps between them.
export const lights = [[8.3, -6.5], [28.3, -6.6]] as const;
