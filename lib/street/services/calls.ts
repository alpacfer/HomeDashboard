// What a unit does from the moment somebody has sent for it until it is on its way home.
// It drives like everybody else, and what is decided here is only where it wants to stop
// and what its crew does there. Whether it gets there is up to the traffic. How the crew
// get out, about and in again is ./crew.ts.
import { besides, patientOf, type Scene } from '@/lib/street/people';
import type { Driver } from '@/lib/street/physics';
import { rejoin } from '@/lib/street/physics';
import { LANE, locate } from '@/lib/street/physics/cars/ways';
import { localPose } from '@/lib/street/platform';
import type { Pose } from '@/lib/street/traffic';
import { board } from './breakdowns';
import { DOES, afoot, createHand, seated, tend, vehicleOf, workplace, type Hand } from './crew';
import type { Call, Job } from './jobs';

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const names = { ambulance: 'medic:', police: 'officer:', tow: 'mechanic:' };
// Where somebody has to be next, for as long as it takes to read it.
const goalpost: Pose = { x: 0, z: 0, angle: 0 };

// Off home, the blue light out. A truck with a car on it does not take another job.
export function leave(call: Call) {
  const { unit } = call, duty = unit.duty!;
  call.phase = 'leave';
  unit.call = unit.home = undefined;
  duty.urgent = false;
  duty.pursuit = undefined;
  duty.busy = call.loaded !== undefined;
  // The rope comes along.
  if (call.role === 'tow' && call.target) call.target.cable = undefined;
  if (call.role === 'police' && call.target) call.target.chased = 0;
}
// Here, wherever that is, and out.
function arrive(call: Call, t: number) {
  const { unit, role } = call;
  call.phase = 'attend';
  call.arrived = t;
  unit.call = { at: unit.at, since: t, until: Infinity, stay: 0 };
  unit.duty!.urgent = false;
  call.crew = createHand(names[role] + unit.key, unit.key, unit.paint + unit.key.length);
}

// Where along the way the unit is to stand, for a place on it or beside it: the truck in
// front of the car it has come for, and an ambulance behind whoever lies there. Returns
// whether its way still leads there: in the wrong lane at a junction it may not.
const ASIDE = 14;
function aim(call: Call) {
  const { unit, target } = call, { way } = unit, tow = call.role === 'tow';
  if (tow && target?.state) {
    call.x = target.state.x;
    call.z = target.state.z;
  }
  const { at, off } = locate(way, call.x, call.z, call.near);
  if (!Number.isFinite(off)) return true;
  if (Math.abs(off) > ASIDE) return false;
  call.near = at;
  const i = Math.max(0, Math.min(way.count - 1, Math.round(at / way.step)));
  const lane = off < -LANE / 2 && way.left[i] > 1 ? -LANE : off > LANE / 2 && way.right[i] > 1 ? LANE : 0;
  // A truck goes by in the other lane, if there is one, and pulls in after that.
  const by = tow && unit.at - unit.tail < at + target!.make.length / 2 + 1;
  unit.home = !by ? lane : lane ? 0 : way.left[i] > 1 ? -LANE : way.right[i] > 1 ? LANE : undefined;
  const stop = tow ? at + target!.make.length / 2 + 4 + unit.tail : at - 5.5 - unit.nose;
  if (unit.call) unit.call.at = stop;
  else unit.call = { at: stop, since: Infinity, until: Infinity, stay: 0 };
  return true;
}

// After somebody who did what one should not. Returns whether they have them.
function chase(call: Call, t: number) {
  const { unit } = call, target = call.target!, a = unit.state!, b = target.state;
  // Off the road and into a bay: they have got away with it.
  if (target.gone || !b || target.legs || t - call.since > 80) return leave(call);
  if (target.way !== unit.way) rejoin(unit, target.way, 0.9);
  const gap = apart(a, b), ahead = (b.x - a.x) * a.c + (b.z - a.z) * a.s;
  if ((ahead < -8 && gap < 60) || (target.way !== unit.way && t - call.since > 30 && gap > 60)) return leave(call);
  if (gap < 17 && Math.abs(target.speed) < 0.3 && Math.abs(unit.speed) < 0.3) arrive(call, t);
}

