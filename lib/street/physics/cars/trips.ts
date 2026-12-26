// Those with a car of their own and somewhere to go: from their drive to the Lidl and home
// again, or off to work and back in the evening. The same car is there all day. When it leaves
// the map it comes back later, and when it stands somewhere it stands there until its owner
// has walked back to it.
//
// Where it goes is for its owner to say (lib/street/people/town). What is here is the driving:
// which way leads there, where to leave the car (./parking), how to get in and out again
// (./manoeuvre), and what to do if that does not work out. On the road they drive like
// everybody else.
//
// Whoever lives elsewhere and only wants to go shopping is one of them for as long as that takes:
// `adopt` makes one out of somebody who drives by, `comes` lets one come in from off the map, and
// `drop` leaves them to themselves again.
import { chassis } from '@/lib/street/chassis';
import { kerbOf, type Home } from '@/lib/street/town/homes';
import { byGear, lay, lengthOf, longOf, turnedBack, type Arc } from './arcs';
import { advance, halt, lost, shut } from './chain';
import { chance, createDriver, nextGate, type Driver } from './driver';
import { groundOf, lot, type Box } from './ground';
import { onto, rejoin } from './journeys';
import { lapOf, lotExit, lotWay, type Gateway } from './lot';
import { courtesies, isFree, upTo, wait } from './manners';
import { Search, type Plan } from './manoeuvre';
import { comesBy, fits, think, thoughts, type Place } from './parking';
import { gatewayOf, wayBack, wayFrom, wayHome, wayOn, type Goal } from './routes';
import type { Crowd } from './sight';
import { createVisit } from './visits';
import { read, type Way } from './ways';

// Standing with nobody at the wheel or somebody who has not said where to; at the wheel and
// looking for a way out; on it; on the road; looking for a place; on the way into it; and
// off the map.
export type Doing = 'stands' | 'starts' | 'leaves' | 'rides' | 'looks' | 'parks' | 'away';
export type Trip = {
  // The name of the car, and which one it is.
  readonly key: string; readonly paint: number; readonly seed: number; readonly home: Home | undefined;
  // By which road whoever does not live here comes to the Lidl, and leaves it again.
  gateway: Gateway;
  driver: Driver | undefined;
  doing: Doing; to: Goal;
  // Where it stands, while it does, and on which ground it was moved about last. And the last time
  // they gave up trying to get out.
  at: Goal | undefined; yard: Goal; refused: number;
  // When somebody who is off the map sets off home.
  due: number;
  // The place that they are after, the next best ones, how far they have got in thinking about
  // it, and how often it has come to nothing.
  place: (Place & Box) | undefined; readonly ideas: Place[]; thought: number; tries: number; again: number;
  // The road that they are leaving or on their way to, and where they get onto it, or off it: so
  // far along the last part of the way out, or the first one of the way in.
  road: Way | undefined; joint: number;
  // The way for which `far` was worked out, which is where on it they pass their house.
  passes: Way | undefined; far: number;
  // Where they like to be in a lane, which counts for nothing where it is narrow.
  bias: number;
};

// How fast one goes there, forwards and backwards, and how far a way out goes along the road.
const SLOW = 3, BACK = 1.5, RUN = 40;
// How far before their house or the car park somebody begins to look, and when it is too late.
const SOON = 115, LATE = 26, BEFORE = 24;
// How far they turn the wheel for it, which is less than they could, and how much room they
// leave to what stands there.
const LOCK = 0.52, SPARE = 0.22;
// The same for whoever has thought about it once in vain.
const TIGHT = 0.57;
// So many steps of a search and so many places a frame, for everybody together.
const STEPS = 9, IDEAS = 2, BEST = 4;
// How often they look whether they can go, in seconds, and from how far before the place where
// they have to wait: nobody else is in between.
const LOOKS = 0.25, FIRST = 3.8;
// For how long somebody stands in the road who wants to back off it, and cannot.
const ENOUGH = 14;
// How far one goes on until one stands, for somebody who brakes as one does before a turn.
const stopping = (v: number) => 3 + 0.8 * v + (v * v) / 3;
// How near somebody has to be behind them to be in the way of backing in.
const CLOSE = 22;
const blank = (): Place => ({ x: 0, z: 0, angle: 0, worse: Infinity, at: 0 });

