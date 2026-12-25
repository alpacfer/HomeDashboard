// What a car does with what the driver asks of it. It weighs something, its engine is
// only so strong, and all that moves, stops or turns it are four patches of rubber.
//
// The back axle rolls along the way it points and slides only when it is made to: by
// a blow, or by a bend that is too fast for the grip there is. The body stands on
// springs, and those swing back when the car has stopped.
import { clamp, now, wrap, type ObjectState } from '../body';
import type { Driver } from './driver';
import { roll } from './kerbs';
import { here, read } from './ways';

export const G = 9.81;
// What dry rubber holds, as a part of the weight.
export const RUBBER = 0.92;
// How far round the front wheels go, and how fast somebody turns them.
export const LOCK = 0.62;
const HANDS = 1.15;
// Tyres that point another way than the car goes bring it round in this time.
const RELAX = 0.09;
// Nobody takes a longer step than this, however long the frame was.
const STEP = 0.036;

// How hard the engine can pull at this speed, in metres a second and second. A
// front axle only holds about half of the car.
function engine(d: Driver, grip: number) {
  const { power, mass } = d.make;
  return Math.min(0.46 * G * grip, (720 * power) / (mass * Math.max(3.5, Math.abs(d.speed))));
}

// How much of the grip of a dry road the brakes can use: all of it in a car, less in a
// lorry, and not two thirds in a bus.
export const stops = (mass: number) => 1 / (1 + Math.max(0, mass - 1500) / 12000);

// The pedals: what the foot does takes time, in the leg, the pipes and the engine. Above
// nothing it is the engine, below it the brakes, and those only ever hold a car back.
const GEARS = [4.6, 8.8, 13.6];
export function pedals(d: Driver, dt: number) {
  const { grip } = now, hold = RUBBER * G * Math.min(grip, stops(d.make.mass));
  let ask = d.wish;
  if (d.stalled > 0 && ask > 0) ask = 0;
  if (ask > 0) {
    // The pull is gone for a moment while the gear goes in.
    const gear = d.speed > GEARS[2] ? 3 : d.speed > GEARS[1] ? 2 : d.speed > GEARS[0] ? 1 : 0;
    if (gear > d.gear && d.make.style !== 'electric' && d.pull > 0.7) d.shift = 0.3;
    d.gear = gear;
    if (d.shift > 0) ask = Math.min(ask, 0.1);
    // Up a kerb it takes more, and nobody waits for the car to tell them.
    ask = Math.min(ask + d.steep, engine(d, grip));
  }
  d.shift = Math.max(0, d.shift - dt);
  // Nobody stands on the pedal in a car that has stopped.
  ask = Math.max(d.speed ? -hold : -2.5, ask);
  // The brakes come on faster than the engine picks up, and faster still in a fright.
  const jerk = ask > d.pull ? (d.pull < 0 ? 14 : 5.5) : ask < -5 ? 55 : ask < 0 ? 13 : 9;
  d.pull += clamp(ask - d.pull, jerk * dt);
}