// Five times a second: whether the unit is there yet, or never will be.
export function respond(call: Call, job: Job | undefined, t: number) {
  const { unit, role } = call, { state } = unit;
  if (!state || unit.broken) return;
  if (role === 'police') return chase(call, t);
  // The car they were sent for has gone, or goes again.
  if (role === 'tow' && !job) return leave(call);
  if (!aim(call)) return leave(call);
  const gap = apart(state, call), stop = unit.call;
  if (stop && stop.since < Infinity) return arrive(call, t);
  // As near as they can get. The rest of it they walk.
  if (role === 'ambulance' && gap < 45 && unit.stood > 4) return arrive(call, t);
  if (role === 'tow' && gap < 20 && unit.stood > 9) return arrive(call, t);
  if (t - call.since > 240 || (stop && unit.at > stop.at + 5)) leave(call);
}

// Back to the vehicle and in, or to a place if there is one. Returns whether they are
// where they were to go.
function go(call: Call, crew: Hand, goal: Pose | undefined, scene: Scene, works = true) {
  const there = tend(crew, vehicleOf(call.unit), goal, scene);
  crew.does = goal && there && works ? DOES.work : DOES.nothing;
  if (!goal && there) call.crew = undefined;
  return there;
}

// Whoever was hit does not stay where they fell, and a driver has got out, or sits
// behind their door. Returns whether there is still somebody.
function find(call: Call, job: Job | undefined, scene: Scene) {
  let who: { x: number; z: number } | undefined;
  if (call.patient !== undefined) who = patientOf(call.patient, scene);
  else if (job?.hand && !job.leaving && job.car.state) {
    const car = vehicleOf(job.car);
    who = seated(job.hand) ? localPose(car, car.seat, -car.width / 2, 0, goalpost) : job.hand;
  }
  if (!who) return false;
  call.x = who.x;
  call.z = who.z;
  return true;
}

// A medic goes to somebody who was hit, sees to them and walks back. If they have gone
// in the meantime, a look round has to do.
function treat(call: Call, job: Job | undefined, crew: Hand, t: number, scene: Scene) {
  const { goal } = crew, found = find(call, job, scene);
  if (!call.returning && (seated(crew) || crew.tries > 1 || apart(goal, call) > 2.6)) {
    // Beside them, and not on top of whoever stands there already.
    if (!besides(call, seated(crew) ? call.unit.state! : crew, 0.85, scene, undefined, crew.body.key, goal, crew.tries > 1)) {
      goal.x = call.x;
      goal.z = call.z;
    }
    crew.tries = 0;
  }
  if (go(call, crew, call.returning ? undefined : goal, scene, found) && !call.returning) call.work += found ? scene.dt : 3 * scene.dt;
  if (call.work > 6 || t - call.arrived > 45) call.returning = true;
}

// An officer has a word with them at their window, or at the one on the other side.
function lecture(call: Call, crew: Hand, t: number, scene: Scene) {
  const target = call.target!;
  if (call.returning || !target.state) return void go(call, crew, undefined, scene);
  // They stay where they are until it is over, however much they are in a hurry.
  target.chased = 2.5;
  target.dazed = Math.max(target.dazed, 0.4);
  if (crew.tries > 1) {
    crew.tries = 0;
    crew.spot++;
  }
  const side = crew.spot & 1 ? 1 : -1, car = vehicleOf(target);
  localPose(car, car.seat, side * (car.width / 2 + 0.5), -side * Math.PI / 2, goalpost);
  if (go(call, crew, goalpost, scene)) call.work += scene.dt;
  if (call.work < 5 && t - call.arrived < 40 && !target.gone) return;
  call.returning = true;
  // It costs a thousand kroner, and that helps for a while.
  target.chased = target.dazed = 0;
  target.sinned = -Infinity;
  target.nerve *= 0.6;
  target.eager = Math.min(target.eager, 1);
}

