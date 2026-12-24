// The cab of a truck, from its outline: a short nose under a sloping windscreen, or a
// flat front with the driver above the wheel. What it pulls or carries is in ./loads
// and ./recovery.

import { Model, solid, type Point } from '@/lib/street/render';
import type { Make } from '@/lib/street/chassis';
import { dark, white } from '../materials';
import type { Look } from '../cars/look';
import { LAMP, chrome, dirt, glint, inset, keep, panel, plastic, screen, shaded, type Outline } from '../cars/panel';

export type Cab = {
  // From the top of its back wall over the roof and down the front. The piece that
  // begins at `glass` is the windscreen.
  line: Outline;
  glass: number;
  // Half its width up to `waist`, and how much narrower it is for every metre above.
  half: number;
  waist: number;
  lean: number;
  // How low the metal reaches, and where the door is.
  low: number;
  door: [from: number, to: number];
};

// How a nose begins 6 cm before the full length and is upright from there.
export const nosed = (back: number, nose: number, top: number, waist: number): Outline =>
  [[back, top - 0.05], [back + 0.42, top], [nose - 0.76, top - 0.04], [nose - 0.27, waist + 0.02], [nose - 0.07, waist - 0.17], [nose - 0.03, 0.42]];
export const flat = (back: number, nose: number, top: number, waist: number): Outline =>
  [[back, top - 0.05], [nose - 0.5, top], [nose - 0.25, top - 0.1], [nose - 0.06, waist + 0.02], [nose - 0.03, waist - 0.17], [nose - 0.03, 0.42]];

export const widthAt = ({ half, waist, lean }: Cab, y: number) => half - lean * Math.max(0, y - waist);

export function patchOf(m: Model, x: number, low: number, high: number, a: number, b: number, colour: number, shade = 1) {
  m.face([[x, high, a], [x, high, b], [x, low, b], [x, low, a]], colour, solid, shade);
}

export function drawCab(m: Model, cab: Cab, { front, radius, colour }: Make, look: Look, near: boolean) {
  const { line, glass, waist, low, half, door } = cab, back = line[0][0], nose = line[line.length - 1][0];
  const side = (hand: number, points: Outline, paint: number, gain = 1, out = 0) => {
    if (points.length > 2) panel(m, points.map(([x, y]): Point => [x, y, hand * (widthAt(cab, y) + out)]), paint, gain);
  };
  const outline: Outline = [...line, [back, low]], above = keep(outline, 0, 1, waist), below = keep(outline, 0, -1, -waist);
  const top = radius * 2 + 0.07, wide = radius + 0.07, slant = 0.12 / (top - low);
  // The side windows end before the edge of the windscreen.
  const window = inset(keep(keep(above, 1, 0, door[0] - 0.02), 0, 1, waist + 0.03), 0.075);
  for (const hand of [-1, 1]) {
    side(hand, above, colour);
    if (near) {
      // Round the wheel in three pieces, its arch being cut off at the corners.
      side(hand, keep(below, 0, 1, top), colour, 0.96);
      const under = keep(below, 0, -1, -top);
      side(hand, keep(under, -1, slant, slant * low - (front - wide)), colour, 0.92);
      side(hand, keep(under, 1, slant, slant * low + front + wide), colour, 0.92);
    } else side(hand, below, colour, 0.96);
    side(hand, window, look.glass, 0.95, 0.012);
    if (near) {
      const [x, y] = [(door[0] + door[1]) / 2 - 0.1, waist];
      side(hand, keep(keep(window, 1, -0.5, x - 0.5 * y), -1, 0.5, 0.5 * y - x - 0.2), shaded(glint, 0.8), 0.95, 0.018);
      for (const u of door) {
        const high = Math.min(...line.filter(([v], i) => i <= glass && v >= u - 0.4).map(([, v]) => v)) - 0.06;
        const [from, to] = [u === door[0] ? low + 0.1 : Math.max(top, low) + 0.02, u === door[0] ? high : waist];
        m.wire([u, from, hand * (widthAt(cab, from) + 0.012)], [u, to, hand * (widthAt(cab, to) + 0.012)], shaded(colour));
      }
      m.wire([door[0] + 0.07, waist - 0.1, hand * (half + 0.018)], [door[0] + 0.25, waist - 0.1, hand * (half + 0.018)], shaded(colour));
    }
    // A mirror as tall as a hand is long, twice over.
    const z = hand * (half + 0.04), u = line[glass + 1][0] - 0.16;
    m.face([[u, waist + 0.52, z], [u, waist + 0.52, z + hand * 0.16], [u, waist + 0.04, z + hand * 0.16], [u, waist + 0.04, z]], plastic, solid, 0.9);
    if (near) m.face([[u, waist + 0.52, z + hand * 0.16], [u + 0.1, waist + 0.5, z + hand * 0.1], [u + 0.1, waist + 0.06, z + hand * 0.1], [u, waist + 0.04, z + hand * 0.16]], plastic);
  }
  // Across it, from the back over the roof and down.
  const across = (i: number, a: number, b: number, t: number, u: number, out: number): Point[] => {
    const [p, q] = [line[i], line[i + 1]], at = (k: number, s: number): Point => {
      const y = p[1] + (q[1] - p[1]) * k;
      return [p[0] + (q[0] - p[0]) * k + out, y + out * 0.3, s * widthAt(cab, y)];
    };
    return [at(t, a), at(t, b), at(u, b), at(u, a)];
  };
  for (let i = 0; i < line.length - 1; i++) panel(m, across(i, -1, 1, 0, 1, 0), i === glass && !near ? screen : colour);
  panel(m, [[back, line[0][1], -widthAt(cab, 9)], [back, line[0][1], widthAt(cab, 9)], [back, low, half], [back, low, -half]], shaded(colour, 0.8));
  if (near) {
    m.face(across(glass, -0.92, 0.92, 0.05, 0.97, 0.012), screen);
    const glare = across(glass, -0.5, -0.24, 0.05, 0.97, 0.02), slip = 0.24;
    m.face([[...glare[0].slice(0, 2), glare[0][2] + slip], [...glare[1].slice(0, 2), glare[1][2] + slip], glare[2], glare[3]] as Point[], glint);
    const [wiper] = [across(glass, -0.7, 0.1, 0.9, 0.96, 0.024)];
    m.wire(wiper[3], wiper[1], dark);
  }
  // The bumper, the grille with a bright line in it, and the plate.
  m.box(nose - 0.12, 0.36, -half - 0.01, 0.15, 0.24, 2 * half + 0.02, look.dirty ? dirt : plastic);
  const mouth = Math.min(0.62, half - 0.42), high = waist - 0.22;
  patchOf(m, nose + 0.012, 0.72, high, -mouth, mouth, dark);
  if (near) for (const y of [0.8, 0.9]) if (y < high - 0.03) patchOf(m, nose + 0.018, y, y + 0.03, -mouth + 0.05, mouth - 0.05, chrome);
  patchOf(m, nose + 0.044, 0.42, 0.53, -0.24, 0.24, white);
  for (const hand of [-1, 1]) patchOf(m, nose + 0.02, 0.66, 0.86, hand * (half - 0.36), hand * (half - 0.03), LAMP.off);
}
