// What a bicycle does when somebody rides it. It has two wheels, so it cannot turn
// before it leans, and it leans no faster than its rider can throw it over. Both wheels
// roll and neither slides: the back one follows the front one along the bend.
//
// Everything is worked out for the back wheel and put on the middle of it afterwards.
import { clamp, now, wrap, type ObjectState } from '../body';
import { here, read } from '../cars/ways';
import { BASE, REAR } from './tracks';
import { ON, type Cyclist } from './rider';

export const G = 9.81;
const STEP = 1 / 45;
// The sharpest bend somebody rides, and pushes, as one part in so many metres; how far it
// leans over at the most; and how quickly it comes over, and settles.
export const RIDES = 0.62, PUSHES = 1.1, OVER = 0.36;
const SWING = 6.6, DAMP = 0.95;
// Under the first speed they steer round a bend, and over the second they lean into it.
const SLOW = 1.3, FAST = 3;
// How soon legs and hands take hold, and hands in a fright, in metres a second and second
// for every second.
const LEGS = 3.2, HANDS = 9, FRIGHT = 30;
// The air in front of somebody upright, and what rolling costs.
const AIR = 0.0042, ROLLS = 0.055;
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// What legs can do at a speed: a hard push from standstill, and less and less of it the
// faster it goes, because it is watts that they have and not newtons.
const legs = (d: Cyclist, v: number) => Math.min(0.75 + 0.22 * d.watts, d.watts / Math.max(0.9, v));

// What legs and brakes do about what is wished.
export function pedals(d: Cyclist, dt: number) {
  const { grip } = now, v = d.speed, drag = ROLLS + AIR * v * v;
  let wish = d.wish;
  if (wish > 0) wish = Math.min(wish + drag, legs(d, v));
  // Wet rims take hold late, and nobody pulls the front brake on ice.
  else wish = Math.max(wish + drag > 0 ? 0 : wish + drag, -6.2 * Math.min(1, 0.25 + 0.75 * grip));
  const fright = d.wish < -3;
  const by = wish > d.pull ? (d.pull < 0 ? HANDS : LEGS) : fright ? FRIGHT : HANDS;
  d.pull += clamp(wish - d.pull, by * dt);
  d.works = d.pull > 0.02;
  const before = d.speed;
  if (d.back > 0) {
    // Off the saddle, and backwards with both feet.
    d.speed += clamp(-0.6 - d.speed, 1.2 * dt);
    d.back = Math.max(0, d.back + d.speed * dt);
    return;
  }
  // Brakes hold against whichever way it rolls: somebody who was thrown back stops too.
  const pull = v < 0 && d.pull < 0 ? -d.pull : d.pull;
  d.speed += (pull - (Math.abs(v) > 0.02 ? Math.sign(v) * drag : 0)) * dt;
  // Brakes bring it to rest and no further, and so does the ground.
  if (d.pull <= 0 && d.speed * before <= 0) d.speed = 0;
}

// How far on they are back on their line: near by when they crawl, and then they cut over
// to it as sharply as ./sight reckons with.
const crawls = (v: number) => Math.max(0, 1 - v / 2.2);
export const stretch = (v: number) => 1.15 + 0.62 * v - 0.7 * crawls(v);
// How sharply they mean to turn: along the way, and back to the line that they aim for.
// It leans before it turns, so they go by where it will be heading by then.
const LATE = 0.3;
export function bend(d: Cyclist, x: number, z: number, angle: number, late = LATE) {
  const { way } = d, v = Math.abs(d.speed), dir = d.speed < -0.02 ? -1 : 1;
  const next = read(way, d.at + way.gear * d.speed * late).bend;
  read(way, d.at);
  d.at = Math.max(0, Math.min(way.count * way.step, d.at + clamp(way.gear * ((x - here.x) * here.c + (z - here.z) * here.s), 2)));
  read(way, d.at);
  d.off = (z - here.z) * here.c - (x - here.x) * here.s;
  d.askew = wrap(angle - Math.atan2(here.s, here.c));
  const curve = next / (1 - clamp(next * d.aim, 0.5));
  const crawl = crawls(v), reach = stretch(v);
  const soon = d.askew + (d.turn - d.speed * here.bend) * late * smooth((v - 1) / 2);
  const back = clamp(((1 + 0.8 * crawl) * (d.off - d.aim)) / (reach * reach), (0.42 + 0.7 * crawl) / reach);
  const sharp = v < 1 || d.doing !== ON.ride ? PUSHES : RIDES;
  return clamp(curve - back - (dir * 1.9 * soon) / reach, sharp);
}

// Where on the track the front wheel is aimed: over to where they want to be, at a slant.
export function drift(d: Cyclist, dt: number) {
  const v = Math.abs(d.speed), wander = 0.05 * Math.sin(d.rolled / 7 + d.gear * 9) * Math.min(1, v / 3);
  // Round something that they had to step back from they swing out wide.
  const wide = d.tries ? clamp(d.lane - d.off, 0.3) : 0;
  d.aim += clamp(d.lane + wander + wide - d.aim, Math.min(1.5, 0.1 + (0.42 + 0.4 * Math.max(0, 1 - v / 3)) * v) * dt);
}

