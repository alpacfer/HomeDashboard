// Those that carry something: the open bed of a pickup, and the lorry, a cab with a
// box behind it.

import { Model, solid, type Point } from '@/lib/street/render';
import { AMBULANCE, FREIGHT, makes } from '@/lib/street/chassis';
import { dark, letters, metal, white } from '../materials';
import { bust } from './cabin';
import { lookOf } from './look';
import { BLINK, LAMP, REAR, REVERSE, dirt, glint, panel, plastic, screen, shaded } from './panel';
import type { Shape } from './shape';
import { paintedWheel } from './wheels';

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

// Where the box begins and how low it reaches, and the cab: its roof, the foot of its
// windscreen, and how far ahead the ends of that are.
const WALL = 1.16, LOW = 0.82, CAB = 2.26, WAIST = 1.22, BROW = 2.42, FOOT = 2.86;

export function lorry(m: Model, paint: number, near: boolean) {
  const { colour, length, width, height, radius, front, rear } = makes[paint], look = lookOf(paint);
  const end = length / 2, half = width / 2 - 0.012, cab = CAB, narrow = half - 0.06, waist = WAIST;
  m.box(-end + 0.06, 0.52, -0.42, end + 1.6, 0.3, 0.84, dark);
  // The box, with a rim of aluminium.
  m.box(-end, LOW, -half, end + WALL, height - LOW, width - 0.024, 0xe9e3ce);
  for (const y of [LOW, height - 0.1]) for (const hand of [-1, 1])
    m.at(-end, 0, hand * (half + 0.006), hand > 0 ? 0 : Math.PI).wall(hand > 0 ? 0 : -(end + WALL), y, 0, end + WALL, 0.1, 0xb0a99b);
  // The cab: a short nose under an upright windscreen.
  const line: [number, number][] = [[WALL + 0.12, cab - 0.05], [1.7, cab], [BROW, cab - 0.03], [FOOT, waist + 0.04], [end - 0.06, waist - 0.16], [end - 0.03, 0.42]];
  for (let i = 1; i < line.length; i++) {
    const [a, y] = line[i - 1], [b, v] = line[i], glass = i === 3, p = i < 3 ? narrow - 0.04 : i === 3 ? narrow : half - 0.04;
    const q = i < 3 ? narrow - 0.04 : half - 0.04;
    panel(m, [[a, y, -p], [a, y, p], [b, v, q], [b, v, -q]], glass ? screen : colour);
  }
  const glare = (s: number, wide: number): Point[] => [[2.43, cab - 0.05, s + 0.3], [2.43, cab - 0.05, s + wide + 0.3], [2.86, waist + 0.06, s + wide], [2.86, waist + 0.06, s]];
  if (near) {
    m.face(glare(-0.5, 0.22), glint);
    // What pushes the wind over the box, and the lamps above it.
    panel(m, [[1.32, cab, -0.7], [1.32, cab, 0.7], [1.32, cab + 0.42, 0.62], [1.32, cab + 0.42, -0.62]], shaded(colour, 0.7));
    panel(m, [[1.36, cab + 0.42, -0.62], [1.36, cab + 0.42, 0.62], [2.05, cab + 0.02, 0.7], [2.05, cab + 0.02, -0.7]], colour);
  }
  for (const hand of [-1, 1]) {
    const z = hand * (half - 0.04), over = hand * (narrow - 0.04);
    panel(m, [[WALL + 0.12, cab - 0.05, over], [2.42, cab - 0.06, over], [2.86, waist, z], [WALL + 0.12, waist, z]], colour);
    const x = [front - radius - 0.08, front + radius + 0.08], top = radius * 2 + 0.08;
    // Round the wheel in three pieces.
    panel(m, [[WALL + 0.12, waist, z], [2.86, waist, z], [end - 0.06, waist - 0.16, z], [end - 0.05, top, z], [WALL + 0.12, top, z]], colour, 0.96);
    panel(m, [[WALL + 0.12, top, z], [x[0] + 0.1, top, z], [x[0], 0.42, z], [WALL + 0.12, 0.42, z]], colour, 0.92);
    panel(m, [[x[1] - 0.1, top, z], [end - 0.05, top, z], [end - 0.03, 0.42, z], [x[1], 0.42, z]], colour, 0.92);
    const slope = (px: number, y: number): Point => [px, y, hand * (half - 0.03 - (0.06 * (y - waist)) / (cab - waist))];
    m.face([slope(1.62, cab - 0.16), slope(2.34, cab - 0.16), slope(2.7, waist + 0.08), slope(1.62, waist + 0.08)], look.glass, solid, 0.95);
    m.face([slope(2.52, waist + 0.5), slope(2.6, waist + 0.5), slope(2.6, waist - 0.02), slope(2.52, waist - 0.02)].map(([a, y, w]): Point => [a + 0.05, y, w + hand * 0.16]), dark);
    m.wire([1.56, 0.8, z + hand * 0.012], [1.56, cab - 0.16, over + hand * 0.02], shaded(colour));
    patchOf(m, end - 0.02, 0.62, 0.8, hand * 0.58, hand * 0.92, LAMP.off);
    patchOf(m, -end - 0.012, 0.56, 0.74, hand * 0.62, hand * 0.98, REAR.off, 0.92);
    m.face([[-1, 0.5, hand * (half - 0.02)], [0.9, 0.5, hand * (half - 0.02)], [0.9, LOW, hand * (half - 0.02)], [-1, LOW, hand * (half - 0.02)]], plastic);
    if (!look.firm) continue;
    // The ribs of its sides stop short of the words.
    const [name, band] = look.firm, middle = (WALL - end) / 2, words = Math.min(3.6, name.length * 0.48);
    if (near) for (let x = 0.3 - end; x < WALL; x += 0.5) if (Math.abs(x - middle) > Math.max(1.9, words / 2) + 0.05)
      m.wire([x, LOW + 0.12, hand * (half + 0.004)], [x, height - 0.12, hand * (half + 0.004)], 0xc9c3b0);
    const p = m.at(middle, 0, hand * (half + 0.012), hand > 0 ? 0 : Math.PI);
    p.wall(-1.9, 1.16, 0, 3.8, 0.2, band);
    p.wall(-words / 2, 1.6, 0, words, 0.72, shaded(band, 0.85), letters(name), true);
  }
  m.box(end - 0.12, 0.36, -half + 0.04, 0.12, 0.22, width - 0.1, look.dirty ? dirt : plastic);
  patchOf(m, end - 0.03, 0.88, 1.02, -0.6, 0.6, dark);
  patchOf(m, end + 0.012, 0.42, 0.53, -0.24, 0.24, white);
  // The shutter at the back, and the bar that nobody shall drive under.
  patchOf(m, -end - 0.01, LOW + 0.14, height - 0.2, -half + 0.14, half - 0.14, 0xc9c3b0, 0.86);
  for (let y = LOW + 0.5; near && y < height - 0.3; y += 0.4) m.wire([-end - 0.02, y, -half + 0.14], [-end - 0.02, y, half - 0.14], metal);
  m.box(-end, 0.42, -half + 0.1, 0.1, 0.12, width - 0.2, metal);
  patchOf(m, -end - 0.014, 0.42, 0.53, -0.24, 0.24, white, 0.9);
  if (!near) for (const x of [-rear, front]) for (const hand of [-1, 1]) paintedWheel(m, x, hand, half - 0.03, radius, radius + 0.08, look);
}

