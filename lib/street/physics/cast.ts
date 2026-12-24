// The actors of a frame, and where they come from.
//
// Three hundred and fifty things stand in the street, thirty times a second.
// Making each afresh was most of what the simulation threw away, and the
// television drops a frame whenever it clears that up. So an actor is made once
// and used again:
//
//   - StreetPhysics has two casts and takes them in turn (`stage`). What stood
//     in one frame can be read all through the next, and not after that.
//   - `place` hands out an actor with nothing left on it from its last use.
//   - Whoever needs one for longer sets `kept`, and it is theirs.
//
// They also have one shape, whoever makes them. Reading a number at a place in
// the code that has met more than four shapes costs a new object every time.
import type { Actor } from '@/lib/street/model';
import type { Ride } from '@/lib/street/chassis';
import type { Body, Kind } from './body';

const nothing: Actor['mesh'] = [];

// Every field an actor can have, always in this order. `blank` below has to
// clear each of them, and tests/street-physics.test.mjs checks that it does. Only
// `parts` stays: it is room to work in, and says nothing about whose it was.
export function createActor(): Actor {
  return {
    mesh: nothing, x: 0, y: 0, z: 0, angle: 0,
    assemble: undefined, pitch: undefined, roll: undefined, spin: undefined, pivot: undefined,
    id: undefined, key: undefined, kind: undefined, length: 0, width: 0,
    paint: undefined, style: undefined, ride: undefined, passLane: undefined,
    ownerOf: undefined, parentKey: undefined,
    step: undefined, child: undefined, braking: undefined, turning: undefined, action: undefined,
    open: undefined, rider: undefined, cargo: undefined, parts: undefined,
    reaction: undefined, intent: undefined, shock: undefined, impactSpeed: undefined,
    lift: undefined, incline: undefined, broken: undefined, bulb: undefined, circuit: undefined,
    service: undefined, urgent: undefined, pursuit: undefined, cruise: undefined,
    laneError: undefined, pushed: undefined, disabled: undefined, queued: undefined, cable: undefined,
    driver: undefined, signal: undefined, led: undefined, planned: undefined, walked: undefined, look: undefined, kept: undefined,
  } satisfies Record<keyof Actor, unknown>;
}

export function blank(a: Partial<Actor>) {
  a.mesh = nothing;
  a.x = a.y = a.z = a.angle = 0;
  a.assemble = a.pitch = a.roll = a.spin = a.pivot = undefined;
  a.id = a.key = a.kind = undefined;
  a.length = a.width = 0;
  a.paint = a.style = a.ride = a.passLane = undefined;
  a.ownerOf = a.parentKey = undefined;
  a.step = a.child = a.braking = a.turning = a.action = undefined;
  a.open = a.rider = a.cargo = undefined;
  a.reaction = a.intent = a.shock = a.impactSpeed = undefined;
  a.lift = a.incline = a.broken = a.bulb = a.circuit = undefined;
  a.service = a.urgent = a.pursuit = a.cruise = undefined;
  a.laneError = a.pushed = a.disabled = a.queued = a.cable = undefined;
  a.driver = a.signal = undefined;
  a.led = a.planned = a.walked = a.look = a.kept = undefined;
}

export function createRide(): Ride {
  return { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 };
}

// A body that lasts longer than a frame: a mechanic, a patrol car, a wreck.
export function createBody(key: string, kind: Kind, length: number, width: number) {
  const body = createActor() as Actor & Body;
  body.key = key;
  body.kind = kind;
  body.length = length;
  body.width = width;
  return body;
}

// Something of the block, for the physics to push about: an actor like the rest
// that says what `from` says and nothing else. `to` is used again if there is one.
export function copyActor(from: Actor, to?: Actor) {
  if (to) blank(to);
  return Object.assign(to ?? createActor(), from) as Actor & Body;
}

export class Cast {
  // What the physics moves of this frame: those with a kind and a key, and then
  // the same with the fixtures of the block behind them.
  readonly moving: Body[] = [];
  readonly bodies: (Actor & Body)[] = [];
  private readonly pool: Actor[] = [];
  private used = 0;
  private readonly rides: Ride[] = [];
  private riding = 0;
  // How many are in `list`. Past that is whoever stood there last time.
  private count = 0;

  // The actors, in the order they are drawn. Whoever places the last one of a
  // frame calls `close`, and until then the end of this is out of date.
  constructor(readonly list: Actor[] = []) {
    casts.set(list, this);
  }

  clear() {
    this.used = this.riding = this.count = 0;
  }

  get size() {
    return this.count;
  }

  add(a: Actor) {
    // Emptying an array gives its room back, and so it would grow every frame.
    this.list[this.count++] = a;
  }

  place() {
    const { pool } = this, i = this.used++;
    let a = pool[i];
    if (a && !a.kept) blank(a);
    else a = pool[i] = createActor();
    this.add(a);
    return a;
  }

  // Wheels for a car or a bicycle: standing still, and level.
  ride() {
    const { rides } = this, i = this.riding++;
    const ride = (rides[i] ??= createRide());
    ride.speed = ride.distance = ride.curvature = ride.pitch = ride.roll = 0;
    return ride;
  }

  // Take out everybody that `leaves` says goes, and keep the rest in order.
  dismiss(leaves: (a: Actor) => boolean) {
    const { list } = this;
    let n = 0;
    for (let i = 0; i < this.count; i++) if (!leaves(list[i])) list[n++] = list[i];
    this.count = n;
    this.close();
  }

  close() {
    if (this.list.length !== this.count) this.list.length = this.count;
    return this.list;
  }

  // Go on with a list that others may have pushed on to since.
  resume() {
    this.count = this.list.length;
    return this;
  }
}

const casts = new WeakMap<Actor[], Cast>();
// The cast a list of actors belongs to, to add to it. A list that somebody made
// by hand gets one of its own.
export function castOf(list: Actor[]) {
  return (casts.get(list) ?? new Cast(list)).resume();
}
