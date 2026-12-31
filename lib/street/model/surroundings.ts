// The buildings nobody goes in: the houses on every plot in lib/street/plan.ts,
// the school, and the yellow house on the corner of Gentoftegade. The flats and the gym of
// Kongelysvej are in ./kongelysvej.

import { Model, type Point } from '@/lib/street/render';
import { plots, school, sheds, wings } from '@/lib/street/plan';
import { white, metal, glass, red, gold, lamp, green, tile, asphalt, lawn, paving, windows, reflection } from './materials';
import { tree } from './shapes';
import { type Actor, obstacle } from './actor';
import { roof, house, pane } from './building';
import { parkedCar } from './vehicles';
import { aside } from './details/aside';

function villa(
  plot: Model,
  w: number,
  d: number,
  floors: number,
  roofIndex: number,
  night: boolean,
  rng: () => number,
) {
  // Level, so whoever comes home stands on the ground and the floor is not askew.
  const base = plot.at(-w / 2, 0, -d / 2);
  house(
    base,
    w,
    d,
    floors * 3.2,
    [0xb67452, 0xcba778, 0xd6c6a9, 0xa36549][Math.floor(rng() * 4)],
    roofIndex ? red : metal,
  );
  if (w < 17 && d < 19) {
    const front = base.at(w / 2, 0, d);
    front.wall(-0.77, 0.14, 0.08, 1.54, 2.4, white);
    front.wall(-0.63, 0.18, 0.1, 1.26, 2.25, rng() > 0.5 ? 0x305450 : 0x824739);
    front.wall(-0.44, 1.3, 0.12, 0.88, 0.85, night && Math.round(base.x) % 3 === 0 ? lamp : glass, reflection);
    aside(front, 0.19, 0.08, (front) => front.box(0.35, 1.06, 0.12, 0.19, 0.08, 0.08, gold));
    front.box(-0.87, 2.51, 0.01, 1.74, 0.14, 0.44, metal);
    front.floor(-0.87, 0.14, 0, 1.74, 2.21, 0xc0ad95, paving);
  }
}

// Just the four elevations and a pitched silhouette beyond the
// foreground. No chimney, garden furniture or subpixel trim.
function distantHouse(p: Model, w: number, d: number, h: number, wall: number, colour: number) {
  p.box(0, 0, 0, w, h, d, wall, windows);
  const a: Point = [0, h, 0],
    b: Point = [w, h, 0],
    c: Point = [w, h, d],
    e: Point = [0, h, d];
  const l: Point = [1, h + 2.9, d / 2],
    q: Point = [w - 1, h + 2.9, d / 2];
  p.face([a, b, q, l], colour, tile, 0.76);
  p.face([l, q, c, e], colour, tile);
  p.face([a, e, l], colour, tile, 0.65);
  p.face([c, b, q], colour, tile, 0.87);
}

// What is built on: walls and a roof, and no door. A shed has a flat roof, or one that slopes a little.
function annex(plot: Model, w: number, d: number, h: number, wall: number, colour: number) {
  const p = plot.at(-w / 2, 0, -d / 2);
  p.box(0, 0, 0, w, h, d, wall, windows);
  roof(p, w, d, h, Math.min(2.6, Math.min(w, d) * 0.3), colour, away(plot));
}
// Farther from the corner block than this nobody comes near enough to see a door or a gutter.
const away = ({ x, z }: Model) => Math.hypot(x + 20, z + 60) > 110;
function outhouse(plot: Model, w: number, d: number, red: number, luck: number) {
  const p = plot.at(-w / 2, 0, -d / 2), wall = [0x7d6a55, 0x5b5f5a, 0xb8ab94, 0x8a4f3c][luck % 4];
  p.box(0, 0, 0, w, 2.25, d, wall);
  const top = red ? 0x9a5240 : [0x55565c, 0x8d8b86, 0x6d6a66][luck % 3];
  if (away(plot)) {
    p.floor(-0.15, 2.3, -0.15, w + 0.3, d + 0.3, top);
    return;
  }
  p.box(-0.15, 2.25, -0.15, w + 0.3, 0.16, d + 0.3, top);
  p.wall(w * 0.2, 0.05, d + 0.02, Math.min(2.3, w * 0.6), 1.95, [0xd8d2c2, 0x4c5a4e, 0x6b5a48][luck % 3]);
}

export function houses(m: Model, night: boolean, rng: () => number, assets?: Actor[]) {
  // A tree that is in ./town now had this one. Without it every house here changes its colour.
  rng();
  for (const [x, z, w, d, a, n, r] of plots) {
    const plot = m.at(x, 0, z, a).level();
    if (Math.hypot(x, z) < 148) {
      obstacle(assets, plot, w, d);
      villa(plot, w, d, n, r, night, rng);
    } else {
      const p = plot.at(-w / 2, 0, -d / 2);
      const wall = [0xca9470, 0xc5ac86, 0xd3c2a3, 0xa36c50][Math.abs(Math.floor(z)) % 4];
      distantHouse(p, w, d, n * 3.2, wall, r ? red : metal);
    }
  }
  for (const [x, z, w, d, a, n, r] of wings) {
    const plot = m.at(x, 0, z, a).level();
    if (Math.hypot(x, z) < 148) obstacle(assets, plot, w, d);
    annex(plot, w, d, n * 3.2 - 0.25, [0xc58f6c, 0xc5ac86, 0xd3c2a3, 0xa36c50][Math.abs(Math.floor(z)) % 4], r ? red : metal);
  }
  for (const [i, [x, z, w, d, a, r]] of sheds.entries()) {
    const plot = m.at(x, 0, z, a).level();
    if (Math.hypot(x, z) < 148) obstacle(assets, plot, w, d);
    outhouse(plot, w, d, r, i);
  }
}

