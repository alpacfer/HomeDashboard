// Where a camera can stand still. To add a view, add a line. The six coordinates are
// the eye and what it looks at, in x, z, height order; the heights are above the
// ground. Keep the action above the board.
import type { Framing } from './framing';

export const viewpoints: [number, number, number, number, number, number, Framing['overlay']?][] = [
  [-10, -22.4, 10.6, 3, 1, 0.1, 'cam2'], // market security camera
  [-7.52, -17, 0.74, 2, 2, 1.15], // kerb
  [-7.3, -36, 11.6, 4, -15, 0.3], // apartment balcony
  [-41.4, -63.4, 9, -24, -80, 0, 'cam1'], // on the back of the block, over the car park
  [19, 2.7, 2.4, 1, 0, 0.9], // bridge railing
  [2.4, -13.5, 1.9, -13, -24, 3], // across from the market
  [39.4, 23, 34, 40.4, 24, 0], // directly over the east crossing
  [19.5, -88.6, 5, 19, -50, -5], // down into the motorway
  [-8.2, -46, 1.68, -1.5, -31, 1.1], // shop doorway
  [34.5, 12, 4.7, 47, 30, 1.15],
  [19, -90.3, 2.6, 43, -97, 1.2], // north bridge
  [-7.9, 83.4, 2.7, -11.2, 94, 1.5], // pizzeria terrace
  [2.4, 36, 1.6, -3, 14, 1.25],
  [-12, -32, 23, 19, 9, 0], // rooftop
  [3, -72, 5.3, -22, -73, 0.4], // the car park from across the road
  [60, 50, 3.5, 69, 68, 1.3], // forecourt
  [29, -70, 15, 40, -96, 0],
  [-7.6, 53, 1.45, 0, 33, 1], // cycle track
];

// The same out on the way to the Lidl, for when somebody the camera is with is near there.
export const outskirts: typeof viewpoints = [
  [-806, -650, 2, -833, -641, 3], // the doors of the Lidl
  [-822, -622, 1.6, -833, -636, 1.5], // from among the parked cars
  [-789, -622, 13, -826, -634, 1, 'cam1'], // over the car park
  [-783, -683, 7, -822, -650, 3], // the crossing, with the Lidl behind it
  [-819, -690, 2.6, -805, -687, 1.4], // the stop, from across the road
  [-744, -669, 7.6, -706, -700, 0.5, 'cam2'], // the crossing at the station
  [-703, -652, 3, -690, -670, 1.2], // the stop at the station
  [-720, -680.2, 1.7, -745, -664, 1.3], // past the bicycles to the door of the station
  [-781.6, -588.6, 1.9, -804, -618, 1.5], // from a bench under the trees, over Vangedevej
  [-813.4, -653, 1.8, -834, -662, 1.4], // the tables of the pizzeria
  [-802.8, -588, 1.8, -806, -630, 1.6], // along the hornbeams in front of the Lidl
  [-759.6, -574, 3.4, -766, -626, 0.5, 'cam1'], // over the car park of the station
  [-664, -634, 3, -652, -612, 1.2], // down the avenue
  [-622, -500, 16, -606, -540, 0],
  [-486, -324, 2.4, -501, -322, 1.3], // Kærvangen, from a front garden
  [-540, -338, 14, -520, -372, 0],
  [-402, -168, 4, -390, -158, 1.2], // Ellemosevej, down the hill
  [-392, -148, 7.6, -350, -140, 0.5],
  [-252, -90, 7.4, -215, -80, 0.5], // back towards the square
];
