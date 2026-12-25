// Whoever comes by bicycle is somebody too. On the way through the street they see what
// there is, and if they are short of it they stop: they look for a place for the
// bicycle that is not far from the door, get off, and are on foot from then on like
// everybody else. With what they came for they go back to where they left it, or on to
// something else first. Nobody has told them any of it beforehand.
import { ON, ahead, sendTo, spots, takeBack, westwards, type Cyclist, type Spot, type StreetPhysics } from '@/lib/street/physics';
import { CYCLISTS, LOOKS, POSE, WITH_CHILD } from '@/lib/street/who';
import { lead } from './doors';
import { DO, createPerson, type Person } from './person';
import { places, type Place } from './places';
import type { Scene } from './scene';
import type { Guests } from './town/guests';
import { become, doors, goOnTo, somewhere, stayAt, wonder, worth, type Reach } from './wishes';

// How many of them can be on foot at once.
const MOST = 16;
// How many bicycles stand about when the street is first seen.
const LEFT = 11;
const REACH: Reach = { far: 45, metre: 0.018 };
// How good it has to be to stop for.
const WORTH = 0.8;
// How far from the middle of it they stand with a hand on the bar.
const ARM = 0.42;

// The place in front of each bicycle, by the number of the spot.
const stands = new Map(places.filter((p) => p.kind === 'bike').map((p, i) => [i, p.index]));

export class Saddle {
  private asked = 0;
  private wait = 0;
  readonly list: Person[] = [];
  // Who looks after those that go on to the Lidl with it.
  guests?: Guests;

  // They are the last in the list of everybody.
  constructor(people: Person[], private readonly scene: Scene) {
    for (let i = 0; i < MOST; i++) {
      const p = createPerson(people.length, LOOKS, scene.random);
      p.rides = true;
      p.state = DO.away;
      p.home = -1;
      this.list.push(p);
      people.push(p);
    }
  }

