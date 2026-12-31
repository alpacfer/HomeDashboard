// What stands about the pizzeria: the firewood for its oven between the shop and the car
// park, the garden behind black boards at the corner of Merianvej, and the posts of the bus stop.
import { pizzaYard } from '@/lib/street/pizza';
import { texture, type Model } from '@/lib/street/render';
import { type Actor, obstacle } from '../actor';
import { aside, closeBy } from '../details/aside';
import { rod } from '../details/kit';
import { streetName } from '../details/pavement';
import { dark, lawn, letters, metal, PI, white } from '../materials';
import { small } from './court';

const TIMBER = 0xa98a5e;
const logs = texture(1.1, (x, y) => {
  const u = (x % 32) - 16, v = ((y + (x & 32 ? 16 : 0)) % 32) - 16, r = Math.hypot(u, v);
  return r > 15 ? 6 : r > 12.5 ? 11 : 17 + Math.sin(r * 1.6) * 1.5;
});
const planks = texture(1.3, (x, y) => (x % 18 < 1 ? 7 : 14 + 1.5 * Math.sin(((x / 18) | 0) * 2.7) + ((x * 5 + y) % 23 < 1 ? -1.5 : 0)));
// Boards that lie one over the other.
const lying = texture(1.1, (x, y) => (y % 21 < 2 ? 8 : 14.5 + ((y / 21) | 0) * 0.3 + ((x + y * 3) % 37 < 1 ? -1 : 0)));

export function firewood(m: Model, assets?: Actor[]) {
  const { x, z, angle, length } = pizzaYard, p = m.at(x, 0, z, angle);
  obstacle(assets, p.at(length / 2, 0, -0.35), length, 0.7);
  // An iron gate of upright bars.
  for (const y of [0.25, 1.6]) p.box(0.05, y, -0.1, 1.15, 0.05, 0.05, dark);
  aside(p, 0.3, 0.8, (p) => { for (let u = 0.1; u < 1.2; u += 0.15) rod(p, [u, 0.1, -0.08], [u, 1.8, -0.08], 0.02, dark); });
  // A tall rack under a lid, in two halves, not quite full.
  for (const u of [1.35, 2.5, 3.65]) p.box(u, 0, -0.62, 0.1, 2.1, 0.62, TIMBER);
  for (const y of [0.1, 1.08, 2.06]) p.box(1.3, y, -0.62, 2.5, 0.07, 0.66, TIMBER);
  for (const [u, y, h] of [[1.45, 0.17, 0.88], [2.6, 0.17, 0.82], [1.45, 1.15, 0.7], [2.6, 1.15, 0.45]]) p.box(u, y, -0.55, 1.05, h, 0.5, 0xb07a48, logs);
  // Concrete that somebody comes by at night to write on.
  p.box(3.85, 0, -0.3, 2.3, 1.75, 0.2, 0xa5a39d);
  p.wall(4.1, 0.35, -0.08, 1.95, 0.9, 0x5d6167, letters('SKUM'), true);
  closeBy(p, (p) => p.wall(4.13, 0.39, -0.06, 1.92, 0.85, 0xe6e4dd, letters('SKUM'), true));
  p.box(6.15, 0, -0.28, length - 6.15, 1.7, 0.1, 0x8d7355, planks);
}

// The garden at the corner of Merianvej is behind black boards. In front of them is sand where
// nothing wants to grow, and a small trailer that has stood there for years.
export function merianvej(m: Model, night: boolean, assets?: Actor[]) {
  m.floor(-23.5, 0.1, 107, 12, 4.4, 0xb7a27c, lawn);
  for (const [x, z, u, v] of [[-12.4, 107.5, -18.6, 108.7], [-18.6, 108.7, -24.6, 109.4]]) {
    const length = Math.hypot(u - x, v - z), p = m.at(x, 0, z, Math.atan2(v - z, u - x));
    obstacle(assets, p.at(length / 2, 0, 0), length, 0.14);
    p.box(0, 0.05, -0.05, length, 1.65, 0.1, 0x35322f, lying);
    aside(p, 0.12, 1.7, (p) => { for (let a = 0; a < length + 0.1; a += 2) p.box(a - 0.06, 0, -0.08, 0.12, 1.78, 0.16, 0x2b2927); });
  }
  const t = m.at(-15.4, 0.1, 109.9, 0.12);
  obstacle(assets, t, 2.7, 1.3);
  t.box(-1, 0.42, -0.6, 2, 0.4, 1.2, 0x8f959b);
  t.box(-1.03, 0.82, -0.63, 2.06, 0.12, 1.26, 0x2f63b0);
  rod(t, [1, 0.46, 0], [1.75, 0.36, 0], 0.04, metal);
  for (const v of [-0.66, 0.58]) t.box(-0.28, 0, v, 0.56, 0.52, 0.1, dark);
  // Thirty here, no stopping, and the name of the street.
  const post = m.at(-19.6, 0.1, 110.6, 0.12);
  obstacle(assets, post, 0.1, 0.1);
  post.box(-0.04, 0, -0.04, 0.08, 2.5, 0.08, metal);
  post.box(-0.42, 1.55, 0.04, 0.84, 0.95, 0.04, 0x2f5fa3);
  aside(post, 0.6, 0.6, (p) => {
    p.wall(-0.3, 1.72, 0.09, 0.6, 0.6, white);
    p.wall(-0.22, 1.82, 0.1, 0.44, 0.4, dark, letters('30'), true);
  });
  small(m, streetName, -12.4, 111, 0.1, [0.8, 1.2], night, 9);
}

// Two dark posts as tall as a door and more at the end of the island: the one says which
// buses there are, and the other where they go.
export function totems(m: Model, night: boolean, assets?: Actor[]) {
  for (const [z, tall] of [[77.6, 3.2], [79.3, 2.3]]) {
    const p = m.at(-5.85, 0.12, z);
    obstacle(assets, p, 0.55, 0.16);
    p.box(-0.27, 0, -0.08, 0.54, tall, 0.16, 0x343b40);
    if (tall > 3) {
      p.box(-0.28, tall - 0.62, -0.09, 0.56, 0.62, 0.18, 0xe8b429);
      p.box(-0.28, tall - 0.9, -0.09, 0.56, 0.2, 0.18, 0x2f6fb5);
    }
    for (const turned of [0, PI]) aside(p.at(0, 0, 0, turned), 0.5, 0.5, (p) => {
      p.wall(-0.2, 1.05, 0.1, 0.4, 0.62, night ? 0x1e8edf2 : 0xe8ebec);
      if (tall > 3) p.wall(-0.22, tall - 0.5, 0.1, 0.44, 0.34, dark, letters('BUS'), true);
      else p.wall(-0.2, 1.8, 0.1, 0.4, 0.24, white, letters('INFO'), true);
    });
  }
}