export class Trips {
  readonly list: Trip[] = [];
  private readonly search = new Search();
  private readonly claimed: Box[] = [];
  private readonly idea = blank();
  private looked = 0;
  // Whose way is looked at next, for whether it is still free.
  private turn = 0;

  // Somebody's own car. It is nowhere yet.
  own(key: string, paint: number, seed: number, home?: Home): Trip {
    const trip: Trip = {
      key, paint, seed, home, gateway: gatewayOf(home), driver: undefined, doing: 'away', to: 'away', at: undefined, yard: 'home', refused: -Infinity, due: Infinity,
      place: undefined, ideas: Array.from({ length: BEST }, blank), thought: 0, tries: 0, again: 0, road: undefined, joint: 0, passes: undefined, far: Infinity, bias: 0,
    };
    this.list.push(trip);
    return trip;
  }
  // Somebody who is on the road by which they come to the Lidl, and not past the crossing on it.
  // Returns nothing if there is no way there from where they are.
  adopt(d: Driver, gateway: Gateway) {
    if (d.trip || d.legs || d.duty || !rejoin(d, lotWay(gateway), 0.3, d.at)) return undefined;
    const trip = this.own(d.key, d.paint, d.luck);
    trip.gateway = gateway;
    trip.driver = d;
    trip.doing = 'rides';
    trip.to = trip.yard = 'lidl';
    trip.bias = d.bias;
    d.trip = trip;
    d.fails = Infinity;
    d.visit ??= createVisit(d);
    return trip;
  }
  // Somebody who comes in at the edge of the map, from `due` on, as soon as there is room.
  comes(key: string, paint: number, seed: number, gateway: Gateway, due: number) {
    const trip = this.own(key, paint, seed);
    trip.gateway = gateway;
    trip.to = trip.yard = 'lidl';
    trip.due = due;
    return trip;
  }
  // On by themselves from here, or gone.
  drop(trip: Trip) {
    const at = this.list.indexOf(trip);
    if (at >= 0) this.list.splice(at, 1);
    if (this.search.busy === trip) this.search.busy = undefined;
    if (trip.driver) trip.driver.trip = undefined;
  }
  // The clock has jumped, and everybody is gone. Whoever stood somewhere still does, and those
  // who were on the road come home later.
  begin(drivers: Driver[]) {
    this.search.busy = undefined;
    for (const trip of this.list) {
      const d = trip.driver;
      if (!d) continue;
      if (trip.doing === 'starts') trip.doing = 'stands';
      if (trip.doing === 'stands') drivers.push(d);
      else this.leaveMap(trip, -Infinity);
    }
  }
  private driverOf(trip: Trip, way: Way) {
    const d = createDriver(trip.key, chassis(trip.paint), way, trip.seed, 0);
    d.trip = trip;
    d.fails = Infinity;
    d.eager = Math.min(1.2, d.eager);
    // Out there everybody keeps to the middle of the lane: see ./commuters.
    trip.bias = d.bias = Math.max(-0.12, Math.min(0.12, d.bias));
    d.visit = createVisit(d);
    trip.driver = d;
    return d;
  }

