// The car park behind the corner block, as you see it from Kongelysvej: the
// driveway over the setts, the bays, the chargers, the fence and the path along
// the wall. Where the bays are is lib/street/plan/lot.ts.

import { Model } from '@/lib/street/render';
import { entrances, fronts } from '@/lib/street/plan';
import { driveway, lot, parked, parkingBay } from '@/lib/street/plan/lot';
import { PI, white, metal, dark, asphalt, lawn, paving, letters } from './materials';
import { type Actor, obstacle } from './actor';
import { parkedCar } from './vehicles';

const surface = 0xa39a92, slab = 0xc3b69e, blue = 0x2f5fa3;

function bays(m: Model) {
  const { west, east, south, north, bay } = lot;
  for (let i = 0; i <= lot.bays; i++) m.floor(west + i * bay - 0.05, 0.123, south - 4.6, 0.1, 4.6, white);
  // The short row by the driveway. The last of it is for the disabled.
  for (const x of [-41.2, -38.7, -36.2, -33.75]) m.floor(x - 0.05, 0.123, north + 0.1, 0.1, 4.4, white);
  m.floor(-35.6, 0.123, -83.2, 1.2, 1.3, 0x3f6fb0);
  m.floor(-35.35, 0.127, -82.95, 0.7, 0.8, white);
  for (const z of [-80.35, -77.85, -75.35, -72.9]) m.floor(east - 5, 0.123, z, 5, 0.1, white);
}

// Two posts for four cars, with the blue signs of the reserved bays.
function chargers(m: Model, assets?: Actor[]) {
  for (const i of [7.5, 9.5]) {
    const post = m.at(parkingBay(i), 0, lot.south + 0.45);
    post.box(-0.2, 0, -0.16, 0.4, 1.5, 0.32, 0xe8e9e6);
    post.at(0, 0, -0.17, PI).wall(-0.14, 0.95, 0.01, 0.28, 0.36, 0x3aa46a);
    obstacle(assets, post, 0.4, 0.32);
    for (const x of [-1.2, 1.2]) {
      post.box(x - 0.04, 0, -0.04, 0.08, 2, 0.08, metal);
      post.at(x, 0, -0.06, PI).wall(-0.25, 1.45, 0, 0.5, 0.5, blue);
      post.at(x, 0, -0.07, PI).wall(-0.13, 1.52, 0, 0.26, 0.36, white, letters('P'), true);
    }
  }
}

// Wire between posts, open where a path goes through to a door.
function fence(m: Model, doors: number[], assets?: Actor[]) {
  const from = lot.west + 0.4, to = -12.4, z = -65.9;
  const gaps = doors.sort((a, b) => a - b);
  let x = from;
  for (const end of [...gaps.map((d) => d - 1.1), to]) {
    for (const y of [0.35, 0.95]) m.box(x, y, z, end - x, 0.05, 0.05, 0x59655f);
    for (let u = x; u <= end + 0.01; u += (end - x) / Math.max(1, Math.round((end - x) / 3))) m.box(u - 0.04, 0, z - 0.02, 0.08, 1.05, 0.08, 0x59655f);
    obstacle(assets, m.at((x + end) / 2, 0, z), end - x, 0.1);
    x = end + 2.2;
  }
}

function entranceSigns(m: Model, assets?: Actor[]) {
  // Striped bollards, so that nobody cuts the corner over the grass, and with room for
  // whoever turns in off the road.
  for (const x of [driveway.west - 0.8, driveway.east + 0.8]) {
    const post = m.at(x, 0, -86.4);
    obstacle(assets, post, 0.18, 0.18);
    for (let i = 0; i < 4; i++) post.box(-0.09, 0.08 + i * 0.24, -0.09, 0.18, 0.24, 0.18, i % 2 ? white : 0xc23a2c);
  }
  const sign = m.at(-28.1, 0, -88);
  obstacle(assets, sign, 0.11, 0.11);
  sign.box(-0.05, 0, -0.05, 0.11, 2.9, 0.11, metal);
  for (const [angle, offset] of [[PI, 0.07], [0, 0.07]]) {
    const face = sign.at(0, 0, 0, angle);
    face.wall(-0.45, 1.95, offset, 0.9, 0.9, blue);
    face.wall(-0.27, 2.05, offset + 0.02, 0.54, 0.7, white, letters('P'), true);
    face.wall(-0.45, 1.45, offset, 0.9, 0.42, white);
    for (const y of [1.55, 1.7]) face.wall(-0.36, y, offset + 0.02, 0.72, 0.06, metal);
  }
  // Two black containers for glass and paper, a cabinet and a hydrant.
  for (const x of [-37.2, -35.6]) {
    obstacle(assets, m.at(x + 0.65, 0, -87.65), 1.3, 1.1);
    m.box(x, 0.05, -88.2, 1.3, 1.45, 1.1, 0x2b2d33);
    m.box(x - 0.04, 1.5, -88.24, 1.38, 0.12, 1.18, 0x3b3e46);
    m.at(x + 0.65, 0, -88.2, PI).wall(-0.32, 0.95, 0.02, 0.64, 0.24, 0x9aa7a0);
  }
  m.box(-11.2, 0, -83, 0.9, 1.15, 0.45, 0x7f8c80);
  obstacle(assets, m.at(-10.75, 0, -82.78), 0.9, 0.45);
  m.box(-9.2, 0, -84.3, 0.24, 0.75, 0.24, 0xb93a2c);
  obstacle(assets, m.at(-9.08, 0, -84.18), 0.24, 0.24);
}

export function carPark(m: Model, assets?: Actor[]) {
  const { west, east, south, north } = lot;
  m.floor(west, 0.1, north, east - west, south - north, surface, asphalt);
  // Setts where the driveway crosses the pavement.
  m.floor(driveway.west, 0.17, driveway.kerb, driveway.east - driveway.west, north - driveway.kerb, 0x8f8a83, paving);
  for (const x of [driveway.west - 0.15, driveway.east]) m.box(x, 0, -88.2, 0.15, 0.24, north + 88.2, 0xcac4b6);
  m.box(west, 0, south, east - west - 5, 0.22, 0.14, 0xcac4b6);
  bays(m);
  chargers(m, assets);
  const doors = entrances.parking.map((u) => fronts.parking.at(u).x);
  // The path along the wall, the grass beside it and a slab path to each door.
  m.floor(-46, 0.12, -65.8, 36.2, 3.7, slab, paving);
  for (const x of doors) m.floor(x - 0.8, 0.125, south, 1.6, 2.3, slab, paving);
  m.at(-15.6, 0, -71.2, 0.55).floor(0, 0.128, -0.8, 8, 1.6, slab, paving);
  fence(m, doors, assets);
  entranceSigns(m, assets);
  m.floor(-10.3, 0.09, -82, 2.4, 14, 0x86994a, lawn);
  for (const [i, [x, z, angle]] of parked.entries()) parkedCar(assets, m.at(x, z < -90 ? 0.14 : 0.1, z, angle), i);
  // Lamps low on the wall over the path.
  for (const u of [4.6, 21.4]) {
    const { x, z } = fronts.parking.at(u);
    m.at(x, 0, z, fronts.parking.angle).box(-0.12, 2.4, 0.02, 0.24, 0.3, 0.2, dark);
  }
}
