// How a rider answers: how fast, whether to go round, and where to point the front
// wheel. Each step below may change the plan the last one left. Those who drive do
// it in ./cars/pilot.
import { originX, originZ, type StreetEvents } from '@/lib/street/events';
import { CUT } from '@/lib/street/traffic';
import { clamp, now, wrap, type ObjectState } from './body';
import { lineAhead } from './junctions';

// What this one is about to do. One object for everybody, filled in afresh for
// each: numbers handed from one function to the next would all be allocated.
export const plan = {
  // From `react`: the velocity it settled on before it is known what the wheels
  // allow, how far the journey is ahead of the body, and how much of that to make
  // up in a second. Lateral error and avoidance request steering, never a velocity
  // perpendicular to the tyres.
  x: 0,
  z: 0,
  errorX: 0,
  errorZ: 0,
  correction: 0,
  // The heading of the journey here, and the speed it asks for along it.
  c: 1,
  s: 0,
  demand: 0,
  // How far the journey is ahead along that heading, and how far to the right.
  ahead: 0,
  aside: 0,
  // Speed now and speed wanted, both along the wheels.
  current: 0,
  target: 0,
  // 1 forwards, -1 backing.
  direction: 1,
  // Which way to swerve, and how hard. To the right is more than 0.
  dodge: 0,
  // How far it is to the line where it has to wait.
  line: Infinity,
};

// What a rider gets out of the pedals and the brakes, in metres a second and second:
// pulling away, slowing down for what was to be expected, and stopping in a fright.
const PULLS = 2, EASES = 3.4, STOPS = 7;
// From the middle to the back axle, and the tightest bend: one part in so many metres.
const REAR = 0.54, TIGHT = 0.58;

// Everything below reads and changes the plan, of which `react` wrote the start.
export function ride(o: ObjectState, events: StreetEvents) {
  const a = o.body, { x, z, errorX, errorZ } = plan;
  const c = o.goalC, s = o.goalS;
  plan.c = c;
  plan.s = s;
  plan.current = o.vx * o.c + o.vz * o.s;
  plan.demand = o.dx * c + o.dz * s;
  plan.ahead = errorX * c + errorZ * s;
  plan.aside = errorZ * c - errorX * s;
  plan.direction = Math.sign(plan.demand || a.ride?.speed || plan.current || 1);
  plan.dodge = a.reaction === 'dodge' ? o.avoidZ * o.c - o.avoidX * o.s : 0;
  plan.target = x * c + z * s;
  holdSide(o);
  keepPace(o);
  if (o.stream) improvise(o, events);
  giveWay(o);
  queueUp(o);
  lookForWayOut(o);
  if (o.recovery) goRound(o);
  // Easy enough on the brakes for them to keep up with it, up to the line.
  if (plan.target > 0 && plan.line < Infinity) plan.target = Math.min(plan.target, Math.sqrt(1.5 * EASES * plan.line));
  roll(o);
}

// Keep a chosen side across brief gaps in the collision prediction.
// Brake if it closes instead of weaving between two obstacles.
function holdSide(o: ObjectState) {
  let { dodge } = plan;
  o.dodgeHold = Math.max(0, o.dodgeHold - now.dt);
  if (dodge && !o.dodgeHold) o.dodgeSide = Math.sign(dodge);
  if (dodge && dodge * o.dodgeSide > 0) o.dodgeHold = 0.55;
  if (o.dodgeHold) dodge = (o.dodgeSide > 0 ? o.right : o.left) ? 0 : o.dodgeSide;
  plan.dodge = dodge;
}

// The speed of the journey, less what it takes to swerve, more what it takes
// to catch up.
function keepPace(o: ObjectState) {
  const { correction, demand, ahead, current, direction, dodge } = plan;
  let { target } = plan;
  if (dodge) {
    target =
      direction *
      Math.max(0, direction * (demand + correction * ahead)) *
      (1 - o.heed * (o.canPass ? 0.55 : 1));
    if (o.motorThreat && !demand) target = 2;
  }
  if (o.yielding && !dodge && !o.alarm) target = Math.min(1.4, Math.max(0, current));
  target = Math.max(0, target);
  if (target > 0 && !o.heed && !o.alarm) {
    // After pulling out, the old queue position is behind the leader.
    // Keep rolling at free speed instead of being pulled back into it.
    if ((o.lane || o.passed) && demand > 0) target = Math.max(target, demand);
    target *= 1 + Math.min(0.21, o.delay * 0.045 + (o.lane ? 0.14 : 0)) - 0.32 * o.fear;
  }
  plan.target = target;
}

