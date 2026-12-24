// The open bed of a pickup, and what lies in it.

import { Model, solid } from '@/lib/street/render';
import { plastic, panel, shaded } from './panel';
import type { Shape } from './shape';

export function bed(m: Model, shape: Shape, near: boolean) {
  const { tail, cabin, deckAt, side, colour, look } = shape, to = cabin[0][0], y = deckAt(-1.5), z = side(-1.5, y);
  if (look.load === 'cover') {
    // Drawn tight over a frame, so that the rain runs off.
    for (const hand of [-1, 1])
      panel(m, [[tail, y, hand * z], [to, y, hand * z], [to, y + 0.08, 0], [tail, y + 0.08, 0]], plastic, 1.05 + hand * 0.05);
    return;
  }
  const deep = 0.7, inner = z - 0.07, end = tail + 0.07, dim = shaded(colour, 0.7);
  m.face([[end, deep, -inner], [to, deep, -inner], [to, deep, inner], [end, deep, inner]], plastic, solid, 0.9);
  for (const hand of [-1, 1]) {
    m.face([[end, y, hand * inner], [to, y, hand * inner], [to, deep, hand * inner], [end, deep, hand * inner]], dim, solid, 0.8);
    m.face([[tail, y, hand * z], [to, y, hand * z], [to, y, hand * inner], [end, y, hand * inner]], colour, solid, 1.14);
  }
  m.face([[end, y, -inner], [end, y, inner], [end, deep, inner], [end, deep, -inner]], dim, solid, 0.95);
  m.face([[tail, y, -z], [tail, y, z], [end, y, inner], [end, y, -inner]], colour, solid, 1.14);
  m.face([[to + 0.005, y + 0.02, -inner], [to + 0.005, y + 0.02, inner], [to, deep, inner], [to, deep, -inner]], shaded(colour, 0.55), solid, 0.9);
  if (look.load !== 'crates') return;
  m.box(-2.2, deep, -0.55, 0.62, 0.52, 0.6, 0xb98a52);
  if (near) m.box(-1.45, deep, -0.1, 0.55, 0.42, 0.62, 0x8a6a42);
  m.box(-2.15, deep, 0.2, 0.5, 0.36, 0.42, 0x4a7a5c);
}
