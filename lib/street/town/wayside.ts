// The large trees and the thickets that one goes by on the way to the Lidl, each where it was seen
// in pictures taken in the street. The map has trees as well, but not which of them one
// remembers: the firs behind the plank fence, the lime by the gateposts, the pines in the bend.
import { along, halfAt, roads, TRACK, WALK, type RoadName } from './roads';
import type { Leaf, Tree } from './tiles';

const L = -1, R = 1;
// What it is and how high, along which road and how far, on which side (1: on the right going
// to the Lidl), and how far behind the pavement the trunk is.
type Line = readonly [kind: Leaf, height: number, road: RoadName, d: number, side: 1 | -1, behind: number];
// The same all along a stretch, every so many metres, no two alike.
const stretch = (kind: Leaf, height: number, road: RoadName, from: number, to: number, every: number, side: 1 | -1, behind: number): Line[] =>
  Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, i) => [kind, height * (0.8 + 0.08 * ((i * 3) % 6)), road, from + i * every + 0.5 * ((i * 5) % 3), side, behind + 0.4 * ((i * 2) % 3)]);
const lines: readonly Line[] = [
  // Past the corner: a fir over the hedge, and a chestnut in front of the flats' car park.
  ['spruce', 14, 'avenue', 41, R, 3.4], ['fruit', 5.4, 'avenue', 33, L, 3.2], ['round', 9.4, 'avenue', 105, R, 3.6], ['fruit', 4.4, 'avenue', 117, R, 2.6], ['round', 8, 'avenue', 74, R, 4],
  // In front of the flats two young ones, and across from them the thicket of the allotments.
  ['round', 5.2, 'avenue', 188, L, 1.9], ['round', 5.4, 'avenue', 166, L, 1.9],
  ...stretch('bush', 3, 'avenue', 163, 236, 5.4, R, 1.9), ['fruit', 5.6, 'avenue', 171, R, 3.6], ['birch', 8.5, 'avenue', 204, R, 4], ['fruit', 5, 'avenue', 221, R, 3.6],
  // The dark one that hangs over the hedge before the bend, and gardens that have grown together.
  ['spruce', 12.5, 'avenue', 247.5, R, 3.6], ['column', 10, 'avenue', 251, R, 3.4], ['fruit', 5.4, 'avenue', 240, L, 3], ['fruit', 5, 'avenue', 249, L, 3.4], ['round', 7.6, 'avenue', 259, L, 4],
  // The pines in the bend.
  ['pine', 16, 'avenue', 322, R, 4.4], ['pine', 12.5, 'avenue', 328, R, 6], ['birch', 7, 'avenue', 315.5, R, 3], ['round', 8.6, 'avenue', 288, R, 4], ['round', 9.4, 'avenue', 296, L, 4.4], ['pine', 11, 'avenue', 317, L, 6],
  ...stretch('bush', 2, 'avenue', 313, 333, 4, R, 1.6),
  // Firs in a row before the zebra, and what flowers after it.
  ['spruce', 12, 'avenue', 368, R, 3.2], ['spruce', 10.5, 'avenue', 373, R, 3.6], ['spruce', 11.5, 'avenue', 378, R, 3.2], ['fruit', 6.4, 'avenue', 394, R, 3], ['fruit', 5.4, 'avenue', 407, R, 2.8], ['round', 7.4, 'avenue', 399, L, 4], ['bush', 2.4, 'avenue', 372, L, 1.6],
  // Tall over the planks.
  ['spruce', 14, 'avenue', 443, R, 3.4], ['spruce', 12, 'avenue', 448, R, 4], ['pine', 14.5, 'avenue', 454, R, 3.6], ['spruce', 13, 'avenue', 461, R, 3.4], ['round', 8.4, 'avenue', 447, L, 3.6], ['spruce', 10, 'avenue', 496, L, 5],
  // A walnut and its neighbours that reach out over the pavement.
  ['round', 9.6, 'avenue', 515, R, 3.8], ['round', 8.8, 'avenue', 524, R, 3.4], ['round', 9.8, 'avenue', 533, R, 3.8], ['round', 8.4, 'avenue', 564, R, 3.6], ['birch', 9, 'avenue', 572, R, 4],
  // The lime by the gateposts.
  ['round', 13, 'avenue', 633, R, 4.8], ['fruit', 5, 'avenue', 625, R, 2.6], ['fruit', 5.2, 'avenue', 637, L, 2.8], ['fruit', 4.6, 'avenue', 646, L, 2.8],
  ['fruit', 5.6, 'avenue', 740, L, 3.2], ['round', 9, 'avenue', 713, R, 5], ['round', 11.4, 'avenue', 802, R, 4.6], ['round', 10.6, 'avenue', 813, R, 4.6],
  // The woods along the allé, right up to its low white rail, and a tree over the fence across.
  ['pine', 13.5, 'allé', 43, R, 5], ['pine', 14.5, 'allé', 52, R, 4], ['birch', 10.5, 'allé', 58, R, 3], ['pine', 12.5, 'allé', 64, R, 5], ['birch', 9.5, 'allé', 71, R, 3], ['pine', 13, 'allé', 78, R, 4.4],
  ...stretch('bush', 2.5, 'allé', 40, 80, 5, R, 1.7), ['fruit', 7, 'allé', 63, L, 3.4], ['fruit', 6, 'allé', 74, L, 3.4],
];
export const wayside: readonly Tree[] = lines.map(([kind, height, name, d, side, behind]) => {
  const road = roads[name], { x, z } = along(road, d, side * (halfAt(road, d) + TRACK + WALK + behind));
  return { kind, x, z, height };
});
