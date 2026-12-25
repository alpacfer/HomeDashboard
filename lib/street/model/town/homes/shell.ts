// The walls and the roofs of the houses in the town, and what they are made of.
import { Model, solid, texture, type Point, type Texture } from '@/lib/street/render';
import type { Cover, Stuff } from '@/lib/street/town/portraits';
import { brick, PI, tile, turn } from '../../materials';

export const CHALK = 0xe8e2d4, INK = 0x3f4149, STONE = 0xa9a397, PLINTH = 0x7a7671;
// Boards, each a hand high.
export const boards = texture(2.4, (x, y) => (y % 11 < 2 ? 11 : 14.5 + ((y / 11) | 0) % 3 * 0.7));
boards.coarse = solid.pixels;
export const stuff: Record<Stuff, readonly [colour: number, stone: Texture]> = {
  red: [0xa9563d, brick], deep: [0x8a4635, brick], berry: [0x8f4038, brick], yellow: [0xc9a564, brick], gold: [0xd6a850, solid], white: [CHALK, solid],
  cream: [0xdfd0ad, solid], rose: [0xd8b09c, solid], ochre: [0xcd9d50, solid], grey: [0x9a968e, solid], ash: [0xa5a29a, solid],
  ochreboards: [0xb98a45, boards], greenboards: [0x66724f, boards], brownboards: [0x6b4a36, boards], blackboards: [0x3b3a3d, boards], timber: [0x9a7a58, boards],
};
export const cover: Record<Cover, readonly number[]> = {
  red: [0xad5036, 0xad5036, 0xb96240, 0x9c4a38], brown: [0x8b5a47, 0x6f4e40, 0x5f463c], black: [0x40434d, 0x383a42, 0x4a4b50], grey: [0x6b6f7a, 0x77736e], flat: [0x555864, INK, CHALK],
};

// Four walls from below the ground to the eaves, the front first and then round to the left
// as seen from it. (0, 0) is the corner at the back on the left, and the front is at z = d.
export function shell(m: Model, w: number, d: number, h: number, colour: number, [front, right, back, left]: readonly Texture[], low = -0.7) {
  const from = m.mesh.length;
  m.wall(0, low, d, w, h - low, colour, front);
  m.at(w, 0, 0, PI).wall(0, low, 0, w, h - low, colour, back);
  m.at(w, 0, d, -turn).wall(0, low, 0, d, h - low, colour, right);
  m.at(0, 0, 0, turn).wall(0, low, 0, d, h - low, colour, left);
  for (let i = from; i < m.mesh.length; i++) m.mesh[i].outward = true;
}

// A roof with its ridge along x. `hip` is how much of the end slopes too: none of it on a
// plain gable, 1 for a roof that slopes to all four sides. Returns how high it is where.
export function pitched(m: Model, w: number, d: number, h: number, rise: number, hip: number, colour: number, wall: number, stone: Texture, over = 0.35) {
  const slope = rise / (d / 2), low = h - over * slope, top = h + rise, inset = hip * (d / 2), cut = top - hip * rise;
  const at = (z: number) => low + (z + over) * slope, side = (cut - low) / slope - over;
  if (hip >= 0.99) {
    const p: Point = [d / 2, top, d / 2], q: Point = [Math.max(d / 2 + 0.1, w - d / 2), top, d / 2];
    m.face([p, q, [w + over, low, d + over], [-over, low, d + over]], colour, tile, 1.05);
    m.face([q, p, [-over, low, -over], [w + over, low, -over]], colour, tile, 0.73);
    m.face([[-over, low, -over], [-over, low, d + over], p], colour, tile, 0.64);
    m.face([[w + over, low, d + over], [w + over, low, -over], q], colour, tile, 0.93);
    return at;
  }
  const p: Point = [inset - over, top, d / 2], q: Point = [w - inset + over, top, d / 2];
  const front: Point[] = [p, q], back: Point[] = [q, p];
  if (hip) {
    front.push([w + over, cut, d - side]);
    back.push([-over, cut, side]);
  }
  front.push([w + over, low, d + over], [-over, low, d + over]);
  back.push([-over, low, -over], [w + over, low, -over]);
  if (hip) {
    front.push([-over, cut, d - side]);
    back.push([w + over, cut, side]);
    m.face([[-over, cut, side], [-over, cut, d - side], p], colour, tile, 0.64);
    m.face([[w + over, cut, d - side], [w + over, cut, side], q], colour, tile, 0.93);
  }
  m.face(front, colour, tile, 1.05);
  m.face(back, colour, tile, 0.73);
  for (const [x, shade, one] of [[0, 0.66, false], [w, 1, true]] as const) {
    const line: Point[] = hip ? [[x, cut, side], [x, cut, d - side], [x, h, d], [x, h, 0]] : [[x, top - 0.12, d / 2], [x, h, d], [x, h, 0]];
    m.face(one ? line.reverse() : line, wall, stone, shade);
  }
  return at;
}

// A roof that goes up steeply all round, and is nearly flat above that.
export function mansard(m: Model, w: number, d: number, h: number, colour: number) {
  const o = 0.3, i = 1.1, up = h + 2.5;
  const low: Point[] = [[-o, h, d + o], [w + o, h, d + o], [w + o, h, -o], [-o, h, -o]], high: Point[] = [[i, up, d - i], [w - i, up, d - i], [w - i, up, i], [i, up, i]];
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    m.face([high[k], high[n], low[n], low[k]], colour, tile, [1.02, 0.93, 0.73, 0.68][k]);
  }
  m.face([high[3], high[2], high[1], high[0]], colour, tile);
  return (z: number) => h + ((z + o) * 2.5) / (i + o);
}
export function slab(m: Model, w: number, d: number, h: number, colour: number, over = 0.15, thick = 0.28) {
  m.box(-over, h, -over, w + 2 * over, thick, d + 2 * over, colour);
}

// Something flat on the front half of a roof: a rooflight, or panels for the sun.
export function onRoof(m: Model, x: number, wide: number, from: number, to: number, d: number, at: (z: number) => number, colour: number, tex = solid) {
  m.face([[x, at(to) + 0.07, d - to], [x + wide, at(to) + 0.07, d - to], [x + wide, at(from) + 0.07, d - from], [x, at(from) + 0.07, d - from]], colour, tex);
}
