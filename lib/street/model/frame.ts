// One frame. traffic() lists everything that moves, a function for each kind, in
// the order it is drawn; interact() then lets the physics push it about.
//
// All of this runs 30 times a second on a slow television. Place meshes that were
// made once and actors out of the cast, never build either here, and do not add
// an array, a closure or a name put together for every actor. What a function
// fills in afresh on each call can stand beside it, once, for everybody.

import { originX, originZ, spill } from '@/lib/street/events';
import { Cast, Riders, castOf, copyActor, createActor, type Body, type StreetPhysics, type View } from '@/lib/street/physics';
import { People, stranger } from '@/lib/street/people';
import { platform } from '@/lib/street/platform';
import { Railway } from '@/lib/street/trains';
import { branch, stream, motorway } from '@/lib/street/agents';
import { windowPose, visits } from '@/lib/street/plan';
import {
  CUT, EAST, JOIN, SKEW, northSignal, visit, SIGNAL_OFFSET, junctions, signals, type Bus, type Pose,
} from '@/lib/street/traffic';
import type { Mesh } from '@/lib/street/render';
import { stationDoor } from '@/lib/street/town/rail';
import { lidl } from '@/lib/street/town/places';
import { POSE } from '@/lib/street/who';
import type { Actor } from './actor';
import { sliding, windowLeaves } from './building';
import { crowd } from './crowd';
import { hoses } from './fuel';
import { deadSignal, lamps, lightMesh, stump, crate } from './furniture';
import { footing, groundOf } from './ground';
import { asWalker, inStep } from './people';
import { station, trains } from './trains';
import { asBicycle, bikeBag, bikeOrder, carrier, left, seated } from './bicycles';
import { asBus, lines } from './buses';
import { motorwayCars, doorPanel, blinkers, asCar } from './vehicles';
import { pizzaDoors } from './pizzeria';
import { townLights } from './town/signals';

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

// A car, with its door open if somebody gets out of it, and the hose of the pump in its
// tank (lib/street/people/wheel.ts).
function motorist(cast: Cast, a: Actor) {
  const v = a.driver?.visit;
  asCar(a, !!v?.door, !!v?.afoot);
  if (!v || (!v.door && !v.fuels)) return;
  const part = cast.place();
  part.parentKey = a.key;
  // Between two cars there is no room to open it all the way.
  if (v.door) doorPanel(part, a, a.paint!, v.door * (v.bay?.pump ? 1.04 : 0.76));
  else {
    part.mesh = hoses[v.bay?.pump === 1 ? 1 : 0];
    part.x = a.x;
    part.z = a.z;
    part.stands = true;
    part.angle = a.angle;
  }
}
// Those on bicycles, and the bicycles that somebody has left. Nobody tells them where to
// go: lib/street/physics/bikes.
const bought = { [POSE.box]: [carrier, bikeOrder], [POSE.bag]: [bikeBag] } as Record<number, Mesh[] | undefined>;
function cyclists(cast: Cast, t: number, seed: number, cold: boolean, planner?: StreetPhysics) {
  const { list } = cast, riders = planner?.riders ?? new Riders();
  let i = cast.size;
  if (!planner || cold) riders.begin(t, seed);
  if (planner) riders.update(t, seed, planner.fleet.crowd);
  riders.place(cast);
  for (; i < cast.size; i++) {
    const a = list[i], rider = a.rider!, load = bought[a.cyclist!.load];
    if (a.step === undefined) asBicycle(a, left(rider), undefined, load);
    else asBicycle(a, seated(rider, a.step), rider, load);
  }
}

