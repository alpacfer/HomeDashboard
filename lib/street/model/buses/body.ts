// The body of a bus, twelve metres long, in two generations: an older one with corners,
// a grille behind and what cools it on the roof, and a newer one that runs on
// electricity, all smooth. The line it runs on says which colours it wears.

import { Model, solid, type Point } from '@/lib/street/render';
import { ENTRY, EXIT } from '@/lib/street/platform';
import { PI, dark, glass, gold, lamp, letters, metal, reflection, white } from '../materials';
import { BLINK, REAR, REVERSE, glint, panel, plastic, screen, shaded, steel, tyre } from '../cars/panel';
import { wheel } from '../cars/wheels';

export type Livery = { line: string; modern: boolean };
// Its axles and tyres. The one at the back is a little behind the point it turns about in
// lib/street/chassis/makes.ts, because people come out of the doors just ahead of it.
export const WHEELS = { rear: -3.02, front: 3.15, radius: 0.46, track: 1.06 };
export const FLOOR = 0.3;
const NOSE = 6, HALF = 1.29, SILL = 1.16, HEAD = 2.56, ARCH = WHEELS.radius + 0.07, TOP = WHEELS.radius * 2 + 0.08;
// How far the corners of its ends are cut off, and how far the windscreen leans back.
const cut = (modern: boolean) => (modern ? 0.24 : 0.09), rake = (modern: boolean) => (modern ? 0.26 : 0.07);
const blue = 0x2674bc;

export function busBody(m: Model, { line, modern }: Livery, near: boolean) {
  const eaves = modern ? 2.94 : 3.02, corner = cut(modern), end = NOSE - corner, skirt = modern ? 0x4a4a54 : metal;
  const ends = line === '150S' ? blue : gold, bend = 4.66;
  const side = (hand: number, a: number, b: number, low: number, high: number, colour: number, out = 0, gain = 1) =>
    panel(m, [[a, high, hand * (HALF + out)], [b, high, hand * (HALF + out)], [b, low, hand * (HALF + out)], [a, low, hand * (HALF + out)]], colour, gain);
  // A stretch of the side in the colours of its line, which change towards the ends.
  const coat = (hand: number, a: number, b: number, low: number, high: number, gain = 1) => {
    const cuts = ends === gold ? [a, b] : [a, ...[-bend, bend].filter((x) => x > a && x < b), b];
    for (let i = 1; i < cuts.length; i++) side(hand, cuts[i - 1], cuts[i], low, high, Math.abs(cuts[i - 1] + cuts[i]) / 2 > bend ? ends : gold, 0, gain);
  };
  for (const hand of [-1, 1]) {
    coat(hand, -end, end, near ? TOP : FLOOR, SILL, 0.97);
    if (near) {
      const { rear, front } = WHEELS;
      for (const [a, b] of [[-end, rear - ARCH], [rear + ARCH, front - ARCH], [front + ARCH, end]]) {
        coat(hand, a, b, FLOOR, TOP, 0.95);
        side(hand, a, b, FLOOR - 0.03, FLOOR + 0.13, skirt, 0.01);
      }
      // The corners of the arches.
      for (const axle of [rear, front]) for (const u of [-1, 1]) {
        const x = axle + u * ARCH, z = hand * HALF;
        m.face([[x, TOP, z], [x - u * 0.16, TOP, z], [x, TOP - 0.2, z]], ends !== gold && Math.abs(x) > bend ? ends : gold, solid, 0.9);
      }
    } else side(hand, -end, end, FLOOR - 0.03, FLOOR + 0.13, skirt, 0.01);
    coat(hand, -end, end, HEAD, eaves, 1.04);
    // A band of dark glass from end to end, or posts in the paint between the windows.
    if (modern) side(hand, -end, end, SILL, HEAD, dark);
    else coat(hand, -end, end, SILL, HEAD);
    windowsOf(m, hand, modern, near, end);
    // Its number, large, over the windows.
    const p = m.at(0, 0, hand * (HALF + 0.03), hand > 0 ? 0 : PI);
    p.wall(0.13, 2, 0, 2.6, 0.84, dark);
    p.wall(0.29, 2.09, 0.012, 2.28, 0.65, lamp, letters(line), true);
    if (modern && near) p.wall(hand > 0 ? -4.5 : 2.7, 2.62, -0.01, 1.8, 0.26, 0x1f7a4e, letters('ELBUS'), true);
  }
  roof(m, modern, eaves, end, ends, near);
  front(m, modern, eaves, line, ends, near);
  back(m, modern, eaves, line, ends, near);
  doorways(m, near);
  if (near) {
    // The dark above and behind the wheels.
    for (const z of [-0.72, 0.72]) m.wall(-5.6, FLOOR, z, 11.2, 0.8, plastic);
  }
}
// What of it hangs below that, as seen from afar. Near by its wheels turn.
export function busWheels(m: Model) {
  for (const x of [WHEELS.rear, WHEELS.front]) for (const hand of [-1, 1]) wheel(m, x, hand * (HALF - 0.02), WHEELS.radius, 0, false);
}

