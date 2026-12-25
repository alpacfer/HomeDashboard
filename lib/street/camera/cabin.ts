// The inside of a bus, as a passenger sees it: the windows along their side with the wall
// under them, the seats ahead and who sits there, poles, the ceiling, and the way out
// over the road through the windscreen.
//
// It is measured in metres and drawn through the lens that the street is drawn through,
// for a passenger who sits still. So the street goes past behind windows that are where
// they would be, and nothing here is drawn again while it does.
//
// `x` is how far ahead of the passenger something is, `y` how high over the road, and `z`
// how far towards their window from the middle of the bus. On the left of the bus all of
// it is the other way round.

import { createFrame, drawText, FONT_TEXT, textWidth, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';
import { FOCAL, HEIGHT, WIDTH } from '@/lib/street/render';

type Spot = readonly [number, number, number];
type Dot = [number, number];

// Where the eyes of the passenger are, and which way they look: `turn` is how far from
// straight ahead, towards the window. `x` is that place in the bus, from its middle.
export const PASSENGER = { x: 0.35, y: 1.74, z: 0.42, turn: 0.66, pitch: 0.1, tele: 0.78 };
const NOSE = 5.95 - PASSENGER.x, WALL = 1.23, SILL = 1.2, HEAD = 2.3, CEILING = 2.62, COVE = 0.98, NEAR = 0.12;
const { cos, sin } = Math;
const lens = { c: cos(PASSENGER.turn), s: sin(PASSENGER.turn), cp: cos(PASSENGER.pitch), sp: sin(PASSENGER.pitch), focal: FOCAL * PASSENGER.tele };

// Across, down and ahead of the eyes.
function seen([x, y, z]: Spot): Spot {
  const { c, s, cp, sp } = lens, up = y - PASSENGER.y, aside = z - PASSENGER.z, ahead = x * c + aside * s;
  return [aside * c - x * s, -(sp * ahead + cp * up), cp * ahead - sp * up];
}
// The part of a shape on the side of a line where `inside` is not negative.
function clip<T extends readonly number[]>(shape: readonly T[], inside: (p: T) => number) {
  const part: T[] = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length], from = inside(a), to = inside(b);
    if (from >= 0) part.push(a);
    if (from * to < 0) part.push(a.map((v, k) => v + ((b[k] - v) * from) / (from - to)) as unknown as T);
  });
  return part;
}
// Where a shape is on the screen, without what is behind the passenger or off the edges.
export function projected(shape: readonly Spot[]): Dot[] {
  const ahead = clip(shape.map(seen), (p) => p[2] - NEAR);
  let dots = ahead.map(([u, v, d]): Dot => [WIDTH / 2 + (u * lens.focal) / d, HEIGHT / 2 + (v * lens.focal) / d]);
  for (const edge of [(p: Dot) => p[0], (p: Dot) => WIDTH - p[0], (p: Dot) => p[1], (p: Dot) => HEIGHT - p[1]]) dots = clip(dots, edge);
  return dots;
}

// Fill a shape without dents, a row at a time: the same pixels as fillPolygon in
// lib/shared/pixel.ts, but the whole bus has to be there between two frames.
export function pour({ width, height, data }: Frame, shape: readonly Dot[], [r, g, b]: Rgb) {
  const pixels = new Uint32Array(data.buffer), colour = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  let top = Infinity, low = -Infinity;
  for (const [, y] of shape) {
    top = Math.min(top, y);
    low = Math.max(low, y);
  }
  for (let y = Math.max(0, Math.ceil(top - 0.5)), end = Math.min(height, Math.ceil(low - 0.5)); y < end; y++) {
    const cy = y + 0.5;
    let from = Infinity, to = -Infinity;
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const p = shape[i], q = shape[j], yi = p[1], yj = q[1];
      if (yi > cy === yj > cy) continue;
      const x = p[0] + ((cy - yi) / (yj - yi)) * (q[0] - p[0]);
      if (x < from) from = x;
      if (x > to) to = x;
    }
    const a = Math.max(0, Math.ceil(from - 0.5)), z = Math.min(width, Math.ceil(to - 0.5));
    if (a < z) pixels.fill(colour, y * width + a, y * width + z);
  }
}

