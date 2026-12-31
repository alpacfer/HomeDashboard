// A long take. It stays with somebody for up to three quarters of a minute, and holds one angle
// (see ../angles) for most of that. It goes over to another one once, or twice if it lasts, and
// only to one that is not on the other side of them: from beside the car up over the roofs, or
// out of the driver's eyes and back behind the boot. Which angle comes next is chosen on the way,
// from what one can see of them from there, what they are doing and what has not been seen for a
// while. Every take has its own distance and height for each of them, so none looks like the last.
//
// While somebody has something to say it stays exactly as it is. In the end it lets go of them:
// they go in at a door, or on down the road.
import { angleOf, between, crown, goes, into, names, outOf, soft, timeFor, wishOf, type Angle, type AngleName, type Wish } from '../angles';
import { postAt } from '../guard';
import { gaitOf, kindOf, type Focus } from '../focus';
import { ends, roofed } from '../ways';
import { clamp, frame, look, mix, openAbove, part, toward, turn, type Eye, type Rig, type Stage } from '../stage';
import { POSE } from '@/lib/street/who';
import { Crane } from './crane';

// How a take begins, which is also what it is like next to the others.
export type Opening = 'along' | 'aloft' | 'close';
const openings: Record<Opening, { family: Rig['family']; angles: readonly AngleName[] }> = {
  along: { family: 'behind', angles: ['behind', 'beside', 'face', 'window', 'shoes'] },
  aloft: { family: 'above', angles: ['over', 'ahead', 'plan', 'drone', 'gardens', 'round'] },
  close: { family: 'low', angles: ['wheel', 'hub', 'basket', 'bumper', 'eyes', 'shoes', 'window'] },
};
export type Plan = {
  opening: Opening;
  // How long, in seconds.
  length: number;
  // How long an angle has not been seen, in any take, and that it is on now.
  unseen?(angle: AngleName): number;
  seen?(angle: AngleName): void;
  // Where the camera comes from, if that is not where it is now (`Stage.eye`): from there the
  // nearest of the first angles is the best.
  from?(): { x: number; z: number } | undefined;
  // It must not let go of them: the next take goes on with the same one.
  holds?: boolean;
};

type Held = { name: AngleName; angle: Angle; side: 1 | -1; began: number; hold: number; takes: number };
type Choice = { name: AngleName; side: 1 | -1; value: number };

// How fast it may come round after somebody who turns, in radians a second, and in metres a
// second: far out over the gardens it takes its time, and the town below it is built by then.
const TURN = 0.75, SWEEP = 6.5;
// How far they may turn off its line before it comes round at all: nobody walks quite straight.
const SLACK = 0.16;
// How long there may be nothing to see of them before it goes elsewhere, and before it is over.
const HIDDEN = 0.9, LOST = 3;
// Nobody wants to see a car at a red light for longer than this.
const WAITS = 14, CHATS = 9;
// At how many metres a second they go when a change of angle takes twice as long.
const HURRY = 26;
// Where on the way into their eyes it looks whether there is room.
const SLIPS = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1] as const;
// A camera that is fixed to a car sees a hedge or a wall so many seconds before it gets there,
// and is over the roof of the car by then, as quickly as this.
const AHEAD = [0, 0.2, 0.4, 0.7, 1, 1.5, 2] as const, SURE = 1, PASSED = 0.25, DODGES = 0.95, BACK = 0.6, CLEAR = 0.45;
// From there one sees little of them: if it goes on for so many seconds, another angle is better.
const DODGED = 0.7;
// How long it takes to sit down behind their eyes, how long to see somebody off, and how long
// to look at the door behind which they are gone.
const SINKS = 0.8, PARTS = 3.2, SHUT = 2.2;
// No new angle this close to the end, and how long the choice of the next one holds good.
const LAST = 9, STALE = 2;
// How much longer than the angle is good for at the least it holds it, how far round them the next
// one may be, and what it costs to go there.
const HOLDS = 13, MOST = 0.66, ROUND = 1.7, SWINGS = 9;
// What their own eyes may be worth at the most for not having been seen for long: 14 is what any
// other angle gets.
const OWN = 30;
// By how much a take is further off or nearer than the table says, higher or lower, further
// round, and with a longer lens.
const FAR = [0.85, 1.5] as const, UP = [0.75, 1.55] as const, ASIDE = 0.34, LENS = [0.92, 1.25] as const;

