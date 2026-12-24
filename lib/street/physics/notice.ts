// What a road user sees of another one nearby, written on its own record. Ask
// here "is that a danger, a leader, someone to give way to"; what is done
// about it is in ./react and ./drive.
import { extent, type Kind, type ObjectState } from './body';
import { probeWall, until, wallAway, wallBeside, wallSide } from './walls';

const vulnerable = (kind: Kind) => kind === 'walker' || kind === 'bike';

// Where the other one is, as seen by the one looking. One object for every
// pair, because each number handed to a function would be allocated.
const seen = {
  // From here to there.
  x: 0,
  z: 0,
  // The same along the way it faces, and to its right.
  forward: 0,
  side: 0,
  // How near their centres can come before they touch, along and across.
  reach: 0,
  width: 0,
  // How fast the one looking moves along the way it faces.
  speed: 0,
};

// Called for both sides of every pair in range, so the cheap ways out are first.
export function notice(a: ObjectState, b: ObjectState) {
  const kind = a.kind, other = b.kind;
  if (kind !== 'car' && !vulnerable(kind)) return;
  if (other === 'wall' && wallAway(a, b)) return;
  const person = kind === 'walker',
    bike = kind === 'bike';
  const x = b.x - a.x,
    z = b.z - a.z;
  // Reject distant pedestrians and fixtures before projecting footprints.
  const range = a.radius + b.radius + (person && other !== 'car' && other !== 'bike' ? 8 : 22);
  if (x * x + z * z > range * range) return;
  const forward = x * a.c + z * a.s,
    side = z * a.c - x * a.s;
  // `extent` along and across, written out: this is asked hundreds of times a
  // frame, and each number handed to a function is allocated.
  const alike = Math.abs(b.c * a.c + b.s * a.s), askew = Math.abs(b.s * a.c - b.c * a.s);
  const reach = (alike * b.length + askew * b.width + a.length) / 2;
  const width = (askew * b.length + alike * b.width + a.width) / 2;
  seen.x = x;
  seen.z = z;
  seen.forward = forward;
  seen.side = side;
  seen.reach = reach;
  seen.width = width;

  if (a.inspect) {
    if (other === 'wall' && !person) probeWall(a, b, bike ? 1.65 : 3.25, bike ? 3 : 6);
    else probe(a, b);
  }
  if (b.urgent && !a.body.service && forward < 0 && Math.abs(side) < 5 &&
      a.c * b.c + a.s * b.s > 0.6 && !person) {
    if (b.body.pursuit === a.key) a.evade = 2.5;
    else a.siren = 0.55;
  }
  if (a.passLane && a.thinkAt <= 0 && !a.lane) weighPassing(a, b);
  if (other === 'wall' && !person) {
    if (wallBeside(a, b)) {
      if (until(a, b, a.s, -a.c) < 1.25) a.left = true;
      if (until(a, b, -a.s, a.c) < 1.25) a.right = true;
    }
  } else if (Math.abs(forward) < reach + 1.7 && Math.abs(side) > width * 0.55 && Math.abs(side) < width + 1.25) {
    if (side > 0) a.right = true;
    else a.left = true;
  }
  if (((b.shock > 0.09 && x * x + z * z < 64) ||
      (b.lift > 1.6 && x * x + z * z < 144)) && a.shock < 0.02) startle(a);
  if (person && other === 'walker') {
    greet(a, b);
    return;
  }
  if (person && other !== 'car' && other !== 'bus' && other !== 'bike' && other !== 'crate') return;
  if (person && other === 'bus') return; // People step through the doors.

  if (bike && other === 'bike' && Math.cos(a.goal.angle - b.goal.angle) > 0.9) {
    rideAlong(a, b);
    return;
  }
  const speed = (seen.speed = a.vx * a.c + a.vz * a.s);
  if (!person && !bike && forward * (speed < 0 ? -1 : 1) < 0) return;
  if (
    kind === 'car' &&
    forward > 0 &&
    Math.abs(side) < width - 0.1 &&
    (other === 'car' || other === 'bus' || other === 'parked') &&
    (!a.reckless || a.shock > 0.01 || speed < 2)
  ) follow(a, b);
  foresee(a, b);
}

