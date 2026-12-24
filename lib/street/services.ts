import { blank, createBody, createRide, type Body, type Impact } from './physics';
import { localPose } from './platform';
import { CROSS, EAST, NORTH, WEST, roadPose, type Pose } from './traffic';

export type Service = 'police' | 'ambulance' | 'tow';
type Road = 'west' | 'east' | 'bridge' | 'north';
type Route = { road: Road; dir: number };
type Load = Pose & { key: string; paint?: number; service?: Service };
type Pickup = { load: Load; altitude: number; approach: number; loaded?: number };
type Cleanup = { load: Load; worker: Body; home: Pose; since: number; carried?: number };
type Incident = {
  car: Body;
  since: number;
  severe: boolean;
  mechanic?: Body;
  home?: Pose;
  work: number;
  stalled: number;
  best: number;
  towAttempt?: boolean;
  assistUntil?: number;
  pushTime?: number;
  repairDelay?: number;
  route?: Route;
  lane: number;
};
type Call = Route & {
  role: Service;
  key: string;
  target: string;
  started: number;
  phase: 'respond' | 'attend' | 'leave';
  point: Pose;
  // The unit of this frame, and the one of the frame before, which is the next.
  unit: Body;
  spare: Body;
  lane: number;
  steerTo: number;
  progress: number;
  speed: number;
  work: number;
  stalled: number;
  changeAfter: number;
  wreck?: Body;
  loaded?: number;
  medic?: Body;
  returning?: boolean;
  side?: number;
};

function position(route: Route, progress: number, lane: number, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const { dir, road } = route;
  if (road === 'west' || road === 'east') {
    out.x = (road === 'east' ? EAST : 0) - dir * lane;
    out.z = progress * dir;
    out.angle = dir * Math.PI / 2;
    return out;
  }
  roadPose(progress * dir, lane * dir, road === 'north', out);
  if (dir < 0) out.angle += Math.PI;
  return out;
}
// Where somebody has to be next, for as long as it takes to read it.
const goalpost: Pose = { x: 0, z: 0, angle: 0 };
// Somebody on foot who belongs to the services.
function helper(key: string, at: Pose, length: number, width: number, ownerOf?: string) {
  const body = createBody(key, 'walker', length, width);
  body.x = at.x;
  body.z = at.z;
  body.angle = at.angle;
  body.ownerOf = ownerOf;
  return body;
}
// A car that lasts longer than a frame, with wheels of its own.
function vehicle(key: string, at: Pose, length: number, width: number, paint: number) {
  const body = createBody(key, 'car', length, width);
  body.x = at.x;
  body.z = at.z;
  body.angle = at.angle;
  body.paint = paint;
  body.style = 'steady';
  body.ride = createRide();
  return body;
}

function along({ road, dir }: Route, p: Pose) {
  if (road === 'west' || road === 'east') return p.z * dir;
  if (road === 'north') {
    const bend = p.x < 0 ? -40 : 125;
    const angle = p.x < -40 ? 0.41 : p.x > 125 ? -0.72 : 0;
    return (bend + (p.x - bend) * Math.cos(angle) + (p.z - NORTH) * Math.sin(angle)) * dir;
  }
  const angle = p.x < 0 ? WEST : CROSS;
  return (p.x * Math.cos(angle) + p.z * Math.sin(angle)) * dir;
}

// Project incidents onto the closest road, favouring the vehicle's
// original heading near a junction. Never take a shortcut across the cut.
function routeTo(p: Pose): Route | undefined {
  const dir = Math.cos(p.angle) > 0 ? 1 : -1;
  const vertical = Math.abs(Math.sin(p.angle)) > 0.8;
  const x = Math.min(Math.abs(p.x), Math.abs(p.x - EAST));
  const cross = Math.abs(p.z - p.x * Math.tan(p.x < 0 ? WEST : CROSS));
  const north = Math.abs(p.z - NORTH - (p.x < -40 ? (p.x + 40) * Math.tan(0.41) :
    p.x > 125 ? (p.x - 125) * Math.tan(-0.72) : 0));
  if (x < 10 && (vertical || x < Math.min(cross, north)))
    return p.x < EAST / 2 ? { road: 'west', dir: 1 } : { road: 'east', dir: -1 };
  if (cross < 12) return { road: 'bridge', dir };
  if (north < 9) return { road: 'north', dir };
}
const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const dual = (r: Route) => r.road === 'west' || r.road === 'east';
function nearestLane(route: Route | undefined, car: Body) {
  if (!route || !dual(route)) return 1.75;
  return ((route.road === 'east' ? EAST : 0) - car.x) * route.dir > 1.75 ? 3.5 : 0;
}
const find = (bodies: Body[], key: string) => bodies.find(a => a.key === key);
// A car as the last frame left it. `due` until somebody of this frame has its key.
type Sighting = { body: Body; due: boolean };

