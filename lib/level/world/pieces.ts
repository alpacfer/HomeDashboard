// What every section is laid out of: ground, jumps, vaults, climbs, dashes,
// springs, coins. Each lays down the piece and the move that clears it, and
// the ones with a pace of their own return the seconds they take over running
// the same ground, which is how the generator keeps the time.

import { thingGrip, thingSize } from '@/lib/level/art';
import { pick } from './numbers';
import { SPEED } from './sizes';
import type { Level } from './state';
import type { Coin, Ground, GroundSkin, Jump, Pose, Prop, Thing, ThingClass } from './types';

export type PieceProp =
  | { kind: 'spring'; x: number; y: number }
  // Hung across her way at head height: dashed under. `y` is its underside.
  | { kind: 'beam'; x: number; w: number; y: number; skin: number };

// ---------- ground ----------

export function ground(l: Level, x: number, w: number, top: number, skin: GroundSkin, extra: Partial<Ground> = {}) {
  l.grounds.push({ x, w, top, skin, night: false, hidden: false, thin: false, crumble: false, fall: 0, tint: 0, ...extra });
}
// The surface under a point: the highest ground there, or far below the
// screen where there is none.
export const NOTHING = 400;
export function surfaceAt(l: Level, x: number) {
  let y = NOTHING;
  for (const piece of l.grounds) if (x >= piece.x && x < piece.x + piece.w && piece.top < y) y = piece.top;
  return y;
}

// ---------- jumps ----------

export const jump = (x0: number, x1: number, h: number, pose: Pose = 'run'): Jump => ({ x0, x1, h, pose, y0: 0, y1: 0, up: 0, down: 0 });
// Off an edge at `edge` and `drop` pixels down, from a take-off before it:
// high enough that her feet are never more than a pixel into what she is
// leaving, wherever along it a frame finds her.
export function offEdge(x0: number, edge: number, x1: number, drop: number, least = 3) {
  const p = (edge - x0) / (x1 - x0);
  return jump(x0, x1, Math.max(least, Math.ceil((drop * p - 1) / (4 * p * (1 - p)))));
}
// A hop from `x0` to `x1` between two grounds `y0` and `y1`, that leaves the
// first at its edge `leave` and reaches the second at its edge `reach`: high
// enough that her feet are never more than a pixel into the one she leaves,
// and clear the corner of the one she reaches by three.
export function across(x0: number, leave: number, reach: number, x1: number, y0: number, y1: number, least = 12) {
  const span = x1 - x0, p = (leave - x0) / span, q = (reach - x0) / span;
  const off = p > 0 && p < 1 ? ((y1 - y0) * p - 1) / (4 * p * (1 - p)) : 0;
  const on = q > 0 && q < 1 ? ((y0 - y1) * (1 - q) + 3) / (4 * q * (1 - q)) : 0;
  return jump(x0, x1, Math.max(least, Math.ceil(off), Math.ceil(on)));
}

// ---------- over a thing, and up a ledge ----------

// How far before a thing she is flat out over it and how far past it she
// still is, from its edges: the room her body takes, her chest first and her
// tucked feet last.
export const VAULT_BEHIND = 8, VAULT_AHEAD = 5;
// A vault keeps her speed and adds to it: it is quicker than the run up to it.
export const VAULT_PACE = 1.3;
// Where across the top her paws let go, and how far the push lifts her after.
export const VAULT_PLANT = 0.64;
export const VAULT_PUSH = 3;
// Over a thing with her paws on top of it. The arc rises to the thing's own
// height and no higher, holds there while her paws are on it, lifts a little
// as she pushes off, and comes down. `pace` is the pace she is already going
// at. Returns the seconds it takes over running the same ground: fewer.
export function vault(l: Level, over: Thing, pace = 1) {
  const size = thingSize(over.cls, over.skin), half = Math.ceil(size.width / 2), h = size.height + 1;
  const up = Math.max(10, Math.round(h * 0.55)), down = Math.max(14, Math.round(h * 0.6));
  const x0 = over.x - half - VAULT_BEHIND - up, x1 = over.x + half + VAULT_AHEAD + down;
  l.jumps.push({ ...jump(x0, x1, h, 'vault'), up, down });
  l.zones.push({ x0, x1, speed: pace * VAULT_PACE, pose: 'vault' });
  return (x1 - x0) / (SPEED * pace * VAULT_PACE) - (x1 - x0) / (SPEED * pace);
}
// Over a thing that stands still: vaulted if it can be held, and jumped from
// `x0` to `x1` if it cannot -- a creature, or a cactus. Returns the seconds it
// takes over running the same ground.
export function clear(l: Level, over: Thing, x0: number, x1: number, h: number, pace = 1) {
  if (thingGrip(over.cls, over.skin)) return vault(l, over, pace);
  l.jumps.push(jump(x0, x1, h));
  return 0;
}
// A ledge is caught `GRAB` short of its face, her feet `HANG` below its top.
// She hangs there a beat and is then over the edge at a crawl: the pull up.
export const HANG = 11;
export const GRAB = 5;
export const HANG_SECONDS = 0.1;
export const CLIMB_PACE = 0.31;
// The least a ledge rises above her for it to be climbed, not jumped onto.
export const CLIMB_RISE = 16;
// Up a ledge whose face is at `wall`, from a take-off at `from`: the leap, the
// beat hanging from its lip, and the pull up. Returns the seconds it takes
// over running the same ground.
export function climb(l: Level, from: number, wall: number) {
  l.jumps.push(jump(from, wall, 0, 'climb'));
  l.holds.push({ x: wall - GRAB, seconds: HANG_SECONDS, hidden: false });
  l.zones.push({ x0: wall - GRAB, x1: wall, speed: CLIMB_PACE, pose: 'climb' });
  return HANG_SECONDS + GRAB / (SPEED * CLIMB_PACE) - GRAB / SPEED;
}

