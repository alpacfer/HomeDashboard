// Where in the street the film is just now, for how long it stays there, and where it goes from
// there. The camera cannot jump, so whatever is next is next door: from the crossing to the
// pizzeria, or up the avenue, past the gardens, to the station and the Lidl. It stays in each
// place for a while, and then goes on to the one next to it that it has not seen for longest
// and where most goes on. Nothing of it is a timetable: all of that is decided on the way.
import type { Actor } from '@/lib/street/model';
import { hash } from './framing';
import { part, type Offer } from './stage';

export type Spot = { x: number; z: number };
export type Place = Spot & {
  name: string;
  // How far it reaches, and how many seconds one stays: at least, and how much longer at most.
  r: number;
  stays: readonly [number, number];
  // How much it draws one, next to the others.
  worth: number;
  next: readonly string[];
};
export const places: readonly Place[] = [
  { name: 'crossing', x: 8, z: 2, r: 62, stays: [150, 90], worth: 1.7, next: ['pizzeria', 'car park', 'motorway', 'filling station', 'Ellemosevej'] },
  { name: 'pizzeria', x: -11, z: 88, r: 46, stays: [95, 60], worth: 2.1, next: ['crossing', 'filling station'] },
  { name: 'car park', x: -26, z: -76, r: 42, stays: [80, 45], worth: 1.3, next: ['crossing', 'motorway'] },
  { name: 'motorway', x: 22, z: -96, r: 42, stays: [65, 40], worth: 1.15, next: ['crossing', 'car park'] },
  { name: 'filling station', x: 72, z: 62, r: 44, stays: [80, 45], worth: 1.35, next: ['crossing', 'pizzeria'] },
  // On the way there are only gardens, and whoever comes past.
  { name: 'Ellemosevej', x: -330, z: -112, r: 105, stays: [55, 40], worth: 0.45, next: ['crossing', 'Kærvangen'] },
  { name: 'Kærvangen', x: -505, z: -310, r: 105, stays: [55, 40], worth: 0.45, next: ['Ellemosevej', 'Vangede avenue'] },
  { name: 'Vangede avenue', x: -610, z: -540, r: 95, stays: [55, 40], worth: 0.45, next: ['Kærvangen', 'station'] },
  { name: 'station', x: -728, z: -664, r: 72, stays: [150, 90], worth: 1.25, next: ['Vangede avenue', 'Lidl'] },
  { name: 'Lidl', x: -826, z: -640, r: 72, stays: [150, 90], worth: 1.1, next: ['station'] },
];
export const placeOf = (name: string) => places.find((one) => one.name === name)!;
// The one that somewhere belongs to: how far off it is, by how far that one reaches.
const off = ({ x, z, r }: Place, at: Spot) => Math.hypot(at.x - x, at.z - z) / r;
export const nearestPlace = (at: Spot) => places.reduce((a, b) => (off(b, at) < off(a, at) ? b : a));

// Another place must be so much nearer before that is where it is.
const CLEARLY = 0.8;
// What a place gains for every minute that it has not been seen, up to so many of them; what
// luck is worth; and what it loses for every place that lies in between.
const MINUTE = 1, MOST = 18, LUCK = 5, STEP = 2.2;
// How much each one is worth that moves about there, and how many of them count.
const LIFE = 0.35, CROWD = 10;
// How much of the time one stays where one only comes past.
const PASSING = 0.55;
// And what a place gains that lures it.
const LURES = 34;
// How near one has to be to something that is about to happen.
const BY = 45;

export class Journey {
  place?: Place;
  // The place next door that it is on its way to, once it has seen enough, and the one that it
  // goes to in the end.
  to?: Place;
  goal?: Place;
  // Somewhere that is worth more than usual just now: something is about to happen there.
  lure?: string;
  // And where exactly, if the camera is in that place already: it had better be near by then.
  near?: Spot;
  // Since when it has wanted to go.
  private wants = 0;
  private since = 0;
  private stays = 0;
  private count = 0;
  private readonly left = new Map<string, number>();
  constructor(private readonly seed = 0) {}

