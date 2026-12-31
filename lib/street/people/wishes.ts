// What those who come with something to park are after. On the way through the street they
// see what there is, and if they are short of it they stop, not far from the door. The
// same goes for a bicycle (./saddle) and for a car (./wheel).
import { POSE } from '@/lib/street/who';
import type { Person } from './person';
import { homes, places, town, wants, type Place } from './places';
import type { Scene } from './scene';

// How far somebody walks from where they park, and what a metre of that is held against
// a place. By car they put up with more.
export type Reach = { far: number; metre: number };
export const doors = places.filter((p) => !town.includes(p) && p.house === undefined && (p.kind === 'door' || (p.kind === 'seat' && p.open) || p.kind === 'view'));
// How good a place has to be to go on to from another one, how much of it is a whim, and
// how many live here.
const MORE = 0.85, WHIM = 0.3, LIVES = 0.14;

export function short(need: Float32Array, random: () => number) {
  for (let i = 0; i < wants.length; i++) need[i] = 1.15 * random() ** 1.7;
}
// Whoever has not thought about it yet does so now.
export function wonder(d: { needs?: Float32Array; home: number }, random: () => number) {
  if (d.needs) return;
  short((d.needs = new Float32Array(wants.length)), random);
  if (random() < LIVES) d.home = homes[Math.floor(random() * homes.length)];
}
// What a place is worth to somebody who would park at (x, z).
export function worth(place: Place, need: Float32Array, home: number, x: number, z: number, scene: Scene, { far: most, metre }: Reach) {
  const far = Math.hypot(place.x - x, place.z - z);
  if (far > most || scene.taken[place.index] >= place.room || (scene.wet && place.open)) return 0;
  if (place.home && place.name !== 'rover' && place.index !== home) return 0;
  let sum = place.index === home ? 0.7 : 0;
  for (let i = 0; i < wants.length; i++) sum += (place.offers[wants[i]] ?? 0) * need[i];
  if (scene.night && !place.home) sum *= 0.6;
  return sum - metre * far;
}
// Whoever gets off or out is somebody from now on, with what they are short of.
export function become(p: Person, d: { needs?: Float32Array; home: number; load: number }, who: number, random: () => number) {
  p.who = p.body.look = who;
  p.home = d.home;
  p.load = d.load;
  p.goal = p.last = p.before = -1;
  p.pose = POSE.stand;
  if (d.needs) p.need.set(d.needs);
  else short(p.need, random);
  // Nobody comes on wheels to take a bus.
  p.need[wants.indexOf('away')] = 0;
}
// Where to next: what they came for, then whatever else is worth it from here, and in the
// end `back` to where they parked. Returns an index in `places`.
export function goOnTo(p: Person, d: { errand: number }, x: number, z: number, back: number, scene: Scene, reach: Reach) {
  const { random } = scene;
  if (d.errand >= 0) {
    const { errand } = d;
    d.errand = -1;
    return errand;
  }
  let best = MORE, choice = back;
  // A pizza is best while it is hot.
  if (p.load === POSE.box && !scene.wet && !scene.night && random() < 0.35) {
    for (let i = 0; i < places.length; i++) if (places[i].kind === 'table' && scene.taken[i] < places[i].room) return i;
  }
  if (p.load) return choice;
  for (let i = 0; i < doors.length; i++) {
    const place = doors[i];
    if (place.index === p.last || place.index === p.before) continue;
    const value = worth(place, p.need, p.home, x, z, scene, reach) + WHIM * (random() - 0.5);
    if (value <= best) continue;
    best = value;
    choice = place.index;
  }
  return choice;
}
// How long somebody stays: longer than those who come by every few minutes, and at home
// for as long as they like.
export const stayAt = (place: Place, random: () => number) =>
  (place.least + random() * (place.most - place.least)) * (place.home ? 1 + 5 * random() : 1 + 1.5 * random());
const insides = doors.filter((p) => p.kind === 'door' && !p.home);
// Some door that somebody has gone in at before anybody looked.
export function somewhere(random: () => number) {
  if (random() < 0.4) return places[homes[Math.floor(random() * homes.length)]];
  // The more there is room for, the more are in there: most of them at the gym.
  let left = random() * insides.reduce((sum, p) => sum + p.room, 0);
  return insides.find((p) => (left -= p.room) < 0) ?? insides[0];
}
