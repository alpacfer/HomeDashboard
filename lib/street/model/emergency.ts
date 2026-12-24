// Who comes when something has gone wrong: police, ambulance, recovery truck,
// mechanics and medics on foot, and the lift that takes away what is left. What
// they decide is lib/street/services.ts; responders() turns that into actors,
// every frame.

import { RISE } from '@/lib/street/events';
import type { Services } from '@/lib/street/services';
import { castOf, type Body, type Cast } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import type { Pose } from '@/lib/street/traffic';
import { steer } from '@/lib/street/chassis';
import { DOES, seated, stoop, type Hand } from '@/lib/street/services/crew';
import { LIFT } from '@/lib/street/people';
import { CREW } from '@/lib/street/who';
import type { Mesh } from '@/lib/street/render';
import { PI, metal, dark } from './materials';
import { model } from './shapes';
import type { Actor } from './actor';
import { Parts } from './parts';
import { jump, crate } from './furniture';
import { mechanics, medics, otherMechanics } from './crews';
import { wheels } from './cars';
import { ambulanceBody, recoveryTruck } from './trucks';
import { motorwayCars, distantCars, doorPanel, asCar } from './vehicles';

const hub: Pose = { x: 0, z: 0, angle: 0 };
const ambulanceWheels = wheels.get(0.44)!;
const assembleAmbulance: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle } = this, ride = this.ride!;
  const parts = (this.parts ??= new Parts()).clear();
  const body = parts.add(near ? ambulanceBody : motorwayCars[17]);
  body.x = x;
  body.z = z;
  body.y = ground(x, z);
  body.angle = angle;
  if (!near) return parts.close();
  for (let corner = 0; corner < 4; corner++) {
    const axle = corner < 2 ? -1.92 : 2.23, side = corner & 1 ? 1 : -1;
    localPose(this, axle, side * 0.98, (side < 0 ? PI : 0) + (axle > 0 ? steer(ride, 4.15, side * 0.98) : 0), hub);
    const y = ground(hub.x, hub.z) + 0.44;
    for (let i = 0; i < 2; i++) {
      const part = parts.add(i ? ambulanceWheels.spokes : ambulanceWheels.tyre);
      part.x = hub.x;
      part.z = hub.z;
      part.y = y;
      part.angle = hub.angle;
      if (i) part.spin = -side * ride.distance / 0.44;
    }
  }
  return parts.close();
};

// Blue for police and ambulance, amber for recovery, each lit on either side.
const beacons = [0x139a8ff, 0x1ffaa22].map(colour =>
  [-1, 1].map(side => model(m => {
    m.box(-0.15, 0, -0.74, 0.3, 0.1, 1.48, dark);
    m.box(-0.14, 0.1, -0.71, 0.28, 0.16, 1.42, 0x224e96);
    m.box(-0.17, 0.09, side * 0.48 - 0.26, 0.34, 0.21, 0.52, colour);
  })));
// Cached rotor phases. Four slings stay attached to the load on ascent.
const lifters = [0.38, 0.96].map(span => Array.from({ length: 4 }, (_, phase) => model(m => {
  m.box(-0.74, 3.75, -0.5, 1.48, 0.47, 1, 0xff9b1d);
  m.box(-0.47, 3.57, -0.34, 0.94, 0.2, 0.68, metal);
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const x = 1.46*i, z = 1.37*j;
    m.at(0,0,0,Math.atan2(z,x)).box(0,3.98,-0.09,2,0.12,0.18,dark);
    m.box(x-0.18,4,z-0.18,0.36,0.29,0.36,0xffbc28);
    m.at(x,4.3,z,phase*PI/4).box(-1.06,0,-0.07,2.12,0.05,0.14,dark);
    m.wire([i*0.52,3.8,j*0.42],[i*span,0.44,j*span],metal);
  }
})));

// Loose cargo, the ramp folding away, workers carrying a crate, and the lifts.
function pickups(services: Services, cast: Cast, seconds: number) {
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
  if (services.cleanup.size) for (const { load, worker, carried } of services.cleanup.values()) {
    if (!worker || carried === undefined) cast.add(load as Actor);
    else {
      const box = cast.place();
      box.mesh = crate;
      box.parentKey = worker.body.key;
      localPose(worker.body, 0.62, 0, 0, box);
      box.y = 0.105 + Math.min(1, (seconds - carried) / LIFT) * 0.64;
    }
  }
  if (services.pickups.size) for (const { load, altitude, approach, loaded } of services.pickups.values()) {
    const small = load.key.startsWith('cargo:');
    const y = 0.105 + altitude;
    stand(cast, load, lifters[small ? 0 : 1][Math.floor(seconds * 19) & 3], y + approach);
    if (altitude === 0) {
      if (small) cast.add(load as Actor);
      continue;
    }
    stand(cast, load, small ? crate : load.service === 'tow' ? recoveryTruck :
      load.service === 'ambulance' ? motorwayCars[17] : distantCars[load.paint!], y);
    if (loaded !== undefined) localPose(load, -0.95, 0, 0, stand(cast, load, distantCars[loaded], y + 0.83));
  }
}