  // The camera is here now. Says whether that is another place than before.
  at(t: number, here: Spot, actors: readonly Actor[]) {
    const { place } = this, near = nearestPlace(here);
    if (!place || t < this.since) this.arrive(t, near);
    else if (near !== place && off(near, here) < CLEARLY * off(place, here)) {
      this.left.set(place.name, t);
      this.arrive(t, near);
    } else if (!this.to && t - this.since > this.stays) {
      this.goal ??= this.choose(t, actors);
      this.to = towards(place, this.goal);
      this.wants = t;
    } else return false;
    return this.place !== place;
  }
  // Something came up here that is worth staying for a little longer.
  linger(t: number, seconds: number) {
    this.stays = Math.max(this.stays, t - this.since + seconds);
    this.to = undefined;
  }

  // Whether somewhere belongs to where the film is, with some room around it.
  holds(at: Spot, room = 1.15) {
    return !this.place || off(this.place, at) < room || (!!this.near && Math.hypot(at.x - this.near.x, at.z - this.near.z) < BY);
  }
  // Whether going there, or that way, is on the way to where it wants to go.
  leads(at: Spot, vx = 0, vz = 0) {
    const { to, place } = this;
    if (!to || !place) return false;
    const dx = to.x - at.x, dz = to.z - at.z, far = Math.hypot(dx, dz);
    return off(to, at) < 1 || (vx * dx + vz * dz) / (far || 1) > 0.5 * Math.hypot(vx, vz);
  }
  // For how many seconds it has been here.
  been = (t: number) => t - this.since;
  // And for how many it has looked for a way to go on.
  waited = (t: number) => (this.to ? t - this.wants : 0);

  private arrive(t: number, place: Place) {
    const salt = hash(this.seed * 31 + ++this.count * 977);
    this.place = place;
    this.since = t;
    this.to = undefined;
    if (this.goal === place) this.goal = undefined;
    this.stays = (place.stays[0] + place.stays[1] * part(salt, 1)) * (this.goal ? PASSING : 1);
  }

  private choose(t: number, actors: readonly Actor[]) {
    const { place, left } = this;
    let best = place!, most = -Infinity;
    for (const one of places) {
      if (one === place) continue;
      const unseen = Math.min(MOST, (t - (left.get(one.name) ?? -Infinity)) / 60), life = actors.filter((a) => a.key && a.kind && a.kind !== 'parked' && a.kind !== 'pole' && off(one, a) < 1).length;
      const score = one.worth * (MINUTE * unseen + LIFE * Math.min(CROWD, life)) + (one.name === this.lure ? LURES : 0) + LUCK * part(hash(this.seed + this.count * 613), one.name.length + one.r) - STEP * steps(place!, one);
      if (score > most) [best, most] = [one, score];
    }
    return best;
  }
}

// How many places there are on the way from one to another, that one included.
function steps(from: Place, to: Place) {
  let count = 0;
  for (let at = from; at !== to; at = towards(at, to)) count++;
  return count;
}
// The one next door that is on the way.
export function towards(from: Place, to: Place): Place {
  const seen = new Set([to]);
  // From there back to here, so that the first one to have it next door is the one.
  for (const one of seen) for (const name of one.next) {
    const other = placeOf(name);
    if (other === from) return one;
    seen.add(other);
  }
  return to;
}

// Where in a place there is most to see: among those who have the most others around them.
const CROWDS = 16;
export function busiest(actors: readonly Actor[], place: Place): Spot | undefined {
  const there = actors.filter((a) => a.key && !a.parentKey && a.kind && a.kind !== 'parked' && a.kind !== 'pole' && a.kind !== 'wall' && off(place, a) < 1);
  let best: Spot | undefined, most = 0;
  for (const a of there) {
    const count = there.reduce((sum, b) => sum + (Math.hypot(a.x - b.x, a.z - b.z) < CROWDS ? (b.kind === 'walker' ? 1.5 : 1) : 0), 0);
    if (count > most) [best, most] = [{ x: a.x, z: a.z }, count];
  }
  return best;
}

// How far a camera may go. The square ends in haze past this, and so does the town a little
// beyond its places: from further out one would look at where there is nothing any more.
const SQUARE = 122, OUT = -135, ROUND = 1.75;
export const beyond = (at: Spot) => (at.x > OUT ? Math.max(at.x, Math.abs(at.z)) > SQUARE : off(nearestPlace(at), at) > ROUND);

// Where an offer is about something, as far as one knows before it is set up.
export const whereOf = ({ where, about }: Offer, actors: ReadonlyMap<string, Actor>): Spot | undefined => where ?? actors.get(about);
