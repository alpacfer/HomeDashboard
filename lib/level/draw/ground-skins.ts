// What each kind of ground looks like, a column at a time: SKINS has one
// drawing for every GroundSkin in lib/level/world.ts, or it does not compile.
// Where the pieces of ground are, and how they meet, is in ground.ts.

import { rnd } from './maths';
import { materialOf } from './paints';
import type { Ground, GroundSkin } from '@/lib/level/world';
import type { Rgb } from '@/lib/shared/pixel';
import { PALETTE as P } from '@/lib/shared/tv-art';

// A run of the column, from one depth to another, in a colour.
type Fill = (y0: number, y1: number, colour: Rgb) => void;
// One column of a skin: `u` along the piece, `depth` deep.
type Skin = (col: Fill, u: number, piece: Ground, depth: number, out: Rgb[]) => void;

// One column of a piece of ground, `u` along it, into `out` from its top down,
// `depth` deep.
export function groundColumn(out: Rgb[], piece: Ground, u: number, depth: number) {
  const col = (y0: number, y1: number, colour: Rgb) => { for (let y = Math.max(0, y0); y < Math.min(depth, y1); y++) out[y] = colour; };
  SKINS[piece.skin](col, u, piece, depth, out);
}

// What a roof is tiled in, one for each of ROOF_TINTS: the tiles, the lines
// between them and the house front under them.
export const ROOFS = [[P.red, P.wine, P.blush], [P.grey, P.slate, P.cream], [P.green, P.forest, P.cream], [P.amber, P.oak, P.petal]] as const;

// How deep the turf is over the soil at each column: in clumps two or three
// across, never a row of teeth.
const TURF = [0, 0, 1, 1, 1, 0, 0, -1, -1, 0, 1, 1, 0, 0, 0, 1, 1, 0, -1, -1, -1, 0, 0];
// The soil under turf, into a column: a dark line where the turf shades it,
// and pebbles scattered so that no two columns line up. Returns how deep the
// turf over it is.
function soil(col: Fill, u: number, dark: boolean) {
  const deep = 4 + TURF[u % TURF.length], pair = u >> 1;
  col(deep, 99, dark ? P.bark : P.wood);
  col(deep, deep + 1, dark ? P.ink : P.bark);
  if (rnd(pair * 3 + 1) < 0.13) { const at = deep + 4 + Math.floor(rnd(pair * 3 + 2) * 24); col(at, at + 1, dark ? P.wood : P.oak); }
  if (rnd(pair * 5 + 9) < 0.07) { const at = deep + 7 + Math.floor(rnd(pair * 5 + 4) * 30); col(at, at + 2, dark ? P.ink : P.bark); }
  if (rnd(u * 11 + 6) < 0.05) { const at = deep + 3 + Math.floor(rnd(u * 11 + 8) * 40); col(at, at + 1, dark ? P.wood : P.oak); }
  return deep;
}

