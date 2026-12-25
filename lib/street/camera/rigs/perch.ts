// From a place that somebody comes past: a lamp post, the ridge of a roof, a doorstep, the
// verge with a long lens, or the inside of a car that is parked. It turns after them, zooms,
// and is never quite still. Where these places are is found by ../posts.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import type { Focus } from '../focus';
import type { Framing } from '../framing';
import { clamp, frame, look, mix, part, toward, vehicle, type Place, type Rig, type Stage } from '../stage';
import { Head } from './crane';

export type Post = {
  name: 'lamp' | 'ridge' | 'doorstep' | 'lens' | 'boot' | 'windscreen';
  spot: Place;
  // Where it slides to while it is on, slowly.
  to?: Place;
  // How long the lens is, at least and at most.
  tele: readonly [number, number];
  // Seconds.
  length: number;
  // How far off they may be.
  far: number;
  // The car it is in, and what of that is in the picture.
  inside?: Actor;
  overlay?: Framing['overlay'];
};
const families: Record<Post['name'], Rig['family']> = {
  lamp: 'tripod', ridge: 'tripod', doorstep: 'tripod', lens: 'tripod', boot: 'inside', windscreen: 'inside',
};
// How long there may be nothing to see of them.
const HIDDEN = 1.8;
// How far ahead it looks before it begins, in seconds.
const SOON = 1.2;

// Whether a wall or another car is between the two.
const screened = ({ space, actors }: Stage, a: Place, b: Place, but: Actor) =>
  space.reach(a.x, a.z, a.y, b.x, b.z, b.y) < 1 || [0.25, 0.45, 0.65, 0.85].some((u) => {
    const x = mix(a.x, b.x, u), z = mix(a.z, b.z, u);
    return vehicle(actors, x, z, 0, but) + land(x, z) > mix(a.y, b.y, u);
  });

// Whether somebody can be seen from a place for most of the next seconds, if they go on as they
// do. When a shot is over it takes a while until there is a picture of the next one. Not for
// whoever is at their own door: they turn round every corner there is.
const LATER = [1.2, 3.5, 6, 8.5];
export function staysInSight(space: Sees, from: Place, { x, z, vx, vz }: { x: number; z: number; vx: number; vz: number }) {
  let seen = 0;
  for (const s of LATER) {
    const px = x + s * vx, pz = z + s * vz;
    if (space.reach(px, pz, land(px, pz) + 1.3, from.x, from.z, from.y) === 1) seen++;
  }
  return seen >= LATER.length - 1;
}
type Sees = { reach: (x: number, z: number, y: number, tx: number, tz: number, ty: number) => number };

export function perch(post: Post, focus: Focus, salt: number): Rig {
  const { name, spot, to = spot, tele: [wide, long], length, far: most, inside, overlay } = post, head = new Head(1.15), first = 6 * part(salt, 3);
  let zoom = 0, gone = 0, hidden = 0, aim: Place | undefined;
  return {
    name, family: families[name], length, blind: () => hidden > 0, view: () => name, patient: name === 'boot' || name === 'windscreen',
    get subject() {
      return focus.subject;
    },
    at(stage, age, dt) {
      const there = focus.follow(stage), u = clamp(age / length), here = { x: mix(spot.x, to.x, u), z: mix(spot.z, to.z, u), y: mix(spot.y, to.y, u) };
      // In at a door: it looks at that for a moment longer.
      if (!there && (!aim || (gone += dt) > 1.6)) return;
      const far = Math.hypot(focus.x - here.x, focus.z - here.z), high = focus.length < 3 ? 1.05 * focus.tall : 0.8;
      if (there) {
        // On a wall in between it would look at nothing.
        const them = { x: focus.x, z: focus.z, y: focus.up(0.85 * focus.high) };
        // It cannot come nearer, so whatever stands anywhere between the two is in the way. But
        // the car it is in is all around it.
        hidden = screened(stage, them, here, inside ?? focus.subject.actor) ? hidden + (dt || 0.01) : inside ? 0 : Math.max(0, hidden - 2 * dt);
        // Nobody sits down where there is nothing to see of them, unless they come out into the
        // open in a moment.
        if (!aim && hidden && (inside || focus.speed > 0.5)) {
          const soon = focus.place(SOON * focus.speed, 0);
          if (inside || stage.space.reach(soon.x, soon.z, them.y, here.x, here.z, here.y) < 1) return;
        }
        if (!aim && !inside && name !== 'doorstep' && focus.speed > 0.5 && !staysInSight(stage.space, here, { x: focus.x, z: focus.z, vx: focus.speed * Math.cos(focus.angle), vz: focus.speed * Math.sin(focus.angle) })) return;
        if (hidden > HIDDEN || far > most) return;
        const k = aim ? toward(6, dt) : 1, at = { x: focus.x, z: focus.z, y: focus.up(high) };
        aim = aim ? { x: mix(aim.x, at.x, k), z: mix(aim.z, at.z, k), y: mix(aim.y, at.y, k) } : at;
      }
      const wants = clamp(far / (focus.length > 8 ? 19 : focus.length > 3 ? 11 : 7.5), wide, long);
      zoom = zoom ? zoom + (wants - zoom) * toward(1.6, dt) : wants;
      // The hand that holds it, or the wind in the post.
      const sway = (n: number) => (0.004 / zoom) * Math.sin(age * (0.7 + 0.23 * n) + first + n), eye = head.follow(look(here, aim!, zoom), dt);
      return frame({ ...eye, angle: eye.angle + sway(1), pitch: eye.pitch + sway(2) }, inside ? { hide: inside, overlay } : overlay && { overlay });
    },
  };
}
