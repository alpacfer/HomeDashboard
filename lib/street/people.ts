// The people of the street: forty of them, who live here or come by, for as long as
// the street does. Each decides for themselves what to do next and finds the way
// there, waits at the kerb, holds the door, talks to whom they know, and gets round
// whatever is in the way. Nobody is ever put anywhere: who comes into the picture
// comes out of a door, off a bus or along the road, and leaves it the same way.
//
//   residents.ts who lives here, and where they are to begin with
//   along.ts     going along with somebody
//   paths.ts     the net of pavements and crossings, and the way over it
//   places.ts    where one can go, and what for
//   errands.ts   what somebody does next
//   way.ts       how they follow their way, and what they do when stuck
//   steer.ts     the next step, past walls, cars and each other
//   ground.ts    what stands on the ground, filed by where it is
//   crossing.ts  when one can cross
//   doors.ts     through a door and onto a bench
//   boarding.ts  on and off a bus, and along in it
//   saddle.ts    those who come by bicycle, get off, and go back to it
//   wheel.ts     and those who come by car
//   wishes.ts    what makes either of them stop
//   company.ts   walking together, chatting, and looking on
//   town/        those out in the town, those who live there, and whoever goes to the Lidl by any means
//   show.ts      what there is to see of them
//   scene.ts     what all of these share
//   person.ts    what is kept of somebody
//
// They want to be somewhere, and lib/street/physics.ts has the last word: it stops
// them for a car, and knocks them over if they did not see it.
import type { StreetPhysics } from './physics';
import type { Bus } from './traffic';
import { SIGNAL_OFFSET } from './traffic';
import { accompany, join, nearestTo } from './people/along';
import { converse, gape, goesAlong, has, meet, recover, struck, together, waitsFor } from './people/company';
import { buses, departed } from './people/boarding';
import { claim, doors, face, lead, letGo, taken } from './people/doors';
import { census, choose, enjoy, tire } from './people/errands';
import { edges, nodes } from './people/paths';
import { DO, guided, outdoors, type Person } from './people/person';
import { dwellings, places } from './people/places';
import { ADULTS, residents, scatter } from './people/residents';
import { Saddle } from './people/saddle';
import { Scene } from './people/scene';
import { show } from './people/show';
import { survey } from './people/steer';
import { Townsfolk } from './people/town/folk';
import { Guests } from './people/town/guests';
import { Neighbours } from './people/town/neighbours';
import { begin as setOff, end, isOpen, next, patience, tempted, watch } from './people/town/shopping';
import type { Outing } from './people/town/outing';
import { getUnstuck, goOn, headFor, legOf, mayCross, setOut } from './people/way';
import { Wheel } from './people/wheel';
import { POSE } from './who';

export { homes, places } from './people/places';
export type { Person } from './people/person';
export type { Leg, Means, Outing } from './people/town/outing';
export type { Gate, Townsfolk } from './people/town/folk';
// How to get somewhere on foot, for those who come to help.
export { carryOn, face, lead } from './people/doors';
export { Scene } from './people/scene';
export { APART, look, roomAt } from './people/steer';
export { besides, headFor, type Around, type Walker } from './people/way';
export { patientOf } from './people/company';

// By day about this many are out at a time, and fewer at night or in the rain. The looks from
// `STRANGERS` on are for those the timetable moves.
const OUT = 22, RAIN = 16, NIGHT = 11;
export const STRANGERS = ADULTS;
export const stranger = (n: number) => STRANGERS + (((Math.floor(n) % 16) + 16) % 16);
// How long ago the last frame may be, and what counts as one step at most.
const GAP = 0.6;
// Which place the front door of each house in the town is.
const doorOf: number[] = [];
for (const { house, door } of dwellings) doorOf[house] = door;

