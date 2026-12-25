// What stands in front of the Lidl, as in the pictures of it.
import { LIDL } from '../places';
import type { Item } from './yards';
import type { Kind } from './sizes';

// Along the front with the tower at its right end: from its corner, x to the right and z out
// to the car park, as lib/street/model/town/lidl.ts builds it.
const corner = LIDL[3], angle = Math.atan2(-0.824, 0.567), c = Math.cos(angle), s = Math.sin(angle), Q = Math.PI / 2;
type Line = readonly [kind: Kind, x: number, z: number, turned?: number, y?: number];
const lines: readonly Line[] = [
  // Two rows of trolleys under their roof of glass, and posters on its panes.
  ['trolleys', -21.6, 1.25], ['trolleys', -17.6, 1.25], ['trolleys', -21, 2.45], ['trolleys', -17.2, 2.45],
  ['poster', -14.62, 1.4, -Q, 0.6], ['poster', -14.62, 2.6, -Q, 0.6], ['poster', -23.7, 1.4, Q, 0.6],
  ['picnic', -18.8, 5.4], ['whiteBin', -8.3, 1.35], ['whiteBin', -0.9, 0.95],
  // Every four metres a post with a white band, but where one goes in: people come round the
  // corner of the tower to the doors.
  ...[-23.6, -19.8, -15.8, -11.8, -7.8].map((x): Line => ['whiteBand', x, x < -14 ? 7 : 4.6]), ['whiteBand', 0.2, 6.3],
  ['board', 1.6, 1.9, 0.3], ['board', -9.9, 3.9, -0.2], ['bowl', 8.6, -9.4], ['bowl', 13.4, -9.8],
];
export const shopfront: readonly Item[] = lines.map(([kind, x, z, turned = 0, y = 0.03], n) =>
  ({ kind, x: corner[0] + c * x - s * z, z: corner[1] + s * x + c * z, y, angle: angle + turned, seed: 505 + n * 77 }));
