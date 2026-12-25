// The platform of Vangede between its two tracks, as wide as they leave room for: slabs with
// a white line and a strip to feel with a stick along the edges, a roof over the end at the
// stairs, benches, lamps, the names of the station, the frame of the screen that says when
// the next trains go, the stairs and the lift. Where it all stands is in
// lib/street/trains/places.ts, for people walk between it.
import { Model, solid, texture, type Point } from '@/lib/street/render';
import { CAGE, benches, BENCH, bins, boards, checks, flights, HALL, lamps, posts, ROOF, screenAt, stairAt } from '@/lib/street/trains/places';
import { DECK, edgeAt, FLOOR, halfAt, LIFT, PLATFORM, railAt, spotAt, STAIRS, TUNNEL } from '@/lib/street/town/rail';
import { dark, letters, metal, paving, PI, white } from '../materials';
import { beside, sea, STONES, underLamps, type Here, type Work } from './railway';
import { steps } from './tunnel';

const SLAB = 0xa9a59b, LIT = 0x18e8468, WOOD = 0x9a6a42, BLUE = 0x23408c, FRAME = 0x3f434b;
const EDGE = 0.96;
// From the edge inwards: a pale stone, the white line, and the rows of studs.
const border = texture(EDGE, (x, y) => (y < 34 ? 17 : y < 40 ? 11 : y < 62 ? 30 : y < 70 ? 12 : (x % 16 < 9 && y % 15 < 9 ? 21 : 14)));
border.coarse = texture(EDGE, (_, y) => (y < 36 ? 17 : y < 64 ? 28 : 15)).pixels;

// Something that stands on the platform, the way the line runs there.
const place = { x: 0, y: 0, z: 0, angle: 0 };
function on(deep: Model, d: number, off = 0, up: number = DECK) {
  spotAt(d, off, place);
  return deep.at(place.x, place.y + up, place.z, place.angle);
}
// What hangs there by day and shines by night, or is only a pale tube.
const bulb = (night: boolean) => (night ? 0x1fff0c4 : 0xf1efe2);

function deck(m: Model, here: Here, night: boolean) {
  const colour = night ? LIT : SLAB, count = 17, long = (PLATFORM.to - PLATFORM.from) / count;
  const piece = (from: number, to: number, sides: readonly (readonly [number, number, number, number])[]) => {
    const [x, , z] = beside((from + to) / 2, 0, 0);
    if (!here(x, z)) return;
    for (const [a0, b0, a1, b1] of sides) m.face([beside(from, a0, DECK), beside(to, b0, DECK), beside(to, b1, DECK), beside(from, a1, DECK)], colour, paving);
    for (const side of [-1, 1]) {
      const a = side * edgeAt(from), b = side * edgeAt(to);
      m.face([beside(from, a, DECK), beside(to, b, DECK), beside(to, b - side * EDGE, DECK), beside(from, a - side * EDGE, DECK)], colour, border);
      m.face([beside(from, a, DECK), beside(to, b, DECK), beside(to, b, -STONES), beside(from, a, -STONES)], 0x8d8980, solid, side > 0 ? 0.62 : 0.7);
    }
  };
  for (let i = 0; i < count; i++) {
    const from = PLATFORM.from + i * long, to = from + long, a = edgeAt(from) - EDGE, b = edgeAt(to) - EDGE;
    piece(from, to, [[-a, -b, a, b]]);
  }
  // On beside the stairs, to the lift.
  const left = STAIRS.off - STAIRS.half, right = STAIRS.off + STAIRS.half, middle = (PLATFORM.to + TUNNEL.from) / 2;
  for (const [from, to] of [[PLATFORM.to, middle], [middle, TUNNEL.from]]) {
    const a = edgeAt(from) - EDGE, b = edgeAt(to) - EDGE;
    piece(from, to, [[-a, -b, Math.max(-a, left), Math.max(-b, left)], [right, right, a, b]]);
  }
  const end = PLATFORM.from, half = edgeAt(end), [x, , z] = beside(end + 1, 0, 0);
  if (!here(x, z)) return;
  m.face([beside(end, -half, DECK), beside(end, half, DECK), beside(end, half, -STONES), beside(end, -half, -STONES)], 0x8d8980, solid, 0.8);
  // Nobody walks on from there.
  for (const up of [0.5, 1.05]) m.wire(beside(end + 0.2, -half + 0.1, DECK + up), beside(end + 0.2, half - 0.1, DECK + up), metal);
  for (const off of [-half + 0.1, 0, half - 0.1]) m.wire(beside(end + 0.2, off, DECK), beside(end + 0.2, off, DECK + 1.05), metal);
}

