// What goes on in the street that is worth a shot, and which shots would suit it. The
// director in ./director chooses among these.
import { RUN } from '@/lib/street/events';
import type { Actor } from '@/lib/street/model';
import { CUT } from '@/lib/street/traffic';
import { POSE, loadOf } from '@/lib/street/who';
import * as rigs from './rigs';
import { clamp, Subject, type Rig, type Stage } from './stage';

export type Offer = {
  // The name of the shot and its family, as the rig has them.
  rig: string;
  family: Rig['family'];
  // Whom or what it is about: the same one is not chosen twice in a row.
  about: string;
  // How much there is to see. An ordinary car is about 15, a crash 95.
  heat: number;
  // It will be over if the camera does not go there now.
  hot?: boolean;
  make(salt: number): Rig;
};

type Trace = { x: number; z: number; t: number; vx: number; vz: number; since: number; actor: Actor };
type Ridden = 'chase' | 'lead' | 'stroll' | 'portrait' | 'dash' | 'bars' | 'eyes' | 'seat' | 'overhead' | 'helicopter' | 'swoop' | 'soar' | 'fender' | 'roof' | 'trackside';
const families: Record<Ridden, Rig['family']> = {
  chase: 'behind', lead: 'behind', stroll: 'behind', portrait: 'behind', dash: 'inside', bars: 'inside', eyes: 'inside', seat: 'inside',
  overhead: 'above', helicopter: 'above', swoop: 'above', soar: 'above', fender: 'low', roof: 'low', trackside: 'tripod',
};

// How fast a car has to come at the ramp to fly off it, in metres a second.
const FLIGHT = 6.5;

// How many seconds after a crash it is still worth going there.
const FRESH = 4;

// Whether something that goes on like this is still on the map after `seconds`.
const inside = (x: number, z: number, vx: number, vz: number, seconds: number) =>
  [0, seconds].every((s) => Math.abs(x + vx * s) < 128 && Math.abs(z + vz * s) < 138);

export class Scout {
  private readonly traces = new Map<string, Trace>();
  private at = -Infinity;

  // Keep up with who is there and how fast they go. A few times a second will do, and
  // it says when it has looked.
  look({ t, actors }: Stage) {
    const { traces } = this;
    if (t < this.at || t - this.at > 1.5) traces.clear();
    else if (t - this.at < 0.3) return false;
    this.at = t;
    for (const actor of actors) {
      const { key, kind, x, z } = actor;
      if (!key || (kind !== 'car' && kind !== 'bike' && kind !== 'walker' && kind !== 'bus')) continue;
      const trace = traces.get(key);
      if (!trace) traces.set(key, { x, z, t, vx: 0, vz: 0, since: t, actor });
      else {
        const dt = t - trace.t;
        trace.vx = (x - trace.x) / dt;
        trace.vz = (z - trace.z) / dt;
        trace.x = x;
        trace.z = z;
        trace.t = t;
        trace.actor = actor;
      }
    }
    for (const [key, trace] of traces) if (trace.t !== t) traces.delete(key);
    return true;
  }

  // An actor is written over from one frame to the next, and is somebody else by then.
  private meet({ actors }: Stage) {
    const { traces } = this;
    for (const trace of traces.values()) trace.t = -Infinity;
    for (const actor of actors) {
      const trace = actor.key && traces.get(actor.key);
      if (trace) [trace.actor, trace.t] = [actor, this.at];
    }
    for (const [key, trace] of traces) if (trace.t !== this.at) traces.delete(key);
  }

  // What cannot wait.
  urgent(stage: Stage) {
    const offers: Offer[] = [];
    this.meet(stage);
    this.accidents(stage, offers);
    for (const trace of this.traces.values()) if (trace.actor.service && trace.actor.urgent) this.rescue(trace, offers);
    return offers;
  }

  // All there is to choose from.
  offers(stage: Stage) {
    const offers = this.urgent(stage);
    this.places(stage, offers);
    for (const trace of this.traces.values()) this.people(trace, offers);
    this.motorway(stage, offers);
    this.air(stage, offers);
    return offers;
  }

