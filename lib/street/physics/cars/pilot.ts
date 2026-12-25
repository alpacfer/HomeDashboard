// What a driver does about what they saw: how hard to pull or brake, whether the light
// can still be had, and how to get out of a place where nothing moves. Nothing here
// knows what is going to happen. Queues, waves that run back through them, blocked
// junctions and dents are what comes of it when everybody does this at once.
import type { StreetEvents } from '@/lib/street/events';
import { now, type ObjectState } from '../body';
import { ON } from '../bikes/rider';
import { between, chance, nextGate, strays, type Driver } from './driver';
import { flees } from './duty';
import { follow } from './gap';
import { glide } from './glide';
import { giveUp } from './journeys';
import { ASTRIDE, kerbAhead, MOUNTS } from './kerbs';
import { choose, indicate, room } from './lanes';
import { move, towards } from './motion';
import { ASIDE } from './passage';
import { FACES, forGood, isFixed, laneEnds, look, TURNS, type Crowd } from './sight';
import { nextLeg } from './visits';
import { EASES, LANE, LEANS } from './ways';

// Come to rest `gap` metres on: off the pedal first, and then on the brakes, as hard
// as it takes and no harder.
function stop(d: Driver, gap: number, wish: number) {
  const v = Math.abs(d.speed), need = (v * v) / (2 * Math.max(0.15, gap));
  const early = 0.62 * d.gentle;
  if (gap < 0.25 && v < 0.6) return Math.min(wish, -1.5);
  if (need > early || (d.slowing && need > 0.4 * early)) {
    d.slowing = true;
    return Math.min(wish, -need * 1.04);
  }
  d.slowing = false;
  // Roll up to it, and not at full throttle.
  if (need > 0.45 * early) return Math.min(wish, -0.15);
  return Math.min(wish, (Math.sqrt(1.6 * Math.max(0, gap - 0.2)) - v) * 1.4);
}

// How fast they would go here with the road to themselves.
function pace(d: Driver, events: StreetEvents) {
  const { way } = d, { grip } = now;
  const speed = Math.abs(d.speed), last = way.count - 1, ahead = d.at + speed * 0.3;
  let road = way.pace[Math.min(last, Math.max(0, Math.round(ahead / way.step)))];
  // Whoever is faster than others are here has to brake sooner than they do.
  const far = (speed * speed - road * road) / (2 * EASES);
  if (far > 0) for (let k = 1; k < 7; k++) road = Math.min(road, way.pace[Math.min(last, Math.round((ahead + (far * k) / 6) / way.step))]);
  const bend = Math.sqrt((d.corner * grip) / LEANS), eager = d.eager * (0.55 + 0.45 * Math.sqrt(grip));
  const straight = Math.max(0, Math.min(1, (road - 8) / 3.5));
  if (d.speed > 14 && d.speed > 1.25 * road) d.sinned = now.time;
  let v = road * (bend + (eager - bend) * straight);
  if (d.duty?.urgent) v = d.lane % LANE ? Math.min(11, v) : v * (1 + 0.45 * straight);
  else if (flees(d)) v = straight ? 21 : v * 1.25;
  // Not with the police about.
  else if (d.watched > 0) v = Math.min(v, road);
  else if (events.surge && !way.town && d.nerve > 0.45) v *= 1 + 0.55 * d.nerve * straight;
  if (d.siren > 0) v *= 0.55;
  // Those who had to have it mended on the spot do not trust it.
  if (d.woes) v *= 0.8;
  // Close past somebody who stands there, and at a walking pace if that is over the kerb.
  if (d.by) v = Math.min(v, d.by > ASIDE ? 1.5 : Math.abs(d.by) > 1 ? 3 : 5.5);
  // Over a kerb nobody drives fast, and they slow down before they get to it.
  if (d.climbs || d.wheels || Math.abs(d.nudge) > ASTRIDE) v = Math.min(v, Math.sqrt(MOUNTS * MOUNTS + 2.4 * Math.max(0, Math.min(30, kerbAhead(d, d.lane + d.nudge + d.bias) - 0.6))));
  // Eyes on the telephone: they slow down without knowing it.
  if (d.dreams > 0) v *= 0.93;
  return Math.max(0.6, v);
}

