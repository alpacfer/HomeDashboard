// The outline of every body, seen from the side: metres ahead of the middle of the
// car, and above the road. The lengths, heights and axles they have to fit are
// those of lib/street/chassis/makes.ts, and tests/street-model-cars.test.mjs checks
// that they do.
//
// The silhouette is what tells one car from another across the street, so a new
// body begins here. Most styles have a second one, so that two of a kind differ.

import type { Style } from '@/lib/street/chassis';
import type { Outline } from './panel';

export type Body = {
  // The upper edge of the sides, from the tail: the boot, then the cabin from the
  // foot of the rear window over the roof to that of the windscreen, then the
  // bonnet. Without a boot the cabin begins at the tail, as on a hatchback.
  boot?: Outline;
  cabin: Outline;
  bonnet: Outline;
  // The driver's door, from its rear edge to its hinges.
  door: [from: number, hinge: number];
  // Where there is glass in the sides, and the posts between the panes.
  glass: [from: number, to: number];
  posts?: number[];
  // How low the sides reach, how far their upper edge is in, how much the
  // cabin narrows for every metre it is high, and how much the ends do: from the
  // second point of the boot, and from the last but one of the bonnet, which must
  // lie clear of the wheels.
  floor?: number;
  tuck?: number;
  lean?: number;
  round?: number;
  // The lamps on the front and on the back: from, to, and how wide.
  front: Lamp;
  rear: Lamp;
  // Black plastic round the wheels and along the bottom, and arches with corners.
  clad?: boolean;
  square?: boolean;
  // Two doors at the back with a window each, and large mirrors.
  doors?: boolean;
};
type Lamp = [low: number, high: number, width: number];

