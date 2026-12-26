// Long ways through the air, with nobody to hold the camera: along a road over the roofs, over
// to somebody far off and down to them, and up out of a garden until the whole street is there
// to see. Which ways there are is planned by ../flights, from what goes on.
import { land } from '@/lib/street/land';
import type { Airway } from '../ways';
import type { Focus } from '../focus';
import type { Framing } from '../framing';
import { clamp, ease, frame, look, mix, toward, turn, type Eye, type Place, type Rig, type Stage } from '../stage';
import { soft } from '../angles';
import { between, Over } from './above';
import { Head } from './crane';

// How fast it flies at the most. A tile of the town takes both hands a while to build (see
// docs/ARCHITECTURE.md): at this speed those ahead are there in time, at twice that they are
// not. And how fast it may turn, which brings in more of them at once than going on does.
const CRUISE = 13, BENDS = 0.42;
// Once it is with whom it was on its way to, it only goes on a little, for they go their own way.
const STARTS = 2.6, SLOW = 2.5, HOVERS = 5;
// How far from the end of its way it gives up on whom it has not met, while it still goes.
const LAST = 14;
// How far along the way it looks, and how steeply down at least.
const GAZE = 38, DOWN = 0.2;

export type Flight = { name: string; way: Airway; to?: Focus; aim?: Place; near?: number; seconds?: number };
// Along a way. It looks where it goes, and in the end at `aim`, or whom it goes `to`: once it
// is `near` them it has arrived.
export function glide({ name, way, to, aim, near = 30, seconds = 40 }: Flight): Rig & { arrived(): boolean; here(): Place } {
  const over = new Over(), head = new Head(0.6);
  let gone = 0, speed = SLOW, there = false, pitch = 0;
  return {
    name, family: 'flight', length: seconds, patient: true, arrived: () => there, here: () => way.at(gone),
    view: () => 'flying',
    get subject() {
      return there ? to?.subject : undefined;
    },
    at(stage, age, dt) {
      if (to && !to.follow(stage)) return;
      const left = way.length - gone, bends = way.bend(gone + speed), wants = Math.min(there ? HOVERS : CRUISE, bends ? BENDS / bends : CRUISE, Math.sqrt(2 * STARTS * Math.max(0, left - 4)) + 0.4);
      speed += clamp(wants - speed, -1.6 * STARTS * dt, STARTS * dt);
      gone += speed * dt;
      const eye = way.at(gone), next = way.at(gone + GAZE), end = to ? { x: to.x, z: to.z, y: to.up(0.8) } : aim;
      // Beyond its end it looks as if it went on.
      const short = GAZE - Math.min(GAZE, way.length - gone), last = short && way.at(way.length), back = short && way.at(way.length - 10);
      const on = last && back ? { x: last.x + ((last.x - back.x) / 10) * short, z: last.z + ((last.z - back.z) / 10) * short } : next;
      let to3: Place = { x: on.x, z: on.z, y: land(on.x, on.z) };
      if (end) {
        const far = Math.hypot(end.x - eye.x, end.z - eye.z), u = ease(1 - (far - 1.2 * near) / 45);
        there ||= far < near;
        // Whoever it was on its way to has turned off: it does not hang about at the end.
        if (to && !there && way.length - gone < LAST) return;
        to3 = { x: mix(to3.x, end.x, u), z: mix(to3.z, end.z, u), y: mix(to3.y, end.y, u) };
      }
      const { space } = stage, ahead = [0, 9, 20].map((d) => way.at(gone + d)), roof = Math.max(...ahead.map(({ x, z }) => space.roof(x, z, 4)));
      const lifted = over.clear(stage, dt, look(eye, to3), 4, 3, roof), seen = look({ x: lifted.x, z: lifted.z, y: lifted.height }, to3);
      const steep = Math.max(DOWN, Math.min(1.1, seen.pitch));
      pitch = age ? pitch + (steep - pitch) * toward(1.6, dt) : steep;
      return frame({ ...head.follow(seen, dt), pitch });
    },
  };
}

// One of these and then another, with no cut in between: the second one begins when the first
// has arrived, and it takes so many seconds to go over.
export function chain(name: string, first: Rig & { arrived(): boolean }, then: Rig, takes = 5): Rig {
  let since: number | undefined, before: Framing | undefined, swing = 0;
  return {
    name, length: first.length + then.length, patient: true,
    get family() {
      return since === undefined ? first.family : then.family;
    },
    get subject() {
      return since === undefined ? undefined : then.subject;
    },
    blind: () => (since === undefined ? first.blind?.() : then.blind?.()) ?? false,
    view: () => (since === undefined ? first : then).view?.() ?? '',
    at(stage, age, dt) {
      const on = since === undefined || age - since < takes ? first.at(stage, age, dt) : undefined;
      if (since === undefined) {
        if (!on || !first.arrived()) return on;
        since = age;
      }
      before = on ?? before;
      const t = age - since, next = t < then.length ? then.at(stage, t, t ? dt : 0) : undefined;
      if (!next || !before || t >= takes) return next;
      const a = before.camera as Eye, b = next.camera as Eye, u = soft(t / takes), turned = (swing += turn(b.angle - a.angle - swing));
      return frame({ ...between(a, b, u), angle: a.angle + turned * u }, u > 0.98 ? { hide: next.hide, overlay: next.overlay } : undefined);
    },
  };
}

// A slow move on a crane or a long arm, past a few places, looking at one after the other.
export type Move = { name: string; family?: Rig['family']; eyes: readonly Place[]; aims: readonly Place[]; seconds: number; tele?: readonly [number, number]; subject?: Focus };
export function course({ name, family = 'flight', eyes, aims, seconds, tele = [1, 1], subject }: Move): Rig {
  const over = new Over(), head = new Head(0.9);
  const on = (list: readonly Place[], u: number): Place => {
    const f = clamp(u) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(f)), t = f - i;
    if (list.length < 2) return list[0];
    const p = list[Math.max(0, i - 1)], a = list[i], b = list[i + 1], q = list[Math.min(list.length - 1, i + 2)];
    const through = (w: number, x: number, y: number, z: number) => x + 0.5 * t * (y - w + t * (2 * w - 5 * x + 4 * y - z + t * (3 * (x - y) + z - w)));
    return { x: through(p.x, a.x, b.x, q.x), z: through(p.z, a.z, b.z, q.z), y: through(p.y, a.y, b.y, q.y) };
  };
  let gone: number | undefined;
  return {
    name, family, length: seconds, view: () => name, patient: true,
    get subject() {
      return subject?.subject;
    },
    at(stage: Stage, age, dt) {
      // As fast all the way, but for its ends: it is under way already when it comes on, and has
      // not quite stopped when it goes.
      const s = clamp(age / seconds), u = s - (0.55 * Math.sin(2 * Math.PI * s)) / (2 * Math.PI), eye = on(eyes, u);
      let aim = on(aims, u);
      if (subject && gone === undefined) {
        if (subject.follow(stage)) {
          const k = ease(1.3 - 1.3 * u);
          aim = { x: mix(aim.x, subject.x, k), z: mix(aim.z, subject.z, k), y: mix(aim.y, subject.up(1), k) };
        } else gone = age;
      }
      if (stage.space.stands(eye.x, eye.z, eye.y)) return;
      return frame(head.follow(over.clear(stage, dt, look(eye, aim, mix(tele[0], tele[1], u)), 3), dt));
    },
  };
}
