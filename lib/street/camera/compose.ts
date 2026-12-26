// What makes a picture worth looking at: whom it is about is in it and can be seen, somebody
// else goes by, and there is something further off. The director asks this about every shot
// before it takes one, and about the one that is on.
import { land } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import { clamp, tallness, turn, type Eye, type Rig, type Stage } from './stage';

// How wide the lens is: half the picture, for every metre that something is away.
const WIDE = 0.829, HIGH = 0.466;
// Where something is in the picture, from -1 to 1 across and down, and how far off.
export function spotOf({ x, z, height, angle, pitch, tele = 1 }: Eye, tx: number, tz: number, y: number) {
  const dx = tx - x, dz = tz - z, up = y - height, c = Math.cos(angle), s = Math.sin(angle), cp = Math.cos(pitch), sp = Math.sin(pitch), ahead = -(dx * s + dz * c);
  const far = ahead * cp - up * sp, k = tele / Math.max(0.1, far);
  return { x: ((dx * c - dz * s) * k) / WIDE, y: (-(ahead * sp + up * cp) * k) / HIGH, far, size: k / HIGH };
}

// Whether somebody is in the picture and nothing is in between. `edge` is how near its rim they
// may be: at 1 they are half out of it.
export function sees({ space }: Stage, eye: Eye, actor: Actor, edge = 0.86) {
  const y = land(actor.x, actor.z) + actor.y + (actor.lift ?? 0) + 0.65 * tallness(actor), at = spotOf(eye, actor.x, actor.z, y);
  return at.far > 0.4 && Math.abs(at.x) < edge && Math.abs(at.y) < edge && space.reach(eye.x, eye.z, eye.height, actor.x, actor.z, y) > 0.93;
}

// How much goes on in the picture: everybody in it who moves, by how large they are and how near
// the middle. Up to so many, and whoever is smaller than that does not count.
const CROWD = 4, SMALL = 0.045, FARTHEST = 75;
const WORTH: Partial<Record<NonNullable<Actor['kind']>, number>> = { walker: 1.3, bike: 1.2, car: 0.8, bus: 1.6 };
// `later` is in how many seconds, if everybody goes on as they do.
export function livesIn(stage: Stage, eye: Eye, but?: Actor, later = 0, paceOf?: (key: string) => { vx: number; vz: number } | undefined) {
  let sum = 0;
  for (const one of stage.actors) {
    const worth = one.kind && WORTH[one.kind], pace = later && one.key ? paceOf?.(one.key) : undefined, a = pace && worth ? { ...one, x: one.x + pace.vx * later, z: one.z + pace.vz * later } : one;
    if (!worth || one === but || a.parentKey || a.queued || Math.abs(a.x - eye.x) > FARTHEST || Math.abs(a.z - eye.z) > FARTHEST) continue;
    const high = tallness(a), at = spotOf(eye, a.x, a.z, land(a.x, a.z) + a.y + 0.6 * high), size = Math.max(high, 0.5 * (a.length ?? 0)) * at.size;
    if (at.far < 1.5 || size < SMALL || Math.abs(at.x) > 0.85 || Math.abs(at.y) > 0.85 || !sees(stage, eye, a)) continue;
    sum += worth * (1 - 0.5 * Math.hypot(at.x, at.y)) * (0.35 + 0.65 * clamp(size / 0.3));
    if (sum > CROWD) return CROWD;
  }
  return sum;
}

// How far one sees past whatever it is about, up to so many metres.
const DEEP = 55;
export function depthOf({ space }: Stage, { x, z, height, angle, pitch }: Eye) {
  const tx = x - DEEP * Math.sin(angle), tz = z - DEEP * Math.cos(angle);
  return space.reach(x, z, height, tx, tz, Math.max(land(tx, tz) + 2, height - DEEP * Math.tan(clamp(pitch, -0.2, 0.35))));
}

// What a shot is worth as a picture, on top of what goes on in it, seen from where the camera is
// now: `eye` is where that would have to go. What is behind the camera costs it a turn.
const TURNS = 13, LIVES = 6, ALONE = 45, OPEN = 7, UNSEEN = 45, WHIPS = 60;
export function judge(stage: Stage, rig: Rig, eye: Eye, own = false) {
  const { subject } = rig, now = stage.eye!, actor = subject?.actor, lives = own ? 1 : livesIn(stage, eye, actor);
  // From right above it does not matter which way is up.
  let sum = LIVES * lives + OPEN * depthOf(stage, eye) - TURNS * Math.abs(turn(eye.angle - now.angle)) * clamp(1.6 * Math.cos(eye.pitch));
  if (!subject) return sum - (lives < 0.25 && !rig.through ? ALONE : 0);
  if (!own && !rig.through && !sees(stage, eye, actor!)) sum -= UNSEEN;
  // From a post one turns after them, and close by that is fast.
  if (rig.family === 'tripod' && subject.speed > 1) sum -= WHIPS * Math.max(0, subject.speed / Math.max(4, Math.hypot(subject.x - eye.x, subject.z - eye.z)) - 0.22);
  return sum;
}
