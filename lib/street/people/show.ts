// What there is to see of somebody in this frame, and where the physics is to take them.
import { climb } from '@/lib/street/plan/gym';
import { riseAt, type Home } from '@/lib/street/town/homes';
import { POSE } from '@/lib/street/who';
import { carryOn } from './doors';
import { DO, guided, type Person } from './person';
import { levelOf, places } from './places';
import type { Scene } from './scene';

// How far ahead of them they set a foot down.
const REACH = 0.22, FRAME = 0.034;
const swing = (t: number) => Math.max(0, Math.min(1, t)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, t)));

// `low` is how far down in the seat of a car they are yet, and `lifted` whether they have
// stood on this ground before.
export function show(p: Person, scene: Scene, low: number, lifted: boolean) {
  const { body } = p, { dt, wet, time, surface } = scene;
  const led = guided(p), place = places[p.goal];
  // From here on it is up to them which way they look, from the way they do now. They have a turn in
  // every frame from now on, however long ago the last one was, so this is a step of one frame.
  if (led && !body.guided && dt && p.state !== DO.leave && p.state !== DO.alight) {
    p.facing = body.angle;
    carryOn(p, Math.min(dt, FRAME));
  }
  body.pitch = body.roll = body.pivot = undefined;
  body.guided = led;
  const moves = !led && (p.state === DO.walk || p.state === DO.kerb || p.state === DO.queue || p.state === DO.aside || p.state === DO.hurt || p.state === DO.board || p.state === DO.chat || p.state === DO.roam) && p.speed > 0;
  body.x = p.x + (moves ? p.aimX * p.speed * dt : 0);
  body.z = p.z + (moves ? p.aimZ * p.speed * dt : 0);
  body.angle = led || !moves ? p.facing : Math.atan2(p.aimZ, p.aimX);
  if (moves) p.facing = body.angle;
  else if (led) onwards(p);
  // Under an umbrella, unless both hands are full.
  const load = p.load || (wet ? POSE.umbrella : POSE.walk);
  body.step = p.pose === POSE.eat ? POSE.eat + Math.round(3 * swing((Math.cos(time * 2.35 + p.taste) + 0.4) * 0.82))
    : p.pose === POSE.sit && p.state === DO.visit ? POSE.sit
      : moves || led || load || p.state === DO.watch && !p.pose ? load : p.pose;
  const hop = p.state === DO.over ? 0.75 * Math.sin(Math.PI * Math.max(0, Math.min(1, (time - p.since) / (p.until - p.since)))) : 0;
  // A foot is on the kerb before the rest of them is, and the other one still is when
  // they step off it.
  const at = place && place.kind !== 'bike' && place.kind !== 'car' && (led || p.state === DO.visit) && p.state !== DO.over;
  const step = p.house ? stoop(p.house, p.x, p.z) : led && place?.name === 'gym' ? climb(p.x, p.z) : 0, floor = step ? step : at ? place.y + levelOf(place)
    : Math.max(surface(p.x, p.z), surface(p.x + REACH * Math.cos(p.facing), p.z + REACH * Math.sin(p.facing)));
  p.level = lifted ? p.level + Math.max(-0.9 * dt, Math.min(0.9 * dt, floor - p.level)) : floor;
  body.y = p.level + hop - 0.6 * low;
}
// How high the steps before their own front door are here, or nothing beside them.
const WIDE = 0.9, FURTHEST = 3.2;
function stoop(home: Home, x: number, z: number) {
  const { x: u, z: w, angle } = home.door, c = Math.cos(angle), s = Math.sin(angle), out = (x - u) * c + (z - w) * s;
  return out < FURTHEST && out > -WIDE && Math.abs((z - w) * c - (x - u) * s) < WIDE ? riseAt(home, out) : 0;
}
// Whoever was led somewhere goes on from there the way they look.
function onwards(p: Person) {
  p.aimX = Math.cos(p.facing);
  p.aimZ = Math.sin(p.facing);
  p.thinkAt = 0;
}
