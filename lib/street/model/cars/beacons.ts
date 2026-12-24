// The flashing lights of police, ambulances and recovery trucks. Every one is there
// on the roof by day and night, and those of one side at a time shine when somebody
// is in a hurry: a small mesh over the body, as the brake lamps are.

import { makes } from '@/lib/street/chassis';
import { Model } from '@/lib/street/render';
import { dark } from '../materials';
import { lookOf, type Look } from './look';

// A pair of lights, one on either side: the middle along the car, its foot, how far
// out it begins and ends, and how long and tall it is.
type Pair = [x: number, y: number, inner: number, outer: number, long: number, tall: number];
const pairs: Partial<Record<Look['body'], readonly Pair[]>> = {
  police: [[-0.15, 1.47, 0.1, 0.56, 0.27, 0.12]],
  // On both ends of the roof, so that they show from behind as well.
  patrol: [[0.72, 2.17, 0.14, 0.84, 0.32, 0.13], [-2.32, 2.16, 0.46, 0.84, 0.22, 0.12]],
  // Let into the front of the box and into its rear corners, and two in the grille.
  ambulance: [[0.86, 2.56, 0.34, 1.14, 0.3, 0.2], [-2.99, 2.56, 0.74, 1.14, 0.24, 0.2], [3.02, 1.06, 0.34, 0.54, 0.1, 0.1]],
  medic: [[1.24, 2.64, 0.12, 0.98, 0.42, 0.16], [-2.9, 2.62, 0.56, 1.02, 0.26, 0.16]],
  // Over the cab, and behind it on what a loaded car does not hide.
  tow: [[1.98, 2.15, 0.14, 0.86, 0.3, 0.17], [1.12, 2.12, 0.86, 1.04, 0.14, 0.14]],
  crane: [[2.2, 2.3, 0.14, 0.9, 0.3, 0.17], [0.98, 1.56, 0.98, 1.14, 0.16, 0.16]],
};
const blue = { off: 0x2f5da6, on: 0x15fb4ff }, amber = { off: 0xb8701f, on: 0x1ffb12c };
const lamp = (body: Look['body']) => (body === 'tow' || body === 'crane' ? amber : blue);

// All of them, dark. From afar only those on the roof, without the bar that they are on.
export function lightBar(m: Model, paint: number, near: boolean) {
  const { body } = lookOf(paint);
  for (const [x, y, inner, outer, long, tall] of pairs[body] ?? []) {
    if (!near && y < 0.8 * makes[paint].height) continue;
    if (near && inner < 0.2) m.box(x - long / 2 + 0.03, y - 0.03, -outer + 0.02, long - 0.06, tall * 0.7, outer * 2 - 0.04, dark);
    for (const hand of [-1, 1]) {
      const z = hand < 0 ? -outer : inner;
      if (near) m.box(x - long / 2, y, z, long, tall, outer - inner, lamp(body).off);
      else {
        m.floor(x - long / 2, y + tall, z, long, outer - inner, lamp(body).off);
        for (const u of [x - long / 2, x + long / 2])
          m.face([[u, y + tall, z], [u, y + tall, z + outer - inner], [u, y, z + outer - inner], [u, y, z]], lamp(body).off);
      }
    }
  }
}

// Those on one side, shining.
export function flashes(m: Model, paint: number, hand: number) {
  const { body } = lookOf(paint), out = 0.018;
  for (const [x, y, inner, outer, long, tall] of pairs[body] ?? []) {
    const wide = outer - inner + 2 * out;
    m.box(x - long / 2 - out, y, hand < 0 ? -outer - out : inner - out, long + 2 * out, tall + out, wide, lamp(body).on);
  }
}
