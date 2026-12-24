// One frame. traffic() lists everything that moves, a function for each kind, in
// the order it is drawn; interact() then lets the physics push it about.
//
// All of this runs 30 times a second on a slow television. Place meshes that were
// made once, never build one here, and do not add an array or a closure for
// every actor.

import { originX, originZ } from '@/lib/street/events';
import { StreetPhysics, type Body } from '@/lib/street/physics';
import { platform, ENTRY, EXIT, localPose } from '@/lib/street/platform';
import { branch, shopper, stream, walkersAt, motorway } from '@/lib/street/agents';
import { errand, visitors } from '@/lib/street/drives';
import { windowPose, entrances, fronts, shops, visits } from '@/lib/street/plan';
import { northSignal, visit, SIGNAL_OFFSET, junctions, signals, type Bus } from '@/lib/street/traffic';
import { PI, turn } from './materials';
import type { Actor } from './actor';
import { windowLeaves, homeLeaf, sliding } from './building';
import { hoses } from './fuel';
import { deadSignal, lamps, lightMesh, stump, jump, crate } from './furniture';
import { walker, personBody } from './people';
import { riders, cyclistActor } from './bicycles';
import { buses, busLeaf } from './trucks';
import { motorwayCars, doorPanel, hazards, vehicle } from './vehicles';
import { pizzaTraffic } from './pizzeria';

type Events = StreetPhysics['events'];

// The ramp and the crates of the street's events.
function eventProps(result: Actor[], events: Events) {
  if (events.ramp) {
    const side = events.ramp;
    result.push({ mesh: jump, key: 'ramp', x: originX(side), z: originZ(side) + 18 * side,
      y: 0.11, angle: side * turn });
  }
  if (events.cargo) {
    const side = events.cargo;
    for (let i = 0; i < 4; i++) {
      result.push({ mesh: crate, kind: 'crate', key: 'cargo:' + events.cargoId + ':' + i,
        x: originX(side) + side * [0.3, -1.1, -3.2, -5.95][i], y: 0.11,
        z: originZ(side) + (33 + i * 1.6) * side, angle: i * 0.7, length: 0.86, width: 0.86 });
    }
  }
}

// Cars calling at the car park and the fuel stations, their drivers, and the
// doors to the flats. Returns how far the Shell shop's door is open.
function visitorCars(result: Actor[], visiting: ReturnType<typeof visitors>, seconds: number, seed: number) {
  let shellDoor = 0;
  const homeDoors = [0, 0];
  for (const car of visiting) {
    const stop = errand(car, seconds, seed);
    const id = car.destination + car.minute;
    const skill = (Math.imul(seed + car.minute, 1664525) + car.paint * 31) >>> 0;
    const style = skill % 11 === 1 ? 'reckless' : skill % 3 === 0 ? 'cautious' : 'steady';
    result.push(vehicle({ ...car, style, braking: stop.braking, id }, stop.door > 0));
    if (stop.door > 0)
      result.push({
        ...doorPanel(car, car.paint, stop.door * (car.destination === 'parking' ? 0.76 : 1.04), 0.08),
        parentKey: id,
      });
    if (stop.driver) {
      const d = stop.driver;
      result.push({
        ...d,
        id: 'owner' + id,
        ...personBody('owner' + id, d.paint),
        ownerOf: id,
        mesh: walker(d.paint, d.step),
        y: 0.16 - d.crouch,
      });
    }
    if (stop.fuel) result.push({ ...car, parentKey: id, mesh: hoses[stop.fuel > 0 ? 1 : 0], y: 0.08 });
    if (car.destination === 'parking')
      homeDoors[car.minute & 1 ? 0 : 1] = Math.max(homeDoors[car.minute & 1 ? 0 : 1], stop.opening ?? 0);
    else shellDoor = Math.max(shellDoor, stop.opening ?? 0);
  }
  for (const [index, u] of entrances.parking.entries()) {
    const p = fronts.parking.at(u - 0.625, 0.117);
    result.push({ ...p, mesh: homeLeaf, y: 0, angle: PI + 1.32 * homeDoors[index] });
  }
  return shellDoor;
}

