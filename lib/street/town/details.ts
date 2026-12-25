// The small things of the town: what stands where, a square of 32 m at a time. Nothing of it
// is written into the map: it is reckoned from the houses, the hedges and the drives there
// when a camera comes near, and is always the same. See docs/DETAILS.md.
//
//   details/sizes      what there is, how large, and from how far off one sees it
//   details/yards      what a garden has, in front and behind, and beside its drive
//   details/streetside along the pavements and in the roads
//   details/seen       single things where they stand in Street View
//   details/shopfront  in front of the Lidl
//   details/room       where there is room
//
// A garden belongs to the cell that its house is in, however far it reaches: some 20 m.
import { EDGE } from '../land';
import { chances, seedOf } from './plots';
import { sizes, type Ring } from './details/sizes';
import { garden, type Item } from './details/yards';
import { Room, tileAt } from './details/room';
import { seen } from './details/seen';
import { shopfront } from './details/shopfront';
import { streetside } from './details/streetside';
import { SIDE, type Hedge, type House, type Tree } from './tiles';

export type { Item } from './details/yards';
export { kinds, sizes, type Kind, type Ring, type Size } from './details/sizes';
export const CELL = 32;
// How far from its cell something may stand at the most.
export const OVERHANG = 24;
// From how far off a cell is there in each of its levels, from the nearest point of it. The
// first reaches less than a hundred metres: a garden that far away is as it always was.
export const REACH = [92, 44, 16] as const;
export function levelAt(i: number, j: number, x: number, z: number): Ring | 0 {
  const away = Math.hypot(Math.max(0, i * CELL - x, x - (i + 1) * CELL), Math.max(0, j * CELL - z, z - (j + 1) * CELL));
  return away < REACH[2] ? 3 : away < REACH[1] ? 2 : away < REACH[0] ? 1 : 0;
}
export type Plan = { items: Item[]; houses: House[]; hedges: Hedge[]; trees: Tree[] };

// Those that are laid out once, by the cell they are in.
const byCell = <T extends { x: number; z: number }>(list: readonly T[]) => {
  const cells = new Map<string, T[]>();
  for (const o of list) {
    const key = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL);
    (cells.get(key) ?? cells.set(key, []).get(key)!).push(o);
  }
  return (i: number, j: number) => cells.get(i + ',' + j) ?? [];
};
const there = byCell(seen), front = byCell(shopfront), beside = byCell(streetside);

export const inCell = (i: number, j: number) => (o: { x: number; z: number }) => Math.floor(o.x / CELL) === i && Math.floor(o.z / CELL) === j;
export function* planOf(i: number, j: number): Generator<void, Plan> {
  const here = inCell(i, j), items: Item[] = [], tile = tileAt(Math.floor(((i + 0.5) * CELL) / SIDE), Math.floor(((j + 0.5) * CELL) / SIDE));
  const houses = tile.houses.filter(here), hedges = tile.hedges.filter((o) => here({ x: o.x + (o.length / 2) * Math.cos(o.angle), z: o.z + (o.length / 2) * Math.sin(o.angle) })), trees = tile.trees.filter(here);
  const alone = there(i, j), fixed = front(i, j), along = beside(i, j);
  if ((!houses.length && !alone.length && !fixed.length && !along.length && !hedges.length) || i * CELL >= EDGE) return { items, houses, hedges, trees };
  const room = new Room((i + 0.5) * CELL, (j + 0.5) * CELL, CELL / 2 + OVERHANG);
  yield;
  for (const o of alone) {
    const { w, d } = sizes[o.kind], at = room.nearby(o.x, o.z, o.angle, w, d);
    if (!at) continue;
    items.push({ ...o, ...at });
    room.fill(at.x, at.z, o.angle, w, d);
  }
  items.push(...fixed);
  for (const o of along) if (o.open ? !room.mouth(o.x, o.z, 0.6) : o.kind !== 'bollard' || !room.inDrive(o.x, o.z)) items.push(o);
  yield;
  for (const o of houses) if (o.style !== 'shed' && o.style !== 'garage') {
    garden(o, room, items);
    yield;
  }
  // Tufts at the foot of a hedge, where nobody mows, and leaves under a tree.
  for (const o of hedges) {
    const { rng } = chances(seedOf(o));
    for (let u = 1.5 * rng(); u < o.length; u += 1.6 + 3.4 * rng()) {
      const side = rng() < 0.7 ? 1 : -1, x = o.x + u * Math.cos(o.angle) - side * 0.42 * Math.sin(o.angle), z = o.z + u * Math.sin(o.angle) + side * 0.42 * Math.cos(o.angle);
      if (room.behind(x, z) > -0.2 && !room.mouth(x, z, 0)) items.push({ kind: 'tuft', x, z, y: 0, angle: o.angle, seed: Math.floor(rng() * 1e9) });
    }
  }
  for (const o of trees) if (o.kind === 'round' || o.kind === 'birch' || o.kind === 'fruit') {
    const { rng } = chances(seedOf(o));
    for (let n = 0; n < 2; n++) {
      const a = 2 * Math.PI * rng(), r = 0.6 + o.height * 0.25 * rng(), x = o.x + r * Math.cos(a), z = o.z + r * Math.sin(a);
      if (room.behind(x, z) > 1.3) items.push({ kind: 'litter', x, z, y: 0, angle: a, seed: Math.floor(rng() * 1e9) });
    }
  }
  return { items, houses, hedges, trees };
}