export class People {
  readonly list: Person[];
  readonly scene: Scene;
  // Those of the list who come by bicycle and by car.
  private readonly saddle: Saddle;
  private readonly wheel: Wheel;
  // Those out in the town, and who of the square is on the way to the Lidl or back, for a
  // camera that wants to go along.
  readonly folk: Townsfolk;
  readonly outings: Outing[] = [];
  // Those who live out there, in houses of their own.
  private readonly neighbours: Neighbours;
  // And those who come to the Lidl on wheels from anywhere else.
  private readonly guests: Guests;
  private last = -Infinity;
  // Whether they have stood on this ground before.
  private lifted = false;
  private slow = 0;
  private quota = OUT;
  private minute = NaN;

  constructor(seed = 0) {
    this.scene = new Scene(seed);
    const list = (this.list = residents(this.scene.random));
    this.saddle = new Saddle(list, this.scene);
    this.wheel = new Wheel(list, this.scene);
    this.folk = new Townsfolk(list, this.scene);
    // They throw dice of their own for who they are, so that the square starts as it would without them.
    const { random } = new Scene(seed + 5000);
    this.neighbours = new Neighbours(list, this.scene, this.outings, random);
    this.guests = new Guests(list, this.scene, this.outings, random);
    this.saddle.guests = this.wheel.guests = this.guests;
  }
  private comes(p: Person) {
    return p.host ?? (p.car ? this.wheel : this.saddle);
  }
  private settles(p: Person) {
    return p.town ? this.folk : this.comes(p);
  }

  // What next: chosen where they stand, and off they go.
  private decide(p: Person) {
    const { scene } = this, from = p.goal >= 0 ? places[p.goal] : undefined;
    if (p.leader >= 0) return;
    p.before = p.last;
    p.last = p.goal;
    p.goal = -1;
    let at = from?.node ?? -1;
    if (at < 0 || !from || Math.hypot(from.x - p.x, from.z - p.z) > 6) at = nearestTo(p);
    p.pose = POSE.stand;
    if (p.bike || p.car || p.town || p.host) {
      census(this.list, scene);
      const own = this.settles(p);
      if (!setOut(p, own.next(p), scene, at)) setOut(p, own.next(p), scene, at);
      return;
    }
    const other = this.list[p.follower];
    // First of all to whoever they have lost on the way.
    if (other && join(p, other, at, scene)) return;
    census(this.list, scene);
    const by = p.outing ? undefined : tempted(p, scene, this.outings);
    if (by) setOff(p, by, scene, this.outings);
    if (p.outing && this.shop(p, at)) return;
    for (let i = 0; i < 4; i++) if (setOut(p, choose(p, scene, p.follower < 0 ? 1 : 2), scene, at)) break;
    if (!other) return;
    if (other.state === DO.visit && other.pose === POSE.sit) other.until = Math.min(other.until, scene.time);
    else if (other.state === DO.visit || other.state === DO.walk || other.state === DO.kerb || other.state === DO.queue) accompany(other, p, scene);
  }
  // The next step on the way to the Lidl or back. Returns false if they give it up.
  private shop(p: Person, at: number) {
    const goal = next(p, this.scene);
    if (goal >= 0 && setOut(p, goal, this.scene, at)) return true;
    end(p, this.outings);
    return false;
  }
  // At the place itself. A shop is gone into, a bench is sat on.
  private arrive(p: Person, place = places[p.goal]) {
    const { time, random } = this.scene;
    p.since = time;
    p.stuck = 0;
    // Up to what they came on without a stop.
    if (place.kind === 'bike' || place.kind === 'car') {
      p.state = DO.mount;
      return;
    }
    p.speed = 0;
    p.facing = place.angle;
    if (place.kind === 'door') {
      p.state = DO.queue;
      return;
    }
    if (place.kind === 'edge') {
      enjoy(p, place);
      p.state = DO.away;
      p.until = time + place.least + random() * (place.most - place.least);
      return;
    }
    p.until = time + (p.outing ? p.host?.patience() ?? patience(p) : place.least + random() * (place.most - place.least));
    // With their hands full they stand beside the bench. A pizza is put on the table and eaten.
    const sits = place.pose === POSE.sit && !p.load;
    p.pose = sits || !p.load || place.pose === POSE.eat ? place.pose : p.load;
    p.state = sits ? DO.settle : DO.visit;
  }

