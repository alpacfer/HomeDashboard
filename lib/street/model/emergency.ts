// Whoever is at work in the road: police officers, medics, mechanics, and people with a
// breakdown. What they decide is in lib/street/services.ts; responders() turns that into
// actors, every frame, and draws what has fallen off a lorry. Their vehicles are in the
// traffic already, and what those show and carry is ./rescue.ts.

import { lifted } from '@/lib/street/people';
import type { Services } from '@/lib/street/services';
import { DOES, seated, stoop, type Hand } from '@/lib/street/services/crew';
import { castOf, type Body, type Cast, type Driver } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import type { Mesh } from '@/lib/street/render';
import { CREW } from '@/lib/street/who';
import type { Actor } from './actor';
import { mechanics, medics, motorists, officers } from './crews';
import { crate } from './furniture';
import { beacon, carried, winch } from './rescue';
import { isTruck } from './trucks';
import { asCar, doorPanel } from './vehicles';

// How far ahead of whoever carries a crate it is, and how high.
const HELD = { ahead: 0.62, up: 0.48 };
const quarter = Math.PI / 2;

// Loose cargo, and whoever carries a crate.
function loose(services: Services, cast: Cast, seconds: number) {
  // Save the final physical pose of loose cargo, including displacement
  // from impacts. A closed event window requests collection.
  const { props } = services, { list } = cast;
  for (let i = 0; i < list.length; i++) {
    const actor = list[i];
    if (actor.kind === 'crate') props.set(actor.key!, actor as Actor & Body);
  }
  if (props.size) for (const [key, prop] of props) {
    if (list.includes(prop as Actor)) continue;
    // It is the actor of the last frame, and from here on it stays where it lies.
    (prop as Actor).kept = true;
    services.clearProp(prop, seconds);
    props.delete(key);
  }
  if (services.cleanup.size) for (const { load, worker, carried: since } of services.cleanup.values()) {
    if (!worker || since === undefined) cast.add(load as Actor);
    else {
      const box = cast.place();
      box.mesh = crate;
      box.parentKey = worker.body.key;
      localPose(worker.body, HELD.ahead, 0, 0, box);
      const u = lifted(seconds - since), left = 1 - u;
      box.y = u * HELD.up;
      box.stands = true;
      if (left) {
        // From where it lay, turned by as little as brings one of its sides to them.
        const askew = load.angle - box.angle;
        box.x += (load.x - box.x) * left;
        box.z += (load.z - box.z) * left;
        box.angle += (askew - Math.round(askew / quarter) * quarter) * left;
      }
    }
  }
}

// The car of a driver, as it stands in this frame.
function carOf(cast: Cast, driver: Driver | undefined) {
  if (!driver) return undefined;
  for (let i = 0; i < cast.size; i++) if (cast.list[i].driver === driver) return cast.list[i] as Actor & Body;
}

// Somebody who came along with a vehicle, unless they sit in it, and the door they have
// open. They only move their feet when they get somewhere.
function hand(cast: Cast, h: Hand, figures: readonly (readonly Mesh[])[], car: (Actor & Body) | undefined, seconds: number) {
  // The door of a truck is part of its cab, and so is the one on the other side.
  if (car && h.door > 0 && h.by < 0 && h.body.ownerOf === car.key && !isTruck(car.paint!)) {
    asCar(car, true);
    const panel = cast.place();
    doorPanel(panel, car, car.paint!, h.door * 0.95);
    panel.parentKey = car.key;
  }
  if (seated(h)) return;
  const { walked } = h.body, a = h.body as Actor & Body;
  a.mesh = figures[h.who % figures.length][
    h.does === DOES.work ? CREW.work + (Math.floor(seconds * 1.7) & 1)
      : walked !== undefined ? CREW.walk + (Math.floor(walked * 5.6) & 7) : CREW.stand];
  a.y = -stoop(h);
  a.stands = true;
  cast.add(a);
}
const wear = { ambulance: medics, police: officers, tow: mechanics };

// Everybody who is out in the road to help, added to those who are there anyway.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  const cast = castOf(actors);
  loose(services, cast, seconds);
  if (services.jobs.size) for (const job of services.jobs.values()) if (job.hand) hand(cast, job.hand, motorists, carOf(cast, job.car), seconds);
  if (services.calls.size) for (const call of services.calls.values()) {
    const { role, target, phase, loaded, up, from } = call, unit = carOf(cast, call.unit);
    if (call.crew) hand(cast, call.crew, wear[role], unit, seconds);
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
