// Whoever is at work in the road: police officers, medics, mechanics, people with a
// breakdown, and those who carry crates away. What they decide is in
// lib/street/services.ts; responders() turns that into actors, every frame. Their
// vehicles are in the traffic already, and what those show and carry is ./rescue.ts.

import { RISE } from '@/lib/street/events';
import type { Services } from '@/lib/street/services';
import type { Job } from '@/lib/street/services/jobs';
import { castOf, type Body, type Cast, type Driver } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import type { Mesh } from '@/lib/street/render';
import { white, dark } from './materials';
import { model } from './shapes';
import type { Actor } from './actor';
import { jump, crate } from './furniture';
import { pedestrian } from './people';
import { beacon, carried, winch } from './rescue';
import { asCar } from './vehicles';

// 0 to 7 walk and 8 stands.
const crewOf = (outfit: number, vest: number, stripe: number, cap?: number) => Array.from({ length: 9 }, (_, step) => model(m => {
  pedestrian(m, step, outfit, false);
  m.box(-0.16, 0.86, -0.22, 0.32, 0.46, 0.44, vest);
  m.box(-0.17, 1, -0.23, 0.34, 0.08, 0.46, stripe);
  if (cap === undefined) return;
  m.box(-0.13, 1.66, -0.13, 0.26, 0.08, 0.26, cap);
  m.box(0.08, 1.64, -0.11, 0.12, 0.04, 0.22, dark);
}));
const medics = crewOf(2, 0xddee48, white);
const officers = crewOf(4, 0xddee48, 0x224e96, 0x1f2c4a);
// The vest that everybody has in the car, over whatever they wear.
const drivers = [1, 3, 5, 6].map((outfit) => crewOf(outfit, 0xf0df3a, white));
// 0 to 7 walk with a toolbox, 8 stands, 9 to 16 push or carry.
const mechanics = Array.from({ length: 17 }, (_, step) => model(m => {
  const pushing = step >= 9;
  pedestrian(m, pushing ? step - 9 : step, 4, false, false, pushing);
  m.box(-0.17, 0.85, -0.23, 0.34, 0.49, 0.46, 0xed7729);
  m.box(-0.18, 0.99, -0.24, 0.36, 0.08, 0.48, white);
  if (pushing) return;
  m.box(-0.18, 0.48, 0.26, 0.36, 0.24, 0.16, 0xb33526);
  m.box(-0.09, 0.72, 0.31, 0.18, 0.06, 0.05, dark);
}));

// Somebody of a crew, who lasts for as long as the job does. They walk when they get
// somewhere, and not because they mean to.
const paces = new WeakMap<Body, { x: number; z: number; walked: number; moves: number }>();
function crew(cast: Cast, body: Body, figure: Mesh[]) {
  let pace = paces.get(body);
  if (!pace) paces.set(body, (pace = { x: body.x, z: body.z, walked: 0, moves: 0 }));
  const step = Math.hypot(body.x - pace.x, body.z - pace.z);
  pace.walked += step;
  pace.moves = 0.7 * pace.moves + step;
  pace.x = body.x;
  pace.z = body.z;
  const a = body as Actor & Body;
  a.mesh = figure[pace.moves > 0.02 ? Math.floor(pace.walked * 5.2) & 7 : 8];
  a.y = 0.105;
  cast.add(a);
}

// Loose cargo, the ramp folding away, and workers carrying a crate.
function loose(services: Services, cast: Cast, seconds: number) {
  // Save the final physical pose of loose cargo, including displacement
  // from impacts. A closed event window requests collection.
  const { props } = services, { list } = cast;
  for (let i = 0; i < list.length; i++) {
    const actor = list[i];
    if (actor.kind === 'crate' || actor.key === 'ramp') props.set(actor.key!, actor as Actor & Body);
  }
  if (props.size) for (const [key, prop] of props) {
    if (list.includes(prop as Actor)) continue;
    // It is the actor of the last frame, and from here on it is the crew's.
    (prop as Actor).kept = true;
    services.clearProp(prop, seconds);
    props.delete(key);
  }
  if (services.ramp) {
    const { load, since } = services.ramp;
    const y = 0.11 - (seconds - since) * 1.5;
    if (y < -RISE || props.has('ramp')) services.ramp = undefined;
    else {
      const ramp = cast.place();
      ramp.mesh = jump;
      ramp.key = load.key;
      ramp.x = load.x;
      ramp.z = load.z;
      ramp.angle = load.angle;
      ramp.y = y;
    }
  }
  if (services.cleanup.size) for (const { load, worker, carried: since } of services.cleanup.values()) {
    const a = worker as Actor & Body;
    a.mesh = mechanics[(Math.floor(seconds * 8) & 7) + (since === undefined ? 0 : 9)];
    a.y = 0.105;
    cast.add(a);
    if (since === undefined) cast.add(load as Actor);
    else {
      const box = cast.place();
      box.mesh = crate;
      box.parentKey = worker.key;
      localPose(worker, 0.8, 0, 0, box);
      box.y = 0.105 + Math.min(1, (seconds - since) / 0.6) * 0.64;
    }
  }
}

// The car of a driver, as it stands in this frame.
function carOf(cast: Cast, driver: Driver | undefined) {
  if (!driver) return undefined;
  for (let i = 0; i < cast.size; i++) if (cast.list[i].driver === driver) return cast.list[i] as Actor & Body;
}
const wardrobe = ({ car }: Job) => drivers[(car.paint * 7 + car.key.length) % drivers.length];

// Everybody who is out in the road to help, added to those who are there anyway.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  const cast = castOf(actors);
  loose(services, cast, seconds);
  if (services.homeward.size) for (const { worker } of services.homeward.values()) crew(cast, worker, worker.key.startsWith('hand') ? drivers[0] : medics);
  if (services.jobs.size) for (const job of services.jobs.values()) if (job.hand) crew(cast, job.hand, wardrobe(job));
  if (services.calls.size) for (const call of services.calls.values()) {
    const { role, target, phase, loaded, up, from } = call, unit = carOf(cast, call.unit);
    if (call.crew) crew(cast, call.crew, role === 'ambulance' ? medics : role === 'police' ? officers : mechanics);
    if (!unit) continue;
    if (phase !== 'leave') beacon(cast, unit, seconds);
    if (loaded !== undefined) {
      // The arms of a crane are with the car, and not on the truck.
      asCar(unit, true);
      // From where it stood, to the foot of the bed and up on it.
      const car = carried(cast, unit, loaded, up), c = Math.cos(unit.angle), s = Math.sin(unit.angle);
      const rest = Math.max(0, 1 - 2.5 * up);
      if (rest) {
        const x = unit.x + from.x * c - from.z * s, z = unit.z + from.x * s + from.z * c;
        car.x += (x - car.x) * rest;
        car.z += (z - car.z) * rest;
        car.angle = unit.angle + from.angle * rest;
      }
    } else if (role === 'tow' && target?.cable) {
      const wreck = carOf(cast, target);
      if (wreck) winch(cast, unit, wreck);
    }
  }
}
