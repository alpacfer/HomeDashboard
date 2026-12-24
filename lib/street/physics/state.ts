// A record from one frame to the next: how it starts, what is read into it
// before anything moves, and what is written back to the body afterwards.
import { norm } from '@/lib/street/traffic';
import { show } from './cars/fleet';
import { chassis } from '@/lib/street/chassis';
import { clamp, extent, now, wrap, type Body, type ObjectState } from './body';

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
    length: body.length, width: body.width, passLane: 0, ownerOf: undefined, urgent: false, disabled: false,
    reckless: false, outlook: 0, stream: key.startsWith('stream:'),
    vx: c * (body.ride?.speed ?? 0), vz: s * (body.ride?.speed ?? 0),
    airborne: false, lift: 0, vertical: 0, incline: 0, brokenUntil: -Infinity, independent: false, evade: 0, siren: 0,
    massInv: weights[kind], turnInv: 0, driver: undefined, radius: norm(body.length, body.width) / 2,
    spanX: 0, spanZ: 0, shock: 0, alarm: 0, yielding: 0, kickX: 0, kickZ: 0, spin: 0, yaw: 0,
    dx: 0, dz: 0, routeTurn: 0, risk: 0, heed: 0, avoidX: 0, avoidZ: 0, left: false, right: false,
    wishX: 0, wishZ: 0, going: false, striding: false, walked: (id & 7) / 5.6, detour: false, leap: 0, led: false, known: 0,
    nerve, thinkAt: (id & 255) / 1280, lane: 0, delay: 0, fear: 0, watch: 0, social: 0, sidestep: 0,
    thrust: 0, brakes: false, held: 0, waits: false, pleads: false, front: undefined, lean: 0, handlebar: 0, dodgeSide: 0, dodgeHold: 0,
    inspect: false, obstacle: false, trapped: 0, rearGap: Infinity, frontGap: Infinity, exitLeft: true, exitRight: true, bias: 1,
    ahead: 0, blocked: false, priority: false, facing: false, passed: false, canPass: false, motorThreat: false,
    retry: 0, maxSpeed: Infinity, clearance: 0,
    recovery: undefined, leader: undefined, passing: undefined, turn: undefined, gaze: undefined,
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
export function refresh(o: ObjectState, states: Map<string, ObjectState>) {
  const { dt, decay } = now;
  const { body, kind } = o, { x, z, angle } = body;
  o.length = body.length;
  o.width = body.width;
  o.passLane = body.passLane ?? 0;
  o.ownerOf = body.ownerOf;
  o.urgent = !!body.urgent;
  o.disabled = !!body.disabled;
  const style = body.style;
  o.reckless = style === 'reckless';
  o.outlook = style === 'reckless' ? 0.28 : style === 'impatient' ? 0.67 : style === 'cautious' ? 1.7 : 1.15;
  o.driver = body.driver;
  weigh(o);
  o.led = !!body.led;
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
  o.routeTurn = 0;
  if (angle !== o.goal.angle) {
    o.routeTurn = wrap(angle - o.goal.angle);
    o.goalC = Math.cos(angle);
    o.goalS = Math.sin(angle);
  }
  o.goal.x = x;
  o.goal.z = z;
  o.goal.angle = angle;
  const behind = (x - o.x) * o.goalC + (z - o.z) * o.goalS;
  if (behind > 3) o.held += dt * Math.min(1, (behind - 3) / 2);
  else if (behind < -4 && o.independent && o.held > -12) o.held -= dt * Math.min(1.5, (-4 - behind) / 4);
  o.shock = o.shock > 0.0001 ? o.shock * decay : 0;
  o.alarm = Math.max(0, o.alarm - dt);
  o.yielding = Math.max(0, o.yielding - dt);
  o.evade = Math.max(0, o.evade - dt);
  o.siren = Math.max(0, o.siren - dt);
  o.watch = Math.max(0, o.watch - dt);
  o.social = Math.max(0, o.social - dt);
  o.sidestep = Math.sign(o.sidestep) * Math.max(0, Math.abs(o.sidestep) - dt * 2.5);
  if (o.watch <= 0) o.gaze = undefined;
  o.thinkAt -= dt;
  if (o.retry) o.retry = Math.max(0, o.retry - dt);
  if (o.passing && o.thinkAt <= 0) {
    const leader = states.get(o.passing);
    if (!leader || !o.lane || (leader.x - o.x) * o.c + (leader.z - o.z) * o.s < -o.length - 1.5) {
      o.passed = !!o.lane;
      o.lane = 0;
      o.passing = undefined;
      o.retry = 2;
    }
  }
  o.inspect = !o.driver && (kind === 'car' || kind === 'bike') && !o.disabled && (body.pushed || !!o.recovery ||
    ((o.thinkAt <= 0 || o.trapped > 0 || o.alarm > 0) && Math.abs(o.vx) + Math.abs(o.vz) < 3));
  o.obstacle = false;
  o.frontGap = o.rearGap = Infinity;
  o.facing = false;
  o.exitLeft = o.exitRight = true;
  o.leader = o.front = undefined;
  if (!o.passLane) o.passed = false;
  o.ahead = kind === 'bike' ? 7 : 20;
  o.blocked = o.priority = o.left = o.right = false;
  o.risk = 0;
  // Somebody on foot who jumps aside keeps to that side.
  if (!o.leap) o.avoidX = o.avoidZ = 0;
  o.clearance = 0;
  o.maxSpeed = Infinity;
  o.canPass = o.motorThreat = o.detour = false;
  if (!o.massInv) {
    o.vx = o.dx;
    o.vz = o.dz;
  }
  o.spanX = extent(o, 1, 0);
  o.spanZ = extent(o, 0, 1);
  o.edge = o.x - o.spanX;
}

// What the body shows of all this: its place, its wheels and its lean.
export function report(movers: ObjectState[]) {
  const { time, dt } = now;
  for (let i = 0; i < movers.length; i++) {
    const o = movers[i], a = o.body;
    a.x = o.x;
    a.z = o.z;
    a.angle = o.angle;
    a.shock = o.shock;
    a.queued = o.waits;
    if (o.driver) {
      a.lift = o.lift;
      a.incline = o.incline;
      show(o.driver, a);
      continue;
    }
    if (o.kind === 'pole') a.broken = o.brokenUntil > time;
    if (o.kind === 'car') {
      a.lift = o.lift;
      a.incline = o.incline;
      // While they slow down, and for as long as they stand and do not pull away.
      const speed = o.vx * o.c + o.vz * o.s;
      o.brakes = !o.disabled && (Math.abs(speed) < 0.3 ? o.thrust < 0.3 :
        o.thrust * speed < 0 && Math.abs(o.thrust) > (o.brakes ? 0.4 : 1.4));
      a.braking = o.brakes;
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
      if (o.kind === 'bike') {
        const lean = forward < 0.8 ? 0 : clamp(a.ride.roll, 0.32);
        o.lean += clamp((lean - o.lean) * now.answer, dt * 0.86);
        a.ride.roll = o.lean;
      }
    }
    if (o.shock > 0.005 && !a.ride) {
      const tilt = o.kind === 'pole' ? 0.14 : o.kind === 'walker' ? 0.52 : 0.075;
      a.pivot = 0.001;
      a.pitch = -tilt * o.shock * (o.kickX * o.c + o.kickZ * o.s);
      a.roll = -tilt * o.shock * (o.kickZ * o.c - o.kickX * o.s);
    }
  }
}