// The light in front, or the line where the lights are out. Returns how far it is to
// where they have to stop, or Infinity.
function light(d: Driver, events: StreetEvents) {
  const gate = nextGate(d);
  if (!gate) return Infinity;
  const front = d.at + d.nose, left = gate.line - front, v = Math.abs(d.speed);
  if (d.at - d.tail > gate.clear) {
    d.gate++;
    d.going = d.blind = d.green = false;
    return Infinity;
  }
  if (left < -0.6) d.going = true;
  if (left > 75 || d.going) return Infinity;
  const line = left - d.short;
  if (!gate.way.north && events.dark(gate.side)) {
    // Everybody for themselves: up to the line, a look, and across when it is free.
    if (left > 25) return Infinity;
    if (v < 1.2 && left < 5 && (!d.busy || d.stood > 5 + 5 * (1 - d.nerve))) {
      d.going = true;
      return Infinity;
    }
    return line;
  }
  const { open } = gate.way, was = d.green;
  d.green = open;
  // With the lights on, or with those behind: at a red one a look, and across.
  if (d.duty?.urgent || flees(d)) {
    if (open || (left < 6.5 && !d.busy && v < (d.duty ? 6.5 : 12))) {
      d.going = left < 6.5;
      return Infinity;
    }
    return line;
  }
  // Somebody else is about to do just that.
  if (d.heeds > 0 && left > 0 && (v * v) / (2 * Math.max(0.1, left)) < 4) return line;
  if (!open) {
    if (v > 1 && left > 0) {
      const need = (v * v) / (2 * Math.max(0.1, left));
      // It has just changed: brake or go. With a red one all along, only if there is
      // nothing else left to do.
      if (need > (was ? 2.3 + (d.watched > 0 ? 0.8 : 2.8) * d.nerve : 7)) {
        // Well after it has changed there is no excuse.
        if (need < 3.4 + 0.8 * d.nerve || !was) d.sinned = now.time;
        d.going = true;
        return Infinity;
      }
    }
    return line;
  }
  // Left over on the wrong side, or on the middle of the road, there is nothing to wait
  // for: whoever is over there wants to come out. Across, and back in on the other side.
  if (strays(d) && d.facing.gap > 4 && v < 3) {
    if (left < 2) d.lane = d.from = 0;
    return Infinity;
  }
  // Nobody drives onto a junction that they cannot leave, or hardly anybody.
  if (d.full && (d.way.town || !(d.nerve > 0.86 && d.luck & 1))) return line;
  // Some do not look before they turn. Out in the town, where nobody would come to help, all do.
  if (!was) d.blind = chance(d) > 0.93 + 0.07 * d.care && !d.way.town;
  return Infinity;
}

// Off again, after a moment: the light is seen, the gear goes in, the clutch comes up.
function setOff(d: Driver, wish: number) {
  const { dt } = now;
  if (Math.abs(d.speed) > 0.12) {
    d.wake = -1;
    return wish;
  }
  // A foot's breadth is not worth the trouble, unless it is all there is to steer in: a post
  // does not drive on.
  const worth = (isFixed(d.ahead.who) && d.ahead.gap > d.gap + 0.3) || d.ahead.gap - d.gap > (d.siren > 0 ? -0.3 : 0.5) + 0.9 * (1 - d.nerve) || d.ahead.speed > 0.7;
  if (wish < 0.25 || !worth) {
    d.wake = -1;
    return Math.min(wish, -0.6);
  }
  if (d.wake < 0) {
    d.wake = between(d, 0.12, 0.75) + 0.4 * (1 - d.nerve);
    if (d.make.style !== 'electric' && chance(d) < 0.006 + 0.012 * (1 - d.care)) d.stalled = between(d, 1.6, 4.5);
  }
  d.wake = Math.max(0, d.wake - dt);
  return d.wake > 0 ? -0.6 : wish;
}

// A driver who sleeps at a green light is told so by whoever is behind.
function hoot(d: Driver) {
  const his = d.ahead.who?.driver;
  if (his && his.dreams > 0 && Math.abs(his.speed) < 0.1 && d.stood > 1.5 + 2.5 * (1 - d.nerve)) his.dreams = his.next = 0;
}

