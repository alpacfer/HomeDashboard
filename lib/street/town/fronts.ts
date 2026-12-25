// What runs along the pavement in front of the gardens on the way to the Lidl, from Street
// View: see docs/DETAILS.md. The map has where a garden ends; this says what stands there.
import { nearest, roads, type RoadName } from './roads';
import type { Fence, Hedge } from './tiles';

// What a front is, other than what ./tiles has: sticks bound with wire, boards that lie
// between posts, thin ones with gaps, round stones and hewn ones, iron on a foot of
// concrete, a rail of steel, nothing but what grows in the bed, or nothing at all, in front
// of a shop.
export const fronts = ['paling', 'planks', 'slats', 'boulders', 'blocks', 'railing', 'rail', 'plaster', 'open', 'bare'] as const;
export type Front = Fence | (typeof fronts)[number];
// `height` of the front itself; `over` how high a hedge stands on it or right behind it.
// `colour` where it is not one of those by chance.
export type Edge = { road: RoadName; side: 1 | -1; from: number; to: number; kind: Front; height: number; over: number; colour?: number };

const GREY = 0x8d9095, RED = 0x7a3b30, WHITE = 0xefe7ce, WORN = 0x9c9484, OLIVE = 0x6b6d4a, PALE = 0xc9c3b4;
type Line = readonly [from: number, to: number, kind: Front, height: number, over?: number, colour?: number];
const table: readonly (readonly [RoadName, 1 | -1, readonly Line[]])[] = [
  // On the left going to the Lidl.
  ['avenue', -1, [
    [2, 18, 'blocks', 0.45, 0.8], [18, 26, 'rail', 0.9, 0, WHITE], [26, 40, 'paling', 1.6, 2], [40, 54, 'low', 1], [54, 72, 'planks', 1.5, 0, GREY], [80, 113, 'hedge', 1.55],
    [160, 196, 'rail', 1.05], [205, 222, 'blocks', 0.4, 0.75], [222, 263, 'hedge', 1.7], [290, 316, 'boulders', 0.5, 0.95], [316, 331, 'blocks', 0.6, 1], [334, 351, 'open', 0], [351, 376, 'open', 0],
    [384, 401, 'pickets', 1.1], [401, 416, 'hedge', 1.4], [416, 431, 'open', 0], [431, 449, 'railing', 1], [449, 465, 'blocks', 0.5, 1.5], [465, 483, 'open', 0], [483, 503, 'open', 0],
    [503, 521, 'low', 1.35], [521, 541, 'blocks', 0.4, 1.1], [541, 562, 'boulders', 0.5], [562, 600, 'boulders', 0.6, 0.95], [600, 618, 'railing', 1.2], [618, 632, 'boulders', 0.45], [632, 642, 'paling', 1.6, 1.8],
    [642, 667, 'low', 1.05], [667, 692, 'slats', 0.95, 0, WHITE], [703, 724, 'low', 1.3], [727, 762, 'low', 1.4],
  ]],
  ['avenue', 1, [
    [2, 21, 'boards', 1.6, 1.8, RED], [21, 50, 'hedge', 1.5], [50, 76, 'hedge', 1.6], [78, 106, 'hedge', 1.75], [148, 276, 'hedge', 1.85], [338, 366, 'low', 1], [366, 382, 'blocks', 0.45, 1],
    [392, 414, 'hedge', 1.95], [438, 464, 'paling', 1.9, 2.1], [464, 479, 'boulders', 0.6, 0.9], [479, 497, 'hedge', 1.9], [508, 537, 'tall', 2.3], [543, 603, 'boulders', 0.8, 1.6], [643, 667, 'blocks', 0.65, 1.2, PALE],
    [678, 702, 'hedge', 2], [703, 735, 'hedge', 1.85], [735, 762, 'low', 1.3], [788, 810, 'low', 1.4], [823, 840, 'pickets', 1.1], [858, 887, 'boards', 1.8, 1.95, WORN],
  ]],
  ['allé', -1, [
    [80, 105, 'slats', 0.95, 0, WORN], [105, 119, 'hedge', 1.6], [119, 141, 'boards', 1.6, 1.75], [143, 159, 'hedge', 1.8], [159, 180, 'pickets', 1.4], [182, 196, 'open', 0], [196, 216, 'hedge', 1.6], [233, 292, 'low', 1.2],
  ]],
  ['allé', 1, [
    [86, 111, 'boards', 1.85, 0, WORN], [158, 176, 'hedge', 1.5], [177, 187, 'planks', 1.6, 0, OLIVE], [196, 216, 'plaster', 1.6, 0, WHITE], [238, 263, 'hedge', 1.9],
  ]],
  // Shops on one side, and the pumps on the other.
  ['north', 1, [[22, 54, 'bare', 0], [100, 171, 'bare', 0]]],
  ['north', -1, [[62, 90, 'bare', 0]]],
];
export const edges: readonly Edge[] = table.flatMap(([road, side, list]) =>
  list.map(([from, to, kind, height, over = 0, colour]) => ({ road, side, from, to, kind, height, over, colour })));

// What the front that has its middle here is, if somebody looked: one that runs along the
// road right behind the pavement. Not the hedges between two gardens.
export function edgeAt(x: number, z: number, angle: number): Edge | undefined {
  for (const name of ['avenue', 'allé', 'north'] as const) {
    const road = roads[name], { d, off, away } = nearest(road, x, z);
    if (away > 16 || d < 0 || d > road.length) continue;
    const i = Math.max(0, Math.min(road.count - 1, Math.round((d / road.length) * (road.count - 1))));
    if (Math.abs(Math.cos(angle) * road.c[i] + Math.sin(angle) * road.s[i]) < 0.9) continue;
    const found = edges.find((e) => e.road === name && e.side === Math.sign(off) && d >= e.from && d < e.to);
    if (found) return found;
  }
}

// How thick each is, and how high where nobody has looked.
const sizes: Record<Front, readonly [height: number, thick: number]> = {
  low: [1.1, 0.6], hedge: [1.6, 0.75], tall: [2.2, 0.9], pickets: [1.05, 0.07], boards: [1.7, 0.08], stones: [0.6, 0.35], iron: [1.1, 0.06],
  paling: [1.8, 0.08], planks: [1.5, 0.06], slats: [0.95, 0.06], boulders: [0.6, 0.6], blocks: [0.5, 0.35], railing: [1.1, 0.06], rail: [1.05, 0.06], plaster: [1.6, 0.25], open: [0, 0], bare: [0, 0],
};
export const fenceSize = (kind: Front) => sizes[kind];

// The front there is at a hedge of the map, how high it is and what is on top of it.
export function frontOf(o: Hedge) {
  const u = o.length / 2, seen = o.height !== undefined ? undefined : edgeAt(o.x + u * Math.cos(o.angle), o.z + u * Math.sin(o.angle), o.angle), luck = o.luck ?? Math.abs(Math.round(o.x * 7 + o.z * 3));
  const kind: Front = seen?.kind ?? (o.kind === 'boards' && luck % 5 === 0 ? 'planks' : o.kind === 'pickets' && luck % 3 === 0 ? 'slats' : o.kind === 'stones' && luck % 2 ? 'boulders' : o.kind === 'iron' && luck % 2 ? 'railing' : o.kind);
  return { kind, height: o.height ?? seen?.height ?? sizes[kind][0] + (luck % 5) * 0.08, over: seen?.over ?? (kind === 'stones' || kind === 'boulders' ? 0.95 : 0), colour: seen?.colour, luck, seen: !!seen };
}
