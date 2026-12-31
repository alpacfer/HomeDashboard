// The one camera there is. It has a place, a speed and a weight, and nobody can put it
// somewhere else: it is told where to be and gets there, pushed and turned no harder than
// somebody could who carries it. So whatever a shot asks for, the picture never cuts.
//
// It keeps up with what it is told exactly as long as that moves like a camera. Whatever is
// more than that, a shot that begins somewhere else or a car that is hit, it makes up for
// afterwards, and softly.
import { clamp, turn, type Eye } from './stage';

// What it may do at the most: how hard it goes along with what it is told, how hard it is
// pushed to catch up, and how fast it is while it does. In metres and radians a second.
type Limits = { along: number; push: number; pace: number };
const MOVES: Limits = { along: 9, push: 8, pace: 14 }, TURNS: Limits = { along: 1.3, push: 1.1, pace: 0.6 }, ZOOMS: Limits = { along: 4, push: 2.5, pace: 1.2 };
// And how much of all that may begin or end in a second: this is what takes the knocks out.
const EASES = 7;
// Fixed to a car, or in somebody's head, it goes where they go.
const HELD = 5, GRIPS = 5;
// How quickly it answers. A quarter of it is how fast what is left of a gap closes.
const QUICK = 8;
// Someone who looks straight down may turn as they like: it is the picture that turns.
const LEVEL = 0.3;
// How fast it may turn with whoever holds it, in radians a second.
const ROUND = 1.05;

// How it is pushed, along one line or in space: `gap` is how far it is from where it is to be,
// and `late` how much faster that goes than it does.
function drive(gap: number[], late: number[], limits: Limits, held: number) {
  const far = Math.hypot(...gap), pace = Math.min((QUICK / 4) * far, limits.pace, 0.85 * Math.sqrt(2 * limits.push * far)), k = far > 1e-9 ? pace / far : 0;
  const wants = gap.map((v, i) => QUICK * (v * k + late[i])), hard = Math.hypot(...wants), most = limits.push * held;
  return hard > most ? wants.map((v) => (v * most) / hard) : wants;
}
const kept = (v: number[], most: number) => {
  const long = Math.hypot(...v);
  return long > most ? v.map((one) => (one * most) / long) : v;
};

// Something with a speed that goes after something else that has one too.
class Follower {
  at: number[] = [];
  speed: number[] = [];
  private told: number[] = [];
  private pace: number[] = [];
  private force: number[] = [];
  constructor(private readonly limits: Limits) {}

  place(to: number[]) {
    this.at = [...to];
    this.told = [...to];
    this.speed = to.map(() => 0);
    this.pace = to.map(() => 0);
    this.force = to.map(() => 0);
  }
  // What it is told next has nothing to do with what it was told last, and goes this fast.
  another(pace = this.speed) {
    this.told = [];
    this.pace = [...pace];
  }
  // It lets nobody push it on, and comes to a halt as hard as it may, but for its height.
  brake(dt: number) {
    const { speed, limits } = this, most = limits.push + limits.along, k = Math.min(1, (most * dt) / (Math.hypot(speed[0], speed[2]) || 1));
    this.speed = [speed[0] * (1 - k), speed[1], speed[2] * (1 - k)];
  }
  // `eases` is how much of its force may come or go at once: let go of a car it does so gently.
  to(want: number[], dt: number, held: number, eases = held * held) {
    const { at, speed, limits, pace: before } = this, pace = this.told.length ? want.map((v, i) => (v - this.told[i]) / dt) : before;
    const along = kept(pace.map((v, i) => (v - before[i]) / dt), limits.along * held);
    const push = drive(want.map((v, i) => v - pace[i] * dt - at[i]), pace.map((v, i) => v - along[i] * dt - speed[i]), limits, held);
    // What it was pushed with while it was fixed to a car goes with that, or it would be thrown on.
    const rest = kept(this.force, (limits.along + limits.push) * Math.sqrt(eases)), more = kept(rest.map((v, i) => along[i] + push[i] - v), (limits.along + limits.push) * eases * EASES * dt);
    const force = (this.force = rest.map((v, i) => v + more[i]));
    this.speed = speed.map((v, i) => v + force[i] * dt);
    this.at = at.map((v, i) => v + this.speed[i] * dt);
    this.told = [...want];
    this.pace = pace;
  }
}

// Whether there is so much room for it at a place, to every side.
export type Fits = (x: number, z: number, y: number, r: number) => boolean;
const ROOMS = [0.45, 0.32, 0.2] as const;
// How hard it brakes for something in the way, which is a little less than it could.
const STOPS = 13, LOOKS = 0.6;

export class Operator {
  private readonly body = new Follower(MOVES);
  private readonly head = new Follower(TURNS);
  private readonly lens = new Follower(ZOOMS);
  private eye?: Eye;
  // How firmly it is held: that takes hold by and by.
  private firm = 1;

  get seen() {
    return this.eye;
  }
  // How fast it goes: to the east, up and to the south; how fast it turns, and tilts.
  get speed(): readonly [x: number, y: number, z: number] {
    const [x = 0, y = 0, z = 0] = this.body.speed;
    return [x, y, z];
  }
  get spin(): readonly [angle: number, pitch: number] {
    const [angle = 0, pitch = 0] = this.head.speed;
    return [angle, pitch];
  }