// Somebody on foot stands in the way, and has for so long that they are not going to move.
const lingers = (d: Driver) => d.stood > 8 && d.halt < 3 && d.held?.kind === 'walker' && !d.held.vx && !d.held.vz;

// Standing where there is no reason to stand. First the other lane, or that of those
// who come the other way, if need be after backing a little; and if it is hopeless,
// somebody has to come and help.
function unstick(d: Driver) {
  // A car that crawls with the pedal down has something before it that the driver has not seen.
  // Whoever is parked stands in nobody's way.
  if (d.visit?.stands) return;
  const { dt } = now, shoves = d.pull > 1 && Math.abs(d.speed) < 0.6, still = shoves || Math.abs(d.speed) < 0.25;
  d.vain = still && d.pull > 0.4 ? d.vain + dt : 0;
  if (!still) {
    d.stuck = Math.max(0, d.stuck - 2 * dt);
    d.pleads = false;
    return;
  }
  const his = d.ahead.who?.driver, blocked = d.ahead.gap < 7, { way } = d;
  const here = Math.max(0, Math.min(way.count - 1, Math.round((d.at + d.nose) / way.step)));
  // Whether there is any way round at all. If not it is no use to shunt.
  const round = way.left[here] + way.right[here] > 1 || way.over[here] > LANE - 0.2 || d.climbs;
  // On the wrong side of the road, and somebody comes: back in behind what they wanted
  // to pass.
  const wrong = d.faces < (d.returns ? FACES : 7) && (d.returns || (blocked && strays(d)));
  if (d.waits && !d.ringed && !wrong) d.stuck = Math.max(0, d.stuck - dt);
  else d.stuck += dt;
  // Whoever is boxed in asks for room, and those behind make it if they can.
  // So does a cyclist who is wedged in before the bumper.
  const turns = !!his?.returns && d.faces < TURNS, asked = (d.ahead.gap < (turns ? TURNS - 1 : 3) && !!(his ?? d.ahead.who?.cyclist)?.pleads) || (d.merging.gap < 3 && !!d.merging.who?.driver?.pleads);
  // Against something that they had not seen, or right in front of something that will
  // never move.
  const pushes = d.vain > 1.3 || (lingers(d) && d.stuck > 3 && d.behind.gap > 2.5) || (d.stuck > 1 && d.ahead.gap < 2.6 && (isFixed(d.ahead.who) || d.ahead.who?.cyclist?.doing === ON.away));
  // In a ring the one with the least nerve gives way, but not those who wait before the
  // junction in their own lane. They are in nobody's way there.
  const yields = d.ringed && (!d.full || d.off < -way.left[here] - 0.8);
  // Over the kerb is further to the side than round it, and takes more of a run.
  const short = d.by > ASIDE && Math.abs(d.off - d.lane) < 0.6 && d.straight < room(d) + 2.6;
  const needs = isFixed(d.ahead.who) ? Math.max(room(d), d.gap + 0.4) : room(d), left = Math.min(d.ahead.gap, d.straight);
  const wants = pushes || short || (wrong && d.stuck > (d.hemmed ? 7 : 1)) || (yields ? d.stuck > 1 + 5 * d.nerve :
    blocked && round && left < needs && d.stuck > 2 + 4 * (1 - d.nerve) && forGood(d.ahead.who));
  if ((!wants && !asked) || d.back > 0) {
    // Whoever stands nose to nose with somebody, and wants back in, asks them for room.
    if (d.back <= 0) d.pleads = d.returns && d.faces < TURNS;
    return;
  }
  // Nor further than where a manoeuvre of their own begins.
  const free = Math.min(d.behind.gap - 0.9, d.trip && d.legs ? d.at : Infinity);
  d.pleads = free < 1.2;
  if (free <= 0.7) return;
  d.back = Math.min(free, wrong ? 8 + Math.max(0, room(d) - d.rightAhead.gap) : turns ? TURNS - d.ahead.gap : asked ? 2.6 : pushes || yields ? 3.4 : short ? room(d) + 3 - d.straight : needs + 0.5 - left);
  // As in turning a car round in a narrow street: back with the wheel the other way, or all
  // that was gained is lost again. Not if it is somebody else who needs the room, nor beside a
  // queue, where they would only end up off the other side of the road. From a post they do.
  d.swings = (pushes || !asked) && !wrong && !yields && (!d.hemmed || isFixed(d.ahead.who));
  d.vain = 0;
  if (wrong) d.lane = d.from = 0;
  // Halfway into another lane, with a post before the nose: the nearer lane will do for now.
  const near = Math.round(d.off / LANE) * LANE;
  if (!wrong && near !== d.lane && near > -way.left[here] - 0.6 && near < way.right[here] + 0.6 && isFixed(d.ahead.who) && misses(d, d.ahead.who!, near)) {
    d.lane = d.from = near;
    d.wants = 0;
    d.changed = now.time + 9;
  }
  if (yields || (asked && !his) || (pushes && shoves && !isFixed(d.ahead.who))) d.lets = d.back / 1.2 + 2.5 + 3 * d.polite;
}

