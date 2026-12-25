// How a bicycle goes that nobody sees: along the same line, with the same legs and brakes as
// in ./motion, but it leans as far as a bend needs at once, and one long step does for the
// four or eight frames since the last turn (../watch). It is left as ./motion would have
// left it, so nothing jumps when it comes into the picture.
import { clamp, now, wrap, type ObjectState } from '../body';
import { bend, drift, foot, G, move, OVER, pedals, PUSHES, RIDES } from './motion';
import { ON, type Cyclist } from './rider';
import { BASE, REAR } from './tracks';

// The longest step, and how far ahead somebody steers who takes one.
const STEP = 0.15, AHEAD = 0.07;
// From this speed on it is the lean that takes it round a bend.
const LEANS = 2.1;

export function glide(o: ObjectState, d: Cyclist) {
  const { dt, grip } = now;
  // A blow, or on the way to a place to leave it, where every inch counts.
  if (d.slip || d.back > 0 || d.speed < 0 || d.doing !== ON.ride || o.vx !== d.vx || o.vz !== d.vz || o.yaw !== d.spun) {
    move(o, d);
    return;
  }
  let angle = o.angle, x = o.x - REAR * o.c, z = o.z - REAR * o.s;
  const steps = Math.ceil(dt / STEP), h = dt / steps, most = Math.tan(Math.min(OVER, Math.atan(0.576 * Math.max(0.3, grip))));
  for (let k = 0; k < steps; k++) {
    const before = d.speed;
    pedals(d, h);
    if (!before && !d.speed) {
      d.turn = d.lean = d.tilt = 0;
      continue;
    }
    drift(d, h);
    const speed = (before + d.speed) / 2, fast = speed > LEANS;
    // No further over than somebody dares, and than the tyres hold.
    const turned = clamp(bend(d, x, z, angle, AHEAD), fast ? Math.min(RIDES, (G * most) / (speed * speed)) : PUSHES);
    d.tilt = 0;
    d.lean = fast ? Math.atan((d.speed * d.speed * turned) / G) : 0;
    d.bar = Math.atan(BASE * turned);
    d.turn = d.speed * turned;
    const turn = speed * turned, mid = angle + (turn * h) / 2;
    x += speed * Math.cos(mid) * h;
    z += speed * Math.sin(mid) * h;
    angle += turn * h;
    d.at += d.way.gear * speed * h;
    d.rolled += speed * h;
    d.crank += d.works ? (speed * h) / d.gear : 0;
  }
  if (angle !== o.angle) {
    o.angle = wrap(angle);
    o.c = Math.cos(angle);
    o.s = Math.sin(angle);
  }
  o.vx = d.vx = (x + REAR * o.c - o.x) / dt;
  o.vz = d.vz = (z + REAR * o.s - o.z) / dt;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull;
  foot(d, dt);
}