const saloonBonnet: Outline = [[1.95, 0.83], [2.21, 0.74]], boxyBonnet: Outline = [[2.14, 0.87], [2.21, 0.8]];
const estate: Body = {
  cabin: [[-2.21, 0.97], [-1.87, 1.4], [-1.4, 1.5], [0.15, 1.46], [1, 0.95]], bonnet: saloonBonnet,
  door: [-0.38, 0.84], glass: [-2, 0.95], posts: [-0.38, -1.3], front: [0.58, 0.72, 0.44], rear: [0.62, 0.96, 0.26],
};
export const bodies = {
  city: {
    cabin: [[-1.69, 0.95], [-1.47, 1.38], [-1, 1.5], [0.2, 1.47], [0.98, 0.97]], bonnet: [[1.58, 0.81], [1.68, 0.74]],
    door: [-0.42, 0.74], glass: [-1.24, 0.95], posts: [-0.42], front: [0.53, 0.72, 0.36], rear: [0.64, 0.94, 0.2],
  },
  // A small box on wheels, with a window for the luggage as well.
  cube: {
    cabin: [[-1.7, 1], [-1.64, 1.45], [-1.45, 1.5], [0.42, 1.49], [0.86, 1]], bonnet: [[1.58, 0.88], [1.69, 0.8]],
    door: [-0.42, 0.72], glass: [-1.7, 0.95], posts: [-0.42, -1.08], lean: 0.16, round: 0.05,
    front: [0.6, 0.78, 0.26], rear: [0.54, 0.9, 0.16],
  },
  hatch: {
    cabin: [[-1.96, 0.93], [-1.42, 1.37], [-0.8, 1.46], [0.2, 1.43], [1.06, 0.94]], bonnet: [[1.74, 0.81], [1.97, 0.73]],
    door: [-0.4, 0.8], glass: [-1.45, 1], posts: [-0.4], front: [0.56, 0.71, 0.42], rear: [0.66, 0.9, 0.34],
  },
  // From the years of the ruler.
  boxy: {
    cabin: [[-1.97, 0.92], [-1.68, 1.4], [-1.45, 1.46], [0.15, 1.45], [0.86, 0.93]], bonnet: [[1.88, 0.83], [1.96, 0.78]],
    door: [-0.4, 0.76], glass: [-1.4, 0.95], posts: [-0.4], lean: 0.2, round: 0.05,
    front: [0.58, 0.76, 0.3], rear: [0.6, 0.86, 0.32],
  },
  saloon: {
    boot: [[-2.21, 0.94], [-2.12, 0.99]], cabin: [[-1.52, 1], [-0.84, 1.38], [-0.35, 1.45], [0.15, 1.43], [1, 0.95]],
    bonnet: saloonBonnet, door: [-0.38, 0.84], glass: [-1.22, 0.95], posts: [-0.38],
    front: [0.58, 0.72, 0.46], rear: [0.68, 0.88, 0.48],
  },
  // Three boxes, and each of them is one.
  executive: {
    boot: [[-2.21, 0.95], [-2.05, 0.97]], cabin: [[-1.26, 0.97], [-0.98, 1.4], [-0.75, 1.45], [0.1, 1.44], [0.78, 0.95]],
    bonnet: boxyBonnet, door: [-0.36, 0.72], glass: [-1.2, 0.95], posts: [-0.36], lean: 0.2, round: 0.05,
    front: [0.6, 0.78, 0.34], rear: [0.64, 0.88, 0.5],
  },
  estate,
  police: { ...estate },
  wagon: {
    cabin: [[-2.21, 0.96], [-2.08, 1.44], [-1.8, 1.5], [0.1, 1.48], [0.78, 0.95]], bonnet: boxyBonnet,
    door: [-0.36, 0.72], glass: [-2.1, 0.95], posts: [-0.36, -1.26], lean: 0.18, round: 0.05,
    front: [0.6, 0.78, 0.34], rear: [0.6, 1.02, 0.18],
  },
  crossover: {
    boot: [[-2.03, 0.98]], cabin: [[-1.95, 1.1], [-1.48, 1.5], [-0.8, 1.6], [0.2, 1.57], [0.98, 1.06]],
    bonnet: [[1.78, 0.95], [2.04, 0.86]], door: [-0.4, 0.8], glass: [-1.45, 0.95], posts: [-0.4], floor: 0.27, clad: true,
    front: [0.73, 0.84, 0.44], rear: [0.76, 0.96, 0.4],
  },
  suv: {
    cabin: [[-2.23, 1.12], [-2, 1.62], [-1.6, 1.73], [0.2, 1.7], [0.96, 1.15]], bonnet: [[2.04, 1.06], [2.24, 0.98]],
    door: [-0.4, 0.82], glass: [-1.98, 0.95], posts: [-0.4, -1.36], floor: 0.3, clad: true,
    front: [0.78, 0.96, 0.42], rear: [0.84, 1.12, 0.3],
  },
  // Made for mud: straight up, straight along, and the spare wheel on the door.
  offroad: {
    cabin: [[-2.06, 1.14], [-2.02, 1.68], [-1.88, 1.73], [0.38, 1.72], [0.66, 1.14]], bonnet: [[2.06, 1.11], [2.16, 1.1]],
    door: [-0.4, 0.62], glass: [-2, 0.95], posts: [-0.4, -1.28], floor: 0.36, tuck: 0.02, lean: 0.1, round: 0.02,
    clad: true, square: true, front: [0.8, 1, 0.26], rear: [0.7, 0.98, 0.14],
  },
  coupe: {
    boot: [[-2.07, 0.87]], cabin: [[-1.78, 0.9], [-0.78, 1.18], [-0.25, 1.28], [0, 1.27], [0.9, 0.87]],
    bonnet: [[1.74, 0.77], [2.07, 0.65]], door: [-0.52, 0.72], glass: [-1.15, 0.85], lean: 0.42, tuck: 0.09, floor: 0.17,
    round: 0.14, front: [0.53, 0.63, 0.42], rear: [0.68, 0.78, 0.6],
  },
  // Bonnet and windscreen are one slope.
  carrier: {
    cabin: [[-2.16, 1.02], [-1.96, 1.56], [-1.5, 1.68], [0.3, 1.64], [0.68, 1.55], [1.6, 1.02]], bonnet: [[2, 0.88], [2.17, 0.8]],
    door: [-0.4, 0.9], glass: [-1.96, 1.52], posts: [-0.4, -1.3, 0.9], front: [0.57, 0.78, 0.32], rear: [0.76, 1.24, 0.2],
  },
  // One bow from end to end.
  electric: {
    boot: [[-2.26, 0.97]], cabin: [[-1.98, 1.02], [-1.2, 1.3], [-0.35, 1.44], [0.25, 1.41], [1.32, 0.94]],
    bonnet: [[1.92, 0.79], [2.26, 0.66]], door: [-0.42, 0.88], glass: [-1.55, 1.2], posts: [-0.42], round: 0.16, floor: 0.2,
    front: [0.55, 0.64, 0.42], rear: [0.82, 0.9, 0.84],
  },
  // Upright, narrow, and with a corner on every wing.
  classic: {
    boot: [[-2, 0.84], [-1.95, 0.89]], cabin: [[-1.12, 0.9], [-0.92, 1.35], [-0.65, 1.42], [0.2, 1.41], [0.56, 0.9]],
    bonnet: [[1.72, 0.87], [2, 0.82]], door: [-0.34, 0.6], glass: [-1.1, 0.95], posts: [-0.34], lean: 0.2, tuck: 0.03,
    round: 0.05, front: [0.58, 0.78, 0.22], rear: [0.52, 0.82, 0.12],
  },
  // Only the hull between the wings: see ./beetle.
  beetle: {
    boot: [[-1.84, 0.56], [-1.64, 0.84]], cabin: [[-1.38, 1.02], [-0.86, 1.37], [-0.3, 1.5], [0.2, 1.46], [0.62, 1]],
    bonnet: [[1.16, 0.92], [1.56, 0.76], [1.78, 0.52]], door: [-0.42, 0.56], glass: [-1.1, 0.58], posts: [-0.42], floor: 0.3,
    tuck: 0.208, lean: 0.24, round: 0.16, front: [0.55, 0.78, 0.23], rear: [0.48, 0.68, 0.15],
  },
  van: {
    cabin: [[-2.41, 1.1], [-2.39, 1.92], [-2.15, 2], [0.72, 1.98], [0.96, 1.9], [1.7, 1.14]],
    bonnet: [[2.24, 0.99], [2.41, 0.9]], door: [0.12, 1.16], glass: [0.2, 1.6], lean: 0.1, round: 0.04, doors: true,
    front: [0.64, 0.87, 0.3], rear: [0.56, 1.06, 0.13],
  },
  // With seats for a whole shift, and a window for each of them.
  patrol: {
    cabin: [[-2.55, 1.12], [-2.53, 2.08], [-2.28, 2.17], [0.98, 2.16], [1.24, 2.07], [1.94, 1.18]],
    bonnet: [[2.36, 1.04], [2.56, 0.94]], door: [0.2, 1.26], glass: [-2.4, 1.84], posts: [0.2, -0.76, -1.62], lean: 0.09, round: 0.04,
    doors: true, front: [0.66, 0.9, 0.32], rear: [0.56, 1.1, 0.13],
  },
  // As long as an ambulance with a box, and all of one piece.
  medic: {
    cabin: [[-3.07, 1.26], [-3.05, 2.54], [-2.78, 2.66], [1.4, 2.64], [1.68, 2.5], [2.48, 1.3]],
    bonnet: [[2.84, 1.14], [3.08, 1.02]], door: [0.62, 1.68], glass: [0.68, 2.36], posts: [1.72], lean: 0.08, round: 0.05, floor: 0.32,
    doors: true, front: [0.7, 0.96, 0.36], rear: [0.62, 1.24, 0.14],
  },
  // The bed behind the cab is open: see ./bed.
  pickup: {
    boot: [[-2.5, 1.06], [-2.3, 1.06]], cabin: [[-0.74, 1.08], [-0.66, 1.7], [-0.42, 1.8], [0.52, 1.79], [1.18, 1.12]],
    bonnet: [[2.28, 1.06], [2.49, 1]], door: [0.08, 1.06], glass: [-0.72, 1.1], posts: [0.08], floor: 0.36, clad: true,
    lean: 0.18, round: 0.04, front: [0.78, 0.97, 0.34], rear: [0.62, 1, 0.16],
  },
} satisfies Record<string, Body>;
export type BodyName = keyof typeof bodies;
// Those that are a cab with something behind it: see ../trucks.
export type Special = Extract<Style, 'lorry' | 'freight' | 'ambulance' | 'tow' | 'crane'>;