// One unit of each kind. Only dispatch and route selection run at 5 Hz.
// Steering, braking, contact and momentum use the regular vehicle solver.
export class Services {
  readonly calls = new Map<Service, Call>();
  readonly pickups = new Map<string, Pickup>();
  readonly props = new Map<string, Load>();
  readonly cleanup = new Map<string, Cleanup>();
  ramp?: { load: Load; since: number };
  readonly incidents = new Map<string, Incident>();
  // A loaded car can still have a scheduled trip. Retire that identity
  // until its trip ends, even if the truck has already left the map.
  readonly retired = new Set<string>();
  // The cars of the last frame that still have to turn up in this one, in order,
  // and everybody met of late by name. A new map for each frame would be the
  // largest thing that this class throws away.
  private readonly missing: Sighting[] = [];
  private waiting = 0;
  private readonly sightings = new Map<string, Sighting>();
  private diverted = new Set<Road>();
  private last = -Infinity;
  private next = 0;
  private lastImpact = -Infinity;
  private thinkTime = 0;
  private nextLift = 0;
  private nextHelper = 0;
  private cooldown = { police: 0, tow: 0, ambulance: 0 };

  prepare(t: number) {
    if (t < this.last || t - this.last > 0.6) {
      if (t < this.last) {
        this.nextLift = t;
        this.nextHelper = t;
        this.calls.clear();
        this.incidents.clear();
        this.pickups.clear();
        this.props.clear();
        this.cleanup.clear();
        this.ramp = undefined;
        this.retired.clear();
        this.sightings.clear();
        this.waiting = 0;
        this.diverted.clear();
      } else if (this.calls.get('police')?.phase === 'leave') this.calls.delete('police');
      this.cooldown = { police: 0, tow: 0, ambulance: 0 };
      this.lastImpact = -Infinity;
      this.next = t;
      this.thinkTime = t;
    }
    const dt = Math.max(0, Math.min(0.6, t - this.last));
    this.last = t;
    for (const [key, task] of this.cleanup) {
      const { worker, load, home } = task;
      const goal = task.carried === undefined ? load : home;
      const dx = goal.x - worker.x, dz = goal.z - worker.z;
      const gap = Math.hypot(dx, dz);
      if (task.carried !== undefined && gap < 0.4) {
        this.cleanup.delete(key);
        continue;
      }
      if (task.carried === undefined && gap < 1.05) task.carried = t;
      if (t - (task.carried ?? task.since) > 60 && t >= this.nextLift) {
        // A crew blocked on its way back sets the load down at its
        // actual position. Keep the crate in contacts until lifted.
        if (task.carried !== undefined) Object.assign(load, localPose(worker, 0.8, 0), { y: 0.105 });
        this.recover(load);
        this.nextLift = t + 30;
        this.cleanup.delete(key);
        continue;
      }
      if (task.carried !== undefined && t - task.carried < 0.6) continue;
      if (gap > 0.01) {
        const step = Math.min(gap, dt * (task.carried === undefined ? 1.65 : 1.15));
        worker.angle = Math.atan2(dz, dx);
        worker.x += dx * step / gap;
        worker.z += dz * step / gap;
      }
    }
    for (const [key, flight] of this.pickups) {
      if (flight.approach > 0) flight.approach = Math.max(0, flight.approach - dt * 6);
      else {
        if (!flight.altitude && dt) {
          if (this.incidents.delete(key)) this.retired.add(key);
          const role = flight.load.service;
          if (role && this.calls.get(role)?.key === key) {
            this.calls.delete(role);
            this.cooldown[role] = t + 8;
          }
        }
        flight.altitude += dt * Math.min(12, 1.65 + flight.altitude);
        if (flight.altitude > 75) this.pickups.delete(key);
      }
    }
    for (const [key, job] of this.incidents) {
      const { car, mechanic, route } = job;
      car.pushed = false;
      if (mechanic) {
        const helping = !car.disabled && t < (job.assistUntil ?? 0) && job.stalled > 0;
        const goal = helping ? localPose(car, car.length / 2 + 0.55, 0, Math.PI, goalpost) : car.disabled ? car : job.home!;
        const dx = goal.x - mechanic.x, dz = goal.z - mechanic.z;
        const gap = Math.hypot(dx, dz);
        const step = Math.min(1.8 * dt, Math.max(0, gap - (car.disabled ? 1.65 : 0)));
        if (gap > 0.01) {
          mechanic.angle = Math.atan2(dz, dx);
          mechanic.x += dx * step / gap;
          mechanic.z += dz * step / gap;
        }
        if (helping && gap < 0.25) {
          mechanic.angle = goal.angle;
          car.pushed = true;
          job.pushTime = (job.pushTime ?? 0) + dt;
          if (job.pushTime >= 3) job.assistUntil = t;
        }
        if (!helping && !car.disabled && gap < 0.5) job.mechanic = undefined;
      }
      if (!car.disabled) {
        if (Math.abs(car.z) > 250 || Math.abs(car.x - 24) > 250) {
          this.incidents.delete(key);
          this.retired.add(key);
          continue;
        }
        // A queue inching forward is healthy. Rocking back and forth
        // against the same obstruction is not progress.
        const progress = route ? along(route, car) : car.x * Math.cos(car.angle) + car.z * Math.sin(car.angle);
        if (progress >= job.best + 1) {
          job.best = progress;
          job.stalled = 0;
          job.towAttempt = undefined;
          job.assistUntil = undefined;
        } else job.stalled += dt;
        if (route) {
          const goal = position(route, along(route, car) + 1.5, job.lane, goalpost);
          car.laneError = (goal.z - car.z) * Math.cos(goal.angle) - (goal.x - car.x) * Math.sin(goal.angle);
          // Keep the solver's target within one step even off the road.
          const scale = Math.min(1, dt * 10 / Math.max(0.01, Math.sqrt(distance2(car, goal))));
          car.x += (goal.x - car.x) * scale;
          car.z += (goal.z - car.z) * scale;
          car.angle = goal.angle;
        } else {
          car.x += Math.cos(car.angle) * dt * 8;
          car.z += Math.sin(car.angle) * dt * 8;
        }
      }
      car.ride!.distance += car.ride!.speed * dt;
      car.ride!.roll = car.ride!.pitch = 0;
    }
    for (const call of this.calls.values()) {
      // Keep the intended pose close to the actual bumper in a queue.
      const actual = along(call, call.unit);
      const old = call.progress;
      call.progress += Math.min(call.speed * dt, Math.max(0, actual + 3 - old));
      call.lane += Math.max(-2 * dt, Math.min(2 * dt, call.steerTo - call.lane));
      const last = call.unit, next = call.spare;
      const ride = last.ride!, wheels = next.ride!;
      blank(next);
      position(call, call.progress, call.lane, next);
      next.key = call.key;
      next.service = call.role;
      next.kind = 'car';
      next.length = last.length;
      next.width = last.width;
      next.paint = last.paint;
      next.style = 'steady';
      next.ride = wheels;
      wheels.speed = call.speed;
      wheels.distance = call.progress;
      wheels.pitch = wheels.roll = wheels.curvature = 0;
      next.urgent = call.phase !== 'leave';
      next.pursuit = call.role === 'police' && call.phase === 'respond' ? call.target : undefined;
      next.cruise = call.speed;
      call.unit = next;
      call.spare = last;
      if (call.medic && call.phase === 'attend') {
        const { medic, point, unit } = call;
        const doorX = unit.x - Math.sin(unit.angle) * call.side!;
        const doorZ = unit.z + Math.cos(unit.angle) * call.side!;
        const dx = (call.returning ? doorX : point.x) - medic.x;
        const dz = (call.returning ? doorZ : point.z) - medic.z;
        const gap = Math.hypot(dx, dz);
        const step = Math.min(1.95 * dt, Math.max(0, gap - (call.returning ? 0 : 1.65)));
        if (gap > 0.01) {
          medic.x += dx * step / gap;
          medic.z += dz * step / gap;
          medic.angle = Math.atan2(dz, dx);
        }
      }
      if (call.speed > 4 && Math.abs(ride.speed) < 0.8) call.stalled += dt;
      else call.stalled = 0;
    }
  }

