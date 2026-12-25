// A record from one frame to the next: how it starts, what is read into it
// before anything moves, and what is written back to the body afterwards.
import { norm } from '@/lib/street/traffic';
import { showRider } from './bikes/riders';
import { show } from './cars/fleet';
import { chassis } from '@/lib/street/chassis';
import { clamp, extent, now, type Body, type ObjectState } from './body';

// How easily each gives way when pushed: 1 is a car of this many kilograms, and nothing
// moves a 0. One that is parked has its wheels locked.
const ORDINARY = 1400, LOCKED = 0.4;
const weights = { car: 1, parked: 0.23, bike: 3, walker: 4, bus: 0, pole: 0, wall: 0, crate: 5 };

export function createState(body: Body): ObjectState {
  const { x, z, angle, key, kind } = body;
  const c = Math.cos(angle), s = Math.sin(angle);
  // The same trip has the same temper every time it is driven.
  let id = 0;
  for (let i = 0; i < key.length; i++) id = Math.imul(id ^ key.charCodeAt(i), 16777619);
  const nerve = body.style === 'reckless' ? 1 : body.style === 'cautious' ? 0.1 :
    body.style === 'impatient' ? 0.8 : (id >>> 0) / 4294967296;
  return {
    x, z, angle, c, s, body, key, kind, goal: { x, z, angle }, goalC: c, goalS: s, frame: 0, still: false, edge: 0, order: 0,
    length: body.length, width: body.width, ownerOf: undefined, urgent: false, disabled: false,
    vx: c * (body.ride?.speed ?? 0), vz: s * (body.ride?.speed ?? 0),
    lift: 0, incline: 0, brokenUntil: -Infinity,
    massInv: weights[kind], turnInv: 0, driver: undefined, cyclist: undefined, radius: norm(body.length, body.width) / 2,
    spanX: 0, spanZ: 0, shock: 0, alarm: 0, yielding: 0, kickX: 0, kickZ: 0, spin: 0, yaw: 0,
    dx: 0, dz: 0, risk: 0, avoidX: 0, avoidZ: 0, left: false, right: false,
    wishX: 0, wishZ: 0, going: false, striding: false, walked: (id & 7) / 5.6, detour: false, leap: 0, led: false, minded: false, guided: false, known: 0,
    nerve, thinkAt: (id & 255) / 1280, delay: 0, fear: 0, watch: 0, social: 0, sidestep: 0,
    thrust: 0, waits: false, dodgeSide: 0, dodgeHold: 0,
    trapped: 0, retry: 0, gaze: undefined,
    watched: true, seen: -Infinity, rests: false, turned: 0, slot: 0, turns: false, floor: 0,
  };
}

// A vehicle weighs what its make does. One that a timetable drives turns when it is
// hit as people do, by a rule: see `strike` in ./contact.
function weigh(o: ObjectState) {
  const { kind, body } = o;
  if (!o.driver && ((kind !== 'car' && kind !== 'parked') || body.paint === undefined)) return;
  const { mass, inertia } = o.driver?.make ?? chassis(body.paint!), held = kind === 'parked' || o.disabled ? LOCKED : 1;
  o.massInv = (held * ORDINARY) / mass;
  o.turnInv = o.driver || held < 1 ? (held * ORDINARY) / inertia : 0;
}

