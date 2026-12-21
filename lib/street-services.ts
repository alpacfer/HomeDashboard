import type { Body, Impact } from './street-physics';
import { CROSS, EAST, NORTH, WEST, roadPose, type Pose } from './street-traffic';

export type Service = 'police' | 'ambulance' | 'tow';
type Road = 'west' | 'east' | 'bridge' | 'north';
type Route = { road: Road; dir: number };
type Load = Pose & { key: string; paint?: number; service?: Service };
type Pickup = { load: Load; altitude: number; approach: number; loaded?: number };
type Incident = {
  car: Body;
  since: number;
  severe: boolean;
  mechanic?: Body;
  home?: Pose;
  work: number;
  stalled: number;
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
  unit: Body;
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

function position(route: Route, progress: number, lane: number): Pose {
  const { dir, road } = route;
  if (road === 'west' || road === 'east') {
    return { x: (road === 'east' ? EAST : 0) - dir * lane, z: progress * dir, angle: dir * Math.PI / 2 };
  }
  const p = roadPose(progress * dir, lane * dir, road === 'north');
  if (dir < 0) p.angle += Math.PI;
  return p;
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
  const north = Math.abs(p.z - NORTH);
  if (x < 10 && (vertical || x < Math.min(cross, north)))
    return p.x < EAST / 2 ? { road: 'west', dir: 1 } : { road: 'east', dir: -1 };
  if (cross < 12) return { road: 'bridge', dir };
  if (north < 9 && p.x >= -40 && p.x <= 125) return { road: 'north', dir };
}
const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const dual = (r: Route) => r.road === 'west' || r.road === 'east';
const find = (bodies: Body[], key: string) => bodies.find(a => a.key === key);

// One unit of each kind. Only dispatch and route selection run at 5 Hz.
// Steering, braking, contact and momentum use the regular vehicle solver.
export class Services {
  readonly calls = new Map<Service, Call>();
  readonly pickups = new Map<string, Pickup>();
  readonly props = new Map<string, Load>();
  readonly incidents = new Map<string, Incident>();
  // A loaded car can still have a scheduled trip. Retire that identity
  // until its trip ends, even if the truck has already left the map.
  readonly retired = new Set<string>();
  private previous = new Map<string, Body>();
  private last = -Infinity;
  private next = 0;
  private lastImpact = -Infinity;
  private thinkTime = 0;
  private cooldown = { police: 0, tow: 0, ambulance: 0 };

  prepare(t: number) {
    if (t < this.last || t - this.last > 0.6) {
      if (t < this.last) {
        this.calls.clear();
        this.incidents.clear();
        this.pickups.clear();
        this.props.clear();
        this.retired.clear();
        this.previous.clear();
      } else if (this.calls.get('police')?.phase === 'leave') this.calls.delete('police');
      this.cooldown = { police: 0, tow: 0, ambulance: 0 };
      this.lastImpact = -Infinity;
      this.next = t;
      this.thinkTime = t;
    }
    const dt = Math.max(0, Math.min(0.6, t - this.last));
    this.last = t;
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
      if (mechanic) {
        const goal = car.disabled ? car : job.home!;
        const dx = goal.x - mechanic.x, dz = goal.z - mechanic.z;
        const gap = Math.hypot(dx, dz);
        const step = Math.min(1.8 * dt, Math.max(0, gap - (car.disabled ? 1.65 : 0)));
        if (gap > 0.01) {
          mechanic.angle = Math.atan2(dz, dx);
          mechanic.x += dx * step / gap;
          mechanic.z += dz * step / gap;
        }
        if (!car.disabled && gap < 0.5) job.mechanic = undefined;
      }
      if (!car.disabled) {
        if (Math.abs(car.z) > 250 || Math.abs(car.x - 24) > 250) {
          this.incidents.delete(key);
          this.retired.add(key);
          continue;
        }
        const speed = car.ride!.speed;
        job.stalled = Math.abs(speed) < 0.45 ? job.stalled + dt : 0;
        if (route) {
          const goal = position(route, along(route, car) + 1.5, job.lane);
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
      const p = position(call, call.progress, call.lane);
      const ride = call.unit.ride!;
      call.unit = {
        ...p, key: call.key, service: call.role, kind: 'car', length: call.unit.length,
        width: call.unit.width, paint: call.unit.paint, style: 'steady',
        ride: { speed: call.speed, distance: call.progress, pitch: 0, roll: 0, curvature: 0 },
        urgent: call.phase !== 'leave',
        pursuit: call.role === 'police' && call.phase === 'respond' ? call.target : undefined,
        cruise: call.speed,
      };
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
    const lane = dual(route) ? (role === 'ambulance' ? 0 : 3.5) : 1.75;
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
    const unit: Body = {
      ...p, key, kind: 'car', service: role, urgent: true, cruise: speed,
      length: role === 'police' ? 4.24 : 6.25, width: role === 'police' ? 1.86 : 2.36,
      paint: role === 'police' ? 14 : 15, style: 'steady',
      ride: { speed, distance: progress, pitch: 0, roll: 0, curvature: 0 },
    };
    const call: Call = { ...route, role, key, started: t, target: target.key, point, unit, lane, steerTo: lane, progress,
      speed, work: 0, phase: 'respond', stalled: 0, changeAfter: t };
    if (role === 'tow') call.wreck = target;
    this.calls.set(role, call);
  }

  recover(load: Load, loaded?: number) {
    if (!this.pickups.has(load.key)) {
      this.pickups.set(load.key, { load, loaded, altitude: 0, approach: 18 });
    }
  }

  private retain(body: Body, t: number, damage: number) {
    const route = routeTo(body);
    const car: Body = { key: body.key, kind: 'car', paint: body.paint ?? 0,
      x: body.x, z: body.z, angle: body.angle, width: body.width, length: body.length,
      disabled: damage > 0, cruise: 8, style: 'steady',
      ride: { speed: damage ? 0 : body.ride?.speed ?? 0, distance: 0, pitch: 0, roll: 0, curvature: 0 } };
    this.incidents.set(body.key, { car, since: t, severe: damage > 9.5, work: 0, stalled: 0, route,
      lane: route && dual(route) ? 0 : 1.75 });
  }

  // Hand delayed traffic to the live solver before rendering the first
  // frame without a scheduled pose. Never blink out for a frame.
  reconcile(actors: readonly { key?: string }[]) {
    if (!this.previous.size) return;
    for (const actor of actors) if (actor.key) this.previous.delete(actor.key);
    for (const body of this.previous.values()) {
      if (!this.incidents.has(body.key) && !this.retired.has(body.key)) this.retain(body, this.last, 0);
    }
    this.previous.clear();
  }

  update(t: number, bodies: Body[], impact?: Impact) {
    // Capture every contact before throttling dispatch. Camera highlights
    // retain only the strongest impact and can miss the rest of a pile-up.
    for (const body of bodies) {
      if (body.kind !== 'car' || body.service || body.disabled) continue;
      const key = body.key;
      const hit = impact && impact.time === t && (impact.a === key || impact.b === key) ? impact.speed : 0;
      const damage = Math.max(body.impactSpeed ?? 0, hit);
      if (damage > 7 && !body.lift && !this.retired.has(key) && !this.pickups.has(key)) this.retain(body, t, damage);
      else if (!this.incidents.has(key) && Math.abs(body.z) < 225 && Math.abs(body.x - 24) < 225)
        this.previous.set(key, body);
    }
    if (t < this.next) return;
    const elapsed = t - this.thinkTime;
    this.thinkTime = t;
    this.next = t + 0.19;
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
      // A repaired vehicle trapped in a pile-up needs extraction, not
      // another repair. Leave the car in the solver until the sling lifts.
      if (job.stalled > 20 || (age > 90 && (car.disabled || job.stalled > 4))) {
        car.disabled = true;
        this.recover(car);
        continue;
      }
      if (!car.disabled) continue;
      if (job.severe && !job.mechanic && age < 45) this.send('tow', car, t, bodies);
      const truck = this.calls.get('tow');
      if (truck?.wreck === car && age < 45) continue;
      if (truck?.wreck === car) {
        truck.wreck = undefined;
        truck.phase = 'leave';
        car.cable = undefined;
      }
      if (!job.mechanic && (!job.severe || age >= 45)) {
        const side = car.x < 24 ? -1 : 1;
        const home = job.route && dual(job.route)
          ? { x: (side < 0 ? 0 : EAST) + side * 9, z: car.z + 3, angle: 0 }
          : { x: car.x - 7 * Math.sin(car.angle), z: car.z + 7 * Math.cos(car.angle), angle: car.angle };
        job.home = home;
        job.mechanic = { ...home, key: 'mechanic:' + car.key, kind: 'walker', width: 0.52, length: 0.46 };
      }
      const aid = this.calls.get('ambulance');
      if (job.mechanic && distance2(job.mechanic, car) < 3.1 ** 2 &&
          (!aid || aid.phase === 'leave' || distance2(aid.point, car) > 36)) {
        job.work += elapsed;
        if (job.work >= 5) {
          car.disabled = false;
          job.route = routeTo(car);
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
        if (target && !target.disabled && Math.abs(along(call, target) - along(call, unit)) < 110)
          call.point = target;
        else call.phase = 'leave';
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
            call.medic = { kind: 'walker', key: 'medic:' + unit.key, width: 0.51, length: 0.44,
              x: unit.x - s * call.side, z: unit.z + c * call.side, angle: unit.angle, ownerOf: unit.key };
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
              if (range > 6.3 ** 2) call.wreck.cable = unit;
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
        if (call.stalled > 35) this.recover(unit, call.loaded);
        const flight = this.pickups.get(unit.key);
        if (flight) {
          call.speed = 0;
          flight.load = unit;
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