function name(p: Model, night: boolean, wide = 2.6) {
  for (const turned of [0, PI]) {
    const f = p.at(0, 0, 0, turned);
    f.wall(-wide / 2, 0, 0.04, wide, 0.46, night ? 0x12c4c9c : BLUE);
    f.wall(-wide / 2 + 0.18, 0.1, 0.06, wide - 0.36, 0.27, night ? 0x1f4efdc : white, letters('VANGEDE'), true);
  }
}

function roof(m: Model, here: Here, night: boolean) {
  const bays = posts.length, long = (ROOF.to - ROOF.from) / bays, top = DECK + ROOF.high;
  for (let i = 0; i < bays; i++) {
    const from = ROOF.from + i * long, to = from + long, [x, , z] = beside(from + long / 2, 0, 0);
    if (!here(x, z)) continue;
    const a = edgeAt(from) - 0.5, b = edgeAt(to) - 0.5, mid = 0.35;
    for (const side of [-1, 1]) {
      // It falls towards its middle, where the rain runs down the posts.
      m.face([beside(from, 0, top), beside(to, 0, top), beside(to, side * b, top + mid), beside(from, side * a, top + mid)], 0x55595f, solid, side > 0 ? 0.96 : 1.02);
      m.face([beside(from, side * a, top + mid), beside(to, side * b, top + mid), beside(to, side * b, top + mid - 0.24), beside(from, side * a, top + mid - 0.24)], 0x2e3138);
      m.face([beside(from, 0, top - 0.12), beside(to, 0, top - 0.12), beside(to, side * b, top + mid - 0.22), beside(from, side * a, top + mid - 0.22)], night ? 0x18f8468 : 0xc9c4b6, solid, night ? 1 : 0.72);
      const u = side * (a + b) / 4, at = from + long / 2;
      m.face([beside(at - 1.1, u - 0.1, top + 0.02), beside(at + 1.1, u - 0.1, top + 0.02), beside(at + 1.1, u + 0.1, top + 0.02), beside(at - 1.1, u + 0.1, top + 0.02)], bulb(night));
    }
    on(m, posts[i]).box(-0.11, 0, -0.11, 0.22, ROOF.high - 0.1, 0.22, FRAME);
  }
}

