// Those who live out in the town, in the houses of lib/street/town/homes.ts: who they are, what
// they are short of, and what they do about it. Nobody has a timetable. When the fridge is empty
// enough they go to the Lidl, by whatever suits them there and then (./means), and all of the way
// is theirs: out of the front door and down the path, into the car or to the stop or on along the
// pavement, in at the door of the shop, and with a bag back the same way, or another one.
// Those who have a car also drive off to somewhere else and come home again later.
//
// How somebody gets into their car and out of it is ./owncar, and how it is driven and parked
// lib/street/physics/cars/trips.ts. The same for a bicycle is ./ownbike and .../bikes/cycles.ts.
// Here is what they make up their minds about.
import { makes } from '@/lib/street/chassis';
import { ON, type StreetPhysics } from '@/lib/street/physics';
import { comesTo, type Cycle } from '@/lib/street/physics/bikes/cycles';
import { rideable } from '@/lib/street/physics/bikes/rides';
import { crossable } from '@/lib/street/physics/cars/ground';
import { Trips, type Trip } from '@/lib/street/physics/cars/trips';
import { stops, type StopName } from '@/lib/street/town';
import { homes, type Home } from '@/lib/street/town/homes';
import { ordinary } from '@/lib/street/town/places';
import { LOOKS as WALKERS, isSenior } from '@/lib/street/who';
import { fareTo } from '../boarding';
import { isFree } from '../errands';
import { DO, createPerson, type Host, type Person } from '../person';
import { byStand, dwellings, places, townPlace, wants, type Place } from '../places';
import type { Scene } from '../scene';
import { choose, type Choice, type Liking } from './means';
import type { Leg, Means, Outing } from './outing';
import { alight, goOver, leave, ride, waits } from './ownbike';
import { aisleBy, cross, endOf, getIn, getOut, isNear, roam, sit, stroll, type Stroll } from './owncar';
import { watch as follow } from './shopping';

// How many of them there are, how many have a car, and how many of them are out at a time. Of the
// others most have a bicycle.
export const NEIGHBOURS = 10;
const CARS = 6, OUT = 6, NIGHT = 3, PEDALS = 0.85;
// How short of something they have to be to go for it, how much whim there is in that, and how
// much more it takes the more of them are out already.
const WORTH = 1.0, WHIM = 0.4, EACH = 0.05;
// Off the map for so long, in seconds, and how long before the first of them come home.
const GONE = [70, 260] as const, FIRST = [6, 90] as const;
// When somebody cannot get out with the car, they do not try again before this.
const RATHER_NOT = 240;
// Somebody has to walk so much further than a bird flies, and a 164 is so fast between two stops.
const ROUND = 1.15, BUS = 8.5;
// How long anybody waits for a bus.
const LONG = 200;
const GOODS = wants.indexOf('goods'), FOOD = wants.indexOf('food'), AWAY = wants.indexOf('away'), REST = wants.indexOf('rest');
// The clothes they can have on.
const LOOKS: readonly number[] = [...Array.from({ length: 16 }, (_, i) => 32 + i), 52, 53, 54, 55];
// And of those who ride: nobody of them wears a helmet, and has nowhere to leave it.
const RIDERS: readonly number[] = [1, 3, 4, 9, 10, 11, 12, 13, 15, 17, 18, 20, 21, 23];
// The cars that fit into a drive.
const PAINTS = ordinary.filter((make) => makes[make].length < 4.75);

const shop = townPlace('lidl'), station = townPlace('station');
// Where the bus halts on the way out, and on the way home.
type Halt = StopName;
const OUTWARD: readonly Halt[] = ['kærvangen', 'stationWest'], HOMEWARD: Halt = 'stationEast';
const seats = new Map([...OUTWARD, HOMEWARD].map((halt) => [halt, places.filter((p) => p.halt === halt).map((p) => p.index)]));
// Whoever lives nearer to the station than this does not take a bus home from there: it does not
// halt again before they are past their house.
const BESIDE = 480;

