// Izzi Pizza: the house on Lyngbyvej with the shop in it, the pizzas, and the glass door. Its car
// park is in ./pizzeria/court, and what stands about the house in ./pizzeria/yard.
// Who comes there and why is for them to decide (lib/street/people.ts).

import { land } from '@/lib/street/land';
import { pizzaDoor, pizzaFront, pizzaHome, pizzaTables } from '@/lib/street/pizza';
import type { Cast } from '@/lib/street/physics';
import { Model } from '@/lib/street/render';
import {
  PI, turn, white, metal, dark, glass, lamp, green, brick, leaves, paving, letters,
} from './materials';
import { model } from './shapes';
import { type Actor, obstacle } from './actor';
import { roof, pane, sliding } from './building';
import { aside, closeBy } from './details/aside';
import { laid } from './details/flats';
import { lathe } from './details/kit';
import { court } from './pizzeria/court';
import { firewood, merianvej, totems } from './pizzeria/yard';

function pie(m: Model) {
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4,
      b = a + PI / 4;
    for (const [r, h, c] of [
      [0.263, 0.018, 0xbf692d],
      [0.223, 0.025, 0xffc963],
    ]) {
      m.face(
        [
          [0, h, 0],
          [r * Math.cos(a), h, r * Math.sin(a)],
          [r * Math.cos(b), h, r * Math.sin(b)],
        ],
        c,
      );
    }
    m.floor(0.152 * Math.cos(a) - 0.032, 0.029, 0.152 * Math.sin(a) - 0.032, 0.064, 0.064, i % 3 ? 0xb63321 : green);
  }
}

const cream = 0xffedc4,
  wine = 0xc22f28,
  trim = 0x2c2f38,
  yellow = 0xd8b06c;

// The shop's end of the front: glass from the kerb stone up, under a thin flat
// canopy, with the red sign over it and the menu and the oven behind the panes.
function shopfront(p: Model, night: boolean) {
  const { u } = pizzaFront.door;
  p.wall(10.1, 0.12, 0.03, 5.7, 2.75, trim);
  p.box(10.1, 0, 0.02, 5.7, 0.42, 0.1, yellow, brick);
  p.box(10.0, 3, 0.02, 5.8, 0.72, 0.16, wine);
  p.wall(10.9, 3.1, 0.2, 4.1, 0.52, 0x1ffe5a0, letters('IZZI PIZZA'), true);
  p.wall(u - 0.93, 0.15, 0.035, 1.86, 2.41, 0x37292a);
  p.floor(u - 1, 0.165, 0, 2, 0.7, 0x42353a);
  for (const x of [10.25, 13.95]) {
    const w = 1.75;
    p.wall(x, 0.42, 0.05, w, 2.3, cream);
    p.wall(x + 0.07, 0.49, 0.06, w - 0.14, 2.16, night ? 0x1a46034 : 0x694234);
    if (x < 12) {
      p.wall(x + 0.2, 1.4, 0.075, 1.35, 0.6, 0x233d35);
      p.wall(x + 0.32, 1.72, 0.085, 1.1, 0.2, cream, letters('MENU'), true);
      for (const y of [1.48, 1.6]) p.wall(x + 0.35, y, 0.085, 1, 0.05, white);
    } else {
      p.wall(x + 0.25, 0.7, 0.075, 1.25, 1, 0xc77844, brick);
      p.wall(x + 0.45, 0.8, 0.085, 0.85, 0.5, dark);
      for (let f = 0; f < 6; f++)
        p.wall(x + 0.5 + 0.13 * f, 0.82, 0.095, 0.11, 0.16 + 0.12 * Math.sin(f * 2), f % 2 ? lamp : 0x1ff6331);
    }
    for (const v of [0.45, 1.25]) p.box(x + v, 2.42, 0.08, 0.2, 0.12, 0.14, lamp);
  }
  if (night) p.light(u, 2.6, 1.1);
}

