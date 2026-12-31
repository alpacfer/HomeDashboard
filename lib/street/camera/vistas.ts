// The most beautiful places to look from. Each is one picture that somebody has composed:
// something near, something far, and the middle of it where people really go by. The camera
// comes there, stays, and makes one slow move that shows how deep the picture is. It looks
// the same way all the time: whoever comes past is what there is to see, not the camera.
//
// They were found with `npm run street:views -- <place>`, which tries thousands of places and
// draws those that nearly always have somebody in them; which of them are here was decided by
// eye. To add one: take the numbers off its list, and look at it with
// `npm run street:views -- --vistas <place>`. What the camera finds by itself is in ./finder.
import { land } from '@/lib/street/land';
import { inFront } from '@/lib/street/town/forecourt';
import { clamp, frame, look, mix, part, type Offer, type Place, type Rig } from './stage';

// The six numbers are the eye and what it looks at, in x, z, height order; heights are above
// the ground. Then the move, and how many metres of it.
export type Move = 'in' | 'out' | 'left' | 'right' | 'up' | 'down';
type Row = readonly [x: number, z: number, height: number, tx: number, tz: number, ty: number, move: Move, metres: number];
const court = (u: number, v: number, high: number, tu: number, tv: number, ty: number, move: Move, metres: number): Row => {
  const at = inFront(u, v), to = inFront(tu, tv);
  return [at.x, at.z, high, to.x, to.z, ty, move, metres];
};

