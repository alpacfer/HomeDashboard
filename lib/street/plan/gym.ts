// The gym on the corner of Kongelysvej: where its door is, the terrace and the steps before it,
// the bicycles along that, and the yard round the back with the bays. Measured on an aerial
// picture and on the outline of the city's map, and looked at from the street on every side.
//
// The model is lib/street/model/gym.ts. Who comes there, and by what, is for them to decide:
// people see a door (lib/street/people/places.ts), a bicycle a place to stand
// (lib/street/physics/bikes/parking.ts), a car a bay (lib/street/physics/cars/yards.ts).
import { land } from '../land';

const LIE = 0.04, C = Math.cos(LIE), S = Math.sin(LIE);
// The long part along Kongelysvej and the wing along Lyngbyvej, each from the corner that is
// west and south of it: `w` goes east and `d` north. All heights from the floor on which one
// comes in, which is a man's height over the street, and more of one in the west.
export const hall = { x: -52.95, z: -104.9, angle: LIE, w: 27.3, d: 20.9, eaves: 3.4, ridge: 10.6, rise: 2.4 } as const;
export const wing = { x: -25.6, z: -103.6, angle: LIE, w: 7.2, d: 20.9, eaves: 5.7, rise: 1.3 } as const;
export const FLOOR = -1.1;

// Along the front in Lyngbyvej, `t` metres from the corner and `out` before the wall.
export const front = (t: number, out: number) => ({
  x: wing.x + (wing.w + out) * C + t * S, z: wing.z + (wing.w + out) * S - t * C, angle: LIE - Math.PI / 2,
});
export const door = { t: 5.15, w: 1.7, h: 2.3 } as const;
export const terrace = { deep: 2.1, from: -0.1, to: 20.9 } as const;
export const steps = { from: door.t - 1.75, to: door.t + 1.75, out: 1.15, count: 6, tread: 0.32 } as const;
const FOOT = steps.out + steps.count * steps.tread;
const ground = (() => {
  const { x, z } = front(door.t, FOOT);
  return land(x, z);
})();
// How far from the wall somebody waits for the door, clear of the steps.
export const before = FOOT + 0.35;
// How high somebody is over the land who goes up to the door, or nothing beside the steps.
export function climb(x: number, z: number) {
  const u = x - wing.x, w = z - wing.z, out = u * C + w * S - wing.w, t = u * S - w * C;
  if (out > FOOT || out < -2 || Math.abs(t - door.t) > 1.7) return 0;
  const share = Math.max(0, (out - steps.out) / (FOOT - steps.out));
  return Math.max(0, FLOOR - share * (FLOOR - ground) - land(x, z));
}

// Along the terrace the bicycles stand side by side, with the front wheel to the wall.
export const rack = { from: 8.2, every: 0.8, count: 12, out: terrace.deep + 1.42 } as const;
export const rackAt = (i: number) => {
  const { x, z } = front(rack.from + i * rack.every, rack.out);
  return { x, z, angle: Math.PI + LIE };
};

// The yard. The bays in the west stand aslant with their noses to the hedge, those in the north
// to the fence, and the ground between them goes round the back to Lyngbyvej.
type Spot = readonly [x: number, z: number, angle: number];
const WEST = 0.38 + Math.PI, NORTH = -1.16;
export const westBay = (i: number): Spot => [-58.7 - i * 0.93, -122.6 + i * 2.28, WEST];
export const northBay = (i: number): Spot => [-50.6 + i * 2.2, -138 + i * 1.02, NORTH];
export const bays = { west: 6, north: 6, wide: 2.42, long: 4.5 } as const;
// The ground of it, corner by corner, and the way in over the setts.
export const yard: readonly (readonly [number, number])[] = [
  [-58.8, -103.2], [-53.2, -101.6], [-53.2, -126], [-17.9, -124.3], [-10.6, -120], [-15.6, -125.4], [-27.5, -131], [-37.5, -135.2], [-52.4, -141.9],
  [-55.2, -136.2], [-57.4, -127.4], [-62.2, -118], [-66.6, -109.2],
];
export const entry = { x: -56.2, z: -102, from: -58.6, to: -53.4 } as const;
// Who is always there: a van, and those who work in the house.
export const staying: readonly Spot[] = [westBay(5), westBay(1), northBay(0), northBay(1)];
