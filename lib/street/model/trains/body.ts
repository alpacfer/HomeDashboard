// A car of the S-train, litra SA: ten metres of red with a black band along the windows,
// and white doors in its middle. Its sides swell a little and lean in towards the roof.
//
// There are three of each. One has holes for its windows, and a floor and seats behind them
// (./cabin): that is for a camera right beside it. One has panes that shine. And one is a
// dozen faces, for far away. +x is the way it goes, and the platform is always on its left,
// where -z is. Heights count from the top of the rails.
import { Model, solid, type Point } from '@/lib/street/render';
import { dark, PI, reflection } from '../materials';
import { glint, shaded, steel } from '../cars/panel';
import { nose } from './nose';
import { BAND, DOOR, DOORS, FLOOR, HALF, PEEP, RED, RINGS, ROOF, SKIRT, type Detail, type End } from './shape';

const [SKIRTS, STEP, SILL, HEAD, EAVES, TOP] = RINGS.map(([, y]) => y);
const wide = (y: number) => {
  for (let i = 1; i < RINGS.length; i++) if (y <= RINGS[i][1]) {
    const [a, b] = [RINGS[i - 1], RINGS[i]];
    return a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
  }
  return RINGS[RINGS.length - 1][0];
};
// Where the passengers' windows are on either side of its door: a front car has its driver
// where the others have the last of them.
const panesOf = (end: number) => (end ? [[1.3, 3.3]] : [[1.3, 2.95], [3.1, 4.75]]);