  // Stand the car in its drive before anybody looks. Returns whether there was a place for it.
  stand(trip: Trip, drivers: Driver[], crowd: Crowd) {
    const { home } = trip;
    if (!home) return false;
    const way = wayFrom(home, 'lidl', 0), d = this.driverOf(trip, way);
    this.claims(trip);
    this.forget(trip);
    for (let n = 0; n < 11; n++) this.weigh(trip, think(n, d, home, way, crowd, this.claimed, this.idea));
    const [place] = trip.ideas;
    if (place.worse === Infinity) {
      trip.driver = undefined;
      return false;
    }
    this.put(trip, d, place);
    drivers.push(d);
    return true;
  }
  private put(trip: Trip, d: Driver, place: Place) {
    const { rear } = d.make, c = Math.cos(place.angle), s = Math.sin(place.angle), long = 4;
    const way = lay('stands', [[{ x: place.x - (rear + long) * c, z: place.z - (rear + long) * s, a: place.angle, gear: 1, bend: 0, length: long }]], SLOW);
    way.town = true;
    onto(d, way, longOf(way), 0);
    d.off = d.aim = d.bias = 0;
    d.legs = [way];
    d.leg = 0;
    d.call = { at: longOf(way), since: -Infinity, until: Infinity, stay: 0 };
    this.stands(trip, d, 'home');
  }
  private stands(trip: Trip, d: Driver, at: Goal) {
    trip.doing = 'stands';
    trip.at = trip.yard = at;
    trip.place = undefined;
    trip.tries = 0;
    d.backs = false;
    d.visit!.stands = true;
    d.signal = 0;
  }

  // --- What the owner says.

  // At the wheel, and off to somewhere. From off the map it is home, as soon as there is room.
  go(trip: Trip, to: Goal, time: number) {
    trip.to = to;
    trip.tries = 0;
    trip.again = time;
    if (trip.driver) trip.doing = 'starts';
    else trip.due = time;
  }
  // Whether the car is on its way, and not still where it stood.
  static moves = ({ doing }: Trip) => doing !== 'stands' && doing !== 'starts' && doing !== 'away';

  // --- One frame of all of them.

  // `count` is how many there are out in the town, and `most` how many there may be.
  update(time: number, crowd: Crowd, drivers: Driver[], count: number, most: number, free: (way: Way, lane: number) => number) {
    const { list, search } = this, looks = time - this.looked >= LOOKS || time < this.looked;
    if (looks) {
      this.looked = time;
      this.turn = (this.turn + 1) % 4;
    }
    for (let i = 0; i < list.length; i++) {
      const trip = list[i], d = trip.driver;
      if (!d) {
        if (time >= trip.due && (trip.home ? trip.to === 'home' : trip.to === 'lidl')) this.arrive(trip, time, drivers, count, most, free);
        continue;
      }
      if (d.gone) {
        this.leaveMap(trip, time);
        continue;
      }
      if (d.broken || !d.state) continue;
      if (looks) {
        const lap = lapOf(d.way);
        d.minds = !!lap && d.at > lap.enters - 22 && d.at < Math.max(lap.enters, lap.to) + 22 || trip.to === 'lidl' && !!lap && d.at > lap.to;
        this.mayGo(d, crowd);
      }
      // Every second or so, whether it still goes the way that they have thought of.
      if (looks && i % 4 === this.turn && d.legs && (trip.doing === 'leaves' || trip.doing === 'parks') && d.back <= 0 && !(d.call && d.call.since < Infinity && d.leg === d.legs.length - 1) && shut(d, crowd)) this.again(trip, d, time);
      if (trip.doing === 'starts') this.setOff(trip, d, time, crowd);
      else if (trip.doing === 'leaves') this.leaves(trip, d, time);
      else if (trip.doing === 'rides') this.rides(trip, d, time);
      else if (trip.doing === 'looks') this.looks(trip, d, time, crowd);
      else if (trip.doing === 'parks') this.parks(trip, d, time);
    }
    if (search.busy && search.step(STEPS)) {
      const trip = search.busy as Trip, plan = search.found;
      search.busy = undefined;
      if (!trip.driver || trip.driver.gone || !trip.driver.state) return;
      if (trip.doing === 'starts') this.out(trip, trip.driver, plan, time);
      else if (trip.doing === 'looks') this.into(trip, trip.driver, plan, time);
    }
  }