// Two storeys of yellow brick with a hipped grey roof, its long side along
// Lyngbyvej. Past the shop is a white door to the flat, and then a blank grey
// wall with two slits.
function building(m: Model, night: boolean) {
  const { x, z, length, depth } = pizzaFront;
  const p = m.at(x, 0, z, pizzaFront.angle).level(land(x + 1.6, pizzaDoor.z));
  p.box(0, -0.8, -depth, length, 6.5, depth, yellow, brick);
  // The roof hangs out over the walls, dark green underneath, with a window here and there.
  p.box(-0.55, 5.5, -depth - 0.55, length + 1.1, 0.2, depth + 1.1, 0x34433c);
  roof(p.at(0, 0, -depth), length, depth, 5.7, 2.7, 0x55534e, true);
  p.box(depth * 0.42, 8.31, -depth / 2 - 0.13, length - depth * 0.84, 0.18, 0.26, 0x55534e);
  const slope = (t: number): [number, number] => [5.76 + 2.7 * t, 0.29 - 5.9 * t];
  for (const [u, t] of [[5.2, 0.5], [8.6, 0.34], [10.6, 0.5]]) {
    const [[y, v], [y1, v1]] = [slope(t), slope(t + 0.17)];
    p.face([[u, y, v], [u + 0.8, y, v], [u + 0.8, y1, v1], [u, y1, v1]], night && u > 10 ? 0x1ffd98a : glass);
  }
  p.box(11, 6.4, -depth * 0.55, 0.75, 2.9, 0.75, 0x35353a, brick);
  p.box(10.92, 9.3, -depth * 0.55 - 0.08, 0.91, 0.12, 0.91, metal);
  for (let i = 0; i < 7; i++) pane(p, 0.95 + i * 2.17, 3.95, 0.95, 1.05, night && (i === 1 || i === 4));
  // A thin canopy all along, and grey plaster on a foot of brick with two wide slits under it.
  p.box(0, 2.84, 0, length, 0.14, 0.85, 0x3f4549);
  p.wall(0.4, 0.45, 0.04, 6.9, 2.39, 0xa3a5a4);
  for (const u of [1, 4.4]) {
    p.wall(u - 0.07, 1.98, 0.05, 2.04, 0.64, trim);
    p.wall(u, 2.05, 0.06, 1.9, 0.5, glass);
  }
  closeBy(p, (p) => p.wall(3, 0.9, 0.06, 1.7, 0.7, 0x6f7f9c, letters('AXO'), true));
  // Ivy has come round the corner.
  p.wall(-0.3, -0.4, 0.12, 1.5, 3.3, 0x55742f, leaves, true);
  p.at(0, 0, -depth, turn).wall(-depth, -0.4, 0.1, 2.6, 4.4, 0x4f6d35, leaves, true);
  const home = p.at(length - (pizzaHome.z - (z - length)), 0, 0);
  home.wall(-0.6, 0.12, 0.05, 1.2, 2.4, trim);
  home.wall(-0.5, 0.14, 0.06, 1, 2.26, 0x2b2730);
  shopfront(p, night);
  // The other sides have ordinary windows.
  const back = p.at(length, 0, -depth, PI), north = p.at(length, 0, 0, -turn);
  for (const x of [1.5, 5.2, 9, 12.6]) for (const y of [1, 3.85]) pane(back, x, y, 1.4, 1.2, night && x === 5.2 && y > 2);
  pane(north, 7.6, 3.85, 1.3, 1.15, night);
  // To the car park it says once more who lives here, over a picture of what there is.
  north.box(0.7, 4.5, 0.02, 4.4, 0.95, 0.1, wine);
  north.wall(0.95, 4.62, 0.13, 3.9, 0.7, 0x1ffe5a0, letters('IZZI PIZZA'), true);
  north.box(0.7, 3.2, 0.02, 1.9, 1.15, 0.08, cream);
  const picture = north.at(1.65, 3.78, 0.12);
  for (const [r, colour, v] of [[0.5, 0xbf692d, 0], [0.42, 0xffc963, 0.012]]) picture.face(Array.from({ length: 8 }, (_, i) => [r * Math.cos((PI * i) / 4), r * Math.sin((PI * i) / 4), v]), colour);
  for (let i = 0; i < 5; i++) picture.wall(0.24 * Math.cos(i * 1.26) - 0.06, 0.24 * Math.sin(i * 1.26) - 0.06, 0.025, 0.12, 0.12, i % 2 ? 0xb63321 : green);
  // The flue of the oven, up along the wall and past the eaves.
  lathe(north, 6, 0.75, [[0.22, 8.3], [0.22, 8.1], [0.14, 8.05], [0.14, 2.2]], 6, 0xb9bec3);
  north.box(5.9, 2.1, 0, 0.2, 0.2, 0.8, 0xb9bec3);
}