  private send(role: Service, target: Body, t: number, bodies: Body[]) {
    if (this.calls.has(role) || t < this.cooldown[role] || target.service) return;
    const route = routeTo(target);
    if (!route || Math.abs(target.z) > 143 || Math.abs(target.x - 24) > 126) return;
    const point = { x: target.x, z: target.z, angle: target.angle };
    let lane = dual(route) ? (role === 'ambulance' ? 0 : 3.5) : 1.75;
    if (role === 'tow') {
      // Approach along the clearer lane. On two-way streets the truck
      // can arrive from beyond the wreck instead of joining its queue.
      const alternate = dual(route) ? route : { ...route, dir: -route.dir };
      const otherLane = dual(route) ? 0 : lane;
      const congestion = (road: Route, offset: number) => {
        const end = along(road, target);
        let count = 0;
        for (const b of bodies) {
          if (b === target || (b.kind !== 'car' && b.kind !== 'bus' && b.kind !== 'parked')) continue;
          const d = along(road, b);
          if (d < end && d > end - 75 && distance2(position(road, d, offset), b) < 6.25) count++;
        }
        return count;
      };
      if (congestion(alternate, otherLane) < congestion(route, lane)) {
        route.dir = alternate.dir;
        lane = otherLane;
      }
    }
    let progress = along(route, point) - (role === 'police' ? 38 : role === 'ambulance' ? 69 : 95);
    let p = position(route, progress, lane);
    for (let i = 0; i < 6; i++) {
      if (!bodies.some(b => b.kind !== 'wall' && distance2(b, p) < (4 + b.length / 2) ** 2)) break;
      if (i === 5) return;
      progress -= 11;
      p = position(route, progress, lane);
    }
    const key = role + ':' + t;
    const speed = role === 'tow' ? 12 : 18;
    const police = role === 'police';
    const create = () => vehicle(key, p, police ? 4.24 : 6.25, police ? 1.86 : 2.36, police ? 14 : 15);
    const unit = create(), spare = create();
    unit.service = role;
    unit.urgent = true;
    unit.cruise = unit.ride!.speed = speed;
    unit.ride!.distance = progress;
    const call: Call = { ...route, role, key, started: t, target: target.key, point, unit, spare, lane, steerTo: lane, progress,
      speed, work: 0, phase: 'respond', stalled: 0, changeAfter: t };
    if (role === 'tow') call.wreck = target;
    this.calls.set(role, call);
  }

