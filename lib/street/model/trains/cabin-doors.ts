// The middle of a car from inside: turquoise doors with a round window in each leaf, dark
// blue pillars that lean beside them, and the partitions between the draught and the seats,
// of which one sees the frame and not the glass.
import { Model, solid, type Point } from '@/lib/street/render';
import { letters, PI } from '../materials';
import { CEILING, DOOR } from './places';
import { BOARD, FRAME, GREEN, lines, PAPER, PILLAR, RED, RUBBER, STEEL, TEAL } from './cabin-stuff';
import { DOORS, FLOOR, PEEP } from './shape';

// How far out a door is at each height over the floor. It is bent as the side of the car is.
const BENT = [[0, 1.68], [0.6, 1.725], [1.76, 1.7]] as const;
const outAt = (y: number) => {
  const [a, b] = y < BENT[1][0] ? [BENT[0], BENT[1]] : [BENT[1], BENT[2]];
  return a[1] + ((y - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
};
const LOW = PEEP.low - FLOOR, HIGH = PEEP.high - FLOOR, TOP = DOOR.top + 0.02 - FLOOR;
// It reaches in behind the pillar, so that there is no gap.
const WIDE = DOORS + 0.04;
// One leaf, shut: `hand` is the side of the car and `half` the end of it that it is at. With
// a hole where its window is.
export function cabinLeaf(m: Model, hand: number, half: number, full: boolean) {
  const at = (x: number, y: number): Point => [half * x, FLOOR + y, hand * outAt(y)], gain = hand > 0 ? 0.92 : 1;
  const part = (a: number, b: number, low: number, high: number, by = 1, colour = TEAL) => m.face([at(a, high), at(b, high), at(b, low), at(a, low)], colour, solid, gain * by);
  part(0.03, WIDE, 0, LOW, 0.86);
  part(0.03, WIDE, HIGH, TOP, 0.96);
  part(0.03, PEEP.from, LOW, HIGH);
  part(PEEP.to, WIDE, LOW, HIGH);
  // The rubber where the two meet.
  if (!full) return;
  part(0, 0.03, 0, TOP, 1, RUBBER);
  for (const [x, away] of [[PEEP.from, 0.13], [PEEP.to, -0.13]]) for (const [y, up] of [[LOW, 0.16], [HIGH, -0.16]])
    m.face([at(x, y), at(x + away, y), at(x, y + up)], TEAL, solid, gain * 0.96);
}

// What is round the doors on one side.
export function doorway(m: Model, hand: number, full: boolean) {
  const inner = (y: number) => hand * (1.44 + 0.07 * Math.min(1, y / 1.7)), gain = hand > 0 ? 0.9 : 1;
  for (const half of [-1, 1]) {
    const a = half * 0.87, b = half * 1.13;
    m.face([[a, DOOR.top + 0.32, inner(2)], [b, DOOR.top + 0.32, inner(2)], [b + half * 0.05, FLOOR, inner(0)], [a, FLOOR, inner(0)]], PILLAR, solid, gain);
    m.face([[a, DOOR.top, inner(1.7)], [a, DOOR.top, hand * 1.73], [a, FLOOR, hand * 1.73], [a, FLOOR, inner(0)]], PILLAR, solid, half > 0 ? 0.62 : 0.74);
    if (!full) continue;
    m.face([[b, DOOR.top + 0.32, inner(2)], [b, DOOR.top + 0.32, hand * 1.56], [b, FLOOR, hand * 1.64], [b + half * 0.05, FLOOR, inner(0)]], PILLAR, solid, half > 0 ? 0.78 : 0.62);
    // Something to hold on to beside the door.
    const x = half * 0.94, z = inner(0.9) - hand * 0.06;
    m.face([[x, FLOOR + 1.45, z], [x + half * 0.04, FLOOR + 1.45, z], [x + half * 0.04, FLOOR + 0.5, z], [x, FLOOR + 0.5, z]], STEEL, solid, 1);
  }
  // The board over it, which leans into the car: a map of all the lines over the door to the
  // platform, and a poster over the other.
  const p = (x: number, y: number, out = 0): Point => [x, DOOR.top + y, hand * (1.52 - 0.3 * y - out)], left = hand > 0 ? 0.87 : -0.87;
  m.face([p(left, 0.32), p(-left, 0.32), p(-left, 0), p(left, 0)], hand > 0 ? RED : PAPER, solid, 1);
  if (!full) return;
  m.face([[-0.87, DOOR.top, hand * 1.52], [0.87, DOOR.top, hand * 1.52], [0.87, DOOR.top, hand * 1.72], [-0.87, DOOR.top, hand * 1.72]], PILLAR, solid, 0.5);
  if (hand > 0) return m.face([p(left - 0.1, 0.3, 0.012), p(-left, 0.3, 0.012), p(-left, 0.02, 0.012), p(left - 0.1, 0.02, 0.012)], PAPER, lines, 1, true);
  // Line B is the green one.
  for (const [colour, a, b, c, d] of [[0x12a8f4c, -0.72, 0.03, 0.2, 0.29], [0x1e8a12c, -0.5, 0.29, 0.55, 0.07], [0x12a9fd0, -0.3, 0.02, 0.62, 0.24], [0x1c8313c, -0.68, 0.2, 0.68, 0.14]] as const)
    m.face([p(a, b + 0.022, 0.012), p(c, d + 0.022, 0.012), p(c, d, 0.012), p(a, b, 0.012)], colour);
}

// Between the doors and the seats: turquoise below the back of the first bench, a rail over
// it, and the posts of the glass from the floor to the ceiling.
export function partition(m: Model, half: number, full: boolean) {
  const x = half * 1.33, y = FLOOR;
  for (const hand of [-1, 1]) {
    const wall = hand * 1.6, end = hand * 0.5;
    m.face([[x, y + 0.6, wall], [x, y + 0.6, end], [x, y, end], [x, y, wall]], TEAL, solid, half > 0 ? 0.95 : 0.84);
    post(m, half * 1.31, hand * 0.47, 0.045, STEEL, full);
    if (!full) continue;
    m.face([[x, y + 0.6, end], [half * 1.44, y + 0.6, hand * 0.46], [half * 1.44, y, hand * 0.46], [x, y, end]], TEAL, solid, 0.74);
    m.face([[x, y + 1.24, wall], [x, y + 1.24, end], [x, y + 1.2, end], [x, y + 1.2, wall]], STEEL, solid, 0.95);
    // The glass doors have slid behind these.
    post(m, half * 1.28, hand * 0.53, 0.035, FRAME, false);
  }
  if (!full) return;
  m.face([[x, CEILING - 0.02, -0.55], [x, CEILING - 0.02, 0.55], [x, CEILING - 0.1, 0.55], [x, CEILING - 0.1, -0.55]], FRAME, solid, 0.8);
  // Whoever stands by the door sees a bin on the one side and a green sign on the other.
  const sign = m.at(half * 1.318, y, 0, (half * PI) / 2), bin = half > 0;
  sign.wall(0.86, 0.3, 0, 0.5, 0.22, bin ? BOARD : GREEN);
  sign.wall(0.88, 0.37, 0.012, 0.46, 0.09, PAPER, letters(bin ? 'RESTAFFALD' : 'MADAFFALD'), true);
}
// Square to the aisle, and for one that is looked at from its edge also along it.
function post(m: Model, x: number, z: number, wide: number, colour: number, crossed: boolean) {
  const r = wide / 2, top = CEILING - 0.01;
  m.face([[x, top, z - r], [x, top, z + r], [x, FLOOR, z + r], [x, FLOOR, z - r]], colour, solid, 1);
  if (crossed) m.face([[x - r, top, z], [x + r, top, z], [x + r, FLOOR, z], [x - r, FLOOR, z]], colour, solid, 0.76);
}
// Rails under the ceiling for who has to stand, with both their ends bent up to it.
export function rails(m: Model) {
  for (const hand of [-1, 1]) {
    const z = hand * 0.62, y = CEILING - 0.24, a = 0.7;
    m.face([[-a, y + 0.02, z - 0.02], [a, y + 0.02, z - 0.02], [a, y - 0.015, z + 0.02], [-a, y - 0.015, z + 0.02]], STEEL, solid, 0.7);
    for (const half of [-1, 1]) m.face([[half * a, y, z], [half * (a - 0.04), y, z], [half * (a + 0.06), CEILING, z], [half * (a + 0.1), CEILING, z]], STEEL, solid, 0.9);
  }
}
