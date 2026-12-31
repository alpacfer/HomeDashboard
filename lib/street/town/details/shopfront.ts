// What stands in front of the Lidl, as in the pictures of it.
import { trolleys } from '../carpark';
import { LIDL } from '../places';
import type { Item } from './yards';
import type { Kind } from './sizes';

// Along the front with the doors at its right end: from its corner, x to the right and z out
// to the car park, as lib/street/model/town/lidl.ts builds it.
const corner = LIDL[3], angle = Math.atan2(-0.824, 0.567), c = Math.cos(angle), s = Math.sin(angle), Q = Math.PI / 2;
// The wing with the pizzeria, seen from there: see lib/street/model/town/pizzeria.ts.
const WING = { x: 6.1, z: -12.5, angle: Math.atan2(-4, 28.6) } as const;
type Line = readonly [kind: Kind, x: number, z: number, turned?: number, y?: number];
// In the frame of something else that stands there.
const from = (at: { x: number; z: number; angle: number }, list: readonly Line[]) => list.map(([kind, u, v, turned = 0, y = 0.03]) => {
  const p = Math.cos(at.angle), q = Math.sin(at.angle);
  return { kind, x: at.x + p * u - q * v, z: at.z + q * u + p * v, y, angle: at.angle + turned };
});
const shop = { x: corner[0], z: corner[1], angle };
export const wing = { x: shop.x + c * WING.x - s * WING.z, z: shop.z + s * WING.x + c * WING.z, angle: angle + WING.angle };
const things = [
  ...from(shop, [
    // Beside the doors, and along the wall where nobody walks.
    ['whiteBin', -8.9, 0.5], ['whiteBin', -0.9, 2.4], ['board', -9.9, 3.1, -0.2], ['board', 1.4, 3, 0.3], ['crates', -7.4, 0.75], ['flowerRack', -10, 0.65], ['picnic', -19.6, 2.2],
    ...[0, 0.75, 1.5, 2.25, 3].map((u, i): Line => ['bicycle', -13.6 + u * 0.7, 1.5, Q + 0.12 * (i % 3)]), ['scooter', -10.8, 3, 0.3], ['scooter', -11.7, 3.2, 0.5],
    // Every four metres a post with a white band, but where one goes in.
    ...[-23.6, -19.8, -15.8, -11.8, -7.8].map((x): Line => ['whiteBand', x, x < -14 ? 4.2 : 4.6]), ['whiteBand', 0.2, 6.3],
  ]),
  // Rows of trolleys in their house of glass, and posters on its panes.
  ...from(trolleys, [...[-1.55, -0.75, 0.05, 0.85, 1.65].map((v): Line => ['trolleys', -0.7, v]), ['poster', -1.2, trolleys.wide / 2 + 0.06, 0, 0.55], ['poster', 0.4, trolleys.wide / 2 + 0.06, 0, 0.55]]),
  // In front of the wing: what the kiosk has outside, the tables of the pizzeria, and past its end
  // where one brings clothes and glass.
  ...from(wing, [
    ['flowerRack', 1.2, 2.7], ['flowerRack', 3.2, 2.7, 0.06], ['crates', 6.5, 2.7], ['board', 0.4, 3.6, 0.25], ['board', 12.4, 3.4, -0.2], ['litterBin', 7.6, 2.5], ['bench', 9.6, 0.72], ['whiteBin', 11.6, 0.5], ['bicycle', 8.8, 2.9, Q],
    ['table', 15, 3.7], ['table', 19, 3.6], ['table', 23, 3.7], ['parasol', 17, 4.4], ['parasol', 21, 4.4], ['bowl', 13.2, 2.6], ['bowl', 24.6, 2.6],
    ['clothesBin', 30.2, -2.4, -Q], ['clothesBin', 30.2, -3.8, -Q], ['container', 31.4, -7, -Q],
  ]),
  // Posts along Dalstrøget, with a red band and a white one, and what the city has on its corner.
  ...([[-871, -603], [-864.4, -601.1], [-857.6, -599.1], [-845.8, -595.4], [-838.4, -593], [-832, -590.9], [-826, -589.1], [-852.6, -587], [-846, -585], [-830.4, -579.9], [-824, -577.9], [-818, -576]] as const).map(([x, z]) => ({ kind: 'bollard' as const, x, z, y: 0.1, angle: 0.3 })),
  { kind: 'litterBin' as const, x: -834.6, z: -594.6, y: 0.1, angle: 0.3 }, { kind: 'deepBins' as const, x: -808.6, z: -569.4, y: 0.03, angle: 0.2 }, { kind: 'clothesBin' as const, x: -811, z: -567.2, y: 0.03, angle: 0.2 },
  { kind: 'bikeRack' as const, x: -828.8, z: -572.4, y: 0.03, angle: 1.87 }, { kind: 'picnic' as const, x: -862, z: -570.6, y: 0.03, angle: 0.4 }, { kind: 'bench' as const, x: -845.4, z: -576.4, y: 0.03, angle: -1.2 },
  { kind: 'playhouse' as const, x: -858.8, z: -584.4, y: 0, angle: 2.8 }, { kind: 'vegetables' as const, x: -853.8, z: -699.6, y: 0, angle: 0.5 }, { kind: 'greenhouse' as const, x: -843.6, z: -701.6, y: 0, angle: 0.5 }, { kind: 'laundry' as const, x: -873, z: -627, y: 0, angle: 0.4 },
];
// What grows low between the car park and Vangedevej, at the end of it, and behind the shop.
const planted: readonly (readonly [kind: Kind, ...at: (readonly [x: number, z: number])[]])[] = [
  ['forsythia', [-807.8, -586.4], [-869.6, -607.4]], ['shrub', [-812.6, -586.6], [-817.6, -586.4], [-805.2, -584.6], [-860.4, -601.8], [-829.6, -694.6]],
  ['rhododendron', [-809.8, -584.4], [-832.6, -692.4], [-841.6, -693]], ['lavender', [-810.6, -645], [-808.2, -645.2]], ['juniper', [-804.9, -591.2]], ['flowers', [-836.6, -697.6], [-848.6, -697.4]],
];
export const shopfront: readonly Item[] = [
  ...things.map((o, n) => ({ ...o, seed: 505 + n * 77 })),
  ...planted.flatMap(([kind, ...at], row) => at.map(([x, z], n) => ({ kind, x, z, y: 0, angle: row + n * 1.7, seed: 9001 + row * 131 + n * 77 }))),
];
