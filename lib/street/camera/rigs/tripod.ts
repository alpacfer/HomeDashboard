// For something that happens in one place: a crash, a jump, a bus at its stop, a load
// on the road. And the views that go with no event: a security camera that looks
// round, and slow moves across the square.
import type { Actor } from '@/lib/street/model';
import { RUN } from '@/lib/street/events';
import { land } from '@/lib/street/land';
import { localPose } from '@/lib/street/platform';
import { STOPS, type Bus, type Pose } from '@/lib/street/traffic';
import { viewpoints } from '../viewpoints';
import { scenic } from '../moves';
import { hash, views } from '../framing';
import { Boom, clamp, ease, either, frame, head, look, mix, part, toward, turn, type Place, type Rig, type Stage } from '../stage';

// Round a place where something has happened. It starts far off with a long lens and
// comes closer as the lens gets shorter, so what happened keeps its size and the
// street behind it rushes away.
export function incident(at: { x: number; z: number }, salt: number, low = false): Rig {
  const boom = new Boom(), side = either(salt), first = 2 * Math.PI * part(salt, 1), length = low ? 11 : 12 + 4 * part(salt, 2);
  let angle: number | undefined, empty = 0;
  return {
    name: low ? 'spill' : 'incident', family: low ? 'low' : 'tripod', length, blind: boom.blind,
    at(stage, age, dt) {
      const { space, actors } = stage;
      // They have all driven on, or have been taken away.
      empty = actors.some(({ kind, x, z }) => (low ? kind === 'crate' : kind && kind !== 'pole' && kind !== 'wall' && kind !== 'parked') &&
        Math.hypot(x - at.x, z - at.z) < 5.5) ? 0 : empty + dt;
      if (empty > 1.2) return;
      const ground = land(at.x, at.z), pivot = { ...at, y: ground + 1.3 };
      const near = low ? 5.2 : 8.4, up = low ? 0.55 : 3.7;
      const place = (a: number, r: number, y: number): Place => ({ x: at.x + r * Math.cos(a), z: at.z + r * Math.sin(a), y: ground + y });
      if (angle === undefined) {
        // From where there is most room, starting anywhere.
        let most = -1;
        for (let i = 0; i < 12; i++) {
          const a = first + (i * Math.PI) / 6, far = place(a, near * 1.9, up), room = space.reach(pivot.x, pivot.z, pivot.y, far.x, far.z, far.y);
          if (room > most) [most, angle] = [room, a];
        }
        if (most < 0.4) return;
      }
      const shift = 1 - ease(age / 1.5), away = near * (1 + 0.9 * shift), rise = ease((age - 2) / 7);
      const a = angle! + side * (0.14 + (low ? 0.05 : 0)) * age;
      const eye = place(a, away - (low ? 0 : 1.5 * rise), up + (low ? 0.35 : 2.6) * rise);
      const got = boom.hold(stage, dt, pivot, eye, undefined, 3.6);
      if (boom.hidden > 1.6) return;
      return frame(look(got, { ...at, y: ground + (low ? 0.25 : 0.1) }, 1 + 0.9 * shift));
    },
  };
}

// Half the width of the picture over the focal length, for a lens of 1.
const WIDE = 0.83;

// Beside the ramp that some cars take too fast: right by its lip on the verge of the
// motorway, or over on the pavement, where the whole of the flight is to be seen. The
// lens follows each of them through the air.
export function jump(ramp: Actor, salt: number): Rig {
  const base = { x: ramp.x, z: ramp.z, angle: ramp.angle }, pan = head();
  const seen = (space: Stage['space'], from: Pose, up: number) => [-9, -5, 0, 5, 9].every((along) => {
    const to = localPose(base, along, 0);
    return space.reach(from.x, from.z, land(from.x, from.z) + up, to.x, to.z, land(to.x, to.z) + 1.4) === 1;
  });
  let near = 1 + 2.5 * part(salt, 1), up = 1.45 + 0.5 * part(salt, 2), spot: Pose | undefined;
  const settle = (space: Stage['space']) => {
    for (let i = part(salt, 3) < 0.55 ? 8 : 0; i < 8; i++) {
      const off = 1 + 13 * ((part(salt, 4) + i / 8) % 1), high = 0.9 + 0.12 * i, at = localPose(base, RUN + off, 7.4);
      if (!seen(space, at, high)) continue;
      [near, up] = [off, high];
      return at;
    }
    return localPose(base, RUN + near, -3.1);
  };
  let ahead = -8, high = 1.2, tele = 1.15, quiet = 0;
  return {
    name: 'jump', family: 'tripod', length: 15,
    at({ actors, space }, age, dt) {
      spot ??= settle(space);
      const from = spot, c = Math.cos(base.angle), s = Math.sin(base.angle);
      let want = -8, lift = 0.6, nearest = Infinity;
      for (const a of actors) {
        if (a.kind !== 'car' && a.kind !== 'bus' && a.kind !== 'bike') continue;
        const dx = a.x - base.x, dz = a.z - base.z, along = dx * c + dz * s, off = dz * c - dx * s;
        if (Math.abs(off) > 2 || along < -34 || along > RUN + near + 24) continue;
        // One in the air comes first, then whoever is next.
        const d = Math.abs(along - RUN) - ((a.lift ?? 0) > 0.2 ? 60 : 0);
        if (d < nearest) [nearest, want, lift] = [d, along, 0.6 + (a.lift ?? 0)];
      }
      quiet = nearest === Infinity ? quiet + dt : 0;
      if (quiet > 2.5 && age > 6) return;
      const reach = 26 * dt;
      ahead += clamp((want - ahead) * toward(9, dt), -reach, reach);
      high += (lift - high) * toward(6, dt);
      // Until it leaves the ramp the lip stays in the picture too, so the lens looks
      // between the two and opens as far as it must to hold both.
      const at = localPose(base, ahead, 0), lip = localPose(base, RUN, 0), bearing = (p: { x: number; z: number }) => Math.atan2(p.x - from.x, p.z - from.z);
      const first = bearing(at), apart = ahead < RUN ? turn(bearing(lip) - first) : 0, middle = first + clamp(apart / 2, -0.6, 0.6);
      const far = Math.hypot(at.x - from.x, at.z - from.z), aim = { x: from.x + far * Math.sin(middle), z: from.z + far * Math.cos(middle) };
      tele += (Math.min(clamp(far / 12, 0.8, 1.8), WIDE / Math.tan(clamp(Math.abs(apart) / 2 + 0.2, 0.2, 0.82))) - tele) * toward(4, dt);
      return frame(pan(look({ x: from.x, z: from.z, y: land(from.x, from.z) + up }, { ...aim, y: land(at.x, at.z) + high }, tele), dt));
    },
  };
}