// Whether somebody who drives straight on in this lane gets by a thing that stands there.
function misses({ way, at, nose, ahead, make }: Driver, { x, z, length, width }: ObjectState, lane: number) {
  const i = Math.max(0, Math.min(way.count - 1, Math.round((at + nose + ahead.gap) / way.step)));
  const off = (z - way.z[i]) * way.c[i] - (x - way.x[i]) * way.s[i];
  return Math.abs(off - lane) > Math.max(length, width) / 2 + make.width / 2 + 0.25;
}

// Backwards, at a walking pace, for as long as there is room.
function backing(d: Driver) {
  const v = Math.abs(d.speed), left = Math.min(d.back, d.behind.gap - 0.6);
  d.back -= v * now.dt;
  d.vain = v < 0.1 && d.pull > 0.4 ? d.vain + now.dt : 0;
  if (left < 0.1 || d.behind.speed > 1.5 || d.vain > 1.3) {
    d.vain = 0;
    d.back = v > 0.05 ? 0.01 : 0;
    return -2;
  }
  return Math.min(0.9, (Math.min(1.5, Math.sqrt(1.4 * left)) - v) * 1.6);
}

// How much longer it is from one look to the next for those whom nobody sees (../watch).
const SELDOM = 1.7;
// Everything a driver does in one frame.
export function drive(o: ObjectState, d: Driver, crowd: Crowd, events: StreetEvents) {
  const { time, dt } = now;
  if (!dt) return;
  // A blow. They stand on the brakes, sit there for a moment, and look what it was.
  const blow = Math.hypot(o.vx - d.vx, o.vz - d.vz);
  if (blow > 0.9) {
    d.dazed = Math.max(d.dazed, Math.min(9, 0.9 + blow * between(d, 0.7, 1.6)));
    d.back = 0;
  }
  if (d.broken) {
    idle(o, d);
    return;
  }
  const v = d.speed;
  for (const n of [d.ahead, d.merging, d.leftAhead, d.rightAhead, d.facing, d.oncoming]) n.gap += (n.speed - v) * dt;
  for (const n of [d.behind, d.leftBehind, d.rightBehind]) n.gap += (v - n.speed) * dt;
  d.halt -= v * dt;
  d.dazed = Math.max(0, d.dazed - dt);
  d.stalled = Math.max(0, d.stalled - dt);
  d.siren = Math.max(0, d.siren - dt);
  d.chased = Math.max(0, d.chased - dt);
  d.watched = Math.max(0, d.watched - dt);
  d.heeds = Math.max(0, d.heeds - dt);
  d.dreams = Math.max(0, d.dreams - dt);
  d.lets = Math.max(0, d.lets - dt);
  d.stood = Math.abs(v) < 0.2 ? d.stood + dt : 0;
  if (time >= d.next && !d.dreams) {
    look(o, d, crowd, events);
    // Closer looks where it is tight.
    const tight = d.ahead.gap < 6 + Math.abs(v) || d.halt < 25;
    d.next = time + d.slow * (tight ? 0.35 : 0.7) * (0.7 + 0.6 * chance(d)) * (o.watched ? 1 : SELDOM);
    // Nobody comes to look at a dent out in the town, so there they only dream on a free road.
    if ((!d.way.town || d.ahead.gap > 40) && chance(d) < (1 - d.care) * (d.stood > 3 ? 0.03 : 0.012)) d.dreams = d.stood > 3 ? between(d, 1, 6) : between(d, 0.5, 2.4);
  }
  if (time >= d.think) choose(d);
  indicate(d);
  // Whoever rolls the wrong way brakes first.
  const wish = decide(d, events);
  d.wish = wish > 0 && v * towards(d) < -0.1 ? -4 : wish;
  o.waits = d.waits;
  if (o.watched) move(o, d);
  else glide(o, d);
}