// Whoever backs away from something before the nose turns the nose to where they want to
// go, and is not after getting the back axle there.
const nose = (d: Driver) => (d.back > 0 && d.swings ? -1 : 1);
// The bend that brings somebody at a walking pace to where they want to be on their way,
// `dir` being 1 forwards and -1 backwards.
export function veer(d: Driver, angle: number, dir: number) {
  const { way, make } = d, reach = 2.4, askew = wrap(angle - Math.atan2(read(way, d.at).s, here.c));
  const want = nose(d) * (d.off - d.lane - d.nudge - d.bias), most = Math.tan(LOCK) / (make.rear + make.front);
  return clamp(here.bend - clamp(want / (reach * reach), 1.2 / reach) - (dir * 1.9 * askew) / reach, most);
}
// The length of road in which somebody is back on their line. The bow of a bus is so far
// before its back axle that it would be across the next lane before the axle has begun to
// move over. It takes the length for it.
export const stretch = (base: number, speed: number) => Math.max(2.2 + 1.2 * Math.max(0, base - 3.6), Math.min(11, 1.5 + 0.74 * speed));
// Turn the wheel towards the way, as far as arms and rack allow. On the back axle a
// place to the side and a heading are all there is to put right.
export function steer(d: Driver, x: number, z: number, angle: number, dt: number) {
  const { way, make, cable } = d, speed = Math.abs(d.speed), base = make.rear + make.front;
  if (cable) {
    // Nobody steers. The front wheels follow the rope.
    const bow = make.length / 2 + make.rear, ahead = Math.atan2(cable.z - z - bow * Math.sin(angle), cable.x - x - bow * Math.cos(angle));
    d.wheel += clamp(clamp(wrap(ahead - angle), LOCK) - d.wheel, HANDS * dt);
    return;
  }
  const { bend } = read(way, d.at + way.gear * speed * 0.12);
  // Where the back axle is along the way, which a blow or a tight bend has changed.
  read(way, d.at);
  d.at = Math.max(0, Math.min(way.count * way.step, d.at + clamp(way.gear * ((x - here.x) * here.c + (z - here.z) * here.s), 3)));
  read(way, d.at);
  const off = (z - here.z) * here.c - (x - here.x) * here.s;
  const askew = wrap(angle - Math.atan2(here.s, here.c));
  d.off = off;
  d.askew = askew;
  const long = Math.max(0, base - 3.6), reach = stretch(base, speed);
  const want = nose(d) * (off - d.aim);
  // The slower it goes, the sharper somebody dares to pull out.
  const sharp = (0.55 + (0.75 * Math.max(0, 1 - speed / 5)) / (1 + long)) / reach;
  const curve = bend / (1 - clamp(bend * d.aim, 0.6)) - clamp(want / (reach * reach), sharp) - (towards(d) * 1.9 * askew) / reach;
  const wheel = clamp(Math.atan(base * curve), LOCK);
  // Nobody grinds the tyres round while the car stands, unless there is no room to do it
  // on the way: between two parked cars.
  if (speed < 0.05 && !d.back && !d.legs) return;
  d.wheel += clamp(wheel - d.wheel, HANDS * dt);
}

// Where the wheel is aimed: from lane to lane at a slant that suits the speed, and a
// little to and fro in it, as people drive. Backwards it is straight on if there is
// somebody in the lane that they want to be in.
export function drift(d: Driver, dt: number) {
  // Nobody drives quite straight, unless they have to look closely.
  const sway = d.by || d.way.town ? 0 : 0.1 * Math.sin(d.rolled / 17 + d.nerve * 9);
  const speed = Math.abs(d.speed), goal = d.back > 0 && d.hemmed && !d.swings ? d.off : d.lane + d.nudge + d.bias + sway;
  const slant = Math.min(1.8, (speed < 4 ? 1.6 : 1.45) / speed);
  d.aim += clamp(goal - d.aim, slant * speed * dt);
}

// One of the springs: it is pushed to `rest`, and swings about that for a while.
function body(d: Driver, along: number, across: number, dt: number) {
  const { soft } = d.make, stiff = 72 / soft, damp = 5.2 / Math.sqrt(soft);
  d.dive += ((clamp(along * 0.0088 * soft, 0.075) - d.pitch) * stiff - d.dive * damp) * dt;
  d.pitch += d.dive * dt;
  d.sway += ((clamp(across * 0.0125 * soft, 0.1) - d.roll) * stiff - d.sway * damp * 1.2) * dt;
  d.roll += d.sway * dt;
}

