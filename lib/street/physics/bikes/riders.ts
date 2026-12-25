// Everybody on a bicycle, from the moment they ride in at one edge of the map until they
// leave it at another. In between nobody moves them but themselves, and whoever hits
// them. It is to them what ../cars/fleet is to the cars.
import type { Actor } from '@/lib/street/model';
import { SEAT } from '@/lib/street/who';
import type { Cast } from '../cast';
import type { ObjectState } from '../body';
import { bustle, Luck } from '../cars/journeys';
import type { Crowd } from '../cars/sight';
import { here, read } from '../cars/ways';
import { pedalled } from './motion';
import { Cycles } from './cycles';
import { errand, leaveAt } from './errand';
import type { Spot } from './parking';
import { ride } from './pilot';
import { ON, createCyclist, onto, type Cyclist } from './rider';
import { BASE, REAR, choices, entries, lines, onward, type Line, type Track } from './tracks';
import type { StreetEvents } from '@/lib/street/events';
import type { Home } from '@/lib/street/town/homes';

// How many come in a minute by each track, when it is neither busy nor quiet, and how
// many there can be at once: on the square, and out in the town, where each of them is on
// the way for four minutes.
const flow: Record<Line, number> = { south: 3.5, north: 3.3, east: 1.4, west: 2.6 };
const MOST = 20, TOWN = 12;
const outside = (d: Cyclist) => d.at < d.way.begins || d.at > d.way.ends;
// The names by which the camera finds one of each stream.
const names: Record<Line, string> = { south: 'bike1', north: 'bike-1', east: 'bridgeBike1', west: 'bridgeBike-1' };
const lineOf = (way: Track) => way.name.split('-')[0] as Line;

export class Riders {
  readonly list: Cyclist[] = [];
  // Those that belong to somebody who lives here.
  readonly cycles = new Cycles();
  private luck = new Luck();
  private next = new Map<Line, { due: number; more: number }>();
  private serial = 0;

  // The street is filled afresh, since the clock has jumped: riders here and there along
  // the tracks, as if they had come in one by one. What is parked stays there, since
  // whoever left it is still about.
  begin(t: number, seed: number) {
    const { list } = this;
    const luck = (this.luck = new Luck(Math.imul(seed + 5, 0x5bd1e995) ^ Math.floor(t)));
    this.next.clear();
    let n = 0;
    for (const d of list) {
      if (d.doing === ON.away || d.doing === ON.fetch || d.cycle) list[n++] = d;
      else d.gone = true;
    }
    list.length = n;
    for (const line of entries) {
      this.next.set(line, { due: t + luck.next() * 12, more: 0 });
      const apart = (5 * 60) / (flow[line] * bustle(t, seed)), { begins, count, step } = choices[line][0].way();
      const length = line === 'east' || line === 'west' ? count * step : lines[line].to - lines[line].from + begins;
      for (let at = 15 + apart * luck.next(); at < length - 20; at += 6 - apart * Math.log(1 - 0.98 * luck.next())) {
        const d = this.create(onward(line, at, luck.next()), t);
        onto(d, d.way, at, d.side);
        d.aim = d.lane = d.side;
        d.speed = 0.8 * d.cruise;
        list.push(d);
      }
    }
    this.name();
  }
  private create(way: Track, t: number) {
    return createCyclist('rider:' + this.serial++ + ':' + Math.floor(t), way, Math.floor(this.luck.next() * 2 ** 31), 0);
  }
  // A bicycle that somebody has left at a place, `luck` being any number.
  park(spot: Spot, luck: number) {
    const d = createCyclist('left:' + this.serial++ + ':' + spot.index, choices[spot.line][0].way(), Math.floor(luck * 2 ** 31), 0);
    leaveAt(d, spot);
    this.list.push(d);
    return d;
  }
  // One that somebody owns who lives here, in front of their house.
  own(key: string, look: number, seed: number, home: Home) {
    const cycle = this.cycles.own(key, look, seed, home);
    this.list.push(cycle.rider);
    return cycle;
  }
  private readonly free = (spot: Spot) => this.isFree(spot);
  // Whether a place is free, and nobody is on the way there.
  isFree(spot: Spot) {
    for (let i = 0; i < this.list.length; i++) if (this.list[i].spot === spot) return false;
    return true;
  }

