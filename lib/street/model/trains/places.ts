// The measures of the inside of a car, for who builds it (./cabin) and for a camera that
// goes in there. Everything counts as in ./shape: x is ahead, z to the right, and heights
// are over the rails.
import { DOORS, FLOOR } from './shape';

// Half as far as from one car to the next, which is where the two of them meet.
export const JOIN = 5.235;
// The wall with the way through to the next car, and the one behind the driver.
export const BULKHEAD = 4.86, CAB = 3.6;
// Where the ceiling is in the middle, and where it meets the wall.
export const CEILING = 3.28, COVE = 3.02;
// The way through: half its width at each height over the floor.
export const PORTAL = [[0, 0.64], [0.5, 1.06], [1.6, 0.98], [1.82, 0.78]] as const;

// The windows on either side of the door of one half of a car, from its middle on.
export const panesOf = (end: number) => (end ? [[1.3, 3.3]] : [[1.3, 2.95], [3.1, 4.75]]);

// What a camera may count on. `half` is a box with nothing in it but seats, poles and people:
// how far it reaches ahead and to the side of the middle of a car that has another at either
// end. An end car only goes as far as `cab` towards its own end.
export const ROOM = { half: { x: BULKHEAD, z: 1.45 }, floor: FLOOR, ceiling: COVE, cab: CAB, aisle: 0.4 } as const;
// The door on the side of the platform, which is on the left. The one across from it stays shut.
export const DOOR = { x: 0, z: -1.72, half: DOORS, top: 2.72 } as const;
// The eyes of somebody who stands, and of somebody who sits.
export const EYES = { standing: FLOOR + 1.62, sitting: FLOOR + 1.2 } as const;

// Good places for a camera: those in the `middle` are for any car that has another at either
// end, and the one in `front` for the first car alone. `turn` is which way it
// looks, from ahead towards the right, and `pitch` how far down. It may turn by `swing` to
// either side of that and still have nothing so near that the lens would cut it open. Nobody
// is ever put on the bench that one of these sits on.
export type Place = { car: 'middle' | 'front'; x: number; z: number; y: number; turn: number; pitch: number; swing: number };
export const PLACES = {
  // In the aisle, with the whole of the train ahead, or behind.
  ahead: { car: 'middle', x: -4.3, z: 0, y: EYES.standing, turn: 0, pitch: 0.1, swing: 0.2 },
  behind: { car: 'middle', x: 4.3, z: 0, y: EYES.standing, turn: Math.PI, pitch: 0.1, swing: 0.2 },
  // By the glass, with the door to the platform across from it.
  door: { car: 'middle', x: 2.2, z: 0.2, y: EYES.standing, turn: -2.45, pitch: 0.14, swing: 0.3 },
  // On a seat that faces ahead, and on one that looks back over the platform.
  window: { car: 'middle', x: 1.62, z: 0.72, y: EYES.sitting, turn: 0.55, pitch: 0.02, swing: 0.3 },
  platform: { car: 'middle', x: 2.78, z: -0.72, y: EYES.sitting, turn: -Math.PI + 0.55, pitch: 0.06, swing: 0.3 },
  // With one's back to the driver, over the bicycles and down the whole train.
  bicycles: { car: 'front', x: 2.9, z: 0.1, y: EYES.standing, turn: Math.PI, pitch: 0.12, swing: 0.3 },
} as const satisfies Record<string, Place>;
export type PlaceName = keyof typeof PLACES;

// Whether somewhere in the frame of a car is in it. Over the threshold is in.
export const within = (x: number, y: number, z: number, end: number) =>
  y > FLOOR - 0.2 && y < CEILING + 0.1 && Math.abs(z) < 1.7 && x < (end > 0 ? CAB : JOIN) && x > (end < 0 ? -CAB : -JOIN);

