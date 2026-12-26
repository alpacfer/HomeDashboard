// What a camera is told about the street, whom it follows there, and how it is held.
import type { Light } from '@/lib/shared/light';
import type { ConditionKind } from '@/lib/data/weather';
import type { Actor } from '@/lib/street/model';
import type { Impact } from '@/lib/street/physics';
import type { Bus } from '@/lib/street/traffic';
import type { Outing } from '@/lib/street/people/town/outing';
import type { Railway, Train } from '@/lib/street/trains';
import { land } from '@/lib/street/land';
import { isChild, isSenior } from '@/lib/street/who';
import type { Clearance } from './clearance';
import { hash, type Framing } from './framing';

export type Chat = { a: string; b: string; since: number; until: number };
export type Stage = {
  // Seconds on the clock, by which a camera moves. Then the moment at which the actors are where
  // they are, if that is another one because a picture was late, and how many seconds after it
  // what is decided now is on screen.
  t: number;
  moment?: number;
  ahead: number;
  actors: readonly Actor[];
  space: Clearance;
  impact?: Impact;
  trips: readonly Bus[];
  // The time of day that the buses go by, in milliseconds.
  now: number;
  light: Light;
  weather?: ConditionKind;
  // Who is on the way to the Lidl or back, and the trains.
  outings?: readonly Outing[];
  rail?: Pick<Railway, 'due'> & { readonly trains: readonly Train[] };
  // Who stands and talks to whom, by name, and until when as far as they know; who is out with
  // somebody; and whether what is heard just now has an end that is worth waiting for.
  chats?: readonly Chat[];
  company?: ReadonlySet<string>;
  talking?: boolean;
  // Where the camera is, and whether somewhere is near enough for it to go there. Nobody to
  // ask, and everywhere is.
  eye?: Eye;
  // Whether something is due to be said as soon as the camera has come to somebody.
  eager?: boolean;
  // How many metres somebody on foot has to go before they are indoors, if that is known.
  left?(key: string): number | undefined;
  // Whether the film wants to go on from here, along with somebody.
  rides?: boolean;
  near?(x: number, z: number): boolean;
};

export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const ease = (u: number) => {
  const v = clamp(u);
  return v * v * (3 - 2 * v);
};
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const turn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
// How much of the way to where it should be something goes in `dt`, at a rate a second.
export const toward = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

// How tall somebody on foot is, next to an adult. The bigger children have the odd
// numbers (lib/street/model/people/looks.ts).
export const stature = ({ look }: Actor) =>
  look === undefined ? 1 : isChild(look) ? (look & 1 ? 0.72 : 0.6) : isSenior(look) ? 0.93 : 1;

// How high what a road user drives or walks in is.
export function tallness(actor: Actor) {
  const { kind, width = 0 } = actor;
  if (kind === 'bus') return 3.2;
  if (kind === 'walker') return 1.8 * stature(actor);
  if (kind === 'bike') return 1.8;
  return width > 2 ? 3 : 1.6;
}

// Somebody the camera follows: where they will be by the time the picture is on
// screen, going on as they do now. By name, or who has none, as nobody on the
// motorway has, by where they must be next.
export class Subject {
  // As the actors have it: `y` is above the ground there.
  x = 0;
  z = 0;
  y = 0;
  angle = 0;
  speed = 0;
  // How fast it turns, and how hard it pulls or brakes.
  spin = 0;
  pull = 0;
  length = 0;
  width = 0;
  // Next to an adult, for whoever is on foot.
  readonly tall: number;
  private at = -Infinity;
  private since = 0;
  // The actor is written over from one frame to the next.
  private last = { x: 0, z: 0, angle: 0 };

  // `vx` and `vz` are how fast they go, if that is known already.
  constructor(public actor: Actor, private vx = 0, private vz = 0) {
    this.length = actor.length ?? 0;
    this.width = actor.width ?? 0;
    this.speed = Math.hypot(vx, vz);
    this.tall = stature(actor);
  }

  // Whether they are on their way through a door, onto a bench or into a bus, where no
  // camera can come along.
  get leaves() {
    return !!this.actor.guided && this.speed > 0.25;
  }

