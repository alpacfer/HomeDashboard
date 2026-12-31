// What carries the camera of a long take: it is told where it should be, seen from whoever it
// is about (./../angles), and gets there past walls, trees, roofs and parked cars.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { Boom, clamp, look, toward, turn, vehicle, type Eye, type Place, type Stage } from '../stage';
import { by, kept, type Wish } from '../angles';
import type { Focus } from '../focus';
import { roofed } from '../ways';
import { Over } from './above';

// Up to so high above the ground it is drawn in where a wall would be in between, and from so
// high on it goes over whatever is there.
const DOWN = 3.8, UP = 7;
// How far ahead it looks for a roof, in seconds of its way.
const SOON = [0, 0.7, 1.4] as const;
// How fast it turns at the most, in radians a second, and how fast it gets to that.
const TURNS = 0.65, STARTS = 1.6, TILTS = 0.5;
// How fast the arm is drawn in and let out again, in metres a second.
const DRAWN = 10;
// How far it goes up to look over what is in the way, and how fast, in metres a second.
const HIGHER = 9, CLIMBS = 3, SINKS = 0.7;

export class Crane {
  private boom = new Boom();
  private readonly over = new Over();
  private readonly head = new Head();
  // How far the arm is from where it would be if nothing were in the way.
  private drawn?: Place;
  private last?: Place;
  private vx = 0;
  private vz = 0;
  private more = 0;
  private free?: number;
  // For how long there has been nothing to see of whom it is about.
  hidden = 0;

  // Where it is and looks now. `close` is how much of it is fixed to a car just now, from 0
  // to 1: such a camera goes where the car goes, whatever is there.
  place(stage: Stage, dt: number, focus: Focus, heading: number, wish: Wish, close: number): Eye {
    const { round, far, up, ahead, over, off, tele } = kept(wish), { actor } = focus.subject;
    const c = Math.cos(heading), s = Math.sin(heading), aside = { x: -off * s, z: off * c };
    const from = focus.place(-far, 0, heading + round), eye = { x: from.x + aside.x, z: from.z + aside.z, y: focus.up(up) };
    const to = focus.place(ahead, 0, heading), aim = { x: to.x + aside.x, z: to.z + aside.z, y: focus.up(over) };
    const pivot = { x: focus.x, z: focus.z, y: focus.up(0.78 * focus.high) }, high = eye.y - land(eye.x, eye.z), free = Math.max(close, this.freed(stage, dt, eye, high));
    const at: Place = { ...eye };
    if (free < 1) {
      // What is close to them is not in the way: the car that somebody gets out of.
      const held = this.boom.hold(stage, dt, pivot, eye, actor, by([0.9, 1.4, 2.6, 5], focus.length)), d = (this.drawn ??= { x: held.x - eye.x, z: held.z - eye.z, y: held.y - eye.y });
      const dx = held.x - eye.x - d.x, dz = held.z - eye.z - d.z, dy = held.y - eye.y - d.y, far = Math.hypot(dx, dz, dy), k = far ? Math.min(toward(12, dt), (DRAWN * dt) / far) : 0;
      d.x += dx * k;
      d.z += dz * k;
      d.y += dy * k;
      at.x += d.x * (1 - free);
      at.z += d.z * (1 - free);
      at.y += d.y * (1 - free);
    } else if (this.drawn) {
      // Nothing it knew holds any more, once it is needed again.
      this.boom = new Boom();
      this.drawn = undefined;
    }
    if (this.last && dt) {
      const k = toward(4, dt);
      this.vx += ((at.x - this.last.x) / dt - this.vx) * k;
      this.vz += ((at.z - this.last.z) / dt - this.vz) * k;
    }
    this.last = at;
    const { x, z, height } = this.clear(stage, dt, { ...look(at, aim, tele), height: at.y + this.more });
    this.watch(stage, dt, pivot, { x, z, y: height }, free, close, actor);
    // Looked at from where it is, now that it has been drawn in and lifted.
    return this.head.follow(look({ x, z, y: height }, aim, tele), dt);
  }

  // How much of the arm nothing is in the way of: all of it where it is above whatever stands
  // there, and none of it down among the hedges and the walls.
  private freed({ space }: Stage, dt: number, { x, z, y }: Place, high: number) {
    const over = clamp((high - DOWN) / 1.5) * clamp((y - space.roof(x, z, 1)) / 1.2), now = Math.max(over, clamp((high - UP) / 3));
    this.free = this.free === undefined || !dt ? now : this.free + (now - this.free) * toward(now > this.free ? 2 : 4, dt);
    return this.free > 0.995 ? 1 : this.free;
  }

  // Whether there is anything to see of them from where it is.
  private watch({ space, actors }: Stage, dt: number, pivot: Place, at: Place, free: number, close: number, actor: Actor) {
    const under = roofed(pivot, at);
    let blocked: boolean;
    if (close > 0.6) blocked = space.stands(at.x, at.z, at.y + 0.1) || vehicle(actors, at.x, at.z, 0.1, actor) + land(at.x, at.z) > at.y;
    else if (free > 0.5) blocked = space.reach(pivot.x, pivot.z, pivot.y, at.x, at.z, at.y) < 1;
    else blocked = this.boom.blind() || space.stands(at.x, at.z, at.y);
    blocked ||= under;
    // Whatever scrapes along a car is over sooner than a tree that goes by.
    this.hidden = blocked ? this.hidden + dt * (close > 0.6 ? 3 : 1) : Math.max(0, this.hidden - 2 * dt);
    this.more = clamp(this.more + (blocked && !under && free > 0.5 && close < 0.5 ? CLIMBS : -SINKS) * dt, 0, HIGHER * free);
  }

  // Over the roofs that it comes to, and not only over the one below.
  private clear(stage: Stage, dt: number, eye: Eye): Eye {
    const { space } = stage, above = eye.height - land(eye.x, eye.z);
    if (above < 7) return this.over.clear(stage, dt, eye, 3);
    let most = -Infinity;
    for (const soon of SOON) most = Math.max(most, space.roof(eye.x + this.vx * soon, eye.z + this.vz * soon, 3));
    return this.over.clear(stage, dt, eye, 3, 2.5, most);
  }
}

// The head it is on. It is heavy: it starts and stops turning softly.
export class Head {
  private angle?: number;
  private aim = 0;
  private spin = 0;
  private pitch = 0;
  // One that stands on a post turns quicker than one that is carried, and gets there quicker too.
  constructor(private readonly most = TURNS) {}
  follow(eye: Eye, dt: number): Eye {
    if (this.angle === undefined || !dt) {
      this.angle = eye.angle;
      this.pitch = eye.pitch;
    } else {
      const agile = this.most / TURNS, quick = STARTS * agile * dt, tilts = TILTS * agile * dt, wants = clamp(turn(eye.angle - this.aim) / dt + 5 * turn(eye.angle - this.angle), -this.most, this.most);
      this.spin += clamp(wants - this.spin, -quick, quick);
      this.angle += this.spin * dt;
      this.pitch += clamp(eye.pitch - this.pitch, -tilts, tilts);
    }
    this.aim = eye.angle;
    return { ...eye, angle: this.angle, pitch: this.pitch };
  }
}