  // Where it is when the film begins. Never again after that.
  begin(eye: Eye) {
    this.body.place([eye.x, eye.height, eye.z]);
    this.head.place([eye.angle, eye.pitch]);
    this.lens.place([Math.log(eye.tele ?? 1)]);
    this.firm = 1;
    return (this.eye = { ...eye });
  }
  // It stood still for a while: time went on without it.
  rest() {
    if (this.eye) this.begin(this.eye);
  }
  // Another shot has it from here.
  another() {
    this.body.another();
    this.head.another();
    this.lens.another();
  }

  // On to where it is to be `dt` later. `held` is whether it is fixed to somebody. It goes
  // nowhere that `fits` says no to.
  move(want: Eye, dt: number, held = false, fits?: Fits): Eye {
    const { eye, body, head, lens } = this;
    if (!eye) return this.begin(want);
    if (!dt) return eye;
    const firm = (this.firm = held ? Math.min(HELD, this.firm + GRIPS * dt) : Math.max(1, this.firm - 2 * GRIPS * dt)), eases = held ? firm * firm : 1, from = body.at, rises = body.speed[1];
    // It sees a wall in time, and only goes up or down in front of it.
    if (fits && !held && this.blocked(fits)) {
      const y = body.at[1];
      body.brake(dt);
      const [x, , z] = body.at, [vx, , vz] = body.speed;
      body.to([want.x, want.height, want.z], dt, firm, eases);
      body.at = [x + vx * dt, body.at[1], z + vz * dt];
      body.speed = [vx, (body.at[1] - y) / dt, vz];
    } else body.to([want.x, want.height, want.z], dt, firm, eases);
    // And what is above it or below, for which it stops as softly.
    if (fits && !held && this.capped(fits, from, rises)) {
      const slower = Math.sign(rises) * Math.max(0, Math.abs(rises) - STOPS * dt);
      body.at[1] = from[1] + slower * dt;
      body.speed[1] = slower;
    }
    if (fits) {
      // In a tight place it may at least not get into a much tighter one: it is braking by then.
      const now = ROOMS.findIndex((r) => fits(from[0], from[2], from[1], r)), room = ROOMS[Math.min(now + 1, ROOMS.length - 1)];
      if (now >= 0 && !fits(body.at[0], body.at[2], body.at[1], room)) this.stop(from, (x, z, y) => fits(x, z, y, room));
    }
    const [angle, pitch] = head.at, level = Math.max(LEVEL, Math.cos(pitch));
    // Somebody looks round quicker than one can watch through their eyes.
    const swing = turn(want.angle - angle), most = held ? (ROUND * dt) / level : Infinity;
    head.to([angle + clamp(swing, -most, most), want.pitch], dt, firm / Math.sqrt(level), eases / level);
    head.at[1] = clamp(head.at[1], -1.45, 1.55);
    lens.to([Math.log(want.tele ?? 1)], dt, firm);
    const [x, height, z] = body.at;
    return (this.eye = { x, z, height, angle: turn(head.at[0]), pitch: head.at[1], tele: Math.exp(lens.at[0]) });
  }

  // Whether there is something in the way that it cannot stop for much later.
  private blocked(fits: Fits) {
    const { at: [x, y, z], speed: [vx, vy, vz] } = this.body, pace = Math.hypot(vx, vz), room = ROOMS.find((r) => fits(x, z, y, r));
    if (pace < 0.4 || room === undefined) return false;
    const soon = pace / (2 * STOPS) + 0.1;
    // Often enough to find a post.
    const looks = Math.ceil((Math.hypot(pace, vy) * soon) / LOOKS);
    for (let i = 1; i <= looks; i++) {
      const s = (soon * i) / looks, px = x + vx * s, pz = z + vz * s;
      // What it only sinks into, the road above all, is no reason to stop: it stays as high as it is.
      if (!fits(px, pz, y + vy * s, room) && (vy >= 0 || !fits(px, pz, y, room))) return true;
    }
    return false;
  }

  // The same straight up or down.
  private capped(fits: Fits, [x, y, z]: number[], rises: number) {
    const room = Math.abs(rises) < 0.4 ? undefined : ROOMS.find((r) => fits(x, z, y, r));
    if (room === undefined) return false;
    const far = Math.abs(rises) * (Math.abs(rises) / (2 * STOPS) + 0.1), looks = Math.ceil(far / LOOKS);
    for (let i = 1; i <= looks; i++) if (!fits(x, z, y + (Math.sign(rises) * far * i) / looks, room)) return true;
    return false;
  }

  // There is something right in front of it. It slides along that, or stays.
  private stop([x, y, z]: number[], fits: (x: number, z: number, y: number) => boolean) {
    const { body } = this, [tx, ty, tz] = body.at, [vx, vy, vz] = body.speed;
    for (const [px, py, pz, a, b, c] of [[tx, y, tz, 1, 0, 1], [x, ty, z, 0, 1, 0], [tx, ty, z, 1, 1, 0], [x, ty, tz, 0, 1, 1], [tx, y, z, 1, 0, 0], [x, y, tz, 0, 0, 1]]) if (fits(px, pz, py)) {
      body.at = [px, py, pz];
      body.speed = [vx * a, vy * b, vz * c];
      return;
    }
    body.at = [x, y, z];
    body.speed = [0, 0, 0];
  }
}