  // How far the door of a shop is open, by its name.
  opening(name: string) {
    for (let i = 0; i < places.length; i++) if (places[i].name === name) return this.scene.openings[i];
    return 0;
  }

  // The same for the front door of a house out in the town, by its number in
  // lib/street/town/homes.ts.
  ajar(home: number) {
    return this.scene.openings[doorOf[home]] ?? 0;
  }

  // Everybody as they are now. `trips` are the buses about, and `now` their clock.
  step(time: number, trips: readonly Bus[], now: number, physics?: StreetPhysics, night = false, wet = false) {
    const { list, scene } = this;
    const first = this.last === -Infinity, dt = time - this.last;
    scene.dt = first || dt < 0 || dt > GAP ? 0 : dt;
    // After a jump of the clock they go on from where they are.
    if (!first && !scene.dt && dt) for (const p of list) for (const key of ['until', 'since', 'sociable'] as const) p[key] += dt;
    this.last = time;
    scene.time = time;
    scene.lights = time + SIGNAL_OFFSET;
    // On a street that has just been laid out they stand where they are.
    const { surface } = physics ?? {};
    this.lifted = surface === undefined || surface === scene.surface;
    if (surface) scene.surface = surface;
    scene.night = night;
    scene.wet = wet;
    scene.expected = physics ? (physics.fleet.expected - now) / 1000 : Infinity;
    if (Math.floor(now / 6e4) !== this.minute) {
      this.minute = Math.floor(now / 6e4);
      scene.trading = isOpen(now);
    }
    scene.darkWest = !!physics?.events.dark(1);
    scene.darkEast = !!physics?.events.dark(-1);
    if (first) {
      this.quota = night ? NIGHT : wet ? RAIN : OUT;
      scatter(list, scene, this.quota, (p, place) => this.arrive(p, place));
      if (physics) {
        this.saddle.furnish(physics);
        this.wheel.furnish(physics);
      }
    } else if (physics) {
      this.saddle.step(physics);
      this.wheel.step(physics);
    }
    if (scene.dt || first) this.folk.step(trips, first);
    this.neighbours.step(physics, first);
    if (physics) this.guests.step(physics);
    const road = physics?.traffic ?? [];
    let count = 0;
    for (let i = 0; i < road.length; i++) {
      const o = road[i];
      if (o.kind === 'car' || o.kind === 'bus' || o.kind === 'bike') scene.vehicles[count++] = o;
    }
    scene.vehicles.length = count;
    count = 0;
    // Those who came with a vehicle belong to it, and are nobody of these.
    for (let i = 0; i < road.length; i++) if (road[i].kind === 'walker' && (!road[i].minded || road[i].ownerOf)) scene.crowd[count++] = road[i];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!outdoors(p)) continue;
      this.feel(p);
      scene.crowd[count++] = p;
    }
    scene.crowd.length = count;
    survey(scene.vehicles, scene.crowd);
    if (scene.dt) {
      if ((this.slow += scene.dt) > 0.5) {
        this.slow = 0;
        meet(list, scene);
        this.letOut();
      }
      buses(list, trips, now, scene);
      for (let i = 0; i < list.length; i++) {
        // Nobody sees those who sit out this frame, and they do it all on their next turn: see
        // lib/street/physics/watch.ts.
        const p = list[i];
        if (!(scene.dt = this.spans[i] = physics && outdoors(p) ? physics.turn(p.body.key, dt) : dt)) continue;
        this.act(p, trips);
        if (p.outing && !(p.host ? p.host.watch(p) : watch(p, scene))) end(p, this.outings);
      }
      scene.dt = dt;
      doors(list, scene);
    }
    const { dt: span } = scene;
    for (let i = 0; i < list.length; i++) {
      if (!outdoors(list[i]) || (span && !(scene.dt = this.spans[i]))) continue;
      show(list[i], scene, this.wheel.low(list[i]), this.lifted);
    }
    scene.dt = span;
  }
  // For how many seconds each of them moves and thinks in this frame.
  private readonly spans: number[] = [];

  // Where the last step has really taken somebody.
  private feel(p: Person) {
    const { dt } = this.scene, { body } = p;
    if (guided(p) || body.x === 0 && body.z === 0) return;
    if (dt) {
      p.vx = (body.x - p.x) / dt;
      p.vz = (body.z - p.z) / dt;
    }
    p.x = body.x;
    p.z = body.z;
    if (body.reaction === 'impact') struck(p, this.scene);
  }

  // Not everybody at once: as many as the street is used to at this time of day.
  private letOut() {
    const { list, scene } = this;
    this.quota = scene.night ? NIGHT : scene.wet ? RAIN : OUT;
    let out = 0;
    for (let i = 0; i < list.length; i++) if (outdoors(list[i]) && !list[i].rides && !list[i].outing) out++;
    if (out >= this.quota) return;
    let next: Person | undefined;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (outdoors(p) || p.rides || p.outing || p.leader >= 0 || (p.until > scene.time && out > this.quota - 4)) continue;
      if (p.follower >= 0 && outdoors(list[p.follower])) continue;
      // One door that is taken keeps nobody else in.
      if (p.state === DO.inside && scene.busy[p.goal] >= 0) continue;
      if (!next || p.until < next.until) next = p;
    }
    if (next) next.until = Math.min(next.until, scene.time);
    this.called = next?.index ?? -1;
  }
  private called = -1;

  private act(p: Person, trips: readonly Bus[]) {
    const { scene, list } = this, { time, dt } = scene, place = places[p.goal];
    tire(p, dt);
    if (p.state === DO.walk || p.state === DO.kerb) p.held = waitsFor(p, list, time);
    switch (p.state) {
      case DO.walk: {
        if (gape(p, scene.vehicles, scene)) return;
        const share = together(p, list, dt);
        if (getUnstuck(p, scene, share < 0.1)) {
          // A child goes back to whoever it came with.
          if (p.leader >= 0) accompany(p, list[p.leader], scene);
          else this.decide(p);
          return;
        }
        if (p.state === DO.walk && goOn(p, scene, share * (scene.wet ? 1.1 : 1))) this.arrive(p);
        return;
      }
      case DO.kerb: {
        const waited = time - p.since;
        // To their place at the kerb, or as near as the others let them.
        const gap = waited < 2.5 ? headFor(p, p.spotX, p.spotZ, p.pace, scene) : 0;
        if (gap < 0.25) p.speed = p.stuck = 0;
        // The first one there presses the button.
        const other = list[p.leader >= 0 ? p.leader : p.follower];
        if (other && other.state === DO.kerb && !p.speed && Math.hypot(other.x - p.x, other.z - p.z) < 1.9) {
          // Two who wait together have something to say.
          p.pose = (has(p, scene.talk) ? scene.talk!.speaker === p.index : (Math.floor(time / 3.1 + p.circle) & 1) === (p.leader < 0 ? 0 : 1)) ? POSE.tell : POSE.listen;
          p.facing = Math.atan2(other.z - p.z, other.x - p.x);
        } else p.pose = waited < 1.4 && gap < 0.4 && legOf(p)?.lights && p.nerve > 0.35 ? POSE.reach : p.nerve > 0.62 && waited > 3 ? POSE.phone : POSE.stand;
        if (mayCross(p, scene) || goesAlong(p, list)) {
          p.state = DO.walk;
          p.since = time;
          p.stuck = 0;
        }
        return;
      }
      case DO.hurt:
        if (!recover(p, scene)) return;
        p.goal = -1;
        p.waited = 0;
        if (p.leader < 0) this.decide(p);
        else accompany(p, list[p.leader], scene);
        return;
      case DO.aside: {
        const gap = headFor(p, p.spotX, p.spotZ, 1.1, scene), waited = time - p.since;
        if (gap < 0.3 || waited > 1.6) p.speed = 0;
        p.pose = waited > 1 && waited < 2.4 && !p.speed ? POSE.wave : POSE.stand;
        if (time > p.until) {
          p.state = DO.walk;
          p.near = Infinity;
          p.nearAt = time;
        }
        return;
      }
      case DO.over:
        p.pose = POSE.reach;
        if (!lead(p, p.spotX, p.spotZ, 0.7, dt)) return;
        p.goal = -1;
        if (p.leader < 0) this.decide(p);
        else accompany(p, list[p.leader], scene);
        return;
      case DO.queue: {
        p.pose = POSE.stand;
        if (time - p.since > 14) {
          // Enough of that. A child has nowhere else to go, and tries again.
          letGo(p, scene);
          p.since = time;
          this.decide(p);
          return;
        }
        if (time - p.since > 0.25 && claim(p, scene)) {
          // Up to it first, if they waited beside it.
          const far = Math.hypot(place.x - p.x, place.z - p.z);
          if (far > 0.45 && p.stuck < 1.4) {
            headFor(p, place.x, place.z, 0.9, scene);
            return;
          }
          // Somebody stands before it, and it does not open from here. Once more, then.
          if (far > 0.65) p.stuck = 0;
          // They stop and turn to it, and go in when it is open.
          p.speed = Math.max(0, p.speed - 6 * dt);
          if (p.speed) return;
          const off = face(p, Math.atan2(place.inZ - p.z, place.inX - p.x), dt);
          if (scene.openings[p.goal] > 0.6 && Math.abs(off) < 0.7) p.state = DO.enter;
          return;
        }
        // Out of the way of whoever comes out, beside the door.
        const beside = p.hand * 1.05;
        const x = place.x - Math.sin(place.angle) * beside - Math.cos(place.angle) * 0.35;
        const z = place.z + Math.cos(place.angle) * beside - Math.sin(place.angle) * 0.35;
        if (taken(p, x, z, list) || headFor(p, x, z, 0.9, scene) < 0.25) p.speed = p.stuck = 0;
        return;
      }
      case DO.enter:
        if (!lead(p, place.inX, place.inZ, Math.min(1.2, p.pace), dt)) return;
        letGo(p, scene);
        if (p.town && this.folk.goneIn(p, place)) return;
        p.state = DO.inside;
        p.since = time;
        p.until = time + (p.rides ? this.settles(p).stay(place, p) : place.least + scene.random() * (place.most - place.least));
        if (p.leader >= 0) p.until = Math.max(time + 1, list[p.leader].until + 0.5);
        enjoy(p, place);
        return;
      case DO.inside:
        this.comeOut(p);
        return;
      case DO.leave:
        if (scene.openings[p.goal] < 0.5) return;
        // Out and on, without a stop outside.
        lead(p, place.x + 0.5 * (place.x - place.inX), place.z + 0.5 * (place.z - place.inZ), Math.min(1.25, p.pace), dt);
        if (Math.hypot(p.x - place.inX, p.z - place.inZ) < Math.hypot(place.x - place.inX, place.z - place.inZ)) return;
        letGo(p, scene);
        this.next(p);
        return;
      case DO.settle:
        if (lead(p, place.inX, place.inZ, 0.8, dt, place.angle)) p.state = DO.visit;
        return;
      case DO.visit: {
        const seated = p.pose === POSE.sit;
        p.speed = 0;
        face(p, place.angle, dt);
        if (place.kind === 'stop' && place.pose !== POSE.sit) p.pose = place.pose === POSE.phone && ((time * 0.13 + p.taste) & 1) === 0 ? POSE.phone : POSE.stand;
        // Rain drives everybody off the benches, and a bus gets those in the shelter up.
        const call = place.stop && scene.calls[place.stop], due = !!call && call.due > 0 && time - call.seen < 1 && call.out >= 0;
        if (time < p.until && !(scene.wet && place.open) && !(seated && due && busAt(trips, place.stop!))) return;
        p.state = seated ? DO.rise : DO.walk;
        if (!seated) this.next(p, place);
        return;
      }
      case DO.rise:
        if (!lead(p, place.x, place.z, 0.8, dt, place.angle)) return;
        if (place.stop && time < p.until) {
          p.pose = POSE.stand;
          p.state = DO.visit;
        } else this.next(p, place);
        return;
      case DO.chat:
        if (converse(p, list, scene)) p.state = DO.walk;
        if (p.state === DO.walk) {
          p.since = time;
          p.friend = -1;
        }
        return;
      case DO.watch:
        if (time > p.until) p.state = DO.walk;
        return;
      case DO.board:
        departed(p, trips, time);
        return;
      case DO.ride:
        // The bus has left the map, or the clock has jumped.
        if ((p.fare!.lost += dt) < 1) return;
        p.fare = undefined;
        if (p.town) this.folk.leave(p);
        else {
          p.state = DO.away;
          p.goal = -1;
          p.since = time;
          p.until = time + 60;
        }
        return;
      case DO.alight:
        if (!lead(p, p.spotX, p.spotZ, 1.1, dt)) return;
        p.goal = -1;
        this.decide(p);
        return;
      case DO.dismount:
        if (this.comes(p).dismount(p)) this.decide(p);
        return;
      case DO.mount:
        this.comes(p).mount(p);
        return;
      case DO.roam:
        if (p.host!.roam(p)) this.decide(p);
        return;
      case DO.fuel:
        if (this.wheel.fuel(p)) this.decide(p);
        return;
      case DO.away:
        if (!p.rides) this.comeBack(p);
    }
  }

  // Done here. Whoever is with somebody goes when they go.
  private next(p: Person, place?: (typeof places)[number]) {
    if (place) enjoy(p, place);
    if (p.leader < 0) {
      this.decide(p);
      return;
    }
    const leader = this.list[p.leader];
    if (leader.state === DO.walk && leader.goal >= 0) accompany(p, leader, this.scene);
    else {
      p.last = p.goal;
      if (join(p, leader, nearestTo(p), this.scene)) return;
      p.state = DO.visit;
      p.pose = POSE.stand;
      p.until = this.scene.time + 1;
    }
  }

  // Out of the door again, when it is time and the door is free.
  private comeOut(p: Person) {
    const { scene, list } = this, { time } = scene;
    const leader = list[p.leader], place = places[p.goal];
    // Whoever came with somebody is fetched, when they go on from there.
    if (leader ? !outdoors(leader) || leader.goal === p.goal || Math.hypot(leader.x - place.x, leader.z - place.z) > 6 : p.until > time) return;
    const atHome = p.goal === p.home;
    if (!leader && atHome && !p.rides && p.index !== this.called) return;
    if (!claim(p, scene)) return;
    p.x = place.inX;
    p.z = place.inZ;
    p.facing = Math.atan2(place.z - place.inZ, place.x - place.inX);
    p.state = DO.leave;
    p.speed = 0;
    p.since = time;
  }

  // Back from out of town, along one of the roads.
  private comeBack(p: Person) {
    const { scene, list } = this, leader = list[p.leader];
    // A child comes back with whoever it went with.
    if (leader) {
      const from = places[leader.last];
      if (leader.state !== DO.walk || from?.kind !== 'edge' || Math.hypot(leader.x - from.x, leader.z - from.z) > 3) return;
    } else if (p.until > scene.time || p.index !== this.called) return;
    if (!leader) {
      const edge = places.length - 1 - Math.floor(scene.random() * edges.length);
      p.goal = edge;
      p.x = places[edge].x;
      p.z = places[edge].z;
      this.decide(p);
      if (p.goal < 0) return;
    } else {
      p.x = leader.x - 0.8 * Math.cos(leader.facing);
      p.z = leader.z - 0.8 * Math.sin(leader.facing);
      accompany(p, leader, scene);
    }
    const a = nodes[p.route[0]], b = nodes[p.route[Math.min(1, p.count - 1)]];
    p.facing = Math.atan2(b.z - a.z, b.x - a.x);
    p.body.x = p.x;
    p.body.z = p.z;
  }
}
const busAt = (trips: readonly Bus[], direction: Bus['direction']) => {
  for (let i = 0; i < trips.length; i++) if (trips[i].direction === direction) return true;
  return false;
};
