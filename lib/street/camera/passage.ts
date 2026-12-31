// The way of the camera from the shot that was on into the next one. Both ends of it move: it
// sets out as fast as it goes already, and at the other end it has the speed of the new shot.
// Where a house or a tree is in between it goes over that, as low as there is room, and where
// nothing will do there is no such way: then the next shot is another one.
import { soft } from './angles';
import { BODY, type Clearance } from './clearance';
import { clamp, look, mix, turn, type Eye } from './stage';

// What it has to know of a place on its way: whether there is room for it, and whether somebody
// drives there so many seconds from now.
export type Room = Pick<Clearance, 'free'> & { driven?(x: number, z: number, y: number, soon: number): boolean };
export type Speed = readonly [x: number, y: number, z: number];
export type Leg = {
  // How many seconds it takes, and how high it goes over what is in between.
  readonly takes: number;
  readonly lift: number;
  // The place alone, `soon` seconds later than that, if whom it goes to goes on as they do.
  ahead(age: number, to: Eye, soon: number): { x: number; z: number; y: number };
  // Where it is after so many of them, on the way to `to` as that is by then.
  at(age: number, to: Eye): Eye;
};
// Whom it comes from or goes to is under it: there it goes up before it goes away, and comes
// down from right above.
export type Ends = { up?: boolean; down?: boolean };

// How fast it goes at the most, by how far it has to; how fast it turns, and how fast whatever
// comes up on the way; how long it takes at the least, and to get rid of the speed that it has.
const PACE = [2.6, 8.5] as const, FAR = 60, SPIN = 0.55, TURNS = 0.62, LEAST = 3.4, BRAKES = 0.17, LONGEST = 21;
// How high it goes over things, in metres, the lowest first, and how much of the time it stays
// over its ends for that.
const LIFTS = [0, 1.5, 3.5, 6, 9, 13, 18, 25, 34] as const, OVER = 1.8, STAYS = [0, 0.24] as const, HIGH = 9;
// While it need not go higher than this it rather goes round things than over them: how far to the
// side, by how far it has to go, and in metres at the most.
const ROUND = 4, BOWS = [0, 1, -1] as const, BOW = 0.2, WIDEST = 7;
// How often it looks whether there is room, in metres, and how near its ends that does not count.
const EVERY = 1.1, LOOKS = [12, 70] as const, ENDS = 0.9;
// How much room there may be where it begins, as the operator has it, and how far off there is all
// of it.
const NARROW = [BODY, 0.45, 0.32, 0.2] as const, GETS_OUT = 5;
// How far ahead of the new shot is what one looks at on the way there.
const GAZE = [5, 45] as const;
// It turns once, and does not swing past where it will look in the end to come back again: by so
// much at the most, in radians, and so much more down for every metre that it goes up on the way.
const PAST = 0.2, NODS = 0.07, STEEPER = 0.045;
// How many seconds it takes at the least to get rid of the speed that it has, and for each metre a
// second of that.
const RID = 3.4, RIDS = 0.5;
// How much of the way it has turned round, and for how many seconds it goes on turning the other
// way if it did.
const TURNED = 0.9, GOES_ON = 1.6;

// How it is on its way between two moments: nothing at the first one, all at the second one.
const within = (u: number, from: number, to: number) => soft((u - from) / (to - from));
// What is left of the speed that it had, as a way: it sets out exactly as fast as it goes, or it
// would have to be thrown into the new way, and is rid of that softly when `v` is 1.
const coasts = (v: number) => v * (1 - v) ** 3 * (1 + 3 * v);
// The softest way from one direction to another for a head that turns already: `spin` is how fast,
// `by` how far it has to go, and `u` how much of the time is gone. `lasts` is how long it takes to
// get rid of the speed that it had: all the way if that leads there, and no longer than it must if not.
export const lasting = (by: number, spin: number, takes: number) => Math.min(takes, Math.max(GOES_ON, spin * by > 0 ? (1.5 * by) / spin : 0));
export function sweeps(by: number, spin: number, u: number, takes: number, lasts = lasting(by, spin, takes)) {
  const v = clamp((u * takes) / lasts);
  return by * soft(u) + spin * lasts * coasts(v);
}
// As it is, but beyond `most` hardly any further.
const bounded = (v: number, most: number) => most * Math.tanh(v / most);
// Between two ways to look, or a little past either of them.
function amid(v: number, a: number, b: number, most: number) {
  const low = Math.min(a, b), high = Math.max(a, b);
  return v > high ? high + bounded(v - high, most) : v < low ? low - bounded(low - v, most) : v;
}

