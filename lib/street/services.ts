// Who comes when something has gone wrong, and what they do about it. What is
// written down of each job is in ./services/jobs.ts, the roads they take in
// ./services/routes.ts, and how it all looks in ./model/emergency.ts.
import { blank, type Body, type Impact } from './physics';
import { Scene, besides, type Loose } from './people';
import { localPose } from './platform';
import { DOES, createHand, seated, tend, workplace } from './services/crew';
import { createCall, createIncident, type Call, type Incident, type Load, type Pickup, type Service } from './services/jobs';
import {
  along, distance2, dual, nearestLane, position, routeTo, type Road, type Route,
} from './services/routes';
import { EAST, type Pose } from './traffic';

export type { Service } from './services/jobs';

// For how long they work on a car before it goes again, in seconds.
const REPAIR = 5;
// How long a crate may lie there.
const PATIENCE = 75;
// Which of the two of them it is.
const looksOf = ({ paint = 0, key }: Body) => (paint + key.length) & 1;
// Where somebody has to be next, for as long as it takes to read it.
const goalpost: Pose = { x: 0, z: 0, angle: 0 };
const find = (bodies: Body[], key: string) => bodies.find(a => a.key === key);
// A car as the last frame left it. `due` until somebody of this frame has its key.
type Sighting = { body: Body; due: boolean };

// One unit of each kind. Only dispatch and route selection run at 5 Hz.
// Steering, braking, contact and momentum use the regular vehicle solver.
export class Services {
  readonly calls = new Map<Service, Call>();
  readonly pickups = new Map<string, Pickup>();
  readonly props = new Map<string, Load>();
  readonly cleanup = new Map<string, Loose>();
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
  // The person or the cyclist who was hit last, and how long they go on calling.
  private patient: string | undefined = undefined;
  private callUntil = 0;
  private thinkTime = 0;
  private nextLift = 0;
  private nextHelper = 0;
  private cooldown = { police: 0, tow: 0, ambulance: 0 };
  // The street as whoever is on foot sees it. Without one there is only the job.
  private readonly alone = new Scene(0);
  private scene = this.alone;

