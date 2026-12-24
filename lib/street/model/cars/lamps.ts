// The lamps of a car, where its body has its corners. Those that go on and off are
// small meshes of their own, laid over a body that never changes: brake lamps,
// reversing lamps and indicators.

import { Model, solid, type Mesh, type Point } from '@/lib/street/render';
import { PI } from '../materials';
import { BLINK, LAMP, REAR, REVERSE, chrome } from './panel';
import type { Shape } from './shape';

// A patch on the front or the back, `out` before the metal. `z` is across the car.
export function patch(
  m: Model, shape: Shape, forward: boolean, low: number, high: number, a: number, b: number, colour: number, out = 0.012, shade = 1,
) {
  const at = (y: number) => shape.face(forward, y) + (forward ? out : -out);
  m.face([[at(high), high, a], [at(high), high, b], [at(low), low, b], [at(low), low, a]], colour, solid, shade);
}

// The same, going round the corner a little way along the side, as far as the metal
// is flat and with a bend where that has its crease.
function wrap(
  m: Model, shape: Shape, forward: boolean, hand: number, low: number, high: number, reach: number, colour: number, out: number, shade = 1,
) {
  const dir = forward ? 1 : -1, { from, to, tail, waist, nose, side, face } = shape;
  const back = forward ? Math.max(to, face(true, high) - reach) : from > tail ? Math.min(from, face(false, high) + reach) : tail + reach;
  const crease = waist(forward ? nose : tail), heights = low < crease - 0.02 && high > crease + 0.02 ? [high, crease, low] : [high, low];
  const spot = (x: number, y: number): Point => [x, y, hand * (side(x, y) + out)], end = (y: number) => spot(face(forward, y) + dir * out, y);
  for (let i = 1; i < heights.length; i++) {
    const over = heights[i - 1], under = heights[i];
    m.face([spot(back, over), end(over), end(under), spot(back, under)], colour, solid, shade);
  }
}

function disc(m: Model, x: number, y: number, z: number, r: number, colour: number, shade = 1) {
  m.face(Array.from({ length: 8 }, (_, i): Point => [x, y + r * Math.sin((i + 0.5) * PI / 4), z + r * Math.cos((i + 0.5) * PI / 4)]), colour, solid, shade);
}

// From, to, and between which places across the car, on the right.
function corner(shape: Shape, forward: boolean) {
  const [low, high, width] = shape.body[forward ? 'front' : 'rear'];
  const out = shape.side(forward ? shape.nose : shape.tail, high) - 0.02;
  return { low, high, out, width: Math.min(width, out - 0.02) };
}

export function headlamps(m: Model, shape: Shape, on: boolean) {
  const { low, high, out, width } = corner(shape, true), { look } = shape, colour = on ? LAMP.on : LAMP.off;
  for (const hand of [-1, 1]) {
    if (look.round) {
      const r = (high - low) / 2, y = (low + high) / 2, x = shape.face(true, y), z = hand * (out - r - 0.03);
      if (look.bumper === 'chrome') disc(m, x + 0.014, y, z, r + 0.035, chrome);
      disc(m, x + 0.028, y, z, r, colour);
      continue;
    }
    patch(m, shape, true, low, high, hand * (out - width), hand * (out + 0.02), colour);
    wrap(m, shape, true, hand, low, high, look.grille === 'rim' ? 0.1 : 0.2, colour, 0.012, 0.92);
  }
}

export function tailLamps(m: Model, shape: Shape, on: boolean) {
  const { low, high, out, width } = corner(shape, false), colour = on ? REAR.on : REAR.off;
  if (shape.make.style === 'electric') patch(m, shape, false, low, high, -out, out, colour);
  for (const hand of [-1, 1]) {
    if (shape.make.style !== 'electric') patch(m, shape, false, low, high, hand * (out - width), hand * (out + 0.02), colour);
    wrap(m, shape, false, hand, low, high, 0.14, colour, 0.012, 0.92);
  }
}

// With a foot on the brake: brighter, larger, and a third one up in the window.
export function brakeLamps(m: Model, shape: Shape) {
  const { low, high, out, width } = corner(shape, false), { look, window, make } = shape;
  for (const hand of [-1, 1]) {
    patch(m, shape, false, low - 0.02, high + 0.02, hand * (out - Math.min(width, 0.42)), hand * (out + 0.024), REAR.brake, 0.02);
    wrap(m, shape, false, hand, low - 0.02, high + 0.02, 0.17, REAR.brake, 0.02);
  }
  if (look.bumper === 'chrome') return;
  const y = make.style === 'pickup' ? 0.97 : 0.95;
  m.face([window(false, -0.26, y, 0.03), window(false, 0.26, y, 0.03), window(false, 0.26, y - 0.1, 0.03), window(false, -0.26, y - 0.1, 0.03)], REAR.brake);
}

// White ones below the red, while it goes backwards.
export function reversingLamps(m: Model, shape: Shape) {
  const { low, high, out, width } = corner(shape, false), y = Math.max(shape.floor + 0.12, low - 0.13);
  const high2 = high - low > 0.24 ? low + 0.09 : y + 0.09, low2 = high - low > 0.24 ? low - 0.01 : y;
  for (const hand of [-1, 1]) patch(m, shape, false, low2, high2, hand * (out - Math.max(0.2, width * 0.8)), hand * (out - 0.02), REVERSE, 0.026);
}

// The indicators of the sides in `hands`, round the corner beside the lamps so that
// they show from the side as well.
export function indicators(m: Model, shape: Shape, hands: readonly number[]) {
  for (const hand of hands) for (const forward of [true, false]) {
    const { low, high, out } = corner(shape, forward), tall = Math.max(0.13, Math.min(0.2, high - low));
    const y = (low + high) / 2;
    patch(m, shape, forward, y - tall / 2, y + tall / 2, hand * (out - 0.12), hand * (out + 0.03), BLINK, 0.034);
    wrap(m, shape, forward, hand, y - tall / 2, y + tall / 2, 0.24, BLINK, 0.034);
  }
}

// The faces of a body with its lamps switched on, all others being the same ones.
const switched = new Map([[LAMP.off, LAMP.on], [REAR.off, REAR.on]]);
export const lit = (mesh: Mesh): Mesh => mesh.map((face) => {
  const colour = switched.get(face.colour);
  return colour === undefined ? face : { ...face, colour };
});
