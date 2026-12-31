// What keeps the camera out of everything that is there, whoever holds it: it looks where the
// camera will be in a moment, and says how far that has to be lifted to be clear of the walls,
// the roofs, the trees and whoever drives by.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { byRailway, locate, railAt } from '@/lib/street/town/rail';
import { clamp, tallness, toward, type Eye, type Stage } from './stage';

// How many seconds ahead it looks, how high it goes at the most, and by what steps.
const SOON = [0, 0.35, 0.8, 1.3, 1.9] as const, HIGHEST = 16, LITTLE = 1.5, STEP = 0.5;
// And on a way that is known, for how long it goes straight on all the same.
const KNOWN = 0.4, BESIDE = 0.8;
// The room it keeps, to what stands and to whoever moves, and over the ground.
const ROOM = 0.7, TIGHT = 0.45, PASSING = 0.85, OVER = 0.55, ASIDE = 1.05;
// How far somebody who drives comes in a second, more or less.
const COMES = 7;
// How quickly it goes up, and how quickly down again, a second: slowly enough to be over the next
// car as well, and not to bob from one to the other.
const UP = 3.5, DOWN = 0.45, SETTLES = 2.5;

export class Guard {
  private lift = 0;
  // How far to the side, for a post.
  private east = 0;
  private south = 0;

  // `held` is one that is fixed to somebody: it goes where they go. `way` is where it will be so
  // many seconds from now, if it is on a way that is known: that one goes round what is there, and
  // whoever looks straight on would lift it over things that it never comes to. `into` is whom it goes
  // to sit with: it is not lifted over them.
  keep({ space, actors, eye: now }: Stage, eye: Eye, speed: readonly number[], dt: number, held = false, way?: (soon: number) => { x: number; z: number; y: number }, into?: Actor): Eye {
    let need = 0;
    // Beside its way it knows nothing of what is there.
    const on = !!way && !!now && Math.hypot(now.x - eye.x, now.height - eye.height, now.z - eye.z) < BESIDE;
    // Where it is to be, and where it is on its way there.
    if (!held) for (const from of now ? [eye, now] : [eye]) for (const s of SOON) {
      if (on && from === now && s > KNOWN) break;
      const there = from === eye ? way?.(s) : undefined;
      const x = there?.x ?? from.x + speed[0] * s, z = there?.z ?? from.z + speed[2] * s, y = there?.y ?? eye.height + Math.min(0, speed[1]) * s;
      need = Math.max(need, ground(x, z, y) + OVER - y, over(actors, x, z, y, s, into) - y);
      if ((on && there) || space.free(x, z, y + need, ROOM)) continue;
      // A shot in a narrow place is there on purpose.
      const most = !way && space.free(x, z, y + need, TIGHT) ? need + LITTLE : HIGHEST;
      for (let h = need + STEP; h <= most; h += STEP) if (space.free(x, z, y + h, ROOM)) {
        // What is further off than a moment may yet be passed by.
        need = Math.max(need, h * (s > 0.5 ? 0.7 : 1));
        break;
      }
    }
    // Under a tree it does not go up into that, whoever comes.
    if (now && need > 0 && space.free(now.x, now.z, now.height, TIGHT)) for (let y = now.height + STEP; y <= eye.height + need; y += STEP) if (!space.free(now.x, now.z, y, TIGHT)) {
      need = Math.max(0, Math.min(need, y - 2 * STEP - eye.height));
      break;
    }
    // A lamp or a signal is too high for that, and one step to the side will do.
    let [east, south] = [0, 0];
    if (!held) for (const s of SOON) {
      const there = way?.(s), x = there?.x ?? eye.x + speed[0] * s, z = there?.z ?? eye.z + speed[2] * s, post = postAt(actors, x, z, there?.y ?? eye.height, ASIDE);
      if (!post) continue;
      // To the side that it is on already, right across its way.
      const dx = x - post.x, dz = z - post.z, pace = Math.hypot(speed[0], speed[2]), [ax, az] = pace > 0.5 ? [-speed[2] / pace, speed[0] / pace] : [dx, dz], hand = dx * ax + dz * az < 0 ? -1 : 1, long = Math.hypot(ax, az) || 1;
      const by = ASIDE - Math.abs(dx * ax + dz * az) / long;
      [east, south] = [(hand * by * ax) / long, (hand * by * az) / long];
      break;
    }
    const k = toward(east || south ? UP : DOWN, dt);
    this.east += (east - this.east) * k;
    this.south += (south - this.south) * k;
    this.lift += (need - this.lift) * toward(need > this.lift ? UP : held ? SETTLES : DOWN, dt);
    // What it was lifted by it comes down softly, also into a car.
    return held ? { ...eye, height: eye.height + this.lift } : { ...eye, x: eye.x + this.east, z: eye.z + this.south, height: eye.height + this.lift };
  }
  // Another shot begins, from where the camera is.
  release() {
    this.lift = this.east = this.south = 0;
  }
}

