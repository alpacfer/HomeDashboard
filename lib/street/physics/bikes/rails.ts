// How a bicycle goes that nobody sees: on rails, as a car does (../cars/rails). The same legs
// and brakes take it along its line, it leans as far as a bend needs at once, and it is left as
// ./motion would have left it. So nothing jumps when it comes into the picture.
import { clamp, now, type ObjectState } from '../body';
import { slide } from '../cars/rails';
import { drift, foot, G, move, OVER, pedals, PUSHES, stretch } from './motion';
import type { Cyclist } from './rider';
import { BASE, REAR } from './tracks';

// From this speed on it is the lean that takes it round a bend.
const LEANS = 2.1;
// Over so many metres to either side they see which way it goes. A bicycle takes sharper bends
// than a car.
const HALF = 0.6;

export function ride(o: ObjectState, d: Cyclist) {
  const { dt } = now;
  // A blow, or a push back from something: that takes the whole of it.
  if (d.slip || d.back > 0 || d.speed < 0 || o.vx !== d.vx || o.vz !== d.vz || o.yaw !== d.spun) {
    move(o, d);
    return;
  }
  const { pull, aim, speed: before } = d;
  pedals(d, dt / 2);
  const middle = d.speed;
  pedals(d, dt / 2);
  const { speed } = d, far = ((before + 4 * middle + speed) / 6) * dt;
  if (!far) {
    o.vx = o.vz = d.vx = d.vz = o.yaw = d.spun = d.turn = d.lean = d.tilt = 0;
    o.thrust = d.pull;
    foot(d, dt);
    return;
  }
  drift(d, dt);
  const curve = slide(o, d, REAR, far, stretch(speed), HALF);
  if (curve !== curve) {
    // The pedals are where they were, and it is all done again with the bar in hand.
    d.pull = pull;
    d.speed = before;
    d.aim = aim;
    move(o, d);
    return;
  }
  const turned = clamp(curve, PUSHES);
  d.tilt = 0;
  d.lean = speed > LEANS ? clamp(Math.atan((speed * speed * turned) / G), OVER) : 0;
  d.bar = Math.atan(BASE * turned);
  d.turn = speed * turned;
  d.rolled += far;
  d.crank += d.works ? far / d.gear : 0;
  d.vx = o.vx;
  d.vz = o.vz;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull;
  foot(d, dt);
}