// Probe escape corridors only at low speed. Account for a closing
// vehicle behind and pedestrians about to enter the reverse path.
function probe(a: ObjectState, b: ObjectState) {
  const { forward, side, reach, width } = seen;
  const kind = a.kind, other = b.kind, bike = kind === 'bike';
  const nextSide = side + (b.vz * a.c - b.vx * a.s) * 0.9;
  // Somebody standing close beside is not in the way of backing straight out.
  const room = Math.abs(b.vx) + Math.abs(b.vz) > 0.3 ? 0.35 : 0.06;
  const crossing = Math.min(side, nextSide) < width + room && Math.max(side, nextSide) > -width - room;
  if (forward < 0 && crossing) {
    const closing = Math.max(0, b.vx * a.c + b.vz * a.s);
    a.rearGap = Math.min(a.rearGap, -forward - reach - closing * 1.1);
  }
  if (forward > 0 && Math.abs(side) < width + 0.1 && (bike || !vulnerable(other)) &&
      Math.abs(b.vx) + Math.abs(b.vz) < 1.1 && forward - reach < a.frontGap) {
    a.frontGap = forward - reach;
    a.facing = kind === 'car' && other === 'car' && a.c * b.c + a.s * b.s < -0.75;
    a.bias = side > 0 ? -1 : 1;
  }
  const bypass = bike ? 1.65 : 3.25;
  const closing = b.vx * a.c + b.vz * a.s;
  if (forward > -reach - (bike ? 2 : 4) - Math.max(0, closing) &&
      forward < reach + (bike ? 3 : 6) - Math.min(0, closing)) {
    if (Math.abs(side + bypass) < width + 0.2 || (side < -0.5 && side > -width - 0.3)) a.exitLeft = false;
    if (Math.abs(side - bypass) < width + 0.2 || (side > 0.5 && side < width + 0.3)) a.exitRight = false;
  }
}

// Share the collision sweep with the tactical planner. Check both the
// current gap and where a faster neighbour will be during a merge.
function weighPassing(a: ObjectState, b: ObjectState) {
  const { x, z, reach, width } = seen;
  const kind = a.kind, other = b.kind, bike = kind === 'bike', lane = a.passLane;
  const along = x * a.goalC + z * a.goalS;
  const across = z * a.goalC - x * a.goalS;
  const relative = (b.vx - a.vx) * a.c + (b.vz - a.vz) * a.s;
  if (Math.abs(across - lane) < width + 0.3 &&
      Math.min(along, along + relative * 1.6) < reach + (bike ? 2 : 6) &&
      Math.max(along, along + relative * 1.6) > -reach - (bike ? 1 : 4)) a.blocked = true;
  const obstacle = b.disabled || other === 'crate' || other === 'pole';
  if (along > reach && along < a.ahead && Math.abs(across) < width &&
      (relative < -0.5 || a.delay > 0.5) &&
      (obstacle || other === kind || other === 'bus' || other === 'parked')) {
    a.obstacle = obstacle;
    a.ahead = along;
    a.leader = b.key;
  }
}

// Something has just crashed, or is in the air. Walkers look, drivers brake.
function startle(a: ObjectState) {
  const { x, z, forward, side, width } = seen;
  if (a.kind === 'walker') {
    a.gaze = Math.atan2(z, x);
    a.watch = 0.4 + a.nerve * 2;
  }
  else if (forward > 0 && Math.abs(side) < width + 2.6 && a.risk < 0.23) {
    a.risk = 0.23;
    a.avoidX = 0;
    a.avoidZ = 0;
  }
}

// Two people on foot.
function greet(a: ObjectState, b: ObjectState) {
  const { x, z, forward, side, width } = seen;
  // At a stop, sociable strangers acknowledge each other. On the move
  // both pick their own right when approaching head-on.
  if (x * x + z * z < 4 && !a.watch && !a.alarm) {
    if (Math.abs(a.dx) + Math.abs(a.dz) < 0.1 && Math.abs(b.dx) + Math.abs(b.dz) < 0.1 &&
        !a.ownerOf && a.nerve > 0.45 && a.social <= 0 && a.thinkAt <= 0) {
      a.watch = 0.6 + a.nerve;
      a.social = 5 + a.nerve * 3;
      a.gaze = Math.atan2(z, x);
    } else if (forward > 0 && Math.abs(side) < width + 0.15 && a.c * b.c + a.s * b.s < -0.5) {
      a.sidestep = Math.max(a.sidestep, Math.min(1, width + 0.23 - Math.abs(side)));
    }
  }
}

