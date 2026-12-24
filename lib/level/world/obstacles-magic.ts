// Obstacles that change her or give her something: mushrooms, doors, the
// wardrobe she changes her clothes in, and the egg whose hatchling follows
// her over a few of the other obstacles to its shelter.

import { EGG_HEIGHT, HATCH_PAUSE, PET_COLORS, PET_ROUTES, PETS, type PetEncounter } from '@/lib/level/pets';
import { WARDROBE_STATIONS, type WardrobeStation } from '@/lib/level/wardrobe';
import { HABIT_SECONDS } from './events';
import { choose, pick, shuffle, smoothStep } from './numbers';
import { coinsAlong, ground, jump, offEdge, paint, thing, timed, tint } from './pieces';
import { BASE, SPEED } from './sizes';
import type { Feature } from './types';

export type MagicProp =
  | { kind: 'mushroom'; x: number; big: boolean; paint: number }
  | { kind: 'mousehole'; x: number; w: number; top: number; tint: number }
  // A door on the ground at `x`, and the one `up` above it she comes out of.
  | { kind: 'portal'; x: number; up: number; paint: number }
  | { kind: 'pet-nest'; x: number; encounter: PetEncounter; toShelter: number }
  | { kind: 'pet-shelter'; x: number; encounter: PetEncounter }
  | { kind: 'wardrobe'; x: number; w: number; station: WardrobeStation; trim: number };

// How long she is behind the wardrobe's doors, and how far shut they are.
export const WARDROBE_SECONDS = 0.8;
export function doorProgress(left: number) {
  return smoothStep(Math.min(left, WARDROBE_SECONDS - left) / 0.2);
}
// How long a door takes to let her out.
const PORTAL_SECONDS = 0.25;

export const MAGIC = {
  wardrobe: { seconds: 2.85, build: (l, x) => {
    const length = pick(l, 104, 120), centre = x + Math.floor(length / 2);
    const station = choose(l, 'wardrobe', WARDROBE_STATIONS);
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'wardrobe', x: centre, w: pick(l, 42, 48), station, trim: pick(l, 0, 5) });
    const hop = station === 'mimic-chest' ? 26 : station === 'laundromat' ? 14 : 7;
    l.jumps.push(jump(centre - 36, centre, hop), { ...jump(centre, centre + 36, hop), from: BASE });
    l.holds.push({ x: centre, seconds: WARDROBE_SECONDS, hidden: false, pose: 'change' });
    return [length, length / SPEED + WARDROBE_SECONDS];
  } },
  // A small mushroom, and she is small enough for the mouse's door.
  shrink: { seconds: 3.05, build: (l, x) => {
    const w = 2 * pick(l, 8, 14), at = x + pick(l, 80, 96);
    ground(l, x, 170, BASE, l.turf);
    l.props.push({ kind: 'mushroom', x: x + 30, big: false, paint: paint(l) }, { kind: 'mousehole', x: at, w, top: BASE - pick(l, 48, 72), tint: tint(l) });
    const small = timed(l, x + 30, x + 140, 0.9, 'tiny');
    coinsAlong(l, x + 50, x + 130, BASE - 4, 3);
    return [170, 170 / SPEED + small];
  } },
  // A big mushroom, and she is big enough to flatten what is in her way: one,
  // two or three things.
  huge: { seconds: 3.55, build: (l, x) => {
    ground(l, x, 180, BASE, l.turf);
    l.props.push({ kind: 'mushroom', x: x + 24, big: true, paint: paint(l) });
    const count = pick(l, 1, 3), slots = count === 1 ? [pick(l, 70, 112)] : count === 2 ? [pick(l, 64, 76), pick(l, 106, 118)] : [64, 98, 132];
    for (const u of slots) l.props.push(thing(l, x + u, BASE, pick(l, 0, 1) ? 'critter' : 'low', { squashAt: x + u - 14, wiggle: true }));
    const big = timed(l, x + 24, x + 150, 0.8, 'giant');
    return [180, 180 / SPEED + big];
  } },
  // In at a door on the ground and out of one on top of a wall as high and as
  // wide as it rolls.
  portals: { seconds: 2.65, build: (l, x) => {
    const up = pick(l, 44, 70), width = pick(l, 40, 70), end = x + 40 + width;
    ground(l, x, 40, BASE, l.turf);
    ground(l, x + 40, width, BASE - up, 'block', { tint: tint(l) });
    ground(l, end, 40, BASE, l.turf);
    l.props.push({ kind: 'portal', x: x + 32, up, paint: paint(l) });
    l.holds.push({ x: x + 30, seconds: PORTAL_SECONDS, hidden: true });
    l.jumps.push({ ...jump(x + 30, x + 44, 0, 'warp'), to: BASE - up }, offEdge(end - 4, end, end + 26, up, 8));
    const through = timed(l, x + 30, x + 44, 2, 'warp');
    coinsAlong(l, x + 52, end - 8, BASE - up - 14, 3);
    return [80 + width, (80 + width) / SPEED + PORTAL_SECONDS + through];
  } },
} satisfies Record<string, Feature>;

