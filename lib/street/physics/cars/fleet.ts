// Everybody who drives through the street, and nobody who stands in it. The cars are
// here from the moment they come in at one edge of the map until they leave it at
// another. In between nobody moves them but their drivers, and whoever hits them.
import type { Actor } from '@/lib/street/model';
import type { Visitor } from '@/lib/street/drives';
import type { Bus } from '@/lib/street/traffic';
import type { Cast } from '../cast';
import type { ObjectState } from '../body';
import { chance, type Driver } from './driver';
import { Buses } from './buses';
import { Journeys, pose, settle } from './journeys';
import { curvature } from './motion';
import { Crowd } from './sight';
import { Visits } from './visits';
import type { Way } from './ways';

// The names by which the camera finds the first two of each stream.
const names: Record<string, string[]> = {
  south: ['driver1', 'car1'], north: ['driver-1', 'car-1'], east: ['windscreen1', 'bridge1'], west: ['windscreen-1', 'bridge-1'],
};

const PATIENCE = 3;

export class Fleet {
  readonly drivers: Driver[] = [];
  readonly crowd = new Crowd();
  private readonly journeys = new Journeys();
  private readonly buses = new Buses();
  private readonly visits = new Visits();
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
    return true;
  }

  // Give each of these cars a driver. They stand where the timetable has them.
  adopt(cars: readonly Actor[]) {
    for (const a of cars) {
      if (a.kind !== undefined && a.kind !== 'car') continue;
      const d = this.journeys.adopt(a.key!, a.id, a.paint!, a.x, a.z, a.angle, a.ride!.speed);
      if (d) this.drivers.push(d);
    }
  }

  // Those who have left go, and those who come in come in.
  update(t: number, seed: number) {
    const { drivers } = this;
    let n = 0;
    for (let i = 0; i < drivers.length; i++) {
      const d = drivers[i];
      if (!d.gone && (d.away || (d.legs && d.leg < d.legs.length - 1) || d.at < (d.way.count - 4) * d.way.step)) drivers[n++] = d;
    }
    drivers.length = n;
    const d = this.journeys.arrive(t, seed, n, this.free);
    if (!d) return;
    const list = names[d.way.name.split('-')[0]];
    if (list) d.id = list.find((id) => !drivers.some((o) => o.id === id));
    drivers.push(d);
  }
  // The buses of the timetable take their places, and it says from then on where they
  // are. `now` is the time of day in milliseconds.
  schedule(trips: Bus[], t: number, now: number) {
    this.buses.run(trips, t, now, this.cold, this.free, this.drivers);
  }
  // Those who come to the car park or for petrol, and how far they are: into `out`.
  visitors(seconds: number, seed: number, out: Visitor[]) {
    this.visits.run(seconds, seed, this.cold, this.free, this.drivers);
    this.visits.report(seconds, out);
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
      if (d.away || d.apart) continue;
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

// What there is to see of a driver's car: its wheels, lights and springs.
export function show(d: Driver, a: Pick<Actor, 'ride' | 'style' | 'braking' | 'signal'>) {
  const { ride } = a;
  a.braking = d.brakes;
  a.signal = d.signal;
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

// Back in the seat after a breakdown, wherever the car stands now. Returns whether that
// is on a road.
export function comeBack(d: Driver) {
  const o = d.state;
  if (!o || !settle(d, o.x, o.z, o.c, o.s)) return false;
  bind(d, o);
  d.away = false;
  d.dazed = d.stuck = d.stood = d.back = d.next = 0;
  d.changed = -Infinity;
  return true;
}
