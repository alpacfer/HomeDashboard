// How a driver or a rider answers: how fast, whether to go round, and where
// to point the wheel. Each step below may change the plan the last one left.
import { originX, originZ, type StreetEvents } from '@/lib/street/events';
import { chassis } from '@/lib/street/chassis';
import { clamp, now, wrap, type ObjectState } from './body';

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
};

// Everything below reads and changes the plan, of which `react` wrote the start.
export function drive(o: ObjectState, events: StreetEvents) {
  const a = o.body, { x, z, errorX, errorZ } = plan;
  const c = Math.cos(o.goal.angle),
    s = Math.sin(o.goal.angle);
  plan.c = c;
  plan.s = s;
  plan.current = o.vx * o.c + o.vz * o.s;
  plan.demand = o.dx * c + o.dz * s;
  plan.ahead = errorX * c + errorZ * s;
  plan.aside = errorZ * c - errorX * s;
  plan.direction = a.cruise !== undefined ? 1 : Math.sign(plan.demand || a.ride?.speed || plan.current || 1);
  plan.dodge = a.reaction === 'dodge' ? o.avoidZ * o.c - o.avoidX * o.s : 0;
  plan.target = x * c + z * s;
  if (o.kind === 'bike') holdSide(o);
  keepPace(o);
  if (o.stream) improvise(o, events);
  giveWay(o);
  lookForWayOut(o);
  if (o.recovery) goRound(o);
  if (a.pushed) rollBack(o);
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
  const { correction, demand, ahead, current, direction, dodge } = plan, bike = o.kind === 'bike';
  let { target } = plan;
  if (dodge) {
    target =
      direction *
      Math.max(0, direction * (demand + correction * ahead)) *
      (1 - o.risk * (o.canPass ? 0.55 : 1));
    if (bike && o.motorThreat && !demand) target = 2;
  }
  if (bike && o.yielding && !dodge && !o.alarm) target = Math.min(1.4, Math.max(0, current));
  if (bike) target = Math.max(0, target);
  if (target > 0 && !o.risk && !o.alarm) {
    // After pulling out, the old queue position is behind the leader.
    // Keep rolling at free speed instead of being pulled back into it.
    if ((o.lane || o.passed) && demand > 0) target = Math.max(target, demand);
    target *= 1 + Math.min(0.21, o.delay * 0.045 + (o.lane ? 0.14 : 0)) - 0.32 * o.fear;
  }
  plan.target = target;
}

// Only through traffic can abandon a scheduled stop. Drive on sight
// until the original route catches up. Never reverse to regain a slot.
function improvise(o: ObjectState, events: StreetEvents) {
  const { c, s, demand, ahead } = plan, bike = o.kind === 'bike';
  let { target } = plan;
  const side = o.x < 24.5 ? 1 : -1;
  const dx = originX(side) - o.x, dz = originZ(side) - o.z;
  const reach = dx * c + dz * s;
  const open = !o.risk && !o.alarm && !o.yielding;
  const dark = events.dark(side) && reach > -10 && reach < 38 && Math.abs(dx * s - dz * c) < 9;
  if (open && dark && demand < 3 && Math.abs(o.routeTurn) < 0.01) {
    o.independent = true;
    target = Math.max(target, (bike ? 2 : 3.2) + o.nerve * (bike ? 2.8 : 7));
  }
  if (open && events.surge && !bike && demand > 5 && Math.abs(o.routeTurn) < 0.01) {
    o.independent = true;
    target = Math.max(target, 17 + 10 * o.nerve);
  }
  if (o.independent && open && !dark && !events.surge) {
    if (ahead >= -1) o.independent = false;
    else target = Math.max(target, bike ? 3.7 : 8.5);
  }
  if (events.ramp === side && !bike && Math.abs(dx) < 2 && reach + 18 > 0 &&
      reach + 18 < 19 && o.nerve < 0.45) {
    target = Math.min(target, 5);
  }
  plan.target = Math.max(0, target);
}

