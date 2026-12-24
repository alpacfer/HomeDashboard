// Sheet metal and glass: flat faces that know how much light they catch, and the
// cutting of one shape out of another. The colours that only vehicles have.

import { Model, solid, type Point } from '@/lib/street/render';

export const pane = 0x51677b, tinted = 0x303e55, screen = 0x5d7184, glint = 0x8b9ca6;
export const chrome = 0xd2cdc0, plastic = 0x34343f, tyre = 0x222129, steel = 0x61616a, dirt = 0x6f5c49;
// A lamp by day without anybody in the car, with the headlights on, and its red
// brothers at the back: off, on, and with a foot on the brake.
export const LAMP = { off: 0xe3ddc9, on: 0x1ffda81 }, REAR = { off: 0x98251e, on: 0x1a4211c, brake: 0x1ff4426 };
export const REVERSE = 0x1fff6de, BLINK = 0x1ffac27;

// The same paint in the shade, for the lines between the panels.
export const shaded = (colour: number, by = 0.55) =>
  [16, 8, 0].reduce((sum, bit) => sum + (Math.round(((colour >> bit) & 255) * by) << bit), 0);

// A face of the outside of a car. It is lighter the more it looks up or ahead, so
// a roof, a flank and a tailgate in one paint are three things.
export function panel(m: Model, points: Point[], colour: number, gain = 1) {
  const [a, b, c] = points, last = points[points.length - 1];
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
  const vx = last[0] - b[0], vy = last[1] - b[1], vz = last[2] - b[2];
  // A triangle has no second diagonal, and takes its last side instead.
  const [px, py, pz] = points.length > 3 ? [vx, vy, vz] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let x = uy * pz - uz * py, y = uz * px - ux * pz, z = ux * py - uy * px;
  const size = Math.hypot(x, y, z) || 1;
  if (x * a[0] + y * (a[1] - 0.5) + z * a[2] < 0) {
    x = -x;
    y = -y;
    z = -z;
  }
  m.face(points, colour, solid, gain * (0.86 + (0.28 * y + 0.13 * x + 0.05 * z) / size));
}

// A shape on a flat side: along the car, and up.
export type Outline = [x: number, y: number][];

// What is left of a shape on one side of a line: where a * x + b * y >= c.
export function keep(points: Outline, a: number, b: number, c: number) {
  const left: Outline = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], from = a * p[0] + b * p[1] - c, to = a * q[0] + b * q[1] - c;
    if (from >= 0) left.push(p);
    if (from * to < 0) left.push([p[0] + ((q[0] - p[0]) * from) / (from - to), p[1] + ((q[1] - p[1]) * from) / (from - to)]);
  });
  return left;
}
export const between = (points: Outline, from: number, to: number) => keep(keep(points, 1, 0, from), -1, 0, -to);

// The same shape with a border left round it.
export function inset(points: Outline, border: number) {
  const turns = points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  let left = points;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < 1e-6) return;
    const a = (Math.sign(turns) * (p[1] - q[1])) / length, b = (Math.sign(turns) * (q[0] - p[0])) / length;
    left = keep(left, a, b, a * p[0] + b * p[1] + border);
  });
  return left;
}
