// In the first person: at the wheel, on the saddle, on foot, and in a seat of the bus.
import type { Actor } from '@/lib/street/model';
import { PASSENGER } from '../cabin';
import { clamp, either, frame, part, toward, turn, type Eye, type Rig, type Subject } from '../stage';
import { trailing } from './behind';

// Looking the way of an actor's angle, turned by `aside` to the right.
const along = (angle: number, aside = 0) => Math.atan2(-Math.cos(angle + aside), -Math.sin(angle + aside));
const inside = (subject: Subject, ahead: number, aside: number, up: number, angle: number, pitch: number, tele?: number): Eye =>
  ({ ...subject.from(ahead, aside), height: subject.up(up), angle, pitch, tele });

// The driver looks where the road goes, and nods when the brakes bite.
export function dash(subject: Subject, salt: number): Rig {
  const trail = trailing(9), length = 11 + 5 * part(salt, 1), tall = subject.width > 2 ? 1.05 : 0;
  let nod = 0;
  return {
    name: 'dash', family: 'inside', length, subject,
    at(stage, _age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt);
      nod += (-0.006 * subject.pull - nod) * toward(6, dt);
      return frame(inside(subject, 0.25, -0.34, 1.24 + tall, along(heading, 0.3 * subject.spin), 0.09 + nod, 0.92),
        { hide: subject.actor, overlay: 'wheel' });
    },
  };
}

export function bars(subject: Subject, salt: number): Rig {
  const trail = trailing(7), length = 11 + 5 * part(salt, 1);
  let ridden = 0;
  return {
    name: 'bars', family: 'inside', length, subject,
    at(stage, _age, dt) {
      // Until they get off.
      if (!subject.follow(stage) || subject.actor.rider === undefined) return;
      ridden += subject.speed * dt;
      const heading = trail(subject, dt);
      return frame(inside(subject, 0.1, 0.03 * Math.sin(ridden * 1.1), 1.66 + 0.014 * Math.sin(ridden * 2.2),
        along(heading, 0.35 * subject.spin), 0.11, 0.95), { hide: subject.actor, overlay: 'bars' });
    },
  };
}

// Whoever is on foot looks about: left, right, and at whatever comes close. Nobody
// goes in at a door with them, looks for long at a wall or at the back of a head, or
// lies on the ground.
export function eyes(subject: Subject, salt: number): Rig {
  const trail = trailing(3.2), length = 11 + 5 * part(salt, 1), first = either(salt);
  let walked = 0, gaze = 0, dip = 0.05, over = 0, tails = 0;
  return {
    name: 'eyes', family: 'inside', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      walked += subject.speed * dt;
      const eye = subject.from(0.12, 0), wall = subject.from(1.3, 0), y = subject.up(1.62 * subject.tall);
      over = subject.leaves || (subject.speed < 0.5 && stage.space.reach(eye.x, eye.z, y, wall.x, wall.z, y) < 1) ? over + dt : 0;
      tails = behind(stage.actors, subject) ? tails + dt : 0;
      if (over > 0.3 || tails > 0.9 || (!dt && behind(stage.actors, subject)) || (subject.actor.shock ?? 0) > 0.3) return;
      const heading = trail(subject, dt), glance = Math.sin(age * 0.3 + 0.4) ** 3;
      const seen = passing(stage.actors, subject);
      const want = seen === undefined ? first * 0.6 * glance : clamp(seen, -0.7, 0.7);
      gaze += clamp((want - gaze) * toward(0.9, dt), -0.4 * dt, 0.4 * dt);
      dip += ((Math.abs(gaze) > 0.4 ? 0.03 : 0.09) - dip) * toward(2, dt);
      return frame(inside(subject, 0.12, 0.022 * Math.sin(walked * 2.2), 1.62 * subject.tall + 0.026 * Math.abs(Math.sin(walked * 2.2)),
        along(heading, gaze), dip), { hide: subject.actor });
    },
  };
}
// Whether somebody walks right in front of them.
function behind(actors: readonly Actor[], { x, z, angle, actor }: Subject) {
  const c = Math.cos(angle), s = Math.sin(angle);
  for (const a of actors) {
    if (a.kind !== 'walker' || a === actor) continue;
    const dx = a.x - x, dz = a.z - z, ahead = dx * c + dz * s;
    if (ahead > 0 && ahead < 2.1 && Math.abs(dz * c - dx * s) < 0.75) return true;
  }
  return false;
}
// Which way to look at the nearest vehicle that moves, if one is near and in view.
function passing(actors: readonly Actor[], subject: Subject) {
  let best: number | undefined, near = 11;
  for (const a of actors) {
    if ((a.kind !== 'car' && a.kind !== 'bus' && a.kind !== 'bike') || a === subject.actor || a.queued) continue;
    const d = Math.hypot(a.x - subject.x, a.z - subject.z);
    if (d > near || d < 2) continue;
    const aside = turn(Math.atan2(a.z - subject.z, a.x - subject.x) - subject.angle);
    if (Math.abs(aside) < 1.15) [near, best] = [d, aside];
  }
  return best;
}

// In a seat of a bus, by the windows on the right or on the left. The passenger sits
// still, because what they see of the bus itself is only drawn once: see ../cabin.
export function seat(subject: Subject, salt: number): Rig {
  const trail = trailing(9), length = 11 + 4 * part(salt, 1), side = part(salt, 2) < 0.6 ? 1 : -1;
  const { x, y, z, turn: aside, pitch, tele } = PASSENGER;
  return {
    name: 'seat', family: 'inside', length, subject,
    at(stage, _age, dt) {
      if (!subject.follow(stage)) return;
      return frame(inside(subject, x, side * z, y, along(trail(subject, dt), side * aside), pitch, tele),
        { hide: subject.actor, overlay: side > 0 ? 'seatRight' : 'seatLeft' });
    },
  };
}
