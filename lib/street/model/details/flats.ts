// What people have put there round the square, that one sees from the pavement and no
// sooner: behind the windows of the flats, on their balconies, on a table of the pizzeria and
// in a bus shelter. The buildings are in the big mesh: see ../building and ../furniture.
import type { Model } from '@/lib/street/render';
import { dark, glass, lamp, PI, reflection, white } from '../materials';
import { blossom, cards, chanceOf, lathe, plate, rod, twigs, type Chance } from './kit';

const curtains = [0x8f9496, 0x9a9c98, 0x7f8a90, 0x8a7f78, 0x6f7f88] as const, STEEL = 0x9aa0a6;
// Curtains, a blind, or a plant on the sill inside, on a pane of glass that starts at x, y.
export function inside(p: Model, x: number, y: number, w: number, h: number, z: number, r: Chance) {
  const what = r.rng(), cloth = r.pick(curtains);
  if (what < 0.4) for (const u of [x, x + w - w * 0.15]) p.wall(u, y, z, w * 0.15, h, cloth);
  else if (what < 0.55) p.wall(x, y + h * 0.6, z, w, h * 0.4, cloth);
  else if (what < 0.75) {
    p.wall(x + w * 0.15, y, z, 0.16, 0.14, 0x86604f);
    p.wall(x + w * 0.15 - 0.06, y + 0.12, z, 0.28, 0.26, 0x4f6a45, twigs);
  }
}
// The same for a window of the square, which has its chance from where it is.
export const behind = (p: Model, x: number, y: number, w: number, h: number, z: number) =>
  inside(p, x, y, w, h, z, chanceOf(Math.round((p.x + p.c * x) * 31) ^ Math.round((p.z + p.s * x) * 57) ^ Math.round((p.y + y) * 101)));

const FLOWERS = [0xc4485a, 0xd98a9a, 0xe8dcc8, 0xe0a840, 0x8d6ab0] as const, CLOTH = [0xb8503c, 0x3f6f8a, 0xd8c08a, 0x5a7a58, 0xe4e0d4] as const;
// A balcony `w` metres long, from its left end, with its rail 1.17 m out. Where somebody comes
// out for some air there is only what hangs outside.
export function furnish(p: Model, w: number, seed: number, lived: boolean) {
  const r = chanceOf(seed), boxes = r.rng() < 0.75 ? 1 + Math.floor(r.rng() * (w / 1.3)) : 0, wood = r.pick([0x945237, 0x3f4238, 0xd8d4c8, 0x6f5a44]);
  for (let i = 0; i < boxes; i++) {
    const x = w * ((i + 0.5) / boxes) - 0.4;
    p.box(x, 0.62, 1.225, 0.8, 0.17, 0.19, wood);
    // It hangs over, more at one end.
    const at = p.at(x + 0.4, 0, 1.32);
    cards(at, 1, 0.92, 0.7, 0.3, 0x5f7a3c, twigs);
    cards(at.at(0, 0, 0.05), 1, 0.92, 0.72, 0.32, r.pick(FLOWERS), blossom);
    at.wall(-0.42, 0.5, 0.1, 0.84, 0.24, r.pick([0x66813f, 0x748b46]), twigs);
  }
  // A string of small lamps along the rail.
  if (r.rng() < 0.3) for (let x = 0.3; x < w - 0.1; x += 0.42) p.box(x, 0.8 + 0.05 * Math.sin(x * 5), 1.24, 0.05, 0.07, 0.05, lamp);
  if (lived) return;
  const kind = r.rng(), at = p.at(w * r.between(0.3, 0.7), 0, 0.55), cloth = r.pick(CLOTH);
  if (kind < 0.55) {
    // A small round table and two folding chairs.
    plate(at, 0, 0.72, 0, 0.3, r.pick([white, 0x4a4c50, 0x8a5a3c]));
    rod(at, [0, 0, 0], [0, 0.72, 0], 0.025, STEEL);
    for (const side of [-1, 1]) {
      const chair = at.at(side * 0.62, 0, 0, side * PI / 2);
      chair.box(-0.2, 0.42, -0.2, 0.4, 0.04, 0.4, cloth);
      chair.box(-0.2, 0.55, side < 0 ? -0.24 : -0.24, 0.4, 0.34, 0.04, cloth);
      for (const u of [-0.17, 0.17]) rod(chair, [u, 0, 0.16], [u, 0.88, -0.22], 0.015, STEEL);
    }
  } else if (kind < 0.8) {
    // A parasol that is folded, in its foot.
    lathe(at, 0, 0, [[0, 2.2], [0.09, 1.9], [0.12, 1.1], [0.03, 1]], 5, cloth);
    rod(at, [0, 0, 0], [0, 1, 0], 0.02, STEEL);
    lathe(at, 0, 0, [[0.2, 0.08], [0.22, 0]], 6, 0x6a6c70);
  } else {
    // The washing, on a rack.
    for (let i = 0; i < 4; i++) at.box(-0.42 + i * 0.22, 0.45, -0.28, 0.02, 0.5, 0.5, r.pick([...CLOTH, white, white]));
    for (const u of [-0.45, 0.28]) rod(at, [u, 0, 0.2], [u, 0.95, -0.2], 0.015, STEEL);
  }
}

// On a table of the pizzeria: a candle in a glass, the card, and oil and vinegar.
export function laid(t: Model, seed: number) {
  const r = chanceOf(Math.round(seed * 10));
  lathe(t, -0.05, 0.05, [[0, 1.13], [0.045, 1.12], [0.04, 1.01]], 6, 0x1ffd88a);
  t.at(-0.25, 1.01, -0.2, r.rng()).box(-0.1, 0, 0, 0.2, 0.24, 0.02, 0xf0e4cc);
  for (const [u, colour] of [[-0.28, 0x8a9a3c], [-0.2, 0x5a3230]] as const) lathe(t, u, 0.26, [[0.012, 1.24], [0.03, 1.16], [0.032, 1.01]], 5, colour);
  // Plates that nobody has cleared yet.
  if (r.rng() < 0.5) {
    plate(t, 0.12, 1.02, -0.2, 0.15, white);
    plate(t, 0.12, 1.026, -0.2, 0.1, 0xd9a860, 6);
  }
}

// In a bus shelter: the map and the timetable on the glass, a line of dots so that nobody walks
// into it, and a bin at the end of the bench.
export function waiting(m: Model) {
  m.wall(0.5, 0.95, 1.83, 0.02, 0.9, dark);
  const p = m.at(0, 0, 1.84, PI);
  p.wall(-1.5, 0.95, 0, 0.8, 1.05, white);
  p.wall(-1.44, 1.42, 0.01, 0.68, 0.52, 0xa9c0a0);
  for (const [y, w] of [[1.7, 0.6], [1.56, 0.5]] as const) p.wall(-1.42, y, 0.015, w, 0.03, 0xc05a3c);
  for (let i = 0; i < 5; i++) p.wall(-1.42, 1.02 + i * 0.07, 0.01, 0.62 - 0.1 * (i % 3), 0.03, 0x8a9298);
  for (let x = -2.1; x < 2.2; x += 0.3) p.wall(x, 1.2, 0.005, 0.07, 0.07, 0xc8d4d8);
  m.box(1.78, 0.45, 1.42, 0.34, 0.5, 0.34, 0x3a4a40);
  m.box(1.76, 0.95, 1.4, 0.38, 0.05, 0.38, STEEL);
  m.at(0, 0, 1.42, PI).wall(-2.06, 0.62, 0, 0.22, 0.2, glass, reflection);
}
