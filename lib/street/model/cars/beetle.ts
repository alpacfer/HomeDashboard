// The beetle: a narrow dome from bumper to bumper, with a wing of its own over each
// wheel and a running board between them. Nothing on it is flat, so it shares only
// its cabin with the others.

import { Model, solid, type Point } from '@/lib/street/render';
import { dark, white } from '../materials';
import { cabin } from './cabin';
import { BLINK, LAMP, REAR, REVERSE, chrome, panel, plastic, shaded, type Outline } from './panel';
import type { Shape } from './shape';
import type { Detail } from './shell';
import { paintedWheel } from './wheels';

// Half as wide as the hull is between its wings.
const HULL = 0.56;
// The top of a wing: ahead of its axle, and up. Behind it runs out in a tail.
const frontWing: Outline = [[0.62, 0.36], [0.6, 0.62], [0.36, 0.8], [0.02, 0.84], [-0.3, 0.7], [-0.52, 0.36]];
const rearWing: Outline = [[0.44, 0.36], [0.32, 0.66], [0.05, 0.82], [-0.28, 0.76], [-0.55, 0.56], [-0.66, 0.36]];

export function beetle(m: Model, shape: Shape, detail: Detail) {
  const { colour, wheels, half, radius, end, look, deck, door: [from, to], widthAt, tuck, floor } = shape, { near, open } = detail;
  cabin(m, shape, detail);
  // The hull, bent over the engine and over the luggage.
  const first = shape.cabin[0][0], last = shape.cabin[shape.cabin.length - 1][0];
  for (let i = 1; i < deck.length; i++) {
    const [a, y] = deck[i - 1], [b, v] = deck[i], p = widthAt(a) - tuck, q = widthAt(b) - tuck;
    if (a < first || b > last) panel(m, [[a, y, -p], [b, v, -q], [b, v, q], [a, y, p]], colour);
    for (const hand of [-1, 1]) {
      const cuts = open && hand < 0 && a <= from && b >= to ? [[a, from], [to, b]] : [[a, b]];
      for (const [x, u] of cuts) {
        const high = shape.deckAt(x), over = shape.deckAt(u);
        panel(m, [[x, high, hand * p], [u, over, hand * q], [u, floor, hand * q], [x, floor, hand * p]], colour);
      }
    }
  }
  for (const [x, y, dir] of [[...deck[0], -1], [...deck[deck.length - 1], 1]] as const) {
    const z = widthAt(x) - tuck;
    panel(m, [[x, y, -z], [x, y, z], [x + dir * 0.03, 0.36, z], [x + dir * 0.03, 0.36, -z]], colour);
  }
  if (open) {
    m.box(from, floor, -HULL + 0.02, to - from, 0.14, HULL * 2 - 0.05, dark);
    m.box(from + 0.02, 0.44, -HULL + 0.06, 0.46, 0.14, 0.44, 0x7a5a42);
    m.box(from - 0.04, 0.44, -HULL + 0.06, 0.12, 0.6, 0.44, 0x7a5a42);
  }
  for (const hand of [-1, 1]) {
    wheels.forEach((axle, k) => wing(m, axle, hand, half, k ? frontWing : rearWing, colour, near, radius));
    const a = wheels[0] + 0.42, b = wheels[1] - 0.5;
    panel(m, [[a, 0.34, hand * HULL], [b, 0.34, hand * HULL], [b, 0.32, hand * (half - 0.02)], [a, 0.32, hand * (half - 0.02)]], plastic, 1.1);
    panel(m, [[a, 0.32, hand * (half - 0.02)], [b, 0.32, hand * (half - 0.02)], [b, 0.25, hand * (half - 0.02)], [a, 0.25, hand * (half - 0.02)]], chrome, 0.9);
    if (near && !(open && hand < 0)) for (const x of [from, to])
      m.wire([x, 0.42, hand * (HULL + 0.018)], [x, shape.deckAt(x), hand * (HULL + 0.018)], shaded(colour));
    lamps(m, shape, hand);
    if (!near) for (const x of wheels) paintedWheel(m, x, hand, half, radius, radius + 0.05, look);
  }
  // Bumpers of chrome, each a bent bar.
  for (const dir of [-1, 1]) {
    const x = dir * end, y = 0.4;
    m.face([[x, y + 0.1, -0.5], [x, y + 0.1, 0.5], [x, y, 0.5], [x, y, -0.5]], chrome, solid, 0.95);
    m.face([[x, y + 0.1, -0.5], [x, y + 0.1, 0.5], [x - dir * 0.08, y + 0.1, 0.5], [x - dir * 0.08, y + 0.1, -0.5]], chrome, solid, 1.15);
    for (const hand of [-1, 1])
      m.face([[x, y + 0.1, hand * 0.5], [x - dir * 0.18, y + 0.1, hand * 0.74], [x - dir * 0.18, y, hand * 0.74], [x, y, hand * 0.5]], chrome, solid, 0.85);
    m.face([[x + dir * 0.01, y + 0.1, -0.2], [x + dir * 0.01, y + 0.1, 0.2], [x + dir * 0.01, y, 0.2], [x + dir * 0.01, y, -0.2]], white);
  }
  if (!near) return;
  for (const z of [-HULL + 0.1, HULL - 0.1]) m.wall(wheels[0] - 0.4, floor, z, shape.make.length - 0.9, 0.3, dark);
  // The slots over the engine.
  for (const y of [0.98, 1.04]) m.wire([shape.window(false, 0, 0)[0] - 0.06, y - 0.04, -0.2], [shape.window(false, 0, 0)[0] - 0.06, y - 0.04, 0.2], dark);
}

