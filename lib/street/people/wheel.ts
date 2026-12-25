// Whoever comes by car is somebody too. Those who drive by know what they are short of
// and how much there is in the tank. If there is a free bay or a pump near what they
// want, they turn in (lib/street/physics/cars/visits.ts). They open the door, get out,
// fill up, and are on foot from then on like everybody else, until they are back at the
// wheel. Nobody has told them any of it beforehand.
import { CAR, bays, createVisit, reachOf, takeCarBack, type Bay, type Driver, type StreetPhysics, type Visit } from '@/lib/street/physics';
import { POSE } from '@/lib/street/who';
import { lead } from './doors';
import { DO, createPerson, type Person } from './person';
import { places } from './places';
import type { Scene } from './scene';
import type { Guests } from './town/guests';
import { become, doors, goOnTo, somewhere, stayAt, wonder, worth, type Reach } from './wishes';

// How many of them can be on foot at once, and how many cars stand about when the street
// is first seen.
const MOST = 10, LEFT = 5;
const REACH: Reach = { far: 75, metre: 0.007 };
// How good it has to be to stop for, and how empty the tank before anybody looks at a
// pump. Then what filling up takes, in seconds.
const WORTH = 0.95, DRY = 0.72, FILLS = 9, LONGER = 11;
// The seat and the filler, as seen from the middle of the car: +x is ahead, +z the right.
const SEAT_X = 0.12, SEAT_Z = -0.62, FILLER = -1.4, BESIDE = 1.33, BEHIND = 0.55;
// The clothes of those who come from elsewhere.
const STRANGERS = 32, LOOKS = 16;
// The longest that fits in a bay.
const LONGEST = 4.7;

// The place beside each bay, by its number.
const stands = new Map(places.filter((p) => p.kind === 'car').map((p, i) => [i, p.index]));

export class Wheel {
  private asked = 0;
  private wait = 0;
  readonly list: Person[] = [];
  // Who looks after those that go on to the Lidl with it.
  guests?: Guests;