// Move it on by one frame. The rider has already decided on `wish` and `lane`. For one that
// nobody sees there is ./rails.
export function move(o: ObjectState, d: Cyclist) {
  const { dt, grip } = now;
  if (!dt) return;
  // What the contacts of the last frame have changed was a blow.
  const dx = o.vx - d.vx, dz = o.vz - d.vz, twist = o.yaw - d.spun;
  if (dx || dz || twist) {
    const push = dz * o.c - dx * o.s;
    d.speed += dx * o.c + dz * o.s;
    d.slip += push - twist * REAR;
    d.turn += twist;
    // Pushed from the side it goes over the other way.
    d.tilt += clamp(push * 0.5, 1.2);
  }
  let angle = o.angle, x = o.x - REAR * o.c, z = o.z - REAR * o.s;
  const steps = Math.ceil(dt / STEP), h = dt / steps, hold = 0.72 * G * Math.max(0.3, grip);
  for (let k = 0; k < steps; k++) {
    pedals(d, h);
    drift(d, h);
    const v = Math.abs(d.speed), dir = d.speed < 0 ? -1 : 1;
    // Whoever stands does not steer, but looks where they are: they may have been pushed.
    const steer = bend(d, x, z, angle), wants = v < 0.05 && !d.back ? 0 : steer;
    // Over with it, as far as that bend needs, and as far as the tyres hold.
    const most = Math.min(OVER, Math.atan((0.8 * hold) / G)), steers = smooth((v - SLOW) / (FAST - SLOW));
    const over = v < 0.3 ? 0 : clamp(Math.atan((d.speed * d.speed * wants) / G), most);
    d.tilt += (SWING * SWING * (over - d.lean) - 2 * DAMP * SWING * d.tilt) * h;
    d.lean += d.tilt * h;
    const leans = v > 0.5 ? (G * Math.tan(d.lean)) / (v * v) : 0;
    // The handlebar comes round as fast as arms turn it. Before a bend it goes the other
    // way for a moment, which is what throws the bicycle over.
    const turned = clamp(wants + (clamp(leans, RIDES) - wants) * steers, PUSHES);
    const bar = Math.atan(BASE * turned) - 0.045 * d.tilt * steers;
    if (v > 0.05 || d.back) d.bar += clamp(bar - d.bar, (v < 1 ? 3 : 5) * h);
    const rolls = steers > 0.99 ? turned : Math.tan(d.bar) / BASE + (turned - Math.tan(d.bar) / BASE) * steers;
    d.turn = d.speed * rolls + (d.turn - d.speed * rolls) * Math.exp(-h / 0.06);
    if (d.slip) {
      // Tyres that were shoved aside take hold again, and that costs speed.
      const caught = clamp(d.slip, hold * h);
      d.slip -= caught;
      d.speed -= dir * Math.min(v, 0.3 * Math.abs(caught));
      if (Math.abs(d.slip) < 0.01) d.slip = 0;
    }
    if (!d.speed && !d.slip) d.turn *= Math.exp(-h / 0.08);
    const mid = angle + (d.turn * h) / 2, c = Math.cos(mid), s = Math.sin(mid);
    x += (d.speed * c - d.slip * s) * h;
    z += (d.speed * s + d.slip * c) * h;
    angle += d.turn * h;
    d.at += d.way.gear * d.speed * h;
    d.rolled += d.speed * h;
    crank(d, h);
  }
  o.angle = wrap(angle);
  o.c = Math.cos(angle);
  o.s = Math.sin(angle);
  o.vx = d.vx = (x + REAR * o.c - o.x) / dt;
  o.vz = d.vz = (z + REAR * o.s - o.z) / dt;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull;
  foot(d, dt);
}
// A foot goes down as it comes to rest, and up again with the first push.
export function foot(d: Cyclist, dt: number) {
  const down = Math.abs(d.speed) < 0.45 && (d.wish <= 0.05 || d.back > 0) ? 1 : 0;
  d.stands += clamp(down - d.stands, (down ? 5 : 7) * dt);
  // The other one has its pedal up in front, for the first push.
  if (d.stands > 0.5) d.crank = d.foot > 0 ? 6 / 16 : 14 / 16;
}

// The pedals go round with the wheels while somebody pushes them, and stay where they
// are when nobody does. Whoever rolls keeps both feet level, and so they come round
// that far first. From a standstill it is the forward foot that pushes off.
function crank(d: Cyclist, dt: number) {
  if (d.back > 0 || d.speed <= 0) return;
  if (d.works) {
    d.crank += (d.speed * dt) / d.gear;
    return;
  }
  const left = Math.ceil(d.crank * 2 - 0.02) / 2 - d.crank;
  if (left > 0) d.crank += Math.min(left, (d.speed * dt) / d.gear);
}

// Which of the sixteen pictures of the pedals shows them.
export const pedalled = (d: Cyclist) => Math.floor((d.crank - Math.floor(d.crank)) * 16) & 15;