  clearProp(load: Load, t: number) {
    if (load.key === 'ramp') {
      this.ramp = { load, since: t };
      return;
    }
    // Work from the nearer edge so a spill in the kerb lane can't
    // prevent the opposite crew from opening the other lane.
    const west = load.x < EAST / 2;
    const centre = west ? 0 : EAST;
    const side = west ? 1 : -1;
    const x = centre + side * ((load.x - centre) * side > -2 ? 3.8 : -10);
    const home = { x, z: load.z, angle: x < load.x ? 0 : Math.PI };
    const worker = helper('porter:' + load.key, home, 0.46, 0.55);
    this.cleanup.set(load.key, { worker, load, home, since: t });
  }

  private recover(load: Load, loaded?: number) {
    if (!this.pickups.has(load.key)) {
      this.pickups.set(load.key, { load, loaded, altitude: 0, approach: 18 });
    }
  }

  private retain(body: Body, t: number, damage: number) {
    const route = routeTo(body);
    const car = vehicle(body.key, body, body.length, body.width, body.paint ?? 0);
    car.disabled = damage > 0;
    car.cruise = 8;
    car.ride!.speed = damage ? 0 : body.ride?.speed ?? 0;
    this.incidents.set(body.key, { car, since: t, severe: damage > 9.5, work: 0, stalled: 0, route,
      best: -Infinity, lane: nearestLane(route, car) });
  }

