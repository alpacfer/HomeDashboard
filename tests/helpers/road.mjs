// A road with nobody on it but those whom a test puts there. They drive for
// themselves, in the real physics, and nothing else of the street exists. Or, with
// `live`, the whole street.
import { chassis, makes } from '../../lib/street/chassis.ts';
import { StreetPhysics } from '../../lib/street/physics.ts';
import { createDriver } from '../../lib/street/physics/cars/driver.ts';
import { onto as sit, createCyclist } from '../../lib/street/physics/bikes/rider.ts';
import { EDGE, STEP, lay } from '../../lib/street/physics/bikes/tracks.ts';
import { onto } from '../../lib/street/physics/cars/journeys.ts';
import { Draft } from '../../lib/street/physics/cars/network.ts';
import { LANE, pave } from '../../lib/street/physics/cars/ways.ts';
import { Street, streetDemo } from '../../lib/street/street.ts';
import { demoTransitData } from '../../lib/data/transit-demo.ts';

export const HZ = 30;
export const paintOf = (style) => makes.findIndex((m) => m.style === style);

// A straight road along x, far from any junction. `lanes` go the same way, and with
// `over` there is one beside them for those who come the other way.
export function straight({ length = 400, lanes = 2, over = false, limit = 14, z = 2000, back = false } = {}) {
  const row = { x: [], z: [], limit: [], left: [], right: [], over: [] };
  for (let i = 0; i <= length; i++) {
    row.x.push(back ? length - i : i);
    row.z.push(z);
    row.limit.push(limit);
    row.left.push(0);
    row.right.push((lanes - 1) * LANE);
    row.over.push(over ? LANE : 0);
  }
  return pave('test', row, 1);
}

// A straight cycle track along x.
export function track({ length = 200, z = 2000 } = {}) {
  const draft = new Draft();
  for (let x = 0; x <= length; x += STEP) draft.add(x, z, 9, EDGE, EDGE, 0);
  return lay('test', draft);
}

export class Road {
  physics = new StreetPhysics();
  time = 0;
  hz = HZ;
  // Things that stand there: bodies without a driver. And those who move, or do not,
  // as somebody else says: what `others` returns for a moment.
  things = [];
  others = () => [];
  // Posts and walls, the same objects every frame.
  fixed = [];

  // `mood` is written over the character that the seed gives them.
  add(way, { key = 'car:' + this.physics.fleet.drivers.length, paint = 0, at = 5, lane = 0, speed = 0, seed = 7, mood = {} } = {}) {
    const d = createDriver(key, chassis(paint), way, seed, speed);
    onto(d, way, at, lane);
    d.bias = 0;
    d.off = d.aim = lane;
    Object.assign(d, { fails: Infinity }, mood);
    this.physics.fleet.drivers.push(d);
    return d;
  }

  // The same for somebody on a bicycle.
  ride(way, { key = 'rider:' + this.physics.riders.list.length, at = 5, off = 0, speed = 0, seed = 7, mood = {} } = {}) {
    const d = createCyclist(key, way, seed, speed);
    sit(d, way, at, off);
    d.aim = d.lane = d.side = off;
    Object.assign(d, mood);
    this.physics.riders.list.push(d);
    return d;
  }

  // `each` sees everybody after every frame, and stops it by returning true. Returns
  // whether it did.
  run(seconds, each = () => {}, grip = 1) {
    const { physics } = this;
    for (let i = 0; i < seconds * this.hz; i++) {
      const cast = physics.stage();
      physics.fleet.place(cast);
      physics.riders.place(cast);
      const bodies = [...cast.close()];
      for (const a of bodies) {
        if (a.cyclist) {
          Object.assign(a, { kind: 'bike', length: 1.8, width: 0.54 });
          continue;
        }
        const make = chassis(a.paint);
        Object.assign(a, { kind: 'car', length: make.length, width: make.width });
      }
      physics.step(this.time, [...bodies, ...this.things.map((o) => Object.assign(o, o.home)), ...this.others(this.time)], grip, this.fixed);
      this.time += 1 / this.hz;
      if (each(this.time)) return true;
    }
    return false;
  }
}

// A car that somebody has left in the road.
export const abandoned = (x, z, paint = 0, angle = 0) => {
  const { length, width } = chassis(paint), home = { x, z, angle };
  return { key: 'left:' + x + ':' + z, kind: 'parked', paint, length, width, home, ...home };
};

const epoch = Date.parse('2026-12-19T15:30:25+01:00');
// The whole street as the page runs it, with everybody in it. `each` sees every frame.
export function live(seed, seconds, each, from = 0) {
  const street = new Street(seed);
  let transit, slot = -1;
  for (let i = 0; i <= seconds * 30; i++) {
    const t = from + i / 30, now = epoch + t * 1000, two = Math.floor(t / 120);
    if (slot !== two) transit = streetDemo(demoTransitData(epoch + (slot = two) * 120000));
    street.advance({ seconds: t, now, time: now, weather: null, transit, light: 'day' });
    if (each?.(street.physics.fleet, t, street, i)) break;
  }
  return street;
}
