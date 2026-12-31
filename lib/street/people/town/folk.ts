// Those one meets out in the town: on their way to the train or home from it, to the Lidl
// and back, along Ellegårdsvej, or on the 164. Nobody of them comes from nowhere: they come
// out of a door, off a bus or in at the far end of a road, and leave the same way. Where
// they go they choose there and then, like everybody else.
//
// The station is where they join the trains: `bring('station', who)` has somebody come out of
// its door, and `goneIn` is told of whoever has gone in there.
import type { Bus, TownRun } from '@/lib/street/traffic';
import { POSE, isSenior } from '@/lib/street/who';
import { board, fareTo, type Fare } from '../boarding';
import { isFree } from '../errands';
import { links, nodes } from '../paths';
import { DO, createPerson, type Person } from '../person';
import { places, town, townPlace, wants, type Place } from '../places';
import type { Scene } from '../scene';

// How many of them there are, and how many are out at a time: by day, in the rain, at night.
export const FOLK = 10;
const DAY = 8, RAIN = 6, NIGHT = 4;
// The ways in, and how often somebody comes by each.
export type Gate = 'station' | 'lidl' | 'north' | 'south' | 'allé';
const gates: readonly (readonly [gate: Gate, share: number])[] = [['station', 0.42], ['lidl', 0.16], ['north', 0.14], ['south', 0.14], ['allé', 0.14]];
// What a metre is held against a place out here, and how much whim there is.
const FAR = 0.0014, WHIM = 0.7;
// How much a pizza wants to be eaten while it is hot.
const HOT = 1.6;
// How likely it is that somebody sits in a 164 already who gets off out here.
const ABOARD = 0.6;
const RESTED = 0.35;
// Whoever is further west than this is out of the square.
const BEYOND = -190;
const AWAY = wants.indexOf('away');
// Who they can be: those that nobody on the square is, by their number in ../../who.
const LOOKS: readonly number[] = [...Array.from({ length: 16 }, (_, i) => 32 + i), 52, 53, 54, 55];

const station = townPlace('station');
const stops = { out: ['kærvangen', 'stationWest', 'lidl'], home: ['stationEast', 'ellemosevej'] } as const;

export class Townsfolk {
  readonly list: Person[] = [];
  private wait = 0;
  // The buses that somebody has thought about already.
  private readonly met: (TownRun | undefined)[] = [undefined, undefined, undefined, undefined];
  private last = 0;
  // Whoever wants to know that somebody has gone into the station, to put them on a train.
  gone?: (who: number, p: Person) => void;

  // They are the last in the list of everybody.
  constructor(people: Person[], private readonly scene: Scene) {
    for (let i = 0; i < FOLK; i++) {
      const p = createPerson(people.length, LOOKS[i], scene.random);
      p.rides = p.town = true;
      p.state = DO.away;
      p.home = -1;
      this.list.push(p);
      people.push(p);
    }
  }

  private idle() {
    for (let i = 0; i < this.list.length; i++) if (this.list[i].state === DO.away && this.list[i].until <= this.scene.time) return this.list[i];
    return undefined;
  }
  // Somebody whom one does not see out here already.
  private someone() {
    const first = Math.floor(this.scene.random() * LOOKS.length);
    for (let i = 0; i < LOOKS.length; i++) {
      const who = LOOKS[(first + i) % LOOKS.length];
      if (!this.list.some((p) => p.who === who && p.state !== DO.away)) return who;
    }
    return LOOKS[first];
  }
  private become(p: Person, who: number) {
    const { random } = this.scene;
    p.who = p.body.look = who;
    p.pace = isSenior(who) ? 0.92 + random() * 0.16 : 1.18 + random() * 0.42;
    p.nerve = random();
    p.lane = 0.2 + random() * 0.75;
    p.load = POSE.walk;
    p.pose = POSE.stand;
    p.last = p.before = p.goal = -1;
    p.fare = undefined;
    p.stuck = p.tries = p.hug = p.speed = 0;
    for (let i = 0; i < p.need.length; i++) p.need[i] = random();
  }

  // Somebody who looks like `who` comes into the town: out of a door, or in at the end of a
  // road. Returns them, or nothing if there are as many as there may be.
  bring(gate: Gate, who = this.someone()) {
    const p = this.idle(), { scene } = this;
    if (!p) return undefined;
    this.become(p, who);
    const place = places[townPlace(gate)];
    p.goal = place.index;
    p.since = p.until = scene.time;
    p.x = p.body.x = place.inX;
    p.z = p.body.z = place.inZ;
    if (place.kind === 'door') {
      // They come out as soon as the door is free.
      p.state = DO.inside;
      if (gate === 'lidl') p.load = POSE.bag;
    } else {
      p.state = DO.alight;
      p.last = place.index;
      p.spotX = p.x;
      p.spotZ = p.z;
    }
    return p;
  }
  // Somebody has gone in at a door. Whoever takes the train is not seen again. Returns
  // whether that is so.
  goneIn(p: Person, place: Place) {
    if (place.index !== station) return false;
    this.leave(p);
    this.gone?.(p.who, p);
    return true;
  }
  // Out of the picture, for a while at least.
  leave(p: Person) {
    const { time, random } = this.scene;
    p.state = DO.away;
    p.goal = -1;
    p.fare = undefined;
    p.since = time;
    p.until = time + 5 + 25 * random();
  }