// A piece of a side between two heights, a little further out if need be.
export function side(m: Model, hand: number, a: number, b: number, low: number, high: number, colour: number, gain = 1, out = 0, stuff = solid) {
  m.face([[a, high, hand * (wide(high) + out)], [b, high, hand * (wide(high) + out)], [b, low, hand * (wide(low) + out)], [a, low, hand * (wide(low) + out)]], colour, stuff, gain);
}
export function body(m: Model, end: End, detail: Detail, night: boolean) {
  // How far it reaches either way before the nose begins.
  const from = end < 0 ? -4.05 : -HALF, to = end > 0 ? 4.05 : HALF, pane = night ? 0x1cdbb92 : 0x55677a;
  for (const hand of [-1, 1]) {
    // The sky lights the one side a little more.
    const gain = hand > 0 ? 0.92 : 1;
    if (detail === 'far') {
      side(m, hand, from, to, SKIRTS, SILL, RED, gain * 0.94);
      side(m, hand, from, to, SILL, HEAD, night ? 0x1a3946f : BAND, gain);
      side(m, hand, from, to, HEAD, TOP, RED, gain * 1.05);
      side(m, hand, -DOORS, DOORS, STEP, HEAD, DOOR, gain, 0.03);
      continue;
    }
    side(m, hand, from, to, SKIRTS, STEP, SKIRT, gain);
    for (const [a, b] of [[from, -DOORS], [DOORS, to]]) side(m, hand, a, b, STEP, SILL, RED, gain * 0.97);
    side(m, hand, from, to, HEAD, EAVES, RED, gain * 1.06);
    side(m, hand, from, to, EAVES, TOP, ROOF, gain * 1.02);
    for (const half of [-1, 1] as const) {
      const last = half > 0 ? to : -from, panes = panesOf(end === half ? 1 : 0);
      const at = (a: number, b: number) => (half > 0 ? [a, b] : [-b, -a]) as [number, number];
      if (detail === 'close') {
        // Only what is between the windows.
        const posts = [DOORS, ...panes.flat(), last];
        for (let i = 0; i < posts.length; i += 2) side(m, hand, ...at(posts[i], posts[i + 1]), SILL, HEAD, BAND, gain);
        continue;
      }
      side(m, hand, ...at(DOORS, last), SILL, HEAD, BAND, gain);
      for (const [a, b] of panes) side(m, hand, ...at(a, b), SILL + 0.1, HEAD - 0.1, pane, gain, 0.012, night ? solid : reflection);
      silhouettes(m, hand, at(panes[0][0], panes[panes.length - 1][1]), night, hand * half + end);
    }
    // The doors on the side that has no platform stay shut. The others are parts of their own.
    if (hand > 0) for (const half of [-1, 1]) {
      const [a, b] = half < 0 ? [-DOORS, -0.015] : [0.015, DOORS];
      if (detail === 'close') {
        // One sees through these too.
        const [c, d] = half < 0 ? [-PEEP.to, -PEEP.from] : [PEEP.from, PEEP.to];
        side(m, hand, a, b, STEP, PEEP.low, DOOR, gain, 0.02);
        side(m, hand, a, b, PEEP.high, HEAD, DOOR, gain, 0.02);
        side(m, hand, a, c, PEEP.low, PEEP.high, DOOR, gain, 0.02);
        side(m, hand, d, b, PEEP.low, PEEP.high, DOOR, gain, 0.02);
        continue;
      }
      side(m, hand, a, b, STEP, HEAD, DOOR, gain, 0.02);
      side(m, hand, a + 0.2, b - 0.2, SILL - 0.1, HEAD - 0.2, pane, gain, 0.035, night ? solid : reflection);
    }
    else {
      side(m, hand, -DOORS, DOORS, HEAD - 0.02, HEAD + 0.07, dark, 1, 0.05);
      if (detail === 'near') behindTheDoor(m);
    }
  }
  m.face([[from, TOP, -RINGS[5][0]], [to, TOP, -RINGS[5][0]], [to, TOP, RINGS[5][0]], [from, TOP, RINGS[5][0]]], ROOF, solid, 1.08);
  if (end) nose(m, end, detail, night);
  // Between two cars.
  for (const x of [end < 0 ? NaN : from, end > 0 ? NaN : to]) if (x === x) {
    const n = Math.sign(x);
    if (detail === 'close') bellows(m, x, n);
    else m.face([[x, TOP, -1], [x, TOP, 1], [x, EAVES, 1.44], [x, SILL, 1.72], [x, SKIRTS, 1.58], [x, SKIRTS, -1.58], [x, SILL, -1.72], [x, EAVES, -1.44]], shaded(BAND, 0.8));
  }
  if (detail === 'far') return;
  // What keeps it cool, on the roof.
  m.box(-2.6, TOP, -0.75, 5.2, 0.22, 1.5, 0x9a9ea2);
  m.face([[from + 0.1, 0.55, -1.1], [to - 0.1, 0.55, -1.1], [to - 0.1, 0.12, -1.1], [from + 0.1, 0.12, -1.1]], 0x24252b);
  m.face([[from + 0.1, 0.55, 1.1], [to - 0.1, 0.55, 1.1], [to - 0.1, 0.12, 1.1], [from + 0.1, 0.12, 1.1]], 0x24252b);
  if (detail !== 'close') return;
  // The axle at its back, which the next car shares.
  for (const hand of [-1, 1]) wheel(m, end < 0 ? -3.6 : -HALF - 0.1, hand * 1.14);
  if (end > 0) for (const hand of [-1, 1]) wheel(m, 3.9, hand * 1.14);
}
// From across the platform an open door shows no more of the inside than this.
function behindTheDoor(m: Model) {
  m.face([[-1.4, FLOOR, -1.72], [1.4, FLOOR, -1.72], [1.4, FLOOR, 1.5], [-1.4, FLOOR, 1.5]], 0x1757a80, solid, 0.8);
  m.face([[-1.6, HEAD, 1.5], [1.6, HEAD, 1.5], [1.6, FLOOR, 1.5], [-1.6, FLOOR, 1.5]], 0x1aaa79c, solid, 0.7);
}
function wheel(m: Model, x: number, z: number) {
  m.face(Array.from({ length: 8 }, (_, i): Point => [x + 0.43 * Math.cos((i * PI) / 4), 0.43 + 0.43 * Math.sin((i * PI) / 4), z]), steel, solid, 0.8);
}
// The end of a car with the way through to the next one, and the folds round that.
function bellows(m: Model, x: number, n: number) {
  for (const hand of [-1, 1]) {
    m.face([[x, HEAD + 0.2, hand * 0.66], [x, HEAD + 0.2, hand * 1.66], [x, SKIRTS, hand * 1.58], [x, SKIRTS, hand * 0.66]], BAND, solid, 0.9);
    m.face([[x, 3.05, hand * 0.7], [x + n * 0.12, 3.05, hand * 0.7], [x + n * 0.12, 1, hand * 0.7], [x, 1, hand * 0.7]], dark);
  }
  m.face([[x, TOP, -1], [x, TOP, 1], [x, EAVES, 1.44], [x, HEAD + 0.2, 1.66], [x, HEAD + 0.2, -1.66], [x, EAVES, -1.44]], BAND);
  m.face([[x, 3.05, -0.7], [x + n * 0.12, 3.05, -0.7], [x + n * 0.12, 3.05, 0.7], [x, 3.05, 0.7]], dark);
}

