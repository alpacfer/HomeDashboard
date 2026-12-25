// How somebody on foot gets where the journey has them: they turn towards it and
// walk the way they face, at the pace of a person. What they saw of the traffic
// (./notice) makes them wait, jump aside, go round or look. Each of these holds
// for a moment, so that nobody hesitates thirty times a second.
import { norm } from '@/lib/street/traffic';
import { clamp, now, wrap, type ObjectState } from './body';

// Metres a second, and what those change by in a second.
const SETS_OFF = 0.3, COMES_TO_REST = 0.1;
const LEAP = 2.4, SPEEDS_UP = 3, SLOWS_DOWN = 4, LEAPS = 11;
// How near is near enough, in metres.
const NEAR = 0.36;
// How long somebody waits on after the danger has passed, in seconds.
const WAITS = 0.35;

// Where the feet mean to go, as a velocity. One for everybody.
const aim = { x: 0, z: 0, hasty: false };

// The velocity of the journey, and enough over to make up what is missing.
function onward(o: ObjectState) {
  const { dt } = now, { goal } = o;
  if (o.led) {
    // The next step of a crew starts from wherever they are.
    const x = goal.x - o.x, z = goal.z - o.z;
    const pace = dt ? Math.min(1 / dt, 2.4 / Math.max(0.001, norm(x, z))) : 0;
    aim.x = x * pace;
    aim.z = z * pace;
  } else {
    const x = goal.x - o.dx * dt - o.x, z = goal.z - o.dz * dt - o.z;
    const correction = Math.min(1.7, 1.1 / Math.max(0.01, norm(x, z)));
    aim.x = o.dx + x * correction;
    aim.z = o.dz + z * correction;
  }
  aim.hasty = false;
  // What others are watched against is where the feet would go, not what is left
  // of that after waiting for them.
  o.wishX = aim.x;
  o.wishZ = aim.z;
}

const slowTo = (share: number) => {
  aim.x *= share;
  aim.z *= share;
};

function heed(o: ObjectState) {
  const a = o.body;
  o.dodgeHold = Math.max(0, o.dodgeHold - now.dt);
  o.leap = Math.max(0, o.leap - now.dt);
  if (o.risk > 0 && !o.detour) o.yielding = Math.max(o.yielding, WAITS);
  if (o.alarm > 0) {
    slowTo(0);
    a.reaction = 'impact';
  } else if (o.detour && !o.yielding) {
    // Something stands in the way: along it, and round the nearer end. If that
    // leads nowhere, wait a while and try the other.
    o.trapped = Math.max(0, o.trapped + (Math.abs(o.vx) + Math.abs(o.vz) < 0.6 ? now.dt : -now.dt / 2));
    if (o.trapped > 1.1) {
      o.dodgeSide *= -1;
      o.dodgeHold = 6;
      o.trapped = 0;
      o.yielding = 2 + 2 * o.nerve;
    }
    const share = Math.min(1, o.risk * 1.6), pace = Math.max(0.9, Math.min(1.5, norm(aim.x, aim.z)));
    slowTo(1 - share);
    aim.x += o.avoidX * pace * share;
    aim.z += o.avoidZ * pace * share;
    a.reaction = 'dodge';
  } else if (o.yielding > 0) {
    slowTo(0);
    a.reaction = 'brake';
    const blocked = o.avoidZ * o.c - o.avoidX * o.s > 0 ? o.right : o.left;
    if (o.leap > 0 && !blocked) {
      aim.x = LEAP * o.avoidX;
      aim.z = LEAP * o.avoidZ;
      aim.hasty = true;
      a.reaction = 'dodge';
    }
  } else if (o.watch > 0 && o.gaze !== undefined) {
    a.intent = o.social > 3 ? 'chat' : 'observe';
    a.reaction = 'watch';
    slowTo(0);
  } else if (o.sidestep && norm(aim.x, aim.z) > 0.3) {
    a.intent = 'sidestep';
    const { x, z } = aim, share = (1.5 * o.sidestep) / norm(x, z);
    aim.x -= z * share;
    aim.z += x * share;
  } else if (o.delay + o.fear > 0.48) {
    a.intent = 'hurry';
    slowTo(1 + Math.min(0.55, o.delay * 0.12 + o.fear * 0.6));
  }
}

