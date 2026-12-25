// One frame. traffic() lists everything that moves, a function for each kind, in
// the order it is drawn; interact() then lets the physics push it about.
//
// All of this runs 30 times a second on a slow television. Place meshes that were
// made once and actors out of the cast, never build either here, and do not add
// an array, a closure or a name put together for every actor. What a function
// fills in afresh on each call can stand beside it, once, for everybody.

import { copyRide } from '@/lib/street/chassis';
import { originX, originZ, spill } from '@/lib/street/events';
import { Cast, castOf, copyActor, show, type Body, type StreetPhysics } from '@/lib/street/physics';
import { People, stranger } from '@/lib/street/people';
import { platform } from '@/lib/street/platform';
import { branch, stream, motorway } from '@/lib/street/agents';
import { createStop, errand, visitors } from '@/lib/street/drives';
import { windowPose, entrances, visits } from '@/lib/street/plan';
import {
  CUT, EAST, SKEW, northSignal, visit, SIGNAL_OFFSET, junctions, signals, type Bus, type Pose,
} from '@/lib/street/traffic';
import type { Actor } from './actor';
import { windowLeaves } from './building';
import { crowd } from './crowd';
import { hoses } from './fuel';
import { deadSignal, lamps, lightMesh, stump, crate } from './furniture';
import { footing, groundOf } from './ground';
import { asWalker, inStep } from './people';
import { riders, asBicycle } from './bicycles';
import { asBus, lines } from './buses';
import { motorwayCars, doorPanel, blinkers, asCar } from './vehicles';
import { pizzaTraffic } from './pizzeria';

type Events = StreetPhysics['events'];

// The crates of the street's events, by the names that they have.
const load = { id: NaN, keys: [''] };
function eventProps(cast: Cast, events: Events) {
  if (events.cargo) {
    const side = events.cargo;
    if (load.id !== events.cargoId) {
      load.id = events.cargoId;
      load.keys = spill.across.map((_, i) => 'cargo:' + events.cargoId + ':' + i);
    }
    for (let i = 0; i < spill.across.length; i++) {
      const box = cast.place();
      box.mesh = crate;
      box.kind = 'crate';
      box.key = load.keys[i];
      box.x = originX(side) + side * spill.across[i];
      box.z = originZ(side) + (spill.from(side) + i * spill.step) * side;
      box.angle = i * 0.7;
      box.length = box.width = 0.86;
    }
  }
}

// Cars calling at the car park and the fuel stations, and their drivers. What comes
// back is how far those have the door of the Shell shop open, and those of the flats.
type Visitor = ReturnType<typeof visitors>[number];
const visiting: Visitor[] = [];
const stop = createStop();
const held = { shell: 0, homes: entrances.parking.map(() => 0) };
function visitorCars(cast: Cast, seconds: number, seed: number) {
  const { homes } = held;
  held.shell = 0;
  homes.fill(0);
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
      asWalker(owner, stranger(d.paint + minute * 5), d.step);
      owner.x = d.x;
      owner.z = d.z;
      owner.y = -d.crouch;
      owner.stands = true;
      owner.angle = d.angle;
      owner.id = owner.key = car.owner;
      owner.ownerOf = car.key;
    }
    if (stop.fuel) {
      const hose = cast.place();
      hose.mesh = hoses[stop.fuel > 0 ? 1 : 0];
      hose.x = car.x;
      hose.z = car.z;
      hose.stands = true;
      hose.angle = car.angle;
      hose.parentKey = car.key;
    }
    if (home) homes[minute & 1 ? 0 : 1] = Math.max(homes[minute & 1 ? 0 : 1], stop.opening);
    else held.shell = Math.max(held.shell, stop.opening);
  }
  return held;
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
      branch(t, seed, side, trips, cars);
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