const views: Record<string, readonly Row[]> = {
  crossing: [
    [-12.3, 16.3, 1.6, -10.5, -15.2, 1.6, 'in', 2.5], // from the garden on the corner
    [6.1, -31.5, 2.2, -10.9, -11.9, 1.6, 'up', 1.6], // over the hedge to the lights
    [4.3, -44.9, 2.4, -6, -26.3, 1.5, 'in', 4], // along the shops, with the motorway on the left
    [14.7, -11.3, 2.4, -16.3, -18.6, 1.6, 'up', 1.8], // off the bridge, into the sun
    [-4.6, 14.3, 4, -19.5, -19.3, 1, 'in', 3], // the whole corner, and the bicycles on the blue
    [-0.8, -14.3, 4.9, -13.6, -16.3, 1.2, 'up', 1.2], // down the row of shops
    [-30.3, -17, 2.8, -38.9, -27.9, 1.4, 'left', 2.5], // whoever waits for the bus
    [-14.4, -11.1, 5.1, -37.6, -28.6, 1, 'in', 3], // the avenue, up into the sun
    [-39.1, -27.1, 4.1, -12.9, -15.5, 1, 'in', 3], // over their heads to the crossing
    [-50.3, -23.7, 6.8, -27, -26.2, 1.2, 'right', 3], // the balconies
    [1.6, -38.5, 7.9, -11.2, -23.4, 0.8, 'left', 3.5],
    [-19, 9.9, 11.5, -32.3, -26, 0.8, 'in', 4], // past the corner of a roof
    [-40, -18, 8.4, -17.6, -21.4, 0.8, 'in', 4],
    [0.1, 17.9, 9, -10.5, -6.2, 0.6, 'in', 4], // the blue across everything
    [0.5, -2.9, 8.6, -28.4, -24.8, 0.6, 'in', 4],
  ],
  pizzeria: [
    [-2.6, 109.8, 2.6, -9, 70.4, 1.5, 'in', 4], // the row of houses, and the city behind it
    [-12.9, 64.5, 5.9, -6.4, 48.6, 0.8, 'up', 1.4], // through a tree to the crossing
    [2.3, 98.8, 3.7, -10.2, 80.3, 1.2, 'in', 4], // the pizzeria from across the road
    [-7.1, 98.6, 3.8, -11, 82.1, 1, 'in', 2.6], // under the sign, over the tables
    [-8.8, 109, 5.2, -0.4, 80.4, 1, 'in', 4], // the tables, and the motorway below
    [-1.5, 105.1, 8.6, -10.5, 79.6, 0.8, 'in', 5],
    [5.8, 76.9, 10.6, -8, 55.7, 0.6, 'left', 4], // the stop, and everything up to the crossing
    [22.1, 76.6, 9.4, -6.3, 59.1, 0.6, 'left', 4],
  ],
  'car park': [
    [5.3, -67.2, 2, -9.6, -40.3, 1.5, 'in', 4], // along the hedge to the shops
    [-6.6, -67.2, 3.8, -7.1, -47.9, 1.2, 'in', 3], // down the pavement in front of them
    [-2.3, -55.7, 5.2, -4.4, -46.9, 0.4, 'up', 1.4],
    [14.2, -68.8, 6.5, -8.1, -50.9, 1, 'right', 3], // the block over the motorway
    [-0.9, -90.1, 4.2, -8.5, -49.8, 1.2, 'in', 4], // the trees at the car park
    [13.3, -78.4, 6.6, -3.1, -50.4, 1, 'in', 4],
    [8, -48.3, 8.4, -7.1, -38.3, 1, 'left', 3.5],
    [-4.1, -71.9, 9.3, -2.4, -53.7, 0.4, 'in', 4], // past the roofs, with the signs on the left
    [14.9, -64.7, 13.3, -10.4, -42.5, 0.6, 'in', 5],
    [4.7, -82.2, 9.3, -10.2, -62.4, 0.6, 'right', 4],
  ],
  motorway: [
    [4.4, -91.8, 1.9, -4.7, -69.4, 1.5, 'in', 1.2], // over the railing of the north bridge
    [2.7, -118.7, 2.4, -10.2, -92.5, 1.6, 'in', 3], // between the lights
    [-2.5, -86.8, 5.3, -9.3, -75, 0.8, 'in', 3],
    [19.8, -98.5, 3.1, -3.7, -79.7, 1.3, 'left', 3], // the crossing at the bridge, into the sun
    [11.1, -91.8, 4.8, -0.7, -78.4, 0.8, 'up', 1.5],
    [-0.8, -100, 4.2, -4.4, -75.1, 1, 'in', 4],
    [34.7, -71, 17.3, 1, -59.3, 0, 'left', 5], // across all of its lanes
    [35.4, -73.6, 8.6, -3.3, -66.4, 0, 'right', 5],
    [-1, -94.7, 9.7, -0.4, -64.8, 0, 'in', 5], // both roads at once, one below the other
  ],
  'filling station': [
    [48.5, 65.3, 2.8, 40.6, 49.5, 1.4, 'in', 3], // beside whoever waits at the light
    [60, 53.3, 1.5, 43.1, 30.7, 1.5, 'left', 2.5],
    [40, 78.1, 4.2, 44.7, 64.4, 1.2, 'in', 4], // out from behind the trees
    [49.7, 46, 2.9, 58.2, 23.7, 1.2, 'left', 2.5], // across to the pumps
    [50.5, 60, 6.6, 49, 24.9, 0.8, 'in', 4],
    [79.6, 42.3, 7.3, 59.2, 29.5, 0.6, 'right', 4],
    [90.9, 47.1, 8.1, 57.4, 35.6, 0.6, 'in', 5],
    [68.8, 46.8, 8, 58.2, 25.2, 0.6, 'left', 4],
    [38.5, 57.2, 7.2, 57.6, 27.3, 0.6, 'right', 3.5], // over the cars to the red roof
    [40.3, 64.5, 9.4, 46.3, 36.9, 0.4, 'in', 4],
  ],
  Ellemosevej: [
    [-336.4, -140.2, 1.6, -364, -154.1, 1.6, 'in', 2.5], // a gate, a hedge and the sun
    [-268.1, -97.3, 2.4, -282.3, -103.2, 1.5, 'in', 5], // up the hill to the zebra
    [-245.1, -88.6, 2.6, -257.6, -100.2, 1.4, 'in', 4],
    [-335.8, -127.8, 7, -307.6, -121.1, 0.6, 'in', 5], // down it, with all the gardens
    [-303.9, -95.2, 2.8, -320.3, -125.4, 1.4, 'up', 1.5], // over somebody's hedge
    [-326.5, -113.2, 3.7, -350.6, -133.8, 1.2, 'in', 3],
    [-374.5, -167.2, 3.4, -367.7, -155.3, 1, 'in', 2.5], // out from under a tree
    [-324.1, -112, 5, -288.2, -109, 0.8, 'in', 4],
    [-382, -138.7, 7.6, -347.7, -136.7, 0.5, 'in', 4], // over a gable
    [-303.4, -102.9, 7.7, -319.3, -112.2, 0.4, 'in', 4],
    [-322.4, -146.2, 10, -349.8, -139.1, 0.4, 'left', 4],
    [-337.8, -125.4, 7.5, -357.4, -140.4, 0.4, 'in', 5],
  ],
  Kærvangen: [
    [-452.2, -244.8, 2.3, -481.5, -270.9, 1.5, 'in', 4], // the white houses, and the zebra
    [-504.5, -294.7, 2.4, -489.2, -276.3, 1.4, 'in', 3], // past a red door
    [-553.3, -393.6, 2.3, -545.7, -382.1, 1.3, 'in', 3],
    [-475, -242.2, 2.8, -475.3, -279.8, 1.3, 'up', 1.4],
    [-484.1, -306.2, 5.7, -473.8, -280.8, 0.6, 'left', 3],
    [-515.4, -356, 3.6, -499.5, -332.8, 1.2, 'in', 4], // beside a tall fir
    [-496.9, -325.1, 7.3, -513.9, -342.6, 0.4, 'in', 5],
    [-544.9, -366.4, 9.1, -549.4, -402.5, 0.4, 'left', 4], // past a red roof
    [-470.4, -296.7, 10.8, -480.6, -267.5, 0.4, 'left', 4],
    [-506.5, -295.8, 10, -472.7, -277.1, 0.4, 'in', 5],
  ],
  'Vangede avenue': [
    [-623.5, -541.7, 1.6, -630.4, -558.4, 1.5, 'in', 4],
    [-599.5, -522.8, 2, -586.4, -496.2, 1.5, 'in', 3], // round the corner of a hedge
    [-632.8, -577.3, 5.1, -646.3, -605.7, 0.8, 'in', 4],
    [-656.4, -582.5, 5.9, -657.6, -604.5, 0.8, 'in', 2.5], // over a dark roof
    [-615.3, -554.3, 7, -628.7, -569.3, 0.5, 'in', 5],
    [-640.1, -554.7, 4.3, -648, -577.4, 1, 'in', 3], // a white house on the left
    [-661.8, -598.3, 5.9, -653.2, -622.6, 0.8, 'right', 3],
    [-638.9, -546.6, 7.5, -639.5, -585.9, 0.6, 'in', 4],
    [-618.4, -603.9, 8.8, -647.6, -607.3, 0.6, 'left', 4], // over the little gardens
    [-641.9, -591.7, 11.6, -656.5, -621.4, 0.4, 'in', 6], // towards the station
    [-636.9, -570.2, 10.3, -644.9, -597.9, 0.4, 'in', 6],
  ],
  station: [
    [-698.7, -703.6, 2.3, -690.1, -692.3, 1.6, 'in', 3],
    [-775.3, -681, 2.5, -794.7, -646.5, 1.5, 'in', 3], // to the Lidl, beside the light
    [-778.9, -624.7, 2.9, -791.2, -664.4, 1.3, 'up', 1.8],
    [-670, -649.3, 5.7, -691.7, -679.7, 0.8, 'in', 5], // down to the crossing
    [-728.3, -687, 3.7, -688, -688.5, 1, 'in', 3], // with whoever comes on a bicycle
    [-690.2, -656.4, 3.3, -691.3, -694.4, 1.2, 'in', 4], // past the stop
    [-675.6, -676.7, 7.8, -691.7, -691.2, 0.6, 'in', 4],
    [-691, -719.6, 8.4, -690.8, -693.5, 0.6, 'right', 4], // past a red gable
    [-693.6, -719.5, 13.3, -701.3, -684.4, 0.4, 'in', 5], // all of the crossing
    [-773.6, -682.6, 14.7, -792.8, -659.9, 0.4, 'in', 5], // both crossings and the shop
    court(35, -5.9, 1.9, 6, -1.6, 1.3, 'in', 4), // past the bicycles to the door of the station
    [-772, -589.4, 4.6, -752, -632, 1, 'up', 2.5], // over the hedge and the parked cars
    [-697, -611, 8, -732, -648, -1, 'in', 5], // the platform from the edge of the cutting
  ],
  Lidl: [
    [-765.5, -666.2, 1.6, -786.1, -641.9, 1.6, 'in', 3],
    [-835, -624.6, 1.7, -823.6, -655.1, 1.5, 'left', 1.8], // along the front of the shop
    [-789.1, -623, 2.7, -786.1, -640.3, 1.3, 'in', 3], // to the zebra
    [-840.1, -623.1, 6.7, -813.6, -650.2, 0.8, 'in', 3], // beside the sign
    [-798.6, -695.9, 6.7, -784.7, -672.4, 0.6, 'up', 1.5], // through the pines
    [-831.9, -615, 3.1, -831.6, -639.1, 1.8, 'in', 5], // up to the doors
    [-764.6, -656, 3.3, -804.5, -661.9, 1.4, 'in', 3],
    [-842.9, -650.4, 9.5, -808.9, -660.5, 0.5, 'in', 4], // over the bicycles
    [-824.9, -665.4, 7.9, -802, -663.3, 0.5, 'right', 4],
    [-809.2, -682.1, 10.4, -798, -663.2, 0.4, 'left', 4],
    [-798.3, -690.9, 10.4, -806.2, -661.6, 0.4, 'in', 5],
    [-812.8, -688, 19.2, -811.2, -650.4, 0.2, 'in', 6], // everything there is
  ],
};

