// Those who come to the car park or for petrol. The timetable in lib/street/drives.ts
// says who comes in which minute and how long they stay. They come through the traffic
// like everybody else, so they are there when they are there, and what the driver does
// outside the car starts when it stands.
import { chassis, visiting } from '@/lib/street/chassis';
import { stayOf, type Visitor } from '@/lib/street/drives';
import { chance, createDriver, type Driver } from './driver';
import { giveUp, onto, pose } from './journeys';
import type { Way } from './ways';
import { free, reach, yardOf, type Destination } from './yards';

const destinations: readonly Destination[] = ['parking', 'circle', 'shell'];
export type Visit = { driver: Driver; destination: Destination; minute: number; arrives: number; leaves: number };

// How long somebody takes for a way, from one place on it to another, with the road to
// themselves.
function lasts(way: Way, from: number, to: number) {
  let time = 0;
  for (let i = Math.round(from / way.step); i < to / way.step; i++) time += way.step / (0.9 * way.pace[Math.min(i, way.count - 1)]);
  return time;
}
// Where they are after so many seconds on it, or before the end of so many.
function after(way: Way, from: number, time: number) {
  let i = Math.round(from / way.step);
  while (i < way.count - 1 && time > 0) time -= way.step / (0.9 * way.pace[i++]);
  return time > 0 ? Infinity : i * way.step;
}
function before(way: Way, to: number, time: number) {
  let i = Math.round(to / way.step);
  while (i > 0 && time > 0) time -= way.step / (0.9 * way.pace[i--]);
  return time > 0 ? -Infinity : i * way.step;
}

// Where the back axle is when the car stands at the end of its way in, and the end of
// the way out of the bay.
const stops = new Map<Way, number>();
function stopOf(destination: Destination, minute: number, rear: number) {
  const { ways, stand } = yardOf(destination, minute), [way] = ways;
  let stop = stops.get(way);
  if (stop === undefined) stops.set(way, (stop = reach(way, stand.x, stand.z)));
  return stop - rear;
}
const endOf = (way: Way) => (way.count - 1) * way.step - 1.2;

// On to the next of their ways, which begins about where the last one ended.
export function nextLeg(d: Driver) {
  const { state, legs } = d;
  if (!state || !legs) return;
  const { rear } = d.make, way = legs[++d.leg];
  onto(d, way, reach(way, state.x - rear * state.c, state.z - rear * state.s, 0, 40), 0);
  if (way.gear < 0) d.call = { at: endOf(way), since: Infinity, until: 0, stay: 0.4 + 0.8 * chance(d) };
}

// Whoever stands before the turn while the driveway is taken holds up everybody behind
// them. If one of those stands where the queue has to go that keeps the driveway taken,
// nobody would ever move again. So after a minute or so they have had enough and drive on.
const PATIENT = 45;
// Before a car that stands right across the way in they stop well short of the line.
const NEAR = 8;
export function fedUp(d: Driver) {
  const gate = d.way.gates[d.gate];
  return !!d.legs && d.leg === 0 && !d.broken && gate?.way === free && gate.hold - d.at - d.nose < NEAR && !d.going &&
    d.stood > PATIENT * (2 - d.nerve);
}

export class Visits {
  readonly live: Visit[] = [];
  // The last minute whose visitor has set out, or stayed at home, for each destination.
  private readonly last = new Map<Destination, number>();

  begin() {
    this.live.length = 0;
    this.last.clear();
  }