  private leaveMap(trip: Trip, time: number) {
    trip.driver = trip.at = trip.place = undefined;
    trip.doing = 'away';
    // Whoever has missed their own house turns round somewhere out there.
    trip.due = trip.to === 'home' && trip.home ? time + 45 : Infinity;
  }
  private arrive(trip: Trip, time: number, drivers: Driver[], count: number, most: number, free: (way: Way, lane: number) => number) {
    trip.due = time + 1.5;
    const d = this.driverOf(trip, trip.home ? wayHome(trip.home, (trip.tries++ * 0.37 + (trip.seed % 97) / 97 + time / 600) % 1) : lotWay(trip.gateway)), { way } = d, space = free(way, 0);
    if (space < 15 || (way.town && count >= most)) {
      trip.driver = undefined;
      return;
    }
    onto(d, way, 0.5, 0);
    d.off = d.aim = d.bias;
    d.speed = Math.min(way.pace[0] * d.eager, Math.sqrt(2.4 * (space - 8)) + 2);
    trip.doing = 'rides';
    trip.due = Infinity;
    trip.tries = 0;
    drivers.push(d);
  }

  // Whoever stands before a pavement or a road looks whether they can go.
  private mayGo(d: Driver, crowd: Crowd) {
    const gate = nextGate(d);
    if (!gate?.way.mouth) return;
    // The way is shut again behind each of them.
    const left = gate.line - d.at - d.nose;
    if (left > FIRST) return;
    // Whoever has set off goes on.
    if (gate.way.open && left < 0.1 && Math.abs(d.speed) > 0.25) d.going = true;
    gate.way.open = !d.going && Math.abs(d.speed) < 2 && isFree(d, upTo(gate), crowd);
    // Somebody close behind them who has to make room first.
    if (!gate.way.open && d.stood > 3 && d.way.gear < 0) d.pleads = true;
  }

  // --- Out of where they stand.

