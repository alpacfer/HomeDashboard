// One frame. traffic() lists everything that moves, a function for each kind, in
// the order it is drawn; interact() then lets the physics push it about.
//
// All of this runs 30 times a second on a slow television. Place meshes that were
// made once and actors out of the cast, never build either here, and do not add
// an array, a closure or a name put together for every actor. What a function
// fills in afresh on each call can stand beside it, once, for everybody.

import { copyRide } from '@/lib/street/chassis';
import { originX, originZ } from '@/lib/street/events';
import { Cast, castOf, copyActor, show, type Body, type StreetPhysics } from '@/lib/street/physics';
import { platform, ENTRY, EXIT, localPose } from '@/lib/street/platform';
import { branch, shopper, stream, walkersAt, motorway } from '@/lib/street/agents';
import { createStop, errand, visitors } from '@/lib/street/drives';
import { windowPose, entrances, fronts, shops, visits } from '@/lib/street/plan';
import {
  CUT, EAST, SKEW, northSignal, visit, SIGNAL_OFFSET, junctions, signals, type Bus, type Pose,
} from '@/lib/street/traffic';
import { PI, turn } from './materials';
import type { Actor } from './actor';
import { windowLeaves, homeLeaf, sliding } from './building';
import { hoses } from './fuel';
import { deadSignal, lamps, lightMesh, stump, jump, crate } from './furniture';
import { asWalker, inStep } from './people';
import { riders, asBicycle } from './bicycles';
import { buses, busLeaf } from './trucks';
import { motorwayCars, doorPanel, blinkers, asCar } from './vehicles';
import { pizzaTraffic } from './pizzeria';

type Events = StreetPhysics['events'];

// The ramp and the crates of the street's events.
// The crates lie in the lane beside the motorway and on the cycle track. The kerb
// lane stays open, since it is the only way past.
const spill = { id: NaN, keys: [''], across: [0.9, -0.5, 0.4, -5.95] };
function eventProps(cast: Cast, events: Events) {
  if (events.ramp) {
    const side = events.ramp, ramp = cast.place();
    ramp.mesh = jump;
    ramp.key = 'ramp';
    ramp.x = originX(side);
    ramp.z = originZ(side) + 18 * side;
    ramp.y = 0.11;
    ramp.angle = side * turn;
  }
  if (events.cargo) {
    const side = events.cargo;
    if (spill.id !== events.cargoId) {
      spill.id = events.cargoId;
      spill.keys = spill.across.map((_, i) => 'cargo:' + events.cargoId + ':' + i);
    }
    for (let i = 0; i < 4; i++) {
      const box = cast.place();
      box.mesh = crate;
      box.kind = 'crate';
      box.key = spill.keys[i];
      box.x = originX(side) + side * spill.across[i];
      box.y = 0.11;
      box.z = originZ(side) + ((side > 0 ? 33 : 54) + i * 1.6) * side;
      box.angle = i * 0.7;
      box.length = box.width = 0.86;
    }
  }
}

// Cars calling at the car park and the fuel stations, their drivers, and the
// doors to the flats. Returns how far the Shell shop's door is open.
type Visitor = ReturnType<typeof visitors>[number];
const visiting: Visitor[] = [];
const stop = createStop();
const homes = entrances.parking.map((u) => fronts.parking.at(u - 0.625, 0.117));
const homeDoors = homes.map(() => 0);
function visitorCars(cast: Cast, seconds: number, seed: number) {
  let shellDoor = 0;
  homeDoors.fill(0);
  for (let i = 0; i < visiting.length; i++) {
    const car = visiting[i], { paint, minute } = car, home = car.destination === 'parking';
    errand(car, seconds, seed, stop);
    const skill = (Math.imul(seed + minute, 1664525) + paint * 31) >>> 0;
    const a = cast.place();
    a.x = car.x;
    a.z = car.z;
    a.angle = car.angle;
    a.ride = cast.ride();
    copyRide(a.ride, car.ride);
    a.paint = paint;
    a.style = skill % 11 === 1 ? 'reckless' : skill % 3 === 0 ? 'cautious' : 'steady';
    a.braking = stop.braking;
    a.id = car.key;
    if (car.driver) {
      a.driver = car.driver;
      show(car.driver, a);
      if (stop.away) a.braking = false;
    } else a.planned = true;
    asCar(a, stop.door > 0, stop.away);
    if (stop.door > 0) {
      const panel = cast.place();
      doorPanel(panel, car, paint, stop.door * (home ? 0.76 : 1.04));
      panel.parentKey = car.key;
    }
    if (stop.driver) {
      const d = stop.driver, owner = cast.place();
      asWalker(owner, d.paint, d.step);
      owner.x = d.x;
      owner.z = d.z;
      owner.y = 0.16 - d.crouch;
      owner.angle = d.angle;
      owner.id = owner.key = car.owner;
      owner.ownerOf = car.key;
    }
    if (stop.fuel) {
      const hose = cast.place();
      hose.mesh = hoses[stop.fuel > 0 ? 1 : 0];
      hose.x = car.x;
      hose.z = car.z;
      hose.y = 0.08;
      hose.angle = car.angle;
      hose.parentKey = car.key;
    }
    if (home) homeDoors[minute & 1 ? 0 : 1] = Math.max(homeDoors[minute & 1 ? 0 : 1], stop.opening);
    else shellDoor = Math.max(shellDoor, stop.opening);
  }
  for (let index = 0; index < homes.length; index++) {
    const leaf = cast.place();
    leaf.mesh = homeLeaf;
    leaf.x = homes[index].x;
    leaf.z = homes[index].z;
    leaf.angle = PI + 1.32 * homeDoors[index];
  }
  return shellDoor;
}

