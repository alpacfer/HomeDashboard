// Whoever comes to the Lidl on wheels and does not live out here. Somebody who drives along the
// road out there and is short of something turns in, parks, shops, and drives on. And somebody
// who lives on the square and has left a car or a bicycle there may go by that: out of the square
// with it, there and back, and on foot from wherever they find a place for it then.
//
// On the square they are one of those of ../wheel and ../saddle, and out here one of these. The
// car, the bicycle and all that is known of who sits on it stay the same all the way.
import { CAR, ON, bays, type Cyclist, type StreetPhysics, type Visit } from '@/lib/street/physics';
import { comesTo, floor, stand, type Cycle } from '@/lib/street/physics/bikes/cycles';
import type { Gateway } from '@/lib/street/physics/cars/lot';
import type { Trip } from '@/lib/street/physics/cars/trips';
import { WITH_CHILD, LOOKS as WALKERS } from '@/lib/street/who';
import { DO, createPerson, type Host, type Person } from '../person';
import { byStand, places, townPlace, wants, type Place } from '../places';
import type { Scene } from '../scene';
import { become, wonder } from '../wishes';
import type { Leg, Means, Outing } from './outing';
import { alight, goOver, leave, ride, waits } from './ownbike';
import { aisleBy, cross, endOf, getIn, getOut, isNear, roam, sit, stroll, type Stroll } from './owncar';
import { watch as follow } from './shopping';

// How many of them there are at once: those who just come by, in a car and on a bicycle, and those
// from the square.
const DRIVERS = 2, RIDERS = 1, OURS = 4;
export const GUESTS = DRIVERS + RIDERS + OURS;
// How short of something somebody has to be to turn in, and to set out for it from the square.
const WORTH = 1.15, GOES = 1.2, WHIM = 0.4;
// How long somebody is on the road beyond the edge of the map, from there to here, in seconds, and
// how often they come by their own door in vain when there is nowhere to leave the car.
const ROUND = [25, 60] as const, ROUNDS = 3;
// How far from their door they would leave the car, and how much longer they keep away as long as
// there is no place that near.
const NEARBY = 75, LATER = 150;
// How often one of those who come by thinks about it, in seconds, and how far they are then.
const OFTEN = 0.8, EARLY = 130, ROOM = 45;
// The longest that somebody gets into a bay, and the clothes of those who come from elsewhere.
const LONGEST = 4.75, STRANGERS = 32, LOOKS = 16;
const GOODS = wants.indexOf('goods'), FOOD = wants.indexOf('food'), REST = wants.indexOf('rest');
const shop = townPlace('lidl'), end = townPlace('allé');
const gateways: readonly string[] = ['avenue', 'north', 'south', 'allé'] satisfies Gateway[];

type Guest = {
  readonly p: Person;
  // What they came with: the car on the square and out here, or the bicycle.
  visit: Visit | undefined; trip: Trip | undefined; rider: Cyclist | undefined; cycle: Cycle | undefined;
  // Whether they sit in it or on it, whether they have been to the shop, and whether they are on
  // the square again or as good as.
  inside: boolean; back: boolean; returns: boolean;
  // When they come in at the edge of the map there, and how often they have.
  due: number; rounds: number;
  // The end of the car that they go round.
  end: number; readonly way: Stroll;
};
// By which road one comes to the free bay that is nearest to a door, or nothing if there is none:
// `anyhow` they come all the same, and look for themselves.
export function roadTo({ x, z }: Place, { visits, crowd }: StreetPhysics['fleet'], anyhow: boolean) {
  let best = bays[0], least = Infinity;
  for (const bay of bays) {
    const far = Math.hypot(bay.footX - x, bay.footZ - z) + (visits.isFree(bay, crowd) ? 0 : 500);
    if (bay.pump || far >= least) continue;
    least = far;
    best = bay;
  }
  // Nobody comes out of Kongelysvej who has not driven into it: its other end is closed.
  return least < NEARBY || anyhow ? best.yard.links.findLast(({ road }) => road !== 'farEast')!.road : undefined;
}
// What goes from one who is somebody to the next.
function be(p: Person, o: Person) {
  p.who = p.body.look = o.who;
  p.home = o.home;
  p.load = o.load;
  p.pace = o.pace;
  p.need.set(o.need);
}