// Everybody passing through: cars, bicycles and the motorway below.
function passing(
  result: Actor[],
  t: number,
  seed: number,
  trips: Bus[],
  obstacles: Parameters<typeof stream>[5],
  planner?: StreetPhysics,
) {
  for (const side of [1, -1]) {
    for (const bike of [false, true]) {
      const group = stream(t, seed, side, false, bike, obstacles, false, planner);
      group.push(...stream(t, seed, side, true, bike, obstacles));
      if (!bike) group.push(...stream(t, seed, side, true, false, obstacles, true));
      const arrival = !bike && branch(t, seed, side, trips, planner);
      if (arrival) group.push(arrival);
      for (const a of group) {
        result.push(bike ? cyclistActor(a, riders[a.paint][a.step ?? 0], a.id, [], a.paint) : vehicle(a));
      }
    }
    for (const a of motorway(t, seed, side)) result.push({ ...a, mesh: motorwayCars[a.paint], y: -5.7 });
  }
}

// The traffic lights, and the people waiting at them or crossing.
function crossings(result: Actor[], t: number, seed: number, events?: Events) {
  const along = lightMesh(t, false),
    across = lightMesh(t, true);
  for (const j of junctions) {
    const { side, north } = j;
    for (const [index, base] of signals.entries()) {
      if (base.j !== j) continue;
      const { x, z, angle, deck } = base;
      const colour = northSignal(t, side < 0, deck);
      const mesh = !north && events?.dark(side) ? deadSignal : north ? lamps[colour === 'red' ? 3 : colour === 'amber' ? 2 : 0] : deck ? across : along;
      result.push({ mesh, kind: 'pole', circuit: north ? undefined : side, key: 'signal:' + index, length: 0.18, width: 0.18, x, z, angle, y: 0 });
    }
    if (north) continue;
    for (const arm of [-1, 0, 1]) {
      for (const person of walkersAt(t, seed, j, arm)) {
        result.push({
          ...person,
          ...personBody(person.key!, person.paint, person.child),
          mesh: walker(person.paint, person.step ?? 8, person.child),
          y: 0.25,
        });
      }
    }
  }
}

// Shop doors and balcony windows, and whoever is going in or out. The shops of
// the corner block come first in `visits` and the Shell shop last, where the
// customer is the driver of a car.
const cornerShops = Object.keys(shops).length;
function doorways(result: Actor[], seconds: number, seed: number, night: boolean, shellDoor: number) {
  for (const [i, d] of visits.entries()) {
    const customer = i < cornerShops ? shopper(seconds + d.offset, seed + i * 31, d.reach, d.along, d.pause, d.inside) : null;
    const person = customer ?? visit(seconds + d.offset, d.reach, d.along, d.pause, d.inside, d.bay ? 0.83 : 1.35);
    const c = Math.cos(d.angle),
      s = Math.sin(d.angle);
    if (d.bay) {
      const mesh = windowLeaves[d.bay.hand === 1 ? 1 : 0][night && d.bay.lit ? 1 : 0];
      // The resident moves towards the picture window. Keep the hinged
      // leaf open through the stay, until they step back indoors.
      const openness = Math.min(1, Math.max(0, (person.z + 0.65) / 0.49));
      result.push({ mesh, ...windowPose(d.bay, openness), y: d.y });
    } else {
      for (const side of [-1, 1]) {
        const slide = side * (i === visits.length - 1 ? shellDoor : person.opening) * 0.82;
        const mesh = sliding[i === 0 ? 1 : 0][side === 1 ? 1 : 0];
        result.push({ mesh, x: d.x + c * slide - s * 0.235, z: d.z + s * slide + c * 0.235, y: d.y, angle: d.angle });
      }
    }
    if (person.z < -0.21 || i === visits.length - 1) continue;
    const step = person.moving ? Math.floor((seconds + d.offset) * 8) % 8 : 8;
    result.push({
      ...(d.bay ? {} : personBody('shopper:' + i, customer?.paint ?? (i + 2) % 12)),
      mesh: walker(customer?.paint ?? (i + 2) % 12, customer?.step ?? step),
      x: d.x + c * person.x - s * person.z,
      z: d.z + s * person.x + c * person.z,
      y: d.y,
      angle: d.angle + person.angle,
    });
  }
}

