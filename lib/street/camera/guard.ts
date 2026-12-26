// What keeps the camera out of everything that is there, whoever holds it: it looks where the
// camera will be in a moment, and says how far that has to be lifted to be clear of the walls,
// the roofs, the trees and whoever drives by.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { byRailway, locate, railAt } from '@/lib/street/town/rail';
import { clamp, tallness, toward, type Eye, type Stage } from './stage';

// How many seconds ahead it looks, how high it goes at the most, and by what steps.
const SOON = [0, 0.35, 0.8, 1.3, 1.9] as const, HIGHEST = 16, STEP = 0.5;
// The room it keeps, to what stands and to whoever moves, and over the ground.
const ROOM = 0.7, PASSING = 0.85, OVER = 0.55, ASIDE = 1.05;
// How far somebody who drives comes in a second, more or less.
const COMES = 7;
// How quickly it goes up, and how quickly down again, a second.
const UP = 5, DOWN = 1.1;

export class Guard {
  private lift = 0;
  // How far to the side, for a post.
  private east = 0;
  private south = 0;

  // `held` is one that is fixed to somebody: it goes where they go.
  keep({ space, actors, eye: now }: Stage, eye: Eye, speed: readonly number[], dt: number, held = false): Eye {
    let need = 0;
    // Where it is to be, and where it is on its way there.
    if (!held) for (const from of now ? [eye, now] : [eye]) for (const s of SOON) {
      const x = from.x + speed[0] * s, z = from.z + speed[2] * s, y = eye.height + Math.min(0, speed[1]) * s;
      need = Math.max(need, ground(x, z, y) + OVER - y, over(actors, x, z, y, s) - y);
      if (space.free(x, z, y + need, ROOM)) continue;
      for (let h = need + STEP; h <= HIGHEST; h += STEP) if (space.free(x, z, y + h, ROOM)) {
        // What is further off than a moment may yet be passed by.
        need = Math.max(need, h * (s > 0.5 ? 0.7 : 1));
        break;
      }
    }
    // A lamp or a signal is too high for that, and one step to the side will do.
    let [east, south] = [0, 0];
    if (!held) for (const s of SOON) {
      const x = eye.x + speed[0] * s, z = eye.z + speed[2] * s, post = postAt(actors, x, z, eye.height, ASIDE);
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
    this.lift += (need - this.lift) * toward(need > this.lift ? UP : DOWN, dt);
    return held ? eye : { ...eye, x: eye.x + this.east, z: eye.z + this.south, height: eye.height + this.lift };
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
function over(actors: readonly Actor[], x: number, z: number, y: number, soon: number) {
  let most = -Infinity;
  for (const a of actors) {
    if (!a.length || a.length < 1.4 || a.kind === 'wall' || a.kind === 'pole' || a.parentKey) continue;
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
