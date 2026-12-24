// What a thing is painted in and built of: the colourways and the materials an
// obstacle can roll, and a wall laid in courses of one.

import { mod } from './maths';
import { fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// The colourways an obstacle can be painted in, one for each of PAINTS in
// lib/level/world.ts, lit side first: a glint, the light, the body and the shade.
type Paint = readonly [Rgb, Rgb, Rgb, Rgb];
export const PAINT: readonly Paint[] = [
  [P.lime, P.leaf, P.green, P.forest],
  [P.blush, P.red, P.wine, P.plum],
  [P.sky, P.azure, P.blue, P.navy],
  [P.cream, P.yellow, P.amber, P.oak],
  [P.white, P.silver, P.grey, P.slate],
  [P.lilac, P.violet, P.purple, P.plum],
  [P.petal, P.pink, P.magenta, P.wine],
  [P.yellow, P.amber, P.orange, P.wine],
];
export const paintOf = (paint: number) => PAINT[mod(paint, PAINT.length)];
// What a thing is built of, one for each of TINTS: its top, its body, the
// mortar between its courses, and the light along each course. Brick, grey
// stone, sandstone, stone grown over with moss, red brick and dark stone.
type Material = readonly [Rgb, Rgb, Rgb, Rgb];
export const MATERIALS: readonly Material[] = [
  [P.cream, P.oak, P.bark, P.tan],
  [P.white, P.grey, P.slate, P.silver],
  [P.cream, P.amber, P.oak, P.yellow],
  [P.leaf, P.grey, P.slate, P.silver],
  [P.blush, P.red, P.wine, P.blush],
  [P.lilac, P.purple, P.plum, P.violet],
];
export const materialOf = (tint: number) => MATERIALS[mod(tint, MATERIALS.length)];
// Courses of a material over a face from `x0` to `x1` and `y0` to `y1`, each
// half a block along from the one above, `course` tall and `block` long.
export function coursed(frame: Frame, x0: number, y0: number, x1: number, y1: number, [, body, mortar, light]: Material, course = 6, block = 12) {
  fillRect(frame, x0, y0, x1, y1, body);
  for (let y = y0 + course - 1, row = 0; y < y1; y += course, row++) {
    fillRect(frame, x0, y, x1, y + 1, mortar);
    for (let u = x0 + (row % 2) * (block >> 1); u < x1; u += block) {
      fillRect(frame, u, Math.max(y0, y - course + 1), u + 1, y, mortar);
      if (u + 1 < x1) setPixel(frame, u + 1, Math.max(y0, y - course + 1), light);
    }
  }
}

// A paint without its shade, for what is drawn in three tones: a crane, a chair.
export type Ramp = readonly [Rgb, Rgb, Rgb];
export const rampOf = (paint: number): Ramp => { const [glint, light, body] = paintOf(paint); return [glint, light, body]; };
