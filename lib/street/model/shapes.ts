// The shapes that more than one kind of thing is built from. model() builds a
// mesh once, so that a frame only has to place it.

import { Model, solid, type Mesh, type Point } from '@/lib/street/render';
import { PI, leaves } from './materials';

export function model(draw: (m: Model) => void) {
  const mesh: Mesh = [];
  draw(new Model(mesh));
  return mesh;
}
// The same thing near and far: `distant` takes its place from `until` metres on, and may
// have a simpler one of its own. A metre at 640 x 360 is 5 pixels tall at 72 of them and
// 26 at 14. Drawn half as large it is half as far, and through a long lens farther: `gather`
// in lib/street/render/actors.ts sees to that. Without `until` it is where somebody on foot
// is ten pixels tall.
export function levels(mesh: Mesh, until: number | undefined, distant: Mesh): Mesh {
  mesh.distant = distant;
  if (until !== undefined) mesh.until = until;
  return mesh;
}

// `crown` is how wide it is. An old tree has a second ring of leaves lower down, and
// a trunk to match. `low` is where the leaves begin.
export function tree(m: Model, h: number, colour: number, crown = h * 0.86, low = h * 0.21) {
  const old = crown > 9, trunk = old ? 0.75 : 0.32, half = crown / 2;
  m.box(-trunk / 2, 0, -trunk / 2, trunk, h * 0.65, trunk, 0x574032);
  m.floor(-half * 0.77, 0.13, -half * 0.79, crown * 0.81, crown * 0.71, 0x48472f, { ...leaves, size: crown * 0.81 });
  for (let i = 0; i < 3; i++) {
    m.at(0, 0, 0, (i * PI) / 3).wall(-half, low, 0, crown, h * 1.01 - low, colour, leaves, true);
    if (old) m.at(0, 0, 0, ((i + 0.5) * PI) / 3).wall(-half * 0.86, h * 0.16, 0.4, crown * 0.86, h * 0.62, colour, leaves, true);
  }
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
