// The small things of the town: what stands where. Nothing of it is written into the map: it
// is reckoned from the houses, the hedges and the drives there when a camera comes near, and
// is always the same. See docs/DETAILS.md.
//
//   details/sizes      what there is, how large, and from how far off one sees it
//   details/yards      what a garden has, in front and behind, and beside its drive
//   details/streetside along the pavements and in the roads
//   details/seen       single things where they stand in Street View
//   details/shopfront  in front of the Lidl
//   details/stationfront  in front of the station, behind it, and under the trees at the corner
//   details/square     in the gardens round the square, which no tile knows of
//   details/room       where there is room
//
// It is reckoned a square of 32 m at a time, with every garden whose house is in it, however
// far that reaches: some 20 m.
import { EDGE } from '../land';
import { chances, seedOf } from './plots';
import { garden, type Item } from './details/yards';
import { Room, tileAt } from './details/room';
import { seen } from './details/seen';
import { shopfront } from './details/shopfront';
import { sizes } from './details/sizes';
import { stationfront } from './details/stationfront';
import { square } from './details/square';
import { streetside } from './details/streetside';
import { SIDE, type Hedge } from './tiles';

export type { Item } from './details/yards';
export { kinds, sizes, type Kind, type Ring, type Size } from './details/sizes';
export const CELL = 32;
// How far from its cell something may stand at the most.
export const OVERHANG = 24;

// Those that are laid out once, by the cell they are in.
const byCell = <T extends { x: number; z: number }>(list: readonly T[]) => {
  const cells = new Map<string, T[]>();
  for (const o of list) {
    const key = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL);
    (cells.get(key) ?? cells.set(key, []).get(key)!).push(o);
  }
  return (i: number, j: number) => cells.get(i + ',' + j) ?? [];
};
const there = byCell(seen), front = byCell([...shopfront, ...stationfront]), beside = byCell(streetside), home = byCell(square);

// Whoever builds may leave off after each of the steps. What they take is said in faces that
// could have been built in the same time.
const READING = 20, GARDEN = 60;
export function* planOf(i: number, j: number): Generator<number, readonly Item[]> {
  const here = (o: { x: number; z: number }) => Math.floor(o.x / CELL) === i && Math.floor(o.z / CELL) === j;
  if (i * CELL >= EDGE) return home(i, j);
  const items: Item[] = [], tile = tileAt(Math.floor(((i + 0.5) * CELL) / SIDE), Math.floor(((j + 0.5) * CELL) / SIDE));
  const houses = tile.houses.filter((o) => here(o) && o.style !== 'shed' && o.style !== 'garage'), trees = tile.trees.filter(here);
  const hedges = tile.hedges.filter((o) => here({ x: o.x + (o.length / 2) * Math.cos(o.angle), z: o.z + (o.length / 2) * Math.sin(o.angle) }));
  const alone = there(i, j), fixed = front(i, j), along = beside(i, j);
  if ((!houses.length && !alone.length && !fixed.length && !along.length && !hedges.length)) return items;
  const room = new Room((i + 0.5) * CELL, (j + 0.5) * CELL, CELL / 2 + OVERHANG);
  yield READING;
  for (const o of alone) {
    const { w, d } = sizes[o.kind], at = room.nearby(o.x, o.z, o.angle, w, d);
    if (!at) continue;
    items.push({ ...o, ...at });
    room.fill(at.x, at.z, o.angle, w, d);
  }
  items.push(...fixed);
  for (const o of along) if (o.open ? !room.mouth(o.x, o.z, 0.6) : o.kind !== 'bollard' || !room.inDrive(o.x, o.z)) items.push(o);
  yield READING;
  for (const o of houses) {
    garden(o, room, items);
    yield GARDEN;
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
  return items;
}

// The houses, hedges and trees of the map in a square of ground, for whoever dresses them.
// Of the hedges those that may come into it, some of which start in the next tile.
const LONGEST = 40;
export function besides(west: number, north: number, side: number) {
  const tile = tileAt(Math.floor((west + side / 2) / SIDE), Math.floor((north + side / 2) / SIDE)), hedges: Hedge[] = [];
  const here = (o: { x: number; z: number }) => o.x >= west && o.x < west + side && o.z >= north && o.z < north + side;
  for (let j = Math.floor((north - LONGEST) / SIDE); j * SIDE < north + side + LONGEST; j++) for (let i = Math.floor((west - LONGEST) / SIDE); i * SIDE < west + side + LONGEST; i++)
    for (const o of tileAt(i, j).hedges) if (Math.abs(o.x - west - side / 2) < LONGEST + side && Math.abs(o.z - north - side / 2) < LONGEST + side) hedges.push(o);
  return { houses: tile.houses.filter(here), trees: tile.trees.filter(here), hedges };
}

// What has been reckoned once is kept: to do so takes as long as to build a whole garden, and
// five layers ask for it. There are fewer than nine hundred of these squares, with some ten
// thousand things in all of them.
const known = new Map<number, readonly Item[]>();
// What stands in a square of ground, whichever garden it belongs to.
export function* gather(west: number, north: number, side: number): Generator<number, Item[]> {
  const found: Item[] = [];
  let cost = 0;
  for (let j = Math.floor((north - OVERHANG) / CELL); j * CELL < north + side + OVERHANG; j++) for (let i = Math.floor((west - OVERHANG) / CELL); i * CELL < west + side + OVERHANG; i++) {
    const key = (i + 512) * 1024 + j + 512;
    let items = known.get(key);
    if (!items) {
      const steps = planOf(i, j);
      let step = steps.next();
      for (; !step.done; step = steps.next()) yield (cost += step.value);
      known.set(key, (items = step.value));
    }
    for (const o of items) if (o.x >= west && o.x < west + side && o.z >= north && o.z < north + side) found.push(o);
  }
  return found;
}
