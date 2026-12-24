// The ground, piece by piece, and the water in front of the hills. What each
// kind of ground is made of is in ground-skins.ts.

import { columnLight, paint } from './columns';
import { groundColumn } from './ground-skins';
import { mod, rnd } from './maths';
import type { At } from './painter';
import { FOOTER_TOP, LEVEL_WIDTH as W, WATER_TOP, weekSink, type Ground, type Level } from '@/lib/level/world';
import { fillRect, setPixel, type Frame, type Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

export function drawWater(frame: Frame, l: Level) {
  for (let x = 0; x < W; x++) {
    paint(frame, x, WATER_TOP, WATER_TOP + 1, light => light === 'night' ? P.blue : P.sky);
    paint(frame, x, WATER_TOP + 1, FOOTER_TOP - 3, light => light === 'night' ? P.navy : P.blue);
    paint(frame, x, FOOTER_TOP - 3, FOOTER_TOP, light => light === 'night' ? P.ink : P.navy);
    const ripple = columnLight(x) === 'night' ? P.blue : P.azure;
    if (mod(x + Math.floor(l.travel) - Math.floor(l.time * 5), 22) < 5) setPixel(frame, x, WATER_TOP + 2, ripple);
    if (mod(x + Math.floor(l.travel) + Math.floor(l.time * 3), 31) < 7) setPixel(frame, x, WATER_TOP + 4, ripple);
  }
  // Every so often a fish leaps, wherever the water shows between the ground.
  const every = 5.5, round = Math.floor(l.time / every), age = (l.time - round * every) / 0.8;
  if (age < 1) {
    const fx = 30 + Math.floor(rnd(round * 3 + 1) * 260) - Math.round(age * 14), fy = WATER_TOP + 3 - Math.round(Math.sin(age * Math.PI) * 13);
    const colour = [P.orange, P.silver, P.pink][round % 3];
    fillRect(frame, fx - 2, fy - 1, fx + 2, fy + 1, colour);
    setPixel(frame, fx - 2, fy - 1, P.ink);
    setPixel(frame, fx + 2, fy - 2 + (age < 0.5 ? 0 : 2), colour);
    setPixel(frame, fx + 3, fy - 2 + (age < 0.5 ? 0 : 2), colour);
    for (const at of [0.06, 0.94]) if (Math.abs(age - at) < 0.1) {
      const sx = 30 + Math.floor(rnd(round * 3 + 1) * 260) - Math.round(at * 14);
      for (const dx of [-3, -2, 2, 3]) setPixel(frame, sx + dx, WATER_TOP - (Math.abs(dx) === 2 ? 2 : 1), P.white);
    }
  }
}

// Every piece of ground that is on the screen.
export function drawGrounds(frame: Frame, l: Level, at: At) {
  for (const piece of l.grounds) {
    const left = at(piece.x);
    if (!piece.hidden && left < W && left + piece.w > 0) drawGround(frame, piece, left, l.time, joinedTo(l, piece), clearSides(l, piece), piece.skin === 'column' ? weekSink(l, piece.x + piece.w / 2) : 0);
  }
}

// Where a piece meets the piece before it the two are let into each other:
// the seam between them steps back and forth going down, three rows at a
// time, the way one kind of ground runs out into another. It is cut into the
// ground itself, so it goes by with it.
const JOIN = 18;
const seamAt = (piece: Ground, y: number) => y < 2 ? JOIN / 2 : 3 + Math.floor(rnd(Math.floor(y / 3) * 31 + piece.w * 7 + piece.top) * 13);
const own: Rgb[] = new Array(FOOTER_TOP).fill(P.ink), before: Rgb[] = new Array(FOOTER_TOP).fill(P.ink);
const FLOWERS = [P.pink, P.yellow, P.white, P.sky];

// Drawn a column at a time, by how far along the piece the column is, so the
// texture travels with the ground and not with the screen.
function drawGround(frame: Frame, piece: Ground, left: number, time: number, joined: Ground | null, sides: readonly [number, number], sink = 0) {
  const top = Math.round(piece.top + piece.fall) + sink, bottom = piece.thin ? top + 5 : FOOTER_TOP, depth = bottom - top;
  const from = Math.max(0, left), to = Math.min(W, left + piece.w);
  for (let x = from; x < to; x++) {
    const u = x - left;
    groundColumn(own, piece, u, depth);
    // A side that stands clear of what is beside it has the outline everything
    // she can touch has, as far down as it stands clear; so has the underside
    // of a plank.
    const side = u === 0 ? sides[0] : u === piece.w - 1 ? sides[1] : 0;
    for (let y = 1; y < Math.min(depth, side - top); y++) own[y] = P.ink;
    if (piece.thin) own[depth - 1] = P.ink;
    if (joined && u < JOIN) {
      groundColumn(before, joined, joined.w + u, depth);
      for (let y = 0; y < depth; y++) setPixel(frame, x, top + y, u >= seamAt(piece, y) ? own[y] : before[y]);
    } else for (let y = 0; y < depth; y++) setPixel(frame, x, top + y, own[y]);
    // Blades standing up out of the turf, the longer ones leaning one way and then the other.
    if ((piece.skin === 'grass' || piece.skin === 'autumn') && !piece.thin && u > 1 && u < piece.w - 2) {
      const blade = rnd(u * 11 + 5), leaf = piece.skin === 'autumn' ? P.orange : piece.night ? P.green : P.leaf, tip = piece.skin === 'autumn' ? P.yellow : piece.night ? P.leaf : P.lime;
      if (blade < 0.2) setPixel(frame, x, top - 1, blade < 0.08 ? leaf : tip);
      if (blade < 0.08) setPixel(frame, x + Math.floor(time * 1.6 + u / 9) % 2, top - 2, tip);
    }
    // Flowers in the grass, nodding.
    if (piece.skin === 'grass' && !piece.thin && u % 29 === 13 && u > 2 && u < piece.w - 3) {
      setPixel(frame, x, top - 1, piece.night ? P.green : P.leaf);
      setPixel(frame, x + (Math.floor(time * 1.3 + u) % 3 === 0 ? 1 : 0), top - 2, FLOWERS[Math.floor(u / 29) % FLOWERS.length]);
    }
  }
}

// The piece a piece of ground runs on from, if it meets it level and is drawn
// differently: the one its first columns are blended with.
function joinedTo(l: Level, piece: Ground): Ground | null {
  if (piece.thin || piece.hidden || piece.fall) return null;
  for (const other of l.grounds) {
    if (other !== piece && !other.hidden && !other.thin && !other.fall && other.top === piece.top && other.x + other.w === piece.x
      && (other.skin !== piece.skin || other.night !== piece.night)) return other;
  }
  return null;
}

// How far down each side of a piece stands clear: to the top of the ground
// that meets it there, or all the way where there is none; nowhere at all
// where its neighbour is as high as it is.
const clear: [number, number] = [0, 0];
function clearSides(l: Level, piece: Ground): readonly [number, number] {
  if (piece.thin) {
    // Planks laid end to end are one plank: only its two ends are ends.
    clear[0] = clear[1] = FOOTER_TOP;
    for (const other of l.grounds) {
      if (other === piece || !other.thin || other.hidden || other.fall || piece.fall || other.top !== piece.top) continue;
      if (other.x + other.w === piece.x) clear[0] = 0;
      if (piece.x + piece.w === other.x) clear[1] = 0;
    }
    return clear;
  }
  clear[0] = clear[1] = FOOTER_TOP;
  for (const other of l.grounds) {
    if (other === piece || other.hidden || other.thin) continue;
    const beside = Math.round(other.top + other.fall);
    if (Math.abs(other.x + other.w - piece.x) < 1) clear[0] = Math.min(clear[0], beside);
    if (Math.abs(piece.x + piece.w - other.x) < 1) clear[1] = Math.min(clear[1], beside);
  }
  return clear;
}
