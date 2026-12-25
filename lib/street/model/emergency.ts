// Whoever is at work in the road: police officers, medics, mechanics, and people with a
// breakdown. What they decide is in lib/street/services.ts; responders() turns that into
// actors, every frame. Their vehicles are in the traffic already, and what those show and
// carry is ./rescue.ts.

import type { Services } from '@/lib/street/services';
import { DOES, seated, stoop, type Hand } from '@/lib/street/services/crew';
import { castOf, type Body, type Cast, type Driver } from '@/lib/street/physics';
import type { Mesh } from '@/lib/street/render';
import { CREW } from '@/lib/street/who';
import type { Actor } from './actor';
import { mechanics, medics, motorists, officers } from './crews';
import { beacon, carried, winch } from './rescue';
import { isTruck } from './trucks';
import { asCar, doorPanel } from './vehicles';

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