// How high the ground is under a camera at `y`. The land goes on over the cutting as if there
// were none, and the platforms and the rails are down in it. It takes long to find out where
// along the line that is, so only somebody who would be under the land is asked for it.
export function ground(x: number, z: number, y: number) {
  const top = land(x, z);
  return y > top + ROOM || !byRailway(x, z) ? top : Math.min(top, railAt(locate(x, z).d));
}

// A lamp, a signal or a sign that is within `r` metres. They belong to nobody's walls, since
// they can be run over.
export function postAt(actors: readonly Actor[], x: number, z: number, y: number, r: number) {
  for (const a of actors) {
    if (a.kind !== 'pole' || a.broken || (a.length ?? 0) > 1.2 || (x - a.x) ** 2 + (z - a.z) ** 2 > r * r) continue;
    const up = y - land(a.x, a.z) - a.y;
    if (up > -0.3 && up < tallOf(a.mesh) + 0.3) return a;
  }
}
const heights = new WeakMap<Actor['mesh'], number>();
function tallOf(mesh: Actor['mesh']) {
  let y = heights.get(mesh);
  if (y === undefined) {
    y = 0;
    for (const { points } of mesh) for (const point of points) y = Math.max(y, point[1]);
    heights.set(mesh, y);
  }
  return y;
}

// How high a camera must be here, `soon` from now, to be clear of whoever drives by.
function over(actors: readonly Actor[], x: number, z: number, y: number, soon: number, but?: Actor) {
  let most = -Infinity;
  for (const a of actors) {
    if (!a.length || a.length < 1.4 || a.kind === 'wall' || a.kind === 'pole' || a.parentKey || a === but) continue;
    const dx = x - a.x, dz = z - a.z, near = a.length / 2 + PASSING + 1;
    if (dx * dx + dz * dz > (near + 16 * soon) ** 2) continue;
    // A little longer to the front, by where it will be.
    const c = Math.cos(a.angle), s = Math.sin(a.angle), along = dx * c + dz * s, aside = Math.abs(dz * c - dx * s), room = a.length / 2 + PASSING;
    if (along < -room || along > room + (a.kind === 'parked' || a.queued ? 0 : COMES * soon) || aside > (a.width ?? 1) / 2 + PASSING) continue;
    const base = land(a.x, a.z) + a.y + (a.lift ?? 0), top = base + tallness(a) + PASSING;
    // Well under it, it is under a bridge.
    if (y > base - 1) most = Math.max(most, top);
  }
  return most;
}

// The same for a whole way that is planned: whether somebody will be in it there, `soon` from now, if
// they go on as they do. Further ahead than this nobody knows. `but` is whom it goes to sit with.
const FORESEES = 5;
export function driven(actors: readonly Actor[], paceOf: (key: string) => { vx: number; vz: number } | undefined, but?: string) {
  const there = actors.filter(({ key, kind, length = 0, parentKey }) => length >= 1.4 && kind !== 'wall' && kind !== 'pole' && !parentKey && (!key || key !== but))
    .map((a) => ({ x: a.x, z: a.z, c: Math.cos(a.angle), s: Math.sin(a.angle), long: a.length! / 2 + PASSING, wide: (a.width ?? 1) / 2 + PASSING, base: land(a.x, a.z) + a.y + (a.lift ?? 0), high: tallness(a) + PASSING, pace: a.key && a.kind !== 'parked' ? paceOf(a.key) : undefined }));
  return (x: number, z: number, y: number, soon: number) => there.some(({ x: ax, z: az, c, s, long, wide, base, high, pace }) => {
    if (pace && soon > FORESEES) return false;
    const dx = x - ax - (pace?.vx ?? 0) * soon, dz = z - az - (pace?.vz ?? 0) * soon;
    return Math.abs(dx * c + dz * s) < long && Math.abs(dz * c - dx * s) < wide && y > base - 1 && y < base + high;
  });
}

// Who the camera is in, or so near that they would be cut open: they are not drawn.
const SKIN = 0.45, FACE = 0.5;
export function within(actors: readonly Actor[], { x, z, height }: Eye): Actor | undefined {
  for (const a of actors) {
    // A train shows its inside to whoever is in it.
    if (!a.key || a.parentKey || a.kind === 'wall' || a.kind === 'pole' || a.key.startsWith('train:')) continue;
    const dx = x - a.x, dz = z - a.z;
    if (dx * dx + dz * dz > 80) continue;
    const up = height - land(a.x, a.z) - a.y - (a.lift ?? 0), high = tallness(a) + (a.length && a.length > 2.5 ? 0.3 : 0.15);
    if (up < -0.2 || up > high) continue;
    if (a.kind === 'walker') {
      if (dx * dx + dz * dz < FACE * FACE) return a;
      continue;
    }
    if (!a.length) continue;
    const c = Math.cos(a.angle), s = Math.sin(a.angle);
    if (Math.abs(dx * c + dz * s) < a.length / 2 + SKIN && Math.abs(dz * c - dx * s) < clamp(a.width ?? 0.5, 0.5, 4) / 2 + SKIN) return a;
  }
}
