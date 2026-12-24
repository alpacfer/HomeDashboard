// Who comes when something has gone wrong, and what they do about it. Everybody comes
// by road, through the same traffic as the rest, and does the work on foot:
//
//   services/breakdowns.ts  a driver whose car has stopped, under its bonnet
//   services/calls.ts       police, ambulances and recovery trucks on a job
//   services/crates.ts      the crew who carry crates off the road
//   services/afoot.ts       how those on foot get about
//   services/jobs.ts        what is written down of each of these
//
// How a unit drives, and how somebody sends for one, is ./physics/cars/duty.ts, and how
// it all looks is ./model/emergency.ts.
import { breakDown, chance, type Body, type Driver, type StreetPhysics } from './physics';
import { PATIENCE } from './physics/cars/fleet';
import { ashore, stroll } from './services/afoot';
import { diagnosis, mend } from './services/breakdowns';
import { attend, leave, respond } from './services/calls';
import { carry, fetch } from './services/crates';
import { createCall, createJob, type Call, type Cleanup, type Job, type Load, type Service } from './services/jobs';
import { EAST, type Pose } from './traffic';

export type { Service } from './services/jobs';

// Harder than this, in metres a second, and a car stays where it is.
const WRECKS = 7;
// How many units of each kind are out at once, and how long until the next one is.
const most: Record<Service, number> = { police: 1, ambulance: 1, tow: 2 };
const rest: Record<Service, number> = { police: 30, ambulance: 12, tow: 5 };

export class Services {
  // The units on a job, and the cars that do not go, by the key of the car.
  readonly calls = new Map<string, Call>();
  readonly jobs = new Map<string, Job>();
  // Loose things on the road, and those that somebody is carrying away.
  readonly props = new Map<string, Load>();
  readonly cleanup = new Map<string, Cleanup>();
  ramp?: { load: Load; since: number };
  // People whose work is done, on their way home on foot.
  readonly homeward = new Map<string, { worker: Body; home: Pose }>();
  private last = -Infinity;
  private next = 0;
  private lastImpact = -Infinity;
  private ready: Record<Service, number> = { police: 0, ambulance: 0, tow: 0 };

  // One frame of everybody who is on foot.
  prepare(t: number) {
    if (t < this.last || t - this.last > PATIENCE) this.clear(t);
    const dt = Math.min(0.6, t - this.last);
    this.last = t;
    if (!(dt > 0)) return;
    if (this.cleanup.size) for (const [key, task] of this.cleanup) if (carry(task, t, dt)) this.cleanup.delete(key);
    if (this.homeward.size) for (const [key, { worker, home }] of this.homeward) {
      if (stroll(worker, home.x, home.z, 1.8 * dt) < 0.5) this.homeward.delete(key);
    }
    if (this.calls.size) for (const call of this.calls.values()) {
      if (call.phase !== 'attend') continue;
      const lost = attend(call, this.jobOf(call.target), t, dt);
      if (lost) this.home(lost);
    }
    if (this.jobs.size) for (const [key, job] of this.jobs) if (mend(job, t, dt) || (job.leaving && !job.hand)) this.jobs.delete(key);
  }

  // The street has been filled afresh, and nobody of before is in it.
  private clear(t: number) {
    this.calls.clear();
    this.jobs.clear();
    this.props.clear();
    this.cleanup.clear();
    this.homeward.clear();
    this.ramp = undefined;
    this.last = this.next = t;
    this.lastImpact = -Infinity;
    this.ready = { police: t, ambulance: t, tow: t };
  }

  private jobOf(car: Driver | undefined) {
    return car && this.jobs.get(car.key);
  }
  // Off the road, by the shortest way, for somebody whose own car has left without them.
  private home(worker: Body) {
    const out = worker.x < EAST / 2 ? -9 : EAST + 9;
    this.homeward.set(worker.key, { worker, home: ashore({ x: out, z: worker.z + 2, angle: 0 }) });
  }

  // Something lies in the road that should not.
  clearProp(load: Load, t: number) {
    if (load.key === 'ramp') this.ramp = { load, since: t };
    else this.cleanup.set(load.key, fetch(load, t));
  }

