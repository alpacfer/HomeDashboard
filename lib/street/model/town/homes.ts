// The houses of the town, some eight hundred of them, each put together from the same few
// parts by chance: a wall, a roof, dormers, a chimney, a porch, what stands beside it. The
// chance is always the same for the same house. One beside the road the bus takes has all of
// that. One further off is four walls and a roof.
import { Model, solid, type Point, type Texture } from '@/lib/street/render';
import type { House } from '@/lib/street/town/tiles';
import { brick, dark, glass, lamp, metal, PI, random, reflection, tile, turn, white, windows } from '../materials';

const YELLOW = 0xc9a564, RED = 0xa9563d, DEEP = 0x8a4635, CHALK = 0xe8e2d4, CREAM = 0xdfd0ad, ROSE = 0xd8b09c, OCHRE = 0xcd9d50, ASH = 0xa5a29a, INK = 0x3f4149, SAND = 0xc4ae8a;
const walls: readonly (readonly [number, Texture])[] = [
  [YELLOW, brick], [YELLOW, brick], [RED, brick], [RED, brick], [RED, brick], [DEEP, brick], [CHALK, solid], [CHALK, solid], [CHALK, solid],
  [CREAM, solid], [CREAM, solid], [ROSE, solid], [OCHRE, solid], [ASH, solid], [INK, brick], [SAND, brick],
];
const roofs = [0xad5036, 0xad5036, 0xb96240, 0x9c4a38, 0x8b5a47, 0x5f463c, 0x40434d, 0x40434d, 0x6b6f7a];
const trims = [white, white, white, white, 0x31463f, 0x2f3542, 0x7a3b30, 0xb9c3c4], doors = [0x305450, 0x824739, 0x2f3542, 0xb03a2e, 0x3d5f86, 0xd9c79c, 0x5b6b3a, 0xcfcac0];

type Pick = <T>(list: readonly T[]) => T;
// What burns behind a window at night: mostly a warm lamp, now and then a cooler one or a
// screen. Nothing: it is dark. It has a chance of its own, or a house would have another
// roof at night.
const lamps = [lamp, lamp, lamp, 0x1ffe7b8, 0x1f8c468, 0x1ffd070, 0x19cb8dc];
function evenings(night: boolean, seed: number) {
  const rng = random(seed ^ 0x5bd1e995);
  for (let i = 0; i < 4; i++) rng();
  // Some are out, and some have every lamp on.
  const share = rng() < 0.16 ? 0.06 : 0.3 + 0.45 * rng();
  return () => (night && rng() < share ? lamps[Math.floor(rng() * lamps.length)] : 0);
}

type Look = { wall: number; stone: Texture; roof: number; trim: number; door: number; rng: () => number; pick: Pick; evening: () => number };

// Four walls from below the ground to the eaves, the front first and then round to the left
// as seen from it. (0, 0) is the corner at the back on the left, and the front is at z = d.
function shell(m: Model, w: number, d: number, h: number, colour: number, [front, right, back, left]: readonly Texture[], low = -0.7) {
  const from = m.mesh.length;
  m.wall(0, low, d, w, h - low, colour, front);
  m.at(w, 0, 0, PI).wall(0, low, 0, w, h - low, colour, back);
  m.at(w, 0, d, -turn).wall(0, low, 0, d, h - low, colour, right);
  m.at(0, 0, 0, turn).wall(0, low, 0, d, h - low, colour, left);
  for (let i = from; i < m.mesh.length; i++) m.mesh[i].outward = true;
}

