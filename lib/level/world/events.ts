// What happens now and then: a rare thing in a loop, what crosses the far sky,
// a habit of hers, something she finds, and what the hour does to any of it.
// All but the sky is decided by a hash and not by the generator's rolls, so a
// level is laid down the same with it as without it.

import { WET_KINDS, type LevelFacts } from '@/lib/level/facts';
import { hash, pick } from './numbers';
import { surfaceAt } from './pieces';
import { BASE, BREATHER, HUD_HEIGHT, REMEMBER } from './sizes';
import type { Level } from './state';
import type { Of } from './types';

export type GearProp =
  // Something she finds on the ground and keeps for the rest of a stretch.
  | { kind: 'gear'; x: number; w: number; item: Gear };

// ---------- the time of day ----------

// From ten at night to six in the morning creatures are asleep.
export const asleepAt = (clock: number | null) => clock !== null && (clock >= 22 * 60 || clock < 6 * 60);
// The times of day: on the hour, the rush hours.
export const onTheHour = (clock: number | null) => clock !== null && clock % 60 === 0;
export const rushHour = (clock: number | null) => clock !== null && ((clock >= 7 * 60 && clock < 9 * 60 + 30) || (clock >= 15 * 60 + 30 && clock < 18 * 60));

// ---------- the rare things ----------

// The rare things that happen in a loop: see rollEvent.
export const EVENTS = ['raccoon', 'cub', 'conga', 'giant', 'golden', 'meteors'] as const;
export type EventKind = typeof EVENTS[number];
export const EVENT_SECONDS: Record<EventKind, number> = { raccoon: 24, cub: 40, conga: 24, giant: 24, golden: 60, meteors: 30 };
// The rare things: a rival raccoon in a red scarf racing her, a fox cub
// following her, a conga line of creatures, a giant walking past behind the
// hills, a golden minute, and on a night, a meteor shower. About one loop in
// three has one, somewhere in it, for its own number of seconds.
const EVENT_ONE_IN = 3;
export function rollEvent(l: Level, facts: LevelFacts) {
  l.loops += 1;
  const roll = (n: number) => hash(l.origin * 31 + l.loops * 7 + n);
  const wished = EVENTS.find(kind => kind === l.wish.event);
  if (!wished && roll(1) * EVENT_ONE_IN >= 1) {
    l.event = null;
    return;
  }
  let kind: EventKind = wished ?? EVENTS[Math.floor(roll(2) * EVENTS.length)];
  // Shooting stars only show at night: by day it is a golden minute instead.
  if (kind === 'meteors' && !wished && !asleepAt(facts.clock)) kind = 'golden';
  const from = wished ? 2 : 8 + Math.floor(roll(3) * 40);
  l.event = { kind, from, until: from + EVENT_SECONDS[kind] };
}
/** The rare thing happening now, if one is, and how many seconds it has been going. */
export function eventNow(l: Level): EventKind | null {
  const now = l.time - l.cycleStart;
  return l.event && now >= l.event.from && now < l.event.until ? l.event.kind : null;
}
export function eventAge(l: Level) {
  return l.event ? l.time - l.cycleStart - l.event.from : 0;
}

// Where her feet were over the last TRAIL frames, for whoever follows her: how
// far back `frames` ago is, and how high she was then.
export const TRAIL = 16;
export function cubDistance(l: Level, frames: number) {
  return l.travel - l.trailTravel[(l.trailAt - 1 - frames + TRAIL) % TRAIL];
}
export function trailY(l: Level, frames: number) {
  return l.trail[(((l.trailAt - 1 - frames) % TRAIL) + TRAIL) % TRAIL];
}

// ---------- what crosses the far sky ----------

// Something crossing the far sky, a few times a minute and never the same.
// The ghost bus is the one that carries words: a departure that was cancelled.
// A ghost bus also says which bus it was, each part for its own place on the
// sign, and which of the ways a bus can be taken from the world it went by.
export type Visitor = { kind: number; at: number; y: number; text: string; line: string; destination: string; clock: string; livery: number; look: number };
export const VISITORS = 7;
export const GHOST_LOOKS = 5;
export const GHOST_BUS = VISITORS;
// On their days: the nisse's sleigh all December, a witch at Halloween.
export const SLEIGH = VISITORS + 1;
export const WITCH = VISITORS + 2;
const SPECIAL_VISITORS = [GHOST_BUS, SLEIGH, WITCH];
const DECEMBER: readonly string[] = ['december', 'advent-1', 'advent-2', 'advent-3', 'advent-4', 'lucia', 'winter-solstice', 'christmas-eve', 'christmas-day'];
// How long one takes to cross, whatever it is: the drawing sets its speed by this.
export const VISITOR_SECONDS = 24;

