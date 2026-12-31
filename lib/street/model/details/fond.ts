// What somebody in a garden is fond of: the washing in the wind, a house for the birds, a
// gnome, a hammock, and the cat that watches who goes by.
import type { Point } from '@/lib/street/render';
import { dark, PI, white } from '../materials';
import { lathe, rod, type Draw } from './kit';

const WOOD = 0x8a6a4a;
export const laundry: Draw = (m, r, rich) => {
  for (const x of [-1.45, 1.45]) {
    rod(m, [x, 0, 0], [x, 1.85, 0], 0.035, 0x8d9095);
    rod(m, [x, 1.8, -0.42], [x, 1.8, 0.42], 0.025, 0x8d9095);
  }
  for (const z of [-0.36, 0.36]) {
    m.wire([-1.45, 1.8, z], [1.45, 1.8, z], 0xc9c3b4);
    for (let x = -1.3; x < 1; ) {
      const w = r.pick([0.3, 0.42, 0.8]), h = w === 0.8 ? 0.95 : r.between(0.45, 0.8), colour = r.pick([white, 0x5f86b0, 0xc0564a, 0xe0b84a, 0x7fa08a, 0xd9d2c0, 0x3f4f6a]), out = r.between(-0.12, 0.12);
      if (rich || w > 0.3) m.face([[x, 1.79, z], [x + w, 1.79, z], [x + w, 1.79 - h, z + out], [x, 1.79 - h, z + out]], colour);
      x += w + 0.08;
    }
  }
};
export const birdHouse: Draw = (m, r, rich) => {
  const colour = r.pick([0xb5442f, 0x5f86a0, WOOD, 0xe0d8c4]);
  rod(m, [0, 0, 0], [0, 1.5, 0], 0.035, WOOD);
  m.box(-0.13, 1.48, -0.12, 0.26, 0.24, 0.24, colour);
  for (const a of [PI / 2, -PI / 2]) m.at(0, 0, 0, a).face([[-0.18, 1.92, 0], [0.18, 1.92, 0], [0.18, 1.69, 0.19], [-0.18, 1.69, 0.19]], 0x3f3f45);
  if (rich) m.wall(-0.03, 1.58, 0.125, 0.06, 0.07, dark);
};
export const gnome: Draw = (m, r) => {
  const coat = r.pick([0x3f6aa8, 0x4f8a4a, 0xb58a3a]);
  lathe(m, 0, 0, [[0.05, 0.3], [0.12, 0.2], [0.13, 0]], 6, coat);
  lathe(m, 0, 0, [[0.05, 0.4], [0.075, 0.35], [0.05, 0.28]], 6, 0xe0b08a);
  m.face([[-0.06, 0.34, 0.075], [0.06, 0.34, 0.075], [0, 0.2, 0.12]], white);
  lathe(m, 0, 0, [[0, 0.6], [0.085, 0.38]], 6, 0xc0392b);
};
// It sits, and has its tail round its feet.
export const cat: Draw = (m, r) => {
  const colour = r.pick([0x2a2a2e, 0xc7843f, 0x8d8a86, 0xe8e2d4]);
  lathe(m, -0.03, 0, [[0.05, 0.27], [0.09, 0.2], [0.12, 0.04], [0.12, 0]], 6, colour, undefined, 1.15, 0.85);
  lathe(m, 0.06, 0, [[0.03, 0.4], [0.07, 0.35], [0.055, 0.26]], 6, colour);
  for (const z of [-0.045, 0.045]) m.face([[0.05, 0.45, z], [0.08, 0.37, z + 0.02], [0.05, 0.37, z - 0.02]], colour);
  const tail: Point[] = [[-0.12, 0.03, 0.05], [0, 0.03, 0.15], [0.14, 0.03, 0.1]];
  for (let i = 1; i < 3; i++) rod(m, tail[i - 1], tail[i], 0.025, colour);
};
export const hammock: Draw = (m, r, rich) => {
  const cloth = r.pick([0xc0564a, 0xe0c078, 0x5f86a0]), line: Point[] = [[-1.25, 1.05, 0], [-0.7, 0.62, 0], [0, 0.46, 0], [0.7, 0.62, 0], [1.25, 1.05, 0]];
  for (const x of [-1, 1]) rod(m, [x * 0.8, 0.04, 0], [x * 1.45, 1.25, 0], 0.05, WOOD);
  m.box(-0.85, 0, -0.05, 1.7, 0.08, 0.1, WOOD);
  for (const x of [-0.8, 0.8]) m.box(x - 0.05, 0, -0.42, 0.1, 0.08, 0.84, WOOD);
  for (let i = 1; i < line.length; i++) {
    const [[x, y], [u, v]] = [line[i - 1], line[i]];
    m.face([[x, y, -0.36], [u, v, -0.36], [u, v, 0.36], [x, y, 0.36]], cloth);
    if (rich) m.face([[x, y + 0.01, -0.12], [u, v + 0.01, -0.12], [u, v + 0.01, 0.12], [x, y + 0.01, 0.12]], white);
  }
};
export const fond = { laundry, birdHouse, gnome, cat, hammock } as const;