// The yard goes from Lyngbyvej, behind the hedge, round the pitches and the whole school.
const YARD = [[46, 100], [56, 95], [75, 107], [113, 128], [209, 186], [186, 229], [162, 247], [46, 207]] as const;

export function schoolGrounds(m: Model, east: Model) {
  const p = east.at(school.x, 0, school.z);
  m.face(YARD.map(([x, z]): Point => [x, 0.045, z]).reverse(), 0xbbb2a1, paving);
  p.floor(-39, 0.058, 1, 35, 25, 0x859645, lawn);
  for (const x of [-39, -21.5, -4]) p.floor(x, 0.07, 1, 0.19, 25, white);
  for (const z of [1, 26]) p.floor(-39, 0.07, z, 35, 0.19, white);
  for (const x of [-39, -4]) {
    for (const z of [10, 17]) p.box(x, 0, z, 0.14, 2.4, 0.14, white);
    p.box(x, 2.4, 10, 0.14, 0.12, 7, white);
  }
  for (const [x, z, w, d, h] of [
    [0, 0, 77, 15, 7],
    [0, 15, 17, 50, 10],
    [0, 46, 99, 21, 10],
    [85, 13, 16, 34, 10],
    [-17, 28, 14, 30, 4],
    [-11, 67, 25, 26, 6],
  ]) {
    p.box(x, 0, z, w, h, d, 0xb09d78, windows);
    p.box(x - 0.18, h, z - 0.18, w + 0.36, 0.43, d + 0.36, 0x484753);
    for (let j = 4; j < w - 2; j += 8) p.box(x + j, h + 0.44, z + 4, 2, 0.5, 2, 0x898891);
  }
  for (let i = 0; i < 5; i++) tree(p.at(23 + 13 * i, 0, 28 + (i % 2) * 8), 8, green);
}

// The house of yellow brick between Lyngbyvej and Gentoftegade, with rows of
// round-topped dormers in a red roof.
export function yellowHouse(m: Model, night: boolean, assets?: Actor[]) {
  const [w, d] = [31.8, 14.4], p = m.at(64.7, 0, -73.9, -0.73).level(), base = p.at(-w / 2, 0, -d / 2);
  base.box(0, -0.8, 0, w, 10, d, 0xd2b06d, windows);
  roof(base, w, d, 9.2, 4, red);
  obstacle(assets, p, w, d);
  for (const side of [p.at(0, 0, 0), p.at(0, 0, 0, Math.PI)])
    for (const x of [-11, -7.3, -1.8, 1.8, 7.3, 11]) {
      side.box(x - 0.8, 9.3, d / 2 - 2.6, 1.6, 1.7, 2.2, 0x8e97a3);
      pane(side, x - 0.55, 9.5, 1.1, 1.2, night && x > 5);
    }
}

// The slanted bays between that house and Gentoftegade.
export function angledParking(m: Model, assets?: Actor[]) {
  const ground: Point[] = [[48.1, 0.071, -43.2], [86.5, 0.071, -79.6], [93.5, 0.071, -65.9], [58.4, 0.071, -35.5]];
  m.face(ground, 0x969187, asphalt);
  const row = m.at(58.5, 0, -52.4, -0.73);
  for (let i = 0; i < 12; i++) {
    row.floor(2.6 * i, 0.09, -0.4, 0.1, 5, white);
    if (i % 3 !== 2 && i < 11) parkedCar(assets, row.at(2.6 * i + 1.35, 0.09, 2.1, Math.PI / 2), i);
  }
  // Where Gentoftegade used to join Lyngbyvej is a paved place for bicycles.
  m.at(49, 0, -33, -0.73).floor(0, 0.085, -3.5, 14, 7, 0xb5ab9b, paving);
  for (let i = 0; i < 6; i++) m.box(50 + i * 0.7, 0.08, -38.6 - i * 0.6, 0.06, 0.8, 0.9, metal);
}

// Two pitches behind the trees, one of them of artificial grass.
export function sportsGround(m: Model) {
  for (const [[x, z], [u, v], width, colour] of [
    [[66.2, 129.3], [79.5, 108.5], 34.7, 0x5f8a45],
    [[57.1, 107.6], [71.5, 117.4], 8.8, 0xa65a43],
  ] as const) {
    const length = Math.hypot(u - x, v - z), pitch = m.at(x, 0, z, Math.atan2(v - z, u - x));
    pitch.floor(0, 0.06, 0, length, width, colour, lawn);
    for (const [a, b, w, d] of [[0, 0, length, 0.14], [0, width, length, 0.14], [0, 0, 0.14, width], [length, 0, 0.14, width], [0, width / 2, length, 0.14]])
      pitch.floor(a, 0.075, b, w, d, white);
  }
}