// A crane over the stop: up among the lamps while the bus pulls in, and down at the
// doors when they open.
export function stop(trip: Bus, salt: number): Rig {
  const west = trip.direction === 'west', at = STOPS[trip.direction], side = either(salt);
  return {
    name: 'stop', family: 'tripod', length: 17,
    at({ now, ahead, trips }, age) {
      trip = trips.find((bus) => bus.line === trip.line && bus.direction === trip.direction && Math.abs(bus.due - trip.due) < 60_000) ?? trip;
      const until = ((trip.departure ?? trip.due) - now) / 1000 - ahead;
      if (until < -4) return;
      const down = ease((14 - until) / 7), u = clamp(age / 17);
      const eye = localPose(at, mix(16, 11, down) + 1.6 * side * u, mix(west ? 5.4 : 6.8, west ? 4.5 : 5.4, down));
      const to = localPose(at, mix(-4, 2.4, down), 1.3 - 1.2 * (1 - down));
      return frame(look({ x: eye.x, z: eye.z, y: land(eye.x, eye.z) + mix(8.2, 3.1, down) }, { x: to.x, z: to.z, y: land(to.x, to.z) + 0.55 }));
    },
  };
}

// The security cameras of the block, on their little motors: they look from side to
// side, stop at whoever comes past, and zoom in on them.
export function sweep(salt: number): Rig {
  const posts = [0, 3, 7, 10, 13, 4], [x, z, h, tx, tz, ty] = viewpoints[posts[hash(salt) % posts.length]];
  const eye = { x, z, y: h + land(x, z) }, home = look(eye, { x: tx, z: tz, y: ty + land(tx, tz) }), side = either(salt);
  let pan = -0.34 * side, tilt = home.pitch, tele = 1, target: Actor['key'], since = 0;
  return {
    name: 'sweep', family: 'tripod', length: 14,
    at({ actors }, age, dt) {
      const seen = actors.find((a) => a.key && a.key === target);
      let to: { pan: number; tilt: number; tele: number } | undefined;
      const toSee = (a: Actor) => {
        const at = look(eye, { x: a.x, z: a.z, y: land(a.x, a.z) + a.y + 0.6 }), far = Math.hypot(a.x - x, a.z - z);
        return { pan: turn(at.angle - home.angle), tilt: at.pitch, tele: clamp(far / (a.kind === 'walker' ? 9 : 13), 1, 2.6) };
      };
      if (seen && age - since < 5.5) to = toSee(seen);
      else if (age > 3 && age - since > 7) {
        let near = 0.3;
        for (const a of actors) {
          if (!a.key || (a.kind !== 'walker' && a.kind !== 'bike' && a.kind !== 'car') || a.queued) continue;
          const at = toSee(a), off = Math.abs(at.pan - pan);
          if (off < near && Math.abs(at.pan) < 0.6 && Math.hypot(a.x - x, a.z - z) < 38) [near, target, since] = [off, a.key, age];
        }
      }
      const want = to?.pan ?? -0.36 * side * Math.cos(age * 0.42), most = (to ? 0.75 : 0.25) * dt;
      pan += clamp(clamp(want, -0.7, 0.7) - pan, -most, most);
      tilt += ((to ? to.tilt + 0.06 : home.pitch) - tilt) * toward(3, dt);
      tele += ((to?.tele ?? 1) - tele) * toward(to ? 4 : 2, dt);
      return frame({ ...home, angle: home.angle + pan, pitch: tilt, tele }, { overlay: hash(salt) & 1 ? 'cam1' : 'cam2' });
    },
  };
}

// Ten slow moves across the square, from ../moves.
export function drift(salt: number): Rig {
  const view = views[hash(salt) % views.length], side = either(salt, 3), length = 11 + 3 * part(salt, 1);
  return {
    name: 'drift', family: 'tripod', length,
    at: (_stage, age) => ({ camera: scenic(view, clamp(age / length), side) }),
  };
}
