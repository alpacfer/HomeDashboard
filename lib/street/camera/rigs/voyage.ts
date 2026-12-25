// A long take. It stays with somebody for up to three quarters of a minute, and goes from one
// angle to another (see ../angles) without a cut: from beside the car up over the roofs and
// down in front of it, or out of the driver's eyes and back behind the boot. Which angle comes
// next is chosen on the way, from what one can see of them from there, what they are doing and
// what has not been seen for a while.
//
// It may also turn to somebody else who comes by, and it lets go of them in the end: they go
// in at a door, or on down the road.
import { angleOf, between, crown, goes, into, names, outOf, soft, timeFor, wishOf, type Angle, type AngleName, type Wish } from '../angles';
import { gaitOf, kindOf, type Focus } from '../focus';
import { ends, roofed } from '../ways';
import { clamp, frame, look, mix, part, toward, turn, type Eye, type Rig, type Stage, type Subject } from '../stage';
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
  // Somebody near, whom it may turn to.
  other?(stage: Stage, focus: Focus): Subject | undefined;
  // Where the camera comes from, if it does not begin with a cut: from there the nearest of the
  // first angles is the best.
  from?(): { x: number; z: number } | undefined;
  // It must not let go of them: the next take goes on with the same one.
  holds?: boolean;
};

type Held = { name: AngleName; angle: Angle; side: 1 | -1; began: number; hold: number; takes: number };
type Choice = { name: AngleName; side: 1 | -1; value: number };

// How fast it may come round after somebody who turns, in radians a second, and in metres a
// second: far out over the gardens it takes its time, and the town below it is built by then.
const TURN = 1.2, SWEEP = 6.5;
// How long there may be nothing to see of them before it goes elsewhere, and before it is over.
const HIDDEN = 0.9, LOST = 3;
// Nobody wants to see a car at a red light for longer than this.
const WAITS = 14, CHATS = 9;
// At how many metres a second they go when a change of angle takes twice as long.
const HURRY = 26;
// How long it takes to sit down behind their eyes, how long to see somebody off, and how long
// to look at the door behind which they are gone.
const SINKS = 0.8, PARTS = 3.2, SHUT = 2.2;
// No new angle this close to the end, and how long the choice of the next one holds good.
const LAST = 5, STALE = 2;

