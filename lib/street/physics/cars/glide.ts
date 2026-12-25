// How a car goes that nobody sees. The driver turns the same wheel and steps on the same
// pedals as in ./motion, and the car pulls, brakes and corners no harder than it could.
// But there are no springs under it and no tyres that give, and one long step does for the
// four or eight frames since the last turn (../watch).
//
// All that ./motion goes on from is as it would have left it. So a car that comes into the
// picture jumps neither in its place nor in its speed.
import { clamp, now, wrap, type ObjectState } from '../body';
import type { Driver } from './driver';
import { astray } from './kerbs';
import { drift, G, lights, move, pedals, RUBBER, steer, towards } from './motion';

// The longest step: what is steered in one goes to and fro in longer ones.
const STEP = 0.15;

export function glide(o: ObjectState, d: Driver) {
  const { dt, grip } = now, { rear, front, soft } = d.make;
  // A blow, a slide, a rope, a wheel on a kerb, or to and fro where there is hardly any
  // room: that takes the whole of it.
  if (d.slip || d.cable || d.wheels || d.back > 0 || o.vx !== d.vx || o.vz !== d.vz || o.yaw !== d.spun || astray(d)) {
    move(o, d);
    return;
  }
  let angle = o.angle, x = o.x - rear * o.c, z = o.z - rear * o.s;
  const steps = Math.ceil(dt / STEP), h = dt / steps, hold = RUBBER * G * grip, base = rear + front;
  for (let k = 0; k < steps; k++) {
    pedals(d, h);
    if (!d.speed && d.pull <= 0) {
      // It stands, and is going to.
      d.turn = d.pitch = d.roll = d.dive = d.sway = 0;
      continue;
    }
    drift(d, h);
    steer(d, x, z, angle, h);
    const before = d.speed, rolls = Math.sign(before);
    const along = (d.pull > 0 ? d.pull * towards(d) : d.pull * rolls) - 0.12 * rolls - 0.0007 * before * Math.abs(before);
    d.speed += along * h;
    if (d.pull <= 0 && d.speed * before <= 0) d.speed = 0;
    // In the middle of the step it is as fast as that.
    const speed = (before + d.speed) / 2, side = Math.sqrt(Math.max(4, hold * hold - along * along));
    d.turn = (d.speed * Math.tan(d.wheel)) / base;
    if (Math.abs(d.turn * d.speed) > side) d.turn = (Math.sign(d.turn) * side) / Math.abs(d.speed);
    const turn = d.speed ? (d.turn * speed) / d.speed : 0, mid = angle + (turn * h) / 2;
    x += speed * Math.cos(mid) * h;
    z += speed * Math.sin(mid) * h;
    angle += turn * h;
    d.at += d.way.gear * speed * h;
    d.rolled += speed * h;
    // On its springs as it would be once they have settled.
    d.dive = d.sway = 0;
    d.pitch = clamp(((d.speed - before) / h) * 0.0088 * soft, 0.075);
    d.roll = clamp(d.speed * d.turn * 0.0125 * soft, 0.1);
  }
  if (angle !== o.angle) {
    o.angle = wrap(angle);
    o.c = Math.cos(angle);
    o.s = Math.sin(angle);
  }
  o.vx = d.vx = (x + rear * o.c - o.x) / dt;
  o.vz = d.vz = (z + rear * o.s - o.z) / dt;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull * towards(d);
  lights(d);
}