  // Hand delayed traffic to the live solver before rendering the first
  // frame without a scheduled pose. Never blink out for a frame.
  reconcile(actors: readonly (Pose & { key?: string; kind?: string })[]) {
    // Divert new arrivals upstream of a blocked road. Never remove a
    // driver who has already entered the simulation, even at its edges.
    for (let i = 0; i < actors.length; i++) {
      const { key, kind } = actors[i];
      if (!key) continue;
      const seen = this.sightings.get(key);
      if (seen?.due) {
        seen.due = false;
        continue;
      }
      if (!this.diverted.size || kind !== 'car' || !key.startsWith('stream:') || this.incidents.has(key)) continue;
      const route = routeTo(actors[i]);
      if (route && this.diverted.has(route.road)) this.retired.add(key);
    }
    for (let i = 0; i < this.waiting; i++) {
      const seen = this.missing[i], { body } = seen;
      if (!seen.due) continue;
      seen.due = false;
      if (Math.abs(body.z) < 225 && Math.abs(body.x - 24) < 225 &&
          !this.incidents.has(body.key) && !this.retired.has(body.key)) this.retain(body, this.last, 0);
    }
    this.waiting = 0;
  }

  // Remember a car for the next frame.
  private sight(key: string, body: Body) {
    let seen = this.sightings.get(key);
    if (!seen) this.sightings.set(key, (seen = { body, due: false }));
    seen.body = body;
    if (seen.due) return;
    seen.due = true;
    this.missing[this.waiting++] = seen;
  }