export function walk(o: ObjectState) {
  const { dt } = now;
  o.late = o.watched ? Math.max(0, o.late - dt) : CATCHING;
  if (o.guided) {
    follow(o);
    return;
  }
  onward(o);
  heed(o);
  const wanted = norm(aim.x, aim.z);
  // A step past the place where they were to stand is near enough. Nobody turns
  // round for that.
  const there = !aim.hasty && !o.detour && Math.abs(o.dx) + Math.abs(o.dz) < 0.05 && wanted < NEAR * 1.7 &&
    (!o.going || aim.x * o.c + aim.z * o.s < 0.5 * wanted);
  o.going = !there && wanted > (o.going ? COMES_TO_REST : SETS_OFF);
  if (aim.hasty || o.alarm > 0) {
    // Out of the way of a car, or knocked over by one: any way there is.
    const change = norm(aim.x - o.vx, aim.z - o.vz);
    const share = Math.min(1, (LEAPS * dt) / Math.max(0.001, change));
    o.vx += (aim.x - o.vx) * share;
    o.vz += (aim.z - o.vz) * share;
    if (!o.alarm && wanted > SETS_OFF) turn(o, Math.atan2(o.vz, o.vx), 12);
    else turn(o, o.angle, 0);
    return;
  }
  // Look ahead while walking, and at what there is to see once at rest. Between two
  // things in the way, turn slowly: the way round one is the way into the other.
  if (o.going) turn(o, Math.atan2(aim.z, aim.x), o.detour ? 2.5 : 7);
  else if (Math.abs(o.vx) + Math.abs(o.vz) > 0.3) turn(o, o.angle, 0);
  else turn(o, o.gaze ?? o.goal.angle, 3);
  const forward = o.vx * o.c + o.vz * o.s, aside = o.vz * o.c - o.vx * o.s;
  // Facing away from it there is nothing to do but turn first.
  const pace = o.going ? Math.max(0, aim.x * o.c + aim.z * o.s) : 0;
  const speed = forward + clamp(pace - forward, (pace > forward ? SPEEDS_UP : SLOWS_DOWN) * dt);
  // What a push has left to the side wears off.
  const drift = aside - clamp(aside, 8 * dt);
  o.vx = speed * o.c - drift * o.s;
  o.vz = speed * o.s + drift * o.c;
}

// Through a door or onto a bench there is one way, and they are on it. Somebody who has let
// some turns go by before setting off is a step behind, and may come into the picture just
// then. They do not leap after it: this is as fast as they go, in metres a second, for so
// many seconds after the last step that nobody saw.
const CATCHES_UP = 3, CATCHING = 1;
function follow(o: ObjectState) {
  const { dt } = now, { goal } = o, x = goal.x - o.x, z = goal.z - o.z;
  const share = o.late ? Math.min(1, (CATCHES_UP * dt) / Math.max(0.001, norm(x, z))) : 1;
  o.vx = dt ? (x * share) / dt : 0;
  o.vz = dt ? (z * share) / dt : 0;
  o.angle = goal.angle;
  o.c = o.goalC;
  o.s = o.goalS;
  o.yaw = o.yielding = o.leap = 0;
}

function turn(o: ObjectState, towards: number, most: number) {
  const { dt } = now, off = wrap(towards - o.angle);
  o.angle += clamp(off * Math.min(1, (most + 2) * dt), most * dt) + o.yaw * dt;
  o.yaw *= now.settle;
  o.c = Math.cos(o.angle);
  o.s = Math.sin(o.angle);
}
