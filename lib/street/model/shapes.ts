// The shapes that more than one kind of thing is built from. model() builds a
// mesh once, so that a frame only has to place it.

import { Model, solid, type Mesh, type Point } from '@/lib/street/render';
import { PI, leaves } from './materials';

export function model(draw: (m: Model) => void) {
  const mesh: Mesh = [];
  draw(new Model(mesh));
  return mesh;
}

export function tree(m: Model, h: number, colour: number) {
  m.box(-0.16, 0, -0.16, 0.32, h * 0.65, 0.32, 0x574032);
  m.floor(-h * 0.33, 0.13, -h * 0.34, h * 0.7, h * 0.61, 0x48472f, { ...leaves, size: h * 0.7 });
  for (let i = 0; i < 3; i++)
    m.at(0, 0, 0, (i * PI) / 3).wall(-h * 0.43, h * 0.21, 0, h * 0.86, h * 0.8, colour, leaves, true);
}

// Closed sections keep the sleeves visible head-on, from behind and from
// overhead. The same geometry gives the knees and bicycle riders solid limbs.
export function limb(m: Model, x: number, y: number, u: number, v: number, z: number, r: number, colour: number) {
  const scale = r / Math.max(0.001, Math.hypot(u - x, v - y));
  const a = (y - v) * scale,
    b = (u - x) * scale;
  const ring = (d: number): Point[] => [
    [x + a, y + b, d],
    [u + a, v + b, d],
    [u - a, v - b, d],
    [x - a, y - b, d],
  ];
  const near = ring(z - r),
    far = ring(z + r);
  m.face(near, colour, solid, 0.84);
  m.face(far, colour, solid, 0.91);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.face([near[i], near[j], far[j], far[i]], colour, solid, i % 2 ? 0.79 : 1);
  }
}