export type View = [x: number, z: number, height: number, tx: number, tz: number, ty: number];
export type Vista = { name: string; place: string; from: View; to: View };
export const vistas: readonly Vista[] = Object.entries(views).flatMap(([place, rows]) => rows.map(([x, z, h, tx, tz, ty, move, by], i) => {
  return { name: place + ' ' + (i + 1), place, from: [x, z, h, tx, tz, ty] as View, to: moved([x, z, h, tx, tz, ty], move, by) };
}));
// Where such a move ends. To the side it takes most of what it looks at along: what is near goes
// by, and it hardly turns.
export function moved([x, z, h, tx, tz, ty]: View, move: Move, by: number): View {
  const far = Math.hypot(tx - x, tz - z), ax = (tx - x) / far, az = (tz - z) / far, on = move === 'in' ? by : move === 'out' ? -by : 0, aside = move === 'right' ? by : move === 'left' ? -by : 0;
  const up = move === 'up' ? by : move === 'down' ? -by : 0, dx = ax * on - az * aside, dz = az * on + ax * aside;
  return [x + dx, z + dz, h + up, tx + 0.7 * dx, tz + 0.7 * dz, ty];
}

const real = ([x, z, h, tx, tz, ty]: View): [eye: Place, aim: Place] => [{ x, z, y: land(x, z) + h }, { x: tx, z: tz, y: land(tx, tz) + ty }];
const between = (a: Place, b: Place, u: number): Place => ({ x: mix(a.x, b.x, u), z: mix(a.z, b.z, u), y: mix(a.y, b.y, u) });
// How long one looks, in seconds, at least and how much longer.
const LASTS = [24, 10] as const;

export function vista({ name, from, to, tele }: Pick<Vista, 'name' | 'from' | 'to'> & { tele?: number }, salt: number): Rig {
  const turned = part(salt, 9) < 0.35, length = LASTS[0] + LASTS[1] * part(salt, 10), [first, last] = turned ? [real(to), real(from)] : [real(from), real(to)];
  return {
    name: 'vista', family: 'tripod', length, patient: true, view: () => name,
    at({ space }, age) {
      // It is on its way when it arrives, and never quite stops.
      const u = clamp(age / (length + 2)), eye = between(first[0], last[0], u);
      if (!space.free(eye.x, eye.z, eye.y, 0.45)) return;
      return frame(look(eye, between(first[1], last[1], u), tele));
    },
  };
}
// How much there is to see in one that nobody is in. Whoever is there comes on top of that: ./compose.
export const HEAT = 24;
export const vistaOffers: readonly Offer[] = vistas.map((one) => ({
  rig: 'vista', family: 'tripod', about: 'vista:' + one.name, heat: HEAT, where: { x: one.from[0], z: one.from[1] }, make: (salt) => vista(one, salt),
}));
