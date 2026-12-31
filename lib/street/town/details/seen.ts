// Single things that stand where they were seen in Street View: too few of a kind to leave
// them to chance, or too large to miss. Where the map has something else at the very place,
// they go to the nearest one that is free: see lib/street/town/details.ts.
import { along, halfAt, roads, TRACK, WALK, type RoadName } from '../roads';
import type { Item } from './yards';
import type { Kind } from './sizes';

// Along which road, how far, on which side (1: on the right going to the Lidl), how far behind
// the pavement, and turned by how much from facing the road.
type Line = readonly [kind: Kind, road: RoadName, d: number, side: 1 | -1, behind: number, turned?: number];
const L = -1, R = 1, Q = Math.PI / 2;
const lines: readonly Line[] = [
  ['flagpole', 'avenue', 24, L, 3], ['bin', 'avenue', 27.4, R, 1], ['bin', 'avenue', 28.2, R, 1], ['bin', 'avenue', 29, R, 1],
  ['trampoline', 'avenue', 97, L, 14.8], ['tent', 'avenue', 199.5, L, 6], ['greenhouse', 'avenue', 246, R, 3.6],
  ['bench', 'avenue', 503, L, 3.2], ['container', 'avenue', 519, L, 4.4, Q], ['pampas', 'avenue', 752, R, 2.4],
  ['trailer', 'avenue', 692, L, 3.4, Q], ['bench', 'avenue', 676, L, 3.4], ['deepBins', 'north', 58, R, 1.8],
  // Columns of thuja in a group, and clipped balls behind the iron.
  ...[489, 490, 491, 492, 493].map((d): Line => ['thuja', 'avenue', d, L, 1.6]), ...[602, 604, 606, 608, 610, 612, 614].map((d): Line => ['ball', 'avenue', d, L, 1.1]),
  // Lavender and heather in the beds that have nothing in front of them.
  ...[467, 468.6, 470.2, 473.4, 475, 480].map((d): Line => ['lavender', 'avenue', d, L, 0.7]), ...[471.8, 476.8, 478.4].map((d): Line => ['heather', 'avenue', d, L, 0.8]),
  ...[336, 338, 340.5, 343, 346, 349].map((d, i): Line => [(['shrub', 'juniper', 'stones', 'heather', 'shrub', 'rose'] as const)[i], 'avenue', d, L, 1.2]),
  ...[418, 420, 422.5, 425, 428].map((d, i): Line => [(['stones', 'heather', 'stones', 'ball', 'stones'] as const)[i], 'avenue', d, L, 0.7]),
  ...[184, 186, 188.5, 191].map((d, i): Line => [(['ball', 'shrub', 'ball', 'cube'] as const)[i], 'allé', d, L, 1]),
  // Bins in a row at the office, and the pots at a white house in the allé.
  ...[782.4, 783.2, 784, 784.8].map((d): Line => ['bin', 'avenue', d, L, 1]), ['pot', 'allé', 207, R, 7], ['pot', 'allé', 209, R, 7],
  ['basket', 'south', 176, L, 2.2],
  // More bins at the mouth of a drive, a stall with what somebody has grown, the washing.
  ...[108.4, 109.2, 110, 110.8].map((d): Line => ['bin', 'avenue', d, R, 1]), ...[715.4, 716.2].map((d): Line => ['bin', 'avenue', d, R, 1]), ['crates', 'allé', 132, R, 1.1], ['crates', 'avenue', 484, R, 1.2],
  ['hydrant', 'avenue', 62, R, 0.6], ['hydrant', 'avenue', 402, L, 0.6], ['hydrant', 'avenue', 655, R, 0.6], ['hydrant', 'allé', 142, R, 0.6], ['scooter', 'avenue', 152, L, 0.8, Q], ['scooter', 'avenue', 786, R, 0.9, Q],
  ['laundry', 'avenue', 96, L, 9], ['cat', 'avenue', 477, L, 1], ['cat', 'avenue', 345, L, 1.4], ['gnome', 'avenue', 424, L, 2.2], ['gnome', 'avenue', 426.4, L, 2.6], ['birdHouse', 'avenue', 356, L, 2], ['pillar', 'avenue', 764, L, 2.4],
];
export const seen: readonly Item[] = lines.map(([kind, name, d, side, behind, turned = 0], n) => {
  const road = roads[name], p = along(road, d, side * (halfAt(road, d) + TRACK + WALK + behind));
  return { kind, x: p.x, z: p.z, y: 0, angle: p.angle + (side > 0 ? Math.PI : 0) + turned, seed: 7001 + n * 131 };
});
