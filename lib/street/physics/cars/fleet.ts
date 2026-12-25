// Everybody who drives through the street, and nobody who stands in it. The cars are
// here from the moment they come in at one edge of the map until they leave it at
// another. In between nobody moves them but their drivers, and whoever hits them.
import { chassis, visiting } from '@/lib/street/chassis';
import type { Actor } from '@/lib/street/model';
import type { Bus } from '@/lib/street/traffic';
import type { Cast } from '../cast';
import type { ObjectState } from '../body';
import { chance, createDriver, type Driver } from './driver';
import { Buses } from './buses';
import { Commuters, TOWN_CARS } from './commuters';
import { Journeys, onto, pose, rejoin, settle } from './journeys';
import { choices, type Entry } from './network';
import { send, type Service } from './duty';
import { curvature } from './motion';
import { Crowd } from './sight';
import { Trips } from './trips';
import { createVisit, Visits } from './visits';
import type { Way } from './ways';
import type { Bay } from './yards';

// The names by which the camera finds the first two of each stream.
const names: Record<string, string[]> = {
  south: ['driver1', 'car1'], north: ['driver-1', 'car-1'], east: ['windscreen1', 'bridge1'], west: ['windscreen-1', 'bridge-1'],
};

// A clock that jumps by more seconds than this has the street filled afresh.
export const PATIENCE = 3;

export class Fleet {
  readonly drivers: Driver[] = [];
  readonly crowd = new Crowd();
  private readonly journeys = new Journeys();
  private readonly commuters = new Commuters();
  private readonly buses = new Buses();
  readonly visits = new Visits();
  // Those who live here, with cars of their own.
  readonly trips = new Trips();
  private readonly sent = { count: 0 };
  private cold = true;
  private last = -Infinity;

  // Whether the street has to be filled first, since the clock has jumped. Everybody
  // sits through a frame that comes a little late.
  begin(t: number, seed: number) {
    this.cold = t < this.last || t - this.last > PATIENCE;
    this.last = t;
    if (!this.cold) return false;
    this.drivers.length = 0;
    this.buses.clear();
    this.visits.begin();
    this.journeys.begin(t, seed);
    this.commuters.begin(t, seed);
    this.trips.begin(this.drivers);
    return true;
  }

  // Give each of these cars a driver. They stand where the timetable has them.
  adopt(cars: readonly Actor[]) {
    for (const a of cars) {
      if (a.kind !== undefined && a.kind !== 'car') continue;
      const d = this.journeys.adopt(a.key!, a.id, a.paint!, a.x, a.z, a.angle, a.ride!.speed);
      if (d) this.drivers.push(d);
    }
    this.commuters.fill(this.drivers);
  }

  // Somebody comes back to the square, straight on from there or in here. Not while others stand
  // at the edge of the map.
  enter(key: string, paint: number, seed: number, entry: Entry) {
    const way = choices[entry][0].way(), space = this.free(way, 0);
    if (space < 15) return undefined;
    const d = createDriver(key, chassis(paint), way, seed, 0);
    onto(d, way, 0.5, 0);
    d.off = d.aim = d.bias;
    d.speed = Math.min(way.pace[0] * d.eager, Math.sqrt(2.4 * (space - 8)) + 2);
    d.visit = createVisit(d);
    this.drivers.push(d);
    return d.visit;
  }
  // A car that stands in a bay already, no longer than that.
  leave(bay: Bay, random: () => number, longest: number) {
    const paint = visiting[Math.floor(random() * visiting.length)];
    if (chassis(paint).length > longest) return undefined;
    const d = this.visits.park('left:' + bay.index, bay, paint, Math.floor(random() * 1e6));
    this.drivers.push(d);
    return d.visit;
  }

