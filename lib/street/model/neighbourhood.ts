// Where everything stands. neighbourhood() draws the whole place once for day
// and once for night, and hands the caller what can be bumped into. A new
// building is a function in a file of its own, called from district() here.
//
// Faces are drawn in the order they are added. The colours of the houses come
// from one seeded stream, `rng`, so whatever draws from it goes last in
// district() or it changes the ones after it.
//
// The mesh carries the slope of the land, so heights here are above the ground. A floor
// that is higher than the roads ends at their kerbs, however far it reaches: see ./kerbs.

import { land } from '@/lib/street/land';
import { Model, type Mesh } from '@/lib/street/render';
import { fronts, market, stations } from '@/lib/street/plan';
import { CROSS, EAST } from '@/lib/street/traffic';
import { random, asphalt, paving } from './materials';
import { type Actor, obstacle } from './actor';
import { corner } from './corner';
import { carPark } from './carpark';
import { oppositeBlock } from './opposite';
import { angledParking, houses, schoolGrounds, sportsGround, yellowHouse } from './surroundings';
import { gym } from './gym';
import { EDGE } from '@/lib/street/land';
import { deadEnd } from './deadend';
import { courtFlats } from './kongelysvej';
import { fuelStations } from './fuel';
import { streetLamps } from './furniture';
import { hedgeRows, plantTrees, shrubBeds } from './greenery';
import { layOut } from './ground';
import { pave, setKerbs } from './kerbs';
import { roads } from './roads';
import { roadSigns } from './signs';
import { pizzeria } from './pizzeria';
import { keepAside } from './details/aside';
import { details } from './details/cell';
import { town } from './town';

// The forecourts reach the kerb of Lyngbyvej too, and cross the pavement of
// Kildegårdsvej by dropped kerbs.
function driveways(m: Model, east: Model) {
  m.floor(EAST + 7.85, 0.072, -30, 12, 45, 0xaaa493, asphalt);
  m.floor(EAST + 7.85, 0.072, 52, 13, 36, 0xaaa493, asphalt);
  const [circleK] = stations;
  east.floor(circleK.x + circleK.forecourt[0] - 9, 0.074, -18.2, 30, 8.2, 0xaaa493, asphalt);
  east.floor(76, 0.074, 10, 40, 10, 0xaaa493, asphalt);
}

function district(m: Model, night: boolean, assets?: Actor[]) {
  // Along Kildegårdsvej, which the plots on that side are square to.
  const east = m.at(0, 0, 0, CROSS);
  const rng = random(227);
  houses(m, night, rng, assets);
  driveways(m, east);
  angledParking(m, assets);
  fuelStations(east, night, assets);
  schoolGrounds(m, east);
  sportsGround(m);
  yellowHouse(m, night, assets);
  courtFlats(m, night, assets);
  for (const part of deadEnd(m, (x) => x >= EDGE, night, assets)) void part;
  gym(m, night, assets);
  oppositeBlock(m, night);
  shrubBeds(m, assets);
  pizzeria(m, night, assets);
  hedgeRows(m, assets);
}

// The paving round the corner block, out to the kerbs.
function pavements(m: Model) {
  const grey = 0xb5ab9b, side = fronts.ellegardsvej;
  m.floor(-10.4, 0.155, -84, 3, 63, grey, paving);
  m.at(side.x, 0, side.z, side.angle).floor(-2, 0.149, -0.8, side.length + 4, 6.6, grey, paving);
  m.at(market.x, 0, market.z, market.angle).floor(-2, 0.162, -1.5, 9, 6, 0xbeb5a5, paving);
  // The corners of the square, behind the zebras.
  m.floor(-14, 0.14, -21, 7, 12, grey, paving);
  m.floor(46.6, 0.14, 38, 14, 14.5, grey, paving);
  // In front of Røverkøb and along the pavement to Baldrianvej.
  m.floor(-23, 0.149, -4, 15.2, 47, grey, paving);
  // On the far side of the cycle tracks, along the gardens. At a stop of +Way the
  // track goes round behind the island, and the pavement behind that.
  const strip = (x: number, z: number, w: number, d: number) => m.floor(x, 0.145, z, w, d, 0xbdb7a5, paving);
  for (const [from, to] of [[-250, -104], [112, 250]]) strip(-9.5, from, 2.2, to - from);
  strip(-9.5, 50, 2.2, 7);
  strip(-11.8, 56, 2.2, 21);
  strip(-9.7, 76, 2.4, 3);
  for (const [from, to] of [[-250, -103], [-91, -26], [-1, 21], [44, 250]]) strip(46.8, from, 2.1, to - from);
  strip(49.1, -26, 2, 25);
}

export function neighbourhood(night: boolean, assets?: Actor[]) {
  const mesh: Mesh = [];
  mesh.land = land;
  mesh.beyond = town(night);
  mesh.close = [...details(night), ...keepAside(mesh)];
  const m = new Model(mesh);
  pave(m);
  const laid = mesh.length;
  roads(m, night, assets);
  district(m, night, assets);
  for (const f of [market, ...Object.values(fronts)]) {
    const centre = f.at(f.length / 2, -0.21);
    obstacle(assets, m.at(centre.x, 0, centre.z, f.angle), f.length, 0.42);
  }
  pavements(m);
  corner(m, night, assets);
  carPark(m, assets);
  plantTrees(m, assets);
  streetLamps(m, night, assets);
  roadSigns(m, assets);
  setKerbs(mesh, laid);
  if (assets) layOut(assets, mesh);
  return mesh;
}
