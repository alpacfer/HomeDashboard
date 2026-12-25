// One cell of the small things, as a mesh, in one of three levels: how near a camera is.
//
//   1  what is a metre or more, each in its plain form
//   2  and what is smaller
//   3  all of it in the form for close by, with what lies on the ground, and the houses,
//      hedges and trees there dressed for it
//
// It is built a little at a time, as the tiles of the town are.
import { land } from '@/lib/street/land';
import { Model, type Mesh } from '@/lib/street/render';
import { planOf, sizes, type Item, type Plan, type Ring } from '@/lib/street/town/details';
import { draw } from '../details';
import { hedge, house, tree } from './closer';
import { named } from './pavement';

// So many faces are built between two rests.
const REST = 90;
export function* buildCell(i: number, j: number, level: Ring, night: boolean): Generator<void, Mesh> {
  const mesh: Mesh = [];
  mesh.land = land;
  return yield* fill(mesh, yield* planOf(i, j), level, night);
}
export function* fill(mesh: Mesh, { items, houses, hedges, trees }: Plan, level: Ring, night: boolean): Generator<void, Mesh> {
  const m = new Model(mesh), rich = level === 3;
  let rested = 0;
  const tired = () => mesh.length - rested > REST && ((rested = mesh.length), true);
  for (const o of items) {
    if (sizes[o.kind].ring > level) continue;
    set(m, o, rich, night);
    if (tired()) yield;
  }
  if (!rich) return mesh;
  for (const o of hedges) {
    hedge(m, o);
    if (tired()) yield;
  }
  for (const o of trees) {
    tree(m, o);
    if (tired()) yield;
  }
  for (const o of houses) {
    house(m, o, night);
    yield;
  }
  return mesh;
}
// What lies flat follows the ground, and what stands on it stands upright on its own height.
function set(m: Model, o: Item, rich: boolean, night: boolean) {
  const p = m.at(o.x, o.y, o.z, o.angle), stands = sizes[o.kind].h > 0.1 ? p.level() : p;
  if (o.kind === 'streetName') named(stands, o.name ?? '', rich);
  else draw(stands, o.kind, o.seed, rich, night);
}