function things(m: Model, here: Here, night: boolean) {
  const each = (d: number, make: (p: Model) => void) => {
    const p = on(m, d);
    if (here(p.x, p.z)) make(p);
  };
  for (const d of benches) each(d, (p) => {
    for (const side of [-1, 1]) {
      p.box(-BENCH + 0.05, 0.4, side > 0 ? 0.14 : -0.6, 2 * BENCH - 0.1, 0.06, 0.46, WOOD);
      for (const x of [-0.85, 0.85]) p.wire([x, 0, side * 0.4], [x, 0.42, side * 0.4], metal);
    }
    p.box(-BENCH + 0.05, 0.52, -0.05, 2 * BENCH - 0.1, 0.4, 0.1, WOOD);
  });
  for (const d of bins) each(d, (p) => {
    p.box(-0.2, 0.12, -0.2, 0.4, 0.78, 0.4, 0x3f6b52);
    p.box(-0.23, 0.9, -0.23, 0.46, 0.05, 0.46, dark);
  });
  for (const d of lamps) each(d, (p) => {
    p.box(-0.07, 0, -0.07, 0.14, 4.1, 0.14, metal);
    for (const side of [-1, 1]) {
      p.box(-0.16, 4.1, side > 0 ? 0 : -1.25, 0.32, 0.1, 1.25, 0x6f747c);
      p.floor(-0.13, 4.085, side > 0 ? 0.35 : -1.2, 0.26, 0.85, bulb(night));
    }
  });
  for (const d of boards) each(d, (p) => {
    const high = d > ROOF.from ? ROOF.high - 0.85 : 2.4, f = p.at(0, high, 0, PI / 2);
    name(f, night);
    if (d > ROOF.from) for (const x of [-1.1, 1.1]) f.wire([x, 0.46, 0], [x, 0.85, 0], metal);
    else for (const x of [-1.2, 1.2]) p.box(-0.04, 0, x - 0.04, 0.08, high + 0.3, 0.08, metal);
  });
  // The screen: which way each of its two rows is for. The minutes are lib/street/model/trains.ts.
  each(screenAt, (p) => {
    const s = p.at(0, SCREEN.up, 0, PI / 2);
    s.box(-SCREEN.wide / 2, 0, -SCREEN.deep / 2, SCREEN.wide, SCREEN.high, SCREEN.deep, 0x16181d);
    for (const x of [-1, 1]) s.wire([x, SCREEN.high, 0], [x, SCREEN.high + 0.35, 0], metal);
    for (const turned of [0, PI]) {
      const f = s.at(0, 0, 0, turned);
      for (const [row, text] of ['FARUM', 'HØJE TAASTRUP'].entries()) {
        const y = SCREEN.rows[row], wide = 0.115 * text.length;
        f.face(Array.from({ length: 8 }, (_, i): Point => [-SCREEN.wide / 2 + 0.24 + 0.14 * Math.cos((i * -PI) / 4), y + 0.12 + 0.14 * Math.sin((i * -PI) / 4), SCREEN.deep / 2 + 0.012]), 0x15fb24a);
        f.wall(-SCREEN.wide / 2 + 0.18, y + 0.03, SCREEN.deep / 2 + 0.02, 0.12, 0.18, 0x1ffffff, letters('B'), true);
        f.wall(-SCREEN.wide / 2 + 0.5, y, SCREEN.deep / 2 + 0.012, wide, 0.24, 0x1f4efdc, letters(text), true);
      }
    }
  });
  for (const { d, off } of checks) {
    const p = on(m, d, off);
    if (!here(p.x, p.z)) continue;
    p.box(-0.1, 0, -0.14, 0.2, 1.35, 0.28, 0x2b5fae);
    p.at(0, 0, 0, PI / 2).wall(-0.1, 1, 0.112, 0.2, 0.2, 0x17fd2f0);
  }
}
export const SCREEN = { up: 2.35, wide: 2.9, high: 0.78, deep: 0.16, rows: [0.44, 0.09] } as const;

function stairs(m: Model, night: boolean) {
  const { off, half, from, to } = STAIRS, side = half + 0.08, colour = night ? LIT : 0xb9b4aa;
  for (const { from: d, to: end, low, high } of flights) {
    const a = beside(d, off, 0), b = beside(end, off, 0);
    steps(m.at(a[0], 0, a[2], Math.atan2(b[2] - a[2], b[0] - a[0])), Math.hypot(b[0] - a[0], b[2] - a[2]), low, high, half, colour);
  }
  const at = (d: number, u: number, y: number): Point => {
    const p = beside(d, u, 0);
    return [p[0], y, p[2]];
  };
  const [a, b] = [flights[0].to, flights[1].from], landing = stairAt(a);
  m.face([at(a, off - half, landing), at(b, off - half, landing), at(b, off + half, landing), at(a, off + half, landing)], colour);
  const base = railAt(from) + DECK, wall = 1.02;
  for (const u of [off - side, off + side]) {
    for (const [d0, d1] of [[from, a], [a, b], [b, to - 0.2]])
      m.face([at(d0, u, stairAt(d0) + wall), at(d1, u, stairAt(d1) + wall), at(d1, u, base), at(d0, u, base)], 0x8f9299, solid, u < off ? 0.95 : 0.85);
    // A rail to hold on to, and the posts of the roof over the steps.
    for (const d of [from + 0.1, (a + b) / 2, to - 0.5]) m.wire(at(d, u, stairAt(d) + wall), at(d, u, stairAt(d) + 3.5), FRAME);
  }
  const top = (d: number) => stairAt(d) + 3.5, wide = side + 0.35;
  for (const [d0, d1] of [[ROOF.to - 0.6, a], [a, b], [b, to - 0.25]]) {
    m.face([at(d0, off - wide, top(d0)), at(d1, off - wide, top(d1)), at(d1, off + wide, top(d1)), at(d0, off + wide, top(d0))], 0x55595f);
    m.face([at(d0, off - wide, top(d0) - 0.12), at(d1, off - wide, top(d1) - 0.12), at(d1, off + wide, top(d1) - 0.12), at(d0, off + wide, top(d0) - 0.12)], night ? 0x18f8468 : 0xc9c4b6, solid, night ? 1 : 0.72);
    for (const u of [off - wide, off + wide]) m.face([at(d0, u, top(d0)), at(d1, u, top(d1)), at(d1, u, top(d1) - 0.16), at(d0, u, top(d0) - 0.16)], 0x2e3138);
  }
  // Which way it is to the trains, over the foot of the steps.
  const sign = on(m, from + 0.05, off, DECK + 2.75).at(0, 0, 0, PI / 2);
  sign.box(-1.5, 0, -0.05, 3, 0.42, 0.1, night ? 0x12c4c9c : BLUE);
  sign.wall(-0.75, 0.09, 0.07, 1.5, 0.25, night ? 0x1f4efdc : white, letters('UDGANG'), true);
}

