// Two people who have stopped for a chat: both of them from the side, or the one who is talking
// through the eyes of the other. Neither lasts longer than they stand there.
import type { Actor } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { Boom, clamp, ease, either, frame, look, mix, part, toward, vehicle, type Rig, type Stage, type Subject } from '../stage';

// How far apart they are when it is over, and for how long one still looks after them.
const PARTED = 2.6, AFTER = 1.1;
// As long as the longest there is to say, with some to spare.
const LENGTH = 26;

// How it is between the two just now, or nothing once one of them is gone.
function between(a: Subject, b: Subject, stage: Stage) {
  if (!a.follow(stage) || !b.follow(stage)) return;
  const dx = b.x - a.x, dz = b.z - a.z;
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.up(1) + b.up(1)) / 2 - 1, angle: Math.atan2(dz, dx), gap: Math.hypot(dx, dz) };
}
// They may also go on the same way, side by side. This is no shot for that.
const lateness = (a: Subject, b: Subject) => {
  let late = 0;
  return (gap: number, age: number, dt: number) => (late = gap > PARTED || (age > 2 && Math.min(a.speed, b.speed) > WALKS) ? late + dt : 0) > AFTER;
};
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
// As fast as this nobody only shuffles.
const WALKS = 0.45;

// From the side, a little nearer as it goes on. They stay in the lower half: what they say is
// above their heads.
export function gossip(subject: Subject, other: Subject, salt: number): Rig {
  const boom = new Boom(), over = lateness(subject, other), way = either(salt, 1);
  // Where from. It is not told from the line between them: that spins when one passes the other.
  let round: number | undefined;
  return {
    name: 'gossip', family: 'tripod', length: LENGTH, subject, patient: true, blind: boom.blind,
    at(stage, age, dt) {
      const pair = between(subject, other, stage);
      if (!pair || over(pair.gap, age, dt) || boom.hidden > 1.1) return;
      const { x, z, y, angle } = pair, tall = Math.max(0.8, (subject.tall + other.tall) / 2);
      const eye = (turned: number, far: number) => ({ x: x + far * Math.cos(turned), z: z + far * Math.sin(turned), y: y + mix(1.5, 1.62, ease(age / 9)) * tall });
      if (round === undefined) {
        const best = [-1, 1].flatMap((side) => [1.57, 1.15, 1.99, 0.8].map((off, i) => {
          const at = angle + side * off;
          return { at, value: rate(stage, { x, z, y: y + 1.4 }, eye(at, 4.7), [subject.actor, other.actor]) - 0.06 * i + 0.1 * part(salt, side + 5) };
        })).sort((p, q) => q.value - p.value)[0];
        if (best.value < 0.72) return;
        round = best.at;
      }
      const at = boom.hold(stage, dt, { x, z, y: y + 1.4 * tall }, eye(round + way * 0.012 * age, mix(4.7, 3.7, ease(age / 14))), subject.actor, 1.6);
      return frame(look(at, { x, z, y: y + 1.62 * tall }));
    },
  };
}

// Through the eyes of `subject`, who is not in the picture. It is a step further back than those
// are: at arm's length a face fills the picture, and nearer than that it is cut open.
const BACK = 1.75;
export function confidant(subject: Subject, other: Subject, salt: number): Rig {
  const over = lateness(subject, other);
  let from: number | undefined;
  return {
    name: 'confidant', family: 'inside', length: LENGTH, subject, patient: true,
    at(stage, age, dt) {
      const pair = between(subject, other, stage);
      if (!pair || over(pair.gap, age, dt)) return;
      const { gap } = pair, angle = (from = from === undefined ? pair.angle : from + wrap(pair.angle - from) * toward(1.6, dt)), back = Math.max(BACK, gap), sway = 0.02 * Math.sin(age * 0.9 + salt % 7);
      const eye = { x: other.x - back * Math.cos(angle) - sway * Math.sin(angle), z: other.z - back * Math.sin(angle) + sway * Math.cos(angle), y: subject.up(1.64 * subject.tall) };
      const face = { x: other.x, z: other.z, y: other.up(1.52 * other.tall) };
      if (!age && (rate(stage, face, eye, [subject.actor, other.actor]) < 0.72 || blocked(stage.actors, eye, face, subject.actor, other.actor))) return;
      return frame(look(eye, face), { hide: subject.actor });
    },
  };
}

// How good a place is to look from: 1 for one with nothing in the way, and nothing driving by.
function rate({ space, actors }: Stage, to: { x: number; z: number; y: number }, eye: { x: number; z: number; y: number }, but: readonly Actor[]) {
  if (space.stands(eye.x, eye.z, eye.y) || vehicle(actors, eye.x, eye.z, 0.5) + land(eye.x, eye.z) > eye.y) return 0;
  let traffic = 0;
  for (const a of actors) if ((a.kind === 'car' || a.kind === 'bus' || a.kind === 'bike') && !but.includes(a)) traffic += clamp(1 - Math.hypot(a.x - eye.x, a.z - eye.z) / 7);
  return space.reach(to.x, to.z, to.y, eye.x, eye.z, eye.y) - 0.08 * Math.min(2, traffic);
}
// Whether somebody else stands in between.
function blocked(actors: readonly Actor[], eye: { x: number; z: number }, to: { x: number; z: number }, ...but: Actor[]) {
  const dx = to.x - eye.x, dz = to.z - eye.z, far = Math.hypot(dx, dz);
  return actors.some((a) => {
    if (a.kind !== 'walker' || but.includes(a)) return false;
    const along = ((a.x - eye.x) * dx + (a.z - eye.z) * dz) / far, aside = Math.abs((a.x - eye.x) * dz - (a.z - eye.z) * dx) / far;
    return along > 0 && along < far && aside < 0.4;
  });
}