  update(t: number, bodies: Body[], impact?: Impact) {
    // Capture every contact before throttling dispatch. Camera highlights
    // retain only the strongest impact and can miss the rest of a pile-up.
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      if (body.kind !== 'car' || body.service || body.disabled) continue;
      const key = body.key;
      const hit = impact && impact.time === t && (impact.a === key || impact.b === key) ? impact.speed : 0;
      const damage = Math.max(body.impactSpeed ?? 0, hit);
      if (damage > 7 && !body.lift && !this.retired.has(key) && !this.pickups.has(key)) this.retain(body, t, damage);
      else if (!this.incidents.has(key)) this.sight(key, body);
    }
    if (t < this.next) return;
    for (const [key, seen] of this.sightings) if (!seen.due) this.sightings.delete(key);
    const elapsed = t - this.thinkTime;
    this.thinkTime = t;
    this.next = t + 0.19;
    this.diverted.clear();
    const queues = { west: 0, east: 0, north: 0, bridge: 0 };
    for (const job of this.incidents.values()) {
      if (job.route && (job.car.disabled || job.stalled > 6) && ++queues[job.route.road] >= 3)
        this.diverted.add(job.route.road);
    }
    if (impact && impact.time > this.lastImpact && t - impact.time <= 0.6) {
      this.lastImpact = impact.time;
      const a = find(bodies, impact.a), b = find(bodies, impact.b);
      const casualty = a?.kind === 'walker' || a?.kind === 'bike' ? a :
        b?.kind === 'walker' || b?.kind === 'bike' ? b : undefined;
      const car = a?.key.startsWith('stream:') && a.kind === 'car' ? a :
        b?.key.startsWith('stream:') && b.kind === 'car' ? b : undefined;
      if (casualty && impact.speed > 1.5) this.send('ambulance', casualty, t, bodies);
      else if (car && impact.speed > 8) this.send('ambulance', car, t, bodies);
    }
    for (const job of this.incidents.values()) {
      const { car } = job;
      const age = t - job.since;
      if (this.pickups.has(car.key)) continue;
      const truck = this.calls.get('tow');
      const towing = truck?.wreck === car;
      if (towing && t - truck.started < 45 && (car.disabled || job.towAttempt)) {
        if (truck.phase === 'attend') car.disabled = true;
        continue;
      }
      if (towing) {
        truck.wreck = undefined;
        truck.phase = 'leave';
        car.cable = undefined;
        if (job.towAttempt) car.disabled = false;
      }
      // Work on the head of the queue. Give the rest time to follow
      // when a single obstruction clears.
      const waiting = !car.disabled && job.stalled > 14 && bodies.some(b => {
        if (b === car || (b.kind !== 'car' && b.kind !== 'bus')) return false;
        const dx = b.x - car.x, dz = b.z - car.z;
        const c = Math.cos(car.angle), s = Math.sin(car.angle);
        return dx * c + dz * s > 0 && dx * c + dz * s < 5 + (car.length + b.length) / 2 &&
          Math.abs(dz * c - dx * s) < 1.9 && Math.cos(car.angle - b.angle) > 0.7;
      });
      if (waiting) continue;
      if (!car.disabled && !job.mechanic && job.assistUntil === undefined &&
          job.stalled > 14 && job.stalled < 26 && t >= this.nextHelper && Math.abs(car.ride!.speed) < 0.2) {
        const nose = localPose(car, car.length / 2 + 0.55, 0);
        const rear = localPose(car, -car.length / 2 - 1.5, 0);
        const clear = (p: Pose) => !bodies.some(b => b !== car && distance2(b, p) < (b.length / 2 + 0.45) ** 2);
        if (clear(nose) && clear(rear)) {
          job.home = localPose(nose, 0, 5);
          job.mechanic = helper('mechanic:' + car.key, job.home, 0.46, 0.52, car.key);
          job.assistUntil = t + 9;
          job.pushTime = 0;
          this.nextHelper = t + 14;
        }
      }
      if (!car.disabled && Math.abs(car.ride!.speed) > 0.2) continue;
      if (!car.disabled && job.stalled > 35 && !job.towAttempt) {
        this.send('tow', car, t, bodies);
        if (this.calls.get('tow')?.wreck === car) {
          job.towAttempt = true;
          continue;
        }
      }
      if (car.disabled && job.mechanic) job.repairDelay = (job.repairDelay ?? 0) + elapsed;
      if (t >= this.nextLift && (job.stalled > 120 || (car.disabled && (job.repairDelay ?? 0) > 180))) {
        car.disabled = true;
        this.recover(car);
        this.nextLift = t + 30;
        continue;
      }
      if (!car.disabled) continue;
      if (job.severe && !job.mechanic && age < 45) this.send('tow', car, t, bodies);
      if (!job.mechanic && (!job.severe || age >= 45)) {
        const side = car.x < 24 ? -1 : 1;
        const home = job.route && dual(job.route)
          ? { x: (side < 0 ? 0 : EAST) + side * 9, z: car.z + 3, angle: 0 }
          : { x: car.x - 7 * Math.sin(car.angle), z: car.z + 7 * Math.cos(car.angle), angle: car.angle };
        job.home = home;
        job.mechanic = helper('mechanic:' + car.key, home, 0.46, 0.52);
      }
      const aid = this.calls.get('ambulance');
      if (job.mechanic && distance2(job.mechanic, car) < 3.1 ** 2 &&
          (!aid || aid.phase === 'leave' || distance2(aid.point, car) > 36)) {
        job.work += elapsed;
        job.repairDelay = 0;
        if (job.work >= 5) {
          car.disabled = false;
          job.route = routeTo(car);
          job.lane = nearestLane(job.route, car);
          job.best = -Infinity;
          job.stalled = 0;
        }
      }
    }