  // Says whether they are still there.
  follow({ t: clock, moment: t = clock, ahead, actors }: Stage) {
    const { actor: before } = this, dt = t - this.at;
    if (dt === 0) return true;
    const first = this.at === -Infinity;
    if (first) this.last = { x: before.x, z: before.z, angle: before.angle };
    const { last } = this, now = first ? before : this.find(actors, dt);
    if (!now || (!first && Math.hypot(now.x - last.x, now.z - last.z) > 3 + 45 * dt)) return false;
    if (!first) {
      const vx = (now.x - last.x) / dt, vz = (now.z - last.z) / dt, k = this.at === this.since && !this.speed ? 1 : toward(9, dt);
      const speed = this.speed;
      this.vx += (vx - this.vx) * k;
      this.vz += (vz - this.vz) * k;
      this.speed = Math.hypot(this.vx, this.vz);
      this.spin += (clamp(turn(now.angle - last.angle) / dt, -2.5, 2.5) - this.spin) * toward(7, dt);
      this.pull += (clamp((this.speed - speed) / dt, -9, 9) - this.pull) * toward(5, dt);
    } else this.since = t;
    this.actor = now;
    this.at = t;
    this.last = { x: now.x, z: now.z, angle: now.angle };
    this.x = now.x + this.vx * ahead;
    this.z = now.z + this.vz * ahead;
    this.y = now.y + (now.lift ?? 0);
    this.angle = now.angle + this.spin * ahead;
    return true;
  }

  private find(actors: readonly Actor[], dt: number) {
    const { key } = this.actor, { vx, vz, last } = this;
    if (key) return actors.find((a) => a.key === key);
    const x = last.x + vx * dt, z = last.z + vz * dt;
    let best: Actor | undefined, near = this.at === this.since ? 2.4 : 1.6;
    for (const a of actors) {
      if (a.key || a.kind || Math.cos(a.angle - last.angle) < 0.9) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < near) [near, best] = [d, a];
    }
    return best;
  }

  // A place seen from here: so far ahead, and so far to the right.
  from(ahead: number, aside: number, angle = this.angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return { x: this.x + ahead * c - aside * s, z: this.z + ahead * s + aside * c };
  }

  // Height above the sea, of so much above the wheels.
  up(metres: number) {
    return land(this.x, this.z) + this.y + metres;
  }
}

// Where a camera is and which way it looks: heights are above the sea, `angle` is that
// of `aim` in ./framing, and `pitch` is down.
export type Eye = { x: number; z: number; height: number; angle: number; pitch: number; tele?: number };
export type Place = { x: number; z: number; y: number };

export const look = (from: Place, to: Place, tele?: number): Eye => ({
  x: from.x, z: from.z, height: from.y, angle: Math.atan2(from.x - to.x, from.z - to.z),
  pitch: Math.atan2(from.y - to.y, Math.hypot(to.x - from.x, to.z - from.z)), tele,
});
export const frame = ({ angle, ...eye }: Eye, rest?: Omit<Framing, 'camera'>): Framing =>
  ({ camera: { ...eye, angle, c: Math.cos(angle), s: Math.sin(angle) }, ...rest });

// One way of filming, set up for one take. Which there are: ./rigs.
export type Rig = {
  name: string;
  // Two of a family in a row look alike.
  family: 'behind' | 'inside' | 'above' | 'flight' | 'low' | 'tripod';
  // How many seconds it is good for.
  length: number;
  subject?: Subject;
  // The picture `age` seconds into the take, and `dt` after the one before it. Nothing
  // once there is nothing left to see.
  at(stage: Stage, age: number, dt: number): Framing | undefined;
  // Whether something is in the way just now.
  blind?(): boolean;
  // Whether it is fixed to somebody just now, and goes where they go.
  held?(): boolean;
  // Whether it goes where there seems to be no room just now, and knows the way by itself: in
  // at a door, or along with a train. Nobody takes the camera from it there.
  through?(): boolean;
  // It knows by itself what to do when they stand and wait.
  patient?: boolean;
  // Whether it stays as it is now for as long as somebody has something to say. Without this it
  // is so for all but those who stand somewhere and see them go by.
  steady?(): boolean;
  // What it does at the moment, for the tools.
  view?(): string;
};
// A shot that suits what goes on just now. The director in ./director chooses among these.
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
  // It goes on with the same one from shot to shot.
  story?: boolean;
  // Where it is, if that is out in the town.
  where?: { x: number; z: number };
  // It ends somewhere else, further on: that is as good a way to go on as any.
  goes?: boolean;
  // It is with somebody who goes where the film wants to go: the director says so. And what it
  // was worth before it was tried out.
  rides?: boolean;
  score?: number;
  // Only for whoever asks for it by name.
  rare?: boolean;
  make(salt: number): Rig;
};
// A number from 0 to 1 that is always the same for this take.
export const part = (salt: number, n: number) => (hash(salt + n * 7919) % 4096) / 4095;
export const either = (salt: number, n = 0) => (hash(salt + n * 104729) & 64 ? 1 : -1);