// Everybody passing through: cars, bicycles and the motorway below.
const obstacles: Pose[] = [];
const filling = new Cast();
function passing(cast: Cast, t: number, seed: number, trips: Bus[], cold: boolean, planner?: StreetPhysics) {
  const { list } = cast;
  let count = 0;
  for (let i = 0; i < visiting.length; i++) obstacles[count++] = visiting[i];
  for (let i = 0; i < trips.length; i++) obstacles[count++] = trips[i];
  obstacles.length = count;
  // Where everybody drives for themselves, the timetable only says who is in the street
  // at the first moment.
  const fleet = planner?.fleet;
  let i = cast.size;
  if (!fleet || cold) {
    const cars = fleet ? filling : cast;
    if (fleet) filling.clear();
    for (let side = 1; side > -2; side -= 2) {
      stream(t, seed, side, false, false, obstacles, false, undefined, cars);
      stream(t, seed, side, true, false, obstacles, false, undefined, cars);
      stream(t, seed, side, true, false, obstacles, true, undefined, cars);
      branch(t, seed, side, trips, undefined, cars);
    }
    fleet?.adopt(filling.close());
  }
  fleet?.update(t, seed);
  fleet?.place(cast);
  for (; i < cast.size; i++) asCar(list[i]);
  for (let side = 1; side > -2; side -= 2) {
    stream(t, seed, side, false, true, obstacles, false, planner, cast);
    stream(t, seed, side, true, true, obstacles, false, planner, cast);
    for (; i < cast.size; i++) {
      const a = list[i], rider = a.paint!;
      asBicycle(a, riders[rider][a.step!], rider);
      a.paint = undefined;
    }
    motorway(t, seed, side, cast);
    for (; i < cast.size; i++) {
      const a = list[i];
      a.mesh = motorwayCars[a.paint!];
      a.y = CUT.floor;
    }
  }
}

// The traffic lights, and the people waiting at them or crossing.
const posts = junctions.map((j) => ({
  junction: j,
  lights: signals.flatMap((base, index) => (base.j === j ? [{ ...base, key: 'signal:' + index }] : [])),
}));
function crossings(cast: Cast, t: number, seed: number, events?: Events) {
  const along = lightMesh(t, false),
    across = lightMesh(t, true);
  for (let n = 0; n < posts.length; n++) {
    const { junction, lights } = posts[n], { side, north } = junction;
    for (let i = 0; i < lights.length; i++) {
      const base = lights[i], post = cast.place();
      const colour = northSignal(t, side < 0, base.deck);
      post.mesh = !north && events?.dark(side) ? deadSignal : north ? lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : 0] : base.deck ? across : along;
      post.kind = 'pole';
      post.circuit = north ? undefined : side;
      post.key = base.key;
      post.length = post.width = 0.18;
      post.x = base.x;
      post.z = base.z;
      post.angle = base.angle;
    }
    if (north) continue;
    let i = cast.size;
    for (let arm = -1; arm < 2; arm++) walkersAt(t, seed, junction, arm, cast);
    for (; i < cast.size; i++) {
      const a = cast.list[i];
      asWalker(a, a.paint!, a.step!, a.child);
      a.y = 0.25;
    }
  }
}