  private follow(offers: Offer[], rig: Ridden, { actor, vx, vz }: Trace, heat: number, hot = false) {
    offers.push({
      rig, family: families[rig], about: actor.key!, heat, hot,
      make: (salt) => rigs[rig](new Subject(actor, vx, vz), salt),
    });
  }

  private accidents({ t, impact, actors }: Stage, offers: Offer[]) {
    if (impact && impact.speed > 2.1 && t - impact.time < FRESH && inside(impact.x, impact.z, 0, 0, 0)) {
      const { x, z, speed, time } = impact;
      offers.push({
        rig: 'incident', family: 'tripod', about: 'impact:' + time.toFixed(1), heat: 70 + 5 * Math.min(6, speed), hot: true,
        make: (salt) => rigs.incident({ x, z }, salt),
      });
    }
    const ramp = actors.find((a) => a.key === 'ramp');
    if (!ramp) return;
    // Most cars roll over it at a walk. One that will fly is fast this far out already,
    // and has nobody in front of it who will make it brake.
    const c = Math.cos(ramp.angle), s = Math.sin(ramp.angle);
    let flier = -Infinity, slow = -Infinity;
    for (const { actor: a, vx, vz } of this.traces.values()) {
      const dx = a.x - ramp.x, dz = a.z - ramp.z, along = dx * c + dz * s, speed = vx * c + vz * s;
      if (a.kind !== 'car' || along > RUN + 6 || along < -46 || Math.abs(dz * c - dx * s) > 2) continue;
      if (speed < FLIGHT - 2) slow = Math.max(slow, along);
      else if (speed > FLIGHT && along < 2) flier = Math.max(flier, along);
    }
    if (flier > slow) offers.push({
      rig: 'jump', family: 'tripod', about: 'ramp', heat: 88, hot: true,
      make: (salt) => rigs.jump({ ...ramp }, salt),
    });
  }

  private rescue(trace: Trace, offers: Offer[]) {
    const speed = Math.hypot(trace.vx, trace.vz);
    if (speed < 3 || !inside(trace.x, trace.z, trace.vx, trace.vz, 6)) return;
    const { service, pursuit } = trace.actor;
    this.follow(offers, 'helicopter', trace, pursuit || service === 'police' ? 74 : 60, true);
    this.follow(offers, 'chase', trace, 62, true);
    this.follow(offers, 'dash', trace, 60, true);
    this.follow(offers, 'swoop', trace, 58, true);
    if (speed > 6) this.follow(offers, 'trackside', trace, 62, true);
  }

  private places({ trips, now, ahead, actors }: Stage, offers: Offer[]) {
    for (const trip of trips) {
      const until = ((trip.departure ?? trip.due) - now) / 1000 - ahead;
      if (until > 7 && until < 17)
        offers.push({
          rig: 'stop', family: 'tripod', about: 'stop:' + trip.line + trip.direction + trip.due, heat: 56,
          make: (salt) => rigs.stop(trip, salt),
        });
    }
    let n = 0, x = 0, z = 0;
    for (const a of actors) {
      if (a.kind === 'crate' && !a.parentKey) [n, x, z] = [n + 1, x + a.x, z + a.z];
      if (a.disabled && a.kind === 'car')
        offers.push({ rig: 'incident', family: 'tripod', about: a.key!, heat: 46, make: (salt) => rigs.incident({ x: a.x, z: a.z }, salt) });
    }
    if (n) offers.push({ rig: 'spill', family: 'low', about: 'cargo', heat: 52, make: (salt) => rigs.incident({ x: x / n, z: z / n }, salt, true) });
  }

