// Vangede station, which stands across its own railway like a bridge: the low dark building,
// and the mast across the road. The tracks under it are in ./tunnel, the platform is in
// ./platform, what is in front of it in ./forecourt, where one parks behind it in ./yard, the
// offices beside it in ./offices, and what grows on the slopes in ./scrub.
import type { Model } from '@/lib/street/render';
import { FLOOR, house, locate, STAIRS, TUNNEL } from '@/lib/street/town/rail';
import { HALL } from '@/lib/street/trains/places';
import { brick, dark, glass, letters, PI, reflection, white } from '../materials';
import { forecourt } from './forecourt';
import { offices } from './offices';
import { platform } from './platform';
import type { Work } from './railway';
import { scrub } from './scrub';
import { yard } from './yard';

// Its walls stand on what is over the railway: see ./tunnel. Along x is its front, and its
// depth is towards the platform, where the stairs come up.
const DOOR = { from: 16.4, to: 19 } as const, HALLWAY = { to: 23.6, deep: 3.1, high: 2.6 } as const;
function building(m: Model, night: boolean) {
  const p = m.level(FLOOR).at(house.x, 0, house.z, house.angle), { long: w, deep: d } = house, h = 4.2, lit = night ? 0x1f6e3b4 : glass;
  const BRICK = 0x7d6a5c, FRAME = 0x33363f, low = TUNNEL.high - FLOOR;
  const front = p.at(w, 0, 0, PI), back = p.at(0, 0, d);
  // A wall, but for the opening that one walks through.
  const side = (q: Model, from: number, to: number, under: number, over: number) => {
    q.wall(0, under, 0, from, h - under, BRICK, brick);
    q.wall(to, under, 0, w - to, h - under, BRICK, brick);
    q.wall(from, over, 0, to - from, h - over, BRICK, brick);
    // Glass on either side of it, in panes.
    for (const [a, b] of [[6, from - 0.25], [to + 0.25, 28]]) {
      const count = Math.round((b - a) / 2.4), pane = (b - a) / count;
      q.wall(a, 0.1, 0.04, b - a, 3.2, dark);
      for (let i = 0; i < count; i++) q.wall(a + i * pane + 0.08, 0.2, 0.07, pane - 0.16, 3, lit, reflection);
    }
    q.box(5.9, 3.32, 0, 22.2, 0.72, 0.24, FRAME);
    q.wall(11.2, 3.4, 0.3, 11.6, 0.55, night ? 0x1fff6da : white, letters('VANGEDE STATION'), true);
  };
  const stairs = STAIRS.off - locate(back.x, back.z).off;
  side(front, w - DOOR.to, w - DOOR.from, -0.6, HALLWAY.high);
  side(back, stairs - STAIRS.half, stairs + STAIRS.half, low, HALL.high);
  for (const q of [p.at(0, 0, 0, PI / 2), p.at(w, 0, d, -PI / 2)]) q.wall(0, -4, 0, d, h + 4, BRICK, brick);
  p.box(-1.2, h, -1.6, w + 2.4, 0.55, d + 3.2, FRAME);
  // What one sees of the inside from the street: a way in that turns a corner.
  const light = night ? 0x1c9b48e : 0xb9ab92, { to, deep, high } = HALLWAY, wide = to - DOOR.from + 1;
  const q = p.at(DOOR.from - 1, 0, 0.1);
  q.floor(0, 0.03, -0.1, wide, deep, night ? 0x18a7f70 : 0x8a7f70);
  q.floor(0, high, 0, wide, deep, light);
  q.wall(0, 0, deep, wide, high, light);
  for (const x of [0, wide]) q.at(x, 0, 0, PI / 2).wall(0, 0, 0, deep, high, light);
}

// The mast that stands among the old pines on the corner across from the Lidl, and the box
// for its cables, which somebody has painted.
function mast(m: Model) {
  const p = m.at(-778.6, 0, -702.6);
  p.box(-0.22, 0, -0.22, 0.44, 26, 0.44, 0x9aa0a6);
  p.wire([0, 0, 0], [0, 28, 0], 0x9aa0a6);
  for (const [i, y] of [22.5, 22.5, 22.5, 18.6].entries()) p.at(0, 0, 0, i * 2.1).box(-0.16, y, 0.4, 0.32, 2.3, 0.16, 0xe3e2dc);
  const box = m.at(-787.6, 0, -682.6, house.angle + PI);
  box.box(-1.5, 0, -0.8, 3, 1.9, 1.6, 0x7f8a84);
  box.wall(-1.2, 0.35, 0.82, 2.2, 0.75, 0x8a4a7a, letters('VANGEDE'), true);
  box.wall(-1.17, 0.42, 0.83, 2.2, 0.75, 0xe0c040, letters('VANGEDE'), true);
}

// All of it, in pieces that are built one after the other, each with the place that its middle
// is on.
const at = (x: number, z: number, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) draw(m, night);
};
export const station: readonly Work[] = [
  at(-778, -698, mast), ...yard, ...platform, ...offices, ...forecourt, at(house.x, house.z, building), scrub,
];