// Every other crossing is a special one, when there is one: a cancelled
// departure haunts the sky as a ghost bus, the nisse drives over in December
// and a witch flies at Halloween.
export function nextVisitor(l: Level, facts: LevelFacts): Visitor {
  const gone = facts.boards.flatMap((board, livery) => board.times.filter(time => time.cancelled).map(time => ({ text: board.line + ' ' + time.clock, line: board.line, destination: board.destination, clock: time.clock, livery })));
  const special = facts.special?.kind ?? '';
  const due = [...(gone.length ? [GHOST_BUS] : []), ...(DECEMBER.includes(special) ? [SLEIGH] : []), ...(special === 'halloween' ? [WITCH] : [])];
  const kind = due.length && !SPECIAL_VISITORS.includes(l.visitor?.kind ?? -1) ? due[pick(l, 0, due.length - 1)] : pick(l, 0, VISITORS - 1);
  const at = l.time + pick(l, 3, 12), y = HUD_HEIGHT + pick(l, kind === GHOST_BUS ? 22 : 10, kind === GHOST_BUS ? 40 : 46);
  const ghost = kind === GHOST_BUS ? gone[pick(l, 0, gone.length - 1)] : { text: '', line: '', destination: '', clock: '', livery: 0 };
  if (kind === GHOST_BUS) l.ghosts += 1;
  return { kind, at, y, ...ghost, look: l.ghosts % GHOST_LOOKS };
}

// ---------- her habits ----------

// Her habits: a yawn early in the morning and late at night, a sneeze in the
// cold, a shake when she is wet, and now and then a wave to the sofa. Each is
// a stop of its own on the flat after an obstacle, as long as HABIT_SECONDS.
export const HABITS = ['yawn', 'sneeze', 'shake', 'wave'] as const;
export type Habit = typeof HABITS[number];
export const HABIT_SECONDS: Record<Habit, number> = { yawn: 1.5, sneeze: 1.1, shake: 1, wave: 1.3 };
// Which habits the weather and the hour allow; a wave is always allowed.
export function habitsFor(facts: LevelFacts): Habit[] {
  const allowed: Habit[] = [];
  if (facts.clock !== null && (facts.clock < 7 * 60 || facts.clock >= 22 * 60)) allowed.push('yawn');
  if (facts.temperature !== null && facts.temperature <= 3) allowed.push('sneeze');
  if (facts.kind !== null && WET_KINDS.includes(facts.kind)) allowed.push('shake');
  return allowed;
}
// A habit at `x`, on the flat, if the hash says so and there is time for it:
// the seconds it takes. Decided by hash, not the generator's rolls, so the
// level is laid down the same with habits as without them.
export function habit(l: Level, x: number, left: number, facts: LevelFacts) {
  const roll = (n: number) => hash(l.origin * 17 + Math.round(x) * 3 + n);
  const wished = HABITS.find(name => name === l.wish.habit);
  const allowed = habitsFor(facts), h = roll(1);
  const kind: Habit | undefined = wished ?? (h < 0.05 ? 'wave' : h < 0.2 && allowed.length ? allowed[Math.floor(roll(2) * allowed.length)] : undefined);
  if (!kind || left < HABIT_SECONDS[kind] + BREATHER) return 0;
  // Only on her feet: never where a move she is making is still going.
  const last = l.jumps[l.jumps.length - 1], held = l.holds[l.holds.length - 1], zone = l.zones[l.zones.length - 1];
  if ((last && last.x1 > x - 4) || (held && held.x >= x) || (zone && zone.x1 > x - 4) || surfaceAt(l, x) !== BASE) return 0;
  l.holds.push({ x, seconds: HABIT_SECONDS[kind], hidden: false, pose: kind });
  return HABIT_SECONDS[kind];
}

// ---------- what she finds ----------

// What she finds and keeps for a stretch: a skateboard, roller skates, an
// umbrella when it rains, a jetpack. It is only drawn: she moves as she would.
export const GEAR = ['skateboard', 'skates', 'umbrella', 'jetpack'] as const;
export type Gear = typeof GEAR[number];
// Something to find at the start of a stretch long enough to enjoy it, about
// one in four, and the first such stretch after five minutes without: an umbrella
// when it rains, otherwise a skateboard, skates or a jetpack, and not one she
// has found in the last REMEMBER seconds while there is another to find.
export function gearFor(l: Level, x: number, facts: LevelFacts): Of<'gear'> | null {
  const roll = (n: number) => hash(l.origin * 23 + Math.round(x) * 5 + n);
  const wished = GEAR.find(name => name === l.wish.gear);
  const found = (name: string, since: number) => l.recent.some(seen => seen.key === 'gear:' + name && seen.at >= l.genT - since);
  if (!wished && roll(1) >= 0.25 && GEAR.some(name => found(name, REMEMBER / 2))) return null;
  const wet = facts.kind !== null && WET_KINDS.includes(facts.kind);
  const dry = GEAR.filter(name => name !== 'umbrella'), fresh = dry.filter(name => !found(name, REMEMBER));
  const choice = fresh.length ? fresh : dry;
  const item: Gear = wished ?? (wet ? 'umbrella' : choice[Math.floor(roll(2) * choice.length)]);
  l.recent.push({ key: 'gear:' + item, at: l.genT });
  return { kind: 'gear', x, w: 0, item };
}