export function voyage(focus: Focus, salt: number, { opening, length, unseen = () => 60, seen, from: comes, holds }: Plan): Rig {
  const crane = new Crane(), { angles: first } = openings[opening];
  let heading: number | undefined, now: Held | undefined, before: Held | undefined, count = 0;
  let queue: AngleName[] = [], best: Choice | undefined, judged = 0, swing = 0, waited = 0;
  // Where it stays behind, how much of it has, and when they were gone.
  let last: Eye | undefined, still: Eye | undefined, stays = 0, gone: number | undefined, stands = false, past = 0, vx = 0, vz = 0, fixed = false, arrives = false, dodge = 0, dodged = 0, over = 0;

  const suits = (name: AngleName) => {
    const { who, gaits } = angleOf(name);
    return who.includes(kindOf(focus)) && gaits.includes(gaitOf(focus));
  };
  const open = ({ space }: Stage) => openAbove(space, focus.x, focus.z, focus.up(focus.high), focus.speed * Math.cos(focus.angle), focus.speed * Math.sin(focus.angle));
  // The angle as this take has it.
  const wishFor = (name: AngleName, angle: Angle, u: number, side: 1 | -1): Wish => {
    const wish = wishOf(angle, focus, u, side);
    if (angle.fixed || angle.own) return wish;
    const n = names.indexOf(name) * 5, far = mix(...FAR, part(salt, n + 501)), up = mix(...UP, part(salt, n + 502));
    return { ...wish, far: wish.far * far, up: wish.up > 1 ? wish.up * up : wish.up, round: name === 'plan' ? wish.round : wish.round + side * ASIDE * (2 * part(salt, n + 503) - 1), tele: wish.tele * mix(...LENS, part(salt, n + 504)) };
  };
  const along = (held: Held, age: number) => (age - held.began) / (held.takes + held.hold + 3);
  // How much of the way from them to where the camera would be is free.
  const sight = ({ space }: Stage, wish: Wish, ahead: number) => {
    const at = focus.place(ahead, 0, heading), way = heading! + wish.round, eye = { x: at.x - wish.far * Math.cos(way) - wish.off * Math.sin(heading!), z: at.z - wish.far * Math.sin(way) + wish.off * Math.cos(heading!), y: focus.up(wish.up) }, y = focus.up(0.8 * focus.high);
    return roofed({ ...at, y }, eye) ? 0 : space.reach(at.x, at.z, y, eye.x, eye.z, eye.y);
  };
  // How far a place is from where the camera would be.
  const away = ({ far, round }: Wish, { x, z }: { x: number; z: number }) => {
    const there = focus.place(-far, 0, heading! + round);
    return Math.hypot(there.x - x, there.z - z);
  };
  // Where it gets out of the way: in line with them and just over them, still looking at them.
  const above = (wish: Wish): Wish => ({ ...wish, off: 0, far: Math.max(wish.far, focus.length / 2 + 2.2), up: focus.high + 1.4, ahead: 0, over: 0.6 * focus.high, tele: 1 });
  // Whether something is in the way of a camera that is fixed to them.
  const meets = ({ space, actors }: Stage, { round, far, off, up }: Wish) => AHEAD.findLast((s) => {
    const x = focus.x + focus.speed * s * Math.cos(focus.angle), z = focus.z + focus.speed * s * Math.sin(focus.angle), way = heading! + round;
    const ex = x - far * Math.cos(way) - off * Math.sin(heading!), ez = z - far * Math.sin(way) + off * Math.cos(heading!), y = focus.up(up);
    return !space.free(ex, ez, y, CLEAR) || !!postAt(actors, ex, ez, y, 2 * CLEAR);
  });
  // Whether there is room all the way into their eyes or out of them, while they go on.
  const slips = ({ space, actors }: Stage, from: Wish, to: Wish, own: boolean) => {
    const over = crown(focus, 0), takes = timeFor(own ? from : over, own ? over : to) * (1 + focus.speed / HURRY);
    return SLIPS.every((u) => {
      const { round, far, off, up } = own ? into(from, over, u) : outOf(over, to, u), t = u * takes + (own ? 0 : SINKS), way = heading! + round;
      const x = focus.x + focus.speed * t * Math.cos(focus.angle), z = focus.z + focus.speed * t * Math.sin(focus.angle);
      const ex = x - far * Math.cos(way) - off * Math.sin(heading!), ez = z - far * Math.sin(way) + off * Math.cos(heading!), y = focus.up(up);
      return space.free(ex, ez, y, 0.6) && !postAt(actors, ex, ez, y, 0.9);
    });
  };
  // Is it any good from there, over one of their shoulders or the other?
  const judge = (stage: Stage, name: AngleName) => {
    const angle = angleOf(name);
    if ((angle.own && !open(stage)) || (name === 'shoes' && stage.eager)) return void count++;
    const from = now && wishFor(now.name, now.angle, 1, now.side), start = now ? undefined : (comes?.() ?? stage.eye);
    count++;
    for (const side of [1, -1] as const) {
      const wish = wishFor(name, angle, 0.3, side), swings = from ? Math.abs(turn(wish.round - from.round)) : 0;
      if (now && (swings > ROUND || !goes(now.angle, from!, angle, wish) || ((angle.own || now.angle.own) && !slips(stage, from!, wish, !!angle.own)))) continue;
      const soon = Math.min(14, focus.speed * 1.3);
      const free = angle.own ? 1 : angle.fixed && meets(stage, wish) !== undefined ? 0 : Math.min(sight(stage, wish, 0), 0.25 + 0.75 * sight(stage, wish, soon));
      const news = Math.min(angle.own ? OWN : 14, unseen(name) / 9), other = !now || angle.family !== now.angle.family ? 5 : 0, lift = from && Math.abs(from.up - wish.up) > 4 ? 3 : 0;
      const value = angle.worth + news + other + lift + 10 * part(salt, count * 2 + (side > 0 ? 1 : 0)) - 40 * (1 - free) - (from ? timeFor(from, wish) + SWINGS * swings : 0) - (start ? away(wish, start) / 2 : 0);
      if (!best || value > best.value) best = { name, side, value };
    }
  };
  const go = (age: number, { name, side }: Choice) => {
    const angle = angleOf(name), from = now;
    before = now;
    const [least, more] = angle.holds;
    now = { name, angle, side, began: age, hold: Math.min(least + HOLDS + more * part(salt, 400 + count), MOST * length), takes: 0 };
    if (from) {
      const a = wishFor(from.name, from.angle, 1, from.side), b = wishFor(name, angle, 0, side);
      swing = turn(b.round - a.round);
      now.takes = angle.own ? timeFor(a, crown(focus, 0)) + SINKS : from.angle.own ? SINKS + timeFor(crown(focus, 0), b) : timeFor(a, b);
      // Its own way comes on top of theirs, so with a car it takes longer than with a walker.
      now.takes *= 1 + focus.speed / HURRY;
    }
    best = undefined;
    queue = [];
    seen?.(name);
  };
  // What is asked of the crane just now, how close to them it is fixed, and whether it has
  // their eyes.
  const ask = (age: number): { wish: Wish; close: number; own: boolean; seated: boolean; rate: number } => {
    const { name, angle, side, began, takes } = now!, wish = wishFor(name, angle, along(now!, age), side), close = (a: Angle) => Number(!!a.fixed), t = age - began;
    if (!before || t >= takes) {
      before = undefined;
      return { wish, close: close(angle), own: !!angle.own, seated: !!angle.own, rate: angle.rate };
    }
    const from = wishFor(before.name, before.angle, along(before, age), before.side), u = t / takes, rate = mix(before.angle.rate, angle.rate, u);
    if (angle.own) {
      const over = crown(focus, 0), sinks = (t - (takes - SINKS)) / SINKS;
      if (sinks > 0) return { wish: between(over, wish, sinks), close: 1, own: true, seated: sinks > 0.86, rate: angle.rate };
      return { wish: into(from, over, t / (takes - SINKS)), close: soft(t / (takes - SINKS)), own: false, seated: false, rate };
    }
    if (before.angle.own) {
      const over = crown(focus, 0), rises = t / SINKS;
      if (rises < 1) return { wish: between(from, over, rises), close: 1, own: true, seated: rises < 0.14, rate: before.angle.rate };
      return { wish: outOf(over, wish, (t - SINKS) / (takes - SINKS)), close: 1 - soft((t - SINKS) / (takes - SINKS)), own: false, seated: false, rate };
    }
    swing += turn(wish.round - from.round - swing);
    return { wish: between(from, wish, u, swing), close: mix(close(before.angle), close(angle), soft(u)), own: false, seated: false, rate };
  };
  // They are gone, in at a door or off the map. It drifts to a halt and looks after them.
  const farewell = ({ space }: Stage, age: number, dt: number) => {
    // From over their heads, or with a roof in between, there is nothing to look after.
    if (gone === undefined) {
      gone = age;
      stands = stays > 0.5 && !!last && Math.hypot(last.x - focus.x, last.z - focus.z) > 1.6 && space.reach(last.x, last.z, last.height, focus.x, focus.z, focus.up(0.8 * focus.high)) > 0.8;
    }
    if (!last || age - gone > (stands ? SHUT : 0.8)) return;
    const slow = Math.exp(-2.2 * dt);
    vx *= slow;
    vz *= slow;
    last = { ...last, x: last.x + vx * dt, z: last.z + vz * dt };
    return frame(last);
  };

  return {
    name: opening, length, patient: true,
    get family() {
      return now?.angle.family ?? openings[opening].family;
    },
    get subject() {
      return focus.subject;
    },
    blind: () => crane.hidden > 0,
    held: () => fixed,
    // Down by their shoes one does not see who speaks.
    steady: () => arrives && gone === undefined && stays < 0.1 && now?.name !== 'shoes',
    view: () => (stays > 0.5 ? 'letting go' : (now?.name ?? '')),
    at(stage, age, dt) {
      if (gone !== undefined || !focus.follow(stage)) return farewell(stage, age, dt);
      const kind = kindOf(focus), gait = gaitOf(focus);
      if (heading === undefined) {
        heading = focus.angle;
        for (const name of first) if (suits(name)) judge(stage, name);
        // Nobody of that kind is filmed like this: from anywhere, then.
        if (!best) for (const name of names) if (suits(name) && !angleOf(name).own) judge(stage, name);
        if (!best || best.value < -14) return;
        go(age, best);
      }
      const { wish, close, own, seated, rate } = ask(age);
      fixed = close > 0.6;
      // Somebody who turns round on the spot does not swing the camera round with them.
      const quick = own ? 1 : clamp(focus.speed / (kind === 'foot' ? 0.9 : 2), 0.12, 1), most = Math.min(TURN, SWEEP / Math.max(1, Math.abs(wish.far))) * dt;
      const off = turn(focus.angle - heading), bends = fixed || own ? off : Math.sign(off) * Math.max(0, Math.abs(off) - SLACK);
      heading += clamp(bends * toward(rate * quick, dt), -most, most);

      // Whoever stands and talks is not waiting for anything.
      const { step = 0 } = focus.subject.actor, talks = kind === 'foot' && step >= POSE.listen && step <= POSE.wave;
      waited = gait === 'still' ? Math.min(waited + dt, talks ? CHATS : Infinity) : 0;
      const t = age - now!.began, arrived = t > now!.takes, left = length - age;
      arrives = arrived;
      if (arrived && left > LAST && !stage.talking) {
        // One look at one angle in each frame, so that none of them is late.
        // What was free a while ago may not be now.
        if (best && !queue.length && age - judged > STALE) best = undefined;
        if (!best && !queue.length) queue = names.filter((name) => name !== now!.name && suits(name)).sort((a, b) => part(salt, count + a.length) - part(salt, count + b.length));
        const name = queue.pop();
        if (name) {
          judge(stage, name);
          judged = age;
        }
        const fits = now!.angle.who.includes(kind) && !(now!.name === 'shoes' && stage.eager) && !(now!.angle.own && (waited > 2.5 || !open(stage)));
        const done = t - now!.takes > now!.hold || ((crane.hidden > HIDDEN || dodged > DODGED) && t - now!.takes > 1.5) || !fits;
        if (done && !queue.length && best) {
          if (best.value > -20) go(age, best);
          else best = undefined;
        }
      }
      // Too late for another angle, it is over at once.
      if (crane.hidden > (left > LAST || stage.talking ? LOST : HIDDEN) || (waited > WAITS && !stage.talking)) return;

      // Something is in the way of where it is fixed.
      const meeting = fixed && !own ? meets(stage, wish) : undefined, met = meeting !== undefined || age < over;
      // It stays up until it is past that, and does not come down on the end of a hedge.
      if (meeting !== undefined) over = Math.max(over, age + Math.min(meeting, SURE) + PASSED);
      dodge += clamp((met ? 1 : 0) - dodge, -BACK * dt, DODGES * dt);
      dodged = dodge > 0.5 ? dodged + dt : 0;
      let eye = crane.place(stage, dt, focus, heading, dodge > 0 ? between(wish, above(wish), dodge) : wish, close);
      // In at a door, off down the road at the end: it stays where it is and looks after them.
      const { subject } = focus, behind = Math.abs(wish.round) < 1.7 || wish.up > 6;
      // Nor does it go with them off the end of the world.
      past = past || ends(focus) ? past + dt : 0;
      if (past > PARTS) return;
      const parts = !own && (past > 0 || subject.leaves || (!holds && left < PARTS && gait === 'going' && behind && !before && part(salt, 7) < 0.6));
      // There is no looking after them from inside a wall.
      if (parts && !still && last && crane.hidden < 0.25) still = last;
      if (still) {
        stays += ((parts ? 1 : 0) - stays) * toward(parts ? 1.6 : 0.8, dt);
        const at = { x: mix(eye.x, still.x, stays), z: mix(eye.z, still.z, stays), y: mix(eye.height, still.height, stays) }, k = soft(stays);
        const after = look(at, { ...focus.place(0.3, 0), y: focus.up(0.6 * focus.high) }, eye.tele), swing = turn(eye.angle + turn(after.angle - eye.angle) * k - last!.angle), tilt = mix(eye.pitch, after.pitch, k) - last!.pitch;
        // It goes on with them, and looks where it would without having stayed.
        if (!parts && stays < 0.02 && Math.abs(swing) < 2 * dt && Math.abs(tilt) < 2 * dt) {
          still = undefined;
          stays = 0;
        } else eye = { ...after, angle: last!.angle + clamp(swing, -0.8 * dt, 0.8 * dt), pitch: last!.pitch + clamp(tilt, -0.6 * dt, 0.6 * dt) };
      }
      if (last && dt) [vx, vz] = [(eye.x - last.x) / dt, (eye.z - last.z) / dt];
      last = eye;
      if (own) return frame(eye, { hide: subject.actor, overlay: seated ? (kind === 'car' ? 'wheel' : kind === 'bike' ? 'bars' : undefined) : undefined });
      return frame(eye);
    },
  };
}