// The traffic lights.
const posts = junctions.map((j) => ({
  junction: j,
  heads: signals.flatMap((base, index) => (base.j === j ? [{ ...base, key: 'signal:' + index }] : [])),
}));
function lights(cast: Cast, t: number, events?: Events) {
  const along = lightMesh(t, false),
    across = lightMesh(t, true);
  for (let n = 0; n < posts.length; n++) {
    const { junction, heads } = posts[n], { side, north } = junction;
    for (let i = 0; i < heads.length; i++) {
      const base = heads[i], post = cast.place();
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
  }
}

// The windows of the balconies, and whoever lives behind them and comes out for some
// air. Up there nobody is in anybody's way, and so they keep to the clock.
const balconies = visits.flatMap((d, i) => (d.bay ? [{ ...d, bay: d.bay, who: i + 9, c: Math.cos(d.angle), s: Math.sin(d.angle) }] : []));
const guest = { x: 0, z: 0, moving: false, angle: 0, opening: 0 };
function residents(cast: Cast, seconds: number, night: boolean) {
  for (let i = 0; i < balconies.length; i++) {
    const d = balconies[i], { c, s } = d, time = seconds + d.offset;
    visit(time, d.reach, d.along, d.pause, d.inside, 0.83, guest);
    const leaf = cast.place();
    leaf.mesh = windowLeaves[d.bay.hand === 1 ? 1 : 0][night && d.bay.lit ? 1 : 0];
    // The resident moves towards the picture window. Keep the hinged
    // leaf open through the stay, until they step back indoors.
    windowPose(d.bay, Math.min(1, Math.max(0, (guest.z + 0.65) / 0.49)), leaf);
    leaf.y = d.y;
    if (guest.z < -0.21) continue;
    const a = cast.place();
    asWalker(a, stranger(d.who), guest.moving ? Math.floor(time * 8) % 8 : 8);
    a.kind = undefined;
    a.length = a.width = 0;
    a.x = d.x + c * guest.x - s * guest.z;
    a.z = d.z + s * guest.x + c * guest.z;
    a.y = d.y;
    a.angle = d.angle + guest.angle;
  }
}

// The name of a bus: a trip keeps its own for as long as it is on the map, and no
// more than a dozen are at once.
type BusNames = { line: string; direction: string; due: number; bus: string };
const busNames: BusNames[] = [];
let nextName = 0;
function busName({ line, direction, due }: Bus) {
  for (let i = 0; i < busNames.length; i++) {
    const last = busNames[i];
    if (last.due === due && last.line === line && last.direction === direction) return last.bus;
  }
  const bus = 'bus:' + line + ':' + direction + ':' + due;
  busNames[nextName++ % 12] = { line, direction, due, bus };
  return bus;
}
const busIds = { north: 'bus-north', south: 'bus-south', west: 'bus-west' };
const boarding: ReturnType<typeof platform> = { opening: 0, until: 0, docked: false };
function busActors(cast: Cast, trips: Bus[], now: number, planner?: StreetPhysics) {
  for (let i = 0; i < trips.length; i++) {
    const trip = trips[i];
    if (!lines.includes(trip.line)) continue;
    const bus = cast.place();
    asBus(bus, trip, platform(trip, now, boarding).opening);
    bus.ride = cast.ride();
    bus.key = busName(trip);
    bus.id = busIds[trip.direction];
    bus.driver = planner?.fleet.driverOf(trip);
  }
}

// Who lives here, for as long as the planner lasts. Without one they are new every time.
const populations = new WeakMap<StreetPhysics, People>();
function peopleOf(planner: StreetPhysics | undefined, seed: number) {
  let people = planner && populations.get(planner);
  if (!people) {
    people = new People(seed);
    if (planner) populations.set(planner, people);
  }
  return people;
}

export const populationOf = (planner: StreetPhysics) => populations.get(planner);

// The list belongs to the planner, and so do the actors in it. They are good for
// this frame and the next. Without a planner everything is new.
export function traffic(seconds: number, trips: Bus[], night = false, seed = 0, now = seconds * 1000, planner?: StreetPhysics, wet = false) {
  const cast = planner ? planner.stage() : new Cast();
  const events = planner?.events;
  events?.update(seconds, seed, planner!.road);
  if (events) eventProps(cast, events);
  const t = seconds + SIGNAL_OFFSET, cold = !!planner?.fleet.begin(t, seed);
  // First where the buses really are, since people go by that.
  planner?.fleet.schedule(trips, seconds, now);
  const people = peopleOf(planner, seed);
  people.step(seconds, trips, now, planner, night, wet);
  pizzaTraffic(cast, seconds, seed, people.opening('pizza'));
  if (planner) planner.fleet.visitors(seconds, seed, visiting);
  else visitors(seconds, seed, trips, visiting);
  const drivers = visitorCars(cast, seconds, seed);
  passing(cast, t, seed, trips, cold, planner);
  lights(cast, t, events);
  residents(cast, seconds, night);
  busActors(cast, trips, now, planner);
  crowd(cast, people, drivers);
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
  const fixtures = fixturesOf(assets), ground = (physics.surface = groundOf(assets));
  populations.get(physics)?.scene.ground.learn(fixtures);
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
    const car = bodyOf(bodies, part.parentKey);
    // Whose part it is must be in the frame too. If not, that is no reason to stop the picture.
    if (!car) continue;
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
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    // What lies about is as high as the ground wherever it has been pushed.
    if (a.kind === 'crate') a.y = 0;
    else if (!a.stands) continue;
    // Whatever somebody has out, or is made fast to a car, is as high as its owner.
    const on = a.parentKey ? bodyOf(bodies, a.parentKey) ?? a : a;
    a.y += footing(ground, on.x, on.z, on.angle);
    a.stands = undefined;
  }
  const blink = Math.floor(seconds * 3) % 2;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.kind === 'wall') continue;
    if (a.broken) a.mesh = stump;
    if (a.kind === 'parked' && a.shock) a.y = footing(ground, a.x, a.z, a.angle);
    if (a.lift) a.y += a.lift;
    if (i >= moving.length && a.mesh.length) cast.add(a);
    if (a.look !== undefined) inStep(a);
    if (!blink || (a.kind !== 'car' && a.kind !== 'parked' && a.kind !== 'bus')) continue;
    const warns = a.disabled || (a.shock ?? 0) > 0.025;
    const side = warns ? 0 : a.signal || (a.turning && turnsOff(a) ? 1 : undefined);
    if (side !== undefined) {
      const lights = cast.place();
      lights.mesh = blinkers(a, side);
      lights.x = a.x;
      lights.z = a.z;
      lights.y = a.y;
      lights.angle = a.angle;
      // They lean with the body that they are on.
      lights.pitch = (a.ride?.pitch ?? 0) + (a.incline ?? 0);
      lights.roll = a.ride?.roll ?? 0;
    }
  }
  return bodies;
}