// The head of a tripod. It turns no faster than somebody could follow the picture, so
// what goes past close by leaves it for a moment.
export function head(most = 2.6) {
  let angle: number | undefined;
  return (eye: Eye, dt: number): Eye => {
    if (angle === undefined || !dt) angle = eye.angle;
    else angle += clamp(turn(eye.angle - angle), -most * dt, most * dt);
    return { ...eye, angle };
  };
}

// The top of the vehicle that stands here, above the ground. Nothing: -Infinity.
export function vehicle(actors: readonly Actor[], x: number, z: number, room: number, except?: Actor) {
  let top = -Infinity;
  for (const a of actors) {
    if (a === except || !a.length || a.length < 2.5 || a.kind === 'wall') continue;
    const dx = x - a.x, dz = z - a.z;
    if (dx * dx + dz * dz > 81) continue;
    const c = Math.cos(a.angle), s = Math.sin(a.angle);
    if (Math.abs(dx * c + dz * s) > a.length / 2 + room || Math.abs(dz * c - dx * s) > (a.width ?? 0) / 2 + room) continue;
    top = Math.max(top, a.y + (a.lift ?? 0) + tallness(a));
  }
  return top;
}

// How far ahead the arm of a camera looks, in seconds.
const SOON = 0.4;

// The arm a camera is on. It is drawn in where a wall would be between the camera and
// what it looks at, lifted over a car that stands where the camera would be, and says
// for how long nothing has been seen for what is in between.
export class Boom {
  hidden = 0;
  private blocked = false;
  readonly blind = () => this.blocked;
  private arm = 1;
  private lift = 0;
  private fresh = true;
  private last?: Place;

  // Whoever is within `clear` metres of the pivot is what it is all about, and not in
  // the way.
  hold(stage: Stage, dt: number, pivot: Place, eye: Place, except?: Actor, clear = 0): Place {
    const { space, actors } = stage, ground = land(eye.x, eye.z);
    const room = (x: number, z: number) => clamp(space.reach(pivot.x + x, pivot.z + z, pivot.y, eye.x + x, eye.z + z, eye.y) * 1.02 - 0.04, 0.2, 1);
    // Also how much there will be in a moment. Along a row of trees the arm would go
    // in and out with every one of them, so it comes in early and goes out slowly.
    const k = this.last && dt ? SOON / dt : 0, from = this.last ?? pivot, now = room(0, 0);
    const free = k ? Math.min(now, room((pivot.x - from.x) * k, (pivot.z - from.z) * k)) : now;
    this.last = pivot;
    this.arm += (free - this.arm) * (this.fresh ? 1 : toward(now < this.arm ? 9 : free < this.arm ? 4 : 0.7, dt));
    const x = mix(pivot.x, eye.x, this.arm), z = mix(pivot.z, eye.z, this.arm), y = mix(pivot.y, eye.y, this.arm);
    const over = y - ground < 4.5 ? Math.max(0, ground + vehicle(actors, x, z, 0.9, except) + 0.45 - y) : 0;
    this.lift += (over - this.lift) * (this.fresh ? 1 : toward(over > this.lift ? 6 : 1.3, dt));
    this.fresh = false;
    const at = { x, z, y: y + this.lift };
    // Nor is there anything to see from right up against them.
    const close = except && vehicle([except], x, z, 0.8) + ground > at.y;
    this.blocked = this.arm < 0.36 || !!close || this.screened(stage, pivot, at, except, clear);
    this.hidden = this.blocked ? this.hidden + dt : Math.max(0, this.hidden - 2 * dt);
    return at;
  }

  private screened({ actors }: Stage, pivot: Place, at: Place, except: Actor | undefined, clear: number) {
    const far = Math.hypot(at.x - pivot.x, at.z - pivot.z);
    for (const u of [0.3, 0.5, 0.7, 0.88]) {
      if (u * far < clear) continue;
      const x = mix(pivot.x, at.x, u), z = mix(pivot.z, at.z, u);
      if (vehicle(actors, x, z, 0, except) + land(x, z) > mix(pivot.y, at.y, u)) return true;
    }
    return false;
  }
}

// Whether there is nothing over somebody, here and where they are a little later: only from
// above does one get into their head, or out of it again.
const RISES = [0.8, 1.7, 2.8, 4.2] as const;
export function openAbove(space: Clearance, x: number, z: number, y: number, vx = 0, vz = 0, soon = 2) {
  for (let t = 0; t <= soon; t += 0.5) for (const up of RISES) if (!space.free(x + vx * t, z + vz * t, y + up, 0.4)) return false;
  return true;
}