// Only through traffic can abandon a scheduled stop. Ride on sight
// until the original route catches up. Never reverse to regain a slot.
function improvise(o: ObjectState, events: StreetEvents) {
  const { c, s, demand, ahead } = plan;
  let { target } = plan;
  const side = o.x < CUT.middle ? 1 : -1;
  const dx = originX(side) - o.x, dz = originZ(side) - o.z;
  const reach = dx * c + dz * s;
  const open = !o.heed && !o.alarm && !o.yielding;
  const dark = events.dark(side) && reach > -10 && reach < 38 && Math.abs(dx * s - dz * c) < 9;
  if (open && dark && demand < 3 && Math.abs(o.routeTurn) < 0.01) {
    o.independent = true;
    target = Math.max(target, 2 + o.nerve * 2.8);
  }
  if (o.independent && open && !dark && !events.surge) {
    if (ahead >= -1) o.independent = false;
    else target = Math.max(target, 3.7);
  }
  plan.target = Math.max(0, target);
}

// Sirens, and whoever is in front.
function giveWay(o: ObjectState) {
  const a = o.body;
  let { target } = plan;
  if (o.siren > 0 && target > 0) {
    target *= 0.75;
    a.intent = 'yield';
  }
  if (target > o.maxSpeed) {
    target = o.maxSpeed;
    a.reaction ??= 'brake';
  }
  plan.target = target;
}

// Whoever waits for a light, or behind somebody who does, is not stuck. Only a
// queue counts, all one way: those who stand nose to nose have to do something.
function queueUp(o: ObjectState) {
  plan.line = lineAhead(o);
  const { front } = o;
  o.waits = plan.line < 7 || (!!front?.waits && front.c * o.c + front.s * o.s > 0.6);
}

// An actual blockage, not a red light, must persist before backing.
// Re-check the rear on every step, then steer around the original
// obstacle until the rear axle has cleared it.
const ROOM = 0.85;
function lookForWayOut(o: ObjectState) {
  const { demand, current } = plan;
  // Whoever is stuck in front asks for room, and the queue behind makes it.
  const asked = !o.recovery && !!o.front?.pleads && Math.abs(current) < 0.9;
  o.pleads = asked && o.rearGap <= ROOM;
  if (asked && o.rearGap > ROOM) {
    o.recovery = { reverse: true, side: 0, remaining: 1.6, reach: 1, wait: 0 };
    return;
  }
  const wantsOut = !o.waits && (demand > 0.6 || plan.ahead > 3 || (o.shock > 0.008 && demand >= 0));
  if (!o.recovery && wantsOut && o.frontGap < 1.45 && Math.abs(current) < 0.9) {
    o.trapped += now.dt;
    if (o.frontGap < 0.6) plan.target = 0;
    // Look at the whole of it: a way out to one side, or room behind.
    const displaced = Math.abs(plan.ahead < 8 ? plan.aside : 0) > 1.2;
    if (!o.alarm && o.trapped > (o.shock > 0.005 ? 0.22 : 1.1) && (o.exitLeft || o.exitRight || displaced || o.trapped > 3)) {
      const preferred = o.passLane ? Math.sign(o.passLane) : o.bias;
      const side = !o.exitLeft ? 1 : !o.exitRight ? -1 : preferred;
      const back = displaced || (!o.exitLeft && !o.exitRight);
      o.pleads = back && o.rearGap <= ROOM && o.frontGap < 1.5;
      if (back && o.rearGap > ROOM) {
        o.recovery = { reverse: true, side: 0, remaining: 2 - o.frontGap, reach: 1, wait: 2 + 3 * o.nerve };
      } else if ((o.exitLeft || o.exitRight) && (o.rearGap > ROOM || o.frontGap > 1.2)) {
        o.recovery = { reverse: o.frontGap < 1.2 && o.rearGap > ROOM, side, remaining: 2 - o.frontGap, reach: 5 + o.length, wait: 0 };
        o.lane = 0;
        o.passing = undefined;
      }
    }
  } else if (!o.recovery) o.trapped = 0;
}