// Move the car on by one frame. The driver has already decided on `wish` and `lane`. For
// one that nobody sees there is ./rails.
export function move(o: ObjectState, d: Driver) {
  const { dt, grip } = now, { rear, front } = d.make, base = rear + front;
  if (!dt) return;
  // What the contacts of the last frame have changed is a blow to this car.
  const dx = o.vx - d.vx, dz = o.vz - d.vz, twist = o.yaw - d.spun;
  if (dx || dz || twist) {
    d.speed += dx * o.c + dz * o.s;
    d.slip += dz * o.c - dx * o.s - twist * rear;
    d.turn += twist;
    // The body goes on for a moment, on its springs.
    d.dive += clamp((dx * o.c + dz * o.s) * 0.16, 0.7);
    d.sway += clamp((dz * o.c - dx * o.s) * 0.16, 0.7);
  }
  let angle = o.angle, x = o.x - rear * o.c, z = o.z - rear * o.s;
  const steps = Math.ceil(dt / STEP), h = dt / steps, hold = RUBBER * G * grip;
  for (let k = 0; k < steps; k++) {
    pedals(d, h);
    drift(d, h);
    steer(d, x, z, angle, h);
    // What the brakes and the engine take of the grip is not there for the side.
    const rolls = Math.sign(d.speed);
    let along = (d.pull > 0 ? d.pull * towards(d) : d.pull * rolls) - 0.12 * rolls - 0.0007 * d.speed * Math.abs(d.speed);
    const side = Math.sqrt(Math.max(4, hold * hold - along * along));
    const before = d.speed;
    d.speed += along * h;
    if (d.pull <= 0 && d.speed * before <= 0) d.speed = 0;
    // The front wheels turn the car as far as they hold, and it runs wide after that.
    let round = (d.speed * Math.tan(d.wheel)) / base;
    if (Math.abs(round * d.speed) > side * 0.95) round = (Math.sign(round) * side * 0.95) / Math.abs(d.speed);
    const most = (side / 1.5) * h;
    d.turn += clamp((round - d.turn) * (1 - Math.exp(-h / RELAX)), most);
    if (!d.speed && Math.abs(d.turn) < most) d.turn = 0;
    // A back that slides is caught by the tyres, and that costs speed.
    if (d.slip) {
      const caught = clamp(d.slip, side * h);
      d.slip -= caught;
      if (Math.abs(d.slip) > 0.8) d.speed -= Math.sign(d.speed) * Math.min(Math.abs(d.speed), 0.35 * side * h);
      if (Math.abs(d.slip) < 0.01) d.slip = 0;
    }
    if (d.speed === before && !d.speed) along = 0;
    body(d, (d.speed - before) / h, d.speed * d.turn, h);
    const mid = angle + (d.turn * h) / 2, c = Math.cos(mid), s = Math.sin(mid);
    const u = x + (d.speed * c - d.slip * s) * h, v = z + (d.speed * s + d.slip * c) * h;
    // Against a kerb, and too slow to get up it.
    if (!roll(d, u, v, Math.cos(angle + d.turn * h), Math.sin(angle + d.turn * h), d.speed * h)) {
      d.turn = d.slip = 0;
      continue;
    }
    x = u;
    z = v;
    angle += d.turn * h;
    d.at += d.way.gear * d.speed * h;
    d.rolled += d.speed * h;
  }
  o.angle = wrap(angle);
  o.c = Math.cos(angle);
  o.s = Math.sin(angle);
  o.vx = d.vx = (x + rear * o.c - o.x) / dt;
  o.vz = d.vz = (z + rear * o.s - o.z) / dt;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull * towards(d);
  lights(d);
}
// The lights at the back go with the pedal, and not off and on again at a light touch.
export function lights(d: Driver) {
  d.brakes = d.pull < (d.brakes ? -0.15 : -0.45) || (Math.abs(d.speed) < 0.15 && d.wish <= 0);
}
// Which way the driver wants to go: 1 is where the nose points.
export const towards = (d: Driver) => (d.cable ? 1 : d.back > 0 ? -d.way.gear : d.way.gear);

// How sharply it turns, for the front wheels as they are drawn: as far as they are
// turned, whether it moves or not.
export const curvature = (d: Driver) => Math.tan(d.wheel) / (d.make.rear + d.make.front);
