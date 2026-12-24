// Obstacles that are something in her way: standing there, running at her,
// flying at her head, or hung or built too low to run under.

import { SKINS, thingGrip } from '@/lib/level/art';
import { asleepAt } from './events';
import { pick } from './numbers';
import { beam, clear, coin, coinOver, coinsAlong, dash, DASH_AFTER, DASH_BEFORE, DASH_PACE, flyer, ground, jump, paint, thing, timed, vault } from './pieces';
import { BASE, SPEED } from './sizes';
import type { Level } from './state';
import type { Feature, Of } from './types';

export type ThingsProp =
  // A shelter with a departure board on its roof, too low to run under.
  // `livery` is which of the watched boards it is, for its line's colour.
  | { kind: 'gantry'; x: number; w: number; line: string; destination: string; clock: string; livery: number; paint: number }
  // A low roof over a stretch of ground, dashed through.
  | { kind: 'tunnel'; x: number; w: number; skin: number }
  | { kind: 'wrecking'; x: number; y: number; length: number; paint: number };

// She slows to this on her toes past a creature asleep.
const TIPTOE_PACE = 0.8;
// The colour of a sign for no line in particular: past the three the boards have.
export const LIVERY_NONE = 4;
export const WRECK_LENGTH = 70;
export const WRECK_BALL = 9;

