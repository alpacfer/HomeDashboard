// From a place that somebody comes past: a lamp post, the ridge of a roof, a doorstep, the
// verge with a long lens, or the inside of a car that is parked. It turns after them, zooms,
// and is never quite still. Where these places are is found by ../posts.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import type { Focus } from '../focus';
import type { Framing } from '../framing';
import { Boom, clamp, frame, look, mix, part, toward, vehicle, type Place, type Rig, type Stage } from '../stage';
import { Head } from './crane';

export type Post = {
  name: 'lamp' | 'ridge' | 'doorstep' | 'lens' | 'kerb' | 'boot' | 'windscreen';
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
  lamp: 'tripod', ridge: 'tripod', doorstep: 'tripod', lens: 'tripod', kerb: 'low', boot: 'inside', windscreen: 'inside',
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

export function perch(post: Post, focus: Focus, salt: number): Rig {
  const { name, spot, to = spot, tele: [wide, long], length, far: most, inside, overlay } = post, seen = new Boom(), head = new Head(1.15), first = 6 * part(salt, 3);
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
        // The car it is in is all around it, and not in the way.
        if (inside) hidden = screened(stage, them, here, inside) ? hidden + (dt || 1) : 0;
        else {
          seen.hold(stage, dt, them, here, focus.subject.actor, 3);
          hidden = seen.hidden;
        }
        // Nobody sits down where there is nothing to see of them, unless they come out into the
        // open in a moment.
        if (!aim && (inside ? hidden : seen.blind() && focus.speed > 0.5)) {
          const soon = focus.place(SOON * focus.speed, 0);
          if (inside || stage.space.reach(soon.x, soon.z, them.y, here.x, here.z, here.y) < 1) return;
        }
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