const SKINS: Record<GroundSkin, Skin> = {
  grass(col, u, { night: dark }) {
    const deep = soil(col, u, dark);
    col(0, 1, dark ? P.leaf : P.lime);
    col(1, deep - 1, dark ? P.green : P.leaf);
    col(deep - 1, deep, dark ? P.forest : P.green);
  },
  road(col, u) {
    col(0, 1, P.grey);
    col(1, 14, P.slate);
    col(14, 99, P.night);
    if (u % 24 < 12) col(6, 8, P.yellow);
  },
  stone(col, u, piece, depth) {
    col(0, 2, P.silver);
    col(2, 99, P.grey);
    // Courses all the way down, each half a stone along from the one above.
    for (let y = 7, course = 0; y < depth + 6; y += 6, course++) {
      col(y, y + 1, P.slate);
      if (u % 12 === (course % 2 ? 6 : 0)) col(y - 5, y, P.slate);
      else if (course) col(y - 5, y - 4, P.silver);
    }
  },
  autumn(col, u, { night: dark }) {
    const deep = soil(col, u, dark);
    col(0, 1, P.yellow);
    col(1, deep - 1, dark ? P.wine : P.orange);
    col(deep - 1, deep, P.wine);
    if (rnd(u * 7 + 3) < 0.2) col(1, 2, P.amber);
    if (rnd((u >> 1) * 19 + 2) < 0.05) col(deep + 6, deep + 7, P.orange);
  },
  sand(col, u) {
    // Pale and dry on top, in drifts; damp underneath, with a pebble or a
    // shell here and there, none of them in a row.
    const drift = 4 + TURF[(u + 7) % TURF.length], pair = u >> 1;
    col(0, 1, P.cream);
    col(1, drift, P.yellow);
    col(drift, 99, P.amber);
    if (rnd(pair * 5 + 1) < 0.14) { const at = drift + 2 + Math.floor(rnd(pair * 5 + 2) * 26); col(at, at + 1, P.oak); }
    if (rnd(pair * 7 + 3) < 0.06) { const at = drift + 5 + Math.floor(rnd(pair * 7 + 4) * 30); col(at, at + 2, P.orange); }
    if (rnd(pair * 11 + 5) < 0.04) { col(2, 3, P.white); if (u & 1) col(1, 2, P.blush); }
  },
  cobble(col, u) {
    col(0, 1, P.silver);
    col(1, 99, P.grey);
    for (let y = 5, row = 0; y < 34; y += 5, row++) {
      col(y, y + 1, P.slate);
      if ((u + row * 4) % 8 === 0) col(y - 4, y, P.slate);
      if ((u + row * 4) % 8 === 1) col(y - 4, y - 3, P.silver);
    }
  },
  // A tiled roof over a house front, a window in it every so often.
  roof(col, u, { night: dark, tint = 0 }) {
    const [tile, line, front] = ROOFS[tint % ROOFS.length];
    col(0, 1, P.ink);
    col(1, 12, tile);
    for (let y = 4; y < 12; y += 4) col(y, y + 1, line);
    if ((u + (Math.floor(u / 6) % 2) * 3) % 6 === 0) col(1, 12, line);
    col(12, 14, P.ink);
    col(14, 99, front);
    if (u % 40 >= 12 && u % 40 < 24) { col(18, 30, P.ink); if (u % 40 > 12 && u % 40 < 23) col(19, 29, dark ? P.amber : P.azure); }
    if (u % 40 === 17 || u % 40 === 18) col(19, 29, P.ink);
  },
  ice(col, u) {
    // Snow lying on it, deeper in places; clear ice under that, darker the
    // further down, with the light caught in it on a slant.
    const snow = 2 + Math.max(0, TURF[(u + 3) % TURF.length]);
    col(0, snow, P.white);
    col(snow, 7, P.ice);
    col(7, 16, P.sky);
    col(16, 99, P.azure);
    for (let k = 0; k < 3; k++) {
      const streak = Math.floor((u + k * 37) / 31), along = (u + k * 37) % 31;
      if (rnd(streak * 9 + k) < 0.55 && along < 5) { const at = 9 + k * 9 + Math.floor(rnd(streak * 5 + k) * 6) + along; col(at, at + 2, k ? P.sky : P.ice); }
    }
  },
  wood(col, u, { thin }, depth) {
    if (thin) {
      // A plank: lit along its top, its grain along its middle.
      col(0, 1, P.oak);
      col(1, 99, P.wood);
      if (u % 5 !== 4) col(2, 3, P.bark);
      return;
    }
    // A deck over boards laid across: each course ends where the one above
    // does not, with a nail by every end.
    col(0, 2, P.oak);
    col(2, 3, P.bark);
    col(3, 99, P.wood);
    for (let y = 10, course = 0; y < depth + 7; y += 7, course++) {
      const along = (u + course * 9) % 22;
      col(y, y + 1, P.bark);
      if (along === 0) col(y - 6, y, P.bark);
      else if (along === 2 || along === 20) col(y - 4, y - 3, P.oak);
    }
  },
  block(col, u, { tint = 0 }, depth) {
    // Of what it is built of: blocks all the way down, each course half a
    // block along from the one above, and the top of every block catching
    // the light. Stone is cut longer than brick, and moss grows down from
    // the top of a mossy wall.
    const [top, body, mortar, light] = materialOf(tint), long = tint % 3 === 1 ? 16 : 12, course = tint === 5 ? 7 : 6;
    col(0, 1, top);
    col(1, 99, body);
    for (let y = course, row = 0; y < depth + course; y += course, row++) {
      col(y, y + 1, mortar);
      if (u % long === (row % 2 ? long / 2 : 0)) col(y - course + 1, y, mortar);
      else if (row) col(y - course + 1, y - course + 2, light);
    }
    if (tint === 3) col(1, 2 + Math.max(0, TURF[(u * 3 + 5) % TURF.length] + 1) * 2, P.leaf);
  },
    // Crates stacked into a stair: planks, a seam between crates, a brace across each.
  crate(col, u, { w }, depth, out) {
    for (let y = 0; y < depth; y++) {
      const v = y % 14, edge = u === 0 || u === w - 1 || v === 13;
      out[y] = y === 0 ? P.oak : edge ? P.bark : v === u || v === 13 - u ? P.oak : v % 5 === 4 ? P.bark : P.wood;
    }
  },
  column: drawColumn,
  'column-hot': drawColumn,
};
// A day's column, plain so the day can be written down it.
function drawColumn(col: Fill, u: number, { w }: Ground) {
  col(0, 2, P.lilac);
  col(2, 99, u < 2 ? P.violet : u >= w - 3 ? P.plum : P.purple);
}
