// What a rider does about what they saw: how hard to push or brake, when a light can
// still be had, when to put a foot down, and what to do where nothing moves.
import type { StreetEvents } from '@/lib/street/events';
import { now, type ObjectState } from '../body';
import { isFree } from '../cars/manners';
import type { Crowd } from '../cars/sight';
import { chance, type Cyclist } from './rider';
import { glide } from './glide';
import { move as moves } from './motion';
import { clearBehind, due, look } from './sight';
import type { Light } from './tracks';

// Somebody who rides without thinking of anything: up to the speed they like, and to the
// one that the next bend allows.
function pace(d: Cyclist) {
  const { way } = d, v = Math.max(0, d.speed), { grip } = now, last = way.count - 1;
  // A bend is taken as it is: a wet one slower.
  const bend = way.pace[Math.min(last, Math.round((d.at + 0.35 * v) / way.step))] * Math.sqrt((d.corner * Math.min(1, grip + 0.1)) / 2.4);
  let most = Math.min(d.cruise * (0.6 + 0.4 * Math.min(1, grip)), bend);
  if (d.siren > 0) most = Math.min(most, 2.6);
  // In good time before they turn off to leave it somewhere.
  if (d.exit < d.at + 40) most = Math.min(most, Math.sqrt(14 + 2 * Math.max(0, d.exit - d.at)));
  // Round what they had to step back from they go at a walk, until they are beside it.
  if (d.tries && Math.abs(d.lane - d.off) > 0.25) most = Math.min(most, 1);
  // Close by somebody who stands or walks there, and round them, nobody races.
  if (d.lane < -way.left[Math.min(last, Math.max(0, Math.round(d.at / way.step)))] - 0.1) most = Math.min(most, 4.2);
  return Math.max(0.8, most);
}
const free = (d: Cyclist, v: number, most: number) =>
  v < most ? 1.6 * (1 - (v / most) ** 4) : -Math.min(1.2 * d.gentle, 1.1 * (v - most));

// Come to rest `gap` metres on: off the pedals first, and then on the brakes, as hard as
// it takes and no harder.
function stop(d: Cyclist, gap: number, wish: number) {
  const v = Math.max(0, d.speed);
  if (gap < 0.12) return Math.min(wish, v > 1 ? (-v * v) / 0.3 : -1.6);
  const need = (v * v) / (2 * gap);
  if (need > 0.55 * d.gentle) return Math.min(wish, -need * 1.05);
  if (need > 0.25 * d.gentle) return Math.min(wish, 0);
  return Math.min(wish, 1.5 * (Math.sqrt(1.3 * gap) - v));
}
// Whether somebody stands for a reason that passes by itself.
const patient = (b: ObjectState | undefined) => !!b && (b.waits || !!b.cyclist?.waits);
const AROUND = 1.9;
// Behind somebody who is `gap` metres in front and does `speed`. After Treiber's
// intelligent driver model, as for the cars.
function follow(d: Cyclist, gap: number, speed: number, wish: number) {
  if (gap > 40) return wish;
  const v = Math.max(0, d.speed), lively = 1.2;
  // Up close behind others at a light, and far enough from anything else to get round it.
  const want = (speed > 0.5 || patient(d.who) ? d.gap : AROUND) + Math.max(0, v * d.headway + (v * (v - speed)) / (2 * Math.sqrt(lively * d.gentle)));
  const press = want / Math.max(0.2, gap);
  return Math.min(wish, lively * (1 - press * press));
}

// The light in front, or the line where the lights are out. How far it is to where the
// front wheel has to stop, or Infinity.
function light(d: Cyclist, events: StreetEvents, crowd: Crowd) {
  const next = d.way.lights[d.light];
  if (!next) return Infinity;
  if (d.at > next.clear) {
    d.light++;
    d.going = false;
    return Infinity;
  }
  const left = next.line - d.at, v = Math.max(0, d.speed), { way } = next;
  if (left < -0.7) d.going = true;
  if (d.going || left > 45) return Infinity;
  if (next.looks) return getsOver(d, next, left, crowd);
  if (!way.north && events.dark(next.side)) {
    // Up to the line, a look to both sides, and across when nobody comes.
    if (left < 1.2 && v < 1 && d.stood > 0.8 && !d.held && !d.full) d.going = true;
    return d.going ? Infinity : left;
  }
  if (way.open && !d.full) {
    if (left < 0.4) d.going = true;
    return Infinity;
  }
  // It has just changed, and there is no stopping any more.
  if (left > 0 && v > 1.5 && (v * v) / (2 * left) > 2.6 + 1.6 * d.nerve) {
    d.going = true;
    return Infinity;
  }
  return left;
}

// Over a road by themselves: up to the kerb, a look at how everybody moves, and across when
// nobody would be where they are by then. Where there is a light it has to be green as well.
function getsOver(d: Cyclist, { way, clear }: Light, left: number, crowd: Crowd) {
  if (left > 1.4 || (d.looks -= now.dt) > 0) return left;
  d.looks = 0.25 + 0.2 * chance(d);
  if (!way.open || d.full || !isFree(d, clear, crowd, way)) return left;
  d.going = true;
  return Infinity;
}

// Which way the way bends a little further on, for the arm that says so.
function indicate(d: Cyclist) {
  const { way } = d, v = d.speed;
  d.arm = 0;
  if (v < 2 || d.nerve > 0.82 || d.legs) return;
  if (d.exit > d.at + 6 && d.exit < d.at + 6 + 2 * v) {
    d.arm = 1;
    return;
  }
  for (let ahead = 5; ahead < 5 + 1.9 * v; ahead += 1) {
    const bend = way.bend[Math.min(way.count - 1, Math.round((d.at + ahead) / way.step))];
    if (Math.abs(bend) < 0.22) continue;
    d.arm = bend > 0 ? 1 : -1;
    return;
  }
}

