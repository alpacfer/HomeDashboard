// What a unit does from the moment somebody has sent for it until it is on its way home.
// It drives like everybody else, and what is decided here is only where it wants to stop
// and what its crew does there. Whether it gets there is up to the traffic.
import type { Body, Driver } from '@/lib/street/physics';
import { rejoin } from '@/lib/street/physics';
import { LANE, locate } from '@/lib/street/physics/cars/ways';
import { round, stroll } from './afoot';
import { board, foot, getIn, getOut } from './breakdowns';
import type { Call, Job } from './jobs';

const WALK = 1.8, RUN = 2.6;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

// Off home, the blue light out. A truck with a car on it does not take another job.
export function leave(call: Call) {
  const { unit } = call, duty = unit.duty!;
  call.phase = 'leave';
  unit.call = unit.home = undefined;
  duty.urgent = false;
  duty.pursuit = undefined;
  duty.busy = call.loaded !== undefined;
  if (call.role === 'police' && call.target) call.target.chased = 0;
}
// Here, wherever that is, and out.
function arrive(call: Call, t: number) {
  const { unit } = call;
  call.phase = 'attend';
  call.arrived = t;
  unit.call = { at: unit.at, since: t, until: Infinity, stay: 0 };
  unit.duty!.urgent = false;
  call.crew = getOut(unit, 'crew:' + unit.key);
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
  if (target.gone || !b || t - call.since > 80) return leave(call);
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

// A medic goes to somebody who was hit, sees to them and walks back.
function treat(call: Call, crew: Body, t: number, dt: number) {
  if (!call.returning) {
    if (stroll(crew, call.x, call.z, RUN * dt, 1.3) < 2.2) call.work += dt;
    if (call.work > 6 || t - call.arrived > 45) call.returning = true;
    return;
  }
  if (apart(crew, call.unit.state!) > 6) stroll(crew, call.unit.state!.x, call.unit.state!.z, WALK * dt);
  else if (getIn(call.unit, crew, dt)) call.crew = undefined;
}

// An officer has a word with them at their window.
function lecture(call: Call, crew: Body, t: number, dt: number) {
  const target = call.target!;
  if (!call.returning) {
    target.chased = 2.5;
    if (target.state && round(crew, foot(target), 0.2, -(target.make.width / 2 + 0.5), WALK * dt) < 0.6) call.work += dt;
    if (call.work < 5 && t - call.arrived < 40 && !target.gone) return;
    call.returning = true;
    // It costs a thousand kroner, and that helps for a while.
    target.chased = 0;
    target.sinned = -Infinity;
    target.nerve *= 0.6;
    target.eager = Math.min(target.eager, 1);
    return;
  }
  if (apart(crew, call.unit.state!) > 6) stroll(crew, call.unit.state!.x, call.unit.state!.z, WALK * dt);
  else if (getIn(call.unit, crew, dt)) call.crew = undefined;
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
function recover(call: Call, job: Job | undefined, crew: Body, t: number, dt: number) {
  const { unit } = call, car = job?.car, { state } = unit;
  if (call.loaded !== undefined) {
    call.up = Math.min(1, call.up + dt / 3.6);
    if (getIn(unit, crew, dt) && call.up === 1) call.crew = undefined;
    return;
  }
  if (!job || !car?.state) {
    if (getIn(unit, crew, dt)) call.crew = undefined;
    return;
  }
  const gap = rope(call, car);
  if (gap < 0 || gap > 9) {
    // No way past it: they get it going where it stands.
    const near = round(crew, foot(car), car.make.length / 2 + 0.5, -0.7, WALK * dt) < 0.6;
    if ((near || t - call.arrived > 30) && (call.work += dt) > 7) {
      job.severe = false;
      job.needs = job.work;
      if (getIn(unit, crew, dt)) call.crew = undefined;
    }
    return;
  }
  if (call.work < 1.6) {
    if (round(crew, foot(car), car.make.length / 2 + 0.5, -0.6, WALK * dt) < 0.6 || t - call.arrived > 20) call.work += dt;
    return;
  }
  call.work += dt;
  const back = unit.make.length / 2, hook = (car.cable ??= { x: 0, z: 0 });
  hook.x = state!.x - back * state!.c;
  hook.z = state!.z - back * state!.s;
  round(crew, foot(unit), -back + 0.4, -(unit.make.width / 2 + 0.6), WALK * dt);
  // To the foot of the ramps, or right behind the tail if there is a crane.
  if (gap > (unit.make.style === 'crane' ? 0.6 : 2.25) && call.work < 12) return;
  const { x, z, angle } = car.state, dx = x - state!.x, dz = z - state!.z;
  call.from.x = dx * state!.c + dz * state!.s;
  call.from.z = dz * state!.c - dx * state!.s;
  call.from.angle = Math.atan2(Math.sin(angle - state!.angle), Math.cos(angle - state!.angle));
  call.loaded = car.paint;
  car.cable = undefined;
  car.gone = job.leaving = true;
}

// Every frame, for a unit whose crew is out. Returns whoever does not find back to it.
export function attend(call: Call, job: Job | undefined, t: number, dt: number) {
  const { crew, unit, role } = call;
  if (crew && unit.state) {
    if (role === 'ambulance') treat(call, crew, t, dt);
    else if (role === 'police') lecture(call, crew, t, dt);
    else recover(call, job, crew, t, dt);
  }
  // The driver of the car on the bed comes along.
  const aboard = !job?.leaving || board(job, unit, dt);
  const late = t - call.arrived > 100;
  if ((call.crew || !aboard) && !late) return undefined;
  leave(call);
  call.crew = undefined;
  return late ? crew : undefined;
}
