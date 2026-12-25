// The houses of the town, some eight hundred of them, each put together from the same few
// parts: walls, a roof, dormers, a chimney, a porch, what stands beside it. Those beside the
// road look as they do in Street View, by lib/street/town/portraits.ts, and any other by
// chance in the same shares: always the same for the same house. One further off is four
// walls and a roof. The parts are in the folder beside this file.
import { Model, solid } from '@/lib/street/render';
import { chances, dropAt, plotOf, type Plot } from '@/lib/street/town/plots';
import type { House } from '@/lib/street/town/tiles';
import { dark, metal, turn, white, windows } from '../materials';
import { garageDoor, likeness, outbuilding } from './homes/likeness';
import { entrance, evenings, glimmer, pane, type Look, type Opening } from './homes/openings';
import { CHALK, cover, pitched, shell, stuff } from './homes/shell';

const trims = [white, white, white, white, white, 0x31463f, 0x2f3542, 0x7a3b30, 0xb9c3c4], doors = [0x305450, 0x824739, 0x2f3542, 0xb03a2e, 0x3d5f86, 0xd9c79c, 0x5b6b3a, 0xcfcac0];
// What is painted, each by a chance of the house's own. `rng` goes on from there.
function paintOf({ seed, like }: Plot) {
  const { rng, pick } = chances(seed);
  return { rng, pick, roof: pick(cover[like.roof]), trim: pick(trims), door: pick(doors) };
}
// The colour of its front door, for a leaf that opens: ./leaves.
export const doorColour = (o: House) => paintOf(plotOf(o)).door;
const RED = 0xa9563d, YELLOW = 0xc9a564, DEEP = 0x8a4635, CREAM = 0xdfd0ad, ASH = 0xa5a29a;

function row(p: Model, o: House, look: Look) {
  const { w, d, style, near } = o, { pick, rng } = look, base = p.at(-w / 2, 0, -d / 2), long = w >= d, storeys = style === 'terrace' ? 2 : style === 'offices' ? 2 : pick([2, 3, 3]), h = storeys * 2.9 + 0.5;
  shell(base, w, d, h, style === 'offices' ? pick([ASH, CHALK, DEEP]) : pick([RED, YELLOW, YELLOW, DEEP, CREAM]), near ? [look.stone, windows, windows, windows] : [windows, windows, windows, windows]);
  if (style === 'offices' || rng() < 0.2) base.box(-0.2, h, -0.2, w + 0.4, 0.4, d + 0.4, metal);
  else pitched(long ? base : base.at(w, 0, 0, turn), long ? w : d, long ? d : w, h, Math.min(3.6, Math.min(w, d) * 0.3), pick([0, 0, 1]), look.roof, look.wall, look.stone);
  for (let s = 0; s < storeys; s++) glimmer(p, w, d, s * 2.9 + 1, look, !near);
  if (!near) return;
  const front = base.at(0, 0, d), each = style === 'terrace' ? 6.2 : 7.5, n = Math.max(1, Math.floor(w / each)), step = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step;
    if (style !== 'offices') entrance(front, x - step * 0.26, 0.14, look, dropAt(o, x - step * 0.26 - w / 2), false);
    for (let s = 0; s < storeys; s++) {
      pane(front, x + step * 0.02, s * 2.9 + 0.95, step * 0.34, 1.4, look);
      if (s && style === 'flats') front.box(x - step * 0.05, s * 2.9 + 0.1, 0, step * 0.45, 1, 1.2, pick([CHALK, ASH, 0x6f7f86]));
      else if (s) pane(front, x - step * 0.36, s * 2.9 + 0.95, 1.1, 1.4, look);
    }
  }
}

const timber = [0x5d4a3c, 0x7a3b30, 0x3b3d42, 0x8a8478, 0x46584b, 0x9a7a58];
function shed(p: Model, { w, d, style }: House, look: Look) {
  const { pick, rng } = look, base = p.at(-w / 2, 0, -d / 2), h = style === 'garage' ? 2.5 : 2.2, garage = style === 'garage' || (w > 3 && d > 4.6);
  shell(base, w, d, h, garage && rng() < 0.6 ? look.wall : pick(timber), [solid, solid, solid, solid], -0.5);
  if (rng() < 0.6) base.box(-0.15, h, -0.15, w + 0.3, 0.16, d + 0.3, pick([metal, 0x40434d, 0x77736e]));
  else pitched(w > d ? base : base.at(w, 0, 0, turn), Math.max(w, d), Math.min(w, d), h, Math.min(w, d) * 0.3, 0, look.roof, look.wall, solid, 0.2);
  if (garage) garageDoor(p.at(0, 0, d / 2), -Math.min(1.25, w * 0.4), Math.min(2.5, w * 0.8), pick([white, 0x8c6b4e, 0x4a4c53, 0xb9b4a8]));
  else p.wall(-0.45, 0, d / 2 + 0.03, 0.9, 1.9, dark);
}

export function homes(m: Model, list: readonly House[], night: boolean) {
  for (const o of list) home(m, o, night);
}
// `note` is filled with where its windows and its door are: see homes/openings.
export function home(m: Model, o: House, night: boolean, note?: Opening[]) {
  const { style, w, d } = o, plot = plotOf(o), { like, seen, seed } = plot, paint = paintOf(plot), [wall, stone] = stuff[like.wall];
  const look: Look = { ...paint, wall, stone, evening: evenings(night, seed), note };
  const p = m.at(o.x, 0, o.z, o.angle).level();
  if (['garages', 'carport', 'hut', 'fuel'].includes(like.shape)) return outbuilding(p, o, look, plot);
  if (!seen) {
    if (style === 'shed' || style === 'garage') return shed(p, o, look);
    if (style === 'terrace' || style === 'flats' || style === 'offices') return row(p, o, look);
  }
  if (seen || o.near || note) return likeness(p, o, look, plot);
  const upper = like.storeys >= 2;
  glimmer(p, w, d, 0.95, look, true);
  if (upper) glimmer(p, w, d, 3.75, look, true);
  // Seen from a street away. At night somebody is at home here and there.
  const base = p.at(-w / 2, 0, -d / 2), h = like.shape === 'flat' ? (upper ? 5.8 : 3) : upper ? 5.6 : 2.9;
  shell(base, w, d, h, wall, [windows, windows, windows, windows]);
  if (like.shape === 'flat') return base.box(-0.1, h, -0.1, w + 0.2, 0.25, d + 0.2, metal);
  const span = Math.min(w, d);
  pitched(w >= d ? base : base.at(w, 0, 0, turn), Math.max(w, d), span, h, span * (upper ? 0.28 : like.storeys === 1 ? 0.24 : 0.45), like.shape === 'hip' ? 1 : 0, look.roof, wall, stone);
}
