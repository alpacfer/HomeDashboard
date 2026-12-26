// In the third person: behind somebody, in front of them, over their shoulder.
import { Boom, clamp, ease, either, frame, look, mix, part, toward, turn, type Place, type Rig, type Subject } from '../stage';

// How the camera keeps to the way somebody goes: it comes round a moment later than
// they do, as if it were pulled along, and never faster than this many radians a second.
const TURN = 0.95;
export function trailing(rate: number) {
  let heading: number | undefined;
  return ({ angle }: Subject, dt: number) => {
    if (heading === undefined) return (heading = angle);
    const most = TURN * dt;
    return (heading += clamp(turn(angle - heading) * toward(rate, dt), -most, most));
  };
}

// After a vehicle, and on the way round to its side. A faster one looks faster
// through a wider lens.
export function chase(subject: Subject, salt: number): Rig {
  const boom = new Boom(), trail = trailing(2.3), side = either(salt), length = 12 + 5 * part(salt, 1);
  const bus = subject.length > 8, bike = subject.length < 2.5;
  const round = 0.5 + 0.75 * part(salt, 2);
  return {
    name: 'chase', family: 'behind', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage) || boom.hidden > 1.1) return;
      const heading = trail(subject, dt), u = age / length, come = ease((u - 0.22) / 0.55);
      const back = subject.length * 0.68 + (bike ? 3 : 4.6) - 1.3 * come;
      const eye = subject.from(-back, 0, heading + side * (0.1 + round * come));
      const height = (bike ? 2.05 : bus ? 4.7 : 2.9) - (bus ? 1.6 : 1.05) * come;
      const pivot = { x: subject.x, z: subject.z, y: subject.up(bus ? 2.6 : 1.3) };
      const ahead = subject.from(1 + 0.2 * subject.speed * (1 - come), 0, heading);
      const at = boom.hold(stage, dt, pivot, { ...eye, y: subject.up(height) }, subject.actor);
      return frame(look(at, { ...ahead, y: subject.up(bus ? 1.3 : 0.45) }, 1 - 0.14 * clamp(subject.speed / 17)));
    },
  };
}

// Driving backwards in front of somebody, and round to the driver's window.
export function lead(subject: Subject, salt: number): Rig {
  const boom = new Boom(), trail = trailing(2), side = either(salt), length = 10 + 4 * part(salt, 1);
  const bus = subject.length > 8, bike = subject.length < 2.5;
  return {
    name: 'lead', family: 'behind', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage) || boom.hidden > 1.1) return;
      const heading = trail(subject, dt), come = ease(age / length);
      const ahead = subject.length / 2 + (bike ? 3.4 : 5.2) - 0.9 * come;
      const eye = subject.from(ahead, 0, heading + side * (0.16 + 0.62 * come));
      const pivot = { x: subject.x, z: subject.z, y: subject.up(bus ? 2.4 : 1.3) };
      const at = boom.hold(stage, dt, pivot, { ...eye, y: subject.up(mix(bus ? 2.2 : 1.15, bus ? 3 : 1.7, come)) }, subject.actor);
      return frame(look(at, { x: subject.x, z: subject.z, y: subject.up(bus ? 1.2 : bike ? 0.75 : 0.35) }));
    },
  };
}

// Somebody on foot goes in at a door, or gets on a bus. The camera stays where it is,
// turns after them and sees them off.
function parting(subject: Subject) {
  let left = 2.4, begun = false, eye: Place | undefined, aim: Place;
  return {
    keep(from: Place, to: Place) {
      eye = from;
      aim = to;
      return frame(look(from, to));
    },
    // Nothing: not yet, or it is over and they are gone.
    see(there: boolean, dt: number) {
      begun ||= !!eye && there && subject.leaves;
      if (!eye || !begun) return;
      left = Math.min(left, there ? Infinity : 0.7) - dt;
      // From right behind them there is only a back to be seen, or the wall.
      if (left < 0 || Math.hypot(eye.x - subject.x, eye.z - subject.z) < 1.8) return;
      const k = toward(5, dt);
      aim = { x: mix(aim.x, subject.x, k), z: mix(aim.z, subject.z, k), y: mix(aim.y, subject.up(1.1 * subject.tall), k) };
      return frame(look(eye, aim));
    },
    begun: () => begun,
  };
}

// Over the shoulder of somebody on foot, from one to the other.
export function stroll(subject: Subject, salt: number): Rig {
  const boom = new Boom(), trail = trailing(2.6), side = either(salt), length = 11 + 4 * part(salt, 1);
  const { tall } = subject, last = parting(subject);
  return {
    name: 'stroll', family: 'behind', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      const there = subject.follow(stage), gone = last.see(there, dt);
      if (gone || last.begun() || !there || boom.hidden > 1.1) return gone;
      const heading = trail(subject, dt), over = side * Math.cos((Math.PI * age) / length);
      const eye = subject.from(-(2.7 + 0.25 * Math.sin(age * 0.6)) * mix(1, tall, 0.6), 0.75 * over, heading), ahead = subject.from(4, -0.25 * over, heading);
      const at = boom.hold(stage, dt, { x: subject.x, z: subject.z, y: subject.up(1.5 * tall) },
        { ...eye, y: subject.up(1.95 * tall + 0.02 * Math.sin(age * 7.4)) }, subject.actor);
      return last.keep(at, { ...ahead, y: subject.up(0.95 * tall) });
    },
  };
}

// Round somebody who has stopped, or who walks towards the camera.
export function portrait(subject: Subject, salt: number): Rig {
  const boom = new Boom(), trail = trailing(1.4), side = either(salt), length = 9 + 4 * part(salt, 1);
  const { tall } = subject, last = parting(subject);
  return {
    name: 'portrait', family: 'behind', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      const there = subject.follow(stage), gone = last.see(there, dt);
      if (gone || last.begun() || !there || boom.hidden > 1.1) return gone;
      const heading = trail(subject, dt), u = age / length;
      const eye = subject.from(mix(4.4, 2.7, ease(u)) * mix(1, tall, 0.6), 0, heading + side * mix(-0.55, 0.95, u));
      const at = boom.hold(stage, dt, { x: subject.x, z: subject.z, y: subject.up(1.4 * tall) },
        { ...eye, y: subject.up(mix(1.1, 1.75, ease(u)) * tall) }, subject.actor);
      return last.keep(at, { x: subject.x, z: subject.z, y: subject.up(1.02 * tall) });
    },
  };
}