export function voyage(focus: Focus, salt: number, { opening, length, unseen = () => 60, seen, other, from: comes, holds }: Plan): Rig {
  const crane = new Crane(), { angles: first } = openings[opening];
  let heading: number | undefined, now: Held | undefined, before: Held | undefined, count = 0;
  let queue: AngleName[] = [], best: Choice | undefined, judged = 0, swing = 0, waited = 0, turned = false;
  // Where it stays behind, how much of it has, and when they were gone.
  let last: Eye | undefined, still: Eye | undefined, stays = 0, gone: number | undefined, stands = false, over = 0, vx = 0, vz = 0;

  const suits = (name: AngleName) => {
    const { who, gaits } = angleOf(name);
    return who.includes(kindOf(focus)) && gaits.includes(gaitOf(focus));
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
  // Is it any good from there, over one of their shoulders or the other?
  const judge = (stage: Stage, name: AngleName) => {
    const angle = angleOf(name), from = now && wishOf(now.angle, focus, 1, now.side), start = now ? undefined : comes?.();
    count++;
    for (const side of [1, -1] as const) {
      const wish = wishOf(angle, focus, 0.3, side);
      if (now && !goes(now.angle, from!, angle, wish)) continue;
      const soon = Math.min(14, focus.speed * 1.3);
      const free = angle.own ? 1 : Math.min(sight(stage, wish, 0), 0.25 + 0.75 * sight(stage, wish, soon));
      const news = Math.min(14, unseen(name) / 9), other = !now || angle.family !== now.angle.family ? 5 : 0, lift = from && Math.abs(from.up - wish.up) > 4 ? 3 : 0;
      const value = angle.worth + news + other + lift + 10 * part(salt, count * 2 + (side > 0 ? 1 : 0)) - 40 * (1 - free) - (from ? timeFor(from, wish) : 0) - (start ? away(wish, start) / 2 : 0);
      if (!best || value > best.value) best = { name, side, value };
    }
  };
  const go = (age: number, { name, side }: Choice) => {
    const angle = angleOf(name), from = now;
    before = now;
    const [least, more] = angle.holds;
    now = { name, angle, side, began: age, hold: least + more * part(salt, 400 + count), takes: 0 };
    if (from) {
      const a = wishOf(from.angle, focus, 1, from.side), b = wishOf(angle, focus, 0, side);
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
    const { angle, side, began, takes } = now!, wish = wishOf(angle, focus, along(now!, age), side), close = (a: Angle) => Number(!!a.fixed), t = age - began;
    if (!before || t >= takes) {
      before = undefined;
      return { wish, close: close(angle), own: !!angle.own, seated: !!angle.own, rate: angle.rate };
    }
    const from = wishOf(before.angle, focus, along(before, age), before.side), u = t / takes, rate = mix(before.angle.rate, angle.rate, u);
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
      // Somebody who turns round on the spot does not swing the camera round with them.
      const quick = own ? 1 : clamp(focus.speed / (kind === 'foot' ? 0.9 : 2), 0.12, 1), most = Math.min(TURN, SWEEP / Math.max(1, Math.abs(wish.far))) * dt;
      heading += clamp(turn(focus.angle - heading) * toward(rate * quick, dt), -most, most);

      // Whoever stands and talks is not waiting for anything.
      const { step = 0 } = focus.subject.actor, talks = kind === 'foot' && step >= POSE.listen && step <= POSE.wave;
      waited = gait === 'still' ? Math.min(waited + dt, talks ? CHATS : Infinity) : 0;
      const t = age - now!.began, arrived = t > now!.takes, left = length - age;
      if (arrived && left > LAST) {
        // One look at one angle in each frame, so that none of them is late.
        // What was free a while ago may not be now.
        if (best && !queue.length && age - judged > STALE) best = undefined;
        if (!best && !queue.length) queue = names.filter((name) => name !== now!.name && suits(name)).sort((a, b) => part(salt, count + a.length) - part(salt, count + b.length));
        const name = queue.pop();
        if (name) {
          judge(stage, name);
          judged = age;
        }
        const fits = now!.angle.who.includes(kind) && !(now!.angle.own && waited > 2.5);
        const done = t - now!.takes > now!.hold || (crane.hidden > HIDDEN && t - now!.takes > 0.6) || !fits;
        if (done && !queue.length && best) {
          const to = !turned && !own && other && age > 9 ? other(stage, focus) : undefined;
          if (to) {
            turned = true;
            focus.change(to, stage.t, 3.4, true);
          } else if (best.value > -20) go(age, best);
          else best = undefined;
        }
      }
      // Too late for another angle, it is over at once.
      if (crane.hidden > (left > LAST ? LOST : HIDDEN) || waited > WAITS) return;

      let eye = crane.place(stage, dt, focus, heading, wish, close);
      // In at a door, off down the road at the end: it stays where it is and looks after them.
      const { subject } = focus, behind = Math.abs(wish.round) < 1.7 || wish.up > 6;
      // Nor does it go with them off the end of the world.
      over = over || ends(focus) ? over + dt : 0;
      if (over > PARTS) return;
      const parts = !own && (over > 0 || subject.leaves || (!holds && left < PARTS && gait === 'going' && behind && !before && part(salt, 7) < 0.6));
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
        } else eye = { ...after, angle: last!.angle + clamp(swing, -1.4 * dt, 1.4 * dt), pitch: last!.pitch + clamp(tilt, -dt, dt) };
      }
      if (last && dt) [vx, vz] = [(eye.x - last.x) / dt, (eye.z - last.z) / dt];
      last = eye;
      if (own) return frame(eye, { hide: subject.actor, overlay: seated ? (kind === 'car' ? 'wheel' : kind === 'bike' ? 'bars' : undefined) : undefined });
      return frame(eye);
    },
  };
}