// A roof with its ridge along x. `hip` is how much of the end slopes too: none of it on a
// plain gable, 1 for a roof that slopes to all four sides. Returns how high it is where.
function pitched(m: Model, w: number, d: number, h: number, rise: number, hip: number, colour: number, wall: number, stone: Texture, over = 0.35) {
  const slope = rise / (d / 2), low = h - over * slope, top = h + rise, inset = hip * (d / 2), cut = top - hip * rise;
  const at = (z: number) => low + (z + over) * slope, side = (cut - low) / slope - over;
  if (hip >= 0.99) {
    const p: Point = [d / 2, top, d / 2], q: Point = [Math.max(d / 2 + 0.1, w - d / 2), top, d / 2];
    m.face([p, q, [w + over, low, d + over], [-over, low, d + over]], colour, tile, 1.05);
    m.face([q, p, [-over, low, -over], [w + over, low, -over]], colour, tile, 0.73);
    m.face([[-over, low, -over], [-over, low, d + over], p], colour, tile, 0.64);
    m.face([[w + over, low, d + over], [w + over, low, -over], q], colour, tile, 0.93);
  } else {
    const p: Point = [inset - over, top, d / 2], q: Point = [w - inset + over, top, d / 2];
    const front: Point[] = [p, q], back: Point[] = [q, p];
    if (hip) {
      front.push([w + over, cut, d - side]);
      back.push([-over, cut, side]);
    }
    front.push([w + over, low, d + over], [-over, low, d + over]);
    back.push([-over, low, -over], [w + over, low, -over]);
    if (hip) {
      front.push([-over, cut, d - side]);
      back.push([w + over, cut, side]);
      m.face([[-over, cut, side], [-over, cut, d - side], p], colour, tile, 0.64);
      m.face([[w + over, cut, d - side], [w + over, cut, side], q], colour, tile, 0.93);
    }
    m.face(front, colour, tile, 1.05);
    m.face(back, colour, tile, 0.73);
    for (const [x, shade, one] of [[0, 0.66, false], [w, 1, true]] as const) {
      const line: Point[] = hip ? [[x, cut, side], [x, cut, d - side], [x, h, d], [x, h, 0]] : [[x, top - 0.12, d / 2], [x, h, d], [x, h, 0]];
      m.face(one ? line.reverse() : line, wall, stone, shade);
    }
  }
  return at;
}

// A window on a wall that looks along +z: its frame, the glass and a bar across it.
function pane(m: Model, x: number, y: number, w: number, h: number, look: Look, z = 0) {
  const lit = look.evening();
  m.wall(x, y, z + 0.025, w, h, look.trim);
  m.wall(x + 0.09, y + 0.09, z + 0.05, w - 0.18, h - 0.18, lit || glass, reflection);
  if (w > 1.1) m.wall(x + w / 2 - 0.04, y, z + 0.07, 0.08, h, look.trim);
}
function entrance(m: Model, x: number, look: Look) {
  m.wall(x - 0.62, 0.1, 0.03, 1.24, 2.3, look.trim);
  m.wall(x - 0.5, 0.16, 0.055, 1, 2.1, look.door);
  if (look.rng() < 0.6) m.wall(x - 0.28, 1.45, 0.075, 0.56, 0.5, look.evening() || glass);
  m.box(x - 0.9, -0.4, 0, 1.8, 0.55, 1.1, 0xa9a397);
  const kind = look.rng();
  if (kind < 0.45) m.box(x - 0.95, 2.45, 0, 1.9, 0.12, 0.95, look.roof);
  else if (kind < 0.6) {
    m.face([[x - 1.1, 2.4, 1.1], [x, 3.1, 1.1], [x, 3.1, 0], [x - 1.1, 2.4, 0]], look.roof, tile, 0.7);
    m.face([[x, 3.1, 1.1], [x + 1.1, 2.4, 1.1], [x + 1.1, 2.4, 0], [x, 3.1, 0]], look.roof, tile);
    m.face([[x, 3.05, 1.05], [x + 1, 2.42, 1.05], [x - 1, 2.42, 1.05]], look.trim);
    for (const u of [-1, 0.9]) m.box(x + u, 0, 0.95, 0.1, 2.4, 0.1, look.trim);
  }
}

