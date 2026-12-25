// Leaves from close by, over what is a green box or three cards from further off: a second
// skin with holes in it, a ragged edge on top, clusters that stand out of a crown.
import { Model, type Point } from '@/lib/street/render';
import { leaves, PI } from '../materials';
import { type Chance, fringe, lathe, rod, twigs } from './kit';

// Over a hedge that is `length` long and `off` to either side of its middle, the part of it
// from `start` to `end`, between two heights.
export function overgrow(p: Model, length: number, start: number, end: number, low: number, top: number, off: number, colour: number) {
  const high = top - low + 0.02, out = off + 0.045;
  p.wall(start, low + 0.05, out, end - start, high, colour, twigs);
  p.at(end, 0, -out, PI).wall(0, low + 0.05, 0, end - start, high, colour, twigs);
  for (const z of [off - 0.02, 0, 0.02 - off]) p.wall(start, top - 0.02, z, end - start, 0.17, colour, fringe);
  for (const [x, a] of [[0, PI / 2], [length, -PI / 2]] as const) if (x === start || x === end) p.at(x, 0, 0, a).wall(-off, low + 0.05, 0.045, 2 * off, top - low + 0.08, colour, twigs);
}

// How far a cluster may stand out of the crown from further off: two or three pixels where the
// closer form comes in.
const BEYOND = 0.12;
// The boughs of a tree up into its crown, and clusters of leaves all round in it. The leaves
// begin at `low`, and `n` boughs carry them.
export function crown(p: Model, r: Chance, high: number, wide: number, low: number, n: number, trunk: number, bark: number, colour: number) {
  if (n) lathe(p, 0, 0, [[trunk, 0.35], [trunk * 1.5, 0]], 6, bark);
  for (let i = 0; i < n; i++) {
    const a = (2 * PI * i) / n + r.rng();
    rod(p, [0, low * 0.9 + i * 0.12, 0], [wide * 0.3 * Math.sin(a), low + (high - low) * 0.5, wide * 0.3 * Math.cos(a)], trunk * 0.3, bark);
  }
  const clusters = wide > 9 ? 11 : 6, middle = (low + high) / 2, across = wide / 2 + BEYOND, up = (high - low) / 2 + BEYOND;
  for (let i = 0; i < clusters; i++) {
    const a = (2 * PI * i) / clusters + r.rng(), away = wide * r.between(0.24, 0.36), size = wide * r.between(0.34, 0.5) * (clusters > 6 ? 0.75 : 1), y = low + (high - low) * r.between(0.08, 0.62);
    // Pulled in as far as it takes to stay in the round of the crown. What stood out of that
    // would be a ball of leaves in the sky, half there and half not, while it comes in.
    const u = away / across, v = (y + size * 0.45 - middle) / up, f = Math.min(1, Math.max(0, 1 - Math.max(size / 2 / across, (size * 0.45) / up)) / Math.hypot(u, v));
    p.at(away * f * Math.sin(a), 0, away * f * Math.cos(a), -a).wall(-size / 2, middle + v * f * up - size * 0.45, 0, size, size * 0.9, colour, leaves, true);
  }
}

// Leaves on the ground, or all over a low bed.
export const spread = (m: Model, x: number, y: number, z: number, w: number, d: number, colour: number, tex = twigs) =>
  m.face([[x, y, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d]] as Point[], colour, tex, 1.02);