export class Guests implements Host {
  readonly list: Guest[] = [];
  private readonly of = new Map<Person, Guest>();
  private readonly asked = new WeakSet<object>();
  private wait = 0;
  private turn = 0;
  private physics?: StreetPhysics;

  // They are the last in the list of everybody, and nobody yet: who they are they get from whoever
  // turns in.
  constructor(private readonly people: Person[], private readonly scene: Scene, private readonly outings: Outing[], random: () => number) {
    for (let i = 0; i < GUESTS; i++) {
      const p = createPerson(people.length, STRANGERS, random);
      p.rides = true;
      p.host = this;
      p.state = DO.away;
      const guest: Guest = { p, visit: undefined, trip: undefined, rider: undefined, cycle: undefined, inside: false, back: false, returns: false, due: 0, rounds: 0, end: 1, way: stroll() };
      this.list.push(guest);
      this.of.set(p, guest);
      people.push(p);
    }
  }
  private idle() {
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].visit && !this.list[i].trip && !this.list[i].rider) return this.list[i];
    return undefined;
  }
  // They are done here, and somebody else can be one of these.
  private free(g: Guest) {
    const v = g.trip?.driver?.visit ?? g.visit, d = v ?? g.rider;
    if (d) d.asked = 0;
    if (v) v.west = false;
    if (g.trip) this.physics?.fleet.trips.drop(g.trip);
    this.ends(g.p);
    g.visit = g.trip = g.rider = g.cycle = undefined;
    g.inside = g.back = g.returns = false;
    g.due = g.rounds = 0;
    g.p.state = DO.away;
    g.p.goal = -1;
    g.p.body.ownerOf = undefined;
  }
  private ends(p: Person) {
    const at = p.outing ? this.outings.indexOf(p.outing) : -1;
    if (at >= 0) this.outings.splice(at, 1);
    p.outing = undefined;
  }
  private leg(p: Person, leg: Leg) {
    const o = p.outing;
    if (!o || o.leg === leg) return;
    o.leg = leg;
    o.since = this.scene.time;
  }

  // --- Those from the square.

  // How many of them are on the way already, or on the way to what they go by.
  private ours() {
    let n = 0;
    for (let i = 0; i < this.outings.length; i++) if (this.outings[i].from === 'square' && this.outings[i].own) n++;
    return n;
  }

  // Whether somebody who lives there and has something to go by goes to the Lidl now. If so they
  // walk to where it stands: `own` is its name.
  goes(p: Person, by: Means, own: string) {
    const { scene } = this;
    if (p.home < 0 || p.load || !scene.trading || this.ours() >= OURS || (by === 'bike' && scene.wet)) return false;
    if (1.1 * p.need[GOODS] + 0.7 * p.need[FOOD] + WHIM * scene.random() < GOES) return false;
    const { inX: x, inZ: z, angle } = places[p.home];
    p.outing = { key: p.body.key, who: p.who, by, to: 'lidl', from: 'square', leg: 'getting in', since: scene.time, ride: undefined, own, x: p.x, z: p.z, home: { x, z, angle } };
    this.outings.push(p.outing);
    return true;
  }
  // And off with it.
  setsOff(p: Person, visit?: Visit, rider?: Cyclist) {
    const g = this.idle();
    if (!g || p.outing!.leg !== 'getting in') return this.ends(p);
    // From here on they stop for nothing else.
    if (visit) visit.west = true;
    if (rider) rider.asked = Infinity;
    g.visit = visit;
    g.rider = rider;
    g.inside = true;
    be(g.p, p);
    this.hands(p, g.p);
  }
  private hands(from: Person, to: Person) {
    const o = from.outing;
    if (!o) return;
    to.outing = o;
    o.key = to.body.key;
    from.outing = undefined;
  }
  // Home again, and out of it or off it: they are one of those of the square from here on.
  handsBack(p: Person, key: string) {
    const g = this.list.find((one) => one.returns && (one.visit ?? one.rider)?.key === key);
    if (!g) return;
    this.hands(g.p, p);
    this.leg(p, 'walking home');
    // With what they have bought they go nowhere else first.
    (p.car ?? p.bike)!.errand = p.home;
    this.free(g);
  }

  // --- Those who just come by.

  private hungry(needs: Float32Array | undefined) {
    return !!needs && 1.1 * needs[GOODS] + 0.7 * needs[FOOD] + WHIM * (this.scene.random() - 0.5) > WORTH;
  }
  private invite(physics: StreetPhysics) {
    const { random, night } = this.scene, { fleet, riders } = physics;
    const g = this.idle();
    if (!g) return;
    let cars = 0, bikes = 0;
    for (let i = 0; i < this.list.length; i++) if (this.list[i].p.outing) continue;
      else if (this.list[i].trip) cars++;
      else if (this.list[i].rider) bikes++;
    if (cars < (night ? 1 : DRIVERS)) for (let n = 0; n < fleet.drivers.length; n++) {
      const d = fleet.drivers[(this.turn = (this.turn + 1) % fleet.drivers.length)], from = d.way.name.split('-')[0], gate = d.way.gates[d.gate];
      if (!d.way.town || d.trip || d.legs || d.duty || d.broken || d.make.habit || d.make.length > LONGEST || d.at > EARLY || !d.state || this.asked.has(d) || !gateways.includes(from) || (gate && gate.line - d.at < ROOM)) continue;
      this.asked.add(d);
      const v = d.visit;
      const who = v && v.who >= 0 ? v.who : this.someone(), wish = v ?? { needs: undefined as Float32Array | undefined, home: -1, load: 0 };
      wonder(wish, random);
      if (!this.hungry(wish.needs)) return;
      const trip = fleet.trips.adopt(d, from as Gateway);
      if (!trip) return;
      trip.gateway = gateways[Math.floor(random() * gateways.length)] as Gateway;
      g.trip = trip;
      g.inside = true;
      become(g.p, wish, who, random);
      d.visit!.who = who;
      return;
    }
    if (bikes >= RIDERS || this.scene.wet || !stand.some((spot) => riders.isFree(spot)) || !floor.every((spot) => riders.isFree(spot))) return;
    for (let i = 0; i < riders.list.length; i++) {
      const d = riders.list[i];
      if (d.cycle || d.spot || d.at < d.way.ends + 6 || d.at > d.way.ends + EARLY || WITH_CHILD.includes(d.look) || this.asked.has(d)) continue;
      this.asked.add(d);
      wonder(d, random);
      if (!this.hungry(d.needs)) return;
      g.rider = d;
      g.inside = true;
      become(g.p, d, WALKERS + d.look, random);
      return;
    }
  }
  // Clothes that nobody else out there has on.
  private someone() {
    const first = Math.floor(this.scene.random() * LOOKS);
    for (let i = 0; i < LOOKS; i++) {
      const who = STRANGERS + ((first + i) % LOOKS);
      if (!this.people.some((p) => p.who === who && (p.host || p.car))) return who;
    }
    return STRANGERS + first;
  }

  // --- One frame of all of them.

  step(physics: StreetPhysics) {
    const { scene, list } = this, { dt } = scene;
    this.physics = physics;
    if (!dt) return;
    for (let i = 0; i < list.length; i++) {
      const g = list[i], { p } = g;
      if (g.inside) {
        if (g.visit || g.trip) this.drives(g, physics);
        else this.rides(g, physics);
        continue;
      }
      if (!g.trip && !g.cycle) continue;
      // Out of the town on foot, since what they came with is gone.
      if (p.state === DO.away) {
        this.free(g);
        continue;
      }
      const o = g.trip?.driver?.state ?? g.cycle?.rider.state;
      if (!o) continue;
      if (g.trip && p.state === DO.walk && g.back && p.goal >= 0 && places[p.goal].kind === 'car' && isNear(p, g.trip)) p.state = DO.mount;
      const clear = g.trip ? Math.abs((p.z - o.z) * o.c - (p.x - o.x) * o.s) > o.width / 2 + 0.25 : Math.hypot(p.x - o.x, p.z - o.z) > 1.25;
      if (p.body.ownerOf && p.state !== DO.mount && p.state !== DO.dismount && clear) p.body.ownerOf = undefined;
      const v = g.trip?.driver?.visit, held = (p.state === DO.dismount && !p.phase) || (p.state === DO.mount && p.phase > 0);
      if (v?.door && !held) v.door = Math.max(0, v.door - dt * 2);
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = OFTEN;
    // Whoever wants to go home looks all the time, and in a jam as well.
    for (let i = 0; i < list.length; i++) if (list[i].returns && list[i].visit && !list[i].visit!.bay) list[i].visit!.asked = 0;
    if (scene.trading) this.invite(physics);
  }
  // When somebody who is off the map comes in again.
  private away() {
    return this.scene.time + ROUND[0] + this.scene.random() * (ROUND[1] - ROUND[0]);
  }
  private drives(g: Guest, { fleet }: StreetPhysics) {
    const { time } = this.scene, { trips } = fleet, { p, trip } = g;
    if (!trip) {
      // On the square, on the way out of it or back in it.
      const v = g.visit!, d = v.driver, gone = d.gone || !fleet.drivers.includes(d);
      if (g.returns) {
        if (!gone) return;
        // They have found no place, and drive round. At some point they give it up.
        if (!g.due) {
          if (++g.rounds > ROUNDS) return this.free(g);
          g.due = this.away();
        }
        if (time < g.due) return;
        this.comesIn(g, d, d.luck, fleet);
      } else if (gone) g.trip = trips.comes(d.key, d.paint, d.luck, 'north', this.away());
      else if (d.way.town && !d.legs && d.state) {
        g.trip = trips.adopt(d, 'avenue');
        // Home it is round by the bridge in the north, where they can get to their bay from.
        if (g.trip) g.trip.gateway = 'north';
        else this.free(g);
      }
      return;
    }
    const d = trip.driver;
    if (d && d.visit!.who !== p.who) d.visit!.who = p.who;
    if (trip.doing === 'stands') {
      if (!g.back) this.getsOut(g);
      else if (time > trip.refused + 12) trips.go(trip, 'home', time);
      return;
    }
    // Whoever has found no place gives it up.
    if (trip.to !== 'lidl') g.back = true;
    if (trip.doing === 'away') {
      if (trip.due < Infinity) return;
      if (!p.outing || !g.back) return this.free(g);
      if (!g.due) g.due = this.away();
      if (time < g.due) return;
      this.comesIn(g, trip, trip.seed, fleet);
    } else if (g.back && d?.state && !d.way.town && !d.legs) {
      if (p.outing) this.isBack(g, d.visit!);
      else this.free(g);
    }
  }
  // From the edge of the map, by the road that leads past a place for them.
  private comesIn(g: Guest, { key, paint }: { key: string; paint: number }, seed: number, fleet: StreetPhysics['fleet']) {
    const road = roadTo(places[g.p.home], fleet, this.scene.time > g.due + LATER), v = road && fleet.enter(key, paint, seed, road);
    if (v) this.isBack(g, v);
  }
  // On the square, and looking for a place to stop near their own door.
  private isBack(g: Guest, v: Visit) {
    const { p } = g;
    if (g.trip) this.physics!.fleet.trips.drop(g.trip);
    g.trip = undefined;
    g.visit = v;
    g.returns = true;
    g.due = 0;
    this.wantsHome(p, v);
    v.who = p.who;
    v.west = false;
    v.asked = 0;
    v.doing = CAR.ride;
  }
  private wantsHome(p: Person, d: { needs?: Float32Array; home: number; load: number }) {
    p.need[GOODS] = 0;
    p.need[REST] = 2;
    (d.needs ??= new Float32Array(wants.length)).set(p.need);
    d.home = p.home;
    d.load = p.load;
  }
  private rides(g: Guest, { riders }: StreetPhysics) {
    const { p, rider } = g, d = rider!, { cycles } = riders;
    if (d.gone || !riders.list.includes(d)) {
      if (g.cycle) cycles.drop(g.cycle);
      this.free(g);
    } else if (g.returns) return;
    else if (!g.cycle) g.cycle = cycles.adopt(d);
    else if (g.cycle.to === 'home') {
      if (!cycles.drop(g.cycle, p.outing && places[p.home])) return;
      g.cycle = undefined;
      if (!p.outing) return this.free(g);
      g.returns = true;
      this.wantsHome(p, d);
      d.asked = 0;
    } else if (d.doing === ON.away && d.state) {
      g.inside = false;
      alight(p, g.cycle, this.scene.time);
      p.goal = byStand;
      p.level = this.scene.surface(p.x, p.z);
    }
  }
  private getsOut(g: Guest) {
    const { p } = g, trip = g.trip!, { state } = trip.driver!, v = trip.driver!.visit!;
    g.inside = false;
    v.afoot = true;
    p.car = v;
    p.state = DO.dismount;
    p.since = this.scene.time;
    p.phase = 0;
    p.goal = aisleBy(state!);
    sit(p, trip);
    p.level = this.scene.surface(p.x, p.z);
    g.end = endOf(trip, undefined, places[p.goal].x, places[p.goal].z);
    p.body.ownerOf = trip.key;
  }

  // --- On foot: see Host.

  next(p: Person) {
    const g = this.of.get(p)!, o = g.trip?.driver?.state, back = g.back;
    this.leg(p, back ? 'walking back' : 'walking there');
    if (!back) return shop;
    return o ? aisleBy(o) : g.cycle?.rider.state ? byStand : end;
  }
  stay(place: Place, p: Person) {
    const g = this.of.get(p)!;
    g.back = true;
    p.need[FOOD] *= 0.3;
    return 0.5 * place.least + this.scene.random() * place.most;
  }
  patience() {
    return 0;
  }
  dismount(p: Person) {
    const g = this.of.get(p)!, { time, dt } = this.scene;
    if (g.cycle) return leave(p, g.cycle, time, dt) && !goOver(p, g.cycle, g.way, false, byStand, time);
    if (!getOut(p, g.trip!, g, this.scene, this.physics!.traffic)) return false;
    p.car = undefined;
    return true;
  }
  mount(p: Person) {
    const g = this.of.get(p)!, { trip, cycle } = g, { time, dt } = this.scene, physics = this.physics!;
    if (cycle) {
      if (p.goal >= 0) {
        if (waits(p, cycle, this.people, time)) return;
        p.goal = -1;
        if (cycle.rider.spot && goOver(p, cycle, g.way, true, byStand, time)) return;
      }
      g.inside = ride(p, cycle, 'home', physics, dt);
      return;
    }
    const v = trip?.driver?.visit;
    if (!v?.state || trip!.doing !== 'stands') {
      p.car = undefined;
      p.state = DO.roam;
      g.way.count = g.way.next = 0;
      g.way.into = false;
      return;
    }
    if (p.car !== v) {
      p.car = v;
      cross(p, trip!, undefined, g.way, true, time);
      return;
    }
    p.body.ownerOf = trip!.key;
    if (!getIn(p, trip!, dt)) return;
    v.afoot = false;
    v.load = p.load;
    p.car = p.body.ownerOf = undefined;
    p.state = DO.away;
    p.goal = -1;
    g.inside = true;
    physics.fleet.trips.go(trip!, 'home', time);
  }
  roam(p: Person) {
    const g = this.of.get(p)!;
    if (!roam(p, g.way, this.scene)) return false;
    if (!g.way.into) return true;
    p.state = DO.mount;
    p.phase = 0;
    return false;
  }
  // What they are at now, for whoever follows them.
  watch(p: Person) {
    const g = this.of.get(p)!, o = p.outing!;
    if (!g.inside) {
      if (p.state !== DO.dismount && p.state !== DO.mount && p.state !== DO.roam) follow(p, this.scene);
      o.x = p.x;
      o.z = p.z;
      o.ride = undefined;
      return true;
    }
    const d = g.trip ? g.trip.driver : g.visit?.driver ?? g.rider, state = d && !d.gone ? d.state : undefined;
    o.ride = state ? d!.key : undefined;
    if (state) {
      o.x = p.x = state.x;
      o.z = p.z = state.z;
    }
    const comes = g.returns ? (g.visit ? g.visit.doing === CAR.come && !!g.visit.driver.legs : g.rider!.doing === ON.arrive || g.rider!.doing === ON.park)
      : g.trip ? !g.back && (g.trip.doing === 'parks' || g.trip.doing === 'looks') : !!g.cycle && !g.back && comesTo(g.cycle);
    if (comes) this.leg(p, g.returns ? 'parking at home' : 'parking');
    else if (g.returns ? o.leg !== 'parking at home' : g.back || g.trip?.doing === 'rides' || o.leg !== 'parking') this.leg(p, g.back ? 'riding home' : 'riding');
    return true;
  }
}