// What the inside is painted in, by day and at night, when only its lamps light it.
const paint = (night: boolean) => ({
  ceiling: night ? P.slate : P.silver, cove: night ? P.plum : P.grey, wall: night ? P.night : P.slate, ledge: night ? P.slate : P.grey,
  frame: night ? P.ink : P.night, lamp: night ? P.cream : P.white, pole: night ? P.amber : P.yellow, shade: night ? P.oak : P.amber,
  seat: night ? P.navy : P.blue, plush: night ? P.blue : P.azure, back: night ? P.ink : P.navy, dash: night ? P.ink : P.night,
});

function cabin(f: Frame, night: boolean, left: boolean) {
  const paints = paint(night), across = (x: number) => (left ? WIDTH - x : x);
  const shape = (colour: Rgb, ...spots: Spot[]) => {
    const dots = projected(spots);
    if (dots.length > 2) pour(f, dots.map(([x, y]) => [across(x), y]), colour);
  };
  // A stretch of the side, of the ceiling, and of a wall across the bus.
  const side = (colour: Rgb, a: number, b: number, low: number, high: number, z = WALL) => shape(colour, [a, high, z], [b, high, z], [b, low, z], [a, low, z]);
  const flat = (colour: Rgb, a: number, b: number, from: number, to: number, y: number) => shape(colour, [a, y, from], [b, y, from], [b, y, to], [a, y, to]);
  const wall = (colour: Rgb, x: number, from: number, to: number, low: number, high: number) => shape(colour, [x, high, from], [x, high, to], [x, low, to], [x, low, from]);
  // A tube is as wide as it is far away, with the light on the side of the window.
  const tube = (a: Spot, b: Spot, r: number) => {
    const ends = [a, b].map(seen);
    if (ends.some(([, , d]) => d < NEAR)) return;
    const [[ax, ay, aw], [bx, by, bw]] = ends.map(([u, v, d]) => [WIDTH / 2 + (u * lens.focal) / d, HEIGHT / 2 + (v * lens.focal) / d, Math.max(1, (r * lens.focal) / d)]);
    const long = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / long, ny = (ax - bx) / long;
    for (const [out, colour] of [[1, P.ink], [0.72, paints.shade], [0.2, paints.pole]] as const) {
      const p = out === 1 ? aw + 1 : aw * out, q = out === 1 ? bw + 1 : bw * out, shift = out === 0.2 ? 0.3 : 0;
      pour(f, ([[ax + nx * (p + shift * aw), ay + ny * p], [bx + nx * (q + shift * bw), by + ny * q], [bx - nx * (q - shift * bw), by - ny * q], [ax - nx * (p - shift * aw), ay - ny * p]] as Dot[]).map(([x, y]) => [across(x), y]), colour);
    }
  };
  // How far back it is drawn, which is out of sight, and where the posts are.
  const end = -0.75, posts = [NOSE - 0.12, 4.02, 2.66, 1.3, -0.28];
  // Words where a place is, never the wrong way round.
  const words = (text: string, spot: Spot, colour: Rgb, scale = 1) => {
    const [u, v, d] = seen(spot);
    drawText(f, FONT_TEXT, text, Math.round(across(WIDTH / 2 + (u * lens.focal) / d) - textWidth(FONT_TEXT, text, scale) / 2), Math.round(HEIGHT / 2 + (v * lens.focal) / d) - 3 * scale, colour, { scale });
  };

  // The floor. Then the front: the windscreen, with the dashboard under it.
  flat(paints.frame, end, NOSE, -WALL, WALL, 0.34);
  wall(paints.dash, NOSE, -WALL, WALL, 0.3, 1.16);
  wall(paints.ledge, NOSE, -WALL, WALL, 1.12, 1.18);
  wall(paints.frame, NOSE, -WALL, WALL, 2.2, CEILING);
  wall(paints.frame, NOSE, 1.06, WALL, 0.3, CEILING);
  wall(paints.frame, NOSE, -0.03, 0.03, 1.16, 2.24);

  // The side, from the front backwards: posts between the windows, dark rubber round the
  // glass, a ledge to lean on, and the wall down to the floor.
  // On the right the door is at the front, and that is glass nearly down to the floor.
  const last = left ? NOSE : posts[1];
  side(paints.wall, end, last, 0.3, SILL);
  side(paints.frame, end, NOSE, 0.3, left ? 0.62 : 0.5);
  side(paints.frame, end, last, SILL - 0.03, SILL + 0.03);
  if (!left) for (const x of [posts[1] + 0.05, 4.66, posts[0]]) side(paints.frame, x - 0.05, x + 0.05, 0.3, HEAD);
  side(paints.frame, end, NOSE, HEAD - 0.03, CEILING);
  for (const x of posts) {
    side(paints.frame, x - 0.12, x + 0.12, SILL, HEAD);
    side(paints.wall, x - 0.075, x + 0.075, SILL, HEAD, WALL - 0.01);
    side(paints.ledge, x + 0.02, x + 0.075, SILL, HEAD, WALL - 0.012);
  }
  flat(paints.ledge, end, last, WALL - 0.1, WALL, SILL - 0.02);
  // The corners of the glass are round.
  for (let i = 1; i < posts.length; i++) for (const [x, dir] of [[posts[i] + 0.11, 1], [posts[i - 1] - 0.11, -1]] as const)
    for (const [y, up] of [[SILL + 0.02, 1], [HEAD - 0.02, -1]] as const) shape(paints.frame, [x, y, WALL], [x + 0.1 * dir, y, WALL], [x, y + 0.1 * up, WALL]);

  // The ceiling with its lamps, and the slope down to the windows with what is advertised.
  flat(paints.ceiling, end, NOSE, -WALL, COVE, CEILING);
  flat(paints.lamp, end, NOSE - 0.3, 0.5, 0.64, CEILING - 0.005);
  for (const [x, wide] of [[1.3, 0.03], [2.66, 0.09]]) flat(paints.cove, x, x + wide, -WALL, COVE, CEILING - 0.006);
  shape(paints.cove, [end, CEILING, COVE], [NOSE, CEILING, COVE], [NOSE, HEAD, WALL], [end, HEAD, WALL]);
  for (const [i, colour] of [P.red, P.leaf, P.sky, P.amber, P.lilac].entries()) {
    const x = 0.85 + i * 0.95, on = (u: number, t: number): Spot => [x + u, CEILING - 0.05 - t * 0.22, COVE + 0.03 + t * 0.17];
    shape(night ? P.slate : P.white, on(0, 0), on(0.7, 0), on(0.7, 1), on(0, 1));
    shape(colour, on(0.05, 0.12), on(0.65, 0.12), on(0.65, 0.88), on(0.05, 0.88));
    if (i > 2) continue;
    shape(P.cream, on(0.12, 0.25), on(0.3, 0.25), on(0.3, 0.75), on(0.12, 0.75));
    for (const t of [0.3, 0.56]) shape(P.ink, on(0.37, t), on(0.58, t), on(0.58, t + 0.12), on(0.37, t + 0.12));
  }
  // The lit sign over the windscreen: somebody has rung the bell.
  wall(P.ink, NOSE - 0.5, 0.1, 0.68, 2.3, 2.58);
  words('STOP', [NOSE - 0.5, 2.44, 0.39], P.red);
  // From the left one sees the driver, over the wall behind them.
  if (left) {
    person(4.9, { z: 0.72, tall: 0.12, hair: P.grey, coat: P.navy, hat: P.blue });
    wall(paints.wall, 4.5, 0.3, WALL, 0.3, 1.42);
    wall(paints.ledge, 4.5, 0.3, WALL, 1.38, 1.42);
  }

  // The rows ahead, the furthest first, each with whoever sits in it.
  const riders: Record<number, Rider[]> = { 4: [heads[0]], 3: [heads[1], heads[2]], 2: [heads[3]] };
  for (let row = 5; row > 0; row--) {
    const x = 0.02 + row * 0.8;
    for (const head of riders[row] ?? []) person(x + 0.16, head);
    for (const z of [0.5, 0.98]) seat(x, z);
    if (row === 2) {
      tube([x + 0.02, 0.4, 0.2], [x + 0.02, CEILING, 0.2], 0.018);
      button([x - 0.02, 1.52, 0.2]);
    }
  }
  tube([0.55, 2.16, 0.2], [NOSE - 0.6, 2.16, 0.2], 0.017);

  // A back seen from behind: its shell, the plush that shows round it, and a handle.
  function seat(x: number, z: number) {
    const w = 0.215, low = 0.6, high = 1.47, cut = 0.07;
    const shell = (r: number, top: number): Spot[] => [[x, top, z - r + cut], [x, top, z + r - cut], [x, top - cut, z + r], [x, low, z + r], [x, low, z - r], [x, top - cut, z - r]];
    shape(P.ink, ...shell(w + 0.014, high + 0.014));
    shape(paints.plush, ...shell(w, high));
    shape(paints.seat, ...shell(w - 0.03, high - 0.045));
    shape(paints.back, [x, high - 0.32, z - w + 0.03], [x, high - 0.32, z + w - 0.03], [x, low, z + w - 0.03], [x, low, z - w + 0.03]);
    for (let i = 0; i < 9; i++) {
      const u = z - 0.13 + (i % 3) * 0.13 + (i % 6 > 2 ? 0.05 : 0), y = high - 0.1 - Math.floor(i / 3) * 0.07;
      shape(i & 1 ? P.amber : paints.plush, [x, y, u - 0.016], [x, y, u + 0.016], [x, y - 0.026, u + 0.016], [x, y - 0.026, u - 0.016]);
    }
    for (const [r, colour] of [[0.026, P.ink], [0.014, paints.pole]] as const)
      shape(colour, [x - 0.02, high + 0.02 + r, z - 0.12 - r], [x - 0.02, high + 0.02 + r, z + 0.12 + r], [x - 0.02, high + 0.02 - r, z + 0.12 + r], [x - 0.02, high + 0.02 - r, z - 0.12 - r]);
  }
  // Somebody from behind, as far as they show over the back of their seat.
  function person(x: number, { z, hair, coat, hat, tall }: Rider) {
    const y = 1.53 + tall, round = (r: number, low: number, high: number, k: number): Spot[] =>
      [[x, high, z - r * k], [x, high, z + r * k], [x, high - r * 0.45, z + r], [x, low + r * 0.3, z + r], [x, low, z + r * k], [x, low, z - r * k], [x, low + r * 0.3, z - r], [x, high - r * 0.45, z - r]];
    shape(P.ink, [x, y - 0.03, z - 0.14], [x, y - 0.03, z + 0.14], [x, y - 0.15, z + 0.245], [x, 0.9, z + 0.245], [x, 0.9, z - 0.245], [x, y - 0.15, z - 0.245]);
    shape(coat, [x, y - 0.045, z - 0.13], [x, y - 0.045, z + 0.13], [x, y - 0.155, z + 0.23], [x, 0.9, z + 0.23], [x, 0.9, z - 0.23], [x, y - 0.155, z - 0.23]);
    shape(P.tan, [x, y + 0.05, z - 0.05], [x, y + 0.05, z + 0.05], [x, y - 0.05, z + 0.05], [x, y - 0.05, z - 0.05]);
    shape(P.ink, ...round(0.119, y - 0.01, y + 0.262, 0.6));
    shape(P.skin, ...round(0.105, y + 0.005, y + 0.24, 0.6));
    shape(hair, ...round(0.105, y + 0.05, y + 0.248, 0.6));
    if (!hat) return;
    shape(hat, ...round(0.112, y + 0.13, y + 0.262, 0.62));
    shape(P.white, [x, y + 0.155, z - 0.112], [x, y + 0.155, z + 0.112], [x, y + 0.115, z + 0.112], [x, y + 0.115, z - 0.112]);
  }
  // What one presses to get off.
  function button([x, y, z]: Spot) {
    const box = (r: number, h: number, colour: Rgb) => shape(colour, [x, y + h, z - r], [x, y + h, z + r], [x, y - h, z + r], [x, y - h, z - r]);
    box(0.06, 0.085, P.ink);
    box(0.05, 0.073, P.red);
    box(0.026, 0.03, P.white);
  }
}
// Who else is on the bus.
type Rider = { z: number; tall: number; hair: Rgb; coat: Rgb; hat?: Rgb };
const heads: readonly Rider[] = [
  { z: 0.98, tall: 0.02, hair: P.bark, coat: P.forest },
  { z: 0.5, tall: 0.05, hair: P.ink, coat: P.wine },
  { z: 0.98, tall: -0.02, hair: P.amber, coat: P.azure },
  { z: 0.98, tall: 0.04, hair: P.wood, coat: P.slate, hat: P.red },
];

// Drawn once for a light and a side, and then copied: the instruments are painted again
// every second, and there is a lot of it.
let kept: { night: boolean; left: boolean; frame: Frame } | undefined;
export function drawCabin(f: Frame, night: boolean, left: boolean) {
  if (kept?.night !== night || kept.left !== left) {
    const frame = createFrame(WIDTH, HEIGHT);
    cabin(frame, night, left);
    kept = { night, left, frame };
  }
  const from = new Uint32Array(kept.frame.data.buffer), to = new Uint32Array(f.data.buffer);
  for (let i = 0; i < from.length; i++) if (from[i]) to[i] = from[i];
}