// Sirens, and whoever is in front.
function giveWay(o: ObjectState) {
  const a = o.body, bike = o.kind === 'bike';
  let { target } = plan;
  if (a.cruise !== undefined) {
    target = o.alarm || o.yielding ? 0 : a.cruise * Math.max(0, 1 - o.risk * 1.7);
  } else if (o.evade > 0 && !bike && !o.alarm && !o.risk) {
    if (o.reckless && o.fear < 0.4) {
      target = Math.max(20, target);
      o.independent = true;
      a.intent = 'hurry';
    } else {
      target = 0;
      a.intent = 'yield';
      a.reaction = 'brake';
    }
  } else if (o.siren > 0 && target > 0) {
    target *= bike ? 0.75 : 0.55;
    a.intent = 'yield';
  }
  if (target > o.maxSpeed) {
    target = o.maxSpeed;
    a.reaction ??= 'brake';
  }
  plan.target = target;
}

// An actual blockage, not a red light, must persist before backing.
// Re-check the rear on every step, then steer around the original
// obstacle until the rear axle has cleared it.
function lookForWayOut(o: ObjectState) {
  const { s, demand, current } = plan;
  const a = o.body, bike = o.kind === 'bike';
  const wantsOut = !a.pushed && ((a.cruise ?? demand) > 0.6 || (o.shock > 0.008 && demand >= 0));
  if (!o.recovery && wantsOut && o.frontGap < (bike ? 1.45 : 3.1) && Math.abs(current) < 0.9) {
    o.trapped += now.dt;
    if (o.frontGap < 0.6) plan.target = 0;
    const patience = !bike && (a.cruise !== undefined || o.stream) ? 3 + 2 * (1 - o.nerve) : 1.1;
    const displaced = Math.abs(a.laneError ?? 0) > 1.2;
    if (!o.alarm && o.trapped > (o.shock > 0.005 ? 0.22 : patience) &&
        (o.exitLeft || o.exitRight || displaced)) {
      // On the two service roads, use the other traffic lane before
      // considering a wider dodge. Never deliberately steer into the
      // cycle track or through the central barrier.
      if (!bike && (o.stream || a.service || a.laneError !== undefined) && Math.abs(s) > 0.9) {
        const centre = o.x < 24 ? 0 : originX(-1);
        const lane = (centre - o.x) * Math.sign(s);
        if (lane - 3.25 < -1) o.exitLeft = false;
        if (lane + 3.25 > 4.1) o.exitRight = false;
      } else if (!bike && a.laneError !== undefined) {
        // Return to the correct side before considering a pass.
        if (a.laneError > 1) o.exitLeft = false;
        else o.exitRight = false;
      }
      // A collision can strand a car across the centre line. Back
      // straight out of the conflict and aim for its own lane first.
      const preferred = o.passLane ? Math.sign(o.passLane) : o.bias;
      const side = !o.exitLeft ? 1 : !o.exitRight ? -1 : preferred;
      if (o.facing && !displaced) {
        o.exitLeft = o.exitRight = false;
      }
      if (displaced && o.rearGap > 1.8) {
        o.recovery = { reverse: true, side: 0, x: o.x, z: o.z, remaining: 4.5 - o.frontGap, reach: 8 };
      } else if ((o.exitLeft || o.exitRight) && (o.rearGap > (bike ? 0.85 : 1.55) || o.frontGap > (bike ? 1.2 : 2.2))) {
        o.recovery = { reverse: o.frontGap < (bike ? 1.2 : 3.3) && o.rearGap > (bike ? 0.85 : 1.55), side, x: o.x, z: o.z,
          remaining: (bike ? 2 : 3.8) - o.frontGap, reach: (bike ? 5 : 11) + a.length };
        o.lane = 0;
        o.passing = undefined;
      }
    }
  } else if (!o.recovery) o.trapped = 0;
}

