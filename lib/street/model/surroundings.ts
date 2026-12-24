// The buildings nobody goes in: the houses on every plot in lib/street/plan.ts,
// the school, the flats in their court and the gym.

import { Model, type Point } from '@/lib/street/render';
import { plots, school } from '@/lib/street/plan';
import { white, metal, glass, red, gold, lamp, green, tile, lawn, paving, windows, reflection, letters } from './materials';
import { tree } from './shapes';
import { type Actor, obstacle } from './actor';
import { roof, house, pane } from './building';

function villa(
  plot: Model,
  w: number,
  d: number,
  floors: number,
  roofIndex: number,
  night: boolean,
  rng: () => number,
) {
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
    front.box(0.35, 1.06, 0.12, 0.19, 0.08, 0.08, gold);
    front.box(-0.87, 2.51, 0.01, 1.74, 0.14, 0.44, metal);
    tree(base.at(-2, 0, d * 0.42), 6 + rng() * 6, rng() > 0.5 ? green : 0x83943c);
    for (const x of [-1, w / 2 + 1]) base.box(x, 0.04, d + 0.64, w / 2, 1.12, 0.62, 0x637138, lawn);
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
  for (const [x, z, w, d, a, n, r] of plots) {
    const plot = m.at(x, 0, z, a);
    if (Math.hypot(x, z) < 148) {
      obstacle(assets, plot, w, d);
      villa(plot, w, d, n, r, night, rng);
    } else {
      const p = plot.at(-w / 2, 0, -d / 2);
      const wall = [0xca9470, 0xc5ac86, 0xd3c2a3, 0xa36c50][Math.abs(Math.floor(z)) % 4];
      distantHouse(p, w, d, n * 3.2, wall, r ? red : metal);
      if (x % 3 === 0) tree(p.at(w / 2, 0, d + 1), 8 + rng() * 5, green);
    }
  }
}

export function schoolGrounds(east: Model) {
  const p = east.at(school.x, 0, school.z);
  p.floor(-61, 0.032, -2, 173, 100, 0xbbb2a1, paving);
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

export function courtFlats(m: Model) {
  const court = m.at(-59, 0, -69, 0.41);
  court.floor(-16, 0.04, -14, 31, 29, 0x7f954d, lawn);
  for (const [x, z, w, d] of [
    [-16, -15, 31, 9],
    [-16, 6, 33, 10],
    [6, -6, 9, 12],
  ]) {
    court.box(x, 0.1, z, w, 6.6, d, 0xb67450, windows);
    roof(court.at(x, 0, z), w, d, 6.7, 1.36, metal);
  }
  court.box(-18, 0, -15, 1, 1.7, 31, green, lawn);
}

// Gym at the west end of Kongelysvej, with the three white rooflights.
export function gym(m: Model, night: boolean) {
  const p = m.at(-30, 0, -105.6);
  p.box(-18, 0, -21, 36, 6.7, 21, 0xc6b69b);
  p.box(-18, 6.7, -21, 36, 0.48, 21, 0x474350);
  for (let i = 0; i < 3; i++) p.box(-9 + i * 6, 7.18, -7, 3.4, 0.35, 3.4, white);
  for (let i = 0; i < 11; i++) pane(p, -17 + i * 3.15, 0.38, 2.9, 3, night);
  p.wall(-7, 3.69, 0.13, 14, 2.73, 0x2a5457);
  p.wall(-6, 4.14, 0.15, 12, 1.86, 0x1d7f0dd, letters('PUREGYM'), true);
}
