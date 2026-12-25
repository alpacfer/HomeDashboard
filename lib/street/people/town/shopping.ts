// From the square to the Lidl in Vangede with the 164 or all the way on foot, and home again. It
// is a wish like the others: somebody whose fridge is empty sees that a bus is due that they can
// still get, and goes for it. In dry weather some would rather walk, which takes a quarter of an
// hour. From then on they decide at each step what the next one is, by where that has left them:
// a bus that does not come, or that goes past, has them walk, and whoever has walked there may
// have had enough of it with a bag. Those with a car or a bicycle there are in ./guests.
import { copenhagenHour } from '@/lib/shared/copenhagen';
import { isChild, isSenior } from '@/lib/street/who';
import { STOPS } from '@/lib/street/traffic';
import { fareTo } from '../boarding';
import { isFree } from '../errands';
import { DO, type Person } from '../person';
import { places, townPlace, wants, type Place } from '../places';
import type { Scene } from '../scene';
import type { Leg, Means, Outing } from './outing';

export type { Leg, Outing } from './outing';

// How many are on the way at once at the most, and how many of them on foot, how empty the fridge has to be, and how much
// it takes the more of them there are already.
const MOST = 3, FEET = 1, WORTH = 1.05, EACH = 0.4, WHIM = 0.5;
// How much longer a way is than the straight line, how many seconds they want to be there
// before the bus goes, and how long before that they bother to set out.
const ROUND = 1.35, EARLY = 9, SOON = 110;
// How much more it takes to walk there, how many of them like that better in any case, and how
// many of those who have walked walk home as well.
const FURTHER = 0.35, WALKERS = 0.2, AGAIN = 0.55;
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

// Whether somebody who wonders what to do next goes to the Lidl, and how. `list` is who does
// already.
export function tempted(p: Person, scene: Scene, list: readonly Outing[]): Means | undefined {
  if (p.rides || p.load || p.leader >= 0 || p.follower >= 0 || !scene.trading) return undefined;
  let out = 0, feet = 0;
  for (let i = 0; i < list.length; i++) if (list[i].from === 'square' && !list[i].own) {
    out++;
    if (list[i].by === 'foot') feet++;
  }
  if (out >= MOST) return undefined;
  const stroll = feet < FEET && !scene.wet && !scene.night && !isChild(p.who) && !isSenior(p.who);
  const walk = (ROUND * Math.hypot(p.x - STOPS.west.x, p.z - STOPS.west.z)) / p.pace, left = scene.expected - walk;
  const due = left >= EARLY && left <= SOON;
  if (!due && !stroll) return undefined;
  const least = WORTH + EACH * out, wish = 1.1 * p.need[GOODS] + 0.7 * p.need[FOOD] + WHIM * scene.random();
  if (due && wish > least) return stroll && p.taste % 1 < WALKERS ? 'foot' : 'bus';
  return stroll && wish > least + FURTHER ? 'foot' : undefined;
}
export function begin(p: Person, by: Means, scene: Scene, list: Outing[]) {
  const { inX: x, inZ: z, angle } = places[p.home];
  p.outing = { key: p.body.key, who: p.who, by, to: 'lidl', from: 'square', leg: by === 'foot' ? 'walking there' : 'to the stop', since: scene.time, ride: undefined, own: undefined, x: p.x, z: p.z, home: { x, z, angle } };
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
function onFoot(o: Outing, leg: Leg, time: number) {
  o.by = 'foot';
  onto(o, leg, time);
}
// Where to next, as an index in `places`, or -1 if they have thought better of it.
export function next(p: Person, scene: Scene) {
  const o = p.outing!, { time } = scene;
  p.fare = undefined;
  if (o.leg === 'inside') {
    if (o.by === 'foot' && (scene.wet || scene.random() > AGAIN)) o.by = 'bus';
    onto(o, o.by === 'foot' ? 'walking home' : 'walking back', time);
  } else if (o.leg === 'waiting there' && time - o.since > FAITH - 1) onFoot(o, 'walking home', time);
  else if ((o.leg === 'to the stop' || o.leg === 'waiting') && time - o.since > PATIENCE - 1) {
    // It has not come. Some have other things to do as well.
    if (scene.wet || p.nerve < 0.4) return -1;
    onFoot(o, 'walking there', time);
  }
  switch (o.leg) {
    case 'to the stop':
    case 'waiting':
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
  o.ride = state === DO.ride ? p.fare?.run?.key : undefined;
  if (state === DO.ride) onto(o, p.fare?.run?.home ? 'riding home' : 'riding', time);
  else if (o.leg === 'riding') onto(o, 'walking there', time);
  else if (o.leg === 'riding home') onto(o, 'walking home', time);
  else if (state === DO.visit) {
    if (o.leg === 'to the stop') onto(o, 'waiting', time);
    else if (o.leg === 'walking back') onto(o, 'waiting there', time);
  } else if (state === DO.inside && p.goal === door) onto(o, 'inside', time);
  return state !== DO.away && !(state === DO.inside && p.goal !== door);
}
