// The car park of the pizzeria: painted bays, the hedges and birches round it, the shed, the
// long roof over the bicycles, and what stands at the way in from Baldrianvej.
import { pizzaLot, pizzaParked, pizzaRack, pizzaShed, pizzaStand } from '@/lib/street/pizza';
import { Model, texture, type Point } from '@/lib/street/render';
import { type Actor, obstacle } from '../actor';
import { aside, closeBy } from '../details/aside';
import { bicycle } from '../details/drives';
import { chanceOf, rod, type Draw } from '../details/kit';
import { cabinet, hydrant, streetName } from '../details/pavement';
import { asphalt, dark, lawn, letters, metal, PI, roofFelt, white } from '../materials';
import { parkedCar } from '../vehicles';

const GRANITE = 0xb7b4ad, HEDGE = 0x5f7a37, RED = 0xc0392b;
const planks = texture(1.4, (x, y) => (x % 16 < 1 ? 8 : 14 + Math.sin((x >> 4) * 2.3) * 1.4 + (y % 41 ? 0 : -2)));
// Corrugated sheets that let the light through.
const sheet = texture(1.2, (x) => 14 + 1.6 * Math.sin((x / 128) * PI * 16));

// Something small of the street, put where it is seen from near enough only.
export function small(m: Model, draw: Draw, x: number, z: number, angle: number, size: readonly [number, number], night: boolean, seed = 5) {
  aside(m.at(x, 0.1, z, angle), size[0], size[1], (p) => draw(p, chanceOf(seed), false, night));
}

function hedge(m: Model, [x, z]: readonly [number, number], [u, v]: readonly [number, number], height: number, width: number, assets?: Actor[], short = 0) {
  const length = Math.hypot(u - x, v - z) - short, row = m.at(x, 0, z, Math.atan2(v - z, u - x));
  row.box(0, 0, -width / 2, length, height, width, HEDGE, lawn);
  obstacle(assets, row.at(length / 2, 0, 0), length, width);
}

function bicycles(m: Model, assets?: Actor[]) {
  const { x, z, angle, from, to, posts, hoops } = pizzaStand, p = m.at(x, 0, z, angle);
  // Only the posts are in anybody's way: people ride in between them.
  for (const u of posts) for (const v of [-2, 1.1]) {
    obstacle(assets, p.at(u, 0, v), 0.1, 0.1);
    p.box(u - 0.05, 0, v - 0.05, 0.1, 2.2, 0.1, 0x3d4449);
  }
  // It bends up in the middle, and lies on a rib over each pair of posts.
  const arc = [[-2.35, 2.1], [-1.3, 2.46], [-0.1, 2.54], [1.45, 2.2]];
  for (let i = 1; i < arc.length; i++) {
    const [[a, h], [b, k]] = [arc[i - 1], arc[i]];
    p.face([[from, h, a], [to, h, a], [to, k, b], [from, k, b]], [0xa9bcbc, 0xb6c6c4, 0x9fb1b3][i - 1], sheet, 1);
    aside(p, 0.4, 0.6, (p) => {
      for (const u of posts) p.face([[u, h - 0.02, a], [u, k - 0.02, b], [u, k - 0.14, b], [u, h - 0.14, a]], 0x3d4449);
    });
  }
  for (const [v, y] of [[-2.35, 2.04], [1.42, 2.13]]) p.box(from, y, v, to - from, 0.1, 0.06, 0x3d4449);
  for (let i = 0; i < hoops; i++) aside(p.at(-2.27 + i * 0.85, 0, 0), 0.5, 0.7, (q) => {
    rod(q, [0, 0.75, -0.5], [0, 0.75, 0.4], 0.03, metal);
    for (const v of [-0.5, 0.4]) rod(q, [0, 0, v], [0, 0.75, v], 0.03, metal);
  });
  // Those that nobody has moved for a while, with the front wheel in from the other side.
  for (let i = 0; i < hoops - 1; i++) if (i !== 2 && i !== 5) aside(p.at(pizzaRack.at(i) + 0.1, 0.02, -1.25, PI / 2 + 0.08 * ((i % 3) - 1)), 1, 1, (q) => bicycle(q, chanceOf(811 + i * 37), false, false));
}

function shed(m: Model, assets?: Actor[]) {
  const { x, z, angle, length, depth } = pizzaShed, p = m.at(x, 0, z, angle);
  obstacle(assets, p, length, depth);
  p.box(-length / 2, 0, -depth / 2, length, 2.3, depth, 0x4b4742, planks);
  p.box(-length / 2 - 0.15, 2.3, -depth / 2 - 0.15, length + 0.3, 0.14, depth + 0.3, 0x5a5d66, roofFelt);
  // Its doors look at the cars.
  const front = p.at(0, 0, -depth / 2, PI);
  for (const u of [-3.4, -0.9, 1.6]) {
    front.wall(u, 0.05, 0.03, 1.9, 2.05, 0x5b554e, planks);
    front.wall(u + 1.65, 1, 0.05, 0.1, 0.16, metal);
  }
  // The brick one behind the shop.
  const brick = m.at(-21.3, 0, 86.9, 0.3).level();
  obstacle(assets, brick, 8, 5.7);
  brick.box(-4, -0.4, -2.85, 8, 2.9, 5.7, 0xb9a98d, planks);
  brick.box(-4.2, 2.5, -3.05, 8.4, 0.16, 6.1, 0x5a5d66, roofFelt);
}

