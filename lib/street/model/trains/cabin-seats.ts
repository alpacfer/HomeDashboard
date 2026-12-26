// The seats of a car, and who sits on them. There are three seats on either side of the
// aisle, on benches with an oval back that face each other two by two, and a hoop of steel to
// hold on to. The first and the last car are for bicycles: folding seats along the walls.
import { Model, solid, type Point } from '@/lib/street/render';
import { LOOKS, POSE } from '@/lib/street/who';
import { PI } from '../materials';
import { walker } from '../people';
import { HAIR, SKIN, TOP, BOTTOM } from '../people/shape';
import { bicycle } from '../town/bicycles';
import { FRAME, PLUSH, plush, row, RUBBER, SHELL, slats, STEEL } from './cabin-stuff';
import { PLACES } from './places';
import { FLOOR, type End } from './shape';

// From the middle of the car: where the back of each bench is, and which way one looks.
const BENCHES = [{ x: 1.42, face: 1 }, { x: 2.98, face: -1 }, { x: 3.12, face: 1 }, { x: 4.7, face: -1 }] as const;
const PLACED = [0.72, 1.06, 1.4] as const, WIDE = 1.6, INNER = 0.46, SEAT = 0.45, LEAN = 0.07;
// The back of a bench, from the window to the aisle, over the floor.
const OVAL = [[WIDE, 0.44], [WIDE, 1.05], [1.24, 1.15], [0.84, 1.06], [0.56, 0.82], [INNER, 0.5]] as const;
// The seats along the wall, from the middle of the car on, and to its bulkhead or its cab.
const FLEX = { from: 1.5, to: 4.7, cab: 3.45, gap: 0.5 };

// A piece of cloth of any shape, with its pattern laid on it by two of the axes, or it would
// be pulled into stripes towards the corners.
function cloth(m: Model, points: Point[], u: 0 | 2, v: 0 | 1, shade: number, colour = PLUSH, tex = plush) {
  m.face(points, colour, tex, shade);
  for (const [i, p] of m.mesh[m.mesh.length - 1].points.entries()) {
    p[3] = ((points[i][u] + 6) * 128) / tex.size;
    p[4] = ((6 - points[i][v]) * 128) / tex.size;
  }
}

export function benches(m: Model, full: boolean) {
  for (const half of [-1, 1]) for (const hand of [-1, 1]) for (const { x, face } of BENCHES) {
    const u = half * x, way = half * face, lean = (y: number) => u - way * LEAN * (y - SEAT);
    cloth(m, OVAL.map(([z, y]): Point => [lean(y), FLOOR + y, hand * z]), 2, 1, way > 0 ? 0.98 : 0.84);
    const low = full ? 0.34 : 0.4, y = FLOOR + SEAT, edge = u + way * 0.47;
    cloth(m, [[u, y, hand * WIDE], [edge, y, hand * WIDE], [edge, y, hand * 0.72], [u + way * 0.36, y, hand * 0.5], [u, y, hand * INNER]], 2, 0, 1.18);
    if (!full) continue;
    m.face([[edge, y, hand * WIDE], [edge, y, hand * 0.72], [edge, FLOOR + low, hand * 0.72], [edge, FLOOR + low, hand * WIDE]], PLUSH, plush, 0.62);
    m.face([[edge, y, hand * 0.72], [u + way * 0.36, y, hand * 0.5], [u + way * 0.36, FLOOR + low, hand * 0.5], [edge, FLOOR + low, hand * 0.72]], PLUSH, plush, 0.7);
    // Two back to back share a hoop, a leg and the bright rim round them.
    const pair = x > 2.9 && x < 3.2;
    if (pair && face > 0) continue;
    const middle = pair ? half * 3.05 : u - way * 0.03, wide = pair ? 0.045 : 0.02;
    m.face([[middle, y - 0.1, hand * 0.78], [middle, y - 0.1, hand * 0.86], [middle, FLOOR, hand * 0.86], [middle, FLOOR, hand * 0.78]], STEEL, solid, 0.8);
    for (let i = pair ? 1 : 2; i < (pair ? 5 : 4); i++) {
      const [[a, b], [c, d]] = [OVAL[i], OVAL[i + 1]];
      m.face([[middle - wide, FLOOR + b, hand * a], [middle + wide, FLOOR + b, hand * a], [middle + wide, FLOOR + d, hand * c], [middle - wide, FLOOR + d, hand * c]], FRAME, solid, i < 3 ? 1 : 0.86);
    }
    hoop(m, middle, hand);
  }
}
// A ring at the shoulder of a back, towards the aisle.
function hoop(m: Model, x: number, hand: number) {
  const at = (r: number, a: number): Point => [x, FLOOR + 0.9 + r * Math.sin(a), hand * (0.54 - r * Math.cos(a))];
  for (let i = 0; i < 3; i++) {
    const a = -0.6 + i * 0.95, b = a + 0.95;
    m.face([at(0.15, a), at(0.15, b), at(0.118, b), at(0.118, a)], STEEL, solid, 0.8 + 0.09 * i);
  }
}