  private setOff(trip: Trip, d: Driver, time: number, crowd: Crowd) {
    const { search } = this, o = d.state!;
    if (search.busy || time < trip.again) return;
    const home = trip.yard === 'home' ? trip.home : undefined, luck = chance(d), road = home ? wayFrom(home, trip.to, luck) : trip.home ? wayBack(trip.home, trip.to, luck) : lotExit(trip.gateway);
    const { rear } = d.make, x = o.x - rear * o.c, z = o.z - rear * o.s, near = comesBy(road, x, z, 0, 30);
    if (near === Infinity) return this.refuse(trip, time);
    trip.road = road;
    this.claims(trip);
    this.think(trip, d, road, near, home, o.x, o.z, o.angle, false, crowd);
  }
  private think(trip: Trip, d: Driver, way: Way, near: number, home: Home | undefined, x: number, z: number, a: number, into: boolean, crowd: Crowd) {
    const { make, state } = d, around = home ? 24 : 15;
    this.search.begin(trip, {
      ground: home ? groundOf(home) : lot, make, line: { way, from: Math.max(0, near - around), to: near + around }, x: x - make.rear * Math.cos(a), z: z - make.rear * Math.sin(a), a, into,
      spare: SPARE / (1 + trip.tries), lock: trip.tries ? TIGHT : LOCK, persists: trip.tries > 0 && !into, crowd, self: state, claimed: this.claimed,
    });
  }
  private refuse(trip: Trip, time: number) {
    trip.again = time + 1.5 + trip.tries;
    if (++trip.tries < 9) return;
    trip.tries = 0;
    // Halfway into somewhere nobody just stays.
    if (!trip.driver!.visit!.stands) return;
    trip.refused = time;
    trip.doing = 'stands';
  }
  private out(trip: Trip, d: Driver, plan: Plan | undefined, time: number) {
    const road = trip.road!, home = trip.yard === 'home' ? trip.home : undefined;
    if (!plan) return this.refuse(trip, time);
    const groups = byGear(plan.arcs), last = groups[groups.length - 1], run = { way: road, from: plan.at, to: Math.min(longOf(road), plan.at + RUN) };
    const legs = groups.map((arcs, i) => this.leg('out', arcs, i === groups.length - 1 && arcs[0].gear > 0 ? [arcs, run] : [arcs]));
    // Whoever stands right on the line of the road already has nothing to steer first.
    if (!last || last[0].gear < 0) legs.push(this.leg('out', undefined, [run]));
    trip.joint = last?.[0].gear > 0 ? lengthOf(last) : 0;
    // To the left or to the right, for whoever sees them come out.
    const at = read(road, plan.at), o = d.state!, turn = (at.x - o.x) * -at.s + (at.z - o.z) * at.c > 0 ? 1 : -1;
    groups.forEach((arcs, i) => {
      const end = lengthOf(arcs) + (i === groups.length - 1 ? (arcs[0].gear > 0 ? 9 : 0) : 0);
      if (home) courtesies(legs[i], home, 0, end, turn, d);
      else if (!i) wait(legs[i], (arcs[0].gear > 0 ? d.nose : d.tail) + 0.25, end, turn, d);
    });
    this.take(trip, d, legs);
    d.leg = -1;
    d.bias = 0;
    trip.at = undefined;
    trip.doing = 'leaves';
    d.trip!.passes = undefined;
    advance(d);
  }
  private leg(name: string, arcs: readonly Arc[] | undefined, parts: Parameters<typeof lay>[1]) {
    const way = lay(name, parts, arcs && arcs[0].gear < 0 ? BACK : SLOW);
    way.town = true;
    return way;
  }
  private take(trip: Trip, d: Driver, legs: Way[]) {
    d.legs = legs;
    d.leg = 0;
    // However long they have stood here, it was not because they could not get on.
    d.stood = d.stuck = 0;
    d.next = 0;
    trip.tries = 0;
  }
  private leaves(trip: Trip, d: Driver, time: number) {
    if (this.taken(trip, d)) return;
    // As long as they have not set off, nobody need wait for them.
    d.visit!.stands = !d.leg && d.at < 0.3 && Math.abs(d.speed) < 0.05;
    if (d.leg === d.legs!.length - 1 && d.at > trip.joint + 6) {
      // Out on the road, and it is a journey like any other.
      const { off, aim, lane, going } = d, at = d.at - trip.joint;
      this.free(d);
      onto(d, trip.road!, this.from(trip) + at, lane);
      d.off = off;
      d.aim = aim;
      d.going ||= going && !!nextGate(d) && d.at + d.nose > nextGate(d)!.line;
      d.bias = trip.bias;
      trip.doing = 'rides';
    } else if (lost(d)) this.again(trip, d, time);
  }
  // On along the road that they were on, if they still stand on it. Returns whether they do.
  private backOn(trip: Trip, d: Driver) {
    const o = d.state!, { rear } = d.make, x = o.x - rear * o.c, z = o.z - rear * o.s, at = comesBy(trip.road!, x, z, 0, 0.8);
    if (at === Infinity || read(trip.road!, at).c * o.c + read(trip.road!, at).s * o.s < 0.97) return false;
    this.free(d);
    d.bias = trip.bias;
    d.stood = d.stuck = 0;
    return rejoin(d, trip.road!, 0.9, at);
  }
  // Where on the road the way out comes to it.
  private from(trip: Trip) {
    const way = trip.driver!.way, joint = Math.round(trip.joint / way.step);
    return comesBy(trip.road!, way.x[joint], way.z[joint], 0, 3);
  }
  private free(d: Driver) {
    d.backs = false;
    d.legs = d.call = undefined;
    d.leg = 0;
  }
  // A blow, or somebody with a rope, has put them on a road and off the way that they had.
  private taken(trip: Trip, d: Driver) {
    if (d.legs) return false;
    d.backs = false;
    d.bias = trip.bias;
    trip.place = undefined;
    trip.doing = 'rides';
    return true;
  }
  // It does not go on from here: another way out, from where they stand. For whoever is as good
  // as in, that will do.
  private again(trip: Trip, d: Driver, time: number) {
    const home = trip.to === 'home' ? trip.home : undefined;
    if (trip.doing === 'parks' && this.backOn(trip, d)) {
      // They have not left the road yet, or not as far as to need a way back to it.
      if (home) this.miss(trip);
      else this.look(trip, time);
      return;
    }
    d.call = { at: d.at, since: Infinity, until: Infinity, stay: 0 };
    trip.place = undefined;
    if (trip.doing === 'parks') trip.yard = trip.to;
    trip.doing = 'starts';
    trip.again = time + 0.5 + Math.min(6, d.stood / 4);
    d.stood = 0;
  }