// A car that does not go. It rolls out, and then it is held by the brake, or it hangs
// on the rope of a recovery truck.
function idle(o: ObjectState, d: Driver) {
  const v = Math.abs(d.speed);
  d.stood = v < 0.2 ? d.stood + now.dt : 0;
  d.wish = d.cable ? (0.75 - d.speed) * 2.5 : d.woes % 2 && v > 1 ? -2.2 : -4;
  d.signal = 0;
  o.waits = false;
  move(o, d);
}

// For how long somebody tries to get to the very place where they want to stop, and how much
// room it takes to back into one beside the road.
const TRIES = 15, BERTH = 7;
function decide(d: Driver, events: StreetEvents) {
  const v = Math.abs(d.speed), { time } = now, { way } = d;
  if (d.dazed > 0) {
    d.waits = true;
    return v > 0.05 ? -6 : -1;
  }
  if (d.back > 0) return backing(d);
  if (d.lets > 0) return v > 0.05 ? -2 : -1;
  d.pace = pace(d, events);
  // Nobody wants to stand right behind a bus. And before something that is going to stay
  // there they leave themselves the room to steer out.
  const stays = (d.shut < Infinity || (d.bides && !d.on)) && forGood(d.ahead.who), leaves = Math.abs(d.lane + d.nudge + d.bias - d.off) > 0.6;
  // Nose to nose with somebody who wants back to their own side, they leave the room for that.
  // And behind the one who stands before it, enough for them to back and steer out.
  const next = d.ahead.who?.driver, steers = !!next && next.straight < 6 && Math.abs(next.speed) < 1.5 && !stays;
  const coach = next?.returns && d.faces < 20 ? TURNS - 2 : next?.backs && d.back <= 0 && !d.backs ? BERTH : steers ? 2.5 : stays && !leaves ? Math.max(0, room(d) + 0.8 - d.gap) : d.ahead.who?.kind === 'bus' ? 2 : 0;
  // Closer up than they like, to get out of somebody's way, or on their way round it.
  const closer = d.siren > 0 ? Math.min(1, 0.55 * d.gap) : stays && leaves ? 0.7 * d.gap : 0;
  let wish = follow(d, Math.max(0.3, d.ahead.gap - coach + closer), d.ahead.speed);
  // Where a lane is shut they go one and one, like the teeth of a zip: whoever stands at the
  // end of it gets in here, and the next one behind this car. And so does whoever is still
  // on the wrong side of the road, where somebody comes.
  const comer = d.merging.who, joiner = comer?.driver, left = joiner ? (joiner.returns ? joiner.faces : joiner.shut) : 0;
  const place = d.merging.gap + Math.min(9, Math.max(0, left - 5)) - (v * v) / 3.6;
  if (d.zips && (d.ahead.who === d.zips || comer !== d.zips || place < 0.8)) {
    if (d.ahead.who === d.zips) d.enough = time + 7;
    d.zips = undefined;
  }
  if (joiner && (joiner.returns || (joiner.shut < 16 && joiner.joins)) && d.merging.gap < 14 && place > 0.8 && d.nerve < 0.88 && time > d.enough && d.shut === Infinity) {
    d.zips = comer;
    wish = Math.min(wish, Math.max(-1.8, follow(d, d.merging.gap + 0.5, d.merging.speed)));
  }
  // Let somebody in: easy on the pedal, but no more than that, and not for ever. Nor by
  // stopping right beside them, where neither gets by the other.
  const out = !!joiner?.emerges;
  if (d.merging.gap < 25 && (out || place > 0.8) && d.polite > 0.3 && (out || d.stood < 8) && d.stuck < (out ? 60 : 12) && time > d.enough) {
    wish = Math.min(wish, Math.max(-1.2, follow(d, d.merging.gap + (out ? 0 : 1), d.merging.speed)));
    // Out of a yard they need a gap, and while the light is red there is none to give. So it
    // counts only while they could go. After that the rest of the queue has to get on.
    if (out && !joiner.full) d.gave += now.dt;
    if (d.gave > 7) {
      d.enough = time + 60;
      d.gave = 0;
    }
  }
  else d.gave = 0;
  // Head on: both stop, and whoever is on the wrong side goes back in.
  if (d.oncoming.gap < 60) wish = Math.min(wish, stop(d, (d.oncoming.gap - 2) / 2, wish));
  const line = light(d, events), halt = Math.min(d.halt, line);
  let reason = halt < 6 && !(lingers(d) && line > 6);
  if (halt < 90) wish = stop(d, halt, wish);
  else d.slowing = false;
  // The lane ends here for somebody who has to turn, and nobody lets them in. After a
  // while they give it up, and drive on to wherever this lane leads.
  const ends = laneEnds(d);
  if (ends < 60) {
    wish = stop(d, ends - 1, wish);
    // Askew on a junction there may be no road that leads on from here but their own.
    if (ends < 8 && !way.town && (d.stood > 4 + 8 * (1 - d.nerve) || v > 6) && !giveUp(d)) d.lane = d.from = 0;
  }
  const { call } = d;
  if (call) {
    const left = call.at - d.at;
    if (left < 3) call.near ??= now.time;
    // In the road, somewhere there is good enough for whoever has tried for a while and
    // cannot get nearer. In a yard they look for another way: see ./visits.
    const there = left < 0.4 || (left < 3 && !d.legs && now.time > call.near! + TRIES);
    if (there && v < 0.05 && call.since === Infinity) {
      call.since = now.time;
      call.until = Math.max(call.until, now.time + call.stay);
    }
    if (call.since < Infinity && now.time >= call.until) {
      d.call = undefined;
      if (d.legs && d.leg < d.legs.length - 1) nextLeg(d);
    }
    else if (left > -3) {
      wish = call.since < Infinity ? -1 : stop(d, left, wish);
      // With something in the way just before the place they are not there yet, and that is
      // no reason to wait.
      reason ||= left < 3 && !(call.since === Infinity && d.ahead.gap < left + d.gap + 1 && forGood(d.ahead.who));
    }
  }
  const { who } = d.ahead, his = who?.driver;
  d.waits = reason || (d.ahead.gap < 7 && !!who && !forGood(who) && (his ? his.waits || his.speed > 0.5 : who.waits || Math.abs(who.vx) + Math.abs(who.vz) > 0.5));
  // At the end of a queue for the other lane nobody is stuck, unless none of it moves. But
  // whoever stands too close to steer out makes room for that first.
  if (d.joins && d.stood < 40 && d.straight > room(d)) d.waits = true;
  hoot(d);
  unstick(d);
  aside(d);
  // Over to the kerb, and to a stop.
  if (d.chased > 0 && !flees(d)) wish = Math.min(wish, stop(d, Math.max(3, v * 1.8), wish));
  return setOff(d, wish);
}

