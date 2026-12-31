// The town past the edge of the square, as tiles that are built when somebody comes near:
// see `Beyond` in lib/street/render/mesh.ts for who asks for them. What is where on a tile is
// in lib/street/town/, and how it looks is in the files beside this one.
import { land, COLUMNS, EDGE, GRID, NORTH, ROWS } from '@/lib/street/land';
import { Model, type Beyond, type Mesh } from '@/lib/street/render';
import { floor } from '@/lib/street/town/crossings';
import { SIDE, tileOf } from '@/lib/street/town/tiles';
import { deadEnd } from './deadend';
import { creek, ditch } from './town/creek';
import { hedges, woods } from './town/gardens';
import { crossingGround, gardenPaths, grass, mainRoads, sideStreets } from './town/ground';
import { home } from './town/homes';
import { footZebras, kerbside } from './town/kerbside';
import { carPark, cars, corner, parkedIn, shop } from './town/lidl';
import { bays } from './town/pizzeria';
import { railway } from './town/railway';
import { station } from './town/station';
import { footTunnel, gate, tunnel } from './town/tunnel';

const WEST = EDGE - GRID * (COLUMNS - 1), SOUTH = NORTH + GRID * (ROWS - 1);

// So many houses, hedges, trees or parked cars are built in one step.
const HOUSES = 3, HEDGES = 8, TREES = 20, CARS = 4;
const few = <T>(list: readonly T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// Every step is a part of the work, and none takes long: whoever builds may leave off
// between any two of them, and is told how many faces there are by then. The mesh is
// complete when it is handed over at the end. A step of more than some 400 faces is one
// that is seen on the television: tests/street-render-parts.test.mjs counts them.
export function* buildTile(i: number, j: number, night: boolean): Generator<number, Mesh> {
  const mesh: Mesh = [];
  mesh.land = land;
  const m = new Model(mesh), tile = tileOf(i + ',' + j);
  const here = (x: number, z: number) => Math.floor(x / SIDE) === i && Math.floor(z / SIDE) === j;
  // What stands along the roads is asked for by the piece of a tile, of 4 x 4.
  const pieces = Array.from({ length: 16 }, (_, n) => (x: number, z: number) => Math.floor((4 * x) / SIDE) === 4 * i + (n & 3) && Math.floor((4 * z) / SIDE) === 4 * j + (n >> 2));
  // One of them after the other, with a rest after each that had anything to build.
  function* bit(build: (piece: (x: number, z: number) => boolean) => void) {
    for (const piece of pieces) {
      const before = mesh.length;
      build(piece);
      if (mesh.length > before) yield mesh.length;
    }
  }
  grass(m, i, j, ditch);
  yield mesh.length;
  yield* bit((piece) => mainRoads(m, piece));
  crossingGround(m, here);
  sideStreets(m, tile);
  gardenPaths(m, here);
  yield mesh.length;
  for (const work of [creek, railway, tunnel, gate, footTunnel]) yield* bit((piece) => work(m, piece, night));
  for (const part of deadEnd(m, (x, z) => x < EDGE && here(x, z), night)) {
    void part;
    yield mesh.length;
  }
  for (const some of few(tile.houses, HOUSES)) {
    for (const o of some) home(m, o, night);
    yield mesh.length;
  }
  for (const some of few(tile.hedges, HEDGES)) {
    hedges(m, some);
    yield mesh.length;
  }
  for (const some of few(tile.trees, TREES)) {
    woods(m, some);
    yield mesh.length;
  }
  yield* bit((piece) => {
    kerbside(m, piece, night);
    footZebras(m, piece, night);
  });
  for (const work of station) yield* bit((piece) => work(m, piece, night));
  // The cars at the Lidl, and then the rest of it in steps of its own.
  for (const some of few(parkedIn(here), CARS)) {
    cars(m, some);
    yield mesh.length;
  }
  if (here(corner.x, corner.z)) {
    carPark(m, night);
    yield mesh.length;
    bays(m);
    yield mesh.length;
    shop(m, night);
  }
  return mesh;
}

export const town = (night: boolean): Beyond => ({
  side: SIDE,
  // The lawn between two roads, or a roof along the railway.
  over: 75,
  edge: EDGE,
  floor,
  holds: (i, j) => i * SIDE < EDGE && (i + 1) * SIDE > WEST && (j + 1) * SIDE > NORTH && j * SIDE < SOUTH,
  build: (i, j) => buildTile(i, j, night),
});
