// Obstacles that are the ground itself: where it gives out, rises, falls away
// behind her or is water.

import { between, pick } from './numbers';
import { across, climb, coin, coinsAlong, coinsOn, ground, jump, offEdge, timed, tint, paint } from './pieces';
import { BASE, SPEED, WATER_TOP } from './sizes';
import type { Level } from './state';
import type { Feature, Of } from './types';

export type TerrainProp =
  // A shaft: its far wall is a block, its near wall this, hung from `top`.
  | { kind: 'shaft'; x: number; w: number; top: number; tint: number }
  | { kind: 'pool'; x: number; w: number; paint: number }
  // A boulder that rolls after her from `x` and drops into the gap `w` on.
  | { kind: 'boulder'; x: number; w: number; tint: number }
  // A drawbridge over the moat from `x` for `w`, and the gate at its end.
  | { kind: 'drawbridge'; x: number; w: number; paint: number; tint: number };

// How deep she swims.
export const SWIM_DEPTH = WATER_TOP + 4;

export const TERRAIN = {
  // ---------- up onto it ----------

  // A ledge too high to jump onto: caught, climbed, run along and stepped off;
  // or two of them, one on the other, climbed one after the other.
  ledge: { seconds: 2.85, build: (l, x) => {
    const tiers = pick(l, 1, 2), rise = pick(l, 22, 34), first = tiers === 1 ? pick(l, 56, 80) : pick(l, 40, 56), material = tint(l);
    ground(l, x, 34, BASE, l.turf);
    ground(l, x + 34, first, BASE - rise, 'block', { tint: material });
    let climbed = climb(l, x + 14, x + 34), top = rise, end = x + 34 + first;
    coinsAlong(l, x + 48, end - 8, BASE - rise - 16, 3);
    if (tiers === 2) {
      const second = pick(l, 30, 44), more = pick(l, 18, 24);
      ground(l, end, second, BASE - rise - more, 'block', { tint: pick(l, 0, 1) ? material : tint(l) });
      climbed += climb(l, end - 20, end);
      top += more;
      end += second;
      coinsAlong(l, end - second + 10, end - 8, BASE - top - 16, 2);
    }
    l.jumps.push(offEdge(end - 2, end, end + 20, top));
    return [end - x, (end - x) / SPEED + climbed];
  } },
  // A wall: up its face, a stride along the top, and a long leap off it.
  wall: { seconds: 2.15, build: (l, x) => {
    const width = pick(l, 14, 26), rise = pick(l, 36, 50), far = x + 36 + width;
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, width, BASE - rise, 'block', { tint: tint(l) });
    ground(l, far, 40, BASE, l.turf);
    const climbed = climb(l, x + 16, x + 36), leap = offEdge(far - 4, far, far + 32, rise, 8);
    l.jumps.push(leap);
    coinsOn(l, leap, BASE - rise, BASE, 2);
    return [76 + width, (76 + width) / SPEED + climbed];
  } },
  // Two or three roofs over the water, each as high as it rolls: a roof much
  // higher than the one before is climbed, any other hopped onto.
  rooftops: { seconds: 4.5, build: (l, x) => {
    const count = pick(l, 2, 3), narrow = count === 3;
    ground(l, x, 30, BASE, l.turf);
    // The first roof is always climbed, from the ground; each after it from
    // the far edge of the one before.
    let at = x + 30, top = 0, seconds = 0, edge = x + 4;
    for (let i = 0; i < count; i++) {
      const rise = pick(l, 20, 48), width = narrow ? pick(l, 30, 36) : pick(l, 34, 48);
      if (i) at += narrow ? pick(l, 16, 22) : pick(l, 16, 26);
      ground(l, at, width, BASE - rise, 'block', { tint: tint(l) });
      if (rise - top >= 16) seconds += climb(l, i ? edge - 4 : edge, at);
      else l.jumps.push(across(edge - 4, edge, at, at + 8, BASE - top, BASE - rise, 10));
      coinsAlong(l, at + 10, at + width - 10, BASE - rise - 16, 2);
      top = rise;
      at += width;
      edge = at;
    }
    l.jumps.push(offEdge(at - 4, at, at + 30, top, 8));
    ground(l, at, 36, BASE, l.turf);
    return [at + 36 - x, (at + 36 - x) / SPEED + seconds];
  } },
  // Up a shaft, kicking off one wall and then the other, and onto the top.
  shaft: { seconds: 3.4, build: (l, x) => {
    const rise = 64, material = tint(l);
    ground(l, x, 70, BASE, l.turf);
    ground(l, x + 70, 34, BASE - rise, 'block', { tint: material });
    ground(l, x + 104, 40, BASE, l.turf);
    l.props.push({ kind: 'shaft', x: x + 30, w: 40, top: BASE - rise - pick(l, 18, 30), tint: pick(l, 0, 1) ? material : tint(l) });
    // Where she is along the shaft at each kick, how high, and where she is
    // seen: against the near wall or the far one, in turn.
    const along = [44, 48, 52, 56, 60, 64], high = [0, 14, 28, 40, 52, 58], seen = [44, 62, 48, 62, 48, 62];
    for (let i = 0; i < 5; i++) {
      l.jumps.push({ ...jump(x + along[i], x + along[i + 1], 4, 'kick'), from: BASE - high[i], to: BASE - high[i + 1], dx0: seen[i] - along[i], dx1: seen[i + 1] - along[i + 1] });
    }
    l.jumps.push({ ...jump(x + 64, x + 76, 6, 'kick'), from: BASE - 58, dx0: -2, dx1: 0 });
    const kicked = timed(l, x + 44, x + 76, 0.35, 'kick');
    l.jumps.push(offEdge(x + 100, x + 104, x + 130, rise, 8));
    if (pick(l, 0, 2)) l.coins.push(coin(x + 86, BASE - rise - 12));
    if (pick(l, 0, 2)) l.coins.push(coin(x + 116, BASE - rise + 10));
    return [144, 144 / SPEED + kicked];
  } },

  // ---------- over what is not there, or is water ----------

  // A gap, as wide as it rolls, jumped as high as it rolls.
  gap: { seconds: 1.15, build: (l, x) => {
    const lead = pick(l, 18, 28), gap = pick(l, 24, 40), move = jump(x + lead - 4, x + lead + 6 + gap, pick(l, 14, 22));
    ground(l, x, lead, BASE, l.turf);
    l.jumps.push(move);
    coinsOn(l, move, BASE, BASE, 3);
    return [lead + gap, (lead + gap) / SPEED];
  } },
  // Two to four islands, as wide and as high as each rolls, of turf or of stone.
  islands: { seconds: 4.25, build: (l, x) => {
    const count = pick(l, 2, 4);
    ground(l, x, 26, BASE, l.turf);
    let edge = x + 26, top = BASE;
    for (let i = 0; i <= count; i++) {
      const gap = pick(l, 20, 28), start = edge + gap, last = i === count;
      const width = pick(l, 14, 22), height = last ? BASE : BASE - pick(l, 0, 14);
      if (!last) ground(l, start, width, height, pick(l, 0, 2) ? l.turf : 'block', { tint: tint(l) });
      const move = across(edge - 4, edge, start, start + (last ? 8 : 6), top, height, 14);
      l.jumps.push(move);
      if (!last) coinsOn(l, move, top, height, 1);
      if (last) return [start - x, (start - x) / SPEED];
      edge = start + width;
      top = height;
    }
    return [0, 0];
  } },
  // The planks drop into the water behind her: as many as it rolls.
  bridge: { seconds: 2.85, build: (l, x) => {
    const planks = pick(l, 5, 9), width = pick(l, 12, 16), length = 26 + planks * width;
    ground(l, x, 26, BASE, l.turf);
    for (let i = 0; i < planks; i++) ground(l, x + 26 + i * width, width, BASE, 'wood', { thin: true, crumble: true });
    coinsAlong(l, x + 34, x + length - 8, BASE - 12, 5);
    return [length, length / SPEED];
  } },
  // In off the bank, across a pool as wide as it rolls, and out.
  swim: { seconds: 3.75, build: (l, x) => {
    const w = pick(l, 80, 120);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, w, SWIM_DEPTH, 'wood', { hidden: true });
    ground(l, x + 40 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'pool', x: x + 40, w, paint: paint(l) });
    l.jumps.push(jump(x + 24, x + 50, 10), jump(x + 30 + w, x + 56 + w, 16));
    const swum = timed(l, x + 50, x + 30 + w, 0.8, 'swim');
    coinsAlong(l, x + 60, x + 20 + w, SWIM_DEPTH - 8, 4);
    return [80 + w, (80 + w) / SPEED + swum];
  } },
  // Running flat out from a boulder that rolls after her, and over the gap it
  // drops into. Its ledge is its own, so nothing before it is in the way of it.
  boulder: { seconds: 3.85, build: (l, x) => {
    const w = pick(l, 120, 160), length = 110 + w;
    ground(l, x, 40 + w, BASE, l.turf);
    ground(l, x + 70 + w, 40, BASE, l.turf);
    l.props.push({ kind: 'boulder', x: x + 40, w, tint: tint(l) });
    const ran = timed(l, x + 50, x + 36 + w, 1.4, 'run');
    l.jumps.push(jump(x + 36 + w, x + 80 + w, pick(l, 18, 24)));
    coinsAlong(l, x + 70, x + w, BASE - 12, 4);
    return [length, length / SPEED + ran];
  } },
  // Over a moat as wide as it rolls on a drawbridge let down just in time, and
  // in at the gate.
  drawbridge: { seconds: 3, build: (l, x) => {
    const w = pick(l, 56, 80), material = tint(l);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, w, BASE, 'wood', { hidden: true });
    ground(l, x + 40 + w, 60, BASE, 'stone');
    l.props.push({ kind: 'drawbridge', x: x + 40, w, paint: paint(l), tint: material });
    coinsAlong(l, x + 48, x + 32 + w, BASE - 12, 3);
    return [100 + w, (100 + w) / SPEED];
  } },
} satisfies Record<string, Feature>;

// ---------- where they are now ----------

// A boulder rolls this far behind her, and drops into the gap ahead.
export const BOULDER_RADIUS = 12, BOULDER_BEHIND = 34;
export function boulderX(l: Level, prop: Of<'boulder'>) {
  return between(l.x - BOULDER_BEHIND, prop.x - 24, prop.x + prop.w + 15);
}
// The middle of it: up on its ledge, rolled off it, on the ground, and down
// into the gap, where it stays.
export function boulderY(l: Level, prop: Of<'boulder'>) {
  const x = boulderX(l, prop), rest = BASE - BOULDER_RADIUS;
  if (x < prop.x - 4) return rest - 30 + 30 * ((x - prop.x + 24) / 20) ** 2;
  return rest + Math.max(0, x - prop.x - prop.w) / 15 * 14;
}
