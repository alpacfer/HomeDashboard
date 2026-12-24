// The buses: drivers like the others, of something ten times as heavy, who know the
// street and have a stop to call at. The timetable says when one sets out and until
// when it waits at the stop. In between it is in the traffic like everybody else, and
// late when that is slow.
import { bus as coach } from '@/lib/street/chassis';
import { STOPS, type Bus, type Direction } from '@/lib/street/traffic';
import { between, createDriver, type Driver } from './driver';
import { onto, pose } from './journeys';
import { choices } from './network';
import { LANE, locate, type Way } from './ways';

// For how long the doors are open at the least, and how far before the stop time
// a bus comes into the street for each metre of the way.
const STAY = 12, PACE = 7.2, SLACK = 24;
// What is known of a bus on the road, by the entry of the timetable it came from.
export type Service = { trip: Bus; driver: Driver; stop: number; eta: number; since: number };

const routes = new Map<Direction, { way: Way; stop: number }>();
function route(direction: Direction) {
  let one = routes.get(direction);
  if (!one) {
    const way = choices[direction][0].way(), { x, z } = STOPS[direction];
    let nearest = 0, least = Infinity;
    for (let i = 0; i < way.count; i++) {
      const away = (way.x[i] - x) ** 2 + (way.z[i] - z) ** 2;
      if (away < least) {
        least = away;
        nearest = i;
      }
    }
    routes.set(direction, (one = { way, stop: locate(way, x, z, nearest * way.step).at - coach.rear }));
  }
  return one;
}

export const nameOf = ({ line, direction, due }: Bus) => 'bus:' + line + ':' + direction + ':' + due;

export class Buses {
  readonly running: Service[] = [];

  clear() {
    this.running.length = 0;
  }

  // Take the timetable of this moment, and put the buses that really are in the street
  // in its place. `cold` when the street has just been filled: those that should be
  // under way are where they should be. Returns a driver who has just set out.
  run(trips: Bus[], t: number, now: number, cold: boolean, free: (way: Way, lane: number) => number, drivers: Driver[]) {
    const { running } = this;
    let n = 0;
    for (let i = 0; i < running.length; i++) if (drivers.includes(running[i].driver)) running[n++] = running[i];
    running.length = n;
    for (let i = 0; i < trips.length; i++) {
      const trip = trips[i], travel = trip.travel ?? 0;
      let known = false;
      for (let k = 0; k < n; k++) {
        const { due, line, direction } = running[k].trip;
        if (due === trip.due && line === trip.line && direction === trip.direction) known = true;
      }
      if (known) continue;
      const { way, stop } = route(trip.direction), until = t + ((trip.departure ?? trip.due) - now) / 1000;
      const here = stop + travel, there = cold && here > 6;
      // The time left until the doors should open, against what the way there takes.
      if (!there && (travel > 0 || until - (trip.dwell ?? STAY) - t > stop / PACE + SLACK || free(way, LANE) < 16)) continue;
      const seed = Math.imul(Math.floor(trip.due / 1000), 0x9e3779b1) ^ trip.line.length;
      const driver = createDriver(nameOf(trip), coach, way, seed, 0);
      professional(driver, trip.direction);
      driver.apart = true;
      onto(driver, way, there ? here : 1, LANE);
      driver.off = driver.aim = LANE + driver.bias;
      const docked = there && !travel;
      driver.speed = docked ? 0 : there ? 7 : Math.min(10, way.pace[0]);
      if (travel <= 0) driver.call = { at: stop, since: docked ? Math.min(t, until - (trip.dwell ?? STAY)) : Infinity, until, stay: STAY };
      running.push({ trip, driver, stop, eta: 40, since: docked ? driver.call!.since : Infinity });
      drivers.push(driver);
    }
    trips.length = 0;
    for (let i = 0; i < running.length; i++) {
      report(running[i], t, now);
      trips.push(running[i].trip);
    }
  }
}

// The people at the stop go by when the doors open and when they close.
function report(bus: Service, t: number, now: number) {
  const { trip, driver, stop } = bus, { state, call } = driver;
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
  // The stop on the bridge is a little out of the lane.
  d.bias = direction === 'west' ? 0.4 : 0;
  d.short = 1;
  d.polite = 0.7;
  d.forgets = false;
  d.home = LANE;
}
