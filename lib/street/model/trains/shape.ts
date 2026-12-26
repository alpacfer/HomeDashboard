// The measures and the paint of a car of the S-train, which its sides, its ends and its inside
// have in common.
export const RED = 0xc3262c, BAND = 0x1b1d25, DOOR = 0xe8e5da, SKIRT = 0x3d4048, ROOF = 0x82868b;
// From its middle to where the next one begins.
export const HALF = 5.13;
// The side from below upwards: how far out it is at each height.
export const RINGS = [[1.6, 0.42], [1.74, 1.12], [1.76, 1.72], [1.7, 2.82], [1.46, 3.32], [1.02, 3.6]] as const;
// Half a door, and the floor behind it.
export const DOORS = 0.84, FLOOR = 1.1;
// The window in it, from the middle of the door on.
export const PEEP = { from: 0.2, to: 0.66, low: 1.7, high: 2.66 } as const;
// What an end of it looks like: 1 for the front of the train, -1 for the back, 0 for a car
// between two others.
export type End = 1 | -1 | 0;
export type Detail = 'close' | 'near' | 'far';