export type Neighbour = {
  readonly p: Person; readonly home: Home; readonly door: number; readonly drive: number;
  // Their car, and whether they sit in it. Or their bicycle, and whether they sit on that.
  trip: Trip | undefined; inside: boolean;
  cycle: Cycle | undefined; on: boolean;
  readonly liking: Liking;
  // Whether they have what they went for, and are on the way home.
  back: boolean;
  // Not before then do they think about it again; when they last could not get out with the car,
  // and when they come home from off the map.
  thinks: number; stuck: number; due: number;
  readonly way: Stroll;
  // The end of the car that they go round.
  end: number;
};

export class Neighbours implements Host {
  readonly list: Neighbour[] = [];
  private readonly of = new Map<Person, Neighbour>();
  private readonly choice: Choice = { far: 0, load: true, wet: false, night: false, car: false, bike: false, bus: 0, walk: 0, ride: 0 };
  private physics?: StreetPhysics;

  // They are the last in the list of everybody.
  constructor(private readonly people: Person[], private readonly scene: Scene, private readonly outings: Outing[], random: () => number) {
    const looks = shuffled(LOOKS, random), riders = shuffled(RIDERS, random), all = shuffled(dwellings, random);
    // One of them lives where no car gets into the drive: they have neither the one nor the other.
    const narrow = all.find(({ house }) => !crossable(homes[house])), some = all.filter((one) => one === narrow || crossable(homes[one.house])).slice(0, NEIGHBOURS);
    for (const [i, { house, door, drive }] of some.entries()) {
      // The first of them have the cars.
      const home = homes[house], drives = crossable(home) && this.list.filter((n) => crossable(n.home)).length < CARS;
      const pedals = !drives && rideable(home) && random() < PEDALS, p = createPerson(people.length, pedals ? WALKERS + riders[i] : looks[i], random);
      p.rides = true;
      p.house = home;
      p.host = this;
      p.home = p.goal = door;
      p.until = Infinity;
      p.x = places[door].inX;
      p.z = places[door].inZ;
      const n: Neighbour = {
        p, home, door, drive, trip: undefined, inside: false, cycle: undefined, on: false, back: false, thinks: 0, stuck: -Infinity, due: Infinity, way: stroll(), end: 1,
        liking: { foot: 0.7 + 0.7 * random(), bike: 0.7 + 0.7 * random(), bus: 0.6 + 0.8 * random(), car: 0.7 + 0.7 * random() },
      };
      p.pace = isSenior(p.who) ? 0.92 + random() * 0.16 : 1.18 + random() * 0.42;
      this.list.push(n);
      this.of.set(p, n);
      people.push(p);
    }
  }

  // The cars that stand in their drives before anybody looks. Two of them have gone off somewhere.
  private furnish(physics: StreetPhysics) {
    const { random, time } = this.scene, { trips, drivers, crowd } = physics.fleet, paints = shuffled(PAINTS, random);
    let left = CARS;
    for (const n of this.list) {
      if (n.p.who >= WALKERS) n.cycle = physics.riders.own('cycle:' + n.home.index, n.p.who - WALKERS, Math.floor(random() * 1e6), n.home);
      if (!left || !crossable(n.home)) continue;
      const trip = (n.trip = trips.own('own:' + n.home.index, paints[left % paints.length], Math.floor(random() * 1e6), n.home));
      if (left-- > 2 && trips.stand(trip, drivers, crowd)) {
        const visit = trip.driver!.visit!;
        visit.afoot = true;
        visit.who = n.p.who;
        continue;
      }
      this.isAway(n, time + FIRST[0] + random() * (FIRST[1] - FIRST[0]));
    }
  }
  // At the wheel, somewhere off the map.
  private isAway(n: Neighbour, until: number) {
    const { p } = n;
    p.state = DO.away;
    p.goal = -1;
    p.need[AWAY] = 0;
    n.inside = n.back = true;
    n.due = until;
  }

  // --- What they make up their minds about.

