// To the Lidl in Vangede with the 164, and home again. It is a wish like the others: somebody
// whose fridge is empty sees that a bus is due that they can still get, and goes for it. From
// then on they decide at each step what the next one is, by where that has left them. A bus
// that does not come, or that goes past, has them walk home, which is a quarter of an hour.
import { copenhagenHour } from '@/lib/shared/copenhagen';
import { STOPS } from '@/lib/street/traffic';
import { fareTo } from '../boarding';
import { isFree } from '../errands';
import { DO, type Person } from '../person';
import { places, townPlace, wants, type Place } from '../places';
import type { Scene } from '../scene';

// How far somebody is with it. A camera that follows them reads this: `key` is the name of
// their actor, which there is none of while they ride or are inside, and `bus` that of the
// 164 that they are on. (x, z) is where they are in any case.
export type Leg =
  | 'to the stop' | 'waiting' | 'riding' | 'walking there' | 'inside'
  | 'walking back' | 'waiting there' | 'riding home' | 'walking home';
export type Outing = { readonly key: string; readonly who: number; leg: Leg; since: number; bus: string | undefined; x: number; z: number };

// How many are on the way at once at the most, how empty the fridge has to be, and how much
// it takes the more of them there are already.
const MOST = 3, WORTH = 1.05, EACH = 0.4, WHIM = 0.5;
// How much longer a way is than the straight line, how many seconds they want to be there
// before the bus goes, and how long before that they bother to set out.
const ROUND = 1.35, EARLY = 9, SOON = 110;
// How long they wait for a bus: on the square, where they know that one is due, and out there.
const PATIENCE = 170, FAITH = 400;

// When the shop is open, by the hour, and last let in half an hour before it closes.
const OPENS = 7, CLOSES = 22;
export const isOpen = (now: number) => copenhagenHour(now) >= OPENS && copenhagenHour(now + 30 * 6e4) < CLOSES;

const FOOD = wants.indexOf('food'), GOODS = wants.indexOf('goods');

const door = townPlace('lidl');
const stopsOf = (test: (p: Place) => boolean) => places.filter((p) => p.kind === 'stop' && test(p)).map((p) => p.index);
const here = stopsOf((p) => p.stop === 'west'), there = stopsOf((p) => p.halt === 'stationEast');
function spare(list: readonly number[], scene: Scene) {
  for (let i = 0; i < list.length; i++) if (isFree(list[i], scene)) return list[i];
  return list[list.length - 1];
}

// Whether somebody who wonders what to do next goes to the Lidl. `list` is who does already.
export function tempted(p: Person, scene: Scene, list: readonly Outing[]) {
  if (p.rides || p.load || p.task || p.leader >= 0 || p.follower >= 0 || list.length >= MOST || !scene.trading) return false;
  const walk = (ROUND * Math.hypot(p.x - STOPS.west.x, p.z - STOPS.west.z)) / p.pace, left = scene.expected - walk;
  if (left < EARLY || left > SOON) return false;
  return 1.1 * p.need[GOODS] + 0.7 * p.need[FOOD] + WHIM * scene.random() > WORTH + EACH * list.length;
}
export function begin(p: Person, scene: Scene, list: Outing[]) {
  p.outing = { key: p.body.key, who: p.who, leg: 'to the stop', since: scene.time, bus: undefined, x: p.x, z: p.z };
  list.push(p.outing);
}
export function end(p: Person, list: Outing[]) {
  const at = list.indexOf(p.outing!);
  if (at >= 0) list.splice(at, 1);
  p.outing = p.fare = undefined;
}

const onto = (o: Outing, leg: Leg, time: number) => {
  if (o.leg === leg) return;
  o.leg = leg;
  o.since = time;
};
// Where to next, as an index in `places`, or -1 if they have thought better of it.
export function next(p: Person, scene: Scene) {
  const o = p.outing!, { time } = scene;
  p.fare = undefined;
  if (o.leg === 'inside') onto(o, 'walking back', time);
  else if (o.leg === 'waiting there' && time - o.since > FAITH - 1) onto(o, 'walking home', time);
  switch (o.leg) {
    case 'to the stop':
      if (time - o.since > PATIENCE) return -1;
      p.fare = fareTo('lidl');
      return spare(here, scene);
    case 'walking there':
      return door;
    case 'walking back':
    case 'waiting there':
      p.fare = fareTo('square');
      return spare(there, scene);
    case 'walking home':
      return p.home;
  }
  return -1;
}
// How long they stay at a stop once they are there.
export const patience = ({ outing }: Person) => (outing?.leg === 'to the stop' ? PATIENCE : FAITH);

// What they are at now, once a frame. Returns false when they are home, or when the bus has
// taken them off the map.
export function watch(p: Person, { time }: Scene) {
  const o = p.outing!, { state } = p;
  o.x = p.x;
  o.z = p.z;
  o.bus = state === DO.ride ? p.fare?.run?.key : undefined;
  if (state === DO.ride) onto(o, p.fare?.run?.home ? 'riding home' : 'riding', time);
  else if (o.leg === 'riding') onto(o, 'walking there', time);
  else if (o.leg === 'riding home') onto(o, 'walking home', time);
  else if (state === DO.visit) {
    if (o.leg === 'to the stop') onto(o, 'waiting', time);
    else if (o.leg === 'walking back') onto(o, 'waiting there', time);
  } else if (state === DO.inside && p.goal === door) onto(o, 'inside', time);
  return state !== DO.away && !(state === DO.inside && p.goal !== door);
}
