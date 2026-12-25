// What is small round Vangede station: on the slabs in front of it, under the trees at the
// corner of Sønderengen, and on the edge of the car park.
import { inFront } from '../forecourt';
import { house } from '../rail';
import type { Item } from './yards';
import type { Kind } from './sizes';

const PI = Math.PI;
type Line = readonly [kind: Kind, u: number, v: number, turned?: number];
// Seen from the corner of the house: u along its front, v into it. PI looks at the road.
const front: readonly Line[] = [
  ['bench', 14.2, -0.75, PI], ['bench', 21.4, -0.75, PI], ['litterBin', 12.7, -0.8, PI], ['litterBin', 22.8, -0.8, PI], ['board', 14.4, -1.95, PI + 0.3], ['bowl', 16, -1, 0], ['bowl', 19.6, -1, 0],
  // Past the corner, where the way from the car park comes in, and at the other end.
  ['bench', -1.6, 7.4, PI / 2], ['bench', -11.6, 1.5, 0], ['litterBin', -13, 1.1, 0], ['cabinet', -4, 10.6, 0], ['cabinet', -2.8, 10.6, 0],
  ['bench', 36.6, 0.7, PI], ['bench', 39.4, 0.8, PI], ['litterBin', 41.4, 0.8, PI], ['letterBank', 34.9, -0.4, PI], ['bollard', 49.4, -7.2], ['bollard', 50.6, -4.6], ['bollard', -12, -6.4], ['bollard', -12.4, -4],
  // In the strips along the railing.
  ...[31.6, 34.4, 38.2, 41, 44.4].map((u, i): Line => [(['shrub', 'juniper', 'lavender', 'shrub', 'heather'] as const)[i], u, -8.7 - 0.02 * (u - 30), i]),
  ...[-1.8, 0.6, 3, 5.6].map((u, i): Line => [(['shrub', 'lavender', 'juniper', 'heather'] as const)[i], u, -7.9, i]),
];
type Spot = readonly [kind: Kind, x: number, z: number, angle?: number];
const corner: readonly Spot[] = [
  ['bench', -771.4, -582.2, 2.6], ['bench', -775.8, -589.4, 2.6], ['bench', -781, -590.6, 1.5], ['litterBin', -773.4, -585.4, 2.6], ['litterBin', -780.8, -578.2, 0.4],
  ['deepBins', -770.4, -571.4, 0.25], ['flowers', -778.6, -599.2, 1], ['flowers', -776.6, -596.2, 1], ['heather', -767.6, -580.4, 1],
  // What people sort their glass and paper into, by the way in, and the machine one pays at.
  ['container', -753.2, -560.6, 0.98], ['container', -750.6, -562.4, 0.98], ['cabinet', -757, -636.6, 1.1], ['parkingSign', -778.8, -634.8, 0], ['parkingSign', -756.8, -568.4, 1],
];
export const stationfront: readonly Item[] = [
  ...front.map(([kind, u, v, turned = 0], n) => ({ kind, ...inFront(u, v), y: 0.035, angle: house.angle + turned, seed: 3001 + n * 77 })),
  ...corner.map(([kind, x, z, angle = 0], n) => ({ kind, x, z, y: 0.03, angle, seed: 6001 + n * 77 })),
];