function dormers(m: Model, w: number, d: number, at: (z: number) => number, look: Look) {
  const wide = look.pick([1.3, 1.6, 2.2]), n = w > 11 ? look.pick([1, 2, 2, 3]) : look.pick([1, 1, 2]), z = d - 0.9, foot = at(0.9) - 0.1, clad = look.pick([metal, white, look.roof, 0x6f7f86]);
  if (n * (wide + 0.9) > w - 2) return;
  for (let i = 0; i < n; i++) {
    const x = (w * (i + 1)) / (n + 1) - wide / 2;
    m.box(x, foot, z - 2, wide, 1.55, 2, clad);
    m.box(x - 0.12, foot + 1.55, z - 2.2, wide + 0.24, 0.12, 2.4, look.roof === clad ? metal : look.roof);
    pane(m, x + 0.15, foot + 0.35, wide - 0.3, 1.05, look, z);
  }
}
// Something flat on the front half of a roof: a rooflight, or panels for the sun.
function onRoof(m: Model, x: number, wide: number, from: number, to: number, d: number, at: (z: number) => number, colour: number, tex = solid) {
  m.face([[x, at(to) + 0.07, d - to], [x + wide, at(to) + 0.07, d - to], [x + wide, at(from) + 0.07, d - from], [x, at(from) + 0.07, d - from]], colour, tex);
}

function dwelling(p: Model, o: House, look: Look) {
  const { rng, pick } = look, { w, d, style } = o, base = p.at(-w / 2, 0, -d / 2);
  if (style === 'cube') {
    const h = pick([5.9, 6.2, 3.3]), wall = pick([CHALK, CHALK, INK, ASH, SAND]);
    shell(base, w, d, h, wall, [solid, windows, windows, solid]);
    base.box(-0.15, h, -0.15, w + 0.3, 0.28, d + 0.3, pick([INK, metal, CHALK]));
    look.trim = INK;
    const front = base.at(0, 0, d);
    entrance(front, w * 0.22, look);
    pane(front, w * 0.42, 0.3, w * 0.48, 2.2, look);
    if (h > 4) for (const [x, wide] of [[0.08, 0.3], [0.46, 0.2], [0.72, 0.2]]) pane(front, w * x, 3.4, w * wide, 1.7, look);
    if (rng() < 0.6) base.box(w * 0.4, 0, d, w * 0.55, 0.14, 2.6, 0x8c6b4e);
    return;
  }
  const upper = style === 'villa', long = w >= d * 0.94, low = style === 'bungalow';
  const h = upper ? pick([5.5, 5.8, 6]) : low ? pick([2.6, 2.8]) : pick([2.9, 3.2, 3.6]);
  const back = rng() < 0.75 ? windows : look.stone;
  shell(base, w, d, h, look.wall, [look.stone, windows, back, rng() < 0.6 ? windows : look.stone]);
  if (rng() < 0.4) shell(base.at(-0.06, 0, -0.06), w + 0.12, d + 0.12, 0.45, 0x6e6a66, [solid, solid, solid, solid]);
  // The ridge runs along the street, or its gable looks at it.
  const across = long ? rng() < 0.12 : rng() < 0.75, span = across ? w : d;
  const rise = low ? span * pick([0.16, 0.2, 0.24]) : upper ? span * pick([0.25, 0.32]) : span * pick([0.4, 0.46, 0.52]);
  const hip = upper ? pick([1, 1, 1, 0.4, 0]) : low ? pick([0, 0, 1]) : pick([0, 0, 0, 0.35, 0.35, 1]);
  const top = across ? base.at(w, 0, 0, turn) : base, [long1, deep1] = across ? [d, w] : [w, d];
  const at = pitched(top, long1, deep1, h, rise, hip, look.roof, rng() < 0.2 && !upper ? pick([0x4a4038, CHALK, 0x7a3b30]) : look.wall, look.stone);
  // The chimney goes through the ridge.
  if (rng() < 0.85) {
    const x = long1 * pick([0.3, 0.5, 0.68]);
    top.box(x, h + rise - 1, deep1 / 2 - 0.35, 0.8, 2, 0.7, pick([0x9a5442, 0x9a5442, look.wall, 0x55565e]), brick);
  }
  const front = base.at(0, 0, d), door = w * pick([0.24, 0.5, 0.74]);
  entrance(front, door, look);
  const wide = pick([1.2, 1.5, 2]), rows = upper ? [0.95, 3.75] : [0.95];
  for (const y of rows) for (let x = 0.9; x + wide < w - 0.6; x += wide + pick([1.1, 1.5]))
    if (y > 2 || Math.abs(x + wide / 2 - door) > wide / 2 + 0.9) pane(front, x, y, wide, 1.35, look);
  if (!across) {
    if (!low && rng() < (upper ? 0.25 : 0.75)) dormers(base, w, d, at, look);
    else if (rng() < 0.4) for (const x of [0.25, 0.6]) onRoof(base, w * x, 0.8, d * 0.2, d * 0.2 + 1.1, d, at, look.evening() || 0x39404e, reflection);
    else if (rng() < 0.45) onRoof(base, w * 0.2, w * 0.55, d * 0.1, d * 0.38, d, at, 0x232a3d, windows);
  } else if (!low) pane(front, w / 2 - 0.7, h + 0.4, 1.4, 1.2, look, hip === 1 ? -9 : 0);
  // What was built on later.
  const extra = rng();
  if (extra < 0.16) {
    base.box(w, -0.5, d * 0.2, 2.6, 2.9, d * 0.5, look.wall, look.stone);
    pane(base.at(w, 0, d * 0.7), 0.5, 0.9, 1.6, 1.2, look);
  } else if (extra < 0.28) {
    front.box(w * 0.08, -0.4, 0, w * 0.26, 2.8, 1.3, look.wall, look.stone);
    pane(front, w * 0.11, 0.8, w * 0.2, 1.5, look, 1.3);
  }
}