  // One frame. `trips` are the buses about.
  step(trips: readonly Bus[], cold: boolean) {
    const { scene, list } = this, { random } = scene;
    if (cold) this.furnish();
    if ((this.wait -= scene.dt) > 0) return;
    this.wait = 0.5 + 6 * random();
    for (let i = 0; i < trips.length; i++) {
      const { town: run } = trips[i];
      if (run && !this.met.includes(run)) this.fill(run);
    }
    let out = 0;
    for (let i = 0; i < list.length; i++) if (list[i].state !== DO.away) out++;
    if (out < (scene.night ? NIGHT : scene.wet ? RAIN : DAY)) this.bring(this.gate());
  }
  // Some are about already when one looks for the first time: on a pavement somewhere, with
  // most of whatever they are up to before them.
  private furnish() {
    const { random } = this.scene, ways = links.filter(({ way, from, to, length }) => way === 'walk' && length > 12 && Math.max(nodes[from].x, nodes[to].x) < BEYOND);
    for (let i = 0; i < DAY - 3; i++) {
      const p = this.bring('north'), { from, to } = ways[Math.floor(random() * ways.length)], a = nodes[from], b = nodes[to], share = 0.2 + 0.6 * random();
      if (!p) return;
      p.last = -1;
      p.x = p.body.x = p.spotX = a.x + share * (b.x - a.x);
      p.z = p.body.z = p.spotZ = a.z + share * (b.z - a.z);
      p.facing = Math.atan2(b.z - a.z, b.x - a.x);
    }
  }
  private gate() {
    let left = this.scene.random();
    for (const [gate, share] of gates) if ((left -= share) < 0) return gate === 'lidl' && !this.scene.trading ? 'station' : gate;
    return gates[0][0];
  }
  // A bus that has just come into the street, with somebody on it perhaps.
  private fill(run: TownRun) {
    const { random } = this.scene;
    this.met[this.last++ % this.met.length] = run;
    for (let i = 0; i < 2; i++) {
      const p = random() < ABOARD ? this.idle() : undefined;
      if (!p) continue;
      this.become(p, this.someone());
      const list = run.home ? stops.home : stops.out;
      p.fare = fareTo(list[Math.floor(random() * list.length)]);
      p.need[AWAY] = 0;
      board(p, run);
    }
  }

  // Where to next: what they need most of, not too far off. With their shopping done they go
  // home, which is off the map or on a bus.
  next(p: Person) {
    const { scene } = this, { random } = scene;
    let best = -Infinity, choice = station;
    p.fare = undefined;
    for (let i = 0; i < town.length; i++) {
      const place = town[i], shop = place.gives !== POSE.walk;
      if (place.index === p.last || place.index === p.before || ((place.kind === 'stop' || place.kind === 'seat') && !isFree(place.index, scene))) continue;
      if (shop && (p.load || !scene.trading)) continue;
      // A pizza is eaten at one of the tables outside, by day and while it is dry,
      // and nobody sits down with their hands full.
      const table = place.name === 'terrace';
      if ((place.open && scene.wet) || (place.pose === POSE.sit && p.load) || (table && (p.load !== POSE.box || scene.night))) continue;
      // Nobody waits where no bus comes, nor takes one right after they have got off another.
      if (place.kind === 'stop' && (!scene.service[isHome(place) ? 'east' : 'west'] || p.need[AWAY] < RESTED)) continue;
      let value = WHIM * random() - FAR * Math.hypot(place.x - p.x, place.z - p.z) + (p.load && !shop ? 0.5 : 0) + (table ? HOT : 0);
      for (let k = 0; k < wants.length; k++) value += (place.offers[wants[k]] ?? 0) * p.need[k];
      if (value <= best) continue;
      best = value;
      choice = place.index;
    }
    if (places[choice].kind === 'stop') p.fare = this.fare(places[choice]);
    return choice;
  }
  private fare({ halt }: Place): Fare {
    const { random } = this.scene, list: readonly Fare['to'][] = isStop(stops.home, halt) ? stops.home : stops.out;
    const further = list.slice(list.indexOf(halt!) + 1);
    return fareTo(random() < 0.6 || !further.length ? 'end' : further[Math.floor(random() * further.length)]);
  }
  // For how long they stay in the Lidl.
  stay(place: Place) {
    return place.least * 0.5 + this.scene.random() * place.most;
  }
}
const isStop = (list: readonly string[], halt: string | undefined) => halt !== undefined && list.includes(halt);
const isHome = ({ halt }: Place) => isStop(stops.home, halt);
