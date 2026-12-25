// How a car goes that nobody sees: on rails. It goes on along its way as far as its speed
// takes it, and where it is and how it points is read from that way. There are no tyres, no
// springs and no wheel to turn, and one step does for however many frames have gone by since
// its last turn (../watch).
//
// What it decides is what it always decides (./pilot): how fast, who goes first, when to stop.
// It pulls and brakes with the same pedals, so it is where it would be at the same time. And
// it does not jump onto the rails. The wheel in ./motion brings a car back onto its line as a
// spring brings back a weight that does not swing; what comes of that after so many metres can
// be worked out at once, and that is what happens here. So a car that leaves the picture eases
// onto its line, and one that comes into it is as ./motion would have left it, wheel and all.
import { clamp, now, type ObjectState } from '../body';
import type { Driver } from './driver';
import { astray } from './kerbs';
import { lights, LOCK, move, pedals, stretch, towards } from './motion';
import type { Way } from './ways';

// The part of a car or a bicycle that is on its way: the back axle, how far it is along and to
// the right of it, and where in the lane it wants to be.
type Rider = { way: Way; at: number; off: number; askew: number; aim: number };
// Beside the line by more than this, or across it, it takes a wheel to get back.
const BESIDE = 1.3, ACROSS = 0.45;
// So much further than they drove may somebody get in one go, where one way ends and the next begins.
const JOG = 0.1;

// A way read as somebody goes along it: over so many metres before a place and after it. Where a
// lane passes into a way that has been looked for there is a jog of a foot or so, and nobody
// swings the nose round for that.
const here = { x: 0, z: 0, c: 1, s: 0, bend: 0 };
function read({ step, count, gear, x, z, c, s, bend, exact }: Way, at: number, half: number) {
  const f = Math.max(0, Math.min(count - 1.001, at / step)), i = Math.floor(f), t = f - i, n = Math.max(1, Math.round(half / step));
  const a = Math.max(0, i - n), b = Math.min(count - 2, i + n);
  here.x = x[i] + t * (x[i + 1] - x[i]);
  here.z = z[i] + t * (z[i + 1] - z[i]);
  // Or as it says itself, if it was laid for a car that has to stand just so.
  const u = exact ? c[i] + t * (c[i + 1] - c[i]) : x[b] + t * (x[b + 1] - x[b]) - x[a] - t * (x[a + 1] - x[a]);
  const v = exact ? s[i] + t * (s[i + 1] - s[i]) : z[b] + t * (z[b + 1] - z[b]) - z[a] - t * (z[a + 1] - z[a]), size = (exact ? 1 : gear) / Math.sqrt(u * u + v * v);
  here.c = u * size;
  here.s = v * size;
  here.bend = bend[i] + t * (bend[i + 1] - bend[i]);
}

// Take somebody `far` metres on, backwards if that is less than 0, `rear` being from their back
// axle to their middle. They are back on their line in about twice `reach` metres, and look at `half` a
// length of it before them and behind. Returns how sharply they turn in the end, or NaN if they
// are too far off to be on rails at all. Then nothing has been changed.
export function slide(o: ObjectState, d: Rider, rear: number, far: number, reach: number, half: number) {
  const { way } = d, { dt } = now, x = o.x - rear * o.c, z = o.z - rear * o.s, end = way.count * way.step;
  // Where they really are: they may have been pushed, or not have got to where they were going.
  read(way, d.at, half);
  const lag = way.gear * ((x - here.x) * here.c + (z - here.z) * here.s);
  if (Math.abs(lag) > 3) return NaN;
  // The way they have changed to may begin a little further on, and until they are there it has
  // no place for them.
  if (d.at + lag < -JOG || d.at + lag > end + JOG) return NaN;
  const at = Math.max(0, Math.min(end, d.at + lag));
  if (Math.abs(lag) > 0.02) read(way, at, half);
  const off = (z - here.z) * here.c - (x - here.x) * here.s, across = o.s * here.c - o.c * here.s, y = off - d.aim;
  if (Math.abs(y) > BESIDE || Math.abs(across) > ACROSS || o.c * here.c + o.s * here.s < 0) return NaN;
  // Off the line by `y`, and by `rate` more with every metre: so much is left of it `long` metres on.
  const back = Math.sign(far), long = Math.abs(far), k = 1 / reach, rate = back * across, pull = rate + y * k, left = Math.exp(-long * k);
  const beside = (y + pull * long) * left, skew = back * (rate - pull * long * k) * left;
  d.off = d.aim + beside;
  // On the inside of a bend it is less far round.
  d.at = Math.max(0, Math.min(end, at + (way.gear * far) / (1 - clamp(here.bend * (off + d.off) * 0.5, 0.6))));
  read(way, d.at, half);
  d.askew = Math.asin(skew);
  const level = Math.sqrt(1 - skew * skew), c = here.c * level - here.s * skew, s = here.s * level + here.c * skew;
  o.vx = (here.x - d.off * here.s + rear * c - o.x) / dt;
  o.vz = (here.z + d.off * here.c + rear * s - o.z) / dt;
  o.angle = Math.atan2(s, c);
  o.c = c;
  o.s = s;
  return here.bend / (1 - clamp(here.bend * d.off, 0.6)) - k * (2 * back * skew + k * beside);
}