  // Those who have left go, and those who come in come in.
  update(t: number, seed: number, crowd: Crowd) {
    const { list } = this;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      // Past the end of the way, and nobody rides out of the picture from anywhere else.
      if (d.gone || (d.doing === ON.ride && !d.cycle && d.at > (d.way.count - 1) * d.way.step - 3)) d.gone = true;
      else list[n++] = d;
    }
    list.length = n;
    this.cycles.step(this.free);
    this.arrive(t, seed, crowd);
    this.name();
  }

  private arrive(t: number, seed: number, crowd: Crowd) {
    const { luck, list } = this;
    let out = 0, away = 0;
    for (let i = 0; i < list.length; i++) if (list[i].cycle) continue;
      else if (outside(list[i])) away++;
      else if (list[i].doing !== ON.away) out++;
    for (let i = 0; i < entries.length; i++) {
      const line = entries[i], next = this.next.get(line)!;
      if (t < next.due) continue;
      const way = onward(line, 0, luck.next()), space = free(way, crowd);
      if ((line === 'east' ? away >= TOWN : out >= MOST) || space < 5) {
        next.due = t + 1.5;
        continue;
      }
      // One by one, and now and then two or three who set off at the same light.
      if (next.more > 0) next.more--;
      else next.more = Math.min(3, Math.floor(-0.75 * Math.log(1 - luck.next())));
      next.due = t + (next.more ? 1 + 2.4 * luck.next() : 3 - Math.log(1 - 0.98 * luck.next()) * Math.max(4, 95 / (flow[line] * bustle(t, seed)) - 4));
      const d = this.create(way, t);
      onto(d, way, 0.5, d.side);
      d.aim = d.lane = d.side;
      d.speed = Math.min(d.cruise, 1.5 + space * 0.4);
      list.push(d);
      return;
    }
  }

  // The camera follows somebody who has most of their way still in front of them.
  private name() {
    for (const line of entries) {
      let holder: Cyclist | undefined;
      for (let i = 0; i < this.list.length; i++) if (this.list[i].id === names[line]) holder = this.list[i];
      if (holder && (holder.doing !== ON.ride || share(holder) > 0.86)) holder.id = holder = undefined;
      for (let i = 0; i < this.list.length && !holder; i++) {
        const d = this.list[i], done = share(d);
        if (d.doing !== ON.ride || d.id || d.spot || done <= 0.18 || done >= 0.5 || lineOf(d.way) !== line) continue;
        holder = d;
        d.id = names[line];
      }
    }
  }

  // Put them into the picture, where the last frame left them.
  place(cast: Cast) {
    for (let i = 0; i < this.list.length; i++) {
      const d = this.list[i], a = cast.place(), { state } = d;
      a.ride = cast.ride();
      a.key = d.key;
      a.id = d.id;
      a.cyclist = d;
      if (state) {
        a.x = state.x;
        a.z = state.z;
        a.angle = state.angle;
      } else if (d.spot) {
        a.x = d.spot.x;
        a.z = d.spot.z;
        a.angle = d.spot.angle;
      } else {
        read(d.way, d.at);
        a.angle = Math.atan2(here.s, here.c);
        a.x = here.x - d.off * here.s + REAR * here.c;
        a.z = here.z + d.off * here.c + REAR * here.s;
      }
      showRider(d, a);
    }
  }
}

// How much of the way over the square somebody has behind them.
const share = ({ at, way: { begins, ends, count, step } }: Cyclist) => (at - begins) / (Math.min(ends, count * step) - begins);
// How much of the beginning of a way is empty.
function free(way: Track, crowd: Crowd) {
  let least = 30;
  for (let i = 0; i < crowd.count; i++) {
    const dx = crowd.x[i] - way.x[0], dz = crowd.z[i] - way.z[0];
    if (Math.abs(dz * way.c[0] - dx * way.s[0]) > 0.6 + crowd.who[i].width / 2) continue;
    const ahead = dx * way.c[0] + dz * way.s[0];
    if (ahead > -4 && ahead < least) least = Math.max(0, ahead - crowd.who[i].length / 2);
  }
  return least;
}

// What there is to see of somebody on a bicycle, for the picture and for the others.
export function showRider(d: Cyclist, a: Partial<Actor>) {
  const { ride } = a;
  a.rider = d.look;
  a.queued = d.waits;
  if (d.afoot) a.step = undefined;
  else a.step = d.stands > 0.5 ? (d.foot > 0 ? SEAT.right : SEAT.left)
    : d.arm && !d.works ? (d.arm > 0 ? SEAT.armRight : SEAT.armLeft) + (pedalled(d) & 8 ? 1 : 0) : pedalled(d);
  if (!ride) return;
  ride.speed = d.speed;
  ride.distance = d.rolled;
  ride.curvature = Math.tan(d.bar) / BASE;
  // Somebody who stands leans on the foot that is down.
  ride.roll = -d.lean - 0.075 * d.foot * d.stands;
  ride.pitch = 0;
}

// The physics has a record of this bicycle, a new one or one that a blow has moved.
export function mount(d: Cyclist, o: ObjectState) {
  d.state = o;
  d.vx = o.vx;
  d.vz = o.vz;
  d.spun = d.turn = o.yaw;
  d.speed = o.vx * o.c + o.vz * o.s;
  d.slip = 0;
}

// One frame of whoever rides. Returns whether nobody does, and it only stands there.
export function rideOn(o: ObjectState, d: Cyclist, crowd: Crowd, events: StreetEvents) {
  if (!errand(d, o, crowd)) return true;
  ride(o, d, crowd, events);
  return false;
}