function stand(cast: Cast, at: Pose, mesh: Mesh, y: number) {
  const a = cast.place();
  a.mesh = mesh;
  a.x = at.x;
  a.z = at.z;
  a.angle = at.angle;
  a.y = y;
  return a;
}
// Somebody who came along with a vehicle, unless they sit in it. They only move their
// feet when they get somewhere.
function hand(cast: Cast, h: Hand, meshes: readonly Mesh[], seconds: number) {
  if (seated(h)) return;
  const { walked } = h.body, { does } = h, walk = does === DOES.push ? CREW.push : CREW.walk;
  crew(cast, h.body, meshes[
    does === DOES.work ? CREW.work + (Math.floor(seconds * 1.7) & 1)
      : walked !== undefined ? walk + (Math.floor(walked * 5.6) & 7)
        // Both feet are on the ground halfway through a stride.
        : walk === CREW.walk ? CREW.stand : walk + 2]);
  h.body.y! -= stoop(h);
}
const outfits = [mechanics, otherMechanics];

// Whatever belongs to the services and lasts for as long as the job does.
function crew(cast: Cast, body: Body, mesh: Mesh) {
  const a = body as Actor & Body;
  a.mesh = mesh;
  a.y = 0.105;
  cast.add(a);
}

// Cars that have broken down or are being helped replace their scheduled selves.
const present = new Set<string>();
function brokenDown({ incidents, retired }: Services, seconds: number, cast: Cast) {
  if (retired.size) {
    present.clear();
    for (let i = 0; i < cast.size; i++) {
      const { key } = cast.list[i];
      if (key && retired.has(key)) present.add(key);
    }
    if (present.size < retired.size) for (const key of retired) if (!present.has(key)) retired.delete(key);
  }
  cast.dismiss((a) => {
    const key = a.parentKey ?? a.ownerOf ?? a.key;
    return !!key && (incidents.has(key) || retired.has(key));
  });
  for (const { car, mechanic } of incidents.values()) {
    // Keep using the original paint, suspension and tyre geometry.
    const actor = car as Actor & Body;
    const open = !!mechanic && mechanic.door > 0 && mechanic.by < 0;
    if (!actor.assemble || actor.open !== open) asCar(actor, open);
    crew(cast, car, actor.mesh);
    if (open) {
      const panel = cast.place();
      doorPanel(panel, car, car.paint!, mechanic.door * 0.95);
      panel.parentKey = car.key;
    }
    if (mechanic) hand(cast, mechanic, outfits[mechanic.who], seconds);
  }
}

// Something on a unit of the services, `x` along it.
function mount(cast: Cast, unit: Body, mesh: Mesh, x: number, y: number) {
  const a = cast.place();
  a.mesh = mesh;
  a.x = unit.x + x * Math.cos(unit.angle);
  a.z = unit.z + x * Math.sin(unit.angle);
  a.y = y + 0.105;
  a.angle = unit.angle;
  a.parentKey = unit.key;
}
function dispatched(services: Services, seconds: number, cast: Cast) {
  for (const call of services.calls.values()) {
    const { unit, role, wreck } = call;
    if (wreck?.cable) {
      stand(cast, wreck, model(m => m.wire([0, 0.62, 0], [unit.x - wreck.x, 0.75, unit.z - wreck.z], dark)), 0.105).angle = 0;
    }
    const police = role === 'police', tow = role === 'tow';
    if (role === 'ambulance') (unit as Actor).assemble = assembleAmbulance;
    crew(cast, unit, police ? distantCars[14] : tow ? recoveryTruck : motorwayCars[17]);
    mount(cast, unit, beacons[Number(tow)][Math.floor(seconds * 5) & 1], police ? 0 : tow ? 1.94 : 1.73,
      police ? 1.49 : tow ? 2.29 : 2.58);
    if (call.loaded !== undefined) mount(cast, unit, distantCars[call.loaded], -0.95, 0.83);
    if (call.medic) hand(cast, call.medic, medics, seconds);
  }
}

// Bind each dispatch record to its actual solver body so the next decision
// sees where the unit ended up, even after an impact or a blocked merge.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  services.reconcile(actors);
  const cast = castOf(actors);
  pickups(services, cast, seconds);
  if (services.incidents.size || services.retired.size) brokenDown(services, seconds, cast);
  dispatched(services, seconds, cast);
}