// Follow the way out: back until there is room, then past the obstacle.
function goRound(o: ObjectState) {
  const { dt } = now, { current } = plan;
  const a = o.body, escape = o.recovery!;
  if (o.alarm) {
    o.recovery = undefined;
    return;
  }
  if (escape.reverse && (escape.remaining <= 0 || o.rearGap < 0.56)) {
    escape.reverse = false;
    o.dodgeHold = 0;
    o.trapped = 0;
  }
  if (escape.reverse) {
    plan.direction = -1;
    plan.target = -Math.min(1, Math.max(0, (o.rearGap - 0.35) * 2));
    escape.remaining -= Math.max(0, -current) * dt;
    a.intent = 'reverse';
    a.reaction = 'brake';
    return;
  }
  if (escape.wait > 0) {
    // Room has been made for the others, and now they get the time to use it.
    escape.wait -= dt;
    plan.direction = 1;
    plan.target = 0;
    return;
  }
  escape.reach -= Math.max(0, current) * dt;
  if (escape.reach <= 0) {
    o.recovery = undefined;
    return;
  }
  plan.direction = 1;
  a.intent = 'bypass';
  const target = o.risk > 0.58 || o.motorThreat || o.yielding ? 0 : Math.min(4.5, o.maxSpeed);
  plan.target = target;
  // Against a post it is no use to go on pushing either. Then try again.
  if (Math.abs(current) < 0.3) {
    o.trapped += dt;
    if (o.trapped > (target < 0.2 ? 1 : 1.5)) o.recovery = undefined;
  } else o.trapped = 0;
}

// How hard to pull or brake, eased from one frame to the next except in danger.
function pedal(o: ObjectState) {
  const { grip, dt } = now, { current, target } = plan;
  const wish = (target - current) / 0.16;
  const slower = Math.abs(target) < Math.abs(current) || target * current < 0;
  // The brakes are for a danger close by, a crash, or somebody in front who is nearer
  // than the ordinary way of slowing down allows for.
  const danger = slower && (o.alarm > 0 || o.risk > 0.55 || current - o.maxSpeed > 1.6);
  const wanted = clamp(wish, (!slower ? PULLS : danger ? STOPS : EASES) * grip);
  o.thrust = danger ? wanted : o.thrust + clamp(wanted - o.thrust, 24 * dt);
  // Do not run past the speed that was wanted, least of all through a standstill.
  if (!dt || o.thrust * dt * (target - current) > (target - current) ** 2) return dt ? (target - current) / dt : 0;
  return o.thrust;
}

// Roll the rear axle along the arc.
function roll(o: ObjectState) {
  const { dt } = now;
  const { aside, current, direction, dodge } = plan;
  const a = o.body;
  const speed = current + pedal(o) * dt;
  const travel = speed * dt;
  const giveRoom = o.siren > 0 && !o.right && !o.lane ? 0.2 : 0;
  const offset = aside + (o.recovery ? 1.65 * o.recovery.side : o.lane + giveRoom);
  const hold = (!o.recovery && dodge) || o.yielding;
  const lateral = (hold ? 0 : offset) + o.clearance * 0.85;
  const swerve = dodge * Math.min(0.65, o.risk * 1.6);
  const steer = o.recovery?.reverse ? -0.18 * o.recovery.side : clamp(lateral / Math.max(1.4, Math.abs(speed) * 0.46) + swerve, 0.65);
  o.handlebar += clamp(steer - o.handlebar, dt * 2.4);
  // Follow the bend immediately, but ease corrections in so two
  // neighbours cannot overcorrect against each other on alternate frames.
  const turn =
    clamp(
      o.routeTurn + now.answer * wrap(o.goal.angle - o.routeTurn - o.angle + direction * o.handlebar),
      Math.min(1.45 * dt, Math.abs(travel) * TIGHT),
    ) +
    o.yaw * dt;
  const mid = o.angle + turn / 2;
  o.angle += turn;
  o.yaw *= now.settle;
  const nc = Math.cos(o.angle),
    ns = Math.sin(o.angle);
  o.x += REAR * (nc - o.c) + travel * (Math.cos(mid) - nc);
  o.z += REAR * (ns - o.s) + travel * (Math.sin(mid) - ns);
  o.c = nc;
  o.s = ns;
  o.vx = speed * nc;
  o.vz = speed * ns;
  if (a.ride && dt) {
    a.ride.curvature = Math.abs(travel) > 0.001 ? turn / travel : 0;
    a.ride.roll = -clamp(Math.atan((speed * turn) / (dt * 9.81)), 0.32);
  }
}
