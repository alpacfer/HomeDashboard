// The town between the square and the Lidl, a square tile at a time: what stands on each
// is read out of ./map only when somebody comes near it.
import { one, two, UNIT } from './code';
import * as grounds from './grounds';
import { tiles } from './map';
import { wayside } from './wayside';

export const SIDE = 128;

type Spot = { x: number; z: number };
// A house, or a slice of a large one: the middle of it, width and depth. Its front looks
// along its own +z, at the street. `near` is one that is seen from close by.
export type House = Spot & { w: number; d: number; angle: number; style: Style; near: boolean };
export const styles = ['shed', 'garage', 'bungalow', 'cottage', 'villa', 'cube', 'terrace', 'flats', 'offices'] as const;
export type Style = (typeof styles)[number];
// What runs along the edge of a garden, from this place on. Only those that were set by hand
// (./grounds) say how high they are, and which of its colours it has.
export type Hedge = Spot & { length: number; angle: number; kind: Fence; height?: number; luck?: number };
export const fences = ['low', 'hedge', 'tall', 'pickets', 'boards', 'stones', 'iron'] as const;
export type Fence = (typeof fences)[number];
// From the road into a garden.
export type Drive = Spot & { angle: number; length: number };
export type Tree = Spot & { kind: Leaf; height: number };
export const leaves = ['fruit', 'round', 'birch', 'pine', 'spruce', 'column', 'bush', 'slim'] as const;
export type Leaf = (typeof leaves)[number];
// A piece of a side street, and half the width of its asphalt.
export type Lane = Spot & { length: number; angle: number; half: number; kind: 'street' | 'path' };
export type Lot = Spot & { w: number; d: number; angle: number };
export type Tile = { houses: House[]; hedges: Hedge[]; drives: Drive[]; trees: Tree[]; lanes: Lane[]; lots: Lot[] };

export const keyOf = (x: number, z: number) => Math.floor(x / SIDE) + ',' + Math.floor(z / SIDE);
export const keys = Object.keys(tiles);

const turn = (text: string, at: number) => two(text, at) * UNIT.angle, size = (text: string, at: number) => two(text, at) * UNIT.size;
const empty = ['', '', '', '', '', ''];
// What was set by hand, by the tile it is on.
const byTile = <T extends Spot>(list: readonly T[]) => {
  const found = new Map<string, T[]>();
  for (const o of list) {
    const key = keyOf(o.x, o.z), here = found.get(key);
    if (here) here.push(o);
    else found.set(key, [o]);
  }
  return (key: string) => found.get(key) ?? [];
};
const planted = byTile([...grounds.trees, ...wayside]), clipped = byTile(grounds.hedges), ways = byTile(grounds.lanes);
export function tileOf(key: string): Tile {
  const [i, j] = key.split(',').map(Number), all = tiles[key] ?? empty;
  const list = <T>(layer: number, signs: number, rest: (text: string, at: number) => T) => {
    const text = all[layer], found: (Spot & T)[] = [];
    for (let at = 0; at < text.length; at += signs)
      found.push({ x: i * SIDE + two(text, at) * UNIT.place, z: j * SIDE + two(text, at + 2) * UNIT.place, ...rest(text, at + 4) });
    return found;
  };
  return {
    houses: list(0, 11, (text, at) => {
      const code = one(text, at + 6);
      return { w: size(text, at), d: size(text, at + 2), angle: turn(text, at + 4), style: styles[code >> 1], near: code % 2 === 1 };
    }),
    hedges: [...list(1, 9, (text, at) => ({ length: size(text, at), angle: turn(text, at + 2), kind: fences[one(text, at + 4)] })), ...clipped(key)],
    drives: list(2, 7, (text, at) => ({ angle: turn(text, at), length: one(text, at + 2) * UNIT.deep })),
    trees: [...list(3, 6, (text, at) => ({ kind: leaves[one(text, at)], height: one(text, at + 1) * UNIT.deep })), ...planted(key)],
    lanes: [...list(4, 10, (text, at) => ({
      length: size(text, at), angle: turn(text, at + 2), half: one(text, at + 4) * UNIT.size, kind: one(text, at + 5) ? 'path' as const : 'street' as const,
    })), ...ways(key)],
    lots: list(5, 10, (text, at) => ({ w: size(text, at), d: size(text, at + 2), angle: turn(text, at + 4) })),
  };
}
