// Who comes when something has gone wrong: police, ambulance, recovery truck,
// mechanics and medics on foot, and the lift that takes away what is left. What
// they decide is lib/street/services.ts; responders() turns that into actors,
// every frame.

import { RISE } from '@/lib/street/events';
import type { Services } from '@/lib/street/services';
import type { Body } from '@/lib/street/physics';
import { localPose } from '@/lib/street/platform';
import { steer } from '@/lib/street/chassis';
import type { Instance, Mesh } from '@/lib/street/render';
import { PI, white, metal, dark } from './materials';
import { model } from './shapes';
import type { Actor } from './actor';
import { jump, crate } from './furniture';
import { pedestrian } from './people';
import { wheels } from './cars';
import { ambulanceBody, recoveryTruck } from './trucks';
import { motorwayCars, distantCars, vehicle } from './vehicles';

const assembleAmbulance: NonNullable<Actor['assemble']> = function (this: Actor, ground, near) {
  const { x, z, angle, ride } = this;
  const y = ground(x,z);
  if (!near) return [{ x, y, z, angle, mesh: motorwayCars[17] }];
  const rim = wheels.get(0.44)!;
  const parts: Instance[] = [{ x, y, z, angle, mesh: ambulanceBody }];
  for (const axle of [-1.92, 2.23]) for (const side of [-1, 1]) {
    const hub = localPose(this, axle, side * 0.98, (side < 0 ? PI : 0) +
      (axle > 0 ? steer(ride!, 4.15, side * 0.98) : 0));
    const height = ground(hub.x, hub.z) + 0.44;
    parts.push({ ...hub, y: height, mesh: rim.tyre },
      { ...hub, y: height, mesh: rim.spokes, spin: -side * ride!.distance / 0.44 });
  }
  return parts;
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
function pickups(services: Services, actors: Actor[], seconds: number) {
  // Save the final physical pose of loose cargo, including displacement
  // from impacts. A closed event window requests collection.
  const props = services.props;
  for (const actor of actors) {
    if (actor.kind === 'crate' || actor.key === 'ramp') props.set(actor.key!, actor as Actor & Body);
  }
  for (const [key, prop] of props) {
    if (actors.includes(prop as Actor)) continue;
    services.clearProp(prop, seconds);
    props.delete(key);
  }
  if (services.ramp) {
    const { load, since } = services.ramp;
    const y = 0.11 - (seconds - since) * 1.5;
    if (y < -RISE || props.has('ramp')) services.ramp = undefined;
    else actors.push({ ...load, mesh: jump, y });
  }
  for (const { load, worker, carried } of services.cleanup.values()) {
    const step = Math.floor(seconds * 8) % 8;
    actors.push(Object.assign(worker, { mesh: mechanics[carried === undefined ? step : step + 9], y: 0.105 }));
    if (carried === undefined) actors.push(load as Actor);
    else {
      const lift = Math.min(1, (seconds - carried) / 0.6);
      actors.push({ mesh: crate, parentKey: worker.key, ...localPose(worker, 0.8, 0), y: 0.105 + lift * 0.64 });
    }
  }
  for (const { load, altitude, approach, loaded } of services.pickups.values()) {
    const { x, z, angle, key, service } = load;
    const small = key.startsWith('cargo:');
    const y = 0.105 + altitude;
    const rotor = lifters[small ? 0 : 1][Math.floor(seconds * 19) & 3];
    actors.push({ mesh: rotor, x, z, angle, y: y + approach });
    if (altitude === 0) {
      if (small) actors.push(load as Actor);
      continue;
    }
    const mesh = small ? crate : service === 'tow' ? recoveryTruck :
      service === 'ambulance' ? motorwayCars[17] : distantCars[load.paint!];
    actors.push({ x, y, z, angle, mesh });
    if (loaded !== undefined) actors.push({ ...localPose(load, -0.95, 0), y: y + 0.83, mesh: distantCars[loaded] });
  }
}

// Cars that have broken down or are being helped replace their scheduled selves.
function brokenDown({ incidents, retired }: Services, seconds: number, actors: Actor[]) {
  for (const key of retired) if (!actors.some(a => a.key === key)) retired.delete(key);
  for (let i = actors.length - 1; i >= 0; i--) {
    const a = actors[i], key = a.parentKey ?? a.ownerOf ?? a.key;
    if (key && (incidents.has(key) || retired.has(key))) actors.splice(i, 1);
  }
  for (const { car, mechanic, work } of incidents.values()) {
    // Keep using the original paint, suspension and tyre geometry.
    const actor = car as Actor & Body;
    if (!actor.assemble) {
      const model = vehicle({ ...car, paint: car.paint! });
      actor.mesh = model.mesh;
      actor.assemble = model.assemble;
    }
    actor.y = 0.105;
    actors.push(actor);
    if (mechanic) {
      const step = work && car.disabled ? 8 : (car.pushed ? 9 : 0) + Math.floor(seconds * 8) % 8;
      actors.push(Object.assign(mechanic, { mesh: mechanics[step], y: 0.105 }));
    }
  }
}

function dispatched(services: Services, seconds: number, actors: Actor[]) {
  for (const call of services.calls.values()) {
    const { unit, role, wreck } = call;
    if (wreck?.cable) {
      const cable = model(m => m.wire([0, 0.62, 0], [unit.x - wreck.x, 0.75, unit.z - wreck.z], dark));
      actors.push({ mesh: cable, x: wreck.x, y: 0.105, z: wreck.z, angle: 0 });
    }
    const police = role === 'police', tow = role === 'tow';
    const mesh = police ? distantCars[14] : tow ? recoveryTruck : motorwayCars[17];
    const actor = Object.assign(unit, { mesh, y: 0.105 });
    if (role === 'ambulance') Object.assign(actor, { assemble: assembleAmbulance });
    actors.push(actor);
    const c = Math.cos(unit.angle), s = Math.sin(unit.angle);
    const place = (part: Mesh, x: number, y: number, z: number) => actors.push({
      mesh: part, x: unit.x + x*c - z*s, z: unit.z + x*s + z*c,
      angle: unit.angle, y: y + 0.105, parentKey: unit.key,
    });
    place(beacons[Number(tow)][Math.floor(seconds * 5) & 1], police ? 0 : tow ? 1.94 : 1.73,
      police ? 1.49 : tow ? 2.29 : 2.58, 0);
    if (call.loaded !== undefined) place(distantCars[call.loaded], -0.95, 0.83, 0);
    if (call.medic && call.phase === 'attend') {
      const walking = call.returning || call.work === 0;
      actors.push(Object.assign(call.medic, { mesh: medics[walking ? Math.floor(seconds * 8) % 8 : 8], y: 0.105 }));
    }
  }
}

// Bind each dispatch record to its actual solver body so the next decision
// sees where the unit ended up, even after an impact or a blocked merge.
export function responders(services: Services, seconds: number, actors: Actor[]) {
  services.reconcile(actors);
  pickups(services, actors, seconds);
  if (services.incidents.size || services.retired.size) brokenDown(services, seconds, actors);
  dispatched(services, seconds, actors);
}
