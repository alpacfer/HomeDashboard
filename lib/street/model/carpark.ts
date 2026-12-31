// The car park behind the corner block, as you see it from Kongelysvej: the driveway over
// the setts between two striped bollards, the bays, the chargers, and the path along the
// wall. There is grass round it and no fence. Where the bays are is lib/street/plan/lot.ts.

import { Model } from '@/lib/street/render';
import { entrances, fronts } from '@/lib/street/plan';
import { driveway, lot, parked, parkingBay, short, side } from '@/lib/street/plan/lot';
import { PI, white, metal, dark, asphalt, lawn, paving, letters } from './materials';
import { type Actor, obstacle } from './actor';
import { parkedCar } from './vehicles';
import { sign } from './signs';

const surface = 0x9b948d, slab = 0xc3b69e, blue = 0x2f5fa3, stone = 0xcac4b6, grass = 0x86994a;
const Y = 0.06, PAINT = 0.066;

// Every bay has a T at its open end, and only the outer ones a whole line.
function row(m: Model, west: number, count: number, width: number, open: number, end: number) {
  const dir = Math.sign(end - open);
  for (let i = 0; i <= count; i++) {
    const x = west + i * width, long = i === 0 || i === count ? Math.abs(end - open) : 1.5;
    m.floor(x - 0.05, PAINT, dir > 0 ? open : open - long, 0.1, long, white);
    if (i < count) m.floor(x + 0.45 * (i ? 0 : 0.1), PAINT, open - 0.05, i ? 0.35 : 0.4, 0.1, white);
    if (i) m.floor(x - 0.4, PAINT, open - 0.05, 0.4, 0.1, white);
  }
}
function bays(m: Model) {
  row(m, lot.west + 0.4, lot.bays, lot.bay, lot.south - lot.deep, lot.south);
  row(m, short.west, short.bays, short.bay, short.open, lot.north);
  row(m, short.east, short.bays, short.bay, short.open, lot.north);
  for (let i = 0; i <= side.bays; i++) m.floor(side.open, PAINT, side.north + i * side.bay - 0.05, side.east - side.open, 0.1, white);
  // The one for the disabled is the nearest to the driveway.
  const x = short.west + (short.bays - 0.5) * short.bay;
  m.floor(x - 0.6, PAINT, short.open - 1.9, 1.2, 1.3, 0x3f6fb0);
  m.floor(x - 0.35, PAINT + 0.004, short.open - 1.65, 0.7, 0.8, white);
}

// Slim black posts with two plugs, each between two bays with their blue signs.
function chargers(m: Model, assets?: Actor[]) {
  for (const i of [7.5, 9.5]) {
    const post = m.at(parkingBay(i), 0, lot.south + 0.45);
    post.box(-0.13, 0, -0.11, 0.26, 1.35, 0.22, 0x2a2c32);
    post.at(0, 0, -0.12, PI).wall(-0.09, 0.95, 0.01, 0.18, 0.26, 0x4fb8c8);
    obstacle(assets, post, 0.3, 0.3);
  }
  for (const i of [2.5, 5.5, 8.5]) {
    const post = m.at(parkingBay(i), 0, lot.south + 0.5);
    post.box(-0.04, 0, -0.04, 0.08, 2.1, 0.08, metal);
    post.at(0, 0, -0.06, PI).wall(-0.25, 1.5, 0, 0.5, 0.5, blue);
    post.at(0, 0, -0.07, PI).wall(-0.13, 1.57, 0, 0.26, 0.36, white, letters('P'), true);
    obstacle(assets, post, 0.1, 0.1);
  }
}

function byTheDriveway(m: Model, assets?: Actor[]) {
  // Striped bollards, so that nobody cuts the corner over the grass.
  for (const x of [driveway.west - 0.7, driveway.east + 0.7]) {
    const post = m.at(x, 0, -87.6);
    obstacle(assets, post, 0.18, 0.18);
    for (let i = 0; i < 4; i++) post.box(-0.09, 0.08 + i * 0.24, -0.09, 0.18, 0.24, 0.18, i % 2 ? white : 0xc23a2c);
  }
  const board = m.at(driveway.east + 0.7, 0, -86);
  obstacle(assets, board, 0.11, 0.11);
  board.box(-0.05, 0, -0.05, 0.11, 2.9, 0.11, metal);
  for (const angle of [PI, 0]) {
    const face = board.at(0, 0, 0, angle);
    face.wall(-0.45, 1.95, 0.07, 0.9, 0.9, blue);
    face.wall(-0.27, 2.05, 0.09, 0.54, 0.7, white, letters('P'), true);
    face.wall(-0.45, 1.45, 0.07, 0.9, 0.42, white);
    for (const y of [1.55, 1.7]) face.wall(-0.36, y, 0.09, 0.72, 0.06, metal);
  }
  // Two black containers for glass and paper, one behind the other.
  for (const z of [-86.6, -85]) {
    const bin = m.at(-33.95, 0, z);
    obstacle(assets, bin, 1.3, 1.2);
    bin.box(-0.62, 0.05, -0.58, 1.24, 1.42, 1.16, 0x2b2d33);
    bin.box(-0.66, 1.47, -0.62, 1.32, 0.13, 1.24, 0x3b3e46);
    bin.at(0.63, 0, 0, -PI / 2).wall(-0.3, 0.92, 0.01, 0.6, 0.24, 0x9aa7a0);
    bin.at(0, 0, -0.59, PI).wall(-0.3, 0.92, 0.01, 0.6, 0.24, 0x9aa7a0);
  }
}

