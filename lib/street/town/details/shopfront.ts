// What stands in front of the Lidl, as in the pictures of it.
import { LIDL } from '../places';
import type { Item } from './yards';
import type { Kind } from './sizes';

// Along the front with the tower at its right end: from its corner, x to the right and z out
// to the car park, as lib/street/model/town/lidl.ts builds it.
const corner = LIDL[3], angle = Math.atan2(-0.824, 0.567), c = Math.cos(angle), s = Math.sin(angle), Q = Math.PI / 2;
// The wing with the pizzeria, seen from there: see lib/street/model/town/pizzeria.ts.
const WING = { x: 6.1, z: -12.5, angle: Math.atan2(-4, 28.6) } as const;
type Line = readonly [kind: Kind, x: number, z: number, turned?: number, y?: number];
const lines: readonly Line[] = [
  // Two rows of trolleys under their roof of glass, and posters on its panes.
  ['trolleys', -21.6, 1.25], ['trolleys', -17.6, 1.25], ['trolleys', -21, 2.45], ['trolleys', -17.2, 2.45],
  ['poster', -14.62, 1.4, -Q, 0.6], ['poster', -14.62, 2.6, -Q, 0.6], ['poster', -23.7, 1.4, Q, 0.6],
  ['picnic', -18.8, 5.4], ['whiteBin', -8.3, 1.35], ['whiteBin', -0.9, 0.95],
  // Every four metres a post with a white band, but where one goes in: people come round the
  // corner of the tower to the doors.
  ...[-23.6, -19.8, -15.8, -11.8, -7.8].map((x): Line => ['whiteBand', x, x < -14 ? 7 : 4.6]), ['whiteBand', 0.2, 6.3],
  ['board', 1.6, 1.9, 0.3], ['board', -9.9, 3.9, -0.2],
  // In front of the wing: the tables of the pizzeria under its blind, with parasols over those
  // further out and bowls with flowers between them, and what the kiosk has outside.
  ...([['table', 16.4, 3.4], ['table', 20.6, 3.3], ['parasol', 18.5, 4.4], ['parasol', 22.6, 4.2], ['bowl', 14.2, 2.4], ['bowl', 23.9, 2.3], ['bowl', 0.4, 2.6], ['bowl', 9.2, 2.5],
    ['board', 5.6, 3, 0.25], ['board', 13.2, 3.4, -0.2], ['litterBin', 7, 2.3], ['bench', 10.9, 0.62], ['whiteBin', 6.9, 0.5]] as const).map(([kind, u, v, turned = 0]): Line =>
    [kind, WING.x + Math.cos(WING.angle) * u - Math.sin(WING.angle) * v, WING.z + Math.sin(WING.angle) * u + Math.cos(WING.angle) * v, WING.angle + turned]),
];
// What grows low between the car park and Vangedevej, and on the lawn at its corner.
const planted: readonly (readonly [kind: Kind, ...at: (readonly [x: number, z: number])[]])[] = [
  ['forsythia', [-807.6, -590.6], [-815.4, -588.4], [-833.2, -590.4]], ['shrub', [-812.6, -590.8], [-820.4, -589.6], [-824.4, -590.6], [-841.6, -593.8], [-849.4, -596]],
  ['rhododendron', [-813.6, -584.8], [-818.2, -586.2]], ['lavender', [-810.6, -645], [-808.2, -645.2]], ['juniper', [-804.9, -591.2], [-826.4, -588.2]],
];
export const shopfront: readonly Item[] = [
  ...lines.map(([kind, x, z, turned = 0, y = 0.03], n) => ({ kind, x: corner[0] + c * x - s * z, z: corner[1] + s * x + c * z, y, angle: angle + turned, seed: 505 + n * 77 })),
  ...planted.flatMap(([kind, ...at], row) => at.map(([x, z], n) => ({ kind, x, z, y: 0, angle: row + n * 1.7, seed: 9001 + row * 131 + n * 77 }))),
];