// Parallel riders either follow in single file or hold their side of
// the lane. A faster neighbour passing the shoulder is not a head-on threat.
function rideAlong(a: ObjectState, b: ObjectState) {
  const { x, z, reach } = seen;
  const { goalC: c, goalS: s } = a;
  const along = x * c + z * s,
    across = z * c - x * s;
  const spacing = (a.width + b.width) / 2;
  if (Math.abs(across) < spacing * 0.8) {
    if (along > 0) {
      const leader = Math.max(0, b.vx * a.c + b.vz * a.s);
      const gap = Math.max(0, along - reach - 0.45);
      a.maxSpeed = Math.min(a.maxSpeed, leader + 1.6 * gap);
    }
  } else if (Math.abs(along) < reach + 3 && Math.abs(across) < spacing + 0.4) {
    a.clearance -=
      Math.sign(across) * (spacing + 0.4 - Math.abs(across)) * Math.min(1, (reach + 3 - Math.abs(along)) / 3);
  }
}

// Match a slower vehicle even after relative speed reaches zero.
function follow(a: ObjectState, b: ObjectState) {
  const { forward, reach } = seen, other = b.kind;
  // Let an oncoming driver finish backing out. Following their bumper
  // in reverse would consume every metre of space they just made.
  const opposed = a.c * b.c + a.s * b.s < -0.75;
  const leader = opposed ? 0 : Math.max(0, b.vx * a.c + b.vz * a.s);
  // Leave steering room when joining a stationary queue. Once the
  // leader moves, close the extra space progressively.
  const queued = !a.recovery && !a.lane &&
    (a.body.cruise !== undefined || a.stream ||
      a.key.startsWith('branch:') || a.c * b.c + a.s * b.s > 0.8);
  const buffer = 0.56 + (queued ? Math.max(0, 2 - leader) : 0);
  const gap = Math.max(0, forward - reach - buffer);
  const backing = opposed && other === 'car' && b.recovery?.reverse;
  a.maxSpeed = Math.min(a.maxSpeed, backing ? 0 : leader + Math.sqrt(9 * gap));
}

// Predict the interval of overlap in the observer's frame. A vehicle
// moving away or crossing well before arrival should not trigger a stop.
function foresee(a: ObjectState, b: ObjectState) {
  const { x, z, forward, side, reach, width, speed } = seen;
  const kind = a.kind, other = b.kind, person = kind === 'walker', bike = kind === 'bike';
  const vx = a.vx - b.vx,
    vz = a.vz - b.vz;
  // A tangent is only a short-range prediction on a winding driveway.
  const horizon = other === 'wall' ? Math.min(0.42, a.outlook) : a.outlook;
  let start = 0,
    end = horizon;
  for (let axis = 0; axis < 4; axis++) {
    const o = axis < 2 ? a : b;
    const u = axis % 2 ? -o.s : o.c,
      w = axis % 2 ? o.c : o.s;
    const d = x * u + z * w,
      r = extent(a, u, w) + extent(b, u, w) + (axis % 2 ? 0.08 : 0.18),
      v = vx * u + vz * w;
    if (Math.abs(v) < 0.01) {
      if (Math.abs(d) > r) return;
      continue;
    }
    const t = d / v,
      dt = r / Math.abs(v);
    start = Math.max(start, t - dt);
    end = Math.min(end, t + dt);
    if (start > end) return;
  }
  if (x * vx + z * vz <= 0.01) return;
  if (other === 'wall' && Math.abs(speed) < 0.2) return;
  const risk = 1 - start / horizon;
  if (risk <= a.risk) return;
  a.risk = risk;
  // Crossing traffic already in the conflict area has priority. Break
  // close ties by approach side so two hesitant drivers can negotiate.
  a.priority = kind === 'car' && other === 'car' &&
    Math.abs(a.c * b.c + a.s * b.s) < 0.65 && forward > 0 &&
    (side > 0 || Math.abs(x * b.c + z * b.s) < reach);
  a.motorThreat = (other === 'car' || other === 'bus') && Math.abs(b.vx) + Math.abs(b.vz) > 1;
  a.canPass = !person && (other === 'crate' || other === 'pole' || (other === 'parked' && Math.abs(side) > width * 0.65));
  if (person) {
    // Step perpendicular to the oncoming vehicle, towards the nearer edge.
    const away = x * b.s - z * b.c >= 0 ? 1 : -1;
    a.avoidX = -away * b.s;
    a.avoidZ = away * b.c;
    a.gaze = Math.atan2(z, x);
  } else {
    const across = other === 'wall' ? wallSide(a, b) : bike ? z * a.goalC - x * a.goalS : side;
    const away = across > 0 ? -1 : 1;
    a.avoidX = -a.s * away;
    a.avoidZ = a.c * away;
  }
}