// On the grass where the two streets meet.
function onTheCorner(m: Model, assets?: Actor[]) {
  m.box(-9.35, 0, -82.4, 0.45, 1.15, 0.9, 0x8d948c);
  obstacle(assets, m.at(-9.12, 0, -81.95), 0.45, 0.9);
  // A hydrant with its two mouths, and a bin.
  const hydrant = m.at(-12.6, 0, -85.3);
  hydrant.box(-0.12, 0, -0.12, 0.24, 0.72, 0.24, 0xb93a2c);
  hydrant.box(-0.22, 0.44, -0.07, 0.44, 0.14, 0.14, 0xc6483a);
  hydrant.box(-0.09, 0.72, -0.09, 0.18, 0.1, 0.18, 0x8d2b22);
  obstacle(assets, hydrant, 0.44, 0.24);
  for (const [x, z] of [[-14.9, -86.2], [-10.2, -67.6]]) {
    m.box(x - 0.24, 0, z - 0.24, 0.48, 0.86, 0.48, 0x33363c);
    m.box(x - 0.27, 0.86, z - 0.27, 0.54, 0.08, 0.54, 0x4a4e55);
    obstacle(assets, m.at(x, 0, z), 0.5, 0.5);
  }
  const post = m.at(-9.5, 0, -79.6);
  post.box(-0.05, 0, -0.05, 0.1, 2.75, 0.1, metal);
  sign(post, 'route', 2.4, 0.05);
  obstacle(assets, post, 0.1, 0.1);
}

export function carPark(m: Model, assets?: Actor[]) {
  const { west, east, south, north } = lot;
  m.floor(west, Y, north, east - west, south - north, surface, asphalt);
  m.floor(east, Y, side.north, side.east - east, side.bays * side.bay, surface, asphalt);
  // A low edge of stone all round, and down both sides of the setts.
  for (const x of [driveway.west - 0.15, driveway.east]) m.box(x, 0, driveway.kerb + 1.6, 0.15, 0.17, north - driveway.kerb - 1.6, stone);
  m.box(west, 0, south, east - west, 0.2, 0.14, stone);
  m.box(west, 0, north - 0.14, driveway.west - west, 0.2, 0.14, stone);
  m.box(driveway.east, 0, north - 0.14, east - driveway.east, 0.2, 0.14, stone);
  m.box(side.east, 0, side.north, 0.14, 0.2, side.bays * side.bay, stone);
  bays(m);
  chargers(m, assets);
  // The path along the wall and one from the pavement of Lyngbyvej to the bays. Between
  // the hedge and the flats is another, of slabs, from the street to the back.
  m.floor(-46, 0.15, -65, 36.2, 2.8, slab, paving);
  for (const u of entrances.parking) m.floor(fronts.parking.at(u).x - 0.8, 0.13, south + 0.14, 1.6, -65 - south - 0.14, slab, paving);
  m.at(-47.7, 0, -88.6, 0.02).floor(-0.6, 0.1, 0, 1.2, 25, slab, paving);
  // Grass: before the bays by the block, on both sides of the driveway, and by Lyngbyvej.
  m.floor(west - 2, 0.05, south + 0.14, east - west + 8, -65 - south - 0.14, grass, lawn);
  m.floor(-44, 0.045, driveway.kerb + 2.4, driveway.west - 0.15 + 44, north - driveway.kerb - 2.54, grass, lawn);
  m.floor(driveway.east + 0.15, 0.045, driveway.kerb + 2.4, -12.6 - driveway.east, north - driveway.kerb - 2.54, grass, lawn);
  m.floor(east, 0.045, north, -10.6 - east, side.north - north, grass, lawn);
  m.floor(side.east + 0.14, 0.045, side.north, -10.7 - side.east, -65 - side.north, grass, lawn);
  m.floor(east, 0.044, side.north + side.bays * side.bay, side.east + 0.14 - east, south - side.north - side.bays * side.bay, grass, lawn);
  byTheDriveway(m, assets);
  onTheCorner(m, assets);
  for (const [i, [x, z, angle]] of parked.entries()) parkedCar(assets, m.at(x, z < -88 ? 0.026 : Y, z, angle), (i * 7 + 3) % 12);
  // Lamps low on the wall over the path.
  for (const u of [4.6, 21.4]) {
    const { x, z } = fronts.parking.at(u);
    m.at(x, 0, z, fronts.parking.angle).box(-0.12, 2.4, 0.02, 0.24, 0.3, 0.2, dark);
  }
}