  // At home, with nothing to do. What next?
  private think(n: Neighbour) {
    const { random, time, night, trading } = this.scene, { p } = n, { need } = p;
    n.thinks = time + 1 + 2 * random();
    let out = 0;
    for (let i = 0; i < this.list.length; i++) if (this.list[i].p.outing) out++;
    if (out >= (night ? NIGHT : OUT)) return;
    const least = WORTH + EACH * out, whim = () => WHIM * (random() - 0.5);
    const empty = trading ? Math.max(need[GOODS], 0.35 * need[GOODS] + 0.75 * need[FOOD]) + whim() - least : -1, bored = need[AWAY] + whim() - least - 0.15;
    if (empty < 0 && bored < 0) return;
    const to = empty >= bored ? 'lidl' : 'away', by = this.means(n, to);
    n.back = false;
    this.begins(n, by, to, by === 'car' || by === 'bike' ? 'getting in' : by === 'bus' ? 'to the stop' : 'walking there');
    p.until = time;
  }
  private begins({ p, home: { door }, trip, cycle }: Neighbour, by: Means, to: Outing['to'], leg: Leg) {
    this.ends(p);
    // As high as the floor behind the door that they come out of.
    if (p.state === DO.inside) p.level = p.goal === station ? places[station].y : p.house!.door.foot;
    p.outing = { key: p.body.key, who: p.who, by, to, from: 'town', leg, since: this.scene.time, ride: undefined, own: by === 'car' ? trip!.key : by === 'bike' ? cycle!.key : undefined, x: p.x, z: p.z, home: { x: door.x, z: door.z, angle: door.angle } };
    this.outings.push(p.outing);
  }
  private ends(p: Person) {
    const at = p.outing ? this.outings.indexOf(p.outing) : -1;
    if (at >= 0) this.outings.splice(at, 1);
    p.outing = p.fare = undefined;
  }
  private leg(p: Person, leg: Leg) {
    const o = p.outing;
    if (!o || o.leg === leg) return;
    o.leg = leg;
    o.since = this.scene.time;
  }

  // By what they go: the car if it is there, and whatever else there is.
  private hasCar({ trip, stuck }: Neighbour) {
    return !!trip && trip.doing === 'stands' && trip.at === 'home' && this.scene.time - stuck > RATHER_NOT;
  }
  private hasBike({ cycle }: Neighbour) {
    return cycle?.at === 'home' && cycle.rider.doing === ON.away && !!cycle.rider.state;
  }
  private means(n: Neighbour, to: 'lidl' | 'away' | 'home'): Means {
    const { scene, choice } = this, { random } = scene, { p } = n, goal = places[to === 'lidl' ? shop : n.door];
    choice.car = to !== 'home' && this.hasCar(n);
    choice.bike = to === 'lidl' && this.hasBike(n);
    if (to === 'away') return choice.car && random() < 0.85 ? 'car' : 'foot';
    choice.far = ROUND * Math.hypot(goal.x - p.x, goal.z - p.z);
    choice.load = to === 'lidl' || !!p.load;
    choice.wet = scene.wet;
    choice.night = scene.night;
    const from = this.halt(n, to === 'home');
    choice.bus = Infinity;
    if (from && scene.service[to === 'home' ? 'east' : 'west']) {
      const { x, z } = places[seats.get(from)![0]];
      choice.walk = ROUND * Math.hypot(x - p.x, z - p.z) + 60;
      choice.ride = Math.max(0, choice.far - choice.walk);
      // One knows when it leaves the square, and that it comes by a little later. When one comes
      // back from the end of the line nobody can say.
      choice.bus = to === 'home' ? choice.walk + 20 + 130 * random() : scene.expected + stops[from].at / BUS;
    }
    return choose(choice, n.liking, random);
  }
  // The stop that lies on their way, if there is one.
  private halt({ p, home }: Neighbour, homeward: boolean) {
    if (home.road.name !== 'avenue') return undefined;
    if (homeward) return home.at < BESIDE ? HOMEWARD : undefined;
    let best: Halt | undefined, least = 260;
    for (const halt of OUTWARD) {
      const { x, z } = places[seats.get(halt)![0]], far = Math.hypot(x - p.x, z - p.z);
      if (far >= least) continue;
      least = far;
      best = halt;
    }
    return best;
  }
  private toStop(n: Neighbour, homeward: boolean) {
    const halt = this.halt(n, homeward);
    if (!halt) return -1;
    n.p.fare = fareTo(homeward ? 'ellemosevej' : 'lidl');
    const list = seats.get(halt)!;
    for (let i = 0; i < list.length; i++) if (isFree(list[i], this.scene)) return list[i];
    return list[list.length - 1];
  }

