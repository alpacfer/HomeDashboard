// Obstacles that throw her: out of a barrel, off a spring, a seesaw, a steam
// vent, a crab's back or a pogo stick.

import { between, pick, smoothStep } from './numbers';
import { across, coin, coinsOn, ground, jump, offEdge, paint, spring, timed, tint } from './pieces';
import { BASE, SPEED } from './sizes';
import type { Level } from './state';
import type { Feature, Of, Pose } from './types';

export type ThrowProp =
  | { kind: 'barrel'; x: number; paint: number }
  | { kind: 'spikes'; x: number; w: number; skin: number }
  // Words in the air over an obstacle. With a `line` it is a sign for that
  // bus: its number in its colour, and `text` is where it is going.
  | { kind: 'tag'; x: number; y: number; text: string; line?: string; livery?: number }
  // A seesaw on its pivot at `x`, a sack dropped on it for `seconds`.
  | { kind: 'seesaw'; x: number; seconds: number; paint: number }
  // A barrel she is fired from, standing at `y`, pointed `aim` from up.
  | { kind: 'blaster'; x: number; y: number; aim: number; paint: number }
  | { kind: 'vent'; x: number; lift: boolean }
  | { kind: 'crab'; x: number; w: number; paint: number }
  | { kind: 'pogo'; x: number; w: number; paint: number };

// How long a seesaw takes to throw her.
const SEESAW_SECONDS = 0.5;
export const CRAB_TALL = 18;
// Coins set out as a digit, three wide and five tall.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