    if (!this.calls.has('police') && t >= this.cooldown.police) {
      let fastest: Body | undefined, limit = 16;
      for (const b of bodies) {
        if (b.kind !== 'car' || !b.key.startsWith('stream:') || b.disabled || !b.ride) continue;
        const danger = b.ride.speed + (b.style === 'reckless' ? 4 : 0);
        if (danger > limit && Math.abs(b.z) < 108 && Math.abs(b.x - 24) < 95) {
          fastest = b;
          limit = danger;
        }
      }
      if (fastest) this.send('police', fastest, t, bodies);
    }
    for (const call of this.calls.values()) {
      const { unit, role } = call;
      const actual = find(bodies, call.key);
      if (!actual) continue;
      const target = find(bodies, call.target);
      if (role === 'police') {
        if (target && !target.disabled && Math.abs(along(call, target) - along(call, unit)) < 110) {
          // The body itself is somebody else's before the next decision.
          call.point.x = target.x;
          call.point.z = target.z;
          call.point.angle = target.angle;
        } else call.phase = 'leave';
      }
      if (role === 'tow' && call.wreck) call.point = call.wreck;
      const gap = along(call, call.point) - along(call, unit);
      const speed = Math.abs(unit.ride!.speed);
      const range = distance2(unit, call.point);
      const near = range < (role === 'tow' ? 13 ** 2 : 9 ** 2);
      if (call.wreck) call.wreck.cable = undefined;
      if (!call.wreck && !call.medic && (t - call.started > 46 || gap < -12)) call.phase = 'leave';
      if (call.phase === 'respond') {
        const stop = role === 'police' ? 6 : role === 'ambulance' ? 6.6 : 5.7;
        const follow = role === 'police' ? Math.max(0, target?.ride?.speed ?? 0) : 0;
        call.speed = Math.min(role === 'police' ? 25 : role === 'tow' ? 12 : 17,
          follow + Math.sqrt(11 * Math.max(0, gap - stop)));
        if (near && speed < 1.4 && follow < 2) {
          call.phase = 'attend';
          if (role === 'ambulance' && !call.medic) {
            const c = Math.cos(unit.angle), s = Math.sin(unit.angle);
            call.side = ((call.point.z - unit.z) * c - (call.point.x - unit.x) * s > 0 ? 1 : -1) * 1.65;
            call.medic = helper('medic:' + unit.key,
              { x: unit.x - s * call.side, z: unit.z + c * call.side, angle: unit.angle }, 0.44, 0.51, unit.key);
          }
        }
      }
      if (call.phase === 'attend') {
        call.speed = 0;
        if (!call.medic && (!near || speed > 2)) call.phase = 'respond';
        else {
          if (call.medic) {
            // The incident point may be inside the crashed car. Treat
            // from beside its bumper without walking through the body.
            if (distance2(call.medic, call.point) < 3.2 ** 2) call.work += elapsed;
            if (call.work >= 3 || t - call.started > 55) call.returning = true;
            if (call.returning && distance2(call.medic, unit) < 3.8 ** 2) call.phase = 'leave';
          } else if (call.wreck) {
            // Winch toward the truck. Contacts with intervening traffic
            // can prevent the recovery. Wait for medics to finish first.
            const aid = this.calls.get('ambulance');
            if (!aid || aid.phase === 'leave' || distance2(aid.point, call.point) > 36) {
              if (range > 6.3 ** 2) call.wreck.cable = { x: unit.x, z: unit.z, angle: unit.angle };
              else call.work += elapsed;
              if (call.work >= 2 && range <= 6.3 ** 2) {
                call.loaded = call.wreck.paint;
                this.incidents.delete(call.target);
                this.retired.add(call.target);
                call.wreck = undefined;
                call.phase = 'leave';
              }
            }
          } else {
            call.work += elapsed;
            if (call.work >= 4) call.phase = 'leave';
          }
        }
      }
      if (call.phase === 'leave') {
        call.speed = role === 'tow' ? 10 : 14;
        // A blocked exit must not disable dispatch for the rest of the day.
        if (call.stalled > 150 && t >= this.nextLift) {
          this.recover(unit, call.loaded);
          this.nextLift = t + 30;
        }
        const flight = this.pickups.get(unit.key);
        if (flight) {
          call.speed = 0;
          const { x, z, angle, key, paint, service } = unit;
          flight.load = { x, z, angle, key, paint, service };
        }
      }
      // Try the neighbouring lane only when its approach and exit are clear.
      if (dual(call) && call.stalled > 1 && t >= call.changeAfter && call.speed > 4) {
        const lane = 3.5 - call.steerTo;
        const other = position(call, along(call, unit) + 2, lane);
        if (!bodies.some(b => b !== unit && Math.abs(b.x - other.x) < 2.5 &&
            Math.abs(b.z - other.z) < 9 + b.length / 2)) {
          call.steerTo = lane;
          call.changeAfter = t + 3;
        }
      }
      if (call.phase === 'leave' && (Math.abs(unit.z) > 260 || Math.abs(unit.x - 24) > 255)) {
        this.calls.delete(role);
        this.cooldown[role] = t + 8;
      }
    }
  }
}
