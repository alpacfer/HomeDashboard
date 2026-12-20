import type { Pose } from './street-traffic';
import type { Ride } from './street-chassis';

type Kind = 'car' | 'parked' | 'bus' | 'walker' | 'bike' | 'pole' | 'wall';
export type Body = Pose & {
  key: string;
  kind: Kind;
  length: number;
  width: number;
  style?: string;
  ownerOf?: string;
  ride?: Ride;
  pitch?: number;
  roll?: number;
  pivot?: number;
  reaction?: 'brake' | 'dodge' | 'watch' | 'impact';
  shock?: number;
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
type ObjectState = State & {
  body: Body;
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
  maxSpeed?: number;
  gaze?: number;
  canPass?: boolean;
  motorThreat?: boolean;
  left: boolean;
  right: boolean;
};
export type Impact = { angle: number; x: number; z: number; speed: number; time: number; a: string; b: string };
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const vulnerable = (a: Body) => a.kind === 'walker' || a.kind === 'bike';
const weights = { car: 1, parked: 0.23, bike: 3, walker: 4, bus: 0, pole: 0, wall: 0 };
function extent(o: ObjectState, x: number, z: number) {
  return (Math.abs(o.c * x + o.s * z) * o.body.length + Math.abs(o.s * x - o.c * z) * o.body.width) * 0.5;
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
  const kind = a.body.kind;
  if (kind !== 'car' && !vulnerable(a.body)) return;
  const person = kind === 'walker',
    bike = kind === 'bike';
  const x = b.x - a.x,
    z = b.z - a.z;
  const forward = x * a.c + z * a.s,
    side = z * a.c - x * a.s;
  const reach = extent(b, a.c, a.s) + a.body.length / 2;
  const width = extent(b, -a.s, a.c) + a.body.width / 2;

  if (Math.abs(forward) < reach + 1.7 && Math.abs(side) > width * 0.55 && Math.abs(side) < width + 1.25) {
    if (side > 0) a.right = true;
    else a.left = true;
  }
  if (b.shock > 0.09 && x * x + z * z < 64 && a.shock < 0.02) {
    if (person) a.gaze = Math.atan2(z, x);
    else if (forward > 0 && Math.abs(side) < width + 2.6 && a.risk < 0.23) {
      a.risk = 0.23;
      a.avoidX = 0;
      a.avoidZ = 0;
    }
  }
  if ((person || bike) && b.body.kind !== 'car' && b.body.kind !== 'bus' && b.body.kind !== 'bike') return;
  if (person && b.body.kind === 'bus') return; // People step through the doors.

  const vx = a.vx - b.vx,
    vz = a.vz - b.vz;

  const speed = a.vx * a.c + a.vz * a.s;
  if (!person && !bike && forward * (speed < 0 ? -1 : 1) < 0) return;
  // Match a slower vehicle even after relative speed reaches zero.
  if (
    kind === 'car' &&
    forward > 0 &&
    Math.abs(side) < width - 0.1 &&
    (b.body.kind === 'car' || b.body.kind === 'bus' || b.body.kind === 'parked') &&
    (a.body.style !== 'reckless' || a.shock > 0.01 || speed < 2)
  ) {
    const gap = Math.max(0, forward - reach - 0.56);
    const leader = Math.max(0, b.vx * a.c + b.vz * a.s);
    a.maxSpeed = Math.min(a.maxSpeed ?? Infinity, leader + Math.sqrt(9 * gap));
  }
  const outlook =
    a.body.style === 'reckless' ? 0.28 : a.body.style === 'impatient' ? 0.67 : a.body.style === 'cautious' ? 1.7 : 1.15;
  // A tangent is only a short-range prediction on a winding driveway.
  const horizon = b.body.kind === 'wall' ? Math.min(0.42, outlook) : outlook;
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
  if (b.body.kind === 'wall' && Math.abs(speed) < 0.2) return;
  const risk = 1 - start / horizon;
  if (risk <= a.risk) return;
  a.risk = risk;
  a.motorThreat = (b.body.kind === 'car' || b.body.kind === 'bus') && Math.abs(b.vx) + Math.abs(b.vz) > 1;
  a.canPass = !person && (b.body.kind === 'pole' || (b.body.kind === 'parked' && Math.abs(side) > width * 0.65));
  if (person) {
    // Step perpendicular to the oncoming vehicle, towards the nearer edge.
    const away = x * b.s - z * b.c >= 0 ? 1 : -1;
    a.avoidX = -away * b.s;
    a.avoidZ = away * b.c;
    a.gaze = Math.atan2(z, x);
  } else {
    const away = side > 0 ? -1 : 1;
    a.avoidX = -a.s * away;
    a.avoidZ = a.c * away;
  }
}

function react(o: ObjectState, dt: number, grip: number) {
  const a = o.body,
    person = a.kind === 'walker',
    bike = a.kind === 'bike';
  if (!o.massInv) return;
  const parked = a.kind === 'parked';
  const errorX = o.goal.x - o.dx * dt - o.x,
    errorZ = o.goal.z - o.dz * dt - o.z;
  const correction = Math.min(1.7, (person ? 1.1 : bike ? 2 : 3) / Math.max(0.01, Math.hypot(errorX, errorZ)));
  let x = parked ? 0 : o.dx + errorX * correction,
    z = parked ? 0 : o.dz + errorZ * correction;
  const pace = Math.hypot(x, z);
  // Late steering carries a driver wide through a tight turn. At road
  // speed, lateral demand increases with the square of speed.
  if (a.style === 'reckless' && a.ride && o.alarm === 0 && pace > 0.1) {
    const slip = clamp(a.ride.curvature * (pace < 4 ? 5.8 : pace * pace * 0.19), 1.95);
    x += o.s * slip;
    z -= o.c * slip;
  }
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
      const step = brake * (person ? 2.45 : bike ? 1.55 : o.canPass ? 1.85 : 1.1);
      x += step * o.avoidX;
      z += step * o.avoidZ;
      a.reaction = 'dodge';
    }
  } else if (o.yielding > 0) {
    a.reaction = 'brake';
    x = 0;
    z = 0;
  } else if (person && o.gaze !== undefined) {
    a.reaction = 'watch';
    x *= 0.35;
    z *= 0.35;
  }
  if (o.maxSpeed !== undefined) {
    const excess = x * o.c + z * o.s - o.maxSpeed;
    if (excess > 0) {
      x -= o.c * excess;
      z -= o.s * excess;
      a.reaction ??= 'brake';
    }
  }
  // Traction bounds the change in velocity. Late braking can overshoot
  // even a perfectly safe route. Parked wheels dissipate an impulse.
  const change = Math.hypot(x - o.vx, z - o.vz);
  const limit = parked ? 3.5 : person ? 13 : bike ? 9 : a.style === 'reckless' ? 6.4 : 13;
  const fraction = Math.min(1, (limit * (person ? 1 : grip) * dt) / Math.max(0.001, change));
  o.vx += (x - o.vx) * fraction;
  o.vz += (z - o.vz) * fraction;
  const heading = person && o.gaze !== undefined ? o.gaze : parked ? o.angle : o.goal.angle;
  const steering =
    person || parked
      ? 0
      : clamp(((o.vz - o.dz) * o.c - (o.vx - o.dx) * o.s) / Math.max(3, pace), 0.32) *
        (o.vx * o.c + o.vz * o.s < 0 ? -1 : 1);
  o.angle += clamp(wrap(heading + steering - o.angle), (person ? 5 : 1.45) * dt) + o.yaw * dt;
  o.yaw *= Math.exp(-4 * dt);
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}