export const THROWS = {
  // ---------- once ----------

  // Into the barrel, a pause, and out over the spikes in one long arc.
  cannon: { seconds: 3.65, build: (l, x) => {
    const bed = pick(l, 70, 110), land = x + 44 + bed + 16, length = 44 + bed + 32;
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'barrel', x: x + 18, paint: paint(l) }, { kind: 'spikes', x: x + 44, w: bed, skin: pick(l, 0, 999) });
    l.holds.push({ x: x + 18, seconds: 0.5, hidden: true });
    const shot = jump(x + 18, land, pick(l, 50, 64), 'spin');
    l.jumps.push(shot);
    coinsOn(l, shot, BASE, BASE, 4);
    return [length, length / SPEED + 0.5];
  } },
  // A spring throws her through the minutes to the next bus, set out in coins.
  minutes: { seconds: 2.2, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    const next = board?.times.find(time => !time.cancelled), lead = pick(l, 22, 40), mid = x + lead + 40;
    ground(l, x, lead + 92, BASE, l.turf);
    spring(l, x + lead, BASE);
    if (board) l.props.push({ kind: 'tag', x: mid, y: BASE - 112, text: board.destination, line: board.line, livery: facts.boards.indexOf(board) }, { kind: 'tag', x: mid, y: BASE - 42, text: 'MIN' });
    l.jumps.push(jump(x + lead, x + lead + 80, 58));
    const digits = next ? String(Math.min(99, next.minutes)) : '';
    [...digits].forEach((digit, index) => {
      const left = mid - (digits.length * 28 - 12) / 2 + index * 28;
      for (let cell = 0; cell < 15; cell++) {
        if (DIGITS[Number(digit)][cell] === '1') l.coins.push(coin(left + (cell % 3) * 8, BASE - 88 + Math.floor(cell / 3) * 8));
      }
    });
    return [lead + 92, (lead + 92) / SPEED];
  } },
  // Onto the low end of a seesaw; a sack drops on the other, and up she goes
  // onto a ledge as high and as wide as it rolls.
  seesaw: { seconds: 3.95, build: (l, x) => {
    const rise = pick(l, 40, 56), width = pick(l, 34, 46), end = x + 120 + width;
    ground(l, x, 120, BASE, l.turf);
    ground(l, x + 36, 10, BASE - 4, 'wood', { hidden: true });
    ground(l, x + 120, width, BASE - rise, 'block', { tint: tint(l) });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'seesaw', x: x + 60, seconds: SEESAW_SECONDS, paint: paint(l) });
    l.jumps.push(jump(x + 16, x + 40, 12));
    l.holds.push({ x: x + 40, seconds: SEESAW_SECONDS, hidden: false, pose: 'brace' });
    const thrown = { ...across(x + 40, x + 46, x + 120, x + 130, BASE - 19, BASE - rise, rise), from: BASE - 19, pose: 'spin' as Pose };
    l.jumps.push(thrown, offEdge(end - 4, end, end + 26, rise, 8));
    coinsOn(l, thrown, BASE - 19, BASE - rise, 3);
    return [160 + width, (160 + width) / SPEED + SEESAW_SECONDS];
  } },
  // From barrel to barrel: into one on the ground, out of it into one in the
  // air as high as it rolls, and out of that over the water.
  barrels: { seconds: 4.3, build: (l, x) => {
    const high = BASE - pick(l, 42, 56), at = x + pick(l, 92, 108), colour = paint(l);
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 170, 40, BASE, l.turf);
    l.props.push({ kind: 'blaster', x: x + 18, y: BASE, aim: 0.6 + pick(l, 0, 3) * 0.08, paint: colour }, { kind: 'blaster', x: at, y: high + 11, aim: 0.9 + pick(l, 0, 3) * 0.1, paint: pick(l, 0, 1) ? colour : paint(l) });
    l.holds.push({ x: x + 18, seconds: 0.4, hidden: true }, { x: at, seconds: 0.35, hidden: true });
    l.jumps.push({ ...jump(x + 18, at, 30, 'spin'), to: high }, { ...jump(at, x + 190, 24, 'spin'), from: high });
    return [210, 210 / SPEED + 0.75];
  } },
  // Over one or two steam vents, and up on the last onto a ledge as high as it rolls.
  vents: { seconds: 3.95, build: (l, x) => {
    const hops = pick(l, 1, 2), rise = pick(l, 34, 46), width = pick(l, 30, 36);
    let at = x + 30;
    for (let i = 0; i < hops; i++) {
      l.props.push({ kind: 'vent', x: at, lift: false });
      const move = jump(at - 16, at + 16, pick(l, 18, 22));
      l.jumps.push(move);
      if (pick(l, 0, 1)) l.coins.push(coin(at, BASE - 40));
      at += pick(l, 42, 46);
    }
    const ledge = at + 16, end = ledge + width;
    ground(l, x, end + 36 - x, BASE, l.turf);
    ground(l, ledge, width, BASE - rise, 'block', { tint: tint(l) });
    l.props.push({ kind: 'vent', x: at, lift: true });
    l.jumps.push(jump(at - 12, at + 28, 10, 'lift'), offEdge(end - 4, end, end + 26, rise, 8));
    const lifted = timed(l, at - 12, at + 28, 0.6, 'lift');
    return [end + 36 - x, (end + 36 - x) / SPEED + lifted];
  } },

  // ---------- over and over ----------

  // A crab: two to four bounces on its shell and it gives up.
  crab: { seconds: 3.35, build: (l, x) => {
    const count = pick(l, 2, 4), last = x + 50 + 30 * (count - 1);
    ground(l, x, last + 60 - x, BASE, l.turf);
    for (let i = 0; i < count; i++) ground(l, x + 44 + 30 * i, 12, BASE - CRAB_TALL, 'wood', { hidden: true });
    l.props.push({ kind: 'crab', x: x + 50, w: 30 * (count - 1), paint: paint(l) });
    l.jumps.push(jump(x + 20, x + 50, 20));
    for (let i = 1; i < count; i++) l.jumps.push(jump(x + 20 + 30 * i, x + 50 + 30 * i, pick(l, 24, 28)));
    l.jumps.push(jump(last, last + 40, 16, 'spin'));
    return [last + 60 - x, (last + 60 - x) / SPEED];
  } },
  // A pogo stick, over two to four beds of spikes, fire or brambles, each as
  // wide as it rolls and each its own.
  pogo: { seconds: 3.95, build: (l, x) => {
    const beds = pick(l, 2, 4), last = 56 + 40 * beds, same = pick(l, 0, 1) ? pick(l, 0, 999) : null;
    ground(l, x, last + 20, BASE, l.turf);
    l.props.push({ kind: 'pogo', x: x + 20, w: last - 20, paint: paint(l) });
    // A bed is no wider than the stride over it leaves clear of the stick.
    for (let i = 0; i < beds; i++) { const w = pick(l, 12, 20); l.props.push({ kind: 'spikes', x: x + 46 + 40 * i + pick(l, 0, 20 - w), w, skin: same ?? pick(l, 0, 999) }); }
    const stops = [20, 36, ...Array.from({ length: beds }, (_, i) => 76 + 40 * i), last];
    for (let i = 0; i < stops.length - 1; i++) l.jumps.push(jump(x + stops[i], x + stops[i + 1], i && i < stops.length - 2 ? pick(l, 20, 24) : 10, 'pogo'));
    for (let i = 0; i < beds; i++) if (pick(l, 0, 2)) l.coins.push(coin(x + 56 + 40 * i, BASE - 34));
    return [last + 20, (last + 20) / SPEED];
  } },
} satisfies Record<string, Feature>;

// ---------- where they are now ----------

// A crab keeps under her while she bounces on it, and stays where it gives up.
export function crabX(l: Level, prop: Of<'crab'>) {
  return between(l.x, prop.x, prop.x + prop.w);
}
// Whether she is waiting on the low end of one, and where her feet are on it.
export function onSeesaw(l: Level) {
  return l.holdPose === 'brace' && l.props.some(prop => prop.kind === 'seesaw' && prop.x - 20 === l.x);
}

export function seesawHeight(left: number) {
  return BASE - 4 - 15 * smoothStep(1 - left / 0.16);
}