// ---------- the egg ----------

// How many seconds the little one follows her for, at the least and most.
export const PET_FOLLOW_MIN = 18, PET_FOLLOW_MAX = 20;

// The hatchling is taken over PET_ROUTES, obstacles of the other groups.
// `feature` finds one by its name: the list they are joined in (obstacles.ts)
// imports this file, so this file cannot import the list.
export function petNest(feature: (name: string) => Feature): Feature {
  return { seconds: 23, build: (l, x, facts) => {
    const pet = choose(l, 'pet', PETS), color = pick(l, 0, PET_COLORS - 1);
    const encounter: PetEncounter = { pet, color, hatchedAt: null };
    const nest = x + 37, lead = 82;
    ground(l, x, lead, BASE, l.turf);
    const egg = { kind: 'pet-nest' as const, x: nest, encounter, toShelter: 0 };
    l.props.push(egg);
    l.jumps.push({ ...jump(nest - 34, nest, 23), to: BASE - EGG_HEIGHT, hatch: encounter });
    l.holds.push({ x: nest, seconds: HATCH_PAUSE, hidden: false, pose: 'brace', egg: encounter });
    l.jumps.push({ ...jump(nest + 2, nest + 32, 8), from: BASE });
    const requested = PET_ROUTES.find(route => 'pet-' + route === l.wish.petRoute);
    const routes = shuffle(l, [...PET_ROUTES]);
    // A debug wish pins the first crossing without shortening the outing.
    if (requested) routes.unshift(...routes.splice(routes.indexOf(requested), 1));
    let end = x + lead, elapsed = lead / SPEED + HATCH_PAUSE;
    for (const [index, route] of routes.entries()) {
      const first = l.grounds.length;
      const [length, seconds] = feature(route).build(l, end, facts);
      // Let the little one clear the plank before it gives way.
      for (let i = first; i < l.grounds.length; i++) {
        if (l.grounds[i].crumble) l.grounds[i].petSafe = true;
      }
      end += length;
      elapsed += seconds;
      if (index < routes.length - 1) {
        const flat = pick(l, 78, 104);
        ground(l, end, flat, BASE, l.turf);
        end += flat;
        elapsed += flat / SPEED;
      }
    }
    const ageAtEnd = elapsed - (nest - x) / SPEED;
    const target = pick(l, PET_FOLLOW_MIN, PET_FOLLOW_MAX);
    const shelterOffset = Math.max(37, Math.ceil((target - ageAtEnd) * SPEED));
    const tail = shelterOffset + 35;
    ground(l, end, tail, BASE, l.turf);
    egg.toShelter = end + shelterOffset - nest;
    l.props.push({ kind: 'pet-shelter', x: end + shelterOffset, encounter });
    // The last follower is sixteen frames behind. Pause once it has arrived.
    l.holds.push({ x: end + shelterOffset + 31, seconds: HABIT_SECONDS.wave, hidden: false, pose: 'wave' });
    return [end - x + tail, elapsed + tail / SPEED + HABIT_SECONDS.wave];
  } };
}