// How far it is from the hook to the nose of the car, which has to be behind the truck.
// Less than 0 if the truck did not get past it.
function rope({ unit }: Call, car: Driver) {
  const a = unit.state!, b = car.state!, back = unit.make.length / 2;
  const x = a.x - back * a.c - b.x, z = a.z - back * a.s - b.z;
  if ((b.x - a.x) * a.c + (b.z - a.z) * a.s > -back - 0.5) return -1;
  return Math.hypot(x - (car.make.length / 2) * b.c, z - (car.make.length / 2) * b.s);
}
// The recovery: the rope goes on, the car comes along behind it and up on the bed.
function recover(call: Call, job: Job | undefined, crew: Hand, t: number, scene: Scene) {
  const { unit } = call, car = job?.car, { state } = unit, { dt } = scene;
  if (call.loaded !== undefined) {
    call.up = Math.min(1, call.up + dt / 3.6);
    // They see to it that it stands well, and get in.
    go(call, crew, call.up < 1 ? beside(unit) : undefined, scene, false);
    return;
  }
  if (!job || !car?.state || job.done) return void go(call, crew, undefined, scene);
  const gap = rope(call, car);
  if (gap < 0 || gap > 9) {
    // No way past it, or it has been pushed off the rope: they get it going where it stands.
    car.cable = undefined;
    if (go(call, crew, workplace(crew, vehicleOf(car), scene, goalpost), scene) || t - call.arrived > 40) call.work += dt;
    if (call.work > 7) {
      job.severe = false;
      job.done = true;
    }
    return;
  }
  if (call.work < 1.6) {
    const { length } = vehicleOf(car);
    localPose(vehicleOf(car), length / 2 + 0.5, -0.6, Math.PI, goalpost);
    if (go(call, crew, goalpost, scene) || t - call.arrived > 25) call.work += dt;
    return;
  }
  call.work += dt;
  const back = unit.make.length / 2, hook = (car.cable ??= { x: 0, z: 0 });
  hook.x = state!.x - back * state!.c;
  hook.z = state!.z - back * state!.s;
  go(call, crew, beside(unit), scene, false);
  // To the foot of the ramps, or right behind the tail if there is a crane.
  if (gap > (unit.make.style === 'crane' ? 0.6 : 2.25) && call.work < 12) return;
  // Not while its driver is halfway through the door, or a medic is to see them.
  if (t < job.medic || (job.hand && !afoot(job.hand) && !seated(job.hand))) return;
  const { x, z, angle } = car.state, dx = x - state!.x, dz = z - state!.z;
  call.from.x = dx * state!.c + dz * state!.s;
  call.from.z = dz * state!.c - dx * state!.s;
  call.from.angle = Math.atan2(Math.sin(angle - state!.angle), Math.cos(angle - state!.angle));
  call.loaded = car.paint;
  car.cable = undefined;
  car.gone = job.leaving = true;
}
// At the levers, on the left of the bed and near its tail.
function beside(truck: Driver) {
  const { length, width } = truck.make;
  return localPose(vehicleOf(truck), 0.9 - length / 2, -(width / 2 + 0.6), Math.PI / 2, goalpost);
}

// Every frame, for a unit whose crew is out.
export function attend(call: Call, job: Job | undefined, t: number, scene: Scene) {
  const { crew, unit, role } = call;
  if (crew && unit.state) {
    if (role === 'ambulance') treat(call, job, crew, t, scene);
    else if (role === 'police') lecture(call, crew, t, scene);
    else recover(call, job, crew, t, scene);
  }
  // The driver of the car on the bed comes along.
  const aboard = role !== 'tow' || !job?.leaving || board(job, unit, scene);
  // Nobody is left behind.
  if (!call.crew && aboard) leave(call);
}
