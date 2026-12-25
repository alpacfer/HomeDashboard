// What grows on the square, from close by: its hedges, a length at a time, its beds and its
// trees. The plain ones are in the mesh of the square: see ../greenery.
import type { Model } from '@/lib/street/render';
import { beds, hedges, trees } from '@/lib/street/plan/greenery';
import { green } from '../materials';
import { blossom, cards, chanceOf, fallen, fringe } from './kit';
import { crown, overgrow, spread } from './leaves';

export type Planted = { x: number; z: number; build: (m: Model) => void };
const LENGTH = 4.2, OLIVE = 0x6f8a3c, MOSS = 0x5a7634;

const rows = hedges.flatMap(({ height, width, line }) => line.slice(1).flatMap(([u, v], i): Planted[] => {
  const [x, z] = line[i], length = Math.hypot(u - x, v - z), angle = Math.atan2(v - z, u - x), n = Math.max(1, Math.round(length / LENGTH));
  return Array.from({ length: n }, (_, k) => {
    const start = k * LENGTH, end = k === n - 1 ? length : start + LENGTH, middle = (start + end) / 2;
    return { x: x + middle * Math.cos(angle), z: z + middle * Math.sin(angle), build: (m) => overgrow(m.at(x, 0, z, angle), length, start, end, 0, height, width / 2, height > 3 ? 0x58743a : 0x6b8843) };
  });
}));
// Over a bed the leaves of its two shrubs, a ragged edge, and what is left of the flowers.
const shrubs = beds.map(([x, z, width, depth, angle], i): Planted => ({ x, z, build: (m) => {
  const p = m.at(x, 0, z, angle), r = chanceOf(4099 * (i + 1));
  spread(p, -width / 2, 0.635, -depth / 2, width, depth, 0x7d9447);
  for (const [w, turned] of [[width, 0], [width, Math.PI], [depth, Math.PI / 2], [depth, -Math.PI / 2]] as const)
    p.at(0, 0, 0, turned).wall(-w / 2, 0.58, (w === width ? depth : width) / 2 - 0.02, w, 0.17, 0x708a3e, fringe);
  for (let k = 0; k < 9; k++) {
    const u = (r.rng() - 0.5) * (width - 0.9), v = (r.rng() - 0.5) * (depth - 0.9), size = r.between(0.5, 0.9);
    cards(p.at(u, 0, v), 2, size, 0.55, size * 0.75, r.pick([0xc9a24a, 0xb5523f, 0xd8d2c0, 0x8a9c4a]), blossom, r.rng() * 3);
  }
} }));
export const planted: readonly Planted[] = [...rows, ...shrubs];

export const woods = trees.map(([x, z, wide, high, clear], i): Planted => ({ x, z, build: (m) => {
  const r = chanceOf(6151 * (i + 1)), p = m.at(x, 0.06, z), old = wide > 9, colour = [green, OLIVE, MOSS][i % 3];
  crown(p, r, high, wide, clear ?? high * 0.21, old ? 6 : 4, old ? 0.52 : 0.2, 0x574032, colour);
  // Leaves on the ground below, but for those that hang over a pavement, where it is swept.
  if (clear === undefined) for (let k = 0; k < 3; k++) {
    const a = 2 * Math.PI * r.rng(), away = wide * 0.3 * r.rng(), size = r.between(1.6, 2.6);
    spread(p, away * Math.sin(a) - size / 2, 0.075 + k * 0.004, away * Math.cos(a) - size / 2, size, size, r.pick([0xb98a3a, 0xa86a34, 0x8f7a3c]), fallen);
  }
} }));