  private people(trace: Trace, offers: Offer[]) {
    const { actor, x, z, vx, vz } = trace, { kind, key = '', intent, queued } = actor;
    const speed = Math.hypot(vx, vz), stays = inside(x, z, vx, vz, 8);
    if (!stays || actor.parentKey) return;
    // Near the middle there is more to see than out by the edge.
    const near = 4 * clamp(1 - Math.hypot(x - 14, z - 4) / 90), give = (rig: Ridden, heat: number) => this.follow(offers, rig, trace, heat + near);
    if (kind === 'walker') {
      const { step = 0, guided } = actor, crew = /^(medic|officer|mechanic|hand):/.test(key);
      if (speed > 0.6) {
        // In at a door, or off a bus: they are gone in a moment, or not quite there yet.
        if (guided) return;
        // A pizza, or a crate that has fallen off a lorry, is on its way somewhere.
        const more = (!crew && loadOf(step) === POSE.box ? 12 : 0) + (crew ? 8 : 0) + (intent === 'hurry' || intent === 'sidestep' ? 9 : 0);
        give('eyes', 17 + more);
        give('stroll', 15 + more);
        give('portrait', 11 + more);
      } else if (crew) give('portrait', 34);
      else if (intent === 'chat' || intent === 'observe' || (step >= POSE.listen && step <= POSE.wave)) give('portrait', 27);
      else if (step >= POSE.eat && step <= POSE.sit) give('portrait', step < POSE.sit ? 24 : 16);
      return;
    }
    if (kind === 'bike') {
      if (speed < 2) return;
      const more = (key.startsWith('pizza') ? 16 : 0) + (intent === 'pass' || intent === 'bypass' || intent === 'reverse' ? 6 : 0);
      give('bars', 18 + more);
      give('chase', 12 + more);
      give('overhead', 9 + more);
      if (speed > 4) give('trackside', 14 + more);
      return;
    }
    if (kind === 'bus') {
      if (speed < 2.5) return;
      give('roof', 27);
      give('seat', 26);
      give('chase', 17);
      give('lead', 16);
      give('overhead', 14);
      if (speed > 5) give('trackside', 20);
      return;
    }
    if (speed < 3 || queued) return;
    const turning = actor.signal ? 5 : 0, fast = clamp((speed - 8) / 8) * 6;
    give('dash', 15 + turning + fast);
    give('chase', 14 + turning + fast);
    give('overhead', 13 + turning + fast);
    give('swoop', 15 + fast);
    give('soar', 13 + turning);
    give('lead', 12);
    if (speed > 5) {
      give('fender', 15 + turning + fast);
      give('trackside', 15 + fast);
    }
    if (actor.service) give('helicopter', 22 + turning);
  }

  // Nobody there has a name, but they keep to their lanes and their speed.
  private motorway({ actors }: Stage, offers: Offer[]) {
    for (const actor of actors) {
      if (actor.key || actor.kind || (actor.length ?? 0) < 3 || Math.abs(actor.x - CUT.middle) > 12) continue;
      const south = Math.sin(actor.angle) > 0 ? 1 : -1, gone = actor.z * south;
      // It must have most of the way still ahead of it, under both bridges.
      if (gone > -100 || gone < -122) continue;
      const make = (rig: 'chase' | 'fender') => (salt: number) => rigs[rig](new Subject(actor, 0, 20 * south), salt);
      offers.push({ rig: 'chase', family: 'behind', about: 'motorway', heat: 22, make: make('chase') });
      offers.push({ rig: 'fender', family: 'low', about: 'motorway', heat: 20, make: make('fender') });
      return;
    }
  }

  private air({ weather, space }: Stage, offers: Offer[]) {
    // In fog, and when it comes down hard, there is nothing to see from high up.
    const clear = weather !== 'fog' && weather !== 'heavy-rain' && weather !== 'snow' && weather !== 'sleet';
    const best = offers.reduce<Offer | undefined>((a, b) => (!a || b.heat > a.heat ? b : a), undefined);
    const to = best && this.traces.get(best.about);
    if (clear) offers.push({ rig: 'gull', family: 'flight', about: 'gull', heat: 20, make: (salt) => rigs.gull(space, salt, to && { x: to.x, z: to.z }) });
    offers.push({ rig: 'lowpass', family: 'flight', about: 'lowpass', heat: 19, make: rigs.lowpass });
    offers.push({ rig: 'sweep', family: 'tripod', about: 'sweep', heat: 13, make: rigs.sweep });
    offers.push({ rig: 'drift', family: 'tripod', about: 'drift', heat: 11, make: rigs.drift });
    if (weather === 'snow' || weather === 'sleet') offers.push({ rig: 'flake', family: 'flight', about: 'flake', heat: 30, make: rigs.flake });
  }
}
