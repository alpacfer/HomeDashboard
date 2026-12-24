// The running order: which section comes next, under which backdrop. The
// sections themselves are in bus.ts, bag.ts, hours.ts and week.ts.

import type { LevelFacts } from '@/lib/level/facts';
import { genStretch } from './bag';
import { genDeparture } from './bus';
import { genHours } from './hours';
import { pick } from './numbers';
import { BASE, CYCLE_SECONDS, LEVEL_WIDTH } from './sizes';
import type { Level } from './state';
import type { GroundSkin } from './types';
import { genWeek } from './week';

export type SectionProp =
  // What the backdrop of a stretch of level is, rolled for every section.
  | { kind: 'scenery'; x: number; w: number; theme: number }
  // What the day does to the backdrop: a building going up a floor an hour in
  // the city, and a garden growing through the day in the town and the forest.
  | { kind: 'tower'; x: number }
  | { kind: 'garden'; x: number; w: number };

// Every section is under its own backdrop, never the one before it: a town,
// a forest, a city, a harbour, mountains. The bag's obstacles stand on the
// ground that goes with it.
export const THEMES = 5;
export const THEME_TURF: readonly GroundSkin[] = ['grass', 'autumn', 'cobble', 'sand', 'grass'];
// How far ahead of her the level is always laid down, and how far behind her
// the backdrop of a stretch is remembered: the far layers of a backdrop go by
// slowly, and still show one long after its ground has gone.
export const AHEAD = LEVEL_WIDTH + 240;
export const SCENERY_BEHIND = 2300;

// The two stretches of the bag between the buses.
const STRETCH_SECONDS = 5;

// The running order of one minute. The last stretch takes whatever the
// sections before it left, which is what holds the loop to its length whatever
// the data made of them.
export function nextSection(l: Level, facts: LevelFacts) {
  const slot = l.section++ % 8, start = l.genX;
  l.theme = (l.theme + pick(l, 1, THEMES - 1)) % THEMES;
  l.turf = THEME_TURF[l.theme];
  if (slot === 0) {
    l.marks.push(l.genX);
    l.cycleT = l.genT;
    genDeparture(l, facts.boards[0], 0);
  } else if (slot === 1) genStretch(l, STRETCH_SECONDS, facts);
  else if (slot === 2) genDeparture(l, facts.boards[1], 1);
  else if (slot === 3) genStretch(l, STRETCH_SECONDS, facts);
  else if (slot === 4) { if (facts.hours.length >= 2) genHours(l, facts.hours); else genStretch(l, 8, facts); }
  else if (slot === 5) genDeparture(l, facts.boards[2], 2);
  else if (slot === 6) { if (facts.days.length >= 2) genWeek(l, facts.days); else genStretch(l, 6, facts); }
  else {
    genStretch(l, Math.max(2, CYCLE_SECONDS - (l.genT - l.cycleT)), facts);
    l.cycles += 1;
  }
  // A building site in a city stretch, and a garden in a town or forest one,
  // on a piece of flat ground of the section's own.
  if (slot === 1 || slot === 3 || slot === 7) {
    const spot = l.grounds.find(piece => piece.x >= start && piece.top === BASE && !piece.hidden && piece.w >= 50);
    if (spot && l.theme === 2) l.props.push({ kind: 'tower', x: spot.x + 10 });
    if (spot && (l.theme === 0 || l.theme === 1)) l.props.push({ kind: 'garden', x: spot.x + 6, w: 40 });
  }
  l.props.push({ kind: 'scenery', x: start, w: l.genX - start, theme: l.theme });
}
