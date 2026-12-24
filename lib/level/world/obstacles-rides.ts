// Obstacles that carry her: on a raft, in a cart, along a wire, a rope, a rail
// or a loop, through a pipe, under a bunch of balloons.

import { between, pick } from './numbers';
import { climb, coin, coinsOn, DASH_PACE, ground, jump, paint, timed } from './pieces';
import { BASE, HERO_TALL, SPEED } from './sizes';
import type { Level } from './state';
import type { Feature, Of } from './types';

export type RideProp =
  | { kind: 'raft'; x: number; x0: number; x1: number; paint: number }
  | { kind: 'zip'; x: number; w: number; drop: number }
  // A rope from `y`, swung from `reach` before it to `reach` after; the
  // first of a row carries the timber they all hang from, `bar` long.
  | { kind: 'swing'; x: number; y: number; reach: number; length: number; bar: number; paint: number }
  // Rails at `y` from `x` for `w`, broken from `gap` for `gapW`.
  | { kind: 'minecart'; x: number; w: number; y: number; gap: number; gapW: number; paint: number }
  // A pipe on the ground, `bends` a flat list of where along it it starts to
  // bend up or down and to how high off the ground: [u, lift, u, lift, ...],
  // from [0, 0]. See pipeLift.
  // `valves` is how many wheels stand on it.
  | { kind: 'pipe'; x: number; w: number; paint: number; bends: number[]; valves: number }
  | { kind: 'rail'; x: number; w: number; y0: number; y1: number; paint: number }
  | { kind: 'loop'; x: number; r: number; paint: number };

// How high a mine cart's floor is over the ground it rolls on.
export const CART_FLOOR = 12;
export const CART_WIDTH_MINE = 24;
// A loop's radius at its least and most, and the pace that takes her round one
// in as long as it would at a run and a half.
export const LOOP_LEAST = 20, LOOP_MOST = 28;
const loopPace = (r: number) => 12 / (2 * Math.PI * r / 1.5);
// How high a pipe can lift off the ground, and how long a bend from one height
// to another is: a little longer than the rise, so no bend is much steeper than 45 degrees.
const PIPE_LIFTS = [0, 10, 18, 26, 34];
export const pipeBend = (from: number, to: number) => 12 + Math.abs(to - from);
// How high a pipe's underside is off the ground `u` along it: level along each
// run, and an S-bend from one run to the next, starting where its bend says.
export function pipeLift(prop: { bends: readonly number[] }, u: number) {
  let lift = 0;
  for (let k = 2; k < prop.bends.length; k += 2) {
    const start = prop.bends[k], to = prop.bends[k + 1], length = pipeBend(lift, to);
    if (u < start) return lift;
    if (u < start + length) return lift + (to - lift) * (1 - Math.cos(Math.PI * (u - start) / length)) / 2;
    lift = to;
  }
  return lift;
}