  // Where to next, from wherever they are now: `decide` in ../../people asks.
  next(p: Person): number {
    const n = this.of.get(p)!, o = p.outing;
    p.fare = undefined;
    return !o ? n.door : n.back ? this.homeward(n, o) : this.outward(n, o);
  }
  private outward(n: Neighbour, o: Outing) {
    const { p, trip } = n, goal = o.to === 'away' ? station : shop;
    if (o.by === 'bike' && n.cycle!.at === 'home') {
      if (this.hasBike(n)) return n.drive;
      this.goesBy(o, 'foot');
    }
    if (o.by === 'car') {
      if (trip!.at === 'lidl') return this.to(p, 'walking there', goal);
      if (this.hasCar(n)) return n.drive;
      // Not with the car, then.
      const by = this.means(n, o.to === 'away' ? 'away' : 'lidl');
      this.goesBy(o, by);
      if (by === 'bus') this.leg(p, 'to the stop');
    }
    if (o.by === 'bus' && (o.leg === 'to the stop' || o.leg === 'waiting')) {
      const seat = this.scene.time - o.since < LONG ? this.toStop(n, false) : -1;
      if (seat >= 0) return this.to(p, 'to the stop', seat);
      // It has not come.
      this.goesBy(o, 'foot');
    }
    return this.to(p, 'walking there', goal);
  }
  private homeward(n: Neighbour, o: Outing) {
    const { p, trip, cycle } = n;
    // Back to where they have left it.
    if (o.by === 'bike' && cycle!.at === 'lidl' && cycle!.rider.state) return this.to(p, 'walking back', byStand);
    if (o.by === 'car' && trip!.at === 'lidl' && trip!.driver?.state) return this.to(p, 'walking back', aisleBy(trip!.driver.state));
    // They may take a bus home that they did not come with, and the other way about.
    if (o.leg === 'inside' && this.means(n, 'home') !== (o.by === 'bus' ? 'bus' : 'foot')) this.goesBy(o, o.by === 'bus' ? 'foot' : 'bus');
    if (o.by === 'bus' && (o.leg === 'inside' || o.leg === 'walking back' || o.leg === 'waiting there')) {
      const seat = o.leg !== 'waiting there' || this.scene.time - o.since < LONG ? this.toStop(n, true) : -1;
      if (seat >= 0) return this.to(p, 'walking back', seat);
    }
    return this.to(p, 'walking home', n.door);
  }
  private to(p: Person, leg: Leg, place: number) {
    this.leg(p, leg);
    return place;
  }
  private goesBy(o: Outing, by: Means) {
    o.by = by;
    o.own = undefined;
  }

  // How long they stay: at the shop as long as it takes, and at home until they think of
  // something. Whoever went in at the station has taken a train.
  stay(place: Place, p: Person) {
    const n = this.of.get(p)!, { random } = this.scene;
    if (place.index === shop) {
      n.back = true;
      p.need[FOOD] *= 0.3;
      return 0.5 * place.least + random() * place.most;
    }
    if (place.index === station) {
      n.back = true;
      p.need[AWAY] = 0;
      return GONE[0] + random() * (GONE[1] - GONE[0]);
    }
    p.need[REST] = 0;
    n.thinks = this.scene.time + 15 + 40 * random();
    return Infinity;
  }
  // How long they wait for a bus: until they do not believe in it any more.
  patience() {
    return LONG;
  }

  // --- In and out of the car, on to the bicycle and off it.

