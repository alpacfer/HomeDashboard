// The inside of a car of the S-train for a camera that is in it: floor, walls with holes for
// the windows, a blue ceiling between two rows of lamps, and at either end the way through
// to the next car, so that one looks along the whole of the train. After photographs: see
// docs/RAILWAY.md. The parts of it are beside this:
//
//   places.ts         its measures, and good places for a camera
//   cabin-stuff.ts    colours and textures
//   cabin-seats.ts    benches, folding seats, and who sits there
//   cabin-doors.ts    doors, pillars, partitions, rails
//
// There are two of each. The full one is for the car that the camera is in, or about to step
// into. The other has a quarter of the faces, and is for the rest of that train and for
// whoever looks in through a window from outside. Both leave out the doors to the platform,
// which slide: those are `cabinLeaf`.
import { Model, solid } from '@/lib/street/render';
import { letters, PI } from '../materials';
import { BLUE, BOARD, bicycle, CHROME, FLOORING, folds, FOLDS, FRAME, LAMPS, LED, mesh, names, PALE, PANEL, PAPER, PLATE, RED, ribs, speckle, STEEL, WALL } from './cabin-stuff';
import { cabinLeaf, doorway, partition, rails } from './cabin-doors';
import { benches, folding } from './cabin-seats';
import { BULKHEAD, CAB, CEILING, COVE, JOIN, panesOf, PORTAL } from './places';
import { FLOOR, RINGS, type End } from './shape';

