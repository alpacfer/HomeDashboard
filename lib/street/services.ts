// Who comes when something has gone wrong, and what they do about it. Everybody comes
// by road, through the same traffic as the rest, and does the work on foot:
//
//   services/breakdowns.ts  a driver whose car has stopped, under its bonnet
//   services/calls.ts       police, ambulances and recovery trucks on a job
//   services/crew.ts        how all of these get out, about, and in again
//   services/jobs.ts        what is written down of each job
//
// What has fallen off a lorry is fetched by whoever is out walking: ./people/fetch.ts.
// How a unit drives, and how somebody sends for one, is ./physics/cars/duty.ts, and how
// it all looks is ./model/emergency.ts.
import { Scene, type Loose } from './people';
import { breakDown, chance, type Driver, type StreetPhysics } from './physics';
import { PATIENCE } from './physics/cars/fleet';
import { diagnosis, mend } from './services/breakdowns';
import { attend, leave, respond } from './services/calls';
import { createCall, createJob, type Call, type Job, type Load, type Service } from './services/jobs';
import { EAST, JOIN, type Pose } from './traffic';

export type { Service } from './services/jobs';

// Harder than this, in metres a second, and a car stays where it is.
const WRECKS = 7;
// How many units of each kind are out at once, and how long until the next one is.
const most: Record<Service, number> = { police: 1, ambulance: 1, tow: 2 };
const rest: Record<Service, number> = { police: 30, ambulance: 12, tow: 5 };
// For how long somebody who was hit goes on calling for an ambulance.
const CALLS = 26;
// How long a driver waits for the medic who is on the way, in seconds.
const WAITS = 100;
// Nobody comes for those out in the town. They see to it themselves, whatever it is.
const farOut = (car: Driver) => car.way.town;

export class Services {
  // The units on a job, and the cars that do not go, by the key of the car.
  readonly calls = new Map<string, Call>();
  readonly jobs = new Map<string, Job>();
  // Loose things on the road, and those that somebody is to fetch.
  readonly props = new Map<string, Load>();
  readonly cleanup = new Map<string, Loose>();
  private last = -Infinity;
  private next = 0;
  private lastImpact = -Infinity;
  private ready: Record<Service, number> = { police: 0, ambulance: 0, tow: 0 };
  // Who was hurt last, on foot or at the wheel, where it was, and until when they call.
  private patient: string | undefined = undefined;
  private hurt: Driver | undefined = undefined;
  private readonly where: Pose = { x: 0, z: 0, angle: 0 };
  private callUntil = 0;
  // The street as whoever is on foot sees it. Without one there is only the job.
  private readonly alone = new Scene(0);
  private scene = this.alone;

  // One frame of everybody who is on foot.
  prepare(t: number, scene?: Scene) {
    if (t < this.last || t - this.last > PATIENCE) this.clear(t);
    const dt = Math.min(0.6, t - this.last);
    this.last = t;
    this.scene = scene ?? this.alone;
    // Whoever is about sees what lies in the road, and does something about it.
    this.scene.loose = this.cleanup;
    this.alone.time = t;
    this.alone.dt = dt;
    if (!(dt > 0)) return;
    if (this.calls.size) for (const call of this.calls.values()) if (call.phase === 'attend') attend(call, this.jobOf(call.target), t, this.scene);
    if (this.jobs.size) for (const [key, job] of this.jobs) if (mend(job, t, this.scene) || (job.leaving && !job.hand)) this.jobs.delete(key);
  }

  // The street has been filled afresh, and nobody of before is in it.
  private clear(t: number) {
    this.calls.clear();
    this.jobs.clear();
    this.props.clear();
    this.cleanup.clear();
    this.patient = this.hurt = undefined;
    this.last = this.next = t;
    this.lastImpact = -Infinity;
    this.ready = { police: t, ambulance: t, tow: t };
  }

  private jobOf(car: Driver | undefined) {
    return car && this.jobs.get(car.key);
  }

  // Something lies in the road that should not.
  clearProp(load: Load, t: number) {
    this.cleanup.set(load.key, { load, since: t, worker: undefined, carried: undefined });
  }