  prepare(t: number, scene?: Scene) {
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
      this.patient = undefined;
      this.next = t;
      this.thinkTime = t;
    }
    const dt = Math.max(0, Math.min(0.6, t - this.last));
    this.last = t;
    this.scene = scene ?? this.alone;
    // Whoever is about sees what lies in the road, and does something about it.
    this.scene.loose = this.cleanup;
    this.alone.time = t;
    this.alone.dt = dt;
    if (this.pickups.size) this.liftOff(t, dt);
    if (this.incidents.size) this.getAway(t, dt);
    if (this.calls.size) this.approach(dt);
  }

  // Whatever hangs from a lift.
  private liftOff(t: number, dt: number) {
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
  }

  // The cars that are on their own, and the mechanics who help them.
  private getAway(t: number, dt: number) {
    for (const [key, job] of this.incidents) {
      const { car, route } = job;
      this.help(job, t, dt);
      // Nobody drives off without the driver.
      const stands = !!job.mechanic && !car.pushed;
      car.cruise = stands ? 0 : 8;
      if (!car.disabled && !stands) {
        if (Math.abs(car.z) > 250 || Math.abs(car.x - EAST / 2) > 250) {
          this.incidents.delete(key);
          this.retired.add(key);
          continue;
        }
        // A queue inching forward is healthy. Rocking back and forth
        // against the same obstruction is not progress. Waiting in the queue
        // at a light is no reason to call anybody, unless it never ends.
        const progress = route ? along(route, car) : car.x * Math.cos(car.angle) + car.z * Math.sin(car.angle);
        if (progress >= job.best + 1) {
          job.best = progress;
          job.stalled = 0;
          job.towAttempt = undefined;
          job.assistUntil = undefined;
        } else job.stalled += car.queued ? dt / 5 : dt;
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
  }

  // Whoever sat in the car gets out and does something about it: they see to the
  // engine, or push it back from whatever it is stuck behind. Then they get in again,
  // and only then does it go on.
  private help(job: Incident, t: number, dt: number) {
    const { car, mechanic } = job;
    car.pushed = false;
    if (!mechanic) return;
    const helping = !car.disabled && t < (job.assistUntil ?? 0) && job.stalled > 0;
    const stays = this.pickups.has(car.key) || job.recalled || (!helping && !(car.disabled && job.work < REPAIR));
    const goal = stays ? undefined : helping ? localPose(car, car.length / 2 + 0.42, 0, Math.PI, goalpost) : workplace(mechanic, car, this.scene, goalpost);
    const there = !!tend(mechanic, car, goal, this.scene, helping);
    mechanic.does = goal && there ? (helping ? DOES.push : DOES.work) : DOES.nothing;
    if (goal && there && helping) {
      car.pushed = true;
      job.pushTime = (job.pushTime ?? 0) + dt;
      if (job.pushTime >= 3) job.assistUntil = t;
    } else if (goal && there && !this.treated(car)) {
      job.work += dt;
      job.repairDelay = 0;
    }
    if (goal || !there) return;
    job.mechanic = undefined;
    if (!car.disabled || job.work < REPAIR) return;
    car.disabled = false;
    job.route = routeTo(car);
    job.lane = nearestLane(job.route, car);
    job.best = -Infinity;
    job.stalled = 0;
  }
  // Whether a medic is busy there, and the car has to wait.
  private treated(car: Pose) {
    const aid = this.calls.get('ambulance');
    return !!aid && aid.phase !== 'leave' && distance2(aid.point, car) <= 36;
  }

  // The medic, while the ambulance stands there: to whoever was hit, and back.
  private attend(call: Call, unit: Body) {
    const { point } = call, { time, dt } = this.scene, medic = call.medic!, at = medic.goal;
    if (!call.returning && (medic.tries > 1 || seated(medic))) {
      if (!besides(point, seated(medic) ? unit : medic, 0.8, this.scene, undefined, medic.body.key, at, medic.tries > 1)) Object.assign(at, point);
      medic.tries = 0;
    }
    const there = tend(medic, unit, call.returning ? undefined : at, this.scene);
    medic.does = there && !call.returning ? DOES.work : DOES.nothing;
    if (there && !call.returning) call.work += dt;
    if (call.work >= 3 || time - call.started > 55) call.returning = true;
    // An ambulance that waits stands in the road, and all wait behind it.
    if (call.returning && seated(medic)) call.phase = 'leave';
  }

  // Where each unit means to be in this frame.
  private approach(dt: number) {
    for (const call of this.calls.values()) {
      // Keep the intended pose close to the actual bumper in a queue.
      const actual = along(call, call.unit);
      const old = call.progress;
      call.progress += Math.min(call.speed * dt, Math.max(0, actual + 3 - old));
      call.lane += Math.max(-2 * dt, Math.min(2 * dt, call.steerTo - call.lane));
      const last = call.unit, next = call.spare;
      const wheels = next.ride!;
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
      if (call.medic && call.phase === 'attend') this.attend(call, last);
      // As for the cars above: rocking back and forth is not progress.
      if (call.speed <= 4 || actual >= call.best + 1) {
        call.stalled = 0;
        call.best = actual;
      } else call.stalled += dt;
    }
  }

  private send(role: Service, target: Body, t: number, bodies: Body[]) {
    if (this.calls.has(role) || t < this.cooldown[role] || target.service) return;
    const route = routeTo(target);
    if (!route || Math.abs(target.z) > 143 || Math.abs(target.x - EAST / 2) > 126) return;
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
    this.calls.set(role, createCall(role, route, target, point, t, p, progress, lane));
  }

  clearProp(load: Load, t: number) {
    if (load.key === 'ramp') {
      this.ramp = { load, since: t };
      return;
    }
    this.cleanup.set(load.key, { load, since: t, worker: undefined, carried: undefined });
  }

  // Something that nobody has come for in a long time gets a lift.
  private fetch(t: number) {
    for (const [key, { load, since, carried }] of this.cleanup) {
      if (carried !== undefined || t - since < PATIENCE || t < this.nextLift) continue;
      this.recover(load);
      this.nextLift = t + 12;
      this.cleanup.delete(key);
    }
  }

  private recover(load: Load, loaded?: number) {
    if (!this.pickups.has(load.key)) {
      this.pickups.set(load.key, { load, loaded, altitude: 0, approach: 18 });
    }
  }

  private retain(body: Body, t: number, damage: number) {
    const job = createIncident(body, t, damage);
    // Hit again while somebody is at work on it: they go on with it.
    job.mechanic = this.incidents.get(body.key)?.mechanic;
    this.incidents.set(body.key, job);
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
      if (Math.abs(body.z) < 225 && Math.abs(body.x - EAST / 2) < 225 &&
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
      if (casualty && impact.speed > 1.5) {
        this.patient = casualty.key;
        this.callUntil = t + 26;
      }
      else if (car && impact.speed > 8) this.send('ambulance', car, t, bodies);
    }
    // Whoever was hit keeps calling until an ambulance is free to come.
    if (this.patient !== undefined) {
      const patient = t < this.callUntil ? find(bodies, this.patient) : undefined;
      if (patient) this.send('ambulance', patient, t, bodies);
      if (!patient || this.calls.get('ambulance')?.target === this.patient) this.patient = undefined;
    }
    if (this.cleanup.size) this.fetch(t);
    let lifts = 0;
    // A blocked exit must not disable dispatch for the rest of the day. The units
    // come before the cars: they are often what the others are stuck behind.
    for (const { phase, stalled, unit, loaded } of this.calls.values()) {
      if (phase !== 'leave' || stalled <= 150 || t < this.nextLift) continue;
      this.recover(unit, loaded);
      this.nextLift = t + 30;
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
      // when a single obstruction clears, but not for ever: the car in front may be parked.
      const waiting = !car.disabled && job.stalled > 14 && job.stalled < 60 && bodies.some(b => {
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
          job.mechanic = createHand('mechanic:' + car.key, car.key, looksOf(car));
          job.assistUntil = t + 12;
          job.pushTime = 0;
          this.nextHelper = t + 14;
        }
      }
      if (!car.disabled && Math.abs(car.ride!.speed) > 0.2) continue;
      if (!car.disabled && job.stalled > 35 && !job.towAttempt && !job.mechanic) {
        this.send('tow', car, t, bodies);
        if (this.calls.get('tow')?.wreck === car) {
          job.towAttempt = true;
          continue;
        }
      }
      if (car.disabled && job.mechanic) job.repairDelay = (job.repairDelay ?? 0) + elapsed;
      const lost = job.stalled > 120 || (car.disabled && (job.repairDelay ?? 0) > 180);
      if (lost) lifts++;
      job.recalled = !!lost && !!job.mechanic;
      if (job.recalled) continue;
      if (lost && t >= this.nextLift) {
        car.disabled = true;
        this.recover(car);
        this.nextLift = t + 30;
        continue;
      }
      if (!car.disabled) continue;
      if (job.severe && !job.mechanic && age < 45) this.send('tow', car, t, bodies);
      // It takes a moment to get over the fright.
      if (!job.mechanic && (job.severe ? age >= 45 : age > 1.4)) job.mechanic = createHand('mechanic:' + car.key, car.key, looksOf(car));
    }

    // One lift in thirty seconds is plenty until the street jams. Then more get
    // stuck in that time than one, and without this it would fill up for good.
    this.nextLift = Math.min(this.nextLift, t + Math.max(6, 60 / lifts));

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
      // Whoever was hit has gone to the side of the road since.
      if (role === 'ambulance' && target?.kind === 'walker' && call.phase === 'respond' && distance2(target, call.point) < 1600) {
        call.point.x = target.x;
        call.point.z = target.z;
      }
      if (role === 'tow' && call.wreck) {
        // A car that is hit again on the way is written down anew, as another body.
        call.wreck = this.incidents.get(call.target)?.car;
        if (call.wreck) call.point = call.wreck;
        else call.phase = 'leave';
      }
      const gap = along(call, call.point) - along(call, unit);
      const speed = Math.abs(unit.ride!.speed);
      const range = distance2(unit, call.point);
      const near = range < (role === 'tow' ? 13 ** 2 : 9 ** 2);
      if (call.wreck) call.wreck.cable = undefined;
      if (!call.wreck && call.phase !== 'attend' && (t - call.started > 46 || gap < -12)) call.phase = 'leave';
      if (call.phase === 'respond') {
        const stop = role === 'police' ? 6 : role === 'ambulance' ? 6.6 : 5.7;
        const follow = role === 'police' ? Math.max(0, target?.ride?.speed ?? 0) : 0;
        call.speed = Math.min(role === 'police' ? 25 : role === 'tow' ? 12 : 17,
          follow + Math.sqrt(11 * Math.max(0, gap - stop)));
        if (near && speed < 1.4 && follow < 2) {
          call.phase = 'attend';
        }
      }
      if (call.phase === 'attend') {
        call.speed = 0;
        if (!call.medic && (!near || speed > 2)) call.phase = 'respond';
        else if (!call.medic) {
          if (call.wreck) {
            // Winch toward the truck. Contacts with intervening traffic
            // can prevent the recovery. Wait for medics to finish first.
            if (!this.treated(call.point)) {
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
      if (call.phase === 'leave' && (Math.abs(unit.z) > 260 || Math.abs(unit.x - EAST / 2) > 255)) {
        this.calls.delete(role);
        this.cooldown[role] = t + 8;
      }
    }
  }
}