function windowsOf(m: Model, hand: number, modern: boolean, near: boolean, end: number) {
  const z = hand * (HALF + 0.012), low = SILL + 0.12, high = HEAD - 0.08;
  const pane = (a: number, b: number) => m.at(0, 0, z, hand > 0 ? 0 : PI).wall(hand > 0 ? a : -b, low, 0, b - a, high - low, glass, reflection);
  if (!near) return pane(-end + 0.2, end - 0.2);
  // The old one has a window for every two rows, the new one a band of glass.
  const count = modern ? 5 : 8, gap = modern ? 0.035 : 0.16, wide = (2 * end - 0.3) / count;
  for (let i = 0; i < count; i++) {
    const a = 0.15 - end + i * wide + gap / 2, b = a + wide - gap;
    pane(a, b);
    // One that opens at the top, and the sky in every other.
    if (!modern && i % 2) m.wire([a, high - 0.32, z + hand * 0.012], [b, high - 0.32, z + hand * 0.012], steel);
    if (i % 2 === 0) m.face([[a + 0.5, high, z + hand * 0.01], [a + 0.74, high, z + hand * 0.01], [a + 0.34, low, z + hand * 0.01], [a + 0.1, low, z + hand * 0.01]], shaded(glint, 0.72));
  }
}

function roof(m: Model, modern: boolean, y: number, end: number, ends: number, near: boolean) {
  const edge = HALF - 0.1, high = y + 0.06;
  for (const hand of [-1, 1]) panel(m, [[-end, y, hand * HALF], [end, y, hand * HALF], [end, high, hand * edge], [-end, high, hand * edge]], gold);
  m.face([[-end, high, -edge], [end, high, -edge], [end, high, edge], [-end, high, edge]], 0xd8d0b8);
  if (modern) {
    // One long hood over the batteries, falling away at both ends.
    const top = y + 0.28, [a, b, c, d] = [-5.3, -4.5, 3.6, 4.9];
    for (const [p, q, u, v] of [[a, high, b, top], [b, top, c, top], [c, top, d, high]])
      panel(m, [[p, q, -1], [u, v, -1], [u, v, 1], [p, q, 1]], white);
    for (const hand of [-1, 1]) m.face([[a, high, hand], [b, top, hand], [c, top, hand], [d, high, hand]], white, solid, 0.86);
    return;
  }
  // What cools the passengers, and what lets out the heat.
  m.box(-0.4, high, -0.86, 2.3, 0.24, 1.72, 0xd2cdc0);
  if (!near) return;
  m.box(-4.9, high, -0.62, 1.2, 0.14, 1.24, 0xb0a99b);
  for (const x of [-2.4, 3.4]) m.box(x, high, -0.4, 0.8, 0.07, 0.8, steel);
  for (const x of [0.1, 0.8, 1.5]) m.wire([x, high + 0.25, -0.7], [x, high + 0.25, 0.7], steel);
}