  constructor(people: Person[], private readonly scene: Scene) {
    for (let i = 0; i < MOST; i++) {
      const p = createPerson(people.length, STRANGERS + i, scene.random);
      p.rides = true;
      p.state = DO.away;
      p.home = -1;
      this.list.push(p);
      people.push(p);
    }
  }
  private idle() {
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].car) return this.list[i];
    return undefined;
  }
  // Somebody whose clothes nobody else out here has on.
  private someone() {
    const { random } = this.scene, first = Math.floor(random() * LOOKS);
    for (let i = 0; i < LOOKS; i++) {
      const who = STRANGERS + ((first + i) % LOOKS);
      if (!this.list.some((p) => p.car && p.who === who)) return who;
    }
    return STRANGERS + first;
  }
  private take(p: Person, v: Visit) {
    if (v.who < 0) v.who = this.someone();
    p.car = v;
    become(p, v, v.who, this.scene.random);
    v.afoot = true;
  }

  // Cars that were left before anybody looked, and whoever left them is indoors.
  furnish(physics: StreetPhysics) {
    const { scene } = this, { random, time } = scene, { fleet } = physics;
    if (fleet.visits.live.length) return;
    for (let i = 0; i < LEFT; i++) {
      const p = this.idle(), place = somewhere(random);
      if (!p) return;
      let best: Bay | undefined, least = REACH.far;
      for (const bay of bays) {
        const far = Math.hypot(bay.footX - place.x, bay.footZ - place.z) * (0.7 + 0.6 * random());
        if (bay.pump || far >= least || !fleet.visits.isFree(bay, fleet.crowd)) continue;
        least = far;
        best = bay;
      }
      if (!best) continue;
      const v = fleet.leave(best, random, LONGEST);
      if (!v) continue;
      v.home = place.home ? place.index : -1;
      this.take(p, v);
      p.goal = place.index;
      p.state = DO.inside;
      p.x = place.inX;
      p.z = place.inZ;
      p.since = time;
      p.until = time + 8 + random() * 150;
    }
  }

  // One of those who drive by thinks about it: is there anything here that they want, and
  // somewhere to leave the car?
  private tempt(d: Driver, physics: StreetPhysics) {
    const { scene } = this, { random } = scene, { visits, crowd } = physics.fleet;
    let v = d.visit;
    if (!v) {
      v = d.visit = createVisit(d);
      // Most have enough in the tank, and a few hardly any.
      v.dry = random() ** 1.8;
    }
    wonder(v, random);
    v.asked = d.at + 25;
    let best = WORTH, choice: Bay | undefined, goal = -1;
    for (let i = 0; i < bays.length; i++) {
      const bay = bays[i];
      if ((bay.pump && v.dry < DRY) || reachOf(d, bay.yard) < 0 || !visits.isFree(bay, crowd)) continue;
      const whim = 0.12 * random();
      if (bay.pump && 1.5 * v.dry + whim > best) {
        best = 1.5 * v.dry + whim;
        choice = bay;
        goal = -1;
      }
      for (let k = 0; !bay.pump && k < doors.length; k++) {
        const value = worth(doors[k], v.needs!, v.home, bay.footX, bay.footZ, scene, REACH);
        if (value <= 0 || value + whim <= best) continue;
        best = value + whim;
        choice = bay;
        goal = doors[k].index;
      }
    }
    if (!choice) return;
    visits.send(d, v, choice);
    v.errand = goal;
  }

  // One frame of those who come and go by car.
  step(physics: StreetPhysics) {
    const { scene } = this, { fleet } = physics, { live } = fleet.visits, { drivers } = fleet, { dt } = scene;
    if (!dt) return;
    let free = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i], v = p.car, o = v?.state;
      if (!v) free++;
      // Once they are clear of it, it is in their way like any other.
      if (o && p.body.ownerOf && p.state !== DO.mount && p.state !== DO.dismount && p.state !== DO.fuel &&
        Math.abs((p.z - o.z) * o.c - (p.x - o.x) * o.s) > o.width / 2 + 0.25) p.body.ownerOf = undefined;
    }
    for (let i = 0; i < live.length; i++) {
      const v = live[i];
      if (!v.afoot && v.doing < CAR.there) free--;
      if (v.doing === CAR.there && !v.afoot) this.getOut(v);
      // The door is open for as long as somebody is in it.
      if (v.stands && v.door && !this.list.some((p) => p.car === v && ((p.state === DO.dismount && !p.phase) || (p.state === DO.mount && p.phase)))) v.door = Math.max(0, v.door - dt * 2);
    }
    this.wait -= dt;
    if (this.wait > 0 || free <= 0 || !drivers.length) return;
    this.wait = 0.1;
    for (let n = 0; n < drivers.length; n++) {
      const d = drivers[(this.asked = (this.asked + 1) % drivers.length)], v = d.visit;
      if (d.duty || d.legs || d.broken || d.apart || d.make.habit || d.make.length > LONGEST || (v && (v.bay || v.afoot || v.west || d.at < v.asked))) continue;
      this.tempt(d, physics);
      return;
    }
  }

  // --- Out of the seat and into it, as the car stands now.

  private at(v: Visit, x: number, z: number) {
    const o = v.state!;
    spot.x = o.x + x * o.c - z * o.s;
    spot.z = o.z + x * o.s + z * o.c;
    return spot;
  }
  private getOut(v: Visit) {
    const p = this.idle(), o = v.state;
    if (!p || !o) return;
    this.take(p, v);
    const seat = this.at(v, SEAT_X, SEAT_Z);
    p.x = p.body.x = seat.x;
    p.z = p.body.z = seat.z;
    p.facing = o.angle - Math.PI / 2;
    p.vx = p.vz = p.speed = 0;
    p.state = DO.dismount;
    p.since = this.scene.time;
    p.phase = 0;
    p.goal = stands.get(v.bay!.index)!;
    p.body.ownerOf = v.key;
    this.guests?.handsBack(p, v.key);
  }
  // How far somebody is still sitting, from 0 to 1.
  low(p: Person) {
    const v = p.car, o = v?.state;
    if (!o || (p.state !== DO.dismount && p.state !== DO.mount)) return 0;
    const out = Math.abs((p.z - o.z) * o.c - (p.x - o.x) * o.s);
    return Math.max(0, Math.min(1, (o.width / 2 + 0.32 - out) / 0.55));
  }
  // The door first, and then they. Returns whether they are out, and have nothing to do here.
  dismount(p: Person) {
    const v = p.car!, { scene } = this, { dt } = scene;
    if (!v.state) return true;
    if (!p.phase) v.door = Math.min(1, v.door + 2.6 * dt);
    if (!p.phase && v.door < 0.8) return false;
    const wide = v.driver.make.width / 2 + 0.4;
    if (!p.phase) {
      const out = this.at(v, 0.06, -wide);
      if (!lead(p, out.x, out.z, 0.85, dt)) return false;
      p.phase = 1;
    }
    if (!v.bay?.pump || v.dry < DRY) {
      // Along the car, past the next one, to where there is room.
      const end = this.at(v, (v.bay?.end ?? 1) * (v.driver.make.length / 2 + 0.4), -wide);
      return lead(p, end.x, end.z, 1.2, dt);
    }
    p.state = DO.fuel;
    p.since = scene.time;
    p.phase = v.bay.pump > 0 ? 0 : 3;
    p.until = Infinity;
    return false;
  }
  // Round the car to the filler, and the hose into it. Returns whether the tank is full.
  fuel(p: Person) {
    const v = p.car!, o = v.state, { scene } = this, { dt, time } = scene;
    if (!o || v.driver.gone) return true;
    const side = v.bay?.pump ?? 1, wide = o.width / 2 + 0.44, tail = -o.length / 2 - BEHIND;
    // Along their side of it, round the back, and up to the pump.
    const corner = p.phase === 0 ? this.at(v, tail, -wide) : p.phase === 1 ? this.at(v, tail, wide) : this.at(v, FILLER, side * BESIDE);
    if (p.phase < 4) {
      if (!lead(p, corner.x, corner.z, 1.15, dt)) return false;
      p.phase = p.phase === 3 ? 4 : p.phase + 1;
      if (p.phase === 4) p.until = time + 1.2 + (FILLS + LONGER * v.dry * scene.random()) * (0.7 + 0.6 * v.dry);
      return false;
    }
    if (p.phase === 5) {
      // Out from between the car and the pump.
      const end = this.at(v, (v.bay?.end ?? 1) * -tail, side * (wide - 0.08));
      return lead(p, end.x, end.z, 1.2, dt);
    }
    // They look at the pump while it runs.
    const off = Math.atan2(side * o.c, -side * o.s) - p.facing;
    p.facing += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, 6 * dt);
    p.speed = 0;
    p.pose = POSE.pump;
    v.fuels = time < p.until - 0.5 && time > p.since + 0.4;
    if (time < p.until) return false;
    v.fuels = false;
    v.dry = 0;
    p.pose = POSE.stand;
    // It has to be paid for, and most do that inside.
    if (scene.random() < 0.6) v.errand = places.findIndex((q) => q.name === v.bay?.yard.name);
    p.phase = 5;
    return false;
  }
  // Up to the door, open it, in, and shut it. Returns whether they sit at the wheel.
  mount(p: Person) {
    const v = p.car!, o = v.state, { dt } = this.scene;
    p.body.ownerOf = v.key;
    if (o && !v.driver.gone) {
      const beside = this.at(v, 0.06, -v.driver.make.width / 2 - 0.4);
      if (!p.phase) {
        if (!lead(p, beside.x, beside.z, 1.1, dt)) return false;
        p.phase = 1;
      }
      v.door = Math.min(1, v.door + 2.6 * dt);
      if (v.door < 0.85) return false;
      const seat = this.at(v, SEAT_X, SEAT_Z);
      if (!lead(p, seat.x, seat.z, 0.75, dt)) return false;
    }
    v.needs?.set(p.need);
    v.load = POSE.walk;
    v.errand = -1;
    v.afoot = false;
    if (p.outing) this.guests!.setsOff(p, v);
    takeCarBack(v);
    p.car = undefined;
    p.body.ownerOf = undefined;
    p.goal = -1;
    p.load = POSE.walk;
    p.state = DO.away;
    return true;
  }

  next(p: Person) {
    const v = p.car!, { scene } = this, bay = v.bay, back = bay ? stands.get(bay.index)! : -1;
    // Somebody has towed it away. On foot then, like everybody else.
    if (!bay) return places.length - 1;
    p.phase = 0;
    // With an empty fridge it is over to the Lidl from here.
    if (p.outing?.leg === 'getting in' || this.guests?.goes(p, 'car', v.key)) return back;
    return goOnTo(p, v, bay.footX, bay.footZ, back, scene, REACH);
  }
  stay(place: (typeof places)[number]) {
    return stayAt(place, this.scene.random);
  }
}
const spot = { x: 0, z: 0 };
