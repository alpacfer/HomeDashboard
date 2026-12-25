// The corner block with the balconies. corner() puts its walls and roofs round one
// outline and hangs the windows on them: lyngbyvej is the front with number
// 315A, ellegardsvej the side street, rear the car park and yardSides the yard.
// The shops below are in ./shopfronts and the pieces in ./building.
//
// The outline, the doors and the balconies are in lib/street/plan.ts, which the
// people walk by. Heights count from the pavement at number 315A: the floors are
// level, and the ground falls away under them to the west and north.

import { Model, type Point } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { FLOOR, balconyBays, block, entrances, fronts, market, terraceEnds, visits, yard } from '@/lib/street/plan';
import { turn, white, metal, dark, red, green, brick, tile, roofFelt, asphalt, windows } from './materials';
import { type Actor, obstacle } from './actor';
import { balcony, balconyWindow, pane, dormer, stair, roof } from './building';
import { closeBy } from './details/aside';
import { furnish } from './details/flats';
import { ellegardsvejShops, lyngbyvejShops, marketFront, shopDoorway } from './shopfronts';

const wall = 0xa96448,
  height = 7.4,
  TERRACE = 3.55,
  RIDGE = 11.3;
type Front = typeof market;
const along = (m: Model, f: Front) => m.at(f.x, 0, f.z, f.angle);
const pt = (f: Front, u: number, y: number, d = 0): Point => {
  const v = f.at(u, d);
  return [v.x, y, v.z];
};

// First-floor windows, each from where to where.
function upper(p: Model, windows: number[][], night: boolean) {
  for (const [i, [from, to]] of windows.entries()) pane(p, from, 4.35, to - from, 1.45, night && i % 3 === 0);
}
// A flat's window with the one of the cellar under it.
function lower(p: Model, windows: number[][], night: boolean) {
  for (const [i, [from, to]] of windows.entries()) {
    pane(p, from, 1.3, to - from, 1.45, night && i % 3 === 1);
    pane(p, from + 0.1, -0.12, to - from - 0.2, 0.5);
  }
}
const pipes = (p: Model, places: number[]) => {
  for (const x of places) p.box(x, -1.5, 0.05, 0.1, height + 1.4, 0.11, metal);
};
// A stair door stands on its own bit of pavement, whatever the floors do.
function stairs(m: Model, front: Front, places: readonly number[], tall: boolean, number = '', animated = false) {
  for (const u of places) {
    const { x, z } = front.at(u);
    stair(m.at(x, 0, z, front.angle).level(land(x, z)), 0, false, number, animated);
    if (!tall) continue;
    const p = along(m, front).at(u, 0, 0);
    p.wall(-0.6, 3.1, 0.05, 1.2, 2.72, white);
    p.wall(-0.53, 3.17, 0.07, 1.06, 2.58, 0x435369);
    for (let i = 1; i < 5; i++) p.wall(-0.53, 3.1 + i * 0.544, 0.09, 1.06, 0.065, white);
  }
}

function lyngbyvej(m: Model, night: boolean) {
  const p = along(m, fronts.lyngbyvej);
  upper(p, [[3, 5.25], [17.35, 19.3], [22.9, 24.8], [33.8, 35.6]], night);
  // The two wide ones, over the balconies, have the big windows of the attic.
  for (const [i, [from, to]] of [[9.3, 13.1], [14.4, 16.4], [17.3, 19.2], [23, 24.9], [25.9, 27.9], [29.2, 32.9]].entries())
    dormer(p, (from + to) / 2, to - from, night && i > 3);
  pipes(p, [13.45, 28.85]);
  stairs(m, fronts.lyngbyvej, entrances.lyngbyvej, true, '315A', true);
  lyngbyvejShops(p, night);
}

