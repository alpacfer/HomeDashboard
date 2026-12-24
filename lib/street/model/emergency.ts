// Who comes when something has gone wrong: police, ambulance, recovery truck,
// mechanics and medics on foot, and the lift that takes away what is left. What
// they decide is lib/street/services.ts; responders() turns that into actors,
// every frame.

import { RISE } from '@/lib/street/events';
import type { Services } from '@/lib/street/services';
import { castOf, type Body, type Cast } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import type { Pose } from '@/lib/street/traffic';
import { AMBULANCE, POLICE, makes, steer } from '@/lib/street/chassis';
import type { Mesh } from '@/lib/street/render';
import { PI, white, metal, dark } from './materials';
import { model } from './shapes';
import type { Actor } from './actor';
import { Parts } from './parts';
import { jump, crate } from './furniture';
import { pedestrian } from './people';
import { ambulanceBody, recoveryTruck } from './trucks';
import { rims } from './cars';
import { motorwayCars, distantCars, asCar } from './vehicles';

const hub: Pose = { x: 0, z: 0, angle: 0 };
const ambulanceWheels = rims(AMBULANCE);
const assembleAmbulance: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle } = this, ride = this.ride!;
  const parts = (this.parts ??= new Parts()).clear();
  const body = parts.add(near ? ambulanceBody : motorwayCars[AMBULANCE]);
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
const medics = Array.from({ length: 9 }, (_, step) => model(m => {
  pedestrian(m, step, 2, false);
  m.box(-0.16, 0.86, -0.22, 0.32, 0.46, 0.44, 0xddee48);
  m.box(-0.17, 1, -0.23, 0.34, 0.08, 0.46, white);
}));
// 0 to 7 walk with a toolbox, 8 stands, 9 to 16 push.
const mechanics = Array.from({ length: 17 }, (_, step) => model(m => {
  const pushing = step >= 9;
  pedestrian(m, pushing ? step - 9 : step, 4, false, false, pushing);
  m.box(-0.17, 0.85, -0.23, 0.34, 0.49, 0.46, 0xed7729);
  m.box(-0.18, 0.99, -0.24, 0.36, 0.08, 0.48, white);
  if (pushing) return;
  m.box(-0.18, 0.48, 0.26, 0.36, 0.24, 0.16, 0xb33526);
  m.box(-0.09, 0.72, 0.31, 0.18, 0.06, 0.05, dark);
}));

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
    const step = Math.floor(seconds * 8) % 8;
    crew(cast, worker, mechanics[carried === undefined ? step : step + 9]);
    if (carried === undefined) cast.add(load as Actor);
    else {
      const lift = Math.min(1, (seconds - carried) / 0.6);
      const box = cast.place();
      box.mesh = crate;
      box.parentKey = worker.key;
      localPose(worker, 0.8, 0, 0, box);
      box.y = 0.105 + lift * 0.64;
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
      load.service === 'ambulance' ? motorwayCars[AMBULANCE] : distantCars[load.paint!], y);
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
// Somebody of a crew, who lasts for as long as the job does.
function crew(cast: Cast, body: Body, mesh: Mesh) {
  const a = body as Actor & Body;
  a.mesh = mesh;
  a.y = 0.105;
  cast.add(a);
}

// Cars that have broken down or are being helped replace their scheduled selves.
const present = new Set<string>();
function brokenDown({ incidents, retired, homeward }: Services, seconds: number, cast: Cast) {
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
  for (const { worker } of homeward.values()) crew(cast, worker, mechanics[Math.floor(seconds * 8) % 8]);
  for (const { car, mechanic, work } of incidents.values()) {
    // Keep using the original paint, suspension and tyre geometry.
    const actor = car as Actor & Body;
    if (!actor.assemble) asCar(actor);
    crew(cast, car, actor.mesh);
    if (mechanic) {
      const step = work && car.disabled ? 8 : (car.pushed ? 9 : 0) + Math.floor(seconds * 8) % 8;
      crew(cast, mechanic, mechanics[step]);
    }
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
    if (police) {
      // They drive a car like any other, with wheels that turn and lamps that brake.
      // How big it is on the road stays as whoever sent it out has said.
      const { length, width } = unit;
      asCar(unit as Actor);
      unit.length = length;
      unit.width = width;
    }
    crew(cast, unit, police ? (unit as Actor).mesh : tow ? recoveryTruck : motorwayCars[AMBULANCE]);
    mount(cast, unit, beacons[Number(tow)][Math.floor(seconds * 5) & 1], police ? -0.15 : tow ? 1.94 : 1.73,
      police ? makes[POLICE].height : tow ? 2.29 : 2.58);
    if (call.loaded !== undefined) mount(cast, unit, distantCars[call.loaded], -0.95, 0.83);
    if (call.medic && call.phase === 'attend') {
      const walking = call.returning || call.work === 0;
      crew(cast, call.medic, medics[walking ? Math.floor(seconds * 8) % 8 : 8]);
    }
  }
}

// Bind each dispatch record to its actual solver body so the next decision
// sees where the unit ended up, even after an impact or a blocked merge.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  services.reconcile(actors);
  const cast = castOf(actors);
  pickups(services, cast, seconds);
  if (services.incidents.size || services.retired.size || services.homeward.size) brokenDown(services, seconds, cast);
  dispatched(services, seconds, cast);
}