// Everybody passing through: cars, bicycles and the motorway below.
const obstacles: Pose[] = [];
const filling = new Cast();
function passing(cast: Cast, t: number, seed: number, trips: Bus[], cold: boolean, planner?: StreetPhysics) {
  const { list } = cast;
  obstacles.length = trips.length;
  for (let i = 0; i < trips.length; i++) obstacles[i] = trips[i];
  // Where everybody drives for themselves, the timetable only says who is in the street
  // at the first moment.
  const fleet = planner?.fleet;
  let i = cast.size;
  if (!fleet || cold) {
    const cars = fleet ? filling : cast;
    if (fleet) filling.clear();
    for (let side = 1; side > -2; side -= 2) {
      stream(t, seed, side, false, obstacles, false, cars);
      stream(t, seed, side, true, obstacles, false, cars);
      stream(t, seed, side, true, obstacles, true, cars);
      branch(t, seed, side, trips, cars);
    }
    fleet?.adopt(filling.close());
  }
  fleet?.update(t, seed);
  fleet?.place(cast);
  for (const end = cast.size; i < end; i++) motorist(cast, list[i]);
  cyclists(cast, t, seed, cold, planner);
  i = cast.size;
  for (let side = 1; side > -2; side -= 2) {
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

// The sliding doors of the Lidl and of the station: where the middle of each pair is, and how
// far the leaves run in front of the glass.
const entrances = [{ name: 'lidl', ...lidl.door }, { name: 'station', ...stationDoor }].map((d) => {
  const angle = d.angle - Math.PI / 2;
  return { ...d, angle, c: Math.cos(angle), s: Math.sin(angle) };
});
const RUN = 0.82, PROUD = 0.13;
function townDoors(cast: Cast, people: People) {
  for (let i = 0; i < entrances.length; i++) {
    const { name, x, z, angle, c, s } = entrances[i], open = people.opening(name);
    for (let side = -1; side < 2; side += 2) {
      const leaf = cast.place(), along = side * open * RUN;
      leaf.mesh = sliding[0][side === 1 ? 1 : 0];
      leaf.x = x + c * along - s * PROUD;
      leaf.z = z + s * along + c * PROUD;
      leaf.angle = angle;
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
const busIds = { north: 'bus-north', south: 'bus-south', west: 'bus-west', east: 'bus-east' };
const boarding: ReturnType<typeof platform> = { opening: 0, until: 0, docked: false };
function busActors(cast: Cast, trips: Bus[], now: number, planner?: StreetPhysics) {
  for (let i = 0; i < trips.length; i++) {
    const trip = trips[i];
    if (!lines.includes(trip.line)) continue;
    const bus = cast.place();
    asBus(bus, trip, platform(trip, now, boarding).opening);
    bus.ride = cast.ride();
    bus.key = busName(trip);
    // Out in the town it goes by its key.
    bus.id = trip.x < JOIN ? undefined : busIds[trip.direction];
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

// The S-train and its station, for as long as the planner lasts.
const railways = new WeakMap<StreetPhysics, Railway>();
export function railwayOf(planner: StreetPhysics, seed = 0) {
  let railway = railways.get(planner);
  if (!railway) railways.set(planner, (railway = new Railway(seed)));
  return railway;
}
// Whoever goes in at the door of the station comes down to the platform, and whoever has come
// up from a train walks out into the town. While as many are out there as there may be, the
// next ones stay in the hall, where nobody sees them.
function changeOver({ folk }: People, railway: Railway) {
  folk.gone ??= (who) => void railway.enterStation(who);
  const { out } = railway.station;
  if (out.length && folk.bring('station', out[0])) railway.leaveStation();
}
// Once the camera of a frame is chosen: where the one on screen is, and where the next one
// will be. Whoever neither of them sees needs less work in the next frame, if it is known
// which way they look. Whoever is at the station when it cuts to there still joins this one.
type Place = { x: number; z: number } & Partial<View>;
const looks = (place: Place): place is View => place.c !== undefined;
export function watched(planner: StreetPhysics, actors: Actor[], night: boolean, now: Place, next: Place) {
  if (looks(now) && looks(next)) planner.look(now, next);
  if (!railwayOf(planner).look(now.x, now.z, next.x, next.z)) return;
  station({ place: () => (actors.push(createActor()), actors[actors.length - 1]) }, railwayOf(planner), night);
}

// The list belongs to the planner, and so do the actors in it. They are good for
// this frame and the next. Without a planner everything is new.
export function traffic(seconds: number, trips: Bus[], night = false, seed = 0, now = seconds * 1000, planner?: StreetPhysics, wet = false) {
  const cast = planner ? planner.stage() : new Cast();
  const events = planner?.events;
  planner?.begin(seconds);
  events?.update(seconds, seed, planner!.road);
  if (events) eventProps(cast, events);
  const t = seconds + SIGNAL_OFFSET, cold = !!planner?.fleet.begin(t, seed);
  // First where the buses really are, since people go by that.
  planner?.fleet.schedule(trips, seconds, now);
  const people = peopleOf(planner, seed);
  people.step(seconds, trips, now, planner, night, wet);
  pizzaDoors(cast, people.opening('pizza'));
  townDoors(cast, people);
  passing(cast, t, seed, trips, cold, planner);
  lights(cast, t, events);
  townLights(cast, t);
  residents(cast, seconds, night);
  busActors(cast, trips, now, planner);
  crowd(cast, people);
  if (planner) {
    const railway = railwayOf(planner, seed);
    railway.step(seconds, now, wet);
    changeOver(people, railway);
    trains(cast, railway, seconds, night);
  }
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
    // Whoever it was on has just left. It stays where it is for this one frame.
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
  for (let i = 0, n = 0; i < actors.length; i++) {
    const a = actors[i], o = a.kind && a.key ? physics.at(n++) : undefined;
    // What lies about is as high as the ground wherever it has been pushed.
    if (a.kind === 'crate') a.y = 0;
    else if (!a.stands) continue;
    a.stands = undefined;
    // Whatever somebody has out, or is made fast to a car, is as high as its owner. Whoever
    // sits out this frame (lib/street/physics/watch.ts) is as high as on the last one.
    const on = a.parentKey ? bodyOf(bodies, a.parentKey) ?? a : a;
    const floor = o?.rests ? o.floor : footing(ground, on.x, on.z, on.angle);
    if (o) o.floor = floor;
    a.y += floor;
  }
  const blink = Math.floor(seconds * 3) % 2;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.kind === 'wall') continue;
    if (a.broken) a.mesh = stump;
    if (a.kind === 'parked' && a.shock) a.y = footing(ground, a.x, a.z, a.angle);
    if (a.lift) a.y += a.lift;
    if (i >= moving.length && a.mesh.length) cast.add(a);
    // Nobody sees which leg they have in front, nor whether their lights blink.
    if (i < moving.length && !physics.at(i)!.watched) continue;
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
