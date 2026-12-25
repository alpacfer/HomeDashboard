// The buses: drivers like the others, of something ten times as heavy, who know the
// street and have a stop to call at. The timetable says when one sets out and until
// when it waits at the stop. In between it is in the traffic like everybody else, and
// late when that is slow.
//
// The 164 goes on through the town (./coaches), and for each that has left the map out
// there another comes back in some minutes later, which no board knows of.
import { bus as coach } from '@/lib/street/chassis';
import { STOPS, type Bus, type Direction } from '@/lib/street/traffic';
import { between, createDriver, type Driver } from './driver';
import { calls, townRun } from './coaches';
import { onto, pose } from './journeys';
import { choices } from './network';
import { coachWay, reaches } from './town';
import { LANE, type Way } from './ways';

// For how long the doors are open at the least, and how far before the stop time
// a bus comes into the street for each metre of the way.
const STAY = 12, PACE = 7.2, SLACK = 24;
// How many seconds the bus stands at its last stop, out of the picture, before it comes
// back, and how long it takes to the square about.
const RESTS = [250, 400] as const, BACK = 200;
// What is known of a bus on the road, by the entry of the timetable it came from.
export type Service = { trip: Bus; driver: Driver; stop: number; eta: number; since: number };

const routes = new Map<Direction, { way: Way; stop: number }>();
function route(direction: Direction) {
  let one = routes.get(direction);
  if (!one) {
    const way = direction === 'west' || direction === 'east' ? coachWay(direction === 'east') : choices[direction][0].way();
    routes.set(direction, (one = { way, stop: reaches(way, STOPS[direction].x, STOPS[direction].z) - coach.rear }));
  }
  return one;
}

export const nameOf = ({ line, direction, due }: Bus) => 'bus:' + line + ':' + direction + ':' + due;

export class Buses {
  readonly running: Service[] = [];
  // When those that are out of the picture come back.
  private readonly resting: number[] = [];

  clear() {
    this.running.length = this.resting.length = 0;
  }

  // When the next 164 to the Lidl leaves its stop on the square, by the time of day in
  // milliseconds: one that is on its way there, or stands there, or is on the board.
  expected = Infinity;

  // Take the timetable of this moment, and put the buses that really are in the street
  // in its place. `cold` when the street has just been filled: those that should be
  // under way are where they should be. Returns a driver who has just set out.
  run(trips: Bus[], t: number, now: number, cold: boolean, free: (way: Way, lane: number) => number, drivers: Driver[]) {
    const { running, resting } = this;
    let n = 0;
    for (let i = 0; i < running.length; i++) {
      const { driver, trip } = running[i];
      if (drivers.includes(driver)) running[n++] = running[i];
      else if (trip.direction === 'west') resting.push(t + between(driver, RESTS[0], RESTS[1]));
    }
    running.length = n;
    this.expected = Infinity;
    for (let i = 0; i < n; i++) if (running[i].trip.direction === 'west' && (running[i].trip.travel ?? 0) < 1) this.expect(running[i].trip);
    for (let i = 0; i < trips.length; i++) {
      const trip = trips[i], travel = trip.travel ?? 0;
      let known = false;
      for (let k = 0; k < n; k++) {
        const { due, line, direction } = running[k].trip;
        if (due === trip.due && line === trip.line && direction === trip.direction) known = true;
      }
      if (known) continue;
      if (trip.direction === 'west' && travel <= 0) this.expect(trip);
      const { way, stop } = route(trip.direction), until = t + ((trip.departure ?? trip.due) - now) / 1000;
      const here = stop + travel, there = cold && here > 6;
      // The time left until the doors should open, against what the way there takes.
      if (!there && (travel > 0 || until - (trip.dwell ?? STAY) - t > stop / PACE + SLACK || free(way, LANE) < 16)) continue;
      const driver = this.start(trip, way, there ? here : 1, LANE, drivers), docked = there && !travel;
      driver.speed = docked ? 0 : there ? 7 : Math.min(10, way.pace[0]);
      if (travel <= 0) driver.call = { at: stop, since: docked ? Math.min(t, until - (trip.dwell ?? STAY)) : Infinity, until, stay: STAY };
      if (docked) running[running.length - 1].since = driver.call!.since;
    }
    if (resting.length && t >= resting[0]) this.comeBack(t, now, free, drivers);
    trips.length = 0;
    for (let i = 0; i < running.length; i++) {
      report(running[i], t, now);
      trips.push(running[i].trip);
    }
  }