function ellegardsvej(m: Model, night: boolean, assets?: Actor[]) {
  const p = along(m, fronts.ellegardsvej);
  p.wall(0, -3, 0.03, 30, 3.7, 0x606c7c);
  lower(p, [[1.45, 3.8], [8.95, 11.4], [13.5, 15.9], [20.4, 22.8]], night);
  upper(p, [[31.65, 33.85]], night);
  stairs(m, fronts.ellegardsvej, entrances.ellegardsvej.slice(0, 2), true, '', true);
  stairs(m, fronts.ellegardsvej, entrances.ellegardsvej.slice(2), false, '', true);
  dormer(p, 25.7, 2.5, night);
  pipes(p, [0.15, 6, 17, 24]);
  ellegardsvejShops(p, night);
  // Two benches and a bin on the wide pavement, an aerial and a dish on the roof.
  for (const u of [10.2, 14.6]) {
    const { x, z } = fronts.ellegardsvej.at(u, 0.65), bench = m.at(x, 0, z, fronts.ellegardsvej.angle).level(land(x, z));
    bench.box(-0.9, 0.35, -0.25, 1.8, 0.1, 0.5, 0x96673f);
    for (const v of [-0.75, 0.6]) bench.box(v, 0.12, -0.2, 0.12, 0.24, 0.4, dark);
    obstacle(assets, bench, 1.8, 0.5);
  }
  const roofTop = p.at(12, 8.1, -5.9);
  roofTop.box(0, 0, 0, 0.09, 2.6, 0.09, metal);
  for (const y of [1.6, 2.1, 2.5]) roofTop.box(-0.6, y, 0, 1.3, 0.05, 0.05, metal);
  roofTop.box(3.1, 0, -0.1, 0.08, 1, 0.08, metal);
  roofTop.box(2.75, 0.8, 0, 0.78, 0.72, 0.09, white);
}

function rear(m: Model, night: boolean) {
  const p = along(m, fronts.parking);
  p.wall(0, -3, 0.03, 32, 3.75, 0x606c7c);
  upper(p, [[6.9, 8.6], [9.75, 10.9], [15.9, 17.7], [22.25, 23.3], [26, 27.2]], night);
  lower(p, [[6.3, 7.6], [10.7, 11.6], [12.5, 14.3], [15.9, 17.7], [19.3, 21.1], [22.25, 23.3], [26.1, 27.3], [28.4, 30.2]], night);
  p.wall(24.15, 3.4, 0.05, 1.15, 2.4, white);
  p.wall(24.22, 3.47, 0.07, 1.01, 2.26, 0x435369);
  for (let i = 1; i < 5; i++) p.wall(24.22, 3.4 + i * 0.48, 0.09, 1.01, 0.06, white);
  stairs(m, fronts.parking, entrances.parking, false, '', true);
  for (const [i, x] of [7.2, 10.3, 13.4, 16.9, 20.2, 22.8, 26.7].entries()) dormer(p, x, 2.02, night && i === 3, i % 2 === 0);
  pipes(p, [18.4]);
}

// The three sides of the yard and the two gables, which nobody passes.
function yardSides(m: Model, night: boolean) {
  const lot = along(m, yard.parking), east = along(m, yard.lyngbyvej), wing = along(m, yard.ellegardsvej);
  lower(lot, [[1.5, 3.3], [5.6, 7.4], [9.7, 11.5], [13.9, 15.7], [17.7, 19.5]], night);
  for (const x of [5.5, 8.6, 11.7, 15.9, 19.6]) dormer(lot, x, 2, false);
  lower(east, [[1.2, 3], [5, 6.8], [9, 10.8]], night);
  for (const [i, x] of [1.4, 4.4, 7, 10.3].entries()) dormer(east, x, 1.9, false, i % 2 === 1);
  for (let k = 0; k < 7; k++) {
    pane(wing, 1.4 + 3.35 * k, 1.25, 1.7, 1.5);
    pane(wing, 1.4 + 3.35 * k, 4.35, 1.7, 1.45, night && k === 1);
  }
  const gable = m.at(-42, 0, -62.2, turn);
  pane(gable, 4.6, 4.35, 1.6, 1.45, night);
  for (const x of [3.6, 7.4]) dormer(gable, x, 2.1, false);
}