const SILL = RINGS[2][1], HEAD = RINGS[3][1], BLUES = 0.62, STRIP = 0.8, DOORWAY = 1.1;
// How far from the middle a wall is, which swells a little and leans in towards the ceiling.
const SIDE = [[FLOOR, 1.6], [SILL, 1.66], [HEAD, 1.6], [COVE, 1.52]] as const;
const wide = (y: number) => {
  const i = y <= SILL ? 1 : y <= HEAD ? 2 : 3, a = SIDE[i - 1], b = SIDE[i];
  return a[1] + ((y - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
};

export function cabin(m: Model, end: End, full: boolean) {
  const from = end < 0 ? -CAB : -JOIN, to = end > 0 ? CAB : JOIN;
  const flat = (y: number, a: number, b: number, z0: number, z1: number, colour: number, tex = solid, gain = 1, y1 = y) =>
    m.face([[a, y, z0], [b, y, z0], [b, y1, z1], [a, y1, z1]], colour, tex, gain);
  flat(FLOOR, from, to, -1.68, 1.68, FLOORING, speckle, 0.95);
  flat(CEILING, from, to, -BLUES, BLUES, BLUE, full ? mesh : solid, 0.9);
  for (const hand of [-1, 1]) {
    if (full) flat(CEILING, from, to, hand * BLUES, hand * STRIP, CHROME, solid, 0.8);
    flat(CEILING, from, to, hand * (full ? STRIP : BLUES), hand * 1.52, PALE, solid, hand > 0 ? 0.92 : 0.98, COVE);
    lamps(m, from, to, hand * (BLUES + STRIP) / 2, full);
    wall(m, end, hand, from, to, full);
    doorway(m, hand, full);
  }
  for (const half of [-1, 1]) cabinLeaf(m, 1, half, full);
  for (const half of [-1, 1] as const) {
    if (half === end) cab(m, end, full);
    else through(m, half, full);
    if (end) {
      folding(m, half, half === end, full);
      if (full) floorSign(m, half);
    } else partition(m, half, full);
  }
  if (!end) benches(m, full);
  if (full) rails(m);
}

function lamps(m: Model, from: number, to: number, z: number, full: boolean) {
  const y = CEILING - 0.012, one = (a: number, b: number) => m.face([[a, y, z - 0.05], [b, y, z - 0.05], [b, y, z + 0.05], [a, y, z + 0.05]], LAMPS, solid, 1.2);
  if (!full) return one(from + 0.4, to - 0.4);
  const count = 4, step = (to - from) / count;
  for (let i = 0; i < count; i++) one(from + (i + 0.12) * step, from + (i + 0.88) * step);
}

// One side of the car, but for its doors.
function wall(m: Model, end: End, hand: number, from: number, to: number, full: boolean) {
  const gain = hand > 0 ? 0.92 : 1;
  const strip = (a: number, b: number, low: number, high: number, colour: number, by = 1) =>
    m.face([[a, high, hand * wide(high)], [b, high, hand * wide(high)], [b, low, hand * wide(low)], [a, low, hand * wide(low)]], colour, solid, gain * by);
  strip(from, to, HEAD, COVE, WALL, 0.97);
  for (const half of [-1, 1]) {
    const last = half > 0 ? to : -from, panes = panesOf(end === half ? 1 : 0), at = (a: number, b: number) => (half > 0 ? [a, b] : [-b, -a]) as [number, number];
    strip(...at(DOORWAY, last), FLOOR, SILL, WALL, 0.9);
    const posts = [DOORWAY, ...panes.flat(), last];
    for (let i = 0; i < posts.length; i += 2) strip(...at(posts[i], posts[i + 1]), SILL, HEAD, FRAME);
    if (!full) continue;
    for (const [i, [a, b]] of panes.entries()) {
      const [p, q] = at(a, b);
      // The ledge one can lay an arm on, and round corners.
      m.face([[p, SILL, hand * 1.66], [q, SILL, hand * 1.66], [q, SILL - 0.01, hand * 1.75], [p, SILL - 0.01, hand * 1.75]], PANEL, solid, gain * 1.15);
      for (const [x, away] of [[p, 0.15], [q, -0.15]]) for (const [y, up] of [[SILL, 0.15], [HEAD, -0.15]])
        m.face([[x, y, hand * wide(y)], [x + away, y, hand * wide(y)], [x, y + up, hand * wide(y + up)]], FRAME, solid, gain);
      // The one beside the door has a pane that tips open, over a bar.
      if (!i) strip(p, q, HEAD - 0.3, HEAD - 0.265, STEEL, 0.62);
    }
    // A rack over the windows, on the one side at the front and on the other at the back.
    if (half * hand < 0 || end) continue;
    const [a, b] = at(1.5, 4.7), z = (out: number) => hand * out;
    m.face([[a, HEAD + 0.1, z(1.58)], [b, HEAD + 0.1, z(1.58)], [b, HEAD + 0.18, z(1.2)], [a, HEAD + 0.18, z(1.2)]], PALE, ribs, 0.86);
    m.face([[a, HEAD + 0.22, z(1.2)], [b, HEAD + 0.22, z(1.2)], [b, HEAD + 0.18, z(1.2)], [a, HEAD + 0.18, z(1.2)]], STEEL, solid, 1);
  }
}

// The wall at one end with the way through, its share of the black folds behind it, and the
// board over it with the line in red dots.
function through(m: Model, half: number, full: boolean) {
  const x = half * BULKHEAD, over = half * JOIN, gain = half > 0 ? 0.94 : 0.88, last = PORTAL[PORTAL.length - 1], top = FLOOR + last[0];
  const across = (low: number, a: number, b: number, high: number, c: number, d: number) =>
    m.face([[x, high, c], [x, high, d], [x, low, b], [x, low, a]], PANEL, solid, gain);
  for (const hand of [-1, 1]) {
    for (const [from, to] of full ? [[0, 1], [1, 2], [2, 3]] : [[0, 1], [1, 3]]) {
      const [a, b] = PORTAL[from], [c, d] = PORTAL[to];
      if (full) {
        m.face([[x, FLOOR + c, hand * d], [over, FLOOR + c, hand * d], [over, FLOOR + a, hand * b], [x, FLOOR + a, hand * b]], FOLDS, folds, 1);
        // An edge of grey before the folds, where one's eyes are.
        if (from) m.face([[x - half * 0.006, FLOOR + c, hand * (d + 0.07)], [x - half * 0.006, FLOOR + c, hand * d], [x - half * 0.006, FLOOR + a, hand * b], [x - half * 0.006, FLOOR + a, hand * (b + 0.07)]], FRAME, solid, 1.05);
      }
      across(FLOOR + a, hand * b, hand * 1.67, FLOOR + c, hand * d, hand * wide(Math.min(COVE, FLOOR + c)));
    }
  }
  const board = CEILING - 0.31;
  across(top, -1.57, 1.57, board, -1.53, 1.53);
  if (full) m.face([[x, top, -last[1]], [x, top, last[1]], [over, top, last[1]], [over, top, -last[1]]], FOLDS, folds, 1);
  const p = m.at(x - half * 0.02, board, 0, (half * PI) / 2);
  p.face([[-1.3, 0.31, 0], [1.3, 0.31, 0], [1.42, 0.05, 0], [1.4, 0, 0], [-1.4, 0, 0], [-1.42, 0.05, 0]], BOARD);
  p.face([[-0.72, 0.285, 0.012], [1.22, 0.285, 0.012], [1.22, 0.02, 0.012], [-0.72, 0.02, 0.012]], LED, names, 1, true);
  if (!full) return;
  p.face([[-1.12, 0.24, 0.012], [-0.98, 0.24, 0.012], [-0.98, 0.07, 0.012], [-1.12, 0.07, 0.012]], LED, letters('B'), 1, true);
  const [a, b] = half > 0 ? [BULKHEAD - 0.28, JOIN] : [-JOIN, -BULKHEAD + 0.28];
  m.face([[a, FLOOR + 0.006, 0.9], [a, FLOOR + 0.006, -0.9], [b, FLOOR + 0.006, -0.9], [b, FLOOR + 0.006, 0.9]], PLATE, ribs, 1);
}

// The wall behind the driver, with the door to them. No picture of it was at hand.
function cab(m: Model, end: End, full: boolean) {
  const x = end * CAB, p = m.at(x, 0, 0, (end * PI) / 2);
  p.face([[-1.52, COVE, 0], [1.52, COVE, 0], [1.67, SILL, 0], [1.62, FLOOR, 0], [-1.62, FLOOR, 0], [-1.67, SILL, 0]], PANEL, solid, 0.92);
  p.face([[-STRIP, CEILING, 0], [STRIP, CEILING, 0], [1.52, COVE, 0], [-1.52, COVE, 0]], PANEL, solid, 0.86);
  if (!full) return;
  p.face([[-0.42, FLOOR + 1.9, 0.01], [0.42, FLOOR + 1.9, 0.01], [0.42, FLOOR, 0.01], [-0.42, FLOOR, 0.01]], BLUE, solid, 0.9);
  p.face([[-0.2, FLOOR + 1.68, 0.02], [0.2, FLOOR + 1.68, 0.02], [0.2, FLOOR + 1.1, 0.02], [-0.2, FLOOR + 1.1, 0.02]], BOARD, solid, 1.3);
}
// Here come the bicycles.
function floorSign(m: Model, half: number) {
  const x = half * 2.45, y = FLOOR + 0.008;
  m.face([[x, y, 0.62], [x, y, -0.62], [x + half * 1.1, y, -0.62], [x + half * 1.1, y, 0.62]], PAPER, bicycle, 1, true);
}

// The two screens that hang in a car, and the next stop on them. Seen from the seats.
export function screens(m: Model, end: End, title: string, name: string) {
  for (const half of [-1, 1]) {
    if (half === end) continue;
    const p = m.at(half * 1.62, 2.74, -half * 1.02, (-half * PI) / 2), long = Math.min(0.56, 0.052 * name.length);
    p.wall(-0.31, 0, 0, 0.62, 0.33, BOARD);
    p.wall(-0.31, 0.22, 0.01, 0.62, 0.11, RED);
    p.wall(-0.28, 0.245, 0.02, title.length * 0.036, 0.062, PAPER, letters(title), true);
    p.wall(-long / 2, 0.06, 0.02, long, 0.12, PAPER, letters(name), true);
  }
}