  private idle() {
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].bike) return this.list[i];
    return undefined;
  }
  // Somebody becomes the rider of this bicycle.
  private take(p: Person, d: Cyclist) {
    p.bike = d;
    become(p, d, LOOKS + d.look, this.scene.random);
  }

  // Bicycles that were left before anybody looked, and whoever left them is indoors.
  furnish(physics: StreetPhysics) {
    const { scene } = this, { random, time } = scene, { riders } = physics;
    if (riders.list.some((d) => d.doing === ON.away)) return;
    for (let i = 0; i < LEFT; i++) {
      const p = this.idle(), place = somewhere(random);
      if (!p) return;
      let best: Spot | undefined, least = REACH.far * 0.8;
      for (const spot of spots) {
        const far = Math.hypot(spot.footX - place.x, spot.footZ - place.z) * (0.7 + 0.6 * random());
        if (far >= least || !riders.isFree(spot)) continue;
        least = far;
        best = spot;
      }
      if (!best) continue;
      const d = riders.park(best, random());
      while (WITH_CHILD.includes(d.look)) d.look = Math.floor(random() * CYCLISTS);
      d.home = place.home ? place.index : -1;
      this.take(p, d);
      p.goal = place.index;
      p.state = DO.inside;
      p.x = place.inX;
      p.z = place.inZ;
      p.since = time;
      p.until = time + 5 + random() * 170;
    }
  }

  // One of those who ride by looks about: is there anything here that they want, and
  // somewhere to leave the bicycle?
  private tempt(d: Cyclist, physics: StreetPhysics) {
    const { scene } = this, { random } = scene;
    wonder(d, random);
    let best = WORTH, choice: Spot | undefined, goal = -1;
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i], far = ahead(d.way, d.at, spot);
      if (far < 0 || far > 70 || !physics.riders.isFree(spot)) continue;
      for (let k = 0; k < doors.length; k++) {
        const value = worth(doors[k], d.needs!, d.home, spot.footX, spot.footZ, scene, REACH);
        if (value <= 0 || value + 0.12 * random() <= best) continue;
        best = value;
        choice = spot;
        goal = doors[k].index;
      }
    }
    if (!choice) return;
    sendTo(d, choice);
    d.errand = goal;
  }

  // One frame of those who come and go by bicycle.
  step(physics: StreetPhysics) {
    const { scene } = this, { list } = physics.riders;
    if (!scene.dt) return;
    let free = 0;
    for (let i = 0; i < this.list.length; i++) if (!this.list[i].bike) free++;
    // Those who are on their way to a place are going to need somebody to be.
    for (let i = 0; i < list.length; i++) if (list[i].spot && !list[i].afoot && !list[i].cycle && list[i].doing < ON.away) free--;
    this.wait -= scene.dt;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (d.doing === ON.away && !d.afoot && !d.cycle) this.getOff(d);
    }
    // Once they are clear of it, it is in their way like any other.
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i], o = p.bike?.state;
      if (o && p.body.ownerOf && p.state !== DO.mount && p.state !== DO.dismount && Math.hypot(p.x - o.x, p.z - o.z) > 1.25) p.body.ownerOf = undefined;
    }
    if (this.wait > 0 || free <= 0 || !list.length) return;
    // One look each time, by whoever has come some way since the last one.
    this.wait = 0.1;
    for (let n = 0; n < list.length; n++) {
      const d = list[(this.asked = (this.asked + 1) % list.length)];
      if (d.doing !== ON.ride || d.spot || d.cycle || d.at < d.asked || WITH_CHILD.includes(d.look)) continue;
      d.asked = d.at + 14;
      this.tempt(d, physics);
      return;
    }
  }

  private getOff(d: Cyclist) {
    const p = this.idle(), o = d.state, { scene } = this;
    if (!p || !o) return;
    this.take(p, d);
    d.afoot = true;
    const spot = d.spot!, dx = spot.footX - o.x, dz = spot.footZ - o.z, far = Math.max(0.01, Math.hypot(dx, dz));
    p.x = p.body.x = o.x + (dx / far) * 0.2;
    p.z = p.body.z = o.z + (dz / far) * 0.2;
    p.facing = o.angle;
    p.vx = p.vz = p.speed = 0;
    p.state = DO.dismount;
    p.phase = 0;
    p.since = scene.time;
    p.goal = stands.get(spot.index)!;
    p.body.ownerOf = d.key;
    this.guests?.handsBack(p, d.key);
  }

  // Off the bicycle and a step away from it. Returns whether they stand beside it.
  dismount(p: Person) {
    const place = places[p.goal];
    return lead(p, place.x, place.z, 0.9, this.scene.dt);
  }
  // Up to it, a hand on the bar, and off. Returns whether they are in the saddle again.
  mount(p: Person) {
    const d = p.bike!, o = d.state, { dt } = this.scene;
    p.body.ownerOf = d.key;
    if (o && (d.doing === ON.away || d.doing === ON.fetch)) {
      const dx = p.x - o.x, dz = p.z - o.z, far = Math.max(0.01, Math.hypot(dx, dz));
      // Up to it first, wherever it is by now, and then round to face the way it stands. From
      // there on they only shuffle along with it.
      if (far < ARM + 0.05) p.phase = 1;
      lead(p, o.x + (dx / far) * ARM, o.z + (dz / far) * ARM, p.phase ? 0.45 : 0.9, dt, p.phase ? o.angle : undefined);
    }
    // It does not stir before they have a hand on it.
    if (d.doing === ON.away && (p.phase || !o)) {
      d.load = p.load;
      d.plan = p.outing?.leg === 'getting in' ? westwards(d.spot!) : undefined;
      takeBack(d);
    }
    if (d.afoot && !d.gone) return false;
    if (d.needs) d.needs.set(p.need);
    d.asked = d.at + 60;
    if (p.outing) this.guests!.setsOff(p, undefined, d);
    p.bike = undefined;
    p.body.ownerOf = undefined;
    p.goal = -1;
    p.load = POSE.walk;
    p.state = DO.away;
    return true;
  }

  // Where to next, and in the end back to the bicycle.
  next(p: Person) {
    const d = p.bike!, spot = d.spot!;
    p.phase = 0;
    const back = stands.get(spot.index)!;
    // With an empty fridge it is over to the Lidl from here.
    if (p.outing?.leg === 'getting in' || (westwards(spot) && this.guests?.goes(p, 'bike', d.key))) return back;
    return goOnTo(p, d, spot.footX, spot.footZ, back, this.scene, REACH);
  }
  stay(place: Place) {
    return stayAt(place, this.scene.random);
  }
}