function busActors(result: Actor[], trips: Bus[], now: number, seed: number) {
  for (const trip of trips) {
    const mesh = buses.get(trip.line);
    if (!mesh) continue;
    const { opening, people } = platform(trip, now, seed);
    const y = trip.direction === 'west' ? 0.16 : 0.105;
    const key = 'bus:' + trip.line + ':' + trip.direction + ':' + trip.due;
    result.push({
      mesh,
      kind: 'bus',
      key,
      length: 12,
      width: 2.7,
      x: trip.x,
      z: trip.z,
      y,
      angle: trip.angle,
      id: 'bus-' + trip.direction,
    });
    for (const door of [ENTRY, EXIT])
      for (const side of [-1, 1]) {
        result.push({ ...localPose(trip, door + side * (0.334 + opening * 0.65), 1.37), mesh: busLeaf, y });
      }
    for (const person of people)
      result.push({
        ...person,
        ...personBody(key + ':' + person.index, person.outfit),
        y: person.height,
        mesh: walker(person.outfit, person.step),
        id: 'passenger-' + person.action,
      });
  }
}

export function traffic(seconds: number, trips: Bus[], night = false, seed = 0, now = seconds * 1000, planner?: StreetPhysics) {
  const result: Actor[] = [];
  const events = planner?.events;
  events?.update(seconds, seed);
  if (events) eventProps(result, events);
  pizzaTraffic(result, seconds, seed);
  const visiting = visitors(seconds, seed, trips);
  const obstacles = [...visiting, ...trips];
  const shellDoor = visitorCars(result, visiting, seconds, seed);
  const t = seconds + SIGNAL_OFFSET;
  passing(result, t, seed, trips, obstacles, planner);
  crossings(result, t, seed, events);
  doorways(result, seconds, seed, night, shellDoor);
  busActors(result, trips, now, seed);
  return result;
}

// The solver writes to its bodies, so an asset takes part as a copy. A wall
// or a post that nothing has hit keeps the one it had: a hundred of them a
// frame are most of the scene. Parked cars can be pushed and start again
// from their bay every time.
const copies = new WeakMap<Actor[], (Actor & Body)[]>();
function fixturesOf(assets: Actor[]) {
  let fixtures = copies.get(assets);
  if (!fixtures) copies.set(assets, (fixtures = []));
  for (let i = 0; i < assets.length; i++) {
    const last = fixtures[i];
    if (!last || last.kind === 'parked' || last.shock || last.broken) fixtures[i] = { ...assets[i] } as Actor & Body;
  }
  return fixtures;
}

// Moves whatever has bumped into something, takes along what is attached to it,
// and adds the fixtures that can move and the hazard lights.
export function interact(physics: StreetPhysics, seconds: number, actors: Actor[], assets: Actor[], grip = 1) {
  const moving = actors.filter((a): a is Actor & Body => !!a.kind && !!a.key);
  const fixtures = fixturesOf(assets);
  const bodies = moving.concat(fixtures);
  const attachments = actors
    .filter((a) => a.parentKey)
    .map((part) => {
      const car = bodies.find((a) => a.key === part.parentKey)!;
      return { part, car, x: part.x - car.x, z: part.z - car.z, angle: car.angle };
    });
  physics.step(seconds, moving, grip, fixtures);
  for (const { part, car, x, z, angle } of attachments) {
    const delta = car.angle - angle;
    part.x = car.x + x * Math.cos(delta) - z * Math.sin(delta);
    part.z = car.z + x * Math.sin(delta) + z * Math.cos(delta);
    part.angle += delta;
  }
  const hazard = Math.floor(seconds * 3) % 2;
  for (const a of bodies) {
    if (a.kind === 'wall') continue;
    if (a.broken) a.mesh = stump;
    if (a.lift) a.y += a.lift;
    if (a.key.startsWith('asset:') && a.mesh.length) actors.push(a);
    if (a.idle && a.reaction && a.reaction !== 'dodge') a.mesh = a.idle;
    if (hazard && (a.kind === 'car' || a.kind === 'parked') && (a.disabled || (a.shock ?? 0) > 0.025)) {
      actors.push({ mesh: hazards[Number(a.length < 4)], x: a.x, z: a.z, angle: a.angle, y: a.y });
    }
  }
  return bodies;
}
