import type { Pose } from './street-traffic';
import type { Service } from './street-services';
import { StreetEvents, fly, originX, originZ } from './street-events';
import { chassis, type Ride } from './street-chassis';

type Kind = 'car' | 'parked' | 'bus' | 'walker' | 'bike' | 'pole' | 'wall' | 'crate';
export type Body = Pose & {
  key: string;
  kind: Kind;
  length: number;
  width: number;
  style?: string;
  // Signed lateral target in the neighbouring same-direction lane.
  passLane?: number;
  intent?: 'pass' | 'yield' | 'observe' | 'hurry' | 'chat' | 'sidestep' | 'reverse' | 'bypass';
  ownerOf?: string;
  ride?: Ride;
  paint?: number;
  pitch?: number;
  roll?: number;
  pivot?: number;
  reaction?: 'brake' | 'dodge' | 'watch' | 'impact';
  shock?: number;
  impactSpeed?: number;
  lift?: number;
  incline?: number;
  broken?: boolean;
  circuit?: number;
  service?: Service;
  urgent?: boolean;
  pursuit?: string;
  cruise?: number;
  laneError?: number;
  pushed?: boolean;
  disabled?: boolean;
  cable?: Pose;
};
type State = Pose & {
  goal: Pose;
  vx: number;
  vz: number;
  yaw: number;
  alarm: number;
  shock: number;
  yielding: number;
  kickX: number;
  kickZ: number;
  spin: number;
};
// One hidden class for all of these: every field is there from the start, and
// what the sweep reads of a body is copied in once a frame. The bodies come in
// about twenty shapes, and reading a coordinate through a site that has seen
// more than four allocates it. That was 2 MB of garbage a frame.
type ObjectState = State & {
  body: Body;
  key: string;
  kind: Kind;
  length: number;
  width: number;
  passLane: number;
  ownerOf?: string;
  urgent: boolean;
  disabled: boolean;
  reckless: boolean;
  outlook: number;
  // Through traffic, which can leave its schedule.
  stream: boolean;
  // A wall or post at rest. Nothing about it changes until it is hit.
  still: boolean;
  // The low end of its extent along x, by which the sweep is ordered.
  edge: number;
  order: number;
  frame: number;
  airborne: boolean;
  lift: number;
  vertical: number;
  incline: number;
  brokenUntil: number;
  independent: boolean;
  inspect: boolean;
  obstacle: boolean;
  trapped: number;
  lean: number;
  handlebar: number;
  dodgeSide: number;
  dodgeHold: number;
  recovery: undefined | { reverse: boolean; side: number; remaining: number; reach: number; x: number; z: number };
  rearGap: number;
  frontGap: number;
  facing: boolean;
  exitLeft: boolean;
  exitRight: boolean;
  bias: number;
  evade: number;
  siren: number;
  nerve: number;
  delay: number;
  fear: number;
  thinkAt: number;
  lane: number;
  leader?: string;
  passing?: string;
  turn?: boolean;
  retry: number;
  passed: boolean;
  ahead: number;
  blocked: boolean;
  priority: boolean;
  watch: number;
  social: number;
  sidestep: number;
  c: number;
  s: number;
  radius: number;
  spanX: number;
  spanZ: number;
  massInv: number;
  dx: number;
  dz: number;
  risk: number;
  avoidX: number;
  avoidZ: number;
  maxSpeed: number;
  clearance: number;
  routeTurn: number;
  gaze?: number;
  canPass: boolean;
  motorThreat: boolean;
  left: boolean;
  right: boolean;
};
export type Impact = { angle: number; x: number; z: number; speed: number; time: number; a: string; b: string };
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const vulnerable = (kind: Kind) => kind === 'walker' || kind === 'bike';
// Whether a comes after b along x. Passengers in a line stand level to the
// last bit, and they look at whoever comes first. Always ask it of the body
// listed later, so that rounding settles a tie the same way every time.
function behind(a: ObjectState, b: ObjectState) {
  return a.order > b.order ? a.edge - b.x + b.spanX >= 0 : b.edge - a.x + a.spanX < 0;
}
const FIXED = 0, PARKED = 1, ACTIVE = 2;
// Fixtures are listed after every other body.
const LISTED_LAST = 1e6;
// People and buses pass through each other and fixtures, and people through
// parked cars. Their own paths already lead around those.
function collides(a: Kind, b: Kind) {
  const solid = (kind: Kind) => kind === 'crate' || kind === 'bike' || kind === 'car' || kind === 'parked';
  if (!solid(a) && !solid(b)) return false;
  return !((a === 'walker' && b === 'parked') || (b === 'walker' && a === 'parked'));
}
const weights = { car: 1, parked: 0.23, bike: 3, walker: 4, bus: 0, pole: 0, wall: 0, crate: 5 };
function extent(o: ObjectState, x: number, z: number) {
  return (Math.abs(o.c * x + o.s * z) * o.length + Math.abs(o.s * x - o.c * z) * o.width) * 0.5;
}