  // Returns whether they are clear of it, and go on by the net from there.
  dismount(p: Person) {
    const n = this.of.get(p)!, { time, dt } = this.scene;
    if (p.outing?.by === 'bike') return leave(p, n.cycle!, time, dt) && !goOver(p, n.cycle!, n.way, false, n.drive, time);
    if (!getOut(p, n.trip!, n, this.scene, this.physics!.traffic)) return false;
    p.car = undefined;
    p.goal = -1;
    // It may stand at the kerb, and then it is over to the pavement first.
    return !cross(p, n.trip!, n.home, n.way, false, this.scene.time);
  }
  mount(p: Person) {
    const n = this.of.get(p)!;
    if (p.outing?.by === 'bike') return this.saddles(n, n.cycle!);
    const trip = n.trip!, v = trip.driver?.visit;
    if (!v?.state || trip.doing !== 'stands') {
      // Somebody has towed it away.
      p.car = undefined;
      p.goal = -1;
      p.state = DO.roam;
      n.way.count = n.way.next = 0;
      n.way.into = false;
      n.stuck = this.scene.time;
      return true;
    }
    // Here is where one leaves the net for it.
    if (p.car !== v) {
      p.car = v;
      cross(p, trip, n.home, n.way, true, this.scene.time);
      return false;
    }
    p.body.ownerOf = trip.key;
    if (!getIn(p, trip, this.scene.dt)) return false;
    v.afoot = false;
    v.load = p.load;
    v.who = p.who;
    p.car = p.body.ownerOf = undefined;
    p.state = DO.away;
    p.goal = -1;
    n.inside = true;
    this.physics!.fleet.trips.go(trip, n.back ? 'home' : p.outing?.to === 'away' ? 'away' : 'lidl', this.scene.time);
    return true;
  }
  private saddles(n: Neighbour, cycle: Cycle) {
    const { p, way } = n;
    // Over to it first.
    if (p.goal >= 0) {
      if (waits(p, cycle, this.people, this.scene.time)) return false;
      p.goal = -1;
      if (cycle.rider.spot) return !goOver(p, cycle, way, true, n.drive, this.scene.time);
    }
    n.on = ride(p, cycle, n.back ? 'home' : 'lidl', this.physics!, this.scene.dt);
    return n.on;
  }
  // Across the ground between the two. Returns whether they go on from there by the net.
  roam(p: Person) {
    const n = this.of.get(p)!;
    if (!roam(p, n.way, this.scene)) return false;
    if (!n.way.into) return true;
    p.state = DO.mount;
    p.phase = 0;
    return false;
  }
  private getsOut(n: Neighbour) {
    const { p, home } = n, trip = n.trip!, driver = trip.driver!, v = driver.visit!;
    n.inside = false;
    v.afoot = true;
    p.car = v;
    p.state = DO.dismount;
    p.since = this.scene.time;
    p.phase = 0;
    p.goal = trip.at === 'lidl' ? aisleBy(driver.state!) : n.drive;
    sit(p, trip);
    p.level = this.scene.surface(p.x, p.z);
    n.end = endOf(trip, home, places[p.goal].x, places[p.goal].z);
    p.body.ownerOf = trip.key;
  }

  // --- One frame of all of them.