  // --- On the road, and looking for a place.

  private rides(trip: Trip, d: Driver, time: number) {
    const { way } = d;
    if (d.legs || trip.to === 'away') return;
    if (trip.to === 'lidl') {
      const lap = lapOf(way);
      if (lap && way.name.endsWith('-lidl') && d.at > lap.enters - BEFORE) this.look(trip, time);
      return;
    }
    if (trip.passes !== way) {
      trip.passes = way;
      const kerb = trip.home && kerbOf(trip.home);
      trip.far = kerb ? comesBy(way, kerb.x, kerb.z, d.at + 5, 9) : Infinity;
    }
    const far = trip.far - d.at;
    if (far < SOON && far > LATE) this.look(trip, time);
  }
  private look(trip: Trip, time: number) {
    trip.doing = 'looks';
    trip.again = time;
    this.forget(trip);
  }
  private forget(trip: Trip) {
    trip.thought = 0;
    trip.place = undefined;
    for (const idea of trip.ideas) idea.worse = Infinity;
  }
  // Keep the best few.
  private weigh({ ideas }: Trip, place: Place | undefined) {
    if (!place || place.worse >= ideas[BEST - 1].worse) return;
    const last = ideas.pop()!;
    Object.assign(last, place);
    let i = ideas.length;
    while (i && ideas[i - 1].worse > last.worse) i--;
    ideas.splice(i, 0, last);
  }
  private claims(trip: Trip) {
    const { claimed, list } = this;
    claimed.length = 0;
    for (let i = 0; i < list.length; i++) if (list[i] !== trip && list[i].place) claimed.push(list[i].place!);
  }
  private looks(trip: Trip, d: Driver, time: number, crowd: Crowd) {
    const { way } = d, home = trip.to === 'home' ? trip.home : undefined;
    // Past their own house, or twice round the car park: that was it.
    if (home ? trip.passes !== way || trip.far - d.at < LATE - 8 : !lapOf(way)) return this.miss(trip);
    if (!home && d.at > longOf(way) - 12) return this.goHome(trip, d);
    if (this.search.busy || time < trip.again || Math.abs(d.off - d.lane) > 0.6) return;
    this.claims(trip);
    if (trip.thought < thoughts(home)) {
      for (let n = 0; n < IDEAS; n++) this.weigh(trip, think(trip.thought++, d, home, way, crowd, this.claimed, this.idea));
      return;
    }
    const best = trip.ideas[0], ahead = best.at - d.at;
    if (best.worse === Infinity || (!home && ahead < 0)) {
      // Nothing here yet. A little further on it may look otherwise.
      this.forget(trip);
      trip.again = time + 1.2;
      return;
    }
    // One that is further round the car park they look at when they get there.
    if (!home && ahead > 45) return;
    if (!fits(best, d, home, crowd, this.claimed)) return this.other(trip, time);
    const { make } = d;
    trip.place = { ...best, length: make.length, width: make.width };
    this.think(trip, d, way, home ? trip.far : best.at, home, best.x, best.z, best.angle, true, crowd);
  }
  private miss(trip: Trip) {
    if (this.search.busy === trip) this.search.busy = undefined;
    trip.place = undefined;
    trip.doing = 'rides';
    trip.far = -Infinity;
  }
  // Nowhere to be had. Home again, then, and that begins on the same line.
  private goHome(trip: Trip, d: Driver) {
    const road = lotExit(trip.gateway), o = d.state!, { rear } = d.make;
    this.miss(trip);
    trip.to = 'home';
    trip.passes = undefined;
    if (rejoin(d, road, 0.3, comesBy(road, o.x - rear * o.c, o.z - rear * o.s, 0, 5))) d.lane = d.from = 0;
  }