// As far as a bend is measured over in ./ways.
const HALF = 1.5;
// Into a bay they brake no harder than this, and roll the last of it at a walking pace.
const BRAKES = 2.2, CREEPS = 0.4;

export function ride(o: ObjectState, d: Driver) {
  const { dt } = now, { rear, front, soft } = d.make, base = rear + front, before = d.speed;
  // A blow, a slide, a rope, wheels on a kerb, or to and fro where there is hardly any room:
  // that takes the whole of it.
  if (d.slip || d.cable || d.wheels || d.back > 0 || o.vx !== d.vx || o.vz !== d.vz || o.yaw !== d.spun || astray(d)) {
    move(o, d);
    return;
  }
  const was = d.pull;
  pedals(d, dt);
  const rolls = Math.sign(before);
  if (!before && d.pull <= 0) {
    // It stands, and is going to.
    o.vx = o.vz = d.vx = d.vz = o.yaw = d.spun = d.turn = d.pitch = d.roll = d.dive = d.sway = 0;
    o.thrust = d.pull * towards(d);
    lights(d);
    return;
  }
  // The foot comes down in the course of it, so it is half way there on the average.
  const pull = (was + d.pull) / 2;
  let along = (pull > 0 ? pull * towards(d) : pull * rolls) - 0.12 * rolls - 0.0007 * before * Math.abs(before), speed = before + along * dt, far;
  if (d.pull <= 0 && speed * before <= 0) {
    // It comes to rest before the time is up.
    far = along ? (-before * before) / (2 * along) : 0;
    speed = 0;
  } else far = ((before + speed) / 2) * dt;
  const { call } = d;
  if (d.legs && call && call.since === Infinity && before && d.at < call.at) {
    // Neither short of the end of the way nor past it, unless there is something before that.
    const left = call.at - d.at, slow = Math.min(CREEPS, Math.abs(before));
    if (left < CREEPS && Math.abs(speed) <= slow && d.ahead.gap > left + 0.3) {
      speed = slow * rolls;
      far = speed * dt;
    }
    const rest = Math.max(0, left - Math.abs(far));
    if (!rest) far = left * rolls;
    speed = rolls * Math.min(Math.abs(speed), Math.sqrt(2 * BRAKES * rest));
  }
  const quick = Math.abs(speed), { aim } = d;
  d.aim += clamp(d.lane + d.nudge + d.bias - aim, Math.min(1.8 * quick, quick < 4 ? 1.6 : 1.45) * dt);
  const curve = slide(o, d, rear, far, stretch(base, quick), HALF);
  if (curve !== curve) {
    // The pedals are where they were, and it is all done again with a wheel in hand.
    d.pull = was;
    d.aim = aim;
    move(o, d);
    return;
  }
  d.speed = speed;
  d.rolled += far;
  d.wheel = clamp(Math.atan(base * curve), LOCK);
  d.turn = speed * curve;
  along = (speed - before) / dt;
  // On its springs as it is once they have settled.
  d.dive = d.sway = 0;
  d.pitch = clamp(along * 0.0088 * soft, 0.075);
  d.roll = clamp(speed * d.turn * 0.0125 * soft, 0.1);
  d.vx = o.vx;
  d.vz = o.vz;
  o.yaw = d.spun = d.turn;
  o.thrust = d.pull * towards(d);
  lights(d);
}
