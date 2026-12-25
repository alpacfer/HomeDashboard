// The small things as the renderer wants them: five layers of square cells that are built
// when a camera comes near and forgotten when it has gone.
//
//   far     the largest things of a garden, plain, to 140 m
//   wide    what is a metre or more, plain, to 100 m
//   middle  what is smaller, plain, to 48 m
//   close   all of it as it is close by, and the hedges dressed for it, to 20 m
//   dressed what a house and a tree have more from close by, to 20 m
//
// Within its layer every thing has a distance of its own, by how large it is, and comes in
// dot by dot. The dots that its plain form gives up are those that the other one takes.
import { EDGE, land, COLUMNS, GRID, NORTH, ROWS } from '@/lib/street/land';
import { Model, type Fade, type Layer, type Mesh } from '@/lib/street/render';
import { besides, gather, OVERHANG, type Item } from '@/lib/street/town/details';
import { CLOSE, closeFrom, FAR, isLarge, MIDDLE, seenFrom, sizes, WIDE, type Size } from '@/lib/street/town/details/sizes';
import { plotOf } from '@/lib/street/town/plots';
import { draw } from '../details';
import { pieces } from './aside';
import { fronts, hedge, lengths, tree } from './closer';
import { named } from './pavement';
import { planted, woods } from './planted';
import { villas } from './villas';

// So many faces are built between two rests.
const REST = 90;
const WEST = EDGE - GRID * (COLUMNS - 1), SOUTH = NORTH + GRID * (ROWS - 1);

// The town, and the square east of it.
const EAST = 160;
const holds = (side: number) => (i: number, j: number) => i * side < EAST && (i + 1) * side > WEST - OVERHANG && (j + 1) * side > NORTH - OVERHANG && j * side < SOUTH + OVERHANG;
// No thing reaches farther from its place than this, nor does a length of hedge.
const OVER = 5;
const things = (side: number, reach: number, wanted: (size: Size) => boolean, rich: boolean, night: boolean): Layer => ({
  side, reach, over: OVER, holds: holds(side),
  *build(i, j) {
    const mesh: Mesh = [], m = new Model(mesh), finding = gather(i * side, j * side, side);
    mesh.land = land;
    let spent = 0, rested = 0, found = finding.next();
    for (; !found.done; found = finding.next()) yield (spent = found.value);
    const rest = () => spent + (rested = mesh.length);
    for (const o of found.value) {
      const size = sizes[o.kind];
      if (!wanted(size)) continue;
      set(m, o, size, rich, night);
      if (mesh.length - rested > REST) yield rest();
    }
    if (rich) for (const o of besides(i * side, j * side, side).hedges) for (const [from, to] of lengths(o)) {
      const u = (from + to) / 2, x = o.x + u * Math.cos(o.angle), z = o.z + u * Math.sin(o.angle), start = mesh.length;
      if (Math.floor(x / side) !== i || Math.floor(z / side) !== j) continue;
      hedge(m, o, from, to);
      come(mesh, start, { x, y: land(x, z) + 0.8, z, from: 0, to: CLOSE });
      if (mesh.length - rested > REST) yield rest();
    }
    if (rich) for (const o of planted) if (Math.floor(o.x / side) === i && Math.floor(o.z / side) === j) {
      const start = mesh.length;
      o.build(m);
      come(mesh, start, { x: o.x, y: land(o.x, o.z) + 0.8, z: o.z, from: 0, to: CLOSE });
      if (mesh.length - rested > REST) yield rest();
    }
    return mesh;
  },
});

export const details = (night: boolean): readonly Layer[] => [
  things(64, FAR, isLarge, false, night),
  things(32, WIDE, (size) => size.ring === 1 && !isLarge(size), false, night),
  things(32, MIDDLE, (size) => size.ring === 2, false, night),
  things(16, CLOSE, () => true, true, night),
  dressed(32, CLOSE, night),
];

// What lies flat follows the ground, and what stands on it stands upright on its own height.
function set(m: Model, o: Item, size: Size, rich: boolean, night: boolean) {
  const p = m.at(o.x, o.y, o.z, o.angle), stands = size.h > 0.1 ? p.level() : p, from = m.mesh.length, near = closeFrom(size);
  if (o.kind === 'streetName') named(stands, o.name ?? '', rich);
  else draw(stands, o.kind, o.seed, rich, night);
  // Both forms go by the same place, or one would come before the other goes.
  const y = land(o.x, o.z) + o.y + Math.min(size.h, 3) / 2;
  come(m.mesh, from, rich ? { x: o.x, y, z: o.z, from: 0, to: near } : { x: o.x, y, z: o.z, from: near, to: seenFrom(size) });
}
function come(mesh: Mesh, from: number, fade: Fade) {
  for (let i = from; i < mesh.length; i++) mesh[i].fade = fade;
}

// The houses and trees of a cell. This lies over the ones of the tiles, which stay. A house
// that the tile has as four walls and a roof has no windows to put anything on.
const dressed = (side: number, reach: number, night: boolean): Layer => ({
  side, reach, over: 18, holds: holds(side),
  *build(i, j) {
    const mesh: Mesh = [], m = new Model(mesh), { houses, trees } = besides(i * side, j * side, side);
    mesh.land = land;
    for (const o of trees) {
      const start = mesh.length;
      tree(m, o);
      come(mesh, start, { x: o.x, y: land(o.x, o.z) + Math.min(o.height / 2, 3), z: o.z, from: 0, to: reach });
      if (mesh.length % REST < mesh.length - start) yield mesh.length;
    }
    for (const o of woods) if (Math.floor(o.x / side) === i && Math.floor(o.z / side) === j) {
      const start = mesh.length;
      o.build(m);
      come(mesh, start, { x: o.x, y: land(o.x, o.z) + 3, z: o.z, from: 0, to: reach });
      yield mesh.length;
    }
    let spent = 0;
    for (const o of houses) if (o.near || plotOf(o).seen) {
      let start = mesh.length;
      for (const built of fronts(m, o, night)) {
        // A front is too long to come in all at once: each piece of it does by itself.
        pieces(mesh, CLOSE, start);
        start = mesh.length;
        yield (spent += built) + start;
      }
    }
    for (const o of villas) if (Math.floor(o.x / side) === i && Math.floor(o.z / side) === j) {
      let start = mesh.length;
      for (const built of o.build(m, night)) {
        pieces(built, CLOSE, start);
        yield spent + (start = built.length);
      }
    }
    return mesh;
  },
});