  // Send for somebody. Returns the call if anybody comes.
  private send(role: Service, { fleet }: StreetPhysics, at: Pose, target: Driver | undefined, luck: number, t: number) {
    if (t < this.ready[role]) return undefined;
    let out = 0;
    for (const call of this.calls.values()) if (call.role === role && call.phase !== 'leave') out++;
    if (out >= most[role]) return undefined;
    // The next try if there is no way in just now.
    this.ready[role] = t + 3;
    const unit = fleet.send(role, at.x, at.z, Math.cos(at.angle), Math.sin(at.angle), luck);
    if (!unit) return undefined;
    this.ready[role] = t + rest[role];
    const call = createCall(unit, role, target, at, t);
    // Somebody who calls at a job again still has the last one on their record.
    this.calls.set(call.key, call);
    call.near = unit.at;
    unit.duty!.urgent = role !== 'tow';
    if (role === 'police') unit.duty!.pursuit = target?.key;
    return call;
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
    if (this.patient !== undefined || this.hurt) this.help(t, physics);
    for (const [key, call] of this.calls) {
      if (call.role === 'ambulance' && call.phase !== 'leave' && !call.returning && t - call.since < WAITS) this.expect(call.target, t);
      if (call.phase === 'respond') respond(call, this.jobOf(call.target), t);
      if (!call.unit.gone && (call.phase !== 'leave' || call.loaded !== undefined)) continue;
      if (call.phase !== 'leave') leave(call);
      this.calls.delete(key);
    }
    for (const job of this.jobs.values()) {
      const { car } = job;
      if (car.gone && !job.leaving) {
        // Rolled out of the picture, and its driver with it.
        this.jobs.delete(car.key);
        continue;
      }
      if (!job.severe || job.leaving || t < job.asks || !car.state) continue;
      job.asks = t + 4;
      const truck = this.truckFor(car);
      if (truck?.phase === 'attend') continue;
      // Nobody gets there. It has to do without, somehow.
      const away = farOut(car);
      if (t - job.since > (truck ? 130 : away ? 30 : 90)) {
        job.severe = false;
        job.needs = job.work + 8;
      } else if (!truck && !away) this.send('tow', physics, car.state, car, chance(car), t);
    }
    this.patrol(t, physics);
  }

  private truckFor(car: Driver) {
    for (const call of this.calls.values()) if (call.target === car && call.role === 'tow' && call.phase !== 'leave') return call;
  }
  private stop(car: Driver, t: number, damage: number) {
    const { severe, needs } = diagnosis(car, damage), last = this.jobs.get(car.key);
    breakDown(car, damage > 0);
    const job = createJob(car, t, severe && !farOut(car), needs);
    // Hit again while somebody is at work on it: they go on with it.
    job.hand = last?.hand;
    this.jobs.set(car.key, job);
  }

  // Whether somebody needs a doctor after what has just happened. Not a cyclist who has
  // touched a post: they are up and away before anybody could be there.
  private injured(t: number, physics: StreetPhysics) {
    const { impact, fleet } = physics, { count, who } = fleet.crowd;
    for (let i = 0; i < count; i++) {
      const { key, body, driver } = who[i];
      if (key !== impact!.a && key !== impact!.b) continue;
      const wreck = driver && this.jobs.has(driver.key) && impact!.speed > WRECKS;
      if (body.x < JOIN || (!wreck && !(key.startsWith('person:') && impact!.speed > 1.5))) continue;
      this.patient = wreck ? undefined : key;
      this.hurt = wreck ? driver : undefined;
      this.where.x = body.x;
      this.where.z = body.z;
      this.where.angle = body.angle;
      this.callUntil = t + CALLS;
    }
  }
  // Whoever has a medic coming does not drive off before that.
  private expect(car: Driver | undefined, t: number) {
    const job = this.jobOf(car);
    if (job) job.medic = t + 0.5;
  }
  // Whoever was hit keeps calling until an ambulance is free to come. It is sent to where
  // it happened, since they do not stay in the road.
  private help(t: number, physics: StreetPhysics) {
    const call = this.send('ambulance', physics, this.where, this.hurt, (t * 0.37) % 1, t);
    if (call) call.patient = this.patient;
    this.expect(this.hurt, t);
    if (call || t > this.callUntil) this.patient = this.hurt = undefined;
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