function patchOf(m: Model, x: number, low: number, high: number, a: number, b: number, colour: number, shade = 1) {
  m.face([[x, high, a], [x, high, b], [x, low, b], [x, low, a]], colour, solid, shade);
}

// Somebody behind the wheel, higher up than in a car.
export function lorryDriver(m: Model, paint: number) {
  const half = makes[paint].width / 2, eyes = 1.72, tall = CAB - WAIST - 0.07, size = Math.hypot(FOOT - BROW, tall);
  bust(m, paint, (z, up) => {
    const t = Math.max(0.03, (eyes - WAIST - 0.04) / tall + up / size);
    return [FOOT + (BROW - FOOT) * t + 0.014, WAIST + 0.04 + tall * t, z - 0.5];
  }, 0.85);
  for (const hand of [-1, 1]) bust(m, paint, (across, up) => {
    const y = Math.max(WAIST + 0.1, eyes + up);
    return [2 + across * 0.8, y, hand * (half - 0.02 - (0.06 * (y - WAIST)) / (CAB - WAIST))];
  }, hand < 0 ? 0.86 : 0.6);
}

// Where the lamps of the big ones are: how far ahead and behind, how high at either
// end, and how far out. The ambulance's fit the recovery truck too.
type Places = [nose: number, tail: number, ahead: number, behind: number, half: number];
const places: Partial<Record<number, Places>> = {
  [FREIGHT]: [4.42, 4.45, 0.87, 0.87, 1.16], [AMBULANCE]: [3.17, 3.17, 0.95, 0.74, 1.08],
};

// Its lamps, which sit on the frame and not on a body.
export function lorryLamps(m: Model, paint: number, kind: 'brake' | 'reverse' | readonly number[]) {
  const { length, width } = makes[paint];
  const [nose, tail, ahead, behind, half] = places[paint] ?? [length / 2 + 0.02, length / 2 + 0.03, 0.62, 0.54, width / 2 - 0.06];
  for (const hand of kind === 'brake' || kind === 'reverse' ? [-1, 1] : kind) {
    if (kind === 'brake') patchOf(m, -tail, behind, behind + 0.22, hand * (half - 0.42), hand * (half - 0.02), REAR.brake);
    else if (kind === 'reverse') patchOf(m, -tail, behind + 0.02, behind + 0.16, hand * (half - 0.67), hand * (half - 0.49), REVERSE);
    else for (const [x, y] of [[nose, ahead], [-tail - 0.01, behind + 0.02]] as const) {
      patchOf(m, x, y, y + 0.18, hand * (half - 0.16), hand * (half + 0.02), BLINK);
      const u = x > 0 ? x - 0.26 : x + 0.14, z = hand * (half + 0.02);
      m.face([[u, y + 0.18, z], [x, y + 0.18, z], [x, y, z], [u, y, z]], BLINK);
    }
  }
}