  // Who sets out in this frame. `cold` when the street has just been filled: whoever
  // should be under way is where they should be.
  run(seconds: number, seed: number, cold: boolean, free: (way: Way, lane: number) => number, drivers: Driver[]) {
    const { live, last } = this, now = Math.floor(seconds / 60);
    let n = 0;
    for (let i = 0; i < live.length; i++) if (drivers.includes(live[i].driver)) {
      if (fedUp(live[i].driver)) giveUp(live[i].driver);
      live[n++] = live[i];
    }
    live.length = n;
    for (let k = 0; k < destinations.length; k++) {
      const destination = destinations[k];
      for (let minute = cold ? now - 2 : now; minute <= now + 1; minute++) {
        if (minute <= (last.get(destination) ?? -Infinity)) continue;
        const { arrives, leaves } = stayOf(destination, minute, seed), at = seconds - 60 * minute;
        const { ways } = yardOf(destination, minute), paint = visiting[pick(minute, seed, k) % visiting.length];
        const stop = stopOf(destination, minute, chassis(paint).rear);
        if (at < arrives - lasts(ways[0], 1, stop) - 2) continue;
        last.set(destination, minute);
        // Nobody comes to a place that is still taken.
        if (!cold && (this.taken(destination, minute) || free(ways[0], 0) < 14)) continue;
        let leg = 0, place = at < arrives ? before(ways[0], stop, arrives - at) : stop;
        if (cold && at > leaves) {
          let left = at - leaves;
          place = after(ways[0], stop, left);
          while (place === Infinity && leg < ways.length - 1) {
            left -= lasts(ways[leg], leg ? 0 : stop, ways[leg].count * ways[leg].step);
            place = after(ways[++leg], 1, Math.max(0.1, left));
          }
        }
        if (!cold) place = 1;
        if (!Number.isFinite(place)) continue;
        const d = createDriver(destination + minute, chassis(paint), ways[leg], pick(minute, seed, k + 7), 0);
        d.id = d.key;
        d.apart = true;
        // They know the place, and that it is narrow.
        d.bias *= 0.35;
        d.legs = ways;
        d.leg = leg;
        onto(d, ways[leg], place, 0);
        d.off = d.aim = 0;
        const stands = cold && at >= arrives && at <= leaves, way = ways[leg];
        d.speed = stands ? 0 : way.gear * 0.9 * way.pace[Math.min(way.count - 1, Math.round(place / way.step))];
        const since = stands ? 60 * minute + arrives : Infinity, stay = leaves - arrives;
        if (leg === 0 && at <= leaves) d.call = { at: stop, since, until: stands ? since + stay : 0, stay };
        else if (way.gear < 0) d.call = { at: endOf(way), since: Infinity, until: 0, stay: 0.6 };
        drivers.push(d);
        live.push({ driver: d, destination, minute, arrives, leaves });
      }
    }
  }

  private taken(destination: Destination, minute: number) {
    const [way] = yardOf(destination, minute).ways;
    return this.live.some(({ driver }) => driver.legs?.[0] === way && driver.leg === 0 && (driver.call || driver.legs.length > 1));
  }

  // What there is to see of them, for whoever draws them and the drivers on foot.
  // `late` is by how much each of them is behind the timetable.
  report(seconds: number, out: Visitor[]) {
    let n = 0;
    for (let i = 0; i < this.live.length; i++) {
      const { driver: d, destination, minute, arrives, leaves } = this.live[i], { state, call } = d;
      if (d.gone) continue;
      const v = (out[n++] ??= {
        x: 0, z: 0, angle: 0, ride: { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 }, paint: 0, destination, minute, key: '', owner: '', late: 0,
      });
      if (state) {
        v.x = state.x;
        v.z = state.z;
        v.angle = state.angle;
      } else {
        const p = pose(d);
        v.x = p.x;
        v.z = p.z;
        v.angle = Math.atan2(p.s, p.c);
      }
      if (v.key !== d.key) v.owner = 'owner' + d.key;
      v.key = d.key;
      v.paint = d.paint;
      v.destination = destination;
      v.minute = minute;
      v.driver = d;
      const inside = !call || d.leg > 0, clock = inside ? leaves + 1 : call.since < Infinity ? arrives + seconds - call.since : arrives - 9;
      v.late = seconds - 60 * minute - clock;
    }
    out.length = n;
  }
}
const pick = (minute: number, seed: number, salt: number) => {
  let n = Math.imul((minute + 1) * 3 + salt + Math.imul(seed + 5, 977), 0x9e3779b1);
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b);
  return (n ^ (n >>> 13)) >>> 1;
};