// Shop doors and balcony windows, and whoever is going in or out. The shops of
// the corner block come first in `visits` and the Shell shop last, where the
// customer is the driver of a car.
const cornerShops = Object.keys(shops).length;
const shopperNames = visits.map((_, i) => 'shopper:' + i);
const headings = visits.map(({ angle }) => ({ c: Math.cos(angle), s: Math.sin(angle) }));
const guest = { x: 0, z: 0, moving: false, angle: 0, opening: 0, step: 0, paint: 0 };
function doorways(cast: Cast, seconds: number, seed: number, night: boolean, shellDoor: number) {
  for (let i = 0; i < visits.length; i++) {
    const d = visits[i], shop = i < cornerShops, last = i === visits.length - 1;
    const time = seconds + d.offset;
    if (shop) shopper(time, seed + i * 31, d.reach, d.along, d.pause, d.inside, guest);
    else {
      visit(time, d.reach, d.along, d.pause, d.inside, d.bay ? 0.83 : 1.35, guest);
      guest.paint = (i + 2) % 12;
      guest.step = guest.moving ? Math.floor(time * 8) % 8 : 8;
    }
    const { c, s } = headings[i];
    if (d.bay) {
      const leaf = cast.place();
      leaf.mesh = windowLeaves[d.bay.hand === 1 ? 1 : 0][night && d.bay.lit ? 1 : 0];
      // The resident moves towards the picture window. Keep the hinged
      // leaf open through the stay, until they step back indoors.
      windowPose(d.bay, Math.min(1, Math.max(0, (guest.z + 0.65) / 0.49)), leaf);
      leaf.y = d.y;
    } else {
      for (let side = -1; side < 2; side += 2) {
        const slide = side * (last ? shellDoor : guest.opening) * 0.82;
        const leaf = cast.place();
        leaf.mesh = sliding[i === 0 ? 1 : 0][side === 1 ? 1 : 0];
        leaf.x = d.x + c * slide - s * 0.235;
        leaf.z = d.z + s * slide + c * 0.235;
        leaf.y = d.y;
        leaf.angle = d.angle;
      }
    }
    if (guest.z < -0.21 || last) continue;
    const a = cast.place();
    asWalker(a, guest.paint, guest.step);
    // On a balcony there is nobody to bump into.
    if (d.bay) {
      a.kind = undefined;
      a.length = a.width = 0;
    } else a.key = shopperNames[i];
    a.x = d.x + c * guest.x - s * guest.z;
    a.z = d.z + s * guest.x + c * guest.z;
    a.y = d.y;
    a.angle = d.angle + guest.angle;
  }
}

// The names of a bus and of its passengers: a trip keeps its own for as long as
// it is on the map, and no more than a dozen are at once.
type BusNames = { line: string; direction: string; due: number; bus: string; seats: string[] };
const busNames: BusNames[] = [];
let nextName = 0;
function busName({ line, direction, due }: Bus) {
  for (let i = 0; i < busNames.length; i++) {
    const last = busNames[i];
    if (last.due === due && last.line === line && last.direction === direction) return last;
  }
  const bus = 'bus:' + line + ':' + direction + ':' + due;
  const seats = Array.from({ length: 8 }, (_, i) => bus + ':' + i);
  return (busNames[nextName++ % 12] = { line, direction, due, bus, seats });
}
const busIds = { north: 'bus-north', south: 'bus-south', west: 'bus-west' };
const passengerIds = { wait: 'passenger-wait', board: 'passenger-board', exit: 'passenger-exit' };
const boarding: ReturnType<typeof platform> = { opening: 0, people: [], until: 0 };
function busActors(cast: Cast, trips: Bus[], now: number, seed: number, planner?: StreetPhysics) {
  for (let i = 0; i < trips.length; i++) {
    const trip = trips[i];
    const mesh = buses.get(trip.line);
    if (!mesh) continue;
    const { opening, people } = platform(trip, now, seed, boarding);
    const y = trip.direction === 'west' ? 0.16 : 0.105;
    const names = busName(trip);
    const bus = cast.place();
    bus.mesh = mesh;
    bus.kind = 'bus';
    bus.key = names.bus;
    bus.length = 12;
    bus.width = 2.7;
    bus.x = trip.x;
    bus.z = trip.z;
    bus.y = y;
    bus.angle = trip.angle;
    bus.id = busIds[trip.direction];
    bus.driver = planner?.fleet.driverOf(trip);
    for (let k = 0; k < 4; k++) {
      const leaf = cast.place();
      leaf.mesh = busLeaf;
      localPose(trip, (k < 2 ? ENTRY : EXIT) + (k & 1 ? 1 : -1) * (0.334 + opening * 0.65), 1.37, 0, leaf);
      leaf.y = y;
      leaf.parentKey = names.bus;
    }
    for (let k = 0; k < people.length; k++) {
      const person = people[k], a = cast.place();
      asWalker(a, person.outfit, person.step);
      a.x = person.x;
      a.z = person.z;
      a.y = person.height;
      a.angle = person.angle;
      a.key = names.seats[person.index];
      a.id = passengerIds[person.action];
      a.action = person.action;
    }
  }
}

