// The buildings nobody goes in: the houses on every plot in lib/street/plan.ts,
// the school, the flats in their court, the gym and the yellow house on the corner
// of Gentoftegade.

import { Model, type Point } from '@/lib/street/render';
import { plots, school } from '@/lib/street/plan';
import { white, metal, glass, red, gold, lamp, green, tile, asphalt, lawn, paving, windows, reflection, letters } from './materials';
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
    const garden = base.grounded();
    tree(garden.at(-2, 0, d * 0.42), 6 + rng() * 6, rng() > 0.5 ? green : 0x83943c);
    for (const x of [-1, w / 2 + 1]) garden.box(x, 0.04, d + 0.64, w / 2, 1.12, 0.62, 0x637138, lawn);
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
      if (x % 3 === 0) tree(p.grounded().at(w / 2, 0, d + 1), 8 + rng() * 5, green);
    }
  }
}

export function schoolGrounds(east: Model) {
  const p = east.at(school.x, 0, school.z);
  p.floor(-61, 0.045, -2, 173, 100, 0xbbb2a1, paving);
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

// The brick flats beyond the hedge of the car park, three storeys round a court.
export function courtFlats(m: Model, assets?: Actor[]) {
  const court = m.at(-62.8, 0, -73.9, 0.4).level();
  court.floor(-9, 0.3, -9, 18, 17, 0x7f954d, lawn);
  for (const [x, z, w, d] of [
    [-17, -16, 34, 9],
    [-17, 7, 34, 9],
    [8, -7, 9, 14],
    [-17, -7, 8, 14],
  ]) {
    court.box(x, -1.2, z, w, 10.2, d, 0xa8644a, windows);
    roof(court.at(x, 0, z), w, d, 9, 1.5, 0x6b6f7a);
    obstacle(assets, court.at(x + w / 2, 0, z + d / 2), w, d);
  }
}

// The gym across Kongelysvej: white, with few windows, under a dark roof with
// rooflights in it, and a stair tower on the corner.
export function gym(m: Model, night: boolean, assets?: Actor[]) {
  const [w, d] = [34.4, 21];
  const p = m.at(-35.4 - w / 2, 0, -104.1, 0.04).level();
  p.box(0, -0.6, -d, w, 6.4, d, 0xe2ded2);
  p.box(0, -0.6, 0.02, w, 1.2, 0.05, 0x8d8f94);
  roof(p.at(0, 0, -d), w, d, 5.8, 2.6, 0x454b5a);
  for (const x of [11, 18, 25]) p.box(x, 7, -5.2, 2.6, 0.5, 2.6, white);
  for (let i = 0; i < 9; i++) pane(p, 1.6 + i * 3.5, 3.3, 1.5, 1.2, night && i % 2 === 0);
  for (let i = 0; i < 5; i++) pane(p, 3.4 + i * 5.2, 0.9, 1.5, 1.2, night);
  // The wing towards Lyngbyvej, and its sign.
  const wing = m.at(-18.4, 0, -106, 0.04).level();
  wing.box(0, -0.6, -19, 5.6, 7.4, 19, 0xe8e4da);
  wing.box(-0.1, 6.8, -19.1, 5.8, 0.24, 19.2, 0x3f4452);
  const side = wing.at(5.6, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 5; i++) for (const y of [1, 4]) pane(side, 1.4 + i * 3.6, y, 1.6, 1.5, night && i !== 2);
  wing.wall(1, 4.9, 0.05, 3.6, 0.9, 0x2a5457);
  wing.wall(1.15, 5, 0.07, 3.3, 0.7, 0x1d7f0dd, letters('PUREGYM'), true);
  pane(wing, 1.6, 0.3, 2.4, 2.3, night);
  obstacle(assets, p.at(w / 2, 0, -d / 2), w, d);
  obstacle(assets, m.at(-15.6, 0, -115.5, 0.04), 5.6, 19);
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