// Follow the way out: back until there is room, then past the obstacle.
function goRound(o: ObjectState) {
  const { dt } = now;
  const { current } = plan;
  const a = o.body, bike = o.kind === 'bike', escape = o.recovery;
  if (escape && o.alarm) o.recovery = undefined;
  else if (escape) {
    if (escape.reverse && (escape.remaining <= 0 || o.rearGap < (bike ? 0.56 : 0.95))) {
      escape.reverse = false;
      o.dodgeHold = 0;
      o.trapped = 0;
    }
    if (escape.reverse) {
      plan.direction = -1;
      plan.target = -Math.min(bike ? 1 : 2.4, Math.max(0, (o.rearGap - (bike ? 0.35 : 0.6)) * 2));
      escape.remaining -= Math.max(0, -current) * dt;
      a.intent = 'reverse';
      a.reaction = 'brake';
    } else {
      escape.reach -= Math.max(0, current) * dt;
      if (escape.reach <= 0) o.recovery = undefined;
      else {
        plan.direction = 1;
        a.intent = 'bypass';
        const target = o.risk > 0.58 || o.motorThreat || o.yielding ? 0 : Math.min(4.5, o.maxSpeed);
        plan.target = target;
        if (target < 0.2 && Math.abs(current) < 0.3) {
          o.trapped += dt;
          if (o.trapped > 1) o.recovery = undefined;
        } else o.trapped = 0;
      }
    }
  }
}

// A helper at the bonnet can roll a wedged car back at walking
// speed. Keep checking behind even after the helper starts pushing.
function rollBack(o: ObjectState) {
  o.recovery = undefined;
  plan.direction = -1;
  plan.target = o.alarm ? 0 : -Math.min(0.85, Math.max(0, o.rearGap - 1));
  o.body.intent = 'reverse';
}

// Roll the rear axle along the arc.
function roll(o: ObjectState) {
  const { dt, grip } = now;
  const { c, s, aside, current, target, direction, dodge } = plan;
  const a = o.body, bike = o.kind === 'bike';
  const limit = bike ? 9 : o.reckless ? 6.4 : 13;
  const speed = current + clamp(target - current, limit * grip * dt);
  const travel = speed * dt;
  const giveRoom = o.siren > 0 && !o.right && !o.lane ? (bike ? 0.2 : 0.42) : 0;
  // A live journey's goal is refreshed at the bumper every frame.
  // Anchor a bypass to its starting lane so the target cannot drift.
  const offset = o.recovery?.side && !bike
    ? (o.recovery.z - o.z) * c - (o.recovery.x - o.x) * s + 3.25 * o.recovery.side
    : (a.laneError ?? aside) + (o.recovery ? 1.65 * o.recovery.side : o.lane + giveRoom);
  // Wait for the rear bumper to clear before turning back into lane.
  const hold = bike ? (!o.recovery && dodge) || o.yielding : offset > 0 ? o.right : o.left;
  const lateral = (hold ? 0 : offset) + o.clearance * 0.85;
  let steer = a.pushed ? 0 : o.recovery?.reverse ? -0.18 * o.recovery.side : clamp(
    lateral / Math.max(bike ? 1.4 : 2.7, Math.abs(speed) * 0.46) + dodge * Math.min(0.65, o.risk * 1.6),
    bike ? 0.65 : 0.52,
  );
  if (bike) {
    o.handlebar += clamp(steer - o.handlebar, dt * 2.4);
    steer = o.handlebar;
  }
  // Follow the bend immediately, but ease corrections in so two
  // neighbours cannot overcorrect against each other on alternate frames.
  const response = 1 - Math.exp(-7 * dt);
  const turn =
    clamp(
      o.routeTurn + response * wrap(o.goal.angle - o.routeTurn - o.angle + direction * steer),
      Math.min((o.reckless && dodge ? 0.35 : 1.45) * dt, Math.abs(travel) * (bike ? 0.58 : 0.32)),
    ) +
    o.yaw * dt;
  const rear = bike ? 0.54 : chassis(a.paint ?? 0).rear;
  const mid = o.angle + turn / 2;
  o.angle += turn;
  o.yaw *= Math.exp(-4 * dt);
  const nc = Math.cos(o.angle),
    ns = Math.sin(o.angle);
  o.x += rear * (nc - o.c) + travel * (Math.cos(mid) - nc);
  o.z += rear * (ns - o.s) + travel * (Math.sin(mid) - ns);
  o.c = nc;
  o.s = ns;
  o.vx = speed * nc;
  o.vz = speed * ns;
  if (a.ride && dt) {
    a.ride.curvature = Math.abs(travel) > 0.001 ? turn / travel : 0;
    a.ride.roll = bike
      ? -clamp(Math.atan((speed * turn) / (dt * 9.81)), 0.32)
      : clamp(((speed * turn) / dt) * 0.015, 0.085);
  }
}
