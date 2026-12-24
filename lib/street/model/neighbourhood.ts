// Where everything stands. neighbourhood() draws the whole place once for day
// and once for night, and hands the caller what can be bumped into. A new
// building is a function in a file of its own, called from district() here.
//
// Faces are drawn in the order they are added. The colours of the houses come
// from one seeded stream, `rng`, so whatever draws from it goes last in
// district() or it changes the ones after it.
//
// The mesh carries the slope of the land, so heights here are above the ground.

import { land } from '@/lib/street/land';
import { Model, type Mesh } from '@/lib/street/render';
import { fronts, market, stations } from '@/lib/street/plan';
import { CROSS, EAST } from '@/lib/street/traffic';
import { white, random, asphalt, paving } from './materials';
import { type Actor, obstacle } from './actor';
import { corner } from './corner';
import { carPark } from './carpark';
import { oppositeBlock } from './opposite';
import { angledParking, courtFlats, gym, houses, schoolGrounds, sportsGround, yellowHouse } from './surroundings';
import { fuelStations } from './fuel';
import { streetLamps } from './furniture';
import { hedgeRows, plantTrees, shrubBeds } from './greenery';
import { roads } from './roads';
import { roadSigns } from './signs';
import { pizzeria } from './pizzeria';

// The forecourts reach the kerb of Lyngbyvej too, and cross the pavement of
// Kildegårdsvej by dropped kerbs.
function driveways(m: Model, east: Model) {
  m.floor(EAST + 7.85, 0.072, -30, 12, 45, 0xaaa493, asphalt);
  m.floor(EAST + 7.85, 0.072, 52, 13, 36, 0xaaa493, asphalt);
  const [circleK] = stations, middle = circleK.x + circleK.forecourt[0];
  east.floor(middle - 9, 0.074, -18, 30, 8, 0xaaa493, asphalt);
  for (const u of [middle + 2.4, middle + 12.4]) {
    east.floor(u, 0.154, -10.78, 5.75, 3.54, 0x928a84, asphalt);
    for (const edge of [u, u + 5.64]) east.floor(edge, 0.159, -10.78, 0.11, 3.54, white);
  }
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
  schoolGrounds(east);
  sportsGround(m);
  yellowHouse(m, night, assets);
  courtFlats(m, assets);
  gym(m, night, assets);
  oppositeBlock(m, night);
  shrubBeds(m, assets);
  pizzeria(m, night, assets);
  hedgeRows(m, assets);
}

// The paving round the corner block, out to the kerbs.
function pavements(m: Model) {
  const grey = 0xb5ab9b, side = fronts.ellegardsvej;
  m.floor(-10.4, 0.125, -84, 3, 63, grey, paving);
  m.at(side.x, 0, side.z, side.angle).floor(-2, 0.119, -0.8, side.length + 4, 6.6, grey, paving);
  m.at(market.x, 0, market.z, market.angle).floor(-2, 0.132, -1.5, 9, 6, 0xbeb5a5, paving);
  // In front of Røverkøb and along the pavement to Baldrianvej.
  m.floor(-23, 0.119, -4, 15.2, 47, grey, paving);
}

export function neighbourhood(night: boolean, assets?: Actor[]) {
  const mesh: Mesh = [];
  mesh.land = land;
  const m = new Model(mesh);
  roads(m, night, assets);
  district(m, night, assets);
  for (const f of [market, ...Object.values(fronts)]) {
    const centre = f.at(f.length / 2, -0.21);
    obstacle(assets, m.at(centre.x, 0, centre.z, f.angle), f.length, 0.42);
  }
  pavements(m);
  corner(m, night);
  carPark(m, assets);
  plantTrees(m, assets);
  streetLamps(m, night, assets);
  roadSigns(m, assets);
  return mesh;
}
