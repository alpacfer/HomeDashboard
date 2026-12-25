// What one sees of a house from the pavement in front of it and no sooner: at its door, and
// on its front. The house has said where its windows, its door and its eaves are.
import type { Model, Point } from '@/lib/street/render';
import { glass, lamp, letters, reflection, white } from '../materials';
import type { Opening } from '../town/homes/openings';
import { climber } from '../town/homes/openings';
import { chanceOf, disc, lathe, rod, twigs } from './kit';
import { pot } from './planting';

const STEEL = 0x9aa0a6, BLACK = 0x26272c;
// Behind the glass everything is darker.
const curtains = [0x8f9496, 0x9a9c98, 0x7f8a90, 0x8a7f78, 0x6f7f88];

function window({ m, x, y, w, h, z, trim, light }: Opening, r: ReturnType<typeof chanceOf>, bars: number) {
  const p = m.at(0, 0, z);
  // A sill that stands out, the frame round the glass, and bars across it.
  p.box(x - 0.06, y - 0.07, 0, w + 0.12, 0.07, 0.13, r.rng() < 0.4 ? 0xb5aea0 : trim);
  if (bars && w > 0.7) {
    p.wall(x + 0.07, y + h * 0.66, 0.075, w - 0.14, 0.05, trim);
    if (bars > 1) for (const f of w > 1.1 ? [0.25, 0.75] : [0.5]) p.wall(x + w * f - 0.02, y + 0.07, 0.075, 0.04, h - 0.14, trim);
  }
  if (light) return;
  // Curtains, a blind, or a plant and a lamp on the sill inside.
  const inside = r.rng(), cloth = r.pick(curtains);
  if (inside < 0.4) for (const u of [x + 0.09, x + w - 0.09 - w * 0.13]) p.wall(u, y + 0.1, 0.058, w * 0.13, h - 0.2, cloth);
  else if (inside < 0.55) p.wall(x + 0.1, y + h * 0.62, 0.058, w - 0.2, h * 0.38 - 0.1, cloth);
  else if (inside < 0.75) {
    p.wall(x + w * 0.2, y + 0.1, 0.058, 0.16, 0.14, 0x86604f);
    p.wall(x + w * 0.2 - 0.06, y + 0.22, 0.058, 0.28, 0.26, 0x4f6a45, twigs);
  }
}

function door({ m, x, y, trim, lit }: Opening & { lit?: boolean }, foot: number, r: ReturnType<typeof chanceOf>, number: number, night: boolean) {
  const side = r.rng() < 0.5 ? 1 : -1, kind = r.rng();
  m.box(x + side * 0.38 - 0.02, y + 1, 0.06, 0.04, 0.14, 0.06, 0xd9b45a);
  // The mat, and what stands on the step.
  m.floor(x - 0.36, y + 0.012, 0.18, 0.72, 0.42, r.pick([0x5a4a3c, 0x3b3d42, 0x7a5a40]));
  const at = (u: number, k: number) => m.at(x + u, y, 0.32 + 0.1 * k);
  if (kind < 0.55) pot(at(-side * 0.74, 0), r, true, night);
  if (kind < 0.2) pot(at(side * 0.74, 1), r, true, night);
  // A round lamp, or one with a hood.
  const lampAt = m.at(x + side * 0.92, y + 1.75, 0.02), glow = night || lit ? lamp : 0xe8e2d4;
  if (r.rng() < 0.55) lathe(lampAt, 0, 0.12, [[0, 0.24], [0.1, 0.18], [0.1, 0.06], [0, 0]], 7, glow);
  else {
    lampAt.box(-0.07, 0, 0, 0.14, 0.2, 0.14, glow);
    lampAt.box(-0.1, 0.2, 0, 0.2, 0.04, 0.18, BLACK);
  }
  // The number of the house.
  const word = String(number), wide = 0.13 * word.length;
  if (r.rng() < 0.7) m.wall(x - side * 0.92 - wide / 2 - 0.05, y + 1.62, 0.025, wide + 0.1, 0.26, r.pick([white, white, 0x24365a]));
  m.wall(x - side * 0.92 - wide / 2, y + 1.66, 0.035, wide, 0.18, m.mesh[m.mesh.length - 1].colour === white ? BLACK : trim, letters(word), true);
  // A rail beside the steps, where there are some to climb.
  if (foot > 0.4) for (const u of [-0.86, 0.86]) {
    const line: Point[] = [[x + u, y, 1.05], [x + u, 0.1, 1.05 + (foot / 0.3) * 0.55]];
    for (const p of line) rod(m, p, [p[0], p[1] + 0.9, p[2]], 0.02, BLACK);
    rod(m, [line[0][0], line[0][1] + 0.9, line[0][2]], [line[1][0], line[1][1] + 0.9, line[1][2]], 0.022, BLACK);
    rod(m, [x + u, y + 0.9, 0.05], [x + u, y + 0.9, 1.05], 0.022, BLACK);
  }
}