// Off again, after a moment: the light is seen, and the foot comes up.
function setOff(d: Cyclist, wish: number) {
  if (d.speed > 0.25) {
    d.wake = 0;
    return wish;
  }
  // A foot's breadth is not worth the trouble.
  if (wish < 0.2 || (d.room < d.gap + 0.5 && d.pace < 0.5 && patient(d.who))) {
    d.wake = 0;
    return Math.min(wish, -1);
  }
  if (!d.wake) d.wake = 0.12 + 0.5 * chance(d) * (1.2 - d.nerve);
  d.wake = Math.max(0.001, d.wake - now.dt);
  return d.wake > 0.001 ? -1 : wish;
}

// How much longer it is from one look to the next for those whom nobody sees.
const SELDOM = 1.7;
// As it really goes, or as simply as nobody can tell who does not see it.
const move = (o: ObjectState, d: Cyclist) => (o.watched ? moves(o, d) : glide(o, d));

export function ride(o: ObjectState, d: Cyclist, crowd: Crowd, events: StreetEvents) {
  const { dt } = now, a = o.body, v = Math.max(0, d.speed);
  d.siren = Math.max(0, d.siren - dt);
  if (o.alarm > 0) d.dazed = Math.max(d.dazed, 0.5 + o.alarm);
  if (d.dazed > 0) {
    // Both feet on the ground, and a look at what happened.
    d.dazed -= dt;
    d.wish = -3.4;
    d.arm = 0;
    a.reaction = 'impact';
    move(o, d);
    return;
  }
  d.line = light(d, events, crowd);
  if (due(d)) {
    d.next = (0.1 + 0.16 * (1 - d.care) + 0.06 * chance(d)) * (o.watched ? 1 : SELDOM);
    look(o, d, crowd);
    indicate(d);
  } else {
    // They reckon on with what they saw.
    d.room += (d.pace - d.speed) * dt;
    d.halt -= d.speed * dt;
  }
  let wish = free(d, v, pace(d));
  // Feet level for a moment while an arm is out.
  if (d.arm && v > 2) wish = Math.min(wish, 0);
  wish = follow(d, d.room, d.pace, wish);
  if (d.halt < 30) wish = stop(d, d.halt - 0.8, wish);
  if (d.line < 45) wish = stop(d, d.line, wish);
  if (d.until < d.at + 40) wish = stop(d, d.until - d.at, wish);
  wish = setOff(d, wish);
  // Standing at a light, or behind somebody who does.
  const stands = v < 0.4;
  // Out on the junction that is no reason for long: they may be waiting for each other.
  const front = d.room < d.gap + 1.2 && (d.line < 45 || d.stood < 8) ? d.who : undefined;
  d.waits = stands && (d.line < 2.5 || d.until < d.at + 1 || (d.halt < 3 && !!d.held) || patient(front));
  d.stood = stands ? d.stood + dt : 0;
  d.stuck = stands && !d.waits ? d.stuck + dt : v > 1 ? 0 : d.stuck;
  // Back a little where nobody gets on, or for somebody in front who has to. If there is
  // no room for that they ask those behind them, and so it goes on to the last one.
  // On the way to a place for it ./errand sees to that.
  d.vain = Math.abs(d.speed) < 0.2 && wish > 0.4 && !d.legs ? d.vain + dt : 0;
  // Somebody who drives has stood before their front wheel for a while, and waits for just them.
  const his = d.room < 3 ? d.who?.driver : undefined, bars = !!his && his.ahead.who === o && his.stood > 8;
  const asked = bars || d.begged, wedged = stands && !d.back && (d.vain > 1 || (d.stuck > 7 && d.room < 2) || asked);
  // Whoever has gone back here twice already and stands before the same thing again needs
  // the others to move. If they do not hear it in a while it is back once more, but each
  // time they wait longer before that: nobody goes to and fro for minutes.
  if (Math.abs(d.at - d.tried) > 6) d.tries = 0;
  // Whoever has asked for room and gets it takes it at once.
  const gets = wedged && clearBehind(o, d, crowd), clear = gets && (d.pleads || d.tries < 2 || d.stood > 3 + 5 * Math.min(8, d.tries));
  d.pleads = wedged && !gets;
  if (clear) {
    d.tries++;
    d.tried = d.at;
    d.back = 0.9 + 0.6 * chance(d);
    d.stuck = 4.5;
    d.vain = 0;
    // The room is for somebody else, who has to get there first.
    if (asked) d.lets = 4 + 2 * d.care;
  }
  if (d.back > 0) {
    d.back = clearBehind(o, d, crowd) ? d.back : 0;
    a.intent = 'reverse';
  }
  // Knocked back, and not pushing it back: hands on the brakes before anything else.
  if (d.speed < -0.15 && !d.back) wish = -3.4;
  // Meant to push it back, and somebody stands behind: where nobody sees them they wait for
  // that one to go, and do not ride off to the front instead, out into the road.
  if (!o.watched && !d.back && d.way.gear < 0) wish = Math.min(wish, -1);
  if (d.lets > 0 && !d.back) {
    d.lets -= dt;
    wish = Math.min(wish, -1);
  }
  d.wish = wish;
  if (wish < -2 && v > 1) a.reaction = 'brake';
  else if (Math.abs(d.lane - d.aim) > 0.5 && v > 2) a.reaction = 'dodge';
  if (d.lane < -0.3 && d.off < 0 && v > 2) a.intent = 'pass';
  else if (d.held && d.halt < 6) a.intent = 'yield';
  move(o, d);
}