// Curved over the wheel from the front to the back, and closed towards the road.
function wing(m: Model, axle: number, hand: number, half: number, line: Outline, colour: number, near: boolean, radius: number) {
  const inner = hand * (HULL - 0.02), outer = hand * half, arch = radius + 0.05;
  for (let i = 1; i < line.length; i++) {
    const [a, y] = line[i - 1], [b, v] = line[i];
    // It falls away to the side as well.
    const low = y - 0.05, down = v - 0.05;
    panel(m, [[axle + a, y, inner], [axle + b, v, inner], [axle + b, down, outer], [axle + a, low, outer]], colour);
    if (!near) continue;
    const p = Math.PI * ((i - 1) / (line.length - 1)), q = Math.PI * (i / (line.length - 1));
    panel(m, [[axle + a, low, outer], [axle + b, down, outer], [axle + arch * Math.cos(q), 0.31 + 0.41 * Math.sin(q), outer],
      [axle + arch * Math.cos(p), 0.31 + 0.41 * Math.sin(p), outer]], colour, 0.95);
  }
  if (!near) panel(m, line.map(([x, y]): Point => [axle + x, y - 0.05, outer]), colour, 0.95);
}

const eye = { x: 0.6, y: 0.66, z: 0.62, r: 0.115 };
function lamps(m: Model, { wheels: [rear, front] }: Shape, hand: number) {
  const ring = (r: number, x: number): Point[] => Array.from({ length: 8 }, (_, i) =>
    [x, eye.y + r * Math.sin(((i + 0.5) * Math.PI) / 4), hand * eye.z + r * Math.cos(((i + 0.5) * Math.PI) / 4)]);
  m.face(ring(eye.r + 0.035, front + eye.x + 0.01), chrome);
  m.face(ring(eye.r, front + eye.x + 0.025), LAMP.off);
  tail(m, rear, hand, REAR.off, 0.012);
}
function tail(m: Model, rear: number, hand: number, colour: number, out: number, grow = 0) {
  const x = rear - 0.6 - out, z = hand * 0.64;
  m.face([[x + 0.03, 0.68 + grow, z - 0.075], [x + 0.03, 0.68 + grow, z + 0.075], [x - 0.02, 0.48, z + 0.075 + grow], [x - 0.02, 0.48, z - 0.075 - grow]], colour);
}

export function beetleLamps(m: Model, shape: Shape, kind: 'brake' | 'reverse' | readonly number[]) {
  const [rear, front] = shape.wheels;
  if (kind === 'reverse') return m.face([[-shape.end - 0.02, 0.62, -0.1], [-shape.end - 0.02, 0.62, 0.1], [-shape.end - 0.02, 0.53, 0.1], [-shape.end - 0.02, 0.53, -0.1]], REVERSE);
  for (const hand of kind === 'brake' ? [-1, 1] : kind) {
    if (kind === 'brake') {
      tail(m, rear, hand, REAR.brake, 0.026, 0.02);
      continue;
    }
    // On stalks on top of the front wings, and beside the lamps at the back.
    m.box(front + 0.34, 0.76, hand * 0.62 - 0.05, 0.16, 0.09, 0.1, BLINK);
    m.box(rear - 0.68, 0.46, hand * 0.7 - 0.05, 0.2, 0.16, 0.1, BLINK);
  }
}