// The cage of the lift, in the wall beside the stairs. Its doors move: they are with the trains.
function cage(m: Model, night: boolean) {
  const { off, half } = LIFT, d = TUNNEL.from, back = d + CAGE.deep, top = DECK + CAGE.high, light = night ? 0x1d9d3bd : 0xd9d3bd;
  const wall = (d0: number, u0: number, d1: number, u1: number, shade: number) => m.face([beside(d0, u0, top), beside(d1, u1, top), beside(d1, u1, DECK), beside(d0, u0, DECK)], light, solid, shade);
  wall(back, off - half, back, off + half, 0.85);
  wall(d, off - half, back, off - half, 0.7);
  wall(d, off + half, back, off + half, 0.78);
  for (const [y, shade] of [[DECK + 0.005, 0.5], [top, 1]]) m.face([beside(d, off - half, y), beside(back, off - half, y), beside(back, off + half, y), beside(d, off + half, y)], light, solid, shade);
}

// The hall at the top of the stairs: what one sees of it from below, and a corner on either
// side that one does not.
function hall(m: Model, night: boolean) {
  const { deep, wide, high } = HALL, d = TUNNEL.from + 0.12, back = d + deep, [a, b] = [STAIRS.off - STAIRS.half - wide, STAIRS.off + STAIRS.half + wide], light = night ? 0x1c9b48e : 0xb9ab92;
  const at = (at: number, u: number, y: number): Point => {
    const p = beside(at, u, 0);
    return [p[0], FLOOR + y, p[2]];
  };
  m.face([at(d - 0.2, a, 0.01), at(back, a, 0.01), at(back, b, 0.01), at(d - 0.2, b, 0.01)], night ? 0x18a7f70 : 0x8a7f70);
  m.face([at(d, a, high), at(back, a, high), at(back, b, high), at(d, b, high)], light, solid, 0.7);
  m.face([at(back, a, high), at(back, b, high), at(back, b, 0), at(back, a, 0)], light, solid, 0.8);
  for (const u of [a, b]) m.face([at(d, u, high), at(back, u, high), at(back, u, 0), at(d, u, 0)], light, solid, 0.6);
  // A shop window at the back of it.
  m.face([at(back - 0.03, STAIRS.off - 1.6, 2.2), at(back - 0.03, STAIRS.off + 1.6, 2.2), at(back - 0.03, STAIRS.off + 1.6, 0.7), at(back - 0.03, STAIRS.off - 1.6, 0.7)], night ? 0x1f6d68c : 0x8fa3ad);
}

// In pieces that are built one after the other, so that none of them holds up a picture.
const [x, , z] = beside((STAIRS.from + STAIRS.to) / 2, 0, 0);
const inside = (draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(x, z)) underLamps(sea(m), night, () => draw(sea(m), night));
};
export const platform: readonly Work[] = [
  (m, here, night) => deck(sea(m), here, night),
  (m, here, night) => roof(sea(m), here, night),
  (m, here, night) => underLamps(sea(m), night, () => things(sea(m), here, night)),
  inside(stairs), inside(cage), inside(hall),
  (m, here) => signals(sea(m), here),
];

// At either end of the platform a signal for who goes on from there, on the side of its
// track that is away from the other. What it shows is lib/street/model/trains.ts.
export const signalAt = [{ d: 1013.5, side: 1 }, { d: 829, side: -1 }] as const;
function signals(m: Model, here: Here) {
  for (const { d, side } of signalAt) {
    const p = on(m, d, side * (halfAt(d) + 2.45), -STONES);
    if (!here(p.x, p.z)) continue;
    p.box(-0.06, 0, -0.06, 0.12, 3.1, 0.12, metal);
    p.box(-0.12, 3, -0.24, 0.24, 1.05, 0.48, 0x15161a);
  }
}