// Everything that is measured afresh each frame, and what wears off with time.
export function refresh(o: ObjectState) {
  const { dt, decay } = now;
  const { body, kind } = o, { x, z, angle } = body;
  o.length = body.length;
  o.width = body.width;
  o.ownerOf = body.ownerOf;
  o.urgent = !!body.urgent;
  o.disabled = !!body.disabled;
  o.driver = body.driver;
  o.cyclist = body.cyclist;
  weigh(o);
  o.led = !!body.led;
  o.minded = !!body.minded;
  o.guided = !!body.guided;
  o.dx = dt ? (x - o.goal.x) / dt : 0;
  o.dz = dt ? (z - o.goal.z) / dt : 0;
  // Whoever has just come was already on the move. A vehicle says how fast, and
  // somebody on foot has shown it by the second frame.
  if (o.known < 2 && dt) {
    if (kind === 'walker') {
      if ((o.dx || o.dz) && !o.led && !o.shock) {
        o.vx = clamp(o.dx, 3);
        o.vz = clamp(o.dz, 3);
      }
    } else if (!o.known && o.massInv) {
      o.dx = o.vx;
      o.dz = o.vz;
    }
    o.known++;
  }
  if (angle !== o.goal.angle) {
    o.goalC = Math.cos(angle);
    o.goalS = Math.sin(angle);
  }
  o.goal.x = x;
  o.goal.z = z;
  o.goal.angle = angle;
  o.shock = o.shock > 0.0001 ? o.shock * decay : 0;
  o.alarm = Math.max(0, o.alarm - dt);
  o.yielding = Math.max(0, o.yielding - dt);
  o.watch = Math.max(0, o.watch - dt);
  o.social = Math.max(0, o.social - dt);
  o.sidestep = Math.sign(o.sidestep) * Math.max(0, Math.abs(o.sidestep) - dt * 2.5);
  if (o.watch <= 0) o.gaze = undefined;
  o.thinkAt -= dt;
  if (o.retry) o.retry = Math.max(0, o.retry - dt);
  o.left = o.right = false;
  o.risk = 0;
  // Whoever jumps aside keeps to that side.
  if (!o.leap) o.avoidX = o.avoidZ = 0;
  o.detour = false;
  if (!o.massInv) {
    o.vx = o.dx;
    o.vz = o.dz;
  }
  o.spanX = extent(o, 1, 0);
  o.spanZ = extent(o, 0, 1);
  o.edge = o.x - o.spanX;
}

// What the body shows of all this: its place and its wheels.
export function report(movers: ObjectState[]) {
  const { time, dt } = now;
  for (let i = 0; i < movers.length; i++) {
    const o = movers[i], a = o.body;
    a.x = o.x;
    a.z = o.z;
    a.angle = o.angle;
    a.shock = o.shock;
    a.queued = o.waits;
    // The rest is as it was on its last turn, and nobody sees it.
    if (o.rests) continue;
    if (o.driver) {
      a.lift = o.lift;
      a.incline = o.incline;
      show(o.driver, a);
      continue;
    }
    if (o.cyclist) {
      a.lift = o.lift;
      showRider(o.cyclist, a);
      continue;
    }
    if (o.kind === 'pole') a.broken = o.brokenUntil > time;
    if (o.kind === 'car') {
      a.lift = o.lift;
      a.incline = o.incline;
    }
    if (o.kind === 'walker') {
      const speed = norm(o.vx, o.vz);
      o.walked += speed * dt;
      o.striding = speed > (o.striding ? 0.18 : 0.32);
      a.walked = o.striding ? o.walked : undefined;
    }
    const forward = o.vx * o.c + o.vz * o.s;
    if (a.ride) {
      o.spin += (forward - a.ride.speed) * dt;
      a.ride.distance += o.spin;
      a.ride.speed = forward;
      a.ride.pitch += 0.075 * o.shock * (o.kickX * o.c + o.kickZ * o.s);
      a.ride.roll += 0.12 * o.shock * (o.kickZ * o.c - o.kickX * o.s);
    }
    if (o.shock > 0.005 && !a.ride) {
      const tilt = o.kind === 'pole' ? 0.14 : o.kind === 'walker' ? 0.52 : 0.075;
      a.pivot = 0.001;
      a.pitch = -tilt * o.shock * (o.kickX * o.c + o.kickZ * o.s);
      a.roll = -tilt * o.shock * (o.kickZ * o.c - o.kickX * o.s);
    }
  }
}