// Heads and shoulders behind the panes, from across the platform.
function silhouettes(m: Model, hand: number, [a, b]: [number, number], night: boolean, salt: number) {
  for (let i = 0; i < 3; i++) {
    if ((i * 2 + salt * 3 + 9) % 4 === 0) continue;
    const x = a + ((i + 0.55 + 0.12 * ((salt + i) & 1)) / 3) * (b - a), y = SILL + 0.1, z = hand * (wide(2.1) + 0.03), top = 2.5 - 0.07 * ((i + salt) & 1);
    m.face([[x - 0.2, y, z], [x - 0.19, y + 0.28, z], [x - 0.09, y + 0.38, z], [x - 0.1, top, z], [x + 0.1, top, z], [x + 0.09, y + 0.38, z], [x + 0.19, y + 0.28, z], [x + 0.2, y, z]],
      night ? 0x18a7a63 : [0x3a4252, 0x443a40, 0x2f3b3f][(i + salt + 3) % 3], solid, 0.8);
  }
}

// One leaf of a door on the side of the platform, closed: `hand` says which.
export function leaf(m: Model, hand: number, night: boolean) {
  const [a, b] = hand < 0 ? [-DOORS, -0.012] : [0.012, DOORS], z = -1.795;
  const flat = (x0: number, x1: number, low: number, high: number, colour: number, out: number, stuff = solid) =>
    m.face([[x0, high, z - out], [x1, high, z - out], [x1, low, z - out], [x0, low, z - out]], colour, stuff);
  flat(a, b, 1.06, 2.86, DOOR, 0);
  flat(a + 0.17, b - 0.17, 1.62, 2.66, night ? 0x1cdbb92 : 0x55677a, 0.012, night ? solid : reflection);
  flat(hand < 0 ? b - 0.05 : a, hand < 0 ? b : a + 0.05, 1.06, 2.86, 0x2b2d33, 0.014);
}
// The lamp over a door that is about to shut.
export function warning(m: Model) {
  m.face([[-0.16, 2.99, -1.79], [0.16, 2.99, -1.79], [0.16, 2.9, -1.79], [-0.16, 2.9, -1.79]], 0x1ff4a2c);
}
// What reaches for the wire, to so high above the rails.
export function pantograph(m: Model, high: number) {
  const y = TOP + 0.22, knee = (y + high) / 2 + 0.12;
  m.box(-0.75, y, -0.45, 1.5, 0.1, 0.9, 0x5a5e66);
  for (const z of [-0.3, 0.3]) m.wire([-0.6, y + 0.1, z], [0.75, knee, z * 0.6], glint);
  for (const z of [-0.18, 0.18]) m.wire([0.75, knee, z], [-0.35, high - 0.03, z * 2], glint);
  m.wire([0.75, knee, -0.18], [0.75, knee, 0.18], glint);
  for (const x of [-0.45, -0.25]) m.wire([x, high - 0.02, -0.85], [x, high - 0.02, 0.85], dark);
}