// Straight up from below the lowest pavement, so that no slope leaves a gap.
function walls(m: Model) {
  for (const [corners, bottom, top] of [[block.ground, -3.2, TERRACE], [block.upper, TERRACE, height]] as const)
    for (const [index, [x, z]] of corners.entries()) {
      const [u, v] = corners[(index + 1) % corners.length];
      m.at(x, bottom, z, Math.atan2(v - z, u - x)).wall(0, 0, 0, Math.hypot(u - x, v - z), top - bottom, wall, brick);
    }
}

// Tiles over the car park wing and Lyngbyvej, round the corner and a little way
// down Ellegårdsvej. From there on the side street has a low roof of grey felt.
function roofs(m: Model) {
  const [a, b, c, d, e, f, g, h, i] = block.upper.map(([x, z]): Point => [x, height, z]);
  const hip: Point = [-36.6, RIDGE, -56.7], elbow: Point = [-15.3, RIDGE, -56.7], nose: Point = [-15.3, RIDGE, -29.4];
  const side = fronts.ellegardsvej, seam = 22.3, depth = 11.9;
  const front = pt(side, seam, height), back = pt(side, seam, height, -depth), end = pt(side, seam + 4.6, RIDGE, -depth / 2);
  for (const [face, shade] of [
    [[i, a, elbow, hip], 0.81],
    [[i, h, hip], 0.68],
    [[h, g, elbow, hip], 1.04],
    [[a, b, nose, elbow], 1.05],
    [[g, f, nose, elbow], 0.8],
    [[b, c, nose], 0.98],
    [[front, c, nose, end], 1.03],
    [[back, f, nose, end], 0.71],
    [[front, back, end], 0.84],
  ] as [Point[], number][])
    m.face(face, red, tile, shade);
  const ridge = pt(side, seam, 8.1, -depth / 2), low = pt(side, 0, 8.1, -depth / 2);
  m.face([d, front, ridge, low], metal, roofFelt);
  m.face([e, back, ridge, low], metal, roofFelt, 0.7);
  m.face([d, e, low], wall, brick);
  for (const [index, [x, , z]] of [a, b, c, d, e, f, g, h, i].entries()) {
    const [u, v] = block.upper[(index + 1) % block.upper.length];
    m.at(x, 0, z, Math.atan2(v - z, u - x)).box(0, height - 0.17, -0.1, Math.hypot(u - x, v - z), 0.19, 0.26, 0xc0b5a0);
  }
  // Two chimneys through the ridge.
  for (const [x, z] of [[-15.6, -42], [-26, -57]]) {
    m.box(x, 10.4, z, 0.7, 2, 0.9, 0x88564a, brick);
    m.box(x - 0.08, 12.4, z - 0.08, 0.86, 0.12, 1.06, 0xa8a196);
  }
}

function balconies(m: Model, night: boolean) {
  for (const bay of balconyBays) {
    balcony(along(m, bay.front), bay.start, FLOOR - 0.17, bay.width);
    const p = m.at(bay.x, FLOOR, bay.z, bay.angle);
    closeBy(along(m, bay.front), (front) => furnish(front.at(bay.start, FLOOR, 0), bay.width, Math.round(bay.x * 13 + bay.z), !!bay.resident));
    balconyWindow(p, bay.opening, bay.hand, night && bay.lit, !!bay.resident);
    if (bay.resident) {
      const x = bay.hand * 0.46 - 0.27;
      p.box(x, 0.42, 1.23, 0.54, 0.24, 0.22, 0x945237);
      p.box(x, 0.66, 1.22, 0.54, 0.14, 0.23, green);
    }
  }
}

