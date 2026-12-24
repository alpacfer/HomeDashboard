// People on foot: those who cross at the lights, and those who go in and out of
// a shop.
import { Cast } from '@/lib/street/physics';
import { CROSS, WEST, cycleLane, visit, zebra, type Junction, type Visit } from '@/lib/street/traffic';
import { childOf } from '@/lib/street/who';
import { random, roll, smooth } from './temper';

function walkerPlan(key: number, i: number) {
  const k = key + i * 31 + 801;
  return {
    start: 1.3 + i * 0.8 + random(k) * 1.9,
    speed: Math.floor(random(k + 5) * 12) === 4 ? 1.19 + 0.12 * random(k + 1) : 1.39 + 0.49 * random(k + 1),
    wait: 3 + random(k + 2) * 5,
    offset: 0.18 + random(k + 3) * 0.23,
    turn: random(k + 4) < 0.54,
    paint: Math.floor(random(k + 5) * 12),
  };
}
export function clearTime(key: number, side: number) {
  const a = walkerPlan(key, 0),
    b = walkerPlan(key, 1);
  const reach = side > 0 ? 9.03 : 10.48;
  return Math.max(a.start + (reach + 3) / a.speed, b.start + (reach + 3) / b.speed);
}

// How far off somebody comes from, and goes on to, along the pavement. On the
// market's side they walk past all the shops, where the camera in the doorway
// loses them, and whoever turns onto the bridge walks most of the way over it. That
// takes longer than one round of the lights, so two waves are on their way at a time.
const FAR = 24, SHOPS = 38, OVER = 36;
const WAVE = 60, LEAD = 40, GONE = 54;

// The two who cross one arm of a junction on one green light, and whoever goes
// along with one of them. Drawn by lot once, when the light is still far off.
// Across a side arm it is sometimes one, and sometimes nobody.
function party(key: number, side: number, arm: number) {
  const walker = (i: number) => ({
    ...walkerPlan(key, i), key: 'cross:' + key + ':' + i, name: arm ? undefined : 'walker' + side + ':' + i,
  });
  const walkers = [walker(0), walker(1)];
  const comes = walkers.map((_, i) => !arm || random(key + 983 + i) < 0.55);
  const pair = !arm && random(key + 978) < 0.36 ? Number(random(key + 979) > 0.5) : -1;
  const child = random(key + 981) < 0.56;
  const paint = pair < 0 ? 0 : (walkers[pair].paint + 3 + Math.floor(random(key + 980) * 7)) % 12;
  return { key, walkers, comes, pair, friend: { key: 'friend:' + key, child, paint } };
}
const parties: ReturnType<typeof party>[] = [];

// Across Lyngbyvej one waits on the pavement at one end, and at the other on the
// corner of the bridge, close to the edge of the road.
const PAVEMENT = 8, CORNER = 2.3;
// How far from the middle of the road over the bridge its pavements are: above the
// motorway between the riders and the railing, and further out behind the lamps.
const BRIDGE = 9.8, WESTWARDS = 10, EASTWARDS = 10.3;
const cosCross = Math.cos(CROSS), sinCross = Math.sin(CROSS), cosWest = Math.cos(WEST);

// Where one of them is, `s` along the crossing. One for everybody, like the one
// in ./stream.
const walk = { side: 1, slope: 0, arm: 0, dir: 1, curb: 0, offset: 0, sway: 0, room: 0, bend: false };
const here = { x: 0, z: 0 };
// The pavement of Lyngbyvej, on the far side of the cycle track and clear of the
// lamp posts and the house fronts.
const pavement = (side: number, z: number, keep: number) =>
  cycleLane(z, side) - side * Math.max(1.66, Math.min(2.45, 1.93 - side * keep));
function step(j: Junction, s: number) {
  const { arm, dir } = walk, { side } = j, end = Math.sign(s);
  // Split around oncoming walkers, then choose the continuation
  // along the shopfront or the pavement parallel to the cycle path.
  const keep = walk.offset + walk.room * 0.28 + 0.09 * Math.sin(s * 0.54 + walk.sway);
  const radius = arm ? 0.85 : 1.65;
  const beyond = Math.abs(s) - walk.curb;
  const out = walk.bend ? roll(beyond + radius, 2 * radius) : 0;
  const along = dir * (s - end * out);
  if (arm) {
    const over = dir * end === side;
    zebra(j, arm, along - side * (PAVEMENT - CORNER) / 2, over ? 0 : dir * keep + arm * out, here);
    // From the pavement one goes on past the junction, and from the corner over the
    // bridge: first up to it, and then along it.
    if (!over) here.x += (pavement(side, here.z, arm * end * keep) - here.x) * smooth(beyond / 3);
    else {
      const leg = Math.abs(j.arms[arm < 0 ? 0 : 1]) - BRIDGE / cosCross;
      const on = roll(out - leg + 0.5, 1), first = smooth((beyond + radius) / (2 * radius)), second = smooth(out - leg + 0.5);
      // Everybody keeps to the right, and on the bridge there is little room.
      const apart = keep + (Math.min(keep, 0.34) - keep) * first;
      here.x += side * cosCross * on + (first * (1 - second) * arm * end - second * dir * sinCross) * apart;
      here.z += side * sinCross * on - arm * (out - on) + ((1 - first) * dir + second * dir * cosCross) * apart;
    }
    return here;
  }
  zebra(j, arm, along, dir * keep - side * out, here);
  if (walk.bend) {
    // Along the road that leads to the bridge, on its pavement.
    const on = smooth(beyond / 6), line = side > 0 ? WESTWARDS / cosWest : EASTWARDS / cosCross;
    here.x -= dir * keep * on;
    here.z += dir * end * (line - walk.curb) * on - side * out * j.slope - side * end * Math.min(keep, 0.25) * on;
  } else here.x += (pavement(side, here.z, dir * keep) - here.x) * smooth((beyond - 1) / 7);
  return here;
}