// Project the two oriented footprints onto both pairs of axes. The least
// overlap gives a separating normal even when the cars meet at a corner.
function contact(a: ObjectState, b: ObjectState) {
  const x = b.x - a.x,
    z = b.z - a.z;
  if (x * x + z * z > (a.radius + b.radius) ** 2) return;
  let depth = Infinity,
    nx = 0,
    nz = 0;
  for (let i = 0; i < 4; i++) {
    const o = i < 2 ? a : b;
    const u = i % 2 ? -o.s : o.c,
      v = i % 2 ? o.c : o.s;
    const d = x * u + z * v;
    const overlap = extent(a, u, v) + extent(b, u, v) - Math.abs(d);
    if (overlap <= 0) return;
    if (overlap < depth) {
      depth = overlap;
      nx = d < 0 ? -u : u;
      nz = d < 0 ? -v : v;
    }
  }
  return { depth, nx, nz };
}

// Predict the interval of overlap in the observer's frame. A vehicle
// moving away or crossing well before arrival should not trigger a stop.
function notice(a: ObjectState, b: ObjectState) {
  const kind = a.kind, other = b.kind;
  if (kind !== 'car' && !vulnerable(kind)) return;
  const person = kind === 'walker',
    bike = kind === 'bike';
  const x = b.x - a.x,
    z = b.z - a.z;
  // Reject distant pedestrians and fixtures before projecting footprints.
  const range = a.radius + b.radius + (person && other !== 'car' && other !== 'bike' ? 8 : 22);
  if (x * x + z * z > range * range) return;
  const forward = x * a.c + z * a.s,
    side = z * a.c - x * a.s;
  const reach = extent(b, a.c, a.s) + a.length / 2;
  const width = extent(b, -a.s, a.c) + a.width / 2;

  // Probe escape corridors only at low speed. Account for a closing
  // vehicle behind and pedestrians about to enter the reverse path.
  if (a.inspect) {
    const nextSide = side + (b.vz * a.c - b.vx * a.s) * 0.9;
    const crossing = Math.min(side, nextSide) < width + 0.35 && Math.max(side, nextSide) > -width - 0.35;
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
  if (b.urgent && !a.body.service && forward < 0 && Math.abs(side) < 5 &&
      a.c * b.c + a.s * b.s > 0.6 && !person) {
    if (b.body.pursuit === a.key) a.evade = 2.5;
    else a.siren = 0.55;
  }
  const lane = a.passLane;
  if (lane && a.thinkAt <= 0 && !a.lane) {
    const along = x * Math.cos(a.goal.angle) + z * Math.sin(a.goal.angle);
    const across = z * Math.cos(a.goal.angle) - x * Math.sin(a.goal.angle);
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
  if (Math.abs(forward) < reach + 1.7 && Math.abs(side) > width * 0.55 && Math.abs(side) < width + 1.25) {
    if (side > 0) a.right = true;
    else a.left = true;
  }
  if (((b.shock > 0.09 && x * x + z * z < 64) ||
      (b.lift > 1.6 && x * x + z * z < 144)) && a.shock < 0.02) {
    if (person) {
      a.gaze = Math.atan2(z, x);
      a.watch = 0.4 + a.nerve * 2;
    }
    else if (forward > 0 && Math.abs(side) < width + 2.6 && a.risk < 0.23) {
      a.risk = 0.23;
      a.avoidX = 0;
      a.avoidZ = 0;
    }
  }
  if (person && other === 'walker') {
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
    return;
  }
  if (person && other !== 'car' && other !== 'bus' && other !== 'bike' && other !== 'crate') return;
  if (person && other === 'bus') return; // People step through the doors.

  const vx = a.vx - b.vx,
    vz = a.vz - b.vz;

  const speed = a.vx * a.c + a.vz * a.s;
  // Parallel riders either follow in single file or hold their side of
  // the lane. A faster neighbour passing the shoulder is not a head-on threat.
  if (bike && other === 'bike' && Math.cos(a.goal.angle - b.goal.angle) > 0.9) {
    const c = Math.cos(a.goal.angle),
      s = Math.sin(a.goal.angle);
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
    return;
  }
  if (!person && !bike && forward * (speed < 0 ? -1 : 1) < 0) return;
  // Match a slower vehicle even after relative speed reaches zero.
  if (
    kind === 'car' &&
    forward > 0 &&
    Math.abs(side) < width - 0.1 &&
    (other === 'car' || other === 'bus' || other === 'parked') &&
    (!a.reckless || a.shock > 0.01 || speed < 2)
  ) {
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
    const across = bike ? z * Math.cos(a.goal.angle) - x * Math.sin(a.goal.angle) : side;
    const away = across > 0 ? -1 : 1;
    a.avoidX = -a.s * away;
    a.avoidZ = a.c * away;
  }
}

function react(o: ObjectState, dt: number, grip: number, events: StreetEvents) {
  if (!o.massInv) return;
  const a = o.body,
    kind = o.kind,
    person = kind === 'walker',
    bike = kind === 'bike';
  if (kind === 'crate') {
    // Loose cargo keeps its displacement. Sleep after rolling to a stop.
    const drag = Math.max(0, 1 - dt * 1.65 * grip);
    o.vx *= drag;
    o.vz *= drag;
    o.yaw *= drag;
    o.angle += o.yaw * dt;
    o.c = Math.cos(o.angle);
    o.s = Math.sin(o.angle);
    if (Math.abs(o.vx) + Math.abs(o.vz) < 0.04) o.vx = o.vz = o.yaw = 0;
    return;
  }
  if (o.airborne) return;
  const parked = kind === 'parked' || o.disabled;
  if (parked && !a.cable && !o.vx && !o.vz && !o.yaw) return;
  if (!parked) {
    const slowed = Math.abs(o.dx) + Math.abs(o.dz) > 1 && Math.abs(o.vx) + Math.abs(o.vz) < 1;
    o.delay = Math.min(9, Math.max(0, o.delay + (slowed ? dt : -dt * 0.35)));
    o.fear = Math.max(o.shock, o.risk > 0.72 ? 0.65 : 0, o.fear - dt * 0.18);
    if (o.thinkAt <= 0) {
      o.thinkAt = 0.14 + o.nerve * 0.08;
      if (!o.passLane || o.fear > 0.5) o.lane = 0;
      else if (!o.lane && !o.recovery && o.leader && !o.blocked && !o.retry &&
          (o.obstacle || o.nerve + o.delay * 0.22 > 0.54)) {
        o.lane = o.passLane;
        o.passing = o.leader;
      }
    }
    if (!o.passLane) o.lane = 0;
    if (o.lane) a.intent = 'pass';
    if (o.priority && o.risk > 0.18 && o.delay < 2.8 - o.nerve) {
      o.yielding = Math.max(o.yielding, 0.25 + 0.45 * (1 - o.nerve));
      a.intent = 'yield';
    }
  }
  const errorX = o.goal.x - o.dx * dt - o.x,
    errorZ = o.goal.z - o.dz * dt - o.z;
  const correction = Math.min(1.7, (person ? 1.1 : bike ? 2 : 3) / Math.max(0.01, Math.hypot(errorX, errorZ)));
  let x = parked ? 0 : o.dx + errorX * correction,
    z = parked ? 0 : o.dz + errorZ * correction;
  if (a.cable) {
    const dx = a.cable.x - o.x, dz = a.cable.z - o.z;
    const length = Math.max(1, Math.hypot(dx, dz));
    const pull = Math.min(1.8, Math.max(0, length - 5.4)) / length;
    x = dx * pull;
    z = dz * pull;
  }
  const pace = Math.hypot(x, z);
  if (o.alarm > 0) {
    x = 0;
    z = 0;
    a.reaction = 'impact';
  } else if (o.risk > 0) {
    if ((person || bike) && o.motorThreat) o.yielding = 0.8;
    const brake = Math.min(1, o.risk * 1.7);
    x *= 1 - brake;
    z *= 1 - brake;
    a.reaction = 'brake';
    const blocked = o.avoidZ * o.c - o.avoidX * o.s > 0 ? o.right : o.left;
    // Do not steer into an occupied escape lane. A post can be
    // passed on either side if the first choice is blocked.
    const freeOther = !(o.left && o.right);
    if (blocked && freeOther && !person && o.canPass) {
      o.avoidX *= -1;
      o.avoidZ *= -1;
    }
    if (
      (!blocked || (freeOther && o.canPass)) &&
      (o.avoidX || o.avoidZ) &&
      (person || bike || o.canPass || (o.risk > 0.6 && pace > 4))
    ) {
      if (person) {
        x += brake * 2.45 * o.avoidX;
        z += brake * 2.45 * o.avoidZ;
      }
      a.reaction = 'dodge';
    }
  } else if (o.yielding > 0) {
    a.reaction = 'brake';
    x = 0;
    z = 0;
  } else if (person && o.watch > 0 && o.gaze !== undefined) {
    a.intent = o.social > 3 ? 'chat' : 'observe';
    a.reaction = 'watch';
    x *= 0.35;
    z *= 0.35;
  } else if (person && o.sidestep > 0 && pace > 0.1) {
    a.intent = 'sidestep';
    x -= o.s * o.sidestep;
    z += o.c * o.sidestep;
  } else if (person && o.delay + o.fear > 0.48) {
    a.intent = 'hurry';
    const hurry = 1 + Math.min(0.55, o.delay * 0.12 + o.fear * 0.6);
    x *= hurry;
    z *= hurry;
  }
  if (!parked && (kind === 'car' || bike)) {
    // Roll the rear axle along the arc. Lateral error and avoidance
    // request steering, never a velocity perpendicular to the tyres.
    const c = Math.cos(o.goal.angle),
      s = Math.sin(o.goal.angle);
    const current = o.vx * o.c + o.vz * o.s;
    const demand = o.dx * c + o.dz * s;
    let direction = a.cruise !== undefined ? 1 : Math.sign(demand || a.ride?.speed || current || 1);
    let dodge = a.reaction === 'dodge' ? o.avoidZ * o.c - o.avoidX * o.s : 0;
    if (bike) {
      // Keep a chosen side across brief gaps in the collision prediction.
      // Brake if it closes instead of weaving between two obstacles.
      o.dodgeHold = Math.max(0, o.dodgeHold - dt);
      if (dodge && !o.dodgeHold) o.dodgeSide = Math.sign(dodge);
      if (dodge && dodge * o.dodgeSide > 0) o.dodgeHold = 0.55;
      if (o.dodgeHold) dodge = (o.dodgeSide > 0 ? o.right : o.left) ? 0 : o.dodgeSide;
    }
    let target = x * c + z * s;
    if (dodge) {
      target =
        direction *
        Math.max(0, direction * (demand + correction * (errorX * c + errorZ * s))) *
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
    // Only through traffic can abandon a scheduled stop. Drive on sight
    // until the original route catches up. Never reverse to regain a slot.
    if (o.stream) {
      const side = o.x < 24.5 ? 1 : -1;
      const dx = originX(side) - o.x, dz = originZ(side) - o.z;
      const ahead = dx * c + dz * s;
      const open = !o.risk && !o.alarm && !o.yielding;
      const dark = events.dark(side) && ahead > -10 && ahead < 38 && Math.abs(dx * s - dz * c) < 9;
      if (open && dark && demand < 3 && Math.abs(o.routeTurn) < 0.01) {
        o.independent = true;
        target = Math.max(target, (bike ? 2 : 3.2) + o.nerve * (bike ? 2.8 : 7));
      }
      if (open && events.surge && !bike && demand > 5 && Math.abs(o.routeTurn) < 0.01) {
        o.independent = true;
        target = Math.max(target, 17 + 10 * o.nerve);
      }
      if (o.independent && open && !dark && !events.surge) {
        if (errorX * c + errorZ * s >= -1) o.independent = false;
        else target = Math.max(target, bike ? 3.7 : 8.5);
      }
      if (events.ramp === side && !bike && Math.abs(dx) < 2 && ahead + 18 > 0 &&
          ahead + 18 < 19 && o.nerve < 0.45) {
        target = Math.min(target, 5);
      }
      target = Math.max(0, target);
    }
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
    // An actual blockage, not a red light, must persist before backing.
    // Re-check the rear on every step, then steer around the original
    // obstacle until the rear axle has cleared it.
    {
      const wantsOut = !a.pushed && ((a.cruise ?? demand) > 0.6 || (o.shock > 0.008 && demand >= 0));
      if (!o.recovery && wantsOut && o.frontGap < (bike ? 1.45 : 3.1) && Math.abs(current) < 0.9) {
        o.trapped += dt;
        if (o.frontGap < 0.6) target = 0;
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
      const escape = o.recovery;
      if (escape && o.alarm) o.recovery = undefined;
      else if (escape) {
        if (escape.reverse && (escape.remaining <= 0 || o.rearGap < (bike ? 0.56 : 0.95))) {
          escape.reverse = false;
          o.dodgeHold = 0;
          o.trapped = 0;
        }
        if (escape.reverse) {
          direction = -1;
          target = -Math.min(bike ? 1 : 2.4, Math.max(0, (o.rearGap - (bike ? 0.35 : 0.6)) * 2));
          escape.remaining -= Math.max(0, -current) * dt;
          a.intent = 'reverse';
          a.reaction = 'brake';
        } else {
          escape.reach -= Math.max(0, current) * dt;
          if (escape.reach <= 0) o.recovery = undefined;
          else {
            direction = 1;
            a.intent = 'bypass';
            target = o.risk > 0.58 || o.motorThreat || o.yielding ? 0 : Math.min(4.5, o.maxSpeed);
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
    if (a.pushed) {
      o.recovery = undefined;
      direction = -1;
      target = o.alarm ? 0 : -Math.min(0.85, Math.max(0, o.rearGap - 1));
      a.intent = 'reverse';
    }
    const limit = bike ? 9 : o.reckless ? 6.4 : 13;
    const speed = current + clamp(target - current, limit * grip * dt);
    const travel = speed * dt;
    const giveRoom = o.siren > 0 && !o.right && !o.lane ? (bike ? 0.2 : 0.42) : 0;
    // A live journey's goal is refreshed at the bumper every frame.
    // Anchor a bypass to its starting lane so the target cannot drift.
    const offset = o.recovery?.side && !bike
      ? (o.recovery.z - o.z) * c - (o.recovery.x - o.x) * s + 3.25 * o.recovery.side
      : (a.laneError ?? (errorZ * c - errorX * s)) + (o.recovery ? 1.65 * o.recovery.side : o.lane + giveRoom);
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
    return;
  }
  // Traction bounds the change in velocity. Late braking can overshoot
  // even a perfectly safe route. Parked wheels dissipate an impulse.
  const change = Math.hypot(x - o.vx, z - o.vz);
  const limit = parked ? 3.5 : 13;
  const fraction = Math.min(1, (limit * (person ? 1 : grip) * dt) / Math.max(0.001, change));
  o.vx += (x - o.vx) * fraction;
  o.vz += (z - o.vz) * fraction;
  const heading = person && o.gaze !== undefined ? o.gaze : parked ? o.angle : o.goal.angle;
  o.angle += clamp(wrap(heading - o.angle), 5 * dt) + o.yaw * dt;
  o.yaw *= Math.exp(-4 * dt);
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}

function strike(o: ObjectState, nx: number, nz: number, speed: number) {
  if (o.kind === 'car') o.body.impactSpeed = Math.max(o.body.impactSpeed ?? 0, speed);
  o.shock = Math.max(o.shock, Math.min(1, speed * 0.32));
  o.kickX = nx * o.shock;
  o.kickZ = nz * o.shock;
  if (!o.massInv) return;
  o.body.reaction = 'impact';
  o.alarm = Math.max(o.alarm, Math.min(2.4, 0.28 + speed * 0.18));
  o.yaw += clamp((nz * o.c - nx * o.s) * speed * 0.12, 0.68);
}

export class StreetPhysics {
  readonly events = new StreetEvents();
  private states = new Map<string, ObjectState>();
  private objects: ObjectState[] = [];
  private pairs: ObjectState[] = [];
  private arrivals: ObjectState[] = [];
  private movers: ObjectState[] = [];
  private fixed: ObjectState[] = [];
  private xs = new Float64Array(0);
  private zs = new Float64Array(0);
  private spansX = new Float64Array(0);
  private spansZ = new Float64Array(0);
  private weight = new Uint8Array(0);
  // Positions in the sweep of everything that can be pushed.
  private loose = new Uint16Array(0);
  private frame = 0;
  private time = -Infinity;
  impact?: Impact;

  // Commit once, before the front wheels reach the fork. Sample actual
  // queues on the two exits, including buses and vehicles after a crash.
  chooseExit(time: number, key: string, preferred: boolean, straight: Pose, bend: Pose) {
    const driver = this.states.get(key);
    if (!driver || time < this.time || time - this.time > 0.6) return preferred;
    if (driver.turn !== undefined) return driver.turn;
    const preference = 0.28 + driver.nerve * 0.76;
    let cost = preferred ? -preference : preference;
    for (const other of this.objects) {
      if (other === driver || (other.kind !== 'car' && other.kind !== 'bus' && other.kind !== 'bike')) continue;
      const weight = other.shock > 0.15 ? 4 : other.kind === 'bus' ? 3 :
        Math.abs(other.vx) + Math.abs(other.vz) < 2 ? 1.5 : 0.38;
      if ((other.x - straight.x) ** 2 + (other.z - straight.z) ** 2 < 49) cost -= weight;
      if ((other.x - bend.x) ** 2 + (other.z - bend.z) ** 2 < 49) cost += weight;
    }
    driver.turn = cost < 0;
    return driver.turn;
  }
  // Keep last frame's order along x. Few bodies change places in a frame, so
  // an insertion sort has next to nothing to do.
  private arrange() {
    const { objects, arrivals, states } = this;
    let n = 0;
    for (const o of objects) {
      if (o.frame === this.frame) objects[n++] = o;
      else if (states.get(o.key) === o) states.delete(o.key);
    }
    objects.length = n;
    for (const o of arrivals) objects.push(o);
    arrivals.length = 0;
    for (let i = 1; i < objects.length; i++) {
      const o = objects[i];
      let j = i;
      for (; j > 0 && behind(objects[j - 1], o); j--) objects[j] = objects[j - 1];
      objects[j] = o;
    }
  }
  // Sweep along x once. Only nearby pairs can meet during this frame. Four
  // thousand pairs are looked at and one in six is near, so what decides it is
  // read from flat arrays and the bodies only after that.
  private sweep(dt: number) {
    const { objects, movers, pairs } = this;
    movers.length = pairs.length = 0;
    const count = objects.length;
    if (this.weight.length < count) {
      this.xs = new Float64Array(count * 2);
      this.zs = new Float64Array(count * 2);
      this.spansX = new Float64Array(count * 2);
      this.spansZ = new Float64Array(count * 2);
      this.weight = new Uint8Array(count * 2);
      this.loose = new Uint16Array(count * 2);
    }
    const { xs, zs, spansX, spansZ, weight, loose } = this;
    let last = 0;
    for (let i = 0; i < count; i++) {
      const o = objects[i];
      xs[i] = o.x;
      zs[i] = o.z;
      spansX[i] = o.spanX;
      spansZ[i] = o.spanZ;
      weight[i] = !o.massInv ? FIXED : o.kind === 'parked' ? PARKED : ACTIVE;
      if (o.massInv) loose[last++] = i;
      if (!o.still) movers.push(o);
    }
    const close = 1 + dt * 40;
    let first = 0;
    for (let i = 0; i < count; i++) {
      const x = xs[i], z = zs[i], spanX = spansX[i], spanZ = spansZ[i], w = weight[i];
      if (first < last && loose[first] === i) first++;
      // Two things that cannot move have nothing to do with each other.
      const fixed = w === FIXED, end = fixed ? last : count;
      for (let k = fixed ? first : i + 1; k < end; k++) {
        const j = fixed ? loose[k] : k;
        const gap = xs[j] - x - spanX - spansX[j];
        if (gap > 22) break;
        const v = weight[j];
        const range = w !== ACTIVE && v !== ACTIVE ? close : 22;
        if (gap > range) continue;
        const lateral = Math.abs(z - zs[j]) - spanZ - spansZ[j];
        if (lateral > range) continue;
        const a = objects[i], b = objects[j];
        if (a.ownerOf === b.key || b.ownerOf === a.key) continue;
        if (w === ACTIVE && !a.airborne) notice(a, b);
        if (v === ACTIVE && !b.airborne) notice(b, a);
        if (gap <= close && lateral <= close && collides(a.kind, b.kind)) pairs.push(a, b);
      }
    }
  }
  // Bring the state of one body up to this frame, before anything moves.
  private enter(body: Body, order: number, dt: number, decay: number) {
    const { x, z, angle, key, kind } = body;
    body.reaction = body.intent = undefined;
    if (kind === 'car') body.impactSpeed = 0;
    let o = this.states.get(key);
    if (!o || o.kind !== kind || (o.goal.x - x) ** 2 + (o.goal.z - z) ** 2 > (1 + dt * 28) ** 2) {
      const c = Math.cos(angle), s = Math.sin(angle);
      let id = 0;
      for (let i = 0; i < key.length; i++) id = Math.imul(id ^ key.charCodeAt(i), 16777619);
      const nerve = body.style === 'reckless' ? 1 : body.style === 'cautious' ? 0.1 :
        body.style === 'impatient' ? 0.8 : (id >>> 0) / 4294967296;
      o = {
        x, z, angle, c, s, body, key, kind, goal: { x, z, angle }, frame: 0, still: false, edge: 0, order: 0,
        length: body.length, width: body.width, passLane: 0, ownerOf: undefined, urgent: false, disabled: false,
        reckless: false, outlook: 0, stream: key.startsWith('stream:'),
        vx: c * (body.ride?.speed ?? 0), vz: s * (body.ride?.speed ?? 0),
        airborne: false, lift: 0, vertical: 0, incline: 0, brokenUntil: -Infinity, independent: false, evade: 0, siren: 0,
        massInv: weights[kind], radius: Math.hypot(body.length, body.width) / 2,
        spanX: 0, spanZ: 0, shock: 0, alarm: 0, yielding: 0, kickX: 0, kickZ: 0, spin: 0, yaw: 0,
        dx: 0, dz: 0, routeTurn: 0, risk: 0, avoidX: 0, avoidZ: 0, left: false, right: false,
        nerve, thinkAt: (id & 255) / 1280, lane: 0, delay: 0, fear: 0, watch: 0, social: 0, sidestep: 0,
        lean: 0, handlebar: 0, dodgeSide: 0, dodgeHold: 0,
        inspect: false, obstacle: false, trapped: 0, rearGap: Infinity, frontGap: Infinity, exitLeft: true, exitRight: true, bias: 1,
        ahead: 0, blocked: false, priority: false, facing: false, passed: false, canPass: false, motorThreat: false,
        retry: 0, maxSpeed: Infinity, clearance: 0,
        recovery: undefined, leader: undefined, passing: undefined, turn: undefined, gaze: undefined,
      };
      this.states.set(key, o);
      this.arrivals.push(o);
    }
    o.body = body;
    o.frame = this.frame;
    o.order = order;
    // Static props still participate in the sweep and can receive
    // impacts. Their extents and motion stay valid while at rest.
    o.still = (kind === 'wall' || kind === 'pole') && o.spanX > 0 && !o.shock && o.brokenUntil <= this.time &&
      o.goal.x === x && o.goal.z === z && o.goal.angle === angle && !o.vx && !o.vz;
    if (o.still) {
      body.shock = 0;
      if (kind === 'pole') body.broken = false;
      return o;
    }
    o.length = body.length;
    o.width = body.width;
    o.passLane = body.passLane ?? 0;
    o.ownerOf = body.ownerOf;
    o.urgent = !!body.urgent;
    o.disabled = !!body.disabled;
    const style = body.style;
    o.reckless = style === 'reckless';
    o.outlook = style === 'reckless' ? 0.28 : style === 'impatient' ? 0.67 : style === 'cautious' ? 1.7 : 1.15;
    o.dx = dt ? (x - o.goal.x) / dt : 0;
    o.dz = dt ? (z - o.goal.z) / dt : 0;
    o.routeTurn = angle === o.goal.angle ? 0 : wrap(angle - o.goal.angle);
    o.goal.x = x;
    o.goal.z = z;
    o.goal.angle = angle;
    o.shock = o.shock > 0.0001 ? o.shock * decay : 0;
    o.alarm = Math.max(0, o.alarm - dt);
    o.yielding = Math.max(0, o.yielding - dt);
    o.evade = Math.max(0, o.evade - dt);
    o.siren = Math.max(0, o.siren - dt);
    o.watch = Math.max(0, o.watch - dt);
    o.social = Math.max(0, o.social - dt);
    o.sidestep = 0;
    if (o.watch <= 0) o.gaze = undefined;
    o.thinkAt -= dt;
    if (o.retry) o.retry = Math.max(0, o.retry - dt);
    if (o.passing && o.thinkAt <= 0) {
      const leader = this.states.get(o.passing);
      if (!leader || !o.lane || (leader.x - o.x) * o.c + (leader.z - o.z) * o.s < -o.length - 1.5) {
        o.passed = !!o.lane;
        o.lane = 0;
        o.passing = undefined;
        o.retry = 2;
      }
    }
    o.inspect = (kind === 'car' || kind === 'bike') && !o.disabled && (body.pushed || !!o.recovery ||
      ((o.thinkAt <= 0 || o.trapped > 0 || o.alarm > 0) && Math.abs(o.vx) + Math.abs(o.vz) < 3));
    o.obstacle = false;
    o.frontGap = o.rearGap = Infinity;
    o.facing = false;
    o.exitLeft = o.exitRight = true;
    o.leader = undefined;
    if (!o.passLane) o.passed = false;
    o.ahead = kind === 'bike' ? 7 : 20;
    o.blocked = o.priority = o.left = o.right = false;
    o.risk = o.avoidX = o.avoidZ = 0;
    o.clearance = 0;
    o.maxSpeed = Infinity;
    o.canPass = o.motorThreat = false;
    if (!o.massInv) {
      o.vx = o.dx;
      o.vz = o.dz;
    }
    o.spanX = extent(o, 1, 0);
    o.spanZ = extent(o, 0, 1);
    o.edge = o.x - o.spanX;
    return o;
  }
  // `fixtures` are the bodies that stand in the same place every frame. One
  // that is still, and is the same object as last time, is not looked at again.
  step(time: number, bodies: Body[], grip = 1, fixtures: Body[] = []) {
    const elapsed = time - this.time;
    const reset = elapsed < 0 || elapsed > 0.6;
    const objects = this.objects;
    if (reset) {
      this.states.clear();
      this.impact = undefined;
      objects.length = this.fixed.length = 0;
    }
    const dt = reset ? 0 : elapsed;
    this.time = time;
    this.frame++;
    const decay = Math.exp(-dt * 1.8);
    for (let i = 0; i < bodies.length; i++) this.enter(bodies[i], i, dt, decay);
    this.fixed.length = fixtures.length;
    for (let i = 0; i < fixtures.length; i++) {
      const o = this.fixed[i];
      if (o?.still && o.body === fixtures[i]) o.frame = this.frame;
      else this.fixed[i] = this.enter(fixtures[i], LISTED_LAST + i, dt, decay);
    }
    this.arrange();
    this.sweep(dt);
    const { movers, pairs } = this;
    for (const o of movers) react(o, dt, grip, this.events);
    const steps = Math.max(1, Math.ceil(dt * 40)),
      h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (const o of movers) {
        if (!o.vx && !o.vz && !o.lift && !o.incline) continue;
        o.x += o.vx * h;
        o.z += o.vz * h;
        if (o.kind === 'car' && (o.lift || o.incline || (this.events.ramp &&
            Math.abs(o.x - originX(this.events.ramp)) < 2 && this.events.ramp * o.vz > 0))) {
          fly(o, o.x, o.z, o.vz, this.events.ramp, h);
        }
      }
      for (let pass = 0; pass < 3; pass++) {
        let overlap = false;
        for (let j = 0; j < pairs.length; j += 2) {
          const a = pairs[j], b = pairs[j + 1];
          if (a.lift || b.lift) {
            const lower = a.lift < b.lift ? a.kind : b.kind;
            const height = lower === 'crate' ? 0.85 : lower === 'bus' ? 3.3 :
              lower === 'wall' || lower === 'pole' ? 8 : 1.7;
            if (Math.abs(a.lift - b.lift) > height) continue;
          }
          const hit = contact(a, b);
          if (!hit) continue;
          const { depth, nx, nz } = hit;
          overlap = true;
          const total = a.massInv + b.massInv,
            fa = a.massInv / total,
            fb = b.massInv / total;
          a.x -= nx * depth * fa;
          a.z -= nz * depth * fa;
          b.x += nx * depth * fb;
          b.z += nz * depth * fb;
          const speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (speed <= 0) continue;
          const riders = a.kind === 'bike' && b.kind === 'bike';
          const impulse = speed * (riders ? 1 : 1.12);
          a.vx -= nx * impulse * fa;
          a.vz -= nz * impulse * fa;
          b.vx += nx * impulse * fb;
          b.vz += nz * impulse * fb;
          if (riders || speed < 0.36) continue;
          const pole = a.kind === 'pole' ? a : b.kind === 'pole' ? b : undefined;
          if (pole && speed > 5 && pole.brokenUntil <= time) {
            pole.brokenUntil = time + 48;
            if (pole.body.circuit) this.events.tripBreaker(pole.body.circuit, time);
          }
          strike(a, -nx, -nz, speed);
          strike(b, nx, nz, speed);
          for (const o of [a, b]) {
            if (!o.still) continue;
            o.still = false;
            movers.push(o);
          }
          if (!this.impact || time - this.impact.time > 1.8 || speed > this.impact.speed) {
            this.impact = {
              angle: Math.atan2(nz, nx),
              x: a.x + nx * extent(a, nx, nz),
              z: a.z + nz * extent(a, nx, nz),
              speed,
              time,
              a: a.key,
              b: b.key,
            };
          }
        }
        // A pass with no contacts changed no positions or velocities.
        // The next possible contact is after the next integration step.
        if (!overlap) break;
      }
    }
    for (const o of movers) {
      const a = o.body;
      a.x = o.x;
      a.z = o.z;
      a.angle = o.angle;
      a.shock = o.shock;
      if (o.kind === 'pole') a.broken = o.brokenUntil > time;
      if (o.kind === 'car') {
        a.lift = o.lift;
        a.incline = o.incline;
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
          o.lean += clamp((lean - o.lean) * (1 - Math.exp(-7 * dt)), dt * 0.86);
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
}