// A piece of an end: across the middle and round both corners. `dir` is 1 at the front.
function face(m: Model, modern: boolean, dir: number, low: number, high: number, colour: number, out = 0, gain = 1, narrow = 0) {
  const corner = cut(modern), at = (y: number) => dir * (NOSE - lean(modern, dir, y) + out), z = HALF - corner - narrow;
  panel(m, [[at(high), high, -z], [at(high), high, z], [at(low), low, z], [at(low), low, -z]], colour, gain);
  if (narrow) return;
  for (const hand of [-1, 1])
    panel(m, [[at(high), high, hand * z], [dir * (NOSE - corner), high, hand * (HALF + out / 2)], [dir * (NOSE - corner), low, hand * (HALF + out / 2)], [at(low), low, hand * z]], colour, gain * 0.94);
}
// How far back it is at some height: upright up to the window, and then leaning.
const lean = (modern: boolean, dir: number, y: number) => Math.max(0, y - SILL) / 1.9 * (dir > 0 ? rake(modern) : 0.05);
// From the top of an end up to the edge of the roof, and round both corners.
function brow(m: Model, modern: boolean, dir: number, x: number, eaves: number, colour: number) {
  const corner = dir * (NOSE - cut(modern)), z = HALF - cut(modern), top = eaves + 0.06;
  panel(m, [[dir * x, eaves, -z], [dir * x, eaves, z], [corner, top, HALF - 0.1], [corner, top, 0.1 - HALF]], colour);
  for (const hand of [-1, 1]) panel(m, [[dir * x, eaves, hand * z], [corner, eaves, hand * HALF], [corner, top, hand * (HALF - 0.1)]], colour);
}
const sign = (m: Model, dir: number, x: number, line: string, y: number, wide: number, tall: number) => {
  const p = m.at(x, 0, 0, -dir * PI / 2);
  p.wall(-wide / 2, y, 0, wide, tall, lamp, letters(line), true);
};

function front(m: Model, modern: boolean, eaves: number, line: string, ends: number, near: boolean) {
  const low = SILL - 0.14;
  face(m, modern, 1, FLOOR, low, ends);
  face(m, modern, 1, low, eaves, dark);
  face(m, modern, 1, low + 0.08, 2.36, screen, 0.012, 1, near ? 0.03 : 0.02);
  const x = NOSE - lean(modern, 1, 2.7);
  brow(m, modern, 1, NOSE - lean(modern, 1, eaves), eaves, ends);
  sign(m, 1, x + 0.03, line, 2.45, 1.8, 0.44);
  const lights = modern ? [0.74, 0.86, 0.5] : [0.56, 0.78, 0.34];
  for (const hand of [-1, 1]) {
    const a = hand * (HALF - cut(modern) - lights[2]), b = hand * (HALF - cut(modern) + 0.01), u = NOSE + 0.014;
    m.face([[u, lights[1], a], [u, lights[1], b], [u, lights[0], b], [u, lights[0], a]], lamp);
    if (!near) continue;
    if (!modern) m.face([[u, 0.75, a - hand * 0.24], [u, 0.75, a - hand * 0.06], [u, 0.6, a - hand * 0.06], [u, 0.6, a - hand * 0.24]], 0xe3ddc9);
    // Mirrors on arms ahead of the corners, like the ears of a hare.
    const reach = hand * (HALF + 0.12), y = modern ? 1.66 : 1.9;
    m.box(NOSE + 0.04, y, reach - 0.1, 0.1, 0.44, 0.2, plastic);
    m.wire([NOSE - 0.14, 2.62, hand * (HALF - 0.1)], [NOSE + 0.09, y + 0.44, reach], plastic);
    m.wire([NOSE + 0.03, 1.18, hand * 0.1], [NOSE - lean(modern, 1, 1.34) + 0.04, 1.34, hand * 0.9], tyre);
  }
  if (!near) return;
  m.box(NOSE - 0.1, FLOOR - 0.02, cut(modern) - HALF, 0.12, 0.17, 2 * (HALF - cut(modern)), modern ? 0x4a4a54 : plastic);
  m.face([[NOSE + 0.03, 0.46, -0.24], [NOSE + 0.03, 0.46, 0.24], [NOSE + 0.03, 0.35, 0.24], [NOSE + 0.03, 0.35, -0.24]], white);
  if (modern) m.face([[NOSE + 0.013, 0.7, -0.46], [NOSE + 0.013, 0.7, 0.46], [NOSE + 0.013, 0.52, 0.4], [NOSE + 0.013, 0.52, -0.4]], shaded(ends, 0.78));
  else for (const y of [0.84, 0.92]) m.wire([NOSE + 0.02, y, -0.6], [NOSE + 0.02, y, 0.6], shaded(ends));
  m.wire([NOSE - lean(modern, 1, 1.12) + 0.02, 1.12, 0], [NOSE - lean(modern, 1, 2.34) + 0.02, 2.34, 0], modern ? screen : dark);
}