// Along the eaves: a gutter, and a pipe down from it at one end.
function gutter({ m, x, y, w, z }: Opening, r: ReturnType<typeof chanceOf>) {
  const colour = r.pick([white, white, 0x9aa0a6, 0x8a5a44, BLACK]), p = m.at(x, y, z), end = r.rng() < 0.5 ? 0.1 : w - 0.1;
  p.box(0, -0.08, 0.02, w, 0.1, 0.12, colour);
  rod(p, [end, -0.05, 0.08], [end, -0.35, -0.26], 0.035, colour);
  rod(p, [end, -0.35, -0.26], [end, -y + 0.1, -0.26], 0.035, colour);
}

// Those from `from` on and before `to`, for whoever does it a few at a time.
export function dress(openings: readonly Opening[], seed: number, foot: number, night: boolean, from = 0, to = openings.length) {
  const r = chanceOf(seed ^ 0x3c6ef372), bars = r.pick([0, 1, 1, 2]), number = 2 + Math.floor(r.rng() * 118);
  // Each has a chance of its own: a window that is lit asks for less, and what comes after it
  // has to stay as it is by day.
  openings.slice(from, to).forEach((o, k) => {
    const i = from + k, own = chanceOf(seed ^ Math.imul(i + 1, 0x9e3779b1));
    if (o.kind === 'pane') window(o, own, bars);
    else if (o.kind === 'eaves') gutter(o, own);
    else door(o, foot, own, number, night);
  });
  const first = openings.findLast((o) => o.kind !== 'pane' && o.kind !== 'eaves');
  if (!first || to < openings.length) return;
  const { m } = first, extra = r.rng();
  // On the wall between the windows: a vent, a meter, a thermometer, or something that climbs.
  if (extra < 0.3) {
    m.box(first.x + 1.5, 0.5, 0, 0.36, 0.5, 0.14, 0xb9bcc0);
    m.wall(first.x + 1.54, 0.72, 0.145, 0.14, 0.1, glass, reflection);
  } else if (extra < 0.45) disc(m, first.x - 1.35, 2.3, 0.04, 0.09, STEEL, 6);
  else if (extra < 0.6) climber(m.at(0, 0, -0.04), first.x + 0.75, 1.1, 2.4, 0x66813f);
}
export const mast = (m: Model, x: number, y: number, z: number, seed: number) => {
  const r = chanceOf(seed ^ 0x1b873593), dish = r.rng() < 0.35;
  rod(m, [x, y, z], [x, y + 1.6, z], 0.02, STEEL);
  if (dish) return disc(m.at(x, 0, z, 0.6), 0, y + 0.9, 0.1, 0.32, 0xc3c7ca, 8);
  for (const k of [1.55, 1.35, 1.1]) rod(m, [x - 0.4 * k * 0.6, y + k, z], [x + 0.4 * k * 0.6, y + k, z], 0.012, STEEL);
  rod(m.at(0, 0, 0), [x, y + 1.3, z - 0.5], [x, y + 1.3, z + 0.5], 0.012, STEEL);
};
