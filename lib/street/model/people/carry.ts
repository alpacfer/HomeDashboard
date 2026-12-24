// Arms, and what is in the hands at the end of them.

import type { Model, Point } from '@/lib/street/render';
import { dark, gold, letters, metal, white } from '../materials';
import { HAND, PANEL, SKIN, SLEEVE, UMBRELLA, block, front, tube } from './shape';
import type { Sleeve } from './clothes';
import type { Arm, Build } from './stance';

const reach = (b: Build) => (b.chest - b.hip) / 0.6;
// Where the hand of an arm is, from the shoulder it hangs on.
export function handOf(b: Build, [x, y]: Point, { hand, out = 0 }: Arm, s: number, more: number): Point {
  const k = reach(b);
  return [x + hand[0] * k, y + hand[1] * k, s * (b.half + more + 0.052 * b.limb + out * k)];
}
// The arm whose hand is at a place, with a bend in it.
export function armTo(b: Build, [x, y]: Point, u: number, v: number): Arm {
  const k = reach(b), hand: [number, number] = [(u - x) / k, (v - y) / k];
  return { elbow: [hand[0] * 0.3 - 0.06, hand[1] * 0.55], hand };
}

const UPPER = { long: 0.075, thick: 0.096, short: 0.082 }, LOWER = { long: 0.066, thick: 0.086, short: 0.053 };
export function arm(m: Model, b: Build, from: Point, to: Arm, s: number, sleeve: Sleeve, more: number) {
  const k = reach(b), r = UPPER[sleeve] * b.limb, q = LOWER[sleeve] * b.limb, tone = s < 0 ? 0.86 : 0.94;
  const z = s * (b.half + more + 0.052 * b.limb), [hx, hy, hz] = handOf(b, from, to, s, more);
  const ex = from[0] + to.elbow[0] * k, ey = from[1] + to.elbow[1] * k, ez = (z + hz) / 2;
  tube(m, [from[0], from[1] + r * 0.9, r, r, z], [ex, ey - 0.03 * k, r * 0.95, r * 0.95, ez], SLEEVE, { tone, lids: 1 });
  tube(m, [ex, ey + 0.03 * k, q, q, ez], [hx, hy, q, q, hz], sleeve === 'short' ? SKIN : SLEEVE, { tone });
  const h = 0.063 * b.limb;
  m.box(hx - h, hy - h * 1.15, hz - h, 2.05 * h, 2.2 * h, 2 * h, HAND);
}

export function pizzaBox(m: Model) {
  m.box(-0.31, 0, -0.305, 0.62, 0.102, 0.61, 0xd9472f);
  m.box(-0.32, 0.069, -0.315, 0.64, 0.048, 0.63, white);
  m.face(
    [
      [-0.21, 0.12, -0.13],
      [0.21, 0.12, -0.13],
      [0.21, 0.12, 0.13],
      [-0.21, 0.12, 0.13],
    ],
    0xb42927,
    letters('PIZZA'),
    1,
    true,
  );
}
export function shoppingBag(m: Model, [x, y, z]: Point) {
  const low = Math.max(0.09, y - 0.56), h = Math.min(0.38, y - low - 0.09);
  front(m, x, low + h, z - 0.06, y - low - h, 0.12, 0xd9bb85);
  m.box(x - 0.173, low, z - 0.1, 0.35, h, 0.2, 0xe1b978);
  block(m, [x, low + h * 0.55, 0.182, 0.107, z], [x, low + h * 0.28, 0.182, 0.107, z], UMBRELLA, { lids: 0 });
}
export function phone(m: Model, [x, y, z]: Point) {
  m.box(x + 0.02, y, z - 0.074, 0.035, 0.207, 0.148, dark);
  front(m, x + 0.012, y + 0.035, z - 0.06, 0.155, 0.12, 0x1ccefff);
}
export function slice(m: Model, [x, y, z]: Point) {
  m.face([[x + 0.06, y + 0.055, z + 0.075], [x + 0.06, y + 0.055, z - 0.11], [x - 0.15, y + 0.086, z - 0.2]], gold);
  m.box(x + 0.035, y + 0.04, z - 0.12, 0.053, 0.052, 0.21, 0xd47e36);
  m.floor(x - 0.034, y + 0.09, z - 0.078, 0.05, 0.06, 0xbd3024);
}
// Eight panels, by turns in the two colours of whoever is under it.
export const CANOPY = 0.6;
export function umbrella(m: Model, [x, y, z]: Point, low: number) {
  const u = 0.05, w = z * 0.35, rim = (i: number): Point => [u + CANOPY * Math.cos((i * Math.PI) / 4 + 0.39), low, w + CANOPY * Math.sin((i * Math.PI) / 4 + 0.39)];
  tube(m, [u, low + 0.25, 0.014, 0.014, w], [x, y - 0.1, 0.014, 0.014, z], metal);
  for (let i = 0; i < 8; i++) m.face([[u, low + 0.29, w], rim(i), rim(i + 1)], i & 1 ? PANEL : UMBRELLA, undefined, 0.8 + 0.2 * Math.sin(i * 0.785 + 0.6));
}
// What a crew brings along: tools, or bandages.
export const TOOLS = 0xb33526;
function cross(m: Model, x: number, y: number, r: number, colour: number) {
  front(m, x, y - r, -r / 3, 2 * r, (2 * r) / 3, colour);
  front(m, x, y - r / 3, -r, (2 * r) / 3, 2 * r, colour);
}
export function kit(m: Model, [x, y, z]: Point, aid: boolean) {
  m.box(x - 0.21, y - 0.36, z - 0.075, 0.42, 0.27, 0.17, aid ? white : TOOLS);
  m.box(x - 0.09, y - 0.09, z - 0.025, 0.18, 0.05, 0.05, dark);
  if (!aid) return m.box(x - 0.215, y - 0.17, z - 0.08, 0.43, 0.04, 0.18, metal);
  for (const s of [-1, 1]) cross(m.at(x, 0, z + 0.01, (s * Math.PI) / 2), 0.09, y - 0.23, 0.09, TOOLS);
}

export function stick(m: Model, [x, y, z]: Point, tip: number) {
  tube(m, [x, y, 0.016, 0.016, z], [x + 0.05, tip + 0.002, 0.016, 0.016, z], 0x62452c);
  m.box(x - 0.1, y + 0.03, z - 0.032, 0.19, 0.045, 0.064, metal);
}
// A frame on wheels with a seat, pushed along by its handles.
export function rollator(m: Model, [x, y]: Point, wide: number) {
  for (const s of [-1, 1]) {
    const z = s * (wide + 0.02);
    tube(m, [x - 0.03, y, 0.02, 0.02, z], [x + 0.2, 0.12, 0.018, 0.018, z], 0xb0303c);
    m.box(x + 0.13, 0, z - 0.025, 0.15, 0.15, 0.05, dark);
    m.box(x - 0.13, 0, z - 0.025, 0.13, 0.13, 0.05, dark);
  }
  m.box(x, y - 0.38, -wide, 0.22, 0.16, 2 * wide, 0x3a3f4d);
}
