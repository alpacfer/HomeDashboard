// The conductor: one step of the whole street, in order.
import { StreetEvents } from '@/lib/street/events';
import { level, now, span, type Body, type Impact, type ObjectState } from './body';
import { mount, Riders } from './bikes/riders';
import { bind, Fleet } from './cars/fleet';
import { Cast } from './cast';
import { collide } from './contact';
import { watchTown } from './crossings';
import { watch } from './junctions';
import { react } from './react';
import { createState, refresh, report } from './state';
import { Sweep } from './sweep';
import { Watch, type View } from './watch';

// Fixtures are listed after every other body.
const LISTED_LAST = 1e6;
// The street begins anew after a gap of more seconds than this.
const PATIENCE = 0.6;

export class StreetPhysics {
  readonly events = new StreetEvents();
  // Those who drive through the street by themselves.
  readonly fleet = new Fleet();
  // And those who ride a bicycle.
  readonly riders = new Riders();
  private states = new Map<string, ObjectState>();
  private near = new Sweep();
  private listed: ObjectState[] = [];
  private fixed: ObjectState[] = [];
  // The same with the posts of the traffic lights, which are listed every frame because
  // their lamps change: whoever looks for a way has to see those as well.
  private solid: ObjectState[] = [];
  private frame = 0;
  // Whether all that was known has just been dropped.
  private fresh = true;
  private time = -Infinity;
  private cast = new Cast();
  private rested = new Cast();
  // Who is in the picture, and of the others whose turn it is; the frame that this was last
  // asked for, and how many rest in it.
  private watch = new Watch();
  private called = NaN;
  resting = 0;
  // How many have come so far: their numbers spread the turns evenly over the frames.
  private count = 0;
  impact?: Impact;
  // How high the ground is, over the land. Whoever has a block says so.
  surface?: typeof level;

  // An empty cast for a new frame. The one before stays as it is until the next.
  stage() {
    const cast = this.rested;
    this.rested = this.cast;
    this.cast = cast;
    cast.clear();
    return cast;
  }

  // Everybody as the last step left them, the fixtures of the block among them.
  get road(): readonly ObjectState[] {
    return this.near.objects;
  }

  // The same without the walls and posts that stand where they stood.
  get traffic(): readonly ObjectState[] {
    return this.near.movers;
  }

  // The record of the one that was so manieth in the list of the last step.
  at(index: number): ObjectState | undefined {
    return this.listed[index];
  }

  // Where the camera on screen is, and the one that comes next: whoever neither of them sees
  // needs less work in the frame after this one. See ./watch.
  look(on: View, next: View) {
    this.watch.look(on, next);
  }
  // Whose turn it is in the frame that begins now. Nobody has to call this before `step`,
  // unless they ask for `turn`.
  begin(time: number) {
    if (time === this.called) return;
    this.called = time;
    const elapsed = time - this.time;
    this.resting = elapsed > 0 && elapsed <= PATIENCE ? this.watch.call(time, elapsed, this.frame, this.near.movers) : 0;
  }
  // For the mind of somebody on foot, before `step`: how many seconds it is since their last
  // turn, and 0 if this is not one. Whoever asks is given turns from then on.
  turn(key: string, dt: number) {
    const o = this.states.get(key);
    if (!o) return dt;
    o.turns = true;
    return o.rests ? 0 : o.turned === this.time ? dt : this.called - o.turned;
  }

  // Bring the state of one body up to this frame, before anything moves.
  private enter(body: Body, order: number, last: number, time: number) {
    const { x, z, angle, key, kind } = body;
    if (kind === 'car') body.impactSpeed = 0;
    // Whoever drives or rides knows their own record, if it is one of the last frame.
    const own = body.driver ? body.driver.state : body.cyclist?.state;
    let o = own && own.key === key && own.frame === this.frame - 1 && !this.fresh ? own : this.states.get(key);
    if (o && o.rests && o.kind === kind) {
      o.body = body;
      o.frame = this.frame;
      o.order = order;
      o.edge = o.x - o.spanX;
      return o;
    }
    body.reaction = body.intent = undefined;
    // For whoever has sat out some frames this one is as long as all of them. What has only
    // just been knocked over has not sat out any.
    if (o && (kind === 'wall' || kind === 'pole')) o.turned = last;
    span(time - (o ? o.turned : last));
    const leap = o ? (o.goal.x - x) ** 2 + (o.goal.z - z) ** 2 : 0, leapt = leap > (1 + now.dt * 28) ** 2;
    if (o && leapt && kind === 'car' && o.kind === kind && leap < 36) {
      // It was put somewhere else, and not far off. The car itself stays where it is,
      // and follows.
      o.goal.x = x;
      o.goal.z = z;
      o.goal.angle = angle;
      o.goalC = Math.cos(angle);
      o.goalS = Math.sin(angle);
    } else if (!o || o.kind !== kind || leapt) {
      o = createState(body);
      o.slot = this.count++;
      o.turned = last;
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
    refresh(o);
    if (o.driver && o.driver.state !== o) bind(o.driver, o);
    if (o.cyclist && o.cyclist.state !== o) mount(o.cyclist, o);
    return o;
  }

  // `fixtures` are the bodies that stand in the same place every frame. One
  // that is still, and is the same object as last time, is not looked at again.
  step(time: number, bodies: Body[], grip = 1, fixtures: Body[] = []) {
    this.begin(time);
    const elapsed = time - this.time;
    const reset = elapsed < 0 || elapsed > PATIENCE;
    const { near, events } = this, { movers, pairs } = near;
    this.fresh = reset;
    if (reset) {
      this.states.clear();
      this.impact = undefined;
      near.objects.length = this.fixed.length = 0;
    }
    const dt = reset ? 0 : elapsed, last = reset ? time : this.time;
    this.time = time;
    this.frame++;
    now.time = time;
    now.dt = dt;
    now.decay = Math.exp(-dt * 1.8);
    now.answer = 1 - Math.exp(-7 * dt);
    now.settle = Math.exp(-4 * dt);
    now.grip = grip;
    now.surface = this.surface ?? level;
    const { solid } = this;
    solid.length = 0;
    this.listed.length = bodies.length;
    for (let i = 0; i < bodies.length; i++) {
      const o = (this.listed[i] = this.enter(bodies[i], i, last, time));
      if (o.kind === 'pole') solid.push(o);
    }
    this.fixed.length = fixtures.length;
    for (let i = 0; i < fixtures.length; i++) {
      const o = this.fixed[i];
      if (o?.still && o.body === fixtures[i]) o.frame = this.frame;
      else this.fixed[i] = this.enter(fixtures[i], LISTED_LAST + i, last, time);
      solid.push(this.fixed[i]);
    }
    span(dt);
    near.arrange(this.states, this.frame, this.resting > 0);
    near.sweep(dt);
    watch(time);
    watchTown(time);
    this.fleet.crowd.gather(movers, solid, this.resting > 0);
    for (let i = 0; i < movers.length; i++) {
      const o = movers[i];
      if (o.rests) continue;
      span(time - o.turned);
      react(o, events, this.fleet.crowd);
      o.turned = time;
    }
    span(dt);
    const steps = Math.max(1, Math.ceil(dt * 40)),
      h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < movers.length; i++) {
        const o = movers[i];
        if (!o.vx && !o.vz) continue;
        o.x += o.vx * h;
        o.z += o.vz * h;
      }
      this.impact = collide(pairs, movers, events, this.impact);
    }
    report(movers);
  }
}
