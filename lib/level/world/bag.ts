// A stretch of the bag: obstacle after obstacle until the time is used up,
// with a breather on the flat after each, and none that looks like one laid in
// the last ten minutes. What the obstacles are is in obstacles.ts.

import { RAMPS, SKINS } from '@/lib/level/art';
import type { LevelFacts } from '@/lib/level/facts';
import { gearFor, habit } from './events';
import { pick, shuffle } from './numbers';
import { FEATURE_NAMES, FEATURES } from './obstacles';
import { ground } from './pieces';
import { BASE, BREATHER, REMEMBER, SPEED } from './sizes';
import type { Level } from './state';

// The shortest stretch, in seconds, that has something for her to find.
const GEAR_STRETCH = 6;
// How many times an obstacle that would look like one laid in the last
// REMEMBER seconds is rolled again.
const REROLLS = 12;

// What an obstacle laid from `x` looks like, as one string: everything it put
// down that can be seen -- ground, props, coins and the moves she makes --
// measured from `x`, so two obstacles with the same string are the same to
// whoever is watching. A creature or a piece of furniture is the drawing and
// the ramp it is drawn in, not the numbers that chose them.
export function lookOf(l: Level, x: number, from: readonly number[]) {
  const parts: string[] = [];
  for (const piece of l.grounds.slice(from[0])) if (!piece.hidden) parts.push('g' + (piece.x - x) + ',' + piece.w + ',' + piece.top + piece.skin + piece.tint + (piece.thin ? 't' : ''));
  for (const prop of l.props.slice(from[1])) {
    const fields: string[] = [prop.kind];
    if (prop.kind === 'pet-nest') fields.push(prop.encounter.pet, String(prop.encounter.color));
    for (const [key, value] of Object.entries(prop)) {
      if (key === 'kind' || value === null || typeof value === 'object' && !Array.isArray(value)) continue;
      if (prop.kind === 'thing' && key === 'skin') fields.push(SKINS[prop.cls][prop.skin % SKINS[prop.cls].length].name);
      else if (prop.kind === 'thing' && key === 'ramp') fields.push(String(prop.ramp % RAMPS.length));
      else fields.push(typeof value === 'number' && (key === 'x' || key === 'x0' || key === 'x1' || key === 'squashAt') ? String(Math.round(value - x)) : String(value));
    }
    parts.push(fields.join(','));
  }
  for (const piece of l.coins.slice(from[2])) parts.push('c' + Math.round(piece.x - x) + ',' + Math.round(piece.y));
  for (const zone of l.zones.slice(from[5])) parts.push(zone.pose + Math.round(zone.x1 - zone.x0));
  return parts.join('|');
}
// Lays obstacle `index` at `x`, `at` seconds into the level, rolling it
// again while it would look like one laid in the last REMEMBER seconds.
function lay(l: Level, index: number, x: number, facts: LevelFacts, at: number) {
  const name = FEATURE_NAMES[index], from = [l.grounds.length, l.props.length, l.coins.length, l.jumps.length, l.holds.length, l.zones.length];
  if (l.recent.length && l.recent[0].at < at - REMEMBER) l.recent = l.recent.filter(seen => seen.at >= at - REMEMBER);
  for (let tries = 0; ; tries++) {
    const made = FEATURES[name].build(l, x, facts), key = name + ':' + lookOf(l, x, from);
    if (tries < REROLLS && l.recent.some(seen => seen.key === key)) {
      l.grounds.length = from[0]; l.props.length = from[1]; l.coins.length = from[2];
      l.jumps.length = from[3]; l.holds.length = from[4]; l.zones.length = from[5];
      continue;
    }
    l.recent.push({ key, at });
    return made;
  }
}

// Which obstacle is next: the first one waiting in the bag that fits. Nothing
// waiting fits: anything that does is better than running on the flat, and any
// of them rather than the same one every time.
function draw(l: Level, fits: (index: number) => boolean): number | undefined {
  const at = l.bag.findIndex(fits);
  if (at >= 0) return l.bag.splice(at, 1)[0];
  const others = FEATURE_NAMES.map((_, index) => index).filter(fits);
  return others.length ? others[pick(l, 0, others.length - 1)] : undefined;
}

// A stretch of obstacles that takes `seconds` to run. The bag is shuffled and
// emptied before it is refilled, so nothing comes back until all have been;
// one that does not fit what is left of the stretch waits in the bag.
export function genStretch(l: Level, seconds: number, facts: LevelFacts) {
  let x = l.genX, left = seconds;
  // Found gear lies on the first flat ground of the stretch.
  const found = seconds >= GEAR_STRETCH ? gearFor(l, x, facts) : null;
  let placed = false;
  if (found) l.props.push(found);
  // After each obstacle, a breather on the flat, and on it now and then a habit.
  const breathe = () => {
    const flat = pick(l, 28, 40);
    ground(l, x, flat, BASE, l.turf);
    if (found && !placed) { found.x = x + 4; placed = true; }
    left -= flat / SPEED;
    left -= habit(l, x + Math.round(flat / 2), left, facts);
    x += flat;
  };
  for (;;) {
    if (!l.bag.length) l.bag = shuffle(l, FEATURE_NAMES.map((_, index) => index));
    const fits = (index: number) => {
      const feature = FEATURES[FEATURE_NAMES[index]];
      return feature.seconds + BREATHER <= left && (feature.theme === undefined || feature.theme === l.theme);
    };
    // One wished for comes up wherever it fits, and the bag waits.
    const wished = FEATURE_NAMES.indexOf(l.wish.pet || l.wish.petRoute ? 'pet-nest' : l.wish.wardrobe ? 'wardrobe' : l.wish.obstacle ?? '');
    const next = wished >= 0 && fits(wished) ? wished : draw(l, fits);
    if (next === undefined) break;
    const [length, took] = lay(l, next, x, facts, l.genT + seconds - left);
    x += length;
    left -= took;
    breathe();
  }
  const rest = Math.max(0, Math.round(left * SPEED));
  ground(l, x, rest, BASE, l.turf);
  if (found && !placed) found.x = x + 4;
  l.genT += seconds - left + rest / SPEED;
  l.genX = x + rest;
  if (found) found.w = Math.max(0, l.genX - found.x);
}
