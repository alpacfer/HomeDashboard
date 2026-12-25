// The town past the edge of the square, as tiles that are built when somebody comes near:
// see `Beyond` in lib/street/render/mesh.ts for who asks for them. What is where on a tile is
// in lib/street/town/, and how it looks is in the files beside this one.
import { land, COLUMNS, EDGE, GRID, NORTH, ROWS } from '@/lib/street/land';
import { Model, type Beyond, type Mesh } from '@/lib/street/render';
import { floor } from '@/lib/street/town/crossings';
import { SIDE, tileOf } from '@/lib/street/town/tiles';
import { hedges, odds, woods } from './town/gardens';
import { crossingGround, grass, mainRoads, sideStreets } from './town/ground';
import { home } from './town/homes';
import { footZebras, kerbside } from './town/kerbside';
import { lidlGround } from './town/lidl';
import { railway } from './town/railway';
import { station } from './town/station';
import { footTunnel, gate, tunnel } from './town/tunnel';

const WEST = EDGE - GRID * (COLUMNS - 1), SOUTH = NORTH + GRID * (ROWS - 1);

// Every step is a part of the work, and none takes long: whoever builds may leave off
// between any two of them. The mesh is complete when it is handed over at the end.
export function* buildTile(i: number, j: number, night: boolean): Generator<void, Mesh> {
  const mesh: Mesh = [];
  mesh.land = land;
  const m = new Model(mesh), tile = tileOf(i + ',' + j);
  const here = (x: number, z: number) => Math.floor(x / SIDE) === i && Math.floor(z / SIDE) === j;
  grass(m, i, j);
  yield;
  mainRoads(m, here);
  yield;
  crossingGround(m, here);
  sideStreets(m, tile);
  yield;
  railway(m, here);
  tunnel(m, here, night);
  gate(m, here);
  footTunnel(m, here);
  yield;
  for (const [n, o] of tile.houses.entries()) {
    home(m, o, night);
    if (n % 4 === 3) yield;
  }
  hedges(m, tile.hedges);
  yield;
  woods(m, tile.trees);
  yield;
  kerbside(m, here, night);
  footZebras(m, here, night);
  yield;
  station(m, here, night);
  yield;
  lidlGround(m, here, night);
  odds(m, tile);
  return mesh;
}

export const town = (night: boolean): Beyond => ({
  side: SIDE,
  edge: EDGE,
  floor,
  holds: (i, j) => i * SIDE < EDGE && (i + 1) * SIDE > WEST && (j + 1) * SIDE > NORTH && j * SIDE < SOUTH,
  build: (i, j) => buildTile(i, j, night),
});
