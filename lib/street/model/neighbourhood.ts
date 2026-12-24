// Where everything stands. neighbourhood() draws the whole place once for day
// and once for night, and hands the caller what can be bumped into. A new
// building is a function in a file of its own, called from district() here.
//
// Faces are drawn in the order they are added. The heights of the trees and the
// colours of the houses come from one seeded stream, `rng`, so whatever draws
// from it goes last in district() or it changes the ones after it.

import { parkingBay } from '@/lib/street/drives';
import { Model, type Mesh } from '@/lib/street/render';
import { entrances, fronts, market } from '@/lib/street/plan';
import { CROSS, EAST, WEST } from '@/lib/street/traffic';
import { PI, turn, white, metal, green, random, asphalt, lawn, paving, letters } from './materials';
import { tree } from './shapes';
import { type Actor, obstacle } from './actor';
import { corner } from './corner';
import { oppositeBlock } from './opposite';
import { courtFlats, gym, houses, schoolGrounds } from './surroundings';
import { fuelStations } from './fuel';
import { streetLamps } from './furniture';
import { roads } from './roads';
import { roadSigns } from './signs';
import { parkedCar } from './vehicles';
import { pizzeria } from './pizzeria';

function driveways(m: Model, east: Model) {
  // Driveways to both service roads cut through the verges.
  m.floor(EAST + 5.25, 0.072, -22, 13, 37, 0xaaa493, asphalt);
  m.floor(EAST + 5.25, 0.072, 52, 15, 37, 0xaaa493, asphalt);
  east.floor(57, 0.074, -18, 27, 10, 0xaaa493, asphalt);
  // Dropped driveway aprons on either side of the price pylon.
  for (const u of [64.1, 70.8]) {
    east.floor(u, 0.154, -10.78, 5.75, 3.54, 0x928a84, asphalt);
    for (const edge of [u, u + 5.64]) east.floor(edge, 0.159, -10.78, 0.11, 3.54, white);
  }
  east.floor(86, 0.074, 8, 34, 12, 0xaaa493, asphalt);
}

function hedges(east: Model, rng: () => number) {
  for (const z of [-17, 16]) {
    const start = z < 0 ? 88 : 128;
    east.box(start, 0, z, 90, 1.2, 1.25, 0x506131, lawn);
    for (let i = 0; i < 8; i++) tree(east.at(start + 2 + 11 * i, 0.04, z), 7 + rng() * 5, green);
  }
  for (const z of [-55, -72]) {
    east.box(80, 0, z, 111, 1.8, 1, green, lawn);
    for (let i = 0; i < 12; i++) tree(east.at(82 + 10 * i, 0.03, z), 7 + rng() * 6, green);
  }
}

// Angled parking between the red-roofed flats and Gentoftegade.
function angledParking(m: Model, assets?: Actor[]) {
  const parking = m.at(64, 0, -38.45, -0.64);
  parking.floor(0, 0.071, -10.6, 42, 5.8, 0x969187, asphalt);
  for (let i = 0; i < 14; i++) {
    parking.floor(3 * i, 0.086, -10.5, 0.12, 5, white);
    if (i % 3 === 1) parkedCar(assets, parking.at(3 * i + 1.5, 0.09, -7.65, turn), i);
  }
}

