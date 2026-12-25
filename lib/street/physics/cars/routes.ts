// Which way leads to where somebody wants to be who has a place to go to: from one's own house
// to the Lidl and back, off the map and home again, and between the square and the town.
import type { Home } from '@/lib/street/town/homes';
import { lotExit, lotWay, type Gateway } from './lot';
import { choices, type Entry } from './network';
import { townWay, type Route } from './town';
import type { Way } from './ways';

export type Goal = 'lidl' | 'home' | 'away';

// By which of the four roads one gets to a house.
export const gatewayOf = (home: Home | undefined) => (home ? home.road.name : 'avenue') as Gateway;
const ends = ['north', 'south', 'allé'] as const;
type End = (typeof ends)[number];
const any = <T>(list: readonly T[], luck: number) => list[Math.min(list.length - 1, Math.floor(luck * list.length))];

// From before a house. There are more ways than one to leave the map: straight off by the road
// that the house is on, or past the others first.
export function wayFrom(home: Home, to: Goal, luck: number): Way {
  const road = gatewayOf(home);
  if (to !== 'away') return lotWay(road);
  if (road === 'avenue') return townWay(any([...ends.map((end): Route => `avenue-${end}`), ...ends.map((end): Route => `${end}-avenue`)], luck));
  const others = [...ends.filter((end) => end !== road), 'avenue'] as (End | 'avenue')[];
  return townWay(any([...others.map((end) => `${road}-${end}`), ...others.map((end) => `${end}-${road}`)] as Route[], luck));
}
// Out of the car park.
export const wayBack = (home: Home | undefined, to: Goal, luck: number) => lotExit(to === 'away' ? any(['avenue', 'north', 'south', 'allé'] as const, luck) : gatewayOf(home));

// Where somebody comes in at the edge of the map who is on their way home: out in the town, or
// from the square.
const square: readonly (readonly [Entry, string])[] = [['south', 'south-west'], ['north', 'north-west'], ['west', 'west']];
export function wayHome(home: Home, luck: number): Way {
  const road = gatewayOf(home), froms = ends.filter((end) => end !== road), n = Math.min(froms.length + 1, Math.floor(luck * (froms.length + 2)));
  if (n < froms.length) return townWay(`${froms[n]}-${road}` as Route);
  const [entry, name] = any(square, (luck * 7) % 1);
  return choices[entry].find((one) => one.name === name)!.way();
}
// Out of the square and into the town, for whoever does not just drive on.
export function wayOn(home: Home | undefined, to: Goal, luck: number): Way {
  const road = gatewayOf(home);
  return to === 'lidl' ? lotWay('avenue') : townWay(to === 'away' || road === 'avenue' ? `avenue-${any(ends, luck)}` : `avenue-${road}`);
}