function strike(o: ObjectState, nx: number, nz: number, speed: number) {
  o.shock = Math.max(o.shock, Math.min(1, speed * 0.32));
  o.kickX = nx * o.shock;
  o.kickZ = nz * o.shock;
  if (!o.massInv) return;
  o.body.reaction = 'impact';
  o.alarm = Math.max(o.alarm, Math.min(2.4, 0.28 + speed * 0.18));
  o.yaw += clamp((nz * o.c - nx * o.s) * speed * 0.12, 0.68);
}

export class StreetPhysics {
  private states = new Map<string, State>();
  private time = -Infinity;
  impact?: Impact;
  step(time: number, bodies: Body[], grip = 1) {
    const elapsed = time - this.time;
    const reset = elapsed < 0 || elapsed > 0.6;
    if (reset) {
      this.states.clear();
      this.impact = undefined;
    }
    const dt = reset ? 0 : elapsed;
    this.time = time;
    const next = new Map<string, State>();
    const objects: ObjectState[] = bodies.map((body) => {
      const { x, z, angle, key, kind } = body;
      body.reaction = undefined;
      const goal = { x, z, angle };
      const prev = this.states.get(key);
      const old = prev && Math.hypot(prev.goal.x - x, prev.goal.z - z) < 1 + dt * 28 ? prev : undefined;
      const dx = old && dt ? (x - old.goal.x) / dt : 0,
        dz = old && dt ? (z - old.goal.z) / dt : 0;
      const o: ObjectState = {
        x: old?.x ?? x,
        z: old?.z ?? z,
        angle: old?.angle ?? angle,
        goal,
        body,
        vx: old?.vx ?? Math.cos(angle) * (body.ride?.speed ?? 0),
        vz: old?.vz ?? Math.sin(angle) * (body.ride?.speed ?? 0),
        shock: (old?.shock ?? 0) * Math.exp(-dt * 1.8),
        alarm: Math.max(0, (old?.alarm ?? 0) - dt),
        yielding: Math.max(0, (old?.yielding ?? 0) - dt),
        kickX: old?.kickX ?? 0,
        kickZ: old?.kickZ ?? 0,
        spin: old?.spin ?? 0,
        yaw: old?.yaw ?? 0,
        c: Math.cos(old?.angle ?? angle),
        s: Math.sin(old?.angle ?? angle),
        massInv: weights[kind],
        spanX: 0,
        spanZ: 0,
        radius: Math.hypot(body.length, body.width) / 2,
        dx,
        dz,
        risk: 0,
        avoidX: 0,
        avoidZ: 0,
        left: false,
        right: false,
      };
      if (!o.massInv) {
        o.vx = dx;
        o.vz = dz;
      }

      o.spanX = extent(o, 1, 0);
      o.spanZ = extent(o, 0, 1);
      next.set(key, o);
      return o;
    });
    this.states = next;
    // Sweep along x once. Only nearby pairs can meet during this frame.
    objects.sort((a, b) => a.x - a.spanX - b.x + b.spanX);
    const pairs: ObjectState[] = [];
    for (let i = 0; i < objects.length; i++) {
      const a = objects[i];
      for (let j = i + 1; j < objects.length; j++) {
        const b = objects[j];
        const gap = b.x - a.x - a.spanX - b.spanX;
        if (gap > 22) break;
        if (!a.massInv && !b.massInv) continue;

        if (a.body.ownerOf === b.body.key || b.body.ownerOf === a.body.key) continue;
        const lateral = Math.abs(a.z - b.z) - a.spanZ - b.spanZ;
        if (lateral > 22) continue;
        notice(a, b);
        notice(b, a);
        if (a.body.kind !== 'car' && b.body.kind !== 'car' && a.body.kind !== 'parked' && b.body.kind !== 'parked')
          continue;
        if ((vulnerable(a.body) && b.body.kind === 'parked') || (vulnerable(b.body) && a.body.kind === 'parked'))
          continue;
        if (gap <= 1 + dt * 40 && lateral <= 1 + dt * 40) pairs.push(a, b);
      }
    }
    for (const o of objects) react(o, dt, grip);
    const steps = Math.max(1, Math.ceil(dt * 40)),
      h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (const o of objects) {
        o.x += o.vx * h;
        o.z += o.vz * h;
      }
      for (let pass = 0; pass < 3; pass++) {
        let overlap = false;
        for (let j = 0; j < pairs.length; j += 2) {
          const a = pairs[j],
            b = pairs[j + 1],
            hit = contact(a, b);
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
          const impulse = speed * 1.12;
          a.vx -= nx * impulse * fa;
          a.vz -= nz * impulse * fa;
          b.vx += nx * impulse * fb;
          b.vz += nz * impulse * fb;
          if (speed < 0.36) continue;
          strike(a, -nx, -nz, speed);
          strike(b, nx, nz, speed);
          if (!this.impact || time - this.impact.time > 1.8 || speed > this.impact.speed) {
            this.impact = {
              angle: Math.atan2(nz, nx),
              x: a.x + nx * extent(a, nx, nz),
              z: a.z + nz * extent(a, nx, nz),
              speed,
              time,
              a: a.body.key,
              b: b.body.key,
            };
          }
        }
        // A pass with no contacts changed no positions or velocities.
        // The next possible contact is after the next integration step.
        if (!overlap) break;
      }
    }
    for (const o of objects) {
      const a = o.body;
      a.x = o.x;
      a.z = o.z;
      a.angle = o.angle;
      a.shock = o.shock;
      const forward = o.vx * o.c + o.vz * o.s;
      if (a.ride) {
        o.spin += (forward - a.ride.speed) * dt;
        a.ride.distance += o.spin;
        a.ride.speed = forward;
        a.ride.pitch += 0.075 * o.shock * (o.kickX * o.c + o.kickZ * o.s);
        if (a.reaction === 'dodge') {
          const lateral = o.avoidZ * o.c - o.avoidX * o.s;
          a.ride.curvature += 0.14 * lateral * o.risk;
          a.ride.roll += (a.kind === 'bike' ? -0.18 : 0.065) * lateral * o.risk;
        }
        a.ride.roll += 0.12 * o.shock * (o.kickZ * o.c - o.kickX * o.s);
      }
      if (o.shock > 0.005 && !a.ride) {
        const tilt = a.kind === 'pole' ? 0.14 : a.kind === 'walker' ? 0.52 : 0.075;
        a.pivot = 0.001;
        a.pitch = -tilt * o.shock * (o.kickX * o.c + o.kickZ * o.s);
        a.roll = -tilt * o.shock * (o.kickZ * o.c - o.kickX * o.s);
      }
    }
  }
}
