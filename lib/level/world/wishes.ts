// What the address bar can ask of the level: to be held at a moment, and for
// things by name.

import { DEPARTURE_SCENES } from '@/lib/level/departure-scenes';
import { PET_ROUTES, PETS } from '@/lib/level/pets';
import { WARDROBE_STATIONS } from '@/lib/level/wardrobe';
import { ENTRIES, EXITS } from './boarding';
import { EVENTS, GEAR, HABITS } from './events';
import { HOURS } from './hours';
import { FEATURE_NAMES } from './obstacles';
import { MOMENTS, RIDERS } from './roof';
import { CROSSINGS, TALLER } from './week';

/**
 * `?at=NN`: run the level that many seconds and hold it there, for a screenshot
 * of one moment of the minute. Null when the flag is absent or not a number of
 * seconds a level could be asked for.
 */
export function levelHold(search: string): number | null {
  const value = new URLSearchParams(search).get('at');
  if (value === null || !/^\d{1,4}(\.\d)?$/.test(value)) return null;
  return Number(value);
}

// What can be wished for, by the key the generator asks under. A wish is a
// name from one of these lists; which list it is in says what it is for.
const SECTION_WISHES: Record<string, readonly string[]> = {
  departure: DEPARTURE_SCENES, entry: ENTRIES, exit: EXITS, moment: [...MOMENTS, 'tunnel'], rider: RIDERS,
  hour: HOURS, drop: ['step', 'ski'], rise: ['climb', 'thermal'],
  crossing: CROSSINGS, taller: TALLER, glider: ['glider', 'grounded'], event: EVENTS,
  habit: HABITS, gear: GEAR, wardrobe: WARDROBE_STATIONS, pet: PETS, petRoute: PET_ROUTES.map(route => 'pet-' + route),
};
// An obstacle of the bag is wished for by its name, unless that name is
// already a wish for something else (a hop, a bridge, a tunnel, a ledge).
export const WISHES: Record<string, readonly string[]> = {
  ...SECTION_WISHES,
  obstacle: FEATURE_NAMES.filter(name => !Object.values(SECTION_WISHES).some(list => list.includes(name))),
};
/**
 * `?wish=zip,tunnel,truck`: ask the generator for these by name instead of
 * rolling them, every time they come up. Unknown names are left out.
 */
export function levelWish(search: string): Record<string, string> {
  const wish: Record<string, string> = {};
  for (const name of (new URLSearchParams(search).get('wish') ?? '').split(',')) {
    const key = Object.keys(WISHES).find(candidate => WISHES[candidate].includes(name.trim()));
    if (key) wish[key] = name.trim();
  }
  return wish;
}