export function court(m: Model, night: boolean, assets?: Actor[]) {
  const [a, b, c, d] = pizzaLot;
  m.face([a, b, c, d].map(([x, z]): Point => [x, 0.1, z]), 0x928f8c, asphalt);
  hedge(m, a, d, 1.2, 0.9, assets);
  hedge(m, c, d, 1.2, 0.9, assets);
  // Low on the side of the road, so that one sees the cars over them, and a second one along the pavement.
  hedge(m, b, c, 0.95, 0.9, assets, 3.4);
  hedge(m, [-13, 54.4], [-13.2, 67], 0.75, 1.1, assets);
  m.box(-12.3, 0, 54, 0.14, 0.2, 13.2, GRANITE);
  for (const [x, w] of [[-29.8, 3.2], [-19.2, 3.4]]) m.box(x, 0, 52.95, w, 0.2, 0.14, GRANITE);
  // A white line on either side of every bay.
  for (const [x, z, step] of [[-28.45, 56.05, -0.9], [-18.3, 55.2, -0.46]]) for (let i = 0; i < 6; i++) m.at(x + i * step, 0.112, z + i * 2.68, 0.29).floor(-2.3, 0, -0.05, 4.6, 0.1, white);
  // Bollards on both sides of the entrance, red and white at the top, and its sign.
  for (const x of [-26.6, -19.4]) {
    const p = m.at(x + 0.08, 0, 52.78);
    p.box(-0.08, 0, -0.08, 0.16, 0.95, 0.16, dark);
    aside(p, 0.18, 0.3, (p) => {
      p.box(-0.09, 0.62, -0.09, 0.18, 0.12, 0.18, white);
      p.box(-0.09, 0.74, -0.09, 0.18, 0.16, 0.18, RED);
    });
    obstacle(assets, p, 0.16, 0.16);
  }
  m.box(-19, 0, 53, 0.1, 2.6, 0.1, metal);
  obstacle(assets, m.at(-18.95, 0, 53.05), 0.1, 0.1);
  m.at(-19.4, 1.9, 53, PI).wall(-0.8, 0, 0.03, 0.8, 0.7, 0x2f5fa3);
  m.at(-19.4, 1.9, 53, PI).wall(-0.65, 0.08, 0.05, 0.5, 0.54, white, letters('P'), true);
  corner(m, night, assets);
  for (const [i, [x, z, angle]] of pizzaParked.entries()) parkedCar(assets, m.at(x, 0.1, z, angle), (i * 3 + 2) % 11);
  bicycles(m, assets);
  shed(m, assets);
}

// Where Baldrianvej comes out: the board with its posters, the red hydrant, a cabinet that
// somebody has written on, and the name of the street.
function corner(m: Model, night: boolean, assets?: Actor[]) {
  const board = m.at(-12.7, 0, 52.6, -0.25);
  obstacle(assets, board, 1.3, 0.3);
  board.box(-0.68, 0.1, -0.14, 1.36, 2.7, 0.28, 0x2c3236);
  for (const turned of [0, PI]) {
    const p = board.at(0, 0, 0, turned);
    p.wall(-0.56, 0.6, 0.15, 1.12, 2, night ? 0x1f2e6c4 : 0xe9e3d2);
    p.wall(-0.5, 0.75, 0.16, 1, 1, turned ? 0x3f7f8f : 0xd0553a);
    closeBy(p, (p) => p.wall(-0.45, 2.02, 0.17, 0.9, 0.36, dark, letters(turned ? 'LOPPER' : 'KONCERT'), true));
  }
  for (const [draw, x, z, angle, w, h] of [[hydrant, -14.7, 52, 0, 0.3, 0.9], [streetName, -11.9, 50.9, PI / 2, 0.8, 1.2]] as const) {
    small(m, draw, x, z, angle, [w, h], night);
    obstacle(assets, m.at(x, 0, z, angle), 0.2, 0.2);
  }
  cabinet(m.at(-16.3, 0.1, 52.1, PI), chanceOf(5), false, night);
  obstacle(assets, m.at(-16.3, 0, 52.1), 0.8, 0.4);
  closeBy(m.at(-16.3, 0.1, 52.1, PI), (p) => p.wall(-0.3, 0.45, 0.3, 0.6, 0.26, 0xb8bfc4, letters('ZEK'), true));
}
