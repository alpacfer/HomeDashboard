// Close to the ground or fixed to something that drives.
import { land } from '@/lib/street/land';
import { Boom, clamp, ease, either, frame, head, look, mix, part, toward, vehicle, type Rig, type Subject } from '../stage';
import { trailing } from './behind';

// On the outside of a car, by its front wheel, with the road rushing past underneath.
export function fender(subject: Subject, salt: number): Rig {
  const trail = trailing(10), side = either(salt), length = 9 + 4 * part(salt, 1), front = part(salt, 2) < 0.6;
  const out = side * (subject.width / 2 + 0.75);
  let beside = 0;
  return {
    name: 'fender', family: 'low', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt), rattle = 0.008 * Math.min(1, subject.speed / 8) * Math.sin(age * 31);
      // From behind the rear wheel along the flank, or from ahead looking back at it.
      const eye = subject.from(front ? -subject.length * 0.5 - 0.5 : subject.length * 0.5 + 0.9, out, heading);
      const at = subject.from(front ? subject.length : -subject.length, out * 0.72, heading);
      // Up to the hedge, and no further.
      const { speed, angle } = subject, soon = Math.max(1.2, 1.1 * speed);
      if (!stage.space.free(eye.x + soon * Math.cos(angle), eye.z + soon * Math.sin(angle), subject.up(0.7), 0.4)) return;
      // A wall or a pole that scrapes past for longer than a moment ends it.
      beside = stage.space.stands(eye.x, eye.z, subject.up(0.7)) ? beside + dt : 0;
      if (beside > 0.25) return;
      return frame(look({ ...eye, y: subject.up(0.72 + rattle) }, { ...at, y: subject.up(0.42) }, 0.84));
    },
  };
}

// On the roof of a bus, over the front window.
export function roof(subject: Subject, salt: number): Rig {
  const trail = trailing(4), length = 11 + 4 * part(salt, 1), side = either(salt);
  return {
    name: 'roof', family: 'low', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt), u = age / length, big = subject.length > 8;
      const eye = subject.from(subject.length * (big ? 0.14 : -0.55), side * 0.5 * Math.cos(Math.PI * u), heading);
      const at = subject.from(subject.length / 2 + 14, 0, heading);
      return frame(look({ ...eye, y: subject.up((big ? 4.05 : 2.35) + 0.25 * ease(u)) }, { ...at, y: subject.up(0.9) }, 0.88));
    },
  };
}

const NEAR = 1.2;
// By the kerb with a long lens, as at a race: they come up from afar, go past, and are
// gone.
export function trackside(subject: Subject, salt: number): Rig {
  const side = part(salt, 0) < 0.75 ? 1 : -1, length = 8 + 2 * part(salt, 1), wait = 2.6 + 1.2 * part(salt, 2);
  let spot: { x: number; z: number; y: number } | undefined, zoom = 1.6;
  const seen = new Boom(), pan = head();
  let aim = { x: 0, z: 0 };
  return {
    name: 'trackside', family: 'tripod', length, subject, blind: seen.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      if (!spot) {
        const at = subject.from(clamp(subject.speed * wait, 9, 46), side * (subject.width / 2 + 2.4));
        spot = { ...at, y: land(at.x, at.z) + 0.85 + 0.6 * part(salt, 3) };
        aim = { x: subject.x, z: subject.z };
        if (stage.space.stands(at.x, at.z, spot.y)) return;
      }
      if (vehicle(stage.actors, spot.x, spot.z, 0.3) + land(spot.x, spot.z) > spot.y) return;
      // The hand on the tripod is quick, but not at once where they are.
      const k = age ? toward(9, dt) : 1, far = Math.hypot(subject.x - spot.x, subject.z - spot.z);
      aim = { x: mix(aim.x, subject.x, k), z: mix(aim.z, subject.z, k) };
      const pivot = { x: subject.x, z: subject.z, y: subject.up(1) };
      seen.hold(stage, dt, pivot, spot, subject.actor);
      // Somebody who turns off right past the tripod is no picture, only a blur.
      if (seen.hidden > 1.4 || far > 60 || far < NEAR + subject.width / 2) return;
      zoom += (clamp(far / (subject.length > 8 ? 17 : 8.5), 0.95, 3.2) - zoom) * toward(3.5, dt);
      return frame(pan(look(spot, { ...aim, y: subject.up(0.35) }, zoom), dt));
    },
  };
}