  private expect({ departure, due }: Bus) {
    this.expected = Math.min(this.expected, departure ?? due);
  }

  private start(trip: Bus, way: Way, at: number, lane: number, drivers: Driver[]) {
    const seed = Math.imul(Math.floor(trip.due / 1000), 0x9e3779b1) ^ trip.line.length;
    const driver = createDriver(nameOf(trip), coach, way, seed, 0), home = trip.direction === 'east';
    professional(driver, trip.direction);
    if (home || trip.direction === 'west') trip.town = townRun(driver.key, home);
    driver.apart = true;
    onto(driver, way, at, lane);
    driver.off = driver.aim = lane + driver.bias;
    this.running.push({ trip, driver, stop: route(trip.direction).stop, eta: 40, since: Infinity });
    drivers.push(driver);
    return driver;
  }
  private comeBack(t: number, now: number, free: (way: Way, lane: number) => number, drivers: Driver[]) {
    const { way } = route('east');
    if (free(way, 0) < 20) return;
    this.resting.shift();
    const p = { x: way.x[1], z: way.z[1], angle: Math.atan2(way.s[1], way.c[1]) };
    const driver = this.start({ line: '164', direction: 'east', due: Math.round(now) + BACK * 1000, realtime: false, ...p }, way, 1, 0, drivers);
    driver.speed = Math.min(9, way.pace[0]);
  }
}

// The people at the stop go by when the doors open and when they close.
function report(bus: Service, t: number, now: number) {
  const { trip, driver, stop } = bus, { state } = driver;
  if (state) {
    trip.x = state.x;
    trip.z = state.z;
    trip.angle = state.angle;
  } else {
    const p = pose(driver);
    trip.x = p.x;
    trip.z = p.z;
    trip.angle = Math.atan2(p.s, p.c);
  }
  trip.travel = driver.at - stop;
  if (trip.town) abroad(bus, t, now);
  const call = driver.call?.town ? undefined : driver.call;
  if (call) {
    if (call.since < Infinity) {
      bus.since = call.since;
      trip.departure = now + (call.until - t) * 1000;
      trip.dwell = call.until - call.since;
    } else {
      // They come out of the shelter when they see the bus, and stay there if it is
      // held up on the last metres.
      const left = Math.max(0, stop - driver.at) / Math.max(4, 0.6 * driver.speed + 2.5);
      const eta = left < bus.eta ? Math.max(left, bus.eta - Math.max(0, t - bus.since)) : bus.eta;
      bus.eta = Math.max(0.05, eta);
      trip.departure = now + (bus.eta + STAY) * 1000;
      trip.dwell = STAY;
    }
  }
  if (!call || call.since === Infinity) bus.since = t;
  trip.docked = !!call && call.since < Infinity;
}
// The 164 where the board does not look: on from its stop on the square, or on the way there.
function abroad({ trip, driver, stop }: Service, t: number, now: number) {
  const { home } = trip.town!, before = driver.at < stop - 1;
  if (home) {
    // Into the lane at the kerb once there is one.
    if (!calls(driver, trip, t, now) && !driver.call && before) {
      driver.call = { at: stop, since: Infinity, until: 0, stay: STAY };
      driver.home = LANE;
    }
    if (driver.call && !driver.call.town) driver.bias = stop - driver.at < 30 ? KERBSIDE : 0;
    else if (!before) driver.bias = 0;
  } else if (!driver.call || driver.call.town) {
    driver.home = undefined;
    if (driver.at > stop + 12 && !driver.call) driver.bias = 0;
    calls(driver, trip, t, now);
  }
}

// The stops of Ellegårdsvej are a little out of the lane.
const KERBSIDE = 0.4;
// Nobody drives a bus like a sports car.
function professional(d: Driver, direction: Direction) {
  d.temper = 'steady';
  d.nerve = between(d, 0.3, 0.6);
  d.care = 1;
  d.headway = 1.5;
  d.gap = 2.2;
  d.lively = 1.15;
  d.gentle = 1.45;
  d.eager = between(d, 0.8, 0.92);
  d.corner = 1.4;
  d.slow = 0.25;
  d.bias = direction === 'west' ? KERBSIDE : 0;
  d.short = 1;
  d.polite = 0.7;
  d.forgets = false;
  d.home = direction === 'east' ? undefined : LANE;
}
