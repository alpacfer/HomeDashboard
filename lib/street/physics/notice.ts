// What somebody on foot sees of another one nearby, written on their own record. Ask
// here "is that a danger, or somebody to step aside for"; what is done about it is in
// ./walk. What a driver sees is in ./cars/sight, and a rider in ./bikes/sight.
import { norm } from '@/lib/street/traffic';
import { clamp, extent, type ObjectState } from './body';

// Where the other one is, as seen by the one looking. One object for every
// pair, because each number handed to a function would be allocated.
const seen = {
  // From here to there. Of a long wall `nearX` and `nearZ` are the piece alongside.
  x: 0,
  z: 0,
  nearX: 0,
  nearZ: 0,
  // The same along the way it faces, and to its right.
  forward: 0,
  side: 0,
  // How near their centres can come before they touch, along and across.
  reach: 0,
  width: 0,
};

// Half the length of wall that anybody looks at, in metres, and how many seconds ahead.
const NEARBY = 4, OUTLOOK = 1.15;

// Whether a wall is too far off to matter. Most are, though the box round a long one
// that stands askew takes in half the street.
function away(a: ObjectState, b: ObjectState) {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.abs(x * b.c + z * b.s) - b.length / 2 - a.radius > 9 ||
    Math.abs(z * b.c - x * b.s) - b.width / 2 - a.radius > 9;
}

// What `a`, who is on foot, makes of `b`. Called for every pair in range, so the cheap
// ways out are first.
export function notice(a: ObjectState, b: ObjectState) {
  const other = b.kind;
  if (other === 'wall' && away(a, b)) return;
  const x = b.x - a.x,
    z = b.z - a.z;
  // Reject distant pedestrians and fixtures before projecting footprints.
  const range = a.radius + b.radius + (other !== 'car' && other !== 'bike' ? 8 : 22);
  if (x * x + z * z > range * range) return;
  let forward = x * a.c + z * a.s,
    side = z * a.c - x * a.s;
  // `extent` along and across, written out: this is asked hundreds of times a
  // frame, and each number handed to a function is allocated.
  const alike = Math.abs(b.c * a.c + b.s * a.s), askew = Math.abs(b.s * a.c - b.c * a.s);
  let reach = (alike * b.length + askew * b.width + a.length) / 2,
    width = (askew * b.length + alike * b.width + a.width) / 2;
  seen.nearX = x;
  seen.nearZ = z;
  if (other === 'wall' && (b.length > 2 * NEARBY || b.width > 2 * NEARBY)) {
    // Of a long wall only the piece alongside counts. As one box, a parapet that
    // runs past at the slightest angle would be in front, and on both sides.
    const turned = b.width > b.length, thick = turned ? b.length : b.width;
    const c = turned ? -b.s : b.c, s = turned ? b.c : b.s;
    const along = clamp(x * c + z * s, (turned ? b.width : b.length) / 2 - NEARBY);
    const u = turned ? askew : alike, v = turned ? alike : askew;
    seen.nearX -= along * c;
    seen.nearZ -= along * s;
    forward -= along * (c * a.c + s * a.s);
    side -= along * (s * a.c - c * a.s);
    reach = u * NEARBY + (v * thick + a.length) / 2;
    width = v * NEARBY + (u * thick + a.width) / 2;
  }
  seen.x = x;
  seen.z = z;
  seen.forward = forward;
  seen.side = side;
  seen.reach = reach;
  seen.width = width;

  if (Math.abs(forward) < reach + 1.7 && Math.abs(side) > width * 0.55 && Math.abs(side) < width + 1.25) {
    if (side > 0) a.right = true;
    else a.left = true;
  }
  if (((b.shock > 0.09 && x * x + z * z < 64) ||
      (b.lift > 1.6 && x * x + z * z < 144)) && a.shock < 0.02) startle(a);
  if (other === 'walker') {
    if (!a.minded) greet(a, b);
    return;
  }
  if (a.guided) return;
  if (other !== 'car' && other !== 'bus' && other !== 'bike' && other !== 'crate') return;
  // People step through the doors. A crew goes round.
  if (other === 'bus' && !a.led) return;
  foresee(a, b);
}

// Something has just crashed, or is in the air.
function startle(a: ObjectState) {
  // One good look, and then on with the day. A crew has work to do.
  if (a.led && (!a.minded || a.guided)) return;
  if (!a.retry) {
    a.watch = 0.4 + a.nerve * 2;
    a.retry = a.watch + 6;
  }
  if (a.watch) a.gaze = Math.atan2(seen.z, seen.x);
}

