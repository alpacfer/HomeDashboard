// The S-train: from its cab through the tunnel, from the platform as it comes in, from over
// the mouth of the tunnel, along the cutting beside it, and a slow walk past its open doors.
//
// Whom they follow is the front car of a train, the actor with the key `train:farum:0` or
// `train:city:0`. `shotsOf` says which of them suit what a train is doing just now.
import { DECK, edgeAt, FLOOR, LENGTH, PLATFORM, railAt, spotAt, trackAt, TUNNEL } from '@/lib/street/town/rail';
import { carAt, stopOf, type Train } from '@/lib/street/trains/run';
import { Boom, clamp, ease, either, frame, head, look, mix, part, toward, type Place, type Rig, type Subject } from '../stage';
import { Over } from './above';
import { trailing } from './behind';

// The rails end in the south, where the haze hides it from everybody who keeps so far away.
const SOUTH = 290;
// A place by the line, so high above its rails.
const at = (d: number, off: number, up: number): Place => {
  const { x, y, z } = spotAt(d, off);
  return { x, z, y: y + up };
};
export const frontCar = ({ way }: Train) => (way > 0 ? 'train:farum:0' : 'train:city:0');

// What the driver sees: the rails, the signals, the mouth of the tunnel and the lamps in it.
export function cab(subject: Subject, salt: number): Rig {
  const trail = trailing(5), length = 15 + 5 * part(salt, 1);
  let nod = 0;
  return {
    name: 'cab', family: 'inside', length, subject,
    at(stage, _age, dt) {
      if (!subject.follow(stage)) return;
      const { d } = trackAt(subject.x, subject.z);
      // Nothing is to be seen where the line leaves the picture.
      if (d < SOUTH || d > LENGTH - 60) return;
      const heading = trail(subject, dt), eye = { ...subject.from(5.62, 0.1), y: subject.up(2.42) }, to = subject.from(40, 0, heading);
      nod += (-0.004 * subject.pull - nod) * toward(4, dt);
      const picture = look(eye, { ...to, y: subject.up(1.5) }, 1);
      return frame({ ...picture, pitch: picture.pitch + nod }, { hide: subject.actor });
    },
  };
}

// On the platform, a few steps back from the line, just past where its front will stand. It
// grows out of the distance, or out of the dark, and stops right beside the camera.
export function arrival(subject: Subject, salt: number, way: Train['way'], cars: number): Rig {
  const length = 14 + 5 * part(salt, 1), pan = head(1.4), stop = stopOf(way, cars), d = clamp(stop + way * (1.6 + 1.6 * part(salt, 2)), PLATFORM.from + 2, PLATFORM.to - 1.2);
  const eye = at(d, way * (edgeAt(d) - 1.9 - 0.6 * part(salt, 3)), DECK + 1.7 + 0.5 * part(salt, 4));
  let zoom = 1.9;
  return {
    name: 'arrival', family: 'tripod', length, subject,
    at(stage, _age, dt) {
      if (!subject.follow(stage)) return;
      const far = Math.hypot(subject.x - eye.x, subject.z - eye.z);
      if (far > 260) return;
      // It looks where the front will be by and by, so that the last metres are not a race.
      const near = clamp(1 - far / 26), rest = at(stop - way * 9, way * edgeAt(d), DECK + 1.5);
      const to = { x: mix(subject.x, rest.x, near), z: mix(subject.z, rest.z, near), y: mix(subject.up(1.9), rest.y, near) };
      zoom += (clamp(far / 42, 0.95, 2.3) - zoom) * toward(1.8, dt);
      return frame(pan(look(eye, to, zoom), dt));
    },
  };
}

