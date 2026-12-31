// Kongelysvej past the corner block, down to the circle where it ends: the blocks of flats and
// the workshops, the yards between them, and what is parked there. The outlines are measured
// (© City of Copenhagen and GeoDanmark, CC BY 4.0), the roofs are off a picture from the air.
// How they are drawn is lib/street/model/deadend.ts. The flats across from the gym, round
// their court, are in ../model/kongelysvej.
export type Block = {
  x: number; z: number; w: number; d: number; angle: number; floors: number;
  roof: 'hip' | 'gable' | 'low'; top: number; wall: number;
  // It is built on to the one before it in the list.
  part?: boolean;
  // In which of its sides a staircase comes out: 0 is the one along +z, and so on round
  // towards -x. A part that is built on to another has none.
  doors?: readonly (readonly [side: 0 | 1 | 2 | 3, at: number])[];
};
const SLATE = 0x4b4f59, GREY = 0x63666c, RED = 0xa9503a, RUST = 0x7e4a3c, PALE = 0xbfc1c0, WHITE = 0xdcdfe0;
const brick = 0xb58a5a, dim = 0xa85f49, plaster = 0xd8d1c0, yellow = 0xc79f58;
const block = (at: readonly [x: number, z: number, w: number, d: number], floors: number, roof: Block['roof'], top: number, wall: number, doors?: Block['doors'], part?: boolean): Block =>
  ({ part, x: at[0], z: at[1], w: at[2], d: at[3], angle: 0.408, floors, roof, top, wall, doors });
export const blocks: readonly Block[] = [
  // On the side of the gym, from the creek: the flats on either side of the way to it, two
  // workshops, the brown block with its car park, and the two grey ones before the gym.
  block([-220.06, -180.44, 10.25, 19], 2, 'hip', SLATE, brick, [[3, 0.3]]), block([-213.92, -173.19, 6.75, 10.5], 2, 'hip', SLATE, brick, [[0, 0.5]], true),
  block([-182.53, -188.59, 40.75, 11.25], 2, 'hip', SLATE, brick, [[0, 0.25], [0, 0.45]]), block([-175.81, -167.58, 11.25, 22], 2, 'hip', SLATE, brick, [[1, 0.6]], true),
  block([-186.32, -166.26, 7, 11.25], 2, 'hip', SLATE, brick, [[1, 0.5]], true),
  block([-155.51, -174.02, 9.25, 22.5], 1, 'gable', PALE, plaster, [[0, 0.5]]), block([-164.27, -159.15, 5, 11.75], 1, 'low', PALE, plaster, undefined, true),
  block([-137.35, -163.41, 12.5, 28], 1, 'low', WHITE, plaster, [[0, 0.3], [0, 0.7]]), block([-143.54, -177.41, 10, 7.25], 1, 'low', PALE, plaster, undefined, true),
  block([-116.7, -148.5, 12.6, 29], 2, 'hip', RUST, dim, [[3, 0.25], [3, 0.7]]), block([-86.2, -138, 13.5, 34.3], 2, 'hip', SLATE, brick, [[3, 0.3], [3, 0.7]]),
  // And across the street, from the creek again: red tiles first, and then grey.
  block([-230.45, -147.38, 9.25, 36.25], 2, 'hip', RED, yellow, [[3, 0.2], [3, 0.55]]), block([-244.32, -139.16, 9.5, 10], 2, 'hip', RED, yellow, undefined, true), block([-232.26, -162.8, 6.5, 9.5], 2, 'hip', RED, yellow, [[3, 0.5]], true),
  block([-217.6, -130.8, 10.4, 19], 2, 'hip', RED, dim, [[3, 0.5]]), block([-192.99, -135.45, 12.44, 18.18], 2, 'gable', RED, dim, [[2, 0.5]]),
  block([-200.38, -118.76, 19, 9.5], 1, 'low', GREY, 0x8f8a80), block([-176.52, -125.72, 10.82, 23.29], 2, 'gable', PALE, WHITE, [[2, 0.5]]),
  block([-160.67, -115.19, 12.26, 33.43], 2, 'hip', SLATE, brick, [[3, 0.25], [3, 0.7]]), block([-140.2, -114.9, 12.5, 17.2], 2, 'hip', SLATE, brick, [[3, 0.5]]),
  block([-125.8, -100, 12.2, 33.4], 2, 'hip', SLATE, brick, [[3, 0.25], [3, 0.7]]), block([-108.9, -93.9, 12.7, 30.5], 2, 'gable', GREY, brick, [[3, 0.25], [3, 0.7]]),
  block([-91, -85, 12.2, 33.3], 2, 'hip', SLATE, brick, [[3, 0.25], [3, 0.7]]),
];

type Corner = readonly [x: number, z: number];
// Asphalt from wall to wall, where they load and park.
export const yards: readonly (readonly Corner[])[] = [
  [[-221, -159.4], [-207, -161.6], [-200.6, -151], [-197.6, -143.4], [-207.6, -141], [-218, -145.6]],
  [[-163.4, -165], [-160.4, -163.4], [-151, -159.4], [-156, -147.2], [-162.6, -150]],
  [[-149.6, -152], [-134.6, -146], [-136.2, -139.2], [-154, -146.6]],
  [[-107.4, -160.6], [-95.2, -155], [-104.2, -126], [-112.4, -129.4]],
];
// Whoever is always parked there: where, which way, and the paint.
export const cars: readonly (readonly [x: number, z: number, angle: number, paint: number])[] = [
  [-213.2, -156.8, -0.1, 0], [-213.6, -153.4, 0.05, 2], [-205.6, -144.8, 2, 4], [-209.6, -164.4, 0.4, 1],
  [-98.6, -147.4, 0.4, 3], [-100.3, -142.3, 0.4, 0], [-101.8, -152.6, 0.75, 2], [-103.4, -135.2, 0.4, 5],
  [-157.2, -155.4, 1.98, 1],
];

// The pavement round the circle, from the one on the side of the gym to the yard in the west.
export const circle = { x: -200.6, z: -157.9, from: 7.5, to: 9.4, first: -0.25, last: -2.95 } as const;
const within = (line: readonly Corner[], x: number, z: number) => {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[i], [bx, bz] = line[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
// Whether one of its houses stands there, or so near.
export const onBlock = (x: number, z: number, margin = 0) => blocks.some((o) => {
  const dx = x - o.x, dz = z - o.z, c = Math.cos(o.angle), s = Math.sin(o.angle);
  return Math.abs(dx * c + dz * s) < o.w / 2 + margin && Math.abs(dz * c - dx * s) < o.d / 2 + margin;
});
export const onYard = (x: number, z: number) => yards.some((line) => within(line, x, z));
// The circle with its pavement, and the ways between the blocks round it.
export const taken = (x: number, z: number, margin = 0) => onBlock(x, z, 0.6 + margin) || onYard(x, z) || Math.hypot(x - circle.x, z - circle.z) < 10 + margin;