// `spin` is how fast it turns and tilts as it sets out.
export function passage(space: Room, from: Eye, speed: Speed, to: Eye, along: Speed, gaze = 14, { up, down }: Ends = {}, spin: readonly [angle: number, pitch: number] = [0, 0]): Leg | undefined {
  const dx = from.x - to.x, dy = from.height - to.height, dz = from.z - to.z, level = Math.hypot(dx, dz), least = up || down ? OVER : 0;
  const v = [speed[0] - along[0], speed[1] - along[1], speed[2] - along[2]], spins = Math.abs(turn(to.angle - from.angle)) / SPIN;
  for (const more of LIFTS) for (const bow of more < ROUND && level > 5 ? BOWS : [0]) {
    const aside = (bow * Math.min(WIDEST, BOW * level)) / (level || 1), lift = Math.max(more, least), far = Math.hypot(level, Math.abs(dy) + 1.4 * lift), pace = mix(PACE[0], PACE[1], clamp(far / FAR));
    const waits = mix(STAYS[0], STAYS[1], clamp(lift / HIGH)), first = up ? Math.max(waits, 0.24) : waits, last = down ? Math.max(waits, 0.26) : waits;
    // What it spends on going up and down it does not have for the way: it is no faster for that.
    const takes = Math.max(LEAST, (1.875 * Math.max(far, level / (1 - 0.8 * (first + last)))) / pace, 1.9 * spins, Math.hypot(...v) * BRAKES * 1.6);
    if (takes > LONGEST) return;
    const rids = clamp(RIDS * Math.hypot(...v), Math.min(takes, RID), takes);
    // How far it still is from the new shot, and how high over the line there.
    const place = (u: number): [x: number, y: number, z: number] => {
      const side = 16 * aside * (u * (1 - u)) ** 2, left = 1 - within(u, first * 0.8, 1 - last * 0.8), high = 1 - within(u, dy < 0 ? 0 : first * 0.6, dy < 0 ? 1 - last * 0.6 : 1), c = rids * coasts(clamp((u * takes) / rids));
      const bump = lift * within(u, 0, Math.max(0.4, first * 1.6)) * (1 - within(u, Math.min(0.6, 1 - last * 1.6), 1));
      return [dx * left + v[0] * c - dz * side, dy * high + v[1] * c + bump, dz * left + v[2] * c + dx * side];
    };
    if (!roomy(space, place, takes, from, to, along, far)) continue;
    // A shot that comes down by itself while this lasts would have it under the ground: it goes no
    // lower than both ends of its way, but for the speed that it had.
    const above = (y: number, oy: number, u: number) => Math.max(y + oy, Math.min(from.height, y) + Math.min(0, v[1] * rids * coasts(clamp((u * takes) / rids))));
    let swing = 0, was = { age: 0, angle: from.angle }, turns: number | undefined, tilts: number | undefined;
    return {
      takes, lift,
      ahead(age, now, soon) {
        const u = clamp((age + soon) / takes), [ox, oy, oz] = place(u);
        return { x: now.x + along[0] * soon + ox, y: above(now.height + along[1] * soon, oy, u), z: now.z + along[2] * soon + oz };
      },
      at(age, now) {
        const u = clamp(age / takes);
        if (u >= 1) return now;
        const [ox, oy, oz] = place(u), eye = { x: now.x + ox, z: now.z + oz, y: above(now.height, oy, u) };
        // It looks at what the new shot looks at, from where it is just now. Right above that
        // there is no such way to look, only the one that the new shot has.
        const c = Math.cos(now.pitch), at = clamp(gaze, ...GAZE), aim = { x: now.x - at * c * Math.sin(now.angle), z: now.z - at * c * Math.cos(now.angle), y: now.height - at * Math.sin(now.pitch) };
        const seen = look(eye, aim), near = soft((Math.hypot(aim.x - eye.x, aim.z - eye.z) - 3) / 9), turned = clamp(u / TURNED);
        // Round the way it set out, also once the other one is shorter.
        swing += turn(now.angle - from.angle - swing);
        const wants = amid(swing + turn(seen.angle - now.angle) * near, 0, swing, PAST);
        let angle = from.angle + sweeps(wants, spin[0], turned, takes * TURNED, (turns ??= lasting(wants, spin[0], takes * TURNED)));
        const nods = clamp(amid(mix(now.pitch, seen.pitch, near), from.pitch, now.pitch, NODS + STEEPER * lift), -0.5, 1.35) - from.pitch;
        const dt = age - was.age;
        if (dt > 0 && dt < 0.2) angle = was.angle + clamp(angle - was.angle, -TURNS * dt, TURNS * dt);
        was = { age, angle };
        return { ...now, x: eye.x, z: eye.z, height: eye.y, angle, pitch: from.pitch + sweeps(nods, spin[1], turned, takes * TURNED, (tilts ??= lasting(nods, spin[1], takes * TURNED))), tele: mix(from.tele ?? 1, now.tele ?? 1, soft(u)) };
      },
    };
  }
}
// Whether there is room all the way. The other end goes on as it does now. Where it begins and
// ends in a narrow place it gets out and in, but it goes through nothing on the way.
function roomy(space: Room, place: (u: number) => [number, number, number], takes: number, from: Eye, to: Eye, along: Speed, far: number) {
  // Where it is now may be a narrow place, and then it takes a few steps to get out of that.
  const room = NARROW.find((r) => space.free(from.x, from.z, from.height, r)) ?? 0.1, count = Math.round(clamp((1.3 * far) / (room < BODY ? EVERY / 3 : EVERY), LOOKS[0], room < BODY ? 2 * LOOKS[1] : LOOKS[1]));
  for (let i = 1; i < count; i++) {
    const u = i / count, [ox, oy, oz] = place(u), t = u * takes, x = to.x + along[0] * t + ox, y = to.height + along[1] * t + oy, z = to.z + along[2] * t + oz;
    if (space.driven?.(x, z, y, t) && Math.hypot(ox, oy, oz) > ENDS) return false;
    if (space.free(x, z, y)) continue;
    if (room < BODY && Math.hypot(x - from.x, y - from.height, z - from.z) < GETS_OUT && space.free(x, z, y, room)) continue;
    const start = Math.hypot(x - from.x, y - from.height, z - from.z), end = Math.hypot(ox, oy, oz);
    if ((start > ENDS && end > ENDS) || !space.free(x, z, y, 0.1)) return false;
  }
  return true;
}