export const THINGS = {
  // ---------- on the ground: jumped or vaulted ----------

  // Something low in the way: a creature is jumped, furniture vaulted.
  // Late at night a creature is asleep, and she goes over it on her toes.
  hop: { seconds: 62 / (SPEED * TIPTOE_PACE) + 0.01, build: (l, x, facts) => {
    const at = pick(l, 28, 32), standing = thing(l, x + at, BASE, pick(l, 0, 1) ? 'critter' : 'low');
    ground(l, x, 62, BASE, l.turf);
    l.props.push(standing);
    if (pick(l, 0, 3)) l.coins.push(coinOver(standing, 44));
    const cleared = clear(l, standing, x + at - 26, x + at + 26, pick(l, 30, 34));
    if (standing.cls !== 'critter' || !asleepAt(facts.clock)) return [62, 62 / SPEED + cleared];
    standing.asleep = true;
    standing.wiggle = false;
    return [62, 62 / SPEED + cleared + timed(l, x, x + 62, TIPTOE_PACE, 'tiptoe')];
  } },
  // Something tall: up it and over with her paws on its top.
  vault: { seconds: 1.2, build: (l, x) => {
    const standing = thing(l, x + pick(l, 32, 35), BASE, 'tall');
    ground(l, x, 70, BASE, l.turf);
    l.props.push(standing);
    if (pick(l, 0, 3)) l.coins.push(coinOver(standing, 58));
    return [70, 70 / SPEED + clear(l, standing, x + 4, x + 64, 44)];
  } },
  // Two or three things to vault, one after the other, without breaking stride.
  hurdles: { seconds: 3.3, build: (l, x) => {
    const lows = SKINS.low.map((_, skin) => skin).filter(skin => thingGrip('low', skin));
    const count = pick(l, 2, 3), gaps = Array.from({ length: count - 1 }, () => pick(l, 58, 68));
    const length = 30 + gaps.reduce((sum, gap) => sum + gap, 0) + 32;
    let seconds = length / SPEED, at = x + 30;
    ground(l, x, length, BASE, l.turf);
    for (let i = 0; i < count; i++) {
      const standing = thing(l, at, BASE, 'low', { skin: lows[pick(l, 0, lows.length - 1)] });
      l.props.push(standing);
      seconds += vault(l, standing);
      if (pick(l, 0, 2)) l.coins.push(coinOver(standing, 0));
      at += gaps[i] ?? 0;
    }
    return [length, seconds];
  } },
  // She lands on it, it flattens, and she bounces on: off one, or two in a row.
  stomp: { seconds: 2.1, build: (l, x) => {
    const count = pick(l, 1, 2), length = count === 1 ? 84 : 124;
    ground(l, x, length, BASE, l.turf);
    l.jumps.push(jump(x + 10, x + 42, pick(l, 18, 22)));
    for (let i = 0; i < count; i++) {
      const at = x + 42 + i * 40;
      ground(l, at - 8, 16, BASE - 9, 'grass', { hidden: true });
      l.props.push(thing(l, at, BASE, 'critter', { squashAt: at - 2, wiggle: false }));
      l.jumps.push(jump(at, i === count - 1 ? at + 34 : at + 40, pick(l, 20, 26)));
    }
    return [length, length / SPEED];
  } },
  // A creature that sees her coming and runs at her: jumped as it passes under.
  charge: { seconds: 84 / (SPEED * TIPTOE_PACE) + 0.01, build: (l, x, facts) => {
    const asleep = asleepAt(facts.clock), rush = [0.7, 0.95, 1.2][pick(l, 0, 2)];
    ground(l, x, 84, BASE, l.turf);
    l.props.push(thing(l, x + 44, BASE, 'critter', { rush: asleep ? 0 : rush, reach: 40, asleep, wiggle: !asleep }));
    l.jumps.push(jump(x + 18, x + 70, pick(l, 28, 34)));
    if (pick(l, 0, 3)) l.coins.push(coin(x + 44, BASE - 44));
    return [84, 84 / SPEED + (asleep ? timed(l, x, x + 84, TIPTOE_PACE, 'tiptoe') : 0)];
  } },

  // ---------- at her head: dashed under ----------

  // A departure sign hung too low to run under.
  gantry: { seconds: 2.9, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null, w = pick(l, 150, 190);
    ground(l, x, w + 24, BASE, l.turf);
    l.props.push({
      kind: 'gantry', x: x + 12, w, line: board?.line ?? 'BUS', destination: board?.destination ?? '', livery: board ? facts.boards.indexOf(board) : LIVERY_NONE,
      clock: board?.times.find(time => !time.cancelled)?.clock ?? '--:--', paint: paint(l),
    });
    // Under it on her back, or in one low dash.
    const pace = pick(l, 0, 1) ? 1.25 : DASH_PACE;
    l.zones.push({ x0: x + 6, x1: x + w + 18, speed: pace, pose: pace === DASH_PACE ? 'dash' : 'slide' });
    coinsAlong(l, x + 24, x + w, BASE - 8, 4);
    return [w + 24, 12 / SPEED + (w + 12) / (SPEED * pace)];
  } },
  // Something flying at her head: under it in a dash, through a line of coins.
  swoop: { seconds: 1.25, build: (l, x) => {
    const at = x + pick(l, 50, 66);
    ground(l, x, 100, BASE, l.turf);
    l.props.push(flyer(l, at, BASE));
    const dashed = dash(l, at);
    coinsAlong(l, at - 24, at + 24, BASE - 8, 4);
    return [100, (100 - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Something hung across the way: a log, a pipe, a sign, bunting, a branch.
  hung: { seconds: 1.45, build: (l, x) => {
    const w = pick(l, 12, 30), length = 44 + w + 50;
    ground(l, x, length, BASE, l.turf);
    l.props.push(beam(l, x + 44, w, BASE));
    const dashed = dash(l, x + 44, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    coinsAlong(l, x + 30, x + 44 + w + 10, BASE - 8, 3);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A low roof over the ground -- a hollow log, a drain, a hedge -- dashed through.
  tunnel: { seconds: 2, build: (l, x) => {
    const w = pick(l, 60, 110), length = 40 + w + 40;
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'tunnel', x: x + 40, w, skin: pick(l, 0, 999) });
    const dashed = dash(l, x + 40, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    coinsAlong(l, x + 44, x + 36 + w, BASE - 8, 4);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A flock of two or three, each high (dashed under) or coming down to land
  // (jumped), in whatever order it rolls.
  flock: { seconds: 3.6, build: (l, x) => {
    const count = pick(l, 2, 3), high = Array.from({ length: count }, () => pick(l, 0, 1) === 1);
    // How far apart two have to be for the move under one to end before the next begins.
    const room = (a: boolean, b: boolean) => (a ? DASH_AFTER : 26) + (b ? DASH_BEFORE : 26);
    let at = x + 50, dashed = 0;
    for (let i = 0; i < count; i++) {
      if (i) at += room(high[i - 1], high[i]) + pick(l, 4, 10);
      if (high[i]) {
        l.props.push(flyer(l, at, BASE));
        dashed += dash(l, at);
      } else {
        l.props.push(thing(l, at, BASE, 'flyer', { rush: 0.5, swoop: 0.4 }));
        l.jumps.push(jump(at - 26, at + 26, 28));
      }
    }
    const length = at + 40 - x;
    ground(l, x, length, BASE, l.turf);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Under a wrecking ball as it swings at her.
  wrecking: { seconds: 2.3, build: (l, x) => {
    const at = pick(l, 70, 90), length = at + pick(l, 66, 72);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'wrecking', x: x + at, y: BASE - 96, length: WRECK_LENGTH, paint: paint(l) });
    const dashed = dash(l, x + at);
    coinsAlong(l, x + at - 20, x + at + 20, BASE - 8, 3);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
} satisfies Record<string, Feature>;

// ---------- where they are now ----------

// A wrecking ball's angle from straight down: swinging at her, and at the
// bottom of its swing as she passes under it.
export function wreckAngle(l: Level, prop: Of<'wrecking'>) {
  return -0.9 * Math.sin((l.x - prop.x) / 22);
}