// Two people on foot.
function greet(a: ObjectState, b: ObjectState) {
  const { x, z, forward, side, width } = seen;
  // At a stop, sociable strangers acknowledge each other. On the move
  // both step aside when approaching head-on.
  if (x * x + z * z < 9 && !a.watch && !a.alarm) {
    if (x * x + z * z < 4 && Math.abs(a.dx) + Math.abs(a.dz) < 0.1 && Math.abs(b.dx) + Math.abs(b.dz) < 0.1 &&
        !a.ownerOf && a.nerve > 0.45 && a.social <= 0 && a.thinkAt <= 0) {
      a.watch = 0.6 + a.nerve;
      a.social = 5 + a.nerve * 3;
      a.gaze = Math.atan2(z, x);
    } else if (forward > 0 && Math.abs(a.dx) + Math.abs(a.dz) > 0.3 && Math.abs(side) < width + 0.15 && a.c * b.c + a.s * b.s < -0.5) {
      // To the side where they are already, and to the right if that is neither.
      const most = Math.min(1, width + 0.23 - Math.abs(side));
      const way = Math.sign(a.sidestep) || (side > 0.04 ? -1 : 1);
      if (most > Math.abs(a.sidestep)) a.sidestep = way * most;
    }
  }
}

// Predict the interval of overlap in the observer's frame. A vehicle
// moving away or crossing well before arrival should not trigger a stop.
function foresee(a: ObjectState, b: ObjectState) {
  const { x, z } = seen;
  // It is the way they want to go that has to be free. The way they do go is free as
  // soon as they wait, and they would set off again at once.
  const vx = a.wishX - b.vx, vz = a.wishZ - b.vz;
  let start = 0,
    end = OUTLOOK;
  for (let axis = 0; axis < 4; axis++) {
    const o = axis < 2 ? a : b;
    const u = axis % 2 ? -o.s : o.c,
      w = axis % 2 ? o.c : o.s;
    const d = x * u + z * w,
      r = extent(a, u, w) + extent(b, u, w) + (axis % 2 ? 0.08 : 0.18),
      v = vx * u + vz * w;
    if (Math.abs(v) < 0.01) {
      if (Math.abs(d) > r) return;
      continue;
    }
    const t = d / v,
      dt = r / Math.abs(v);
    start = Math.max(start, t - dt);
    end = Math.min(end, t + dt);
    if (start > end) return;
  }
  if (x * vx + z * vz <= 0.01) return;
  stepAside(a, b, 1 - start / OUTLOOK);
}

// Somebody on foot, and something that is going to be where they want to walk.
function stepAside(a: ObjectState, b: ObjectState, risk: number) {
  const { x, z } = seen;
  if (Math.abs(b.vx) + Math.abs(b.vz) < (a.dodgeHold ? 1 : 0.4)) {
    if (a.minded) return;
    // It stands there. Whatever moves comes first.
    if ((a.risk && !a.detour) || risk <= a.risk) return;
    goRound(a, b, risk);
    return;
  }
  if (!a.detour && risk <= a.risk) return;
  a.risk = risk;
  a.detour = false;
  a.gaze = Math.atan2(z, x);
  // Beside its path it is enough to wait. In it, leave by the nearer edge, and
  // go through with that.
  const beside = x * b.s - z * b.c;
  if (Math.abs(beside) > b.width / 2 + 0.35) return;
  if (a.leap) {
    if ((a.avoidX * b.s - a.avoidZ * b.c) * beside > 0) return;
  } else {
    const away = beside >= 0 ? 1 : -1;
    a.avoidX = -away * b.s;
    a.avoidZ = away * b.c;
  }
  a.leap = 0.3;
}

// Round something that stands in the way: along the side of it that is nearest, to
// the end that leads on, and then along the next.
function goRound(a: ObjectState, b: ObjectState, risk: number) {
  const { x, z } = seen;
  const pace = Math.max(0.01, norm(a.wishX, a.wishZ)), c = a.wishX / pace, s = a.wishZ / pace;
  // A crew that heads straight for it has work to do there.
  if (a.led && x * c + z * s > 0.998 * norm(x, z)) {
    if (b.kind !== 'crate' && risk > 0.75) a.yielding = 0.3;
    return;
  }
  // From where it stands, how far ahead of it and how far to its right they are.
  const u = -x * b.c - z * b.s, v = x * b.s - z * b.c;
  const beside = Math.abs(v) - b.width / 2 > Math.abs(u) - b.length / 2;
  const tx = beside ? b.c : -b.s, tz = beside ? b.s : b.c, side = beside ? 1 : 2;
  const on = tx * c + tz * s;
  // Once on the way to one end, not back to the other, unless they are now to go
  // somewhere else.
  if (!a.dodgeHold || Math.abs(a.dodgeSide) !== side || (a.dodgeHold <= 0.6 && Math.sign(a.dodgeSide) * on < -0.3))
    a.dodgeSide = side * Math.sign(Math.abs(on) > 0.3 ? on : (beside ? u : v) || 1);
  a.dodgeHold = Math.max(a.dodgeHold, 0.6);
  const way = Math.sign(a.dodgeSide);
  // Not so close that they rub along it.
  const gap = beside ? Math.abs(v) - b.width / 2 : Math.abs(u) - b.length / 2;
  const out = gap < 0.45 ? 0.45 * Math.sign(beside ? v : u) : 0;
  a.risk = risk;
  a.detour = true;
  a.avoidX = way * tx + out * (beside ? -b.s : b.c);
  a.avoidZ = way * tz + out * (beside ? b.c : b.s);
}