// At the railing over the tunnel. A train goes in below, or comes out from under one's feet
// and off into the cutting.
export function portal(subject: Subject, salt: number): Rig {
  const length = 11 + 4 * part(salt, 1), side = either(salt), off = side * (2.5 + 3 * part(salt, 2)), pan = head(1.5);
  const eye = at(TUNNEL.to - 0.6, off, FLOOR - railAt(TUNNEL.to) + 2.6);
  let far = 90;
  return {
    name: 'portal', family: 'above', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const { d } = trackAt(subject.x, subject.z), away = d - TUNNEL.to;
      // One cannot see what is right below, or behind.
      if (away > 210 || (away < -110 && age > 1)) return;
      far += (clamp(away, 17, 90) - far) * (age ? toward(2.2, dt) : 1);
      return frame(pan(look(eye, at(TUNNEL.to + far, off * 0.4, 1.2), mix(0.92, 1.35, clamp(far / 90))), dt));
    },
  };
}

// Beside it over the edge of the cutting, a little faster or a little slower than it is, with
// the gardens going by.
export function cutting(subject: Subject, salt: number): Rig {
  const length = 11 + 4 * part(salt, 1), side = either(salt), out = 17 + 6 * part(salt, 2), high = 9 + 4 * part(salt, 3), over = new Over(), boom = new Boom();
  const [from, to] = part(salt, 4) < 0.5 ? [-24, 14] : [16, -20];
  return {
    name: 'cutting', family: 'flight', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const u = ease(age / length), { d, off, angle } = trackAt(subject.x, subject.z), way = Math.cos(subject.angle - angle) > 0 ? 1 : -1;
      const place = d + way * mix(from, to, u);
      if (place < SOUTH || place > LENGTH - 70) return;
      const eye = over.clear(stage, dt, look(at(place, side * out, high), at(d - way * 14, off, 1.6), 0.95), 4);
      boom.hold(stage, dt, { x: subject.x, z: subject.z, y: subject.up(3) }, { x: eye.x, z: eye.z, y: eye.height }, subject.actor, 5);
      if (boom.hidden > 1.5) return;
      return frame(eye);
    },
  };
}

// Along the platform at the height of the eyes, past people and open doors.
export function boarding(train: Train, salt: number): Rig {
  const length = 10 + 4 * part(salt, 1), { way, cars } = train, along = either(salt);
  // The middle of it, near the stairs, where most of them are.
  const near = carAt(train, way > 0 ? 1 : cars - 2), from = near - along * 11, to = near + along * 7;
  return {
    name: 'boarding', family: 'low', length,
    at(_stage, age) {
      const u = ease(age / length), d = clamp(mix(from, to, u), PLATFORM.from + 3, PLATFORM.to - 4);
      const eye = at(d, way * (edgeAt(d) - 3.1), DECK + mix(2.15, 1.85, u)), ahead = d + along * mix(9, 6, u);
      return frame(look(eye, at(ahead, way * (edgeAt(ahead) + 0.2), DECK + 1.15), 0.95));
    },
  };
}

// Those that suit a train as it is now, best first. Its front car has to be in the frame.
export type Shot = (subject: Subject, salt: number) => Rig;
export function shotsOf(train: Train): Shot[] {
  const { way, cars, doing, d, speed, since } = train, rest = way * (stopOf(way, cars) - d), shots: Shot[] = [];
  if (doing === 'coming') {
    if (rest > 45 && rest < 250) shots.push((subject, salt) => arrival(subject, salt, way, cars));
    // Into town it comes through the tunnel first.
    if (way < 0 && d > TUNNEL.to + 25 && d < TUNNEL.to + 190) shots.push(portal, cab);
    if (rest > 190 && d > SOUTH + 30 && d < LENGTH - 110) shots.push(cutting);
  } else if (doing === 'standing') {
    if (since < 9 && !train.closing) shots.push((_, salt) => boarding(train, salt));
    // Off into the dark in a moment.
    if (way > 0 && train.closing) shots.push(cab);
  } else {
    if (way > 0 && d > TUNNEL.to - 30 && d < TUNNEL.to + 20) shots.push(portal);
    if (speed > 8 && d > SOUTH + 150 && d < LENGTH - 260) shots.push(cutting);
  }
  return shots;
}