// The first floor steps back over the market. A brick parapet follows the wall
// below, and the wall behind the terrace runs up past the eaves.
function terrace(m: Model, night: boolean) {
  const [east, west] = terraceEnds, [, noseEast, noseWest] = block.ground;
  const corners = [east, noseEast, noseWest, west];
  m.face(corners.map(([x, z]): Point => [x, TERRACE + 0.02, z]), metal, roofFelt);
  for (const [i, [x, z]] of corners.slice(0, 3).entries()) {
    const [u, v] = corners[i + 1], length = Math.hypot(u - x, v - z);
    // Drawn from the far end, so that it faces the street.
    const edge = m.at(x, 0, z, Math.atan2(v - z, u - x));
    edge.box(0, TERRACE, 0, length, 0.8, 0.22, wall, brick);
    edge.box(0, TERRACE + 0.8, -0.04, length, 0.08, 0.3, 0xc7b5a1);
  }
  const length = Math.hypot(east[0] - west[0], east[1] - west[1]);
  const back = m.at(west[0], 0, west[1], Math.atan2(east[1] - west[1], east[0] - west[0]));
  back.box(0, height, -0.24, length, 0.85, 0.26, wall, brick);
  back.box(0, height + 0.85, -0.29, length, 0.08, 0.36, 0xc7b5a1);
  for (const x of [1, 5.55]) pane(back, x, 4.05, 2.4, 1.8, night);
  back.box(4.55, TERRACE, 0, 0.1, 2.3, 1.7, white);
  for (const [x, w] of [[2.2, 2.2], [5.05, 2.5]]) dormer(back.at(0, 0.5, -0.5), x, w, night, false);
}

// The yard is a storey lower than the street, down a drive past the garage.
const YARD = -2.9;
function yardFloor(m: Model) {
  const floor = m.level(YARD);
  floor.floor(-37, 0, -51.2, 16.4, 13.4, 0x86837f, asphalt);
  const high = land(-41.4, -48) - YARD;
  floor.face([[-41.4, high, -51.2], [-37, 0, -51.2], [-37, 0, -37.9], [-41.4, high, -37.9]], 0x86837f, asphalt);
  m.face([[-52, 0.07, -36.6], [-48.8, 0.07, -35.6], [-44.6, 0.07, -46.8], [-41.4, 0.07, -47.4], [-41.4, 0.07, -51.2], [-46.6, 0.07, -51.2]], 0x8d8984, asphalt);
  // Setts where it crosses the pavement, and the wall that steps down beside it.
  m.at(-52.2, 0.02, -36.9, fronts.ellegardsvej.angle).floor(0, 0.1, 0, 3.7, 2.4, 0x9c968c, asphalt);
  for (let i = 0; i < 4; i++) m.at(-53.2 + i * 0.45, 0, -37.6 - i * 1.7, turn + 0.37).box(-1.7, 0, 0, 1.7, 1.7 - i * 0.3, 0.24, wall, brick);
  const garage = m.at(-51.85, 0, -43.9, 0.29).level();
  garage.box(-1.8, -0.8, -4, 3.6, 3.2, 8, 0xe6e1d4);
  roof(garage.at(-1.8, 0, -4), 3.6, 8, 2.4, 1.5, red);
  garage.wall(-1.3, 0, 4.03, 2.6, 2, 0x8d9299);
}

// The bicycles have a wooden shed at the end of the car park wing.
function bikeShed(m: Model) {
  const p = m.at(-46.6, 0, -61.6).level();
  p.box(0, -0.4, 0, 3.8, 2.5, 4.2, 0x8a6a48, windows);
  p.box(-0.2, 2.1, -0.2, 4.2, 0.14, 4.6, 0x4a4a50, roofFelt);
}

export function corner(m: Model, night: boolean, assets?: Actor[]) {
  const house = m.level(block.level);
  walls(house);
  roofs(house);
  lyngbyvej(house, night);
  ellegardsvej(house, night, assets);
  rear(house, night);
  yardSides(house, night);
  balconies(house, night);
  terrace(house, night);
  yardFloor(m);
  bikeShed(m);
  marketFront(along(house, market).level(land(market.x, market.z)));
  for (const [i, { x, y, z, angle, kind }] of visits.entries())
    if (kind === 'shop') shopDoorway(m.at(x, y, z, angle).level(), i === 0 ? 0x39583c : 0x394252, night);
}