  // Send for somebody. Returns whether anybody comes.
  private send(role: Service, { fleet }: StreetPhysics, at: Pose, target: Driver | undefined, luck: number, t: number) {
    if (t < this.ready[role]) return false;
    let out = 0;
    for (const call of this.calls.values()) if (call.role === role && call.phase !== 'leave') out++;
    if (out >= most[role]) return false;
    // The next try if there is no way in just now.
    this.ready[role] = t + 3;
    const unit = fleet.send(role, at.x, at.z, Math.cos(at.angle), Math.sin(at.angle), luck);
    if (!unit) return false;
    this.ready[role] = t + rest[role];
    const call = createCall(unit, role, target, at, t);
    // Somebody who calls at a job again still has the last one on their record.
    this.calls.set(call.key, call);
    call.near = unit.at;
    unit.duty!.urgent = role !== 'tow';
    if (role === 'police') unit.duty!.pursuit = target?.key;
    return true;
  }

  // After the physics: what has happened in this frame, and who does something about it.
  update(t: number, physics: StreetPhysics) {
    const { fleet, impact } = physics, { drivers } = fleet;
    for (let i = 0; i < drivers.length; i++) {
      const d = drivers[i];
      if (d.broken || !d.state || d.state.kind !== 'car') continue;
      const damage = d.state.body.impactSpeed ?? 0;
      if (damage > WRECKS && !d.state.lift) this.stop(d, t, damage);
      else if (d.at > d.fails && d.speed > 2) this.stop(d, t, 0);
    }
    if (t < this.next) return;
    this.next = t + 0.19;
    if (impact && impact.time > this.lastImpact && t - impact.time <= 0.6) {
      this.lastImpact = impact.time;
      this.injured(t, physics);
    }
    for (const [key, call] of this.calls) {
      if (call.phase === 'respond') respond(call, this.jobOf(call.target), t);
      if (call.unit.gone || (call.phase === 'leave' && call.loaded === undefined)) {
        if (call.crew) this.home(call.crew);
        if (call.phase !== 'leave') leave(call);
        this.calls.delete(key);
      }
    }
    for (const job of this.jobs.values()) {
      const { car } = job;
      if (car.gone && !job.leaving) {
        // Rolled out of the picture, and whoever got out of it walks.
        if (job.hand) this.home(job.hand);
        this.jobs.delete(car.key);
        continue;
      }
      if (!job.severe || job.leaving || t < job.asks || !car.state) continue;
      job.asks = t + 4;
      const truck = this.truckFor(car);
      if (truck?.phase === 'attend') continue;
      // Nobody gets there. It has to do without, somehow.
      if (t - job.since > (truck ? 130 : 90)) {
        job.severe = false;
        job.needs = job.work + 8;
      } else if (!truck) this.send('tow', physics, car.state, car, chance(car), t);
    }
    this.patrol(t, physics);
  }

  private truckFor(car: Driver) {
    for (const call of this.calls.values()) if (call.target === car && call.role === 'tow' && call.phase !== 'leave') return call;
  }
  private stop(car: Driver, t: number, damage: number) {
    const { severe, needs } = diagnosis(car, damage);
    breakDown(car, damage > 0);
    this.jobs.set(car.key, createJob(car, t, severe, needs));
  }

  // Whether somebody needs a doctor after what has just happened.
  private injured(t: number, physics: StreetPhysics) {
    const { impact, fleet } = physics, { count, who } = fleet.crowd;
    let soft: Body | undefined, hard: Body | undefined;
    for (let i = 0; i < count; i++) {
      const { key, kind, body } = who[i];
      if (key !== impact!.a && key !== impact!.b) continue;
      if (kind === 'walker' || kind === 'bike') soft = body;
      else if (kind === 'car') hard = body;
    }
    const at = soft && impact!.speed > 1.5 ? soft : impact!.speed > 8 ? hard : undefined;
    if (at) this.send('ambulance', physics, at, undefined, (t * 0.37) % 1, t);
  }

  // Somebody has driven as one should not, and the police have seen it or heard of it.
  private patrol(t: number, physics: StreetPhysics) {
    if (t < this.ready.police) return;
    const { drivers } = physics.fleet;
    for (let i = 0; i < drivers.length; i++) {
      const d = drivers[i], { state } = d;
      if (t - d.sinned > 0.25 || d.duty || d.broken || !state || Math.abs(state.z) > 150 || Math.abs(state.x - EAST / 2) > 150) continue;
      // Not every one of them is reported, and nobody goes after one who is as good as gone.
      if (d.way.count * d.way.step - d.at < 190 || (d.watched <= 0 && chance(d) > 0.3)) {
        d.sinned = -Infinity;
        continue;
      }
      if (this.send('police', physics, state, d, chance(d), t)) return;
    }
  }
}