function row(p: Model, o: House, look: Look) {
  const { w, d, style, near } = o, { pick, rng } = look, base = p.at(-w / 2, 0, -d / 2), long = w >= d, storeys = style === 'terrace' ? 2 : style === 'offices' ? 2 : pick([2, 3, 3]), h = storeys * 2.9 + 0.5;
  shell(base, w, d, h, style === 'offices' ? pick([ASH, CHALK, DEEP]) : pick([RED, YELLOW, YELLOW, DEEP, CREAM]), near ? [look.stone, windows, windows, windows] : [windows, windows, windows, windows]);
  if (style === 'offices' || rng() < 0.2) base.box(-0.2, h, -0.2, w + 0.4, 0.4, d + 0.4, metal);
  else pitched(long ? base : base.at(w, 0, 0, turn), long ? w : d, long ? d : w, h, Math.min(3.6, Math.min(w, d) * 0.3), pick([0, 0, 1]), look.roof, look.wall, look.stone);
  for (let s = 0; s < storeys; s++) glimmer(p, o, s * 2.9 + 1, look);
  if (!near) return;
  const front = base.at(0, 0, d), each = style === 'terrace' ? 6.2 : 7.5, n = Math.max(1, Math.floor(w / each)), step = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step;
    if (style !== 'offices') entrance(front, x - step * 0.26, look);
    for (let s = 0; s < storeys; s++) {
      pane(front, x + step * 0.02, s * 2.9 + 0.95, step * 0.34, 1.4, look);
      if (s && style === 'flats') front.box(x - step * 0.05, s * 2.9 + 0.1, 0, step * 0.45, 1, 1.2, pick([CHALK, ASH, 0x6f7f86]));
      else if (s) pane(front, x - step * 0.36, s * 2.9 + 0.95, 1.1, 1.4, look);
    }
  }
}