  step(physics: StreetPhysics | undefined, first: boolean) {
    const { scene, list } = this, { time, dt } = scene;
    this.physics = physics;
    if (first && physics) this.furnish(physics);
    if (!dt) return;
    for (let i = 0; i < list.length; i++) {
      const n = list[i], { p, trip } = n;
      if (n.inside) this.drives(n, trip!);
      else if (n.on) this.pedals(n, n.cycle!);
      else if (p.state === DO.inside) {
        if (p.outing) continue;
        if (p.goal === n.door && time >= n.thinks) this.think(n);
        else if (p.goal === station && time >= p.until) this.returns(n);
      } else if (p.state === DO.away) this.lostTheirWay(n);
      else if (trip && p.state === DO.walk && p.outing?.by === 'car' && trip.doing === 'stands' && p.goal >= 0 && places[p.goal].kind === 'car' && isNear(p, trip, n.home)) p.state = DO.mount;
      const bike = n.cycle?.rider.state;
      if (bike && p.body.ownerOf && p.state !== DO.mount && p.state !== DO.dismount && Math.hypot(p.x - bike.x, p.z - bike.z) > 1.25) p.body.ownerOf = undefined;
      const d = trip?.driver, o = d?.state;
      if (!d || !o) continue;
      // Whoever is clear of it goes round it like round any other, and the door is shut again.
      if (p.body.ownerOf && p.state !== DO.mount && p.state !== DO.dismount && Math.abs((p.z - o.z) * o.c - (p.x - o.x) * o.s) > o.width / 2 + 0.25) p.body.ownerOf = undefined;
      const v = d.visit!, held = (p.state === DO.dismount && !p.phase) || (p.state === DO.mount && p.phase > 0);
      if (v.door && !held) v.door = Math.max(0, v.door - dt * 2);
    }
  }
  // A bus has taken them off the map, or the clock has jumped. There is a train back.
  private lostTheirWay(n: Neighbour) {
    const { p } = n;
    this.ends(p);
    p.state = DO.inside;
    p.goal = station;
    p.until = this.scene.time + GONE[0] * (1 + this.scene.random());
    n.back = true;
  }
  // Home by train. And whoever has lost their car somewhere has been to fetch it.
  private returns(n: Neighbour) {
    const { trip } = n;
    if (trip && !trip.driver && trip.doing === 'away') this.isAway(n, this.scene.time);
    else {
      n.back = true;
      this.begins(n, 'foot', 'home', 'walking home');
    }
  }
  // On the bicycle until they have found a place for it.
  private pedals(n: Neighbour, cycle: Cycle) {
    const { p } = n, { rider: { doing, state }, at } = cycle;
    if (doing !== ON.away || !state) return;
    n.on = false;
    alight(p, cycle, this.scene.time);
    p.goal = at === 'lidl' ? byStand : n.drive;
    p.level = this.scene.surface(p.x, p.z);
  }
  private drives(n: Neighbour, trip: Trip) {
    const { p } = n, { time, random } = this.scene, { physics } = this, { driver } = trip;
    if (!physics) return;
    if (trip.doing === 'away') {
      // Off the map. They come home when they are done there.
      if (p.outing) {
        this.ends(p);
        this.isAway(n, time + GONE[0] + random() * (GONE[1] - GONE[0]));
      }
      if (time < n.due) return;
      n.due = Infinity;
      physics.fleet.trips.go(trip, 'home', time);
      return;
    }
    if (driver && !p.outing) {
      driver.visit!.who = p.who;
      this.begins(n, 'car', 'home', 'riding home');
    }
    if (trip.doing !== 'stands' || !driver?.state) return;
    if (trip.at === trip.to) this.getsOut(n);
    else if (trip.at === 'home') {
      // They cannot get out of their drive. By something else, then.
      n.stuck = time;
      this.getsOut(n);
    } else if (time > trip.refused + 12) physics.fleet.trips.go(trip, trip.to, time);
  }

  // What they are at now, once a frame. Returns false when they are home, or off the map.
  watch(p: Person) {
    const n = this.of.get(p)!, o = p.outing!, trip = n.trip;
    if (n.inside) {
      const { doing, to, driver: d } = trip!;
      // Whoever has found no place at the Lidl drives home as they came.
      if (to === 'home') n.back = true;
      o.ride = d && !d.gone ? trip!.key : undefined;
      if (d?.state) {
        o.x = p.x = d.state.x;
        o.z = p.z = d.state.z;
      }
      if (doing === 'parks' || (doing === 'looks' && !n.back)) this.leg(p, n.back ? 'parking at home' : 'parking');
      // Whoever turns the car round and tries again is still at it, until they have driven on.
      else if (Trips.moves(trip!) && (doing === 'rides' || !(o.leg === 'parking' && !n.back) && o.leg !== 'parking at home')) this.leg(p, n.back ? 'riding home' : 'riding');
      return true;
    }
    if (n.on) {
      const cycle = n.cycle!, { state } = cycle.rider;
      o.ride = state ? cycle.key : undefined;
      if (state) {
        o.x = p.x = state.x;
        o.z = p.z = state.z;
      }
      const parks = n.back ? 'parking at home' : 'parking';
      // How far along they are wavers by a hand's breadth: whoever has begun to park goes on with it.
      if (comesTo(cycle)) this.leg(p, parks);
      else if (o.leg !== parks) this.leg(p, n.back ? 'riding home' : 'riding');
      return true;
    }
    if (p.state === DO.dismount || p.state === DO.mount || p.state === DO.roam) {
      o.x = p.x;
      o.z = p.z;
      o.ride = undefined;
      return true;
    }
    // They have hardly set out, and are behind their door yet. Whoever is in the station is gone,
    // unless it is where they come from.
    if (p.state === DO.inside && p.goal !== shop) return p.goal === n.door ? !n.back : o.to === 'home';
    return follow(p, this.scene);
  }
}

function shuffled<T>(list: readonly T[], random: () => number) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}
