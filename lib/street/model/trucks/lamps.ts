// The lamps of a truck that go on and off. They are on its frame, below whatever it
// carries, and not round the corners as on a car.

import { Model } from '@/lib/street/render';
import { BLINK, REAR, REVERSE, plastic } from '../cars/panel';
import { patchOf } from './cab';
import type { Plan } from './plans';

export function rearLamps(m: Model, { tail, behind, half }: Plan) {
  for (const hand of [-1, 1]) {
    patchOf(m, -tail + 0.012, behind - 0.03, behind + 0.23, hand * (half - 0.7), hand * (half + 0.01), plastic, 0.9);
    patchOf(m, -tail, behind, behind + 0.2, hand * (half - 0.36), hand * (half - 0.02), REAR.off);
  }
}

export function truckLamps(m: Model, { nose, tail, ahead, behind, half, cab }: Plan, kind: 'brake' | 'reverse' | readonly number[]) {
  for (const hand of kind === 'brake' || kind === 'reverse' ? [-1, 1] : kind) {
    if (kind === 'brake') patchOf(m, -tail - 0.01, behind - 0.02, behind + 0.22, hand * (half - 0.42), hand * half, REAR.brake);
    else if (kind === 'reverse') patchOf(m, -tail - 0.01, behind + 0.01, behind + 0.19, hand * (half - 0.66), hand * (half - 0.45), REVERSE);
    else for (const [x, y, out] of [[nose, ahead, cab.half], [-tail - 0.02, behind, half]] as const) {
      patchOf(m, x, y, y + 0.2, hand * (out - 0.16), hand * (out + 0.02), BLINK);
      // And round the corner, to be seen from the side.
      const u = x > 0 ? x - 0.26 : x + 0.18, z = hand * (out + 0.02);
      m.face([[u, y + 0.2, z], [x, y + 0.2, z], [x, y, z], [u, y, z]], BLINK);
    }
  }
}