const timber = [0x5d4a3c, 0x7a3b30, 0x3b3d42, 0x8a8478, 0x46584b, 0x9a7a58];
function shed(p: Model, { w, d, style }: House, look: Look) {
  const { pick, rng } = look, base = p.at(-w / 2, 0, -d / 2), h = style === 'garage' ? 2.5 : 2.2, garage = style === 'garage' || (w > 3 && d > 4.6);
  shell(base, w, d, h, garage && rng() < 0.6 ? look.wall : pick(timber), [solid, solid, solid, solid], -0.5);
  if (rng() < 0.6) base.box(-0.15, h, -0.15, w + 0.3, 0.16, d + 0.3, pick([metal, 0x40434d, 0x77736e]));
  else pitched(w > d ? base : base.at(w, 0, 0, turn), Math.max(w, d), Math.min(w, d), h, Math.min(w, d) * 0.3, 0, look.roof, look.wall, solid, 0.2);
  if (garage) p.wall(-Math.min(1.25, w * 0.4), 0, d / 2 + 0.03, Math.min(2.5, w * 0.8), 2, pick([white, 0x8c6b4e, 0x4a4c53, 0xb9b4a8]), brick);
  else p.wall(-0.45, 0, d / 2 + 0.03, 0.9, 1.9, dark);
}

// The light behind the windows that are only painted on, of one storey: on both sides and at
// the back, and in front as well of a house further off.
function glimmer(p: Model, { w, d, near }: House, y: number, { evening }: Look) {
  const spots = [[w / 2, 0, -turn, d], [-w / 2, 0, turn, d], [0, -d / 2, PI, w], [0, d / 2, 0, near ? 0 : w]] as const;
  for (const [x, z, angle, wide] of spots) for (let u = 1.2 - wide / 2; u + 1.3 < wide / 2; u += 3.4) {
    const light = evening();
    if (light) p.at(x, 0, z, angle).wall(u, y, 0.06, 1.2, 1.25, light, reflection);
  }
}

export function homes(m: Model, list: readonly House[], night: boolean) {
  for (const o of list) home(m, o, night);
}
export function home(m: Model, o: House, night: boolean) {
  const seed = (Math.round(o.x * 20) * 73856093) ^ (Math.round(o.z * 20) * 19349663), rng = random(seed), pick: Pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  // The first ones it gives for seeds that are near each other are near each other as well.
  for (let i = 0; i < 4; i++) rng();
  const [wall, stone] = pick(walls), look: Look = { wall, stone, roof: pick(roofs), trim: pick(trims), door: pick(doors), rng, pick, evening: evenings(night, seed) };
  const p = m.at(o.x, 0, o.z, o.angle).level(), { style, w, d } = o;
  if (style === 'shed' || style === 'garage') return shed(p, o, look);
  if (style === 'terrace' || style === 'flats' || style === 'offices') return row(p, o, look);
  if (o.near) {
    glimmer(p, o, 0.95, look);
    if (style === 'villa') glimmer(p, o, 3.75, look);
    return dwelling(p, o, look);
  }
  // Seen from a street away. At night somebody is at home here and there.
  glimmer(p, o, 0.95, look);
  if (style === 'villa') glimmer(p, o, 3.75, look);
  const base = p.at(-w / 2, 0, -d / 2), h = style === 'villa' ? 5.6 : style === 'cube' ? 5.8 : 2.9;
  shell(base, w, d, h, wall, [windows, windows, windows, windows]);
  if (style === 'cube') return base.box(-0.1, h, -0.1, w + 0.2, 0.25, d + 0.2, metal);
  const span = Math.min(w, d);
  pitched(w >= d ? base : base.at(w, 0, 0, turn), Math.max(w, d), span, h, span * (style === 'villa' ? 0.28 : style === 'bungalow' ? 0.2 : 0.45), style === 'villa' ? 1 : 0, look.roof, wall, stone);
}
