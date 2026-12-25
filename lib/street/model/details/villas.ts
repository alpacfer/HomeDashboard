// The villas round the square from close by. Their windows are painted on: from the pavement
// they get sills and bars, their eaves a gutter, and their door a lamp, a mat and a number.
// The houses are built by ../surroundings, which says how large they are.
import type { Mesh, Model } from '@/lib/street/render';
import { plots } from '@/lib/street/plan';
import type { Opening } from '../town/homes/openings';
import { dress } from './doors';

// Where a window is on the wall of ../materials that repeats every 3.2 m, from the left and
// from above.
const STOREY = 3.2, LEFT = 0.65, WIDE = 1.85, TOP = 0.475, HIGH = 1.875, TRIM = 0xe0d8c8;
const STEP = 12;
export const villas = plots.filter(([x, z, w, d]) => Math.hypot(x, z) < 148 && Math.hypot(w, d) < 34).map(([x, z, w, d, angle, floors], n) => ({
  x, z,
  // Some windows at a time: after each it says so.
  *build(m: Model, night: boolean): Generator<Mesh, void> {
    const base = m.at(x, 0, z, angle).level().at(-w / 2, 0, -d / 2), h = floors * STOREY, note: Opening[] = [], door = w < 17 && d < 19;
    const walls = [[base.at(0, 0, d), w], [base.at(w, 0, 0, Math.PI), w], [base.at(w, 0, d, -Math.PI / 2), d], [base.at(0, 0, 0, Math.PI / 2), d]] as const;
    const opening = (kind: Opening['kind'], p: Model, u: number, y: number, wide: number, high: number, out: number): Opening => ({ kind, m: p, x: u, y, w: wide, h: high, z: out, trim: TRIM, light: false });
    for (const [i, [p, length]] of walls.entries()) {
      for (let u = LEFT; u + WIDE < length; u += STOREY) for (let y = h - TOP - HIGH; y > 0; y -= STOREY)
        if (i || !door || y > STOREY || Math.abs(u + WIDE / 2 - w / 2) > WIDE / 2 + 0.95) note.push(opening('pane', p, u, y, WIDE, HIGH, 0));
      if (i < 2) note.push(opening('eaves', p, -0.25, h, length + 0.5, 1, 0.3));
    }
    if (door) note.push(opening('door', walls[0][0], w / 2, 0.14, 1.26, 2.3, 0.05));
    for (let i = 0; i < note.length; i += STEP) {
      dress(note, 5381 * (n + 1), 0, night, i, Math.min(note.length, i + STEP));
      yield m.mesh;
    }
  },
}));