  // --- Into it.

  // The next best one then.
  private other(trip: Trip, time: number) {
    trip.place = undefined;
    trip.ideas.push(Object.assign(trip.ideas.shift()!, { worse: Infinity }));
    if (++trip.tries <= 5 && trip.ideas[0].worse < Infinity) return;
    this.forget(trip);
    trip.tries = 0;
    trip.again = time + (trip.to === 'home' ? 0.3 : 1);
  }
  private into(trip: Trip, d: Driver, plan: Plan | undefined, time: number) {
    const { way } = d, home = trip.to === 'home' ? trip.home : undefined, arcs = plan?.arcs.map(turnedBack).reverse();
    const joint = arcs ? comesBy(way, arcs[0].x, arcs[0].z, d.at + 1, 0.8) : Infinity;
    if (!arcs || joint < d.at + stopping(Math.abs(d.speed)) || joint > d.at + 130) {
      this.other(trip, time);
      return;
    }
    const groups = byGear(arcs), run = { way, from: Math.max(0, d.at - 12), to: joint }, first = groups[0], rolls = first[0].gear > 0;
    // Nobody stops in the road to back in with somebody right behind them, if there is another way.
    if (!rolls && d.behind.gap < CLOSE && trip.ideas[1].worse < Infinity && trip.tries < 3) return this.other(trip, time);
    const legs = [this.leg('in', undefined, rolls ? [run, first] : [run]), ...groups.slice(rolls ? 1 : 0).map((group) => this.leg('in', group, [group]))];
    if (home) {
      const at = read(way, joint), turn = (home.drive.x - at.x) * -at.s + (home.drive.z - at.z) * at.c > 0 ? 1 : -1;
      if (rolls) courtesies(legs[0], home, joint - run.from, longOf(legs[0]), turn, d);
      else courtesies(legs[1], home, 0, longOf(legs[1]), turn, d);
    } else for (const leg of legs) if (leg.gear < 0) wait(leg, d.tail + 0.25, longOf(leg), 0, d);
    const { off, aim, lane, going } = d, from = d.at - run.from;
    this.take(trip, d, legs);
    onto(d, legs[0], from, lane);
    d.off = off;
    d.aim = aim;
    d.going ||= going && !!nextGate(d) && nextGate(d)!.line - from - d.nose < 0;
    trip.road = way;
    trip.joint = joint - run.from;
    trip.doing = 'parks';
    halt(d);
  }
  private parks(trip: Trip, d: Driver, time: number) {
    if (this.taken(trip, d)) return;
    const { call } = d;
    // They keep to the line that they have thought of.
    d.bias = 0;
    d.backs = d.legs!.some((leg, i) => i >= d.leg && leg.gear < 0);
    if (d.leg === d.legs!.length - 1 && call && call.since < Infinity) this.stands(trip, d, trip.to);
    // However long it takes nobody lets them. Then they drive on, if they are still in the road.
    else if (lost(d) || (d.stood > ENOUGH + 12 * (1 - d.nerve) && d.leg < 2 && d.at < 0.8 && d.way.gear < 0)) this.again(trip, d, time);
  }
}
// Out of the square and into the town.
export const onward = (trip: Trip, luck: number) => wayOn(trip.home, trip.to, luck);
