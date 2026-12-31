// What somebody does next. Everybody misses something a little more every minute: a
// bite, a full fridge, a rest, some company. They go where they find most of what they
// miss, not too far off, and never where they have just been. Nobody has a plan for
// the day, so what the street does with them is different every time.
import { POSE } from '@/lib/street/who';
import { outdoors, type Person } from './person';
import { places, wants, type Place } from './places';
import type { Scene } from './scene';

// How much a metre on foot is held against a place, and how much whim there is.
const FAR = 0.0075, WHIM = 0.5;

// Counts who is where, and who is on the way there.
export function census(people: readonly Person[], { taken }: Scene) {
  taken.fill(0);
  for (let i = 0; i < people.length; i++) if (people[i].goal >= 0 && outdoors(people[i])) taken[people[i].goal]++;
}
export const isFree = (place: number, scene: Scene) => scene.taken[place] < places[place].room;

function worth(p: Person, place: Place, scene: Scene, party: number) {
  const { kind, offers, index } = place;
  if (index === p.goal || index === p.last || index === p.before) return -Infinity;
  if (scene.taken[index] + party > Math.max(place.room, party)) return -Infinity;
  if (place.home && place.name !== 'rover' && index !== p.home) return -Infinity;
  if (kind === 'table' || kind === 'bike' || kind === 'car') return -Infinity;
  if (scene.wet && place.open && kind !== 'stop') return -Infinity;
  // A stop is no use unless a bus still comes.
  if (kind === 'stop' && !scene.service[place.stop!]) return -Infinity;
  let sum = 0;
  for (let i = 0; i < wants.length; i++) sum += (offers[wants[i]] ?? 0) * p.need[i];
  // Whoever has their hands full goes home, or has a look round first.
  if (p.load) {
    if (place.gives !== POSE.walk) return -Infinity;
    if (index === p.home) sum += 1.4;
  }
  if (scene.night) sum *= kind === 'door' && !place.home ? 0.6 : place.open && kind !== 'stop' ? 0.45 : 1.3;
  return sum - FAR * Math.hypot(place.x - p.x, place.z - p.z);
}

// Chooses for a party of `party`, and returns an index in `places`.
export function choose(p: Person, scene: Scene, party: number) {
  const { random } = scene;
  // A pizza is best while it is hot, at one of the tables if there is one free.
  if (p.load === POSE.box && !scene.wet && !scene.night) {
    const start = Math.floor(random() * places.length);
    for (let i = 0; i < places.length; i++) {
      const place = places[(start + i) % places.length];
      if (place.kind === 'table' && isFree(place.index, scene) && random() < 0.8) return place.index;
    }
  }
  let best = -Infinity, choice = p.home;
  for (let i = 0; i < places.length; i++) {
    const value = worth(p, places[i], scene, party) + random() * WHIM;
    if (value > best) {
      best = value;
      choice = i;
    }
  }
  return choice;
}

// What a visit does for somebody.
export function enjoy(p: Person, place: Place) {
  for (let i = 0; i < wants.length; i++) p.need[i] = Math.max(0, p.need[i] - (place.offers[wants[i]] ?? 0));
  const eats = place.kind === 'table' || place.name === 'terrace';
  if (eats) p.need[0] = 0;
  if (place.gives !== POSE.walk) p.load = place.gives;
  if (eats || place.index === p.home || place.kind === 'edge') p.load = POSE.walk;
}
export function tire(p: Person, dt: number) {
  const { need, rate } = p;
  for (let i = 0; i < need.length; i++) {
    const more = need[i] + rate[i] * dt;
    need[i] = more < 1.5 ? more : 1.5;
  }
}

// The seat next to somebody's, or the place beside them, if there is one.
export function beside(place: Place, scene: Scene) {
  let best = -1, least = 2.2;
  for (let i = 0; i < places.length; i++) {
    const other = places[i], d = Math.hypot(other.x - place.x, other.z - place.z);
    if (other.index === place.index || other.kind !== place.kind || !isFree(i, scene) || d >= least) continue;
    least = d;
    best = i;
  }
  return best;
}