// One half of a car for bicycles: on the left one can sit, and on the right the seats are up,
// with loops of rubber under them to hold a wheel.
export function folding(m: Model, half: number, cab: boolean, full: boolean) {
  const { from, gap } = FLEX, to = cab ? FLEX.cab : FLEX.to, [a, b] = half > 0 ? [from, to] : [-to, -from];
  const across = (z0: number, y0: number, z1: number, y1: number, colour: number, tex = row, gain = 1) =>
    m.face([[a, FLOOR + y0, z0], [b, FLOOR + y0, z0], [b, FLOOR + y1, z1], [a, FLOOR + y1, z1]], colour, tex, gain);
  // No higher than this, or they would be in front of the windows.
  across(-1.6, 0.78, -1.54, 0.46, PLUSH, row, 0.95);
  across(-1.54, 0.46, -1.1, 0.46, PLUSH, row, 1.18);
  across(1.36, 0.76, 1.36, 0.3, SHELL, slats, 0.85);
  across(1.36, 0.76, 1.6, 0.76, PLUSH, row, 1.15);
  // Those of whoever came by bicycle, which lean on the seats.
  for (const [i, x] of (cab ? [2.4] : [2.3, 3.9]).entries()) {
    const first = m.mesh.length;
    bicycle(m.at(half * x, FLOOR, 1.08, half * 0.04 + (i ? PI : 0)), half > 0 ? 3 * i : 4 + i);
    for (let k = first; k < m.mesh.length; k++) m.mesh[k].colour |= 0x1000000;
  }
  if (!full) return;
  across(-1.1, 0.46, -1.1, 0.36, PLUSH, row, 0.62);
  for (let x = a + gap / 2; x < b; x += gap) {
    const ring = [[-0.12, 0.31], [0.12, 0.31], [0.15, 0.18], [0.05, 0.07], [-0.1, 0.09], [-0.16, 0.2]].map(([u, v]): Point => [x + u, FLOOR + v, 1.3 - v * 0.1]);
    for (let i = 1; i < 6; i++) {
      const p = ring[i], q = ring[(i + 1) % 6], thick = (r: Point): Point => [x + (r[0] - x) * 0.72, r[1] + (FLOOR + 0.2 - r[1]) * 0.28, r[2]];
      m.face([p, q, thick(q), thick(p)], RUBBER, solid, 1);
    }
  }
}

// Somebody on a seat: where, which way they look, and who it is.
export type Sitter = { x: number; z: number; turn: number; who: number };
const kept = Object.values(PLACES).filter(({ car }) => car === 'middle'), FREE = 1.38;
function seatsOf(end: End) {
  const all: Omit<Sitter, 'who'>[] = [];
  for (const half of [-1, 1]) {
    if (end) {
      const to = half === end ? FLEX.cab : FLEX.to;
      for (let x = FLEX.from + FLEX.gap / 2; x < to; x += FLEX.gap) all.push({ x: half * x, z: -1.32, turn: PI / 2 });
      continue;
    }
    for (const hand of [-1, 1]) for (const { x, face } of BENCHES) for (const z of PLACED) {
      const u = half * (x + face * 0.2);
      // Nobody sits so near to where a camera may be that they fill the picture.
      if (kept.every((p) => Math.hypot(p.x - u, p.z - hand * z) > FREE)) all.push({ x: u, z: hand * z, turn: half * face > 0 ? 0 : PI });
    }
  }
  return all;
}
export const FILLS = 6;
// Who came along from elsewhere. `fill` makes it other people on other seats, and more or
// fewer of them. Within a train nobody is there twice.
export function sitters(end: End, fill: number): Sitter[] {
  const seats = seatsOf(end), found: Sitter[] = [], many = 4 + 2 * (fill % 3);
  for (let i = 0; i < many && seats.length; i++) {
    const [seat] = seats.splice((i * 11 + fill * 5 + 3) % seats.length, 1);
    found.push({ ...seat, who: (7 * (i + 10 * fill)) % LOOKS });
  }
  return found;
}

// All of them in a few faces each, for a car that one looks into, or along the train at.
export function crowd(m: Model, end: End, fill: number) {
  for (const { x, z, turn, who } of sitters(end, fill)) {
    const dyes = walker(who, POSE.sit).dyes!, p = m.at(x, FLOOR + SEAT, z, turn), shine = 0x1000000;
    const [skin, hair, coat, legs] = [SKIN, HAIR, TOP, BOTTOM].map((i) => dyes[i] | shine), tall = 0.03 * (who % 4) - 0.04;
    p.face([[-0.14, 0, 0], [-0.13, 0.5 + tall, 0], [-0.02, 0.58 + tall, 0], [0.11, 0.5 + tall, 0], [0.15, 0, 0]], coat, solid, 0.8);
    p.face([[0.02, 0.54 + tall, -0.2], [0.02, 0.54 + tall, 0.2], [0.02, 0, 0.23], [0.02, 0, -0.23]], coat, solid, 0.7);
    p.face([[0, 0.14, -0.17], [0.5, 0.13, -0.17], [0.5, 0.13, 0.17], [0, 0.14, 0.17]], legs, solid, 0.9);
    const head = 0.74 + tall, high = head + 0.14, low = head - 0.17;
    p.face([[-0.1, high, 0], [0.1, high, 0], [0.12, low, 0], [-0.08, low, 0]], skin, solid, 0.88);
    p.face([[0.05, high, -0.1], [0.05, high, 0.1], [0.05, low, 0.08], [0.05, low, -0.08]], skin, solid, 0.95);
    p.face([[-0.1, high + 0.03, -0.12], [-0.1, high + 0.03, 0.12], [-0.1, head - 0.06, 0.12], [-0.1, head - 0.06, -0.12]], hair, solid, 0.85);
    p.face([[-0.12, high + 0.02, -0.12], [0.1, high + 0.02, -0.11], [0.1, high + 0.02, 0.11], [-0.12, high + 0.02, 0.12]], hair, solid, 1);
  }
}