export const RIDES = {
  // ---------- over the water ----------

  // A river as wide as it rolls, crossed on a raft.
  raft: { seconds: 3.8, build: (l, x) => {
    const river = pick(l, 110, 160);
    ground(l, x, 26, BASE, l.turf);
    ground(l, x + 26, river, BASE, 'wood', { hidden: true });
    l.props.push({ kind: 'raft', x: x + 26 + river - 36, x0: x + 26, x1: x + 26 + river - 36, paint: paint(l) });
    l.zones.push({ x0: x + 26, x1: x + 26 + river, speed: 0.8, pose: 'run' });
    return [26 + river, 26 / SPEED + river / (SPEED * 0.8)];
  } },
  // Up the tower, then down the wire over the water: both as long as they roll.
  zip: { seconds: 3.3, build: (l, x) => {
    const tower = pick(l, 36, 46), rise = pick(l, 34, 50), span = pick(l, 110, 150), start = x + 36 + tower - 4, end = start + span;
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, tower, BASE - rise, 'wood');
    ground(l, end - 8, 16, BASE, l.turf);
    l.props.push({ kind: 'zip', x: start, w: span, drop: rise });
    const climbed = climb(l, x + 16, x + 36);
    l.jumps.push(jump(start, end, 0, 'hang'));
    l.zones.push({ x0: start, x1: end, speed: 1.6, pose: 'hang' });
    const length = end + 8 - x;
    return [length, (length - span) / SPEED + span / (SPEED * 1.6) + climbed];
  } },
  // A long gap, as long as it rolls, crossed slowly under a bunch of balloons.
  balloons: { seconds: 2.9, build: (l, x) => {
    const gap = pick(l, 90, 110), move = jump(x + 20, x + 32 + gap, pick(l, 24, 34), 'float');
    ground(l, x, 24, BASE, l.turf);
    l.jumps.push(move);
    l.zones.push({ x0: x + 20, x1: x + 32 + gap, speed: 0.75, pose: 'float' });
    coinsOn(l, move, BASE, BASE, 5);
    return [24 + gap, 20 / SPEED + (gap + 4) / (SPEED * 0.75)];
  } },
  // Over the water from rope to rope: two or three of them, as low as they roll.
  swings: { seconds: 3.8, build: (l, x) => {
    const count = pick(l, 2, 3), sag = pick(l, 13, 18), reach = 24, y = BASE - pick(l, 26, 34), length = (reach * reach + sag * sag) / (2 * sag), colour = paint(l);
    const end = 40 + 56 * (count - 1) + 48;
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + end + 22, 30, BASE, l.turf);
    // Each pivot is over the middle of its arc, as far above her paws as the
    // circle's centre is above her feet.
    for (let i = 0; i < count; i++) {
      l.props.push({ kind: 'swing', x: x + 64 + 56 * i, y: y + sag - length - HERO_TALL - 4, reach, length, bar: i ? 0 : 56 * (count - 1), paint: colour });
    }
    l.jumps.push({ ...jump(x + 24, x + 40, 6), to: y });
    for (let i = 0; i < count; i++) {
      const a = x + 40 + 56 * i;
      l.jumps.push({ ...jump(a, a + 48, sag, 'rope'), from: y, to: y });
      if (i < count - 1) l.jumps.push({ ...jump(a + 48, a + 56, 4), from: y, to: y });
      if (pick(l, 0, 3)) l.coins.push(coin(a + 24, y + sag - 12));
    }
    l.jumps.push({ ...jump(x + end, x + end + 28, 8), from: y });
    const swung = timed(l, x + 40, x + end, 1.2, 'rope');
    return [end + 52, (end + 52) / SPEED + swung];
  } },

  // ---------- on rails, and in or round pipes ----------

  // Into a mine cart, along the rails, over the break in them, and thrown out
  // at the buffers: each run of rail, and the break, as long as it rolls.
  minecart: { seconds: 3.35, build: (l, x) => {
    const deck = BASE - CART_FLOOR, first = pick(l, 80, 110), gap = pick(l, 24, 34), second = pick(l, 50, 70);
    const after = x + 30 + first + gap, buffers = after + second;
    ground(l, x, 30 + first, BASE, l.turf);
    ground(l, after, second + 40, BASE, l.turf);
    ground(l, x + 30, first, deck, 'wood', { hidden: true });
    ground(l, after, second, deck, 'wood', { hidden: true });
    l.props.push({ kind: 'minecart', x: x + 30, w: first + gap + second, y: BASE, gap: first, gapW: gap, paint: paint(l) });
    const leap = jump(after - gap - 6, after + 6, 14, 'surf');
    l.jumps.push(jump(x + 18, x + 40, 10), leap, jump(buffers - 12, buffers + 28, 20, 'spin'));
    const rode = timed(l, x + 40, buffers - 12, 1.8, 'surf');
    coinsOn(l, leap, deck, deck, 2);
    return [buffers + 40 - x, (buffers + 40 - x) / SPEED + rode];
  } },
  // Head first into a pipe, rattling along inside it, and out of the far end.
  // The pipe is as long as it rolls, and between its two ends it steps up
  // over whatever it rolls and down again, with valves on it.
  pipe: { seconds: 2.55, build: (l, x) => {
    const w = pick(l, 110, 150), bends: number[] = [0, 0];
    // Its ends lie on the ground; in between it bends up and down again, each
    // bend as long as PIPE_BEND says, with a straight run after it, and always
    // room left to bend back down to the ground before the far end.
    // It picks only among the heights it still has room for, and stops when
    // there are none, so it always bends at least once.
    let u = pick(l, 12, 20), lift = 0;
    for (;;) {
      const run = pick(l, 6, 20);
      const room = PIPE_LIFTS.filter(height => height !== lift && u + pipeBend(lift, height) + run + pipeBend(height, 0) <= w - 12);
      if (!room.length) break;
      const next = room[pick(l, 0, room.length - 1)];
      bends.push(u, next);
      u += pipeBend(lift, next) + run;
      lift = next;
    }
    if (lift) bends.push(u, 0);
    ground(l, x, w + 80, BASE, l.turf);
    l.props.push({ kind: 'pipe', x: x + 40, w, paint: paint(l), bends, valves: pick(l, 0, 2) });
    const dived = timed(l, x + 28, x + 44, DASH_PACE, 'dash') + timed(l, x + 44, x + 40 + w, 2, 'pipe');
    const shot = jump(x + 40 + w, x + 72 + w, pick(l, 14, 22), 'spin');
    l.jumps.push(shot);
    return [w + 80, (w + 80) / SPEED + dived];
  } },
  // Up onto a handrail and down it on her feet, sparks flying: as long and as
  // steep as it rolls.
  grind: { seconds: 2.9, build: (l, x) => {
    const w = pick(l, 100, 130), y0 = BASE - pick(l, 28, 38), y1 = BASE - pick(l, 8, 14), on = (u: number) => y0 + (y1 - y0) * u / w, end = x + 36 + w;
    ground(l, x, 82 + w, BASE, l.turf);
    l.props.push({ kind: 'rail', x: x + 36, w, y0, y1, paint: paint(l) });
    l.jumps.push(
      { ...jump(x + 16, x + 40, 10), to: on(4) },
      { ...jump(x + 40, end - 4, 0, 'grind'), from: on(4), to: on(w - 4) },
      { ...jump(end - 4, end + 26, 12, 'spin'), from: on(w - 4) },
    );
    const railed = timed(l, x + 40, end - 4, 1.5, 'grind');
    const n = pick(l, 0, 4);
    for (let i = 0; i < n; i++) { const u = Math.round(20 + (w - 40) * (n === 1 ? 0.5 : i / (n - 1))); l.coins.push(coin(x + 36 + u, on(u) - 12)); }
    return [82 + w, (82 + w) / SPEED + railed];
  } },
  // Round a loop as big as it rolls, upside down at the top of it.
  loop: { seconds: 3.85, build: (l, x) => {
    const r = pick(l, LOOP_LEAST, LOOP_MOST), at = x + pick(l, 50, 60), length = at - x + 64, pace = loopPace(r);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'loop', x: at, r, paint: paint(l) });
    l.jumps.push({ ...jump(at - 6, at + 6, r, 'loop'), from: BASE, to: BASE });
    const looped = timed(l, at - 6, at + 6, pace, 'loop');
    if (pick(l, 0, 2)) l.coins.push(coin(at, BASE - 2 * r + 14));
    return [length, length / SPEED + looped];
  } },
} satisfies Record<string, Feature>;

// ---------- where they are now ----------

// The left end of the mine cart she rides along in.
export function cartX(l: Level, prop: Of<'minecart'>) {
  return between(l.x - 12, prop.x - 2, prop.x + prop.w - CART_WIDTH_MINE);
}