function district(m: Model, night: boolean, assets?: Actor[]) {
  // Along Kildegårdsvej, which the plots on that side are square to.
  const east = m.at(0, 0, 0, CROSS);
  const rng = random(227);
  houses(m, night, rng, assets);
  driveways(m, east);
  hedges(east, rng);
  for (const [x, z] of [
    [61, -51],
    [63, -48],
    [89, -28],
    [82, -27],
    [58, -108],
    [63, -125],
    [60, -151],
    [60, -172],
    [61, 101],
    [61, 112],
    [64, 129],
  ])
    tree(m.at(x, 0.08, z), 8 + rng() * 4, green);
  angledParking(m, assets);
  fuelStations(east, night, assets);
  schoolGrounds(east);
  courtFlats(m);
  gym(m, night);
  oppositeBlock(m, night);
  m.floor(-30, 0.07, 61, 22, 20, 0xa79886, asphalt);
  for (let i = 0; i < 5; i++) if (i !== 3) parkedCar(assets, m.at(-24 + i * 3, 0.1, 69, turn), i);
  pizzeria(m, night);
  for (const [x, z] of [
    [-39, 18],
    [-51, 9],
    [-49, 23],
    [-50, -47],
    [-58, -37],
    [-24, 59],
    [59, -29],
    [62, -43],
    [84, -46],
    [-51, -2],
    [-40, -70],
    [-46, -59],
    [-56, -97],
    [-11, -119],
    [57, -102],
    [82, -87],
    [93, -82],
  ]) {
    tree(m.at(x, 0.1, z), 9 + rng() * 4, green);
  }
  // Tree belt between the business plots and the gardens on Levkøjvej.
  for (let i = 0; i < 18; i++) tree(m.at(-12 - 9 * i, 0, -128 - 3.9 * i), 7 + 6 * rng(), green);
}

// The paving round the corner block, out to the kerbs.
function pavements(m: Model) {
  m.floor(-43, 0.08, -80, 34, 19, 0x918a84, asphalt);
  m.floor(-9.1, 0.098, -75, 4, 7, 0x918a84, asphalt);
  m.floor(-46, 0.11, -57, 38.5, 28, 0xc3b69e, paving);
  m.floor(-42, 0.12, -61, 33, 4, 0x899648, lawn);
  m.floor(-42, 0.13, -59, 33, 2, 0xc3b69e, paving);
  for (const u of entrances.parking) m.floor(-9 - u - 0.8, 0.14, -61, 1.6, 4, 0xc3b69e, paving);
  m.floor(-9, 0.125, -57, 3.61, 38, 0xb5ab9b, paving);
  m.at(market.x, 0, market.z, market.angle).floor(-2, 0.132, -4, 12, 8.2, 0xbeb5a5, paving);
  m.at(market.x, 0, market.z, WEST).floor(-33, 0.119, -1, 34, 5.9, 0xb5ab9b, paving);
  m.floor(-16, 0.12, -20, 10.6, 11.1, 0xb5ab9b, paving);
}

// The car park behind the corner block, and its sign.
function carPark(m: Model, assets?: Actor[]) {
  for (let i = 0; i <= 11; i++) {
    const x = parkingBay(i) - 1.35;
    m.floor(x, 0.123, -66, 0.1, 5, white);
    if (i < 11 && i % 4) parkedCar(assets, m.at(parkingBay(i), 0.1, -63.5, turn), i);
  }
  obstacle(assets, m.at(-25.945, 0, -59.945), 0.11, 0.11);
  m.box(-26, 0, -60, 0.11, 2.9, 0.11, metal);
  m.box(-26.44, 2, -60, 0.96, 0.96, 0.09, 0x345989);
  m.at(-25.5, 2, -60.02, PI).wall(0.17, 0.13, 0, 0.62, 0.7, white, letters('P'), true);
}

export function neighbourhood(night: boolean, assets?: Actor[]) {
  const mesh: Mesh = [],
    m = new Model(mesh);
  roads(m, night, assets);
  district(m, night, assets);
  for (const f of [market, ...Object.values(fronts)]) {
    const centre = f.at(f.length / 2, -0.21);
    obstacle(assets, m.at(centre.x, 0, centre.z, f.angle), f.length, 0.42);
  }
  pavements(m);
  corner(m, night);
  carPark(m, assets);
  for (const x of [-36, -27, -17]) tree(m.at(x, 0.1, -82), 8.5, green);
  streetLamps(m, night, assets);
  roadSigns(m, assets);
  return mesh;
}