function table(m: Model, x: number, z: number, assets?: Actor[]) {
  const t = m.at(x, 0.15, z);
  // Its chairs with it: there is no way between them.
  obstacle(assets, t, 0.88, 1.94);
  t.box(-0.3, 0, -0.3, 0.6, 0.05, 0.6, metal);
  t.box(-0.05, 0, -0.05, 0.1, 0.94, 0.1, trim);
  t.box(-0.44, 0.94, -0.44, 0.88, 0.07, 0.88, 0x3d4049);
  t.box(0.22, 1.01, 0.22, 0.12, 0.24, 0.12, wine);
  closeBy(t, (t) => laid(t, x * 7 + z));
  // Black chairs on the two free sides.
  for (const v of [-0.95, 0.6]) {
    t.box(-0.2, 0.42, v, 0.4, 0.05, 0.38, dark);
    t.box(-0.2, 0.47, v < 0 ? v : v + 0.33, 0.4, 0.45, 0.05, dark);
    aside(t, 0.1, 0.42, (t) => {
      for (const u of [-0.18, 0.14]) t.box(u, 0, v + 0.16, 0.04, 0.42, 0.04, dark);
    });
  }
}

export function pizzeria(m: Model, night: boolean, assets?: Actor[]) {
  court(m, night, assets);
  // In front of the shop, and slabs from the pavement to the roof over the bicycles.
  m.floor(-12.2, 0.11, 84, 4.4, 27.4, 0xb9b0a2, paving);
  m.floor(-19.2, 0.11, 70.6, 11.4, 20.6, 0xb9b0a2, paving);
  building(m, night);
  firewood(m, assets);
  merianvej(m, night, assets);
  totems(m, night, assets);
  for (const { x, z } of pizzaTables) table(m, x, z, assets);
}

// The leaf of that white door, hung like those of the flats (`homeLeaf` in ./building).
export const flatLeaf = model((m) => {
  const p = m.at(0.625, 0, -0.117);
  p.box(-0.5, 0.14, 0.07, 1, 2.26, 0.05, 0xeeeae0);
  p.wall(-0.36, 1.35, 0.125, 0.72, 0.8, glass);
});
export const outdoorOrder = model((m) => {
  m.box(-0.31, 0, -0.31, 0.62, 0.055, 0.62, white);
  m.box(0.28, 0.04, -0.31, 0.032, 0.51, 0.62, 0xe3b98e);
  pie(m.at(0, 0.052, 0));
});

// Its glass door, and how far those who go in and out have it open.
export function pizzaDoors(cast: Cast, opening: number) {
  for (let side = -1; side < 2; side += 2) {
    const leaf = cast.place();
    leaf.mesh = sliding[1][side === 1 ? 1 : 0];
    leaf.x = pizzaDoor.x + 0.18;
    leaf.z = pizzaDoor.z - side * opening * 0.86;
    leaf.y = 0.17;
    leaf.angle = pizzaFront.angle;
  }
}
