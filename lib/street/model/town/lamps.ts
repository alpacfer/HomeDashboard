// The lamps with an arm to either side: black and square on the car parks, and bent ones
// along Vangedevej and over the bridge.
import type { Model, Point } from '@/lib/street/render';
import { dark, white } from '../materials';

const LIT = 0x1fff2c1;
export function doubleLamp(p: Model, night: boolean) {
  p.box(-0.08, 0, -0.08, 0.16, 6.2, 0.16, dark);
  p.wire([0, 0, 0], [0, 6.2, 0], dark);
  p.box(-1.5, 6.1, -0.08, 3, 0.1, 0.16, dark);
  for (const x of [-1.6, 1]) p.box(x, 6, -0.18, 0.6, 0.1, 0.36, night ? LIT : white);
  if (night) p.light(0, 5.9, 0);
}

// One arm reaches over the road, along x, and a shorter one over the pavement.
const STEEL = 0x9aa0a6, BEND: readonly (readonly [number, number])[] = [[0, 7.2], [0.3, 8], [1, 8.4], [2.2, 8.45]];
export const REACH = { x: 2.7, y: 8.36 } as const;
export function curvedLamp(p: Model, night: boolean) {
  p.box(-0.12, 0, -0.12, 0.24, 1.1, 0.24, 0x6b7078);
  p.box(-0.07, 1.1, -0.07, 0.14, 6.2, 0.14, STEEL);
  p.wire([0, 0.5, 0], [0, 7.3, 0], STEEL);
  for (const [way, long] of [[1, 1], [-1, 0.62]] as const) {
    for (let i = 1; i < BEND.length; i++) {
      const [[x, y], [u, v]] = [BEND[i - 1], BEND[i]], a: Point = [way * long * x, y, 0], b: Point = [way * long * u, v, 0];
      p.wire(a, b, STEEL);
      if (i < 3) p.face([[a[0], a[1], -0.05], [b[0], b[1], -0.05], [b[0], b[1], 0.05], [a[0], a[1], 0.05]], STEEL);
    }
    const x = way * long * BEND[3][0];
    p.box(way > 0 ? x : x - 0.8, 8.38, -0.17, 0.8, 0.12, 0.34, 0x8d929a);
    p.box(way > 0 ? x + 0.05 : x - 0.75, 8.33, -0.14, 0.7, 0.06, 0.28, night ? LIT : white);
  }
  if (night) p.light(REACH.x, REACH.y, 0);
}