  // Those who have left go, and those who come in come in.
  update(t: number, seed: number) {
    const { drivers, commuters } = this;
    let n = 0, away = 0;
    for (let i = 0; i < drivers.length; i++) {
      const d = drivers[i];
      if (d.way.onward && commuters.handOver(d) && !d.way.town) this.name(d);
      if (d.way.town) away++;
      if (!d.gone && (d.visit?.stands || (d.legs && (d.trip || d.leg < d.legs.length - 1)) || d.at < (d.way.count - 4) * d.way.step)) drivers[n++] = d;
      else d.gone = true;
    }
    drivers.length = n;
    this.visits.update(t, this.crowd);
    this.trips.update(t, this.crowd, drivers, away, TOWN_CARS + 7, this.free);
    const comes = commuters.arrive(t, seed, away, this.free);
    if (comes) drivers.push(comes);
    const d = this.journeys.arrive(t, seed, n - away, this.free);
    if (!d) return;
    this.name(d);
    drivers.push(d);
  }
  private name(d: Driver) {
    const list = names[d.way.name.split('-')[0]];
    if (list) d.id = list.find((id) => !this.drivers.some((o) => o.id === id));
  }
  // The buses of the timetable take their places, and it says from then on where they
  // are. `now` is the time of day in milliseconds.
  schedule(trips: Bus[], t: number, now: number) {
    this.buses.run(trips, t, now, this.cold, this.free, this.drivers);
  }
  // When the next 164 leaves the square for the Lidl, as `now` is.
  get expected() {
    return this.buses.expected;
  }
  // Send for somebody, to a place where the road runs along `c` and `s`.
  send(role: Service, x: number, z: number, c: number, s: number, luck: number) {
    return send(role, x, z, c, s, luck, this.drivers, this.free, this.sent);
  }
  driverOf(trip: Bus) {
    const { running } = this.buses;
    for (let i = 0; i < running.length; i++) if (running[i].trip === trip) return running[i].driver;
  }

  // How much of a lane is empty at the beginning of a way.
  private readonly free = (way: Way, lane: number) => {
    const { crowd } = this, x = way.x[0] - lane * way.s[0], z = way.z[0] + lane * way.c[0];
    let least = 90;
    for (let i = 0; i < crowd.count; i++) {
      const o = crowd.who[i], dx = crowd.x[i] - x, dz = crowd.z[i] - z;
      if (o.kind === 'walker' || Math.abs(dz * way.c[0] - dx * way.s[0]) > 1.4 + o.width / 2) continue;
      const ahead = dx * way.c[0] + dz * way.s[0];
      if (ahead > -12 && ahead < least) least = Math.max(0, ahead - o.length / 2);
    }
    return least;
  };

  // Put them into the picture, where the last frame left them.
  place(cast: Cast) {
    for (let i = 0; i < this.drivers.length; i++) {
      const d = this.drivers[i];
      if (d.apart) continue;
      const a = cast.place();
      a.ride = cast.ride();
      a.key = d.key;
      a.id = d.id;
      a.paint = d.paint;
      a.driver = d;
      const { state } = d;
      if (state) {
        a.x = state.x;
        a.z = state.z;
        a.angle = state.angle;
      } else {
        const p = pose(d);
        a.x = p.x;
        a.z = p.z;
        a.angle = Math.atan2(p.s, p.c);
      }
      show(d, a);
    }
  }
}

// What there is to see of a driver's car: its wheels, lights and springs, and what the
// others have to know about it.
export function show(d: Driver, a: Partial<Actor>) {
  const { ride } = a, { duty } = d;
  a.braking = d.brakes && !d.broken && !d.visit?.stands;
  a.signal = d.signal;
  a.disabled = d.broken || undefined;
  if (duty) {
    a.service = duty.busy ? duty.role : undefined;
    a.urgent = duty.urgent || undefined;
    a.pursuit = duty.pursuit;
  }
  if (!ride) return;
  ride.speed = d.speed;
  ride.distance = d.rolled;
  ride.curvature = curvature(d);
  ride.pitch = d.pitch;
  ride.roll = d.roll;
  a.style = d.temper;
}

// The physics has a record of this car, a new one or one that somebody else has
// moved meanwhile. From here on it goes by what that says.
export function bind(d: Driver, o: ObjectState) {
  d.state = o;
  d.vx = o.vx;
  d.vz = o.vz;
  d.spun = d.turn = o.yaw;
  d.speed = o.vx * o.c + o.vz * o.s;
  d.slip = 0;
  if (!d.next) d.next = chance(d) * 0.2;
}

// Nothing goes any more, and it stands where it stands.
export function breakDown(d: Driver, hit = true) {
  d.broken = true;
  d.woes++;
  d.fails = Infinity;
  d.back = d.lets = 0;
  // If there is still some way on it, over to the kerb.
  d.nudge = hit ? 0 : 0.7;
  d.wants = 0;
  d.waits = false;
}
// Back in the seat after a breakdown, wherever the car stands now: on along their own
// way if they are still on it, and else along the road that is there. Returns whether
// there is one. `anyhow` is for those who have waited for help in vain: back to their own
// way from wherever that is.
export function comeBack(d: Driver, anyhow = false) {
  const o = d.state;
  if (!o) return false;
  if (!rejoin(d, d.way) && !settle(d, o.x, o.z, o.c, o.s, -0.3) && !anyhow) return false;
  bind(d, o);
  d.broken = false;
  d.cable = undefined;
  d.dazed = d.stuck = d.stood = d.back = d.next = 0;
  d.changed = -Infinity;
  return true;
}