// To the edge of the lane for a siren: those in the inner lane to the left and all the
// others to the right, and so there is a way through between them. Whoever is slow enough
// goes up with two wheels: on the kerb of the cycle track, if nobody rides there, and on
// the islands in the middle.
function aside(d: Driver) {
  d.nudge = d.by;
  if (d.by || d.duty?.urgent || (!d.siren && (!d.chased || flees(d)))) return;
  const { way } = d, i = Math.max(0, Math.min(way.count - 1, Math.round((d.at + d.nose) / way.step)));
  // Not in a yard, nor in a bend.
  if (way.pace[i] < 6) return;
  // Out in the town there are cars parked right beside them.
  if (way.town) {
    d.nudge = way.over[i] ? 0.3 : 0.5;
    return;
  }
  const half = d.make.width / 2, up = d.make.mass < 6000 && Math.abs(d.speed) < (d.wheels ? 7 : 4.5);
  // On the left there are the posts of the islands, right in the middle of them.
  if (way.right[i] > d.lane + 1 && !d.chased) d.nudge = -Math.max(0, Math.min(up ? 0.7 : 0.45, 1.58 - half + d.bias));
  else d.nudge = up && d.rightBehind.gap > 9 && d.rightAhead.gap > 4 ? 2.3 - half - d.bias : Math.max(0.3, Math.min(0.75, 1.68 - half));
}