// ---------- a pace of her own: dashes, slides, rides ----------

// A stretch from `x0` to `x1` taken at a pace of its own, in a pose of its own.
// Returns the seconds it takes over running it.
export function timed(l: Level, x0: number, x1: number, speed: number, pose: Pose) {
  l.zones.push({ x0, x1, speed, pose });
  return (x1 - x0) / (SPEED * speed) - (x1 - x0) / SPEED;
}
// A dash is low and quick: under anything hung or flying at head height.
export const DASH_PACE = 1.7;
// The underside of what she dashes under, above the ground she is on: clear
// of her dash (DASH_HEIGHT and its outline), into her when she stands.
export const DUCK_CLEAR = 17;
// A dash under something met at `at`: low from a little before it to a little
// after, at `pace`. Returns how far the dash goes.
export const DASH_BEFORE = 34, DASH_AFTER = 30;
export function dash(l: Level, at: number, pace = DASH_PACE, before = DASH_BEFORE, after = DASH_AFTER, pose: Pose = 'dash') {
  l.zones.push({ x0: at - before, x1: at + after, speed: pace, pose });
  return before + after;
}
// Lay down running time: `length` pixels at `speed` times the usual pace.
export function run(l: Level, length: number, speed = 1) {
  l.genT += length / (SPEED * speed);
}

// ---------- things, and what is hung or flies at her ----------

export function thing(l: Level, x: number, y: number, cls: ThingClass, extra: Partial<Thing> = {}): Thing {
  return {
    kind: 'thing', x, y, cls, skin: pick(l, 0, 999), ramp: pick(l, 0, 999), squashAt: null, wiggle: cls === 'critter' || cls === 'flyer',
    rush: 0, reach: FLYER_REACH, swoop: 0, carried: null, drone: false, asleep: false, ...extra,
  };
}
// How far ahead of where it is met a thing that comes at her starts from.
export const FLYER_REACH = 220;
// A flyer at head height, met at `x` over ground at `top`: it comes in from
// high up or straight along, fast or hovering.
export function flyer(l: Level, x: number, top: number) {
  const rush = [0, 0.6, 1, 1.5][pick(l, 0, 3)];
  return thing(l, x, top - DUCK_CLEAR, 'flyer', { rush, swoop: rush ? [0, 0.3, 0.5][pick(l, 0, 2)] : 0 });
}
// Something hung at head height across `w` of the way.
export function beam(l: Level, x: number, w: number, top: number): Prop {
  return { kind: 'beam', x, w, y: top - DUCK_CLEAR, skin: pick(l, 0, 999) };
}
// A spring is hopped onto, not walked into: a short jump lands her on its pad,
// and the jump the caller pushes next starts from there.
export const SPRING_HEIGHT = 7;
export function spring(l: Level, x: number, y: number) {
  l.props.push({ kind: 'spring', x, y });
  ground(l, x - 4, 8, y - SPRING_HEIGHT, 'grass', { hidden: true });
  l.jumps.push(jump(x - 24, x, 12));
}

// ---------- coins ----------

export const coin = (x: number, y: number): Coin => ({ x, y, taken: false, takenAt: 0 });
// Where a coin hangs over a thing: in the way of the vault, or `jumped` up in
// the way of the jump.
export const coinOver = (over: Thing, jumped: number) => coin(over.x, over.y - (thingGrip(over.cls, over.skin) ? thingSize(over.cls, over.skin).height + 13 : jumped));
// Coins strung along a jump from `y0` to `y1`, where she will pass through
// them: as many as `most`, evenly along it.
export function coinsOn(l: Level, move: Jump, y0: number, y1: number, most = 3) {
  const n = pick(l, 0, most);
  for (let i = 0; i < n; i++) {
    const p = (i + 1) / (n + 1);
    l.coins.push(coin(Math.round(move.x0 + (move.x1 - move.x0) * p), Math.round(y0 + (y1 - y0) * p - 4 * move.h * p * (1 - p) - 12)));
  }
}
// Coins along the ground where she runs or dashes, `y` over it: none, or a
// few, evenly from `x0` to `x1`.
export function coinsAlong(l: Level, x0: number, x1: number, y: number, most = 4) {
  const n = pick(l, 0, most);
  for (let i = 0; i < n; i++) l.coins.push(coin(Math.round(x0 + (x1 - x0) * (n === 1 ? 0.5 : i / (n - 1))), y));
}

// ---------- the rules that make every obstacle a different one ----------

// No obstacle is laid the same twice in ten minutes. Each rolls its own
// layout -- how many of a thing, how high, how far apart, how long -- inside
// rules that keep it clearable, and its own paint, from these:
// PAINTS colourways (green, red, blue, yellow, steel, purple, pink, orange),
// TINTS materials for what is built (brick, stone, sandstone, mossy stone,
// red brick, dark stone) and ROOF_TINTS for tiles. The drawing has one of
// each, and a test holds the two to the same count.
export const PAINTS = 8, TINTS = 6, ROOF_TINTS = 4;
export const paint = (l: Level) => pick(l, 0, PAINTS - 1);
export const tint = (l: Level) => pick(l, 0, TINTS - 1);