// Where the lamps at the back are, from the middle outwards.
const LAMPS = { low: 0.66, high: 1.02 };
function back(m: Model, modern: boolean, eaves: number, line: string, ends: number, near: boolean) {
  const x = -NOSE - 0.012, z = HALF - cut(modern);
  face(m, modern, -1, FLOOR, eaves, ends);
  face(m, modern, -1, modern ? 1.66 : 1.5, 2.36, dark, 0.012, 1, 0.12);
  brow(m, modern, -1, NOSE - 0.05, eaves, ends);
  m.at(x + 0.03, 0, 0, PI / 2).wall(-0.7, 2.44, 0, 1.4, 0.44, dark);
  sign(m, -1, x + 0.02, line, 2.48, 1.2, 0.36);
  for (const hand of [-1, 1]) {
    const a = hand * (z - (modern ? 0.16 : 0.3)), b = hand * (z + 0.005), low = LAMPS.low, high = modern ? 1.5 : LAMPS.high;
    m.face([[x, high, a], [x, high, b], [x, low, b], [x, low, a]], REAR.on);
  }
  if (!near) return;
  m.box(-NOSE - 0.02, FLOOR - 0.02, -z, 0.1, 0.17, 2 * z, modern ? 0x4a4a54 : plastic);
  m.face([[x - 0.01, 0.62, -0.24], [x - 0.01, 0.62, 0.24], [x - 0.01, 0.51, 0.24], [x - 0.01, 0.51, -0.24]], white);
  if (modern) return m.at(x, 0, 0, PI / 2).wall(-0.62, 1.1, 0, 1.24, 0.32, ends === gold ? 0x1f7a4e : white, letters('ELBUS'), true);
  // The engine breathes through this, and smokes out of that.
  m.face([[x, 1.36, -0.66], [x, 1.36, 0.66], [x, 0.76, 0.66], [x, 0.76, -0.66]], shaded(ends, 0.62));
  for (let y = 0.84; y < 1.34; y += 0.12) m.wire([x - 0.014, y, -0.6], [x - 0.014, y, 0.6], dark);
  m.box(-NOSE - 0.08, 0.2, -0.98, 0.2, 0.09, 0.12, steel);
}

// The holes that the leaves of the doors close, with a bright step below them.
function doorways(m: Model, near: boolean) {
  for (const x of [EXIT, ENTRY]) {
    m.wall(x - 0.69, 0.31, 1.333, 1.38, 2.54, 0x151723);
    if (near) m.box(x - 0.64, 0.3, 1.34, 1.28, 0.08, 0.15, metal);
    m.wall(x - 0.63, 0.37, 1.35, 1.26, 0.054, gold);
    for (const side of [-1, 1]) m.wall(x + side * 0.52, 0.45, 1.35, 0.039, 1.9, gold);
    m.wall(x - 0.56, 2.64, 1.35, 1.12, 0.046, lamp);
  }
}

// What goes on over the body: with a foot on the brake, backwards, or to one side.
export function busLamps(m: Model, modern: boolean, kind: 'brake' | 'reverse' | readonly number[]) {
  const x = -NOSE - 0.024, z = HALF - cut(modern);
  const spot = (at: number, low: number, high: number, a: number, b: number, colour: number) =>
    m.face([[at, high, a], [at, high, b], [at, low, b], [at, low, a]], colour);
  if (kind === 'brake') spot(x + 0.03, 2.9, 2.98, -0.4, 0.4, REAR.brake);
  for (const hand of kind === 'brake' || kind === 'reverse' ? [-1, 1] : kind) {
    if (kind === 'brake') spot(x, LAMPS.low - 0.02, LAMPS.high, hand * (z - 0.34), hand * (z + 0.01), REAR.brake);
    else if (kind === 'reverse') spot(x, LAMPS.low, LAMPS.low + 0.16, hand * (z - 0.6), hand * (z - 0.4), REVERSE);
    else {
      spot(x - 0.01, 1.04, 1.26, hand * (z - 0.3), hand * (z + 0.02), BLINK);
      spot(NOSE + 0.03, 0.88, 1, hand * (z - 0.3), hand * (z + 0.02), BLINK);
      // And along its sides, for whoever is beside it.
      for (const u of [NOSE - cut(modern) - 0.3, -0.2, cut(modern) - NOSE]) {
        const out = hand * (HALF + 0.02), at = (a: number, y: number): Point => [a, y, out];
        m.face([at(u, 1.08), at(u + 0.3, 1.08), at(u + 0.3, 0.94), at(u, 0.94)], BLINK);
      }
    }
  }
}
