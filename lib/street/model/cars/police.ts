// The livery of the police: blue and yellow along the side, the word on both flanks,
// on the bonnet and behind, and the bar of blue lamps on the roof.

import { Model, type Point } from '@/lib/street/render';
import { PI, dark, letters, white } from '../materials';
import { patch } from './lamps';
import type { Shape } from './shape';

const blue = 0x214896, yellow = 0xe8ed43;
export function livery(m: Model, shape: Shape, near: boolean) {
  const { side, tail, nose, half, waist, roofAt, brow } = shape;
  // Squares by turns, in two rows, from lamp to lamp.
  const count = 9, from = tail + 0.3, wide = (nose - 0.42 - from) / count;
  for (const hand of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const a = from + i * wide, b = a + wide - 0.02;
      const spot = (x: number, y: number): Point => [x, y, hand * (side(x, y) + 0.013)];
      const low = Math.max(waist(a), 0.74), high = low + 0.13;
      m.face([spot(a, high), spot(b, high), spot(b, low), spot(a, low)], i % 2 ? yellow : blue);
    }
    if (!near) continue;
    const p = m.at(0, 0, hand * (half + 0.016), hand > 0 ? 0 : PI);
    p.wall(-0.5, 0.42, 0, 1, 0.24, blue, letters('POLITI'), true);
  }
  patch(m, shape, false, 0.72, 0.9, -0.42, 0.42, blue, 0.014);
  if (near) patch(m, shape, false, 0.74, 0.88, 0.38, -0.38, white, 0.02);
  // Unlit: whoever sends it out puts flashing ones over it.
  const x = -0.15, y = roofAt(x), z = brow(1) + 0.02;
  m.box(x - 0.12, y + 0.01, -z, 0.24, 0.12, z * 2, dark);
  for (const hand of [-1, 1]) m.box(x - 0.13, y + 0.03, hand * z * 0.62 - 0.17, 0.26, 0.11, 0.34, 0x13796ff);
}