// Places those who cross one arm of a junction in `cast`: the two walkers, those
// the camera looks for first, then the companion, and then whoever is still on
// their way from the light before.
export function walkersAt(t: number, seed: number, j: Junction, arm: number, cast = new Cast()) {
  const clock = t - (arm ? 30 : 0);
  const wave = Math.floor((clock + LEAD) / WAVE), phase = clock - wave * WAVE;
  crowd(seed, j, arm, wave, phase, cast);
  if (phase + WAVE < GONE) crowd(seed, j, arm, wave - 1, phase + WAVE, cast);
  return cast.list;
}
function crowd(seed: number, j: Junction, arm: number, wave: number, phase: number, cast: Cast) {
  const key = seed + wave * 7919 + j.side * 331 + arm * 127;
  const slot = ((j.side > 0 ? 3 : 0) + arm + 1) * 2 + (wave & 1);
  let group = parties[slot];
  if (group?.key !== key) group = parties[slot] = party(key, j.side, arm);
  const { walkers, comes, pair, friend } = group;
  const curb = arm ? (PAVEMENT + CORNER) / 2 : j.reach + 1.93;
  const [first, second] = walkers;
  const left = -curb + first.speed * (roll(phase - first.start, 0.65) - roll(first.start - first.wait - phase, 0.65));
  const right = -curb + second.speed * (roll(phase - second.start, 0.65) - roll(second.start - second.wait - phase, 0.65));
  walk.arm = arm;
  walk.curb = curb;
  // The companion is the third to be placed, and goes the way of its walker.
  for (let n = 0; n < (pair < 0 ? 2 : 3); n++) {
    const i = n < 2 ? n : pair, plan = walkers[i];
    const d = i ? right : left;
    const dir = (walk.dir = i ? 1 : -1);
    const bend = !!arm || plan.turn;
    const shops = j.side > 0 && (arm ? arm < 0 : !bend) && dir * d < 0;
    const over = arm && dir * Math.sign(d) === j.side;
    if (!comes[i] || Math.abs(d) - curb > (shops ? SHOPS : over ? OVER : FAR)) continue;
    const giveWay = (walk.room = smooth((4 - Math.abs(d + (i ? left : right))) / 3));
    walk.offset = plan.offset;
    walk.sway = plan.wait;
    walk.bend = bend;
    const waiting = phase <= plan.start && phase >= plan.start - plan.wait;
    const a = cast.place();
    if (n === 2) {
      // A companion falls in behind on narrow corners and steps back
      // alongside on the open crossing. Keep both out of oncoming feet.
      const room = smooth((curb - Math.abs(d)) / 2.7) * (1 - giveWay);
      const lag = 1.28 - 0.77 * room + 0.12 * Math.sin(d * 0.73);
      const { child } = friend;
      const { x, z } = step(j, d - lag);
      const ahead = step(j, d - lag + 0.15);
      const chatting = waiting && phase < plan.start - 0.45;
      a.x = x + dir * room * 0.69;
      a.z = z;
      a.angle = Math.atan2(ahead.z - z, ahead.x - x) + (chatting ? 0.35 : 0.11 * Math.sin(phase * 1.6));
      a.key = friend.key;
      a.paint = child ? childOf(friend.paint) : friend.paint;
      a.step = waiting ? 8 : 0;
      continue;
    }
    const { x, z } = step(j, d);
    const ahead = step(j, d + 0.12);
    const glance = waiting ? 0.42 * Math.sin((phase - plan.start) * 1.8) * smooth(plan.start - phase) : 0;
    a.x = x;
    a.z = z;
    a.angle = Math.atan2(ahead.z - z, ahead.x - x) + glance;
    a.key = plan.key;
    a.id = phase < 30 ? plan.name : undefined;
    a.paint = plan.paint;
    a.step = !waiting ? Math.floor((d + curb) * (4.45 + plan.offset * 1.8)) & 7
      : plan.paint !== 4 && plan.paint % 3 === 1 && phase < plan.start - 0.8 ? 9 : 8;
  }
}

// A different errand each time the door opens. Any saved walking time
// is spent indoors, so the plan only switches while the shop is empty.
type Shopper = Visit & { step: number; paint: number };
export function shopper(
  time: number, seed: number, reach: number, along: number, pause: number, inside: number,
  out: Shopper = { x: 0, z: 0, moving: false, angle: 0, opening: 0, step: 0, paint: 0 },
) {
  const period = (2 * (reach + 0.65 + Math.abs(along))) / 1.35 + pause + inside;
  const trip = Math.floor(time / period);
  const k = seed + trip * 7919;
  const speed = 1.17 + random(k + 1) * 0.49;
  const distance = along * (0.25 + 0.75 * random(k + 2));
  const linger = 0.8 + random(k + 3) * 3.6;
  const remaining = period - (2 * (reach + 0.65 + Math.abs(distance))) / speed - linger;
  visit(time - trip * period, reach, distance, linger, remaining, speed, out);
  out.step = out.moving
    ? (Math.floor((Math.abs(out.x) + out.z + 1) * 5.6) & 7) + (random(k + 6) < 0.48 ? 11 : 0)
    : random(k + 5) < 0.46
      ? 9
      : 8;
  out.paint = Math.floor(random(k + 4) * 12);
  return out;
}