// The list belongs to the planner, and so do the actors in it. They are good for
// this frame and the next. Without a planner everything is new.
export function traffic(seconds: number, trips: Bus[], night = false, seed = 0, now = seconds * 1000, planner?: StreetPhysics) {
  const cast = planner ? planner.stage() : new Cast();
  const events = planner?.events;
  events?.update(seconds, seed);
  if (events) eventProps(cast, events);
  pizzaTraffic(cast, seconds, seed);
  const t = seconds + SIGNAL_OFFSET, cold = !!planner?.fleet.begin(t, seed);
  planner?.fleet.schedule(trips, seconds, now);
  if (planner) planner.fleet.visitors(seconds, seed, visiting);
  else visitors(seconds, seed, trips, visiting);
  const shellDoor = visitorCars(cast, seconds, seed);
  passing(cast, t, seed, trips, cold, planner);
  crossings(cast, t, seed, events);
  doorways(cast, seconds, seed, night, shellDoor);
  busActors(cast, trips, now, seed, planner);
  return cast.close();
}

// The solver writes to its bodies, so an asset takes part as a copy. One that
// nothing has hit keeps the copy it had: a hundred of them a frame are most of
// the scene. Whatever was pushed starts again from its place every time.
const copies = new WeakMap<Actor[], (Actor & Body)[]>();
function fixturesOf(assets: Actor[]) {
  let fixtures = copies.get(assets);
  if (!fixtures) copies.set(assets, (fixtures = []));
  for (let i = 0; i < assets.length; i++) {
    const last = fixtures[i], asset = assets[i];
    if (!last || last.shock || last.broken || last.pivot !== undefined || last.x !== asset.x || last.z !== asset.z ||
        last.angle !== asset.angle) fixtures[i] = copyActor(asset, last);
  }
  return fixtures;
}

const bodyOf = (bodies: Body[], key: string) => {
  for (let i = 0; i < bodies.length; i++) if (bodies[i].key === key) return bodies[i];
};

// What is fixed to a body, and how it stood to it before anything moved. The
// records are used again, and nothing is read from them after the frame.
const attachments: { part: Actor; car: Pose; x: number; z: number; angle: number }[] = [];

// Whether a car that is going to turn right off the service road says so: from forty
// metres before the junction, until it has come round the corner.
function turnsOff({ x, z, angle }: Pose) {
  const side = x < EAST / 2 ? 1 : -1, left = side * ((side > 0 ? 0 : EAST * SKEW) - z);
  return left < 40 && left > -14 && side * Math.sin(angle) > 0.8;
}

// Moves whatever has bumped into something, takes along what is attached to it,
// and adds the fixtures that can move and the hazard lights. What it returns
// lasts as long as the actors do.
export function interact(physics: StreetPhysics, seconds: number, actors: Actor[], assets: Actor[], grip = 1) {
  const cast = castOf(actors), { moving, bodies } = cast;
  const fixtures = fixturesOf(assets);
  let count = 0;
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (a.kind && a.key) moving[count] = bodies[count++] = a as Actor & Body;
  }
  moving.length = count;
  for (let i = 0; i < fixtures.length; i++) bodies[count++] = fixtures[i];
  bodies.length = count;
  let attached = 0;
  for (let i = 0; i < actors.length; i++) {
    const part = actors[i];
    if (!part.parentKey) continue;
    const car = bodyOf(bodies, part.parentKey)!;
    const a = (attachments[attached++] ??= { part, car, x: 0, z: 0, angle: 0 });
    a.part = part;
    a.car = car;
    a.x = part.x - car.x;
    a.z = part.z - car.z;
    a.angle = car.angle;
  }
  physics.step(seconds, moving, grip, fixtures);
  for (let i = 0; i < attached; i++) {
    const { part, car, x, z, angle } = attachments[i];
    const delta = car.angle - angle;
    part.x = car.x + x * Math.cos(delta) - z * Math.sin(delta);
    part.z = car.z + x * Math.sin(delta) + z * Math.cos(delta);
    part.angle += delta;
  }
  const blink = Math.floor(seconds * 3) % 2;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.kind === 'wall') continue;
    if (a.broken) a.mesh = stump;
    if (a.lift) a.y += a.lift;
    if (i >= moving.length && a.mesh.length) cast.add(a);
    if (a.look !== undefined) inStep(a);
    if (!blink || (a.kind !== 'car' && a.kind !== 'parked')) continue;
    const warns = a.disabled || (a.shock ?? 0) > 0.025;
    const side = warns ? 0 : a.signal || (a.turning && turnsOff(a) ? 1 : undefined);
    if (side !== undefined) {
      const lights = cast.place();
      lights.mesh = blinkers(a, side);
      lights.x = a.x;
      lights.z = a.z;
      lights.y = a.y;
      lights.angle = a.angle;
    }
  }
  return bodies;
}
