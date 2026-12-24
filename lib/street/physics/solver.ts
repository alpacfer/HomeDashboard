// The conductor: one step of the whole street, in order.
import { StreetEvents, fly, originX } from '@/lib/street/events';
import type { Pose } from '@/lib/street/traffic';
import { now, type Body, type Impact, type ObjectState } from './body';
import { Cast } from './cast';
import { collide } from './contact';
import { react } from './react';
import { createState, refresh, report } from './state';
import { Sweep } from './sweep';

// Fixtures are listed after every other body.
const LISTED_LAST = 1e6;

export class StreetPhysics {
  readonly events = new StreetEvents();
  private states = new Map<string, ObjectState>();
  private near = new Sweep();
  private fixed: ObjectState[] = [];
  private frame = 0;
  private time = -Infinity;
  private cast = new Cast();
  private rested = new Cast();
  impact?: Impact;

  // An empty cast for a new frame. The one before stays as it is until the next.
  stage() {
    const cast = this.rested;
    this.rested = this.cast;
    this.cast = cast;
    cast.clear();
    return cast;
  }

  // Commit once, before the front wheels reach the fork. Sample actual
  // queues on the two exits, including buses and vehicles after a crash.
  chooseExit(time: number, key: string, preferred: boolean, straight: Pose, bend: Pose) {
    const driver = this.states.get(key);
    if (!driver || time < this.time || time - this.time > 0.6) return preferred;
    if (driver.turn !== undefined) return driver.turn;
    const preference = 0.28 + driver.nerve * 0.76;
    let cost = preferred ? -preference : preference;
    const { objects } = this.near;
    for (let i = 0; i < objects.length; i++) {
      const other = objects[i];
      if (other === driver || (other.kind !== 'car' && other.kind !== 'bus' && other.kind !== 'bike')) continue;
      const weight = other.shock > 0.15 ? 4 : other.kind === 'bus' ? 3 :
        Math.abs(other.vx) + Math.abs(other.vz) < 2 ? 1.5 : 0.38;
      if ((other.x - straight.x) ** 2 + (other.z - straight.z) ** 2 < 49) cost -= weight;
      if ((other.x - bend.x) ** 2 + (other.z - bend.z) ** 2 < 49) cost += weight;
    }
    driver.turn = cost < 0;
    return driver.turn;
  }

  // Bring the state of one body up to this frame, before anything moves.
  private enter(body: Body, order: number) {
    const { x, z, angle, key, kind } = body;
    body.reaction = body.intent = undefined;
    if (kind === 'car') body.impactSpeed = 0;
    let o = this.states.get(key);
    if (!o || o.kind !== kind || (o.goal.x - x) ** 2 + (o.goal.z - z) ** 2 > (1 + now.dt * 28) ** 2) {
      o = createState(body);
      this.states.set(key, o);
      this.near.arrivals.push(o);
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
    refresh(o, this.states);
    return o;
  }

  // `fixtures` are the bodies that stand in the same place every frame. One
  // that is still, and is the same object as last time, is not looked at again.
  step(time: number, bodies: Body[], grip = 1, fixtures: Body[] = []) {
    const elapsed = time - this.time;
    const reset = elapsed < 0 || elapsed > 0.6;
    const { near, events } = this, { movers, pairs } = near;
    if (reset) {
      this.states.clear();
      this.impact = undefined;
      near.objects.length = this.fixed.length = 0;
    }
    const dt = reset ? 0 : elapsed;
    this.time = time;
    this.frame++;
    now.time = time;
    now.dt = dt;
    now.decay = Math.exp(-dt * 1.8);
    now.answer = 1 - Math.exp(-7 * dt);
    now.settle = Math.exp(-4 * dt);
    now.grip = grip;
    for (let i = 0; i < bodies.length; i++) this.enter(bodies[i], i);
    this.fixed.length = fixtures.length;
    for (let i = 0; i < fixtures.length; i++) {
      const o = this.fixed[i];
      if (o?.still && o.body === fixtures[i]) o.frame = this.frame;
      else this.fixed[i] = this.enter(fixtures[i], LISTED_LAST + i);
    }
    near.arrange(this.states, this.frame);
    near.sweep(dt);
    for (let i = 0; i < movers.length; i++) react(movers[i], events);
    const steps = Math.max(1, Math.ceil(dt * 40)),
      h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < movers.length; i++) {
        const o = movers[i];
        if (!o.vx && !o.vz && !o.lift && !o.incline) continue;
        o.x += o.vx * h;
        o.z += o.vz * h;
        if (o.kind === 'car' && (o.lift || o.incline || (events.ramp &&
            Math.abs(o.x - originX(events.ramp)) < 2 && events.ramp * o.vz > 0))) {
          fly(o, o.x, o.z, o.vz, events.ramp, h);
        }
      }
      this.impact = collide(pairs, movers, events, this.impact);
    }
    report(movers);
  }
}
