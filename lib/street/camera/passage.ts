// The way of the camera from the shot that was on into the next one. Both ends of it move: it
// sets out as fast as it goes already, and at the other end it has the speed of the new shot.
// Where a house or a tree is in between it goes over that, as low as there is room, and where
// nothing will do there is no such way: then the next shot is another one.
import { soft } from './angles';
import { BODY, type Clearance } from './clearance';
import { clamp, look, mix, turn, type Eye } from './stage';

export type Speed = readonly [x: number, y: number, z: number];
export type Leg = {
  // How many seconds it takes, and how high it goes over what is in between.
  readonly takes: number;
  readonly lift: number;
  // Where it is after so many of them, on the way to `to` as that is by then.
  at(age: number, to: Eye): Eye;
};
// Whom it comes from or goes to is under it: there it goes up before it goes away, and comes
// down from right above.
export type Ends = { up?: boolean; down?: boolean };

// How fast it goes at the most, by how far it has to; how fast it turns, and how fast whatever
// comes up on the way; how long it takes at the least, and to get rid of the speed that it has.
const PACE = [2.6, 8.5] as const, FAR = 60, SPIN = 0.55, TURNS = 0.62, LEAST = 3.4, BRAKES = 0.17, LONGEST = 19;
// How high it goes over things, in metres, the lowest first, and how much of the time it stays
// over its ends for that.
const LIFTS = [0, 1.5, 3.5, 6, 9, 13, 18, 25, 34] as const, OVER = 1.8, STAYS = [0, 0.24] as const, HIGH = 9;
// How often it looks whether there is room, in metres, and how near its ends that does not count.
const EVERY = 1.1, LOOKS = [12, 70] as const, ENDS = 0.9;
// How much room there may be where it begins, and how far off there is all of it.
const NARROW = [BODY, 0.45, 0.3, 0.15] as const, GETS_OUT = 5;
// How far ahead of the new shot is what one looks at on the way there.
const GAZE = [5, 45] as const;

// How it is on its way between two moments: nothing at the first one, all at the second one.
const within = (u: number, from: number, to: number) => soft((u - from) / (to - from));
// What is left of the speed that it had, as a way: it goes on like that at first, and then does
// not come back at once.
const coasts = (u: number) => u * (1 - u) ** 3;

export function passage(space: Clearance, from: Eye, speed: Speed, to: Eye, along: Speed, gaze = 14, { up, down }: Ends = {}): Leg | undefined {
  const dx = from.x - to.x, dy = from.height - to.height, dz = from.z - to.z, level = Math.hypot(dx, dz), least = up || down ? OVER : 0;
  const v = [speed[0] - along[0], speed[1] - along[1], speed[2] - along[2]], spins = Math.abs(turn(to.angle - from.angle)) / SPIN;
  for (const more of LIFTS) {
    const lift = Math.max(more, least), far = Math.hypot(level, Math.abs(dy) + 1.4 * lift), pace = mix(PACE[0], PACE[1], clamp(far / FAR));
    const takes = Math.max(LEAST, (1.875 * far) / pace, 1.9 * spins, Math.hypot(...v) * BRAKES * 1.6);
    if (takes > LONGEST) break;
    const waits = mix(STAYS[0], STAYS[1], clamp(lift / HIGH)), first = up ? Math.max(waits, 0.24) : waits, last = down ? Math.max(waits, 0.26) : waits, k = coastsFor(takes);
    // How far it still is from the new shot, and how high over the line there.
    const place = (u: number): [x: number, y: number, z: number] => {
      const left = 1 - within(u, first * 0.8, 1 - last * 0.8), high = 1 - within(u, dy < 0 ? 0 : first * 0.6, dy < 0 ? 1 - last * 0.6 : 1), c = coasts(u) * takes * k;
      const bump = lift * within(u, 0, Math.max(0.4, first * 1.6)) * (1 - within(u, Math.min(0.6, 1 - last * 1.6), 1));
      return [dx * left + v[0] * c, dy * high + v[1] * c + bump, dz * left + v[2] * c];
    };
    if (!roomy(space, place, takes, from, to, along, far)) continue;
    let swing = 0, was = { age: 0, angle: from.angle };
    return {
      takes, lift,
      at(age, now) {
        const u = clamp(age / takes);
        if (u >= 1) return now;
        const [ox, oy, oz] = place(u), eye = { x: now.x + ox, z: now.z + oz, y: now.height + oy };
        // It looks at what the new shot looks at, from where it is just now. Right above that
        // there is no such way to look, only the one that the new shot has.
        const c = Math.cos(now.pitch), at = clamp(gaze, ...GAZE), aim = { x: now.x - at * c * Math.sin(now.angle), z: now.z - at * c * Math.cos(now.angle), y: now.height - at * Math.sin(now.pitch) };
        const seen = look(eye, aim), near = soft((Math.hypot(aim.x - eye.x, aim.z - eye.z) - 1.5) / 6), wants = now.angle + turn(seen.angle - now.angle) * near, turned = soft(u / 0.86);
        // Round the way it set out, also once the other one is shorter.
        swing += turn(wants - from.angle - swing);
        let angle = from.angle + swing * turned;
        const dt = age - was.age;
        if (dt > 0 && dt < 0.2) angle = was.angle + clamp(angle - was.angle, -TURNS * dt, TURNS * dt);
        was = { age, angle };
        return { ...now, x: eye.x, z: eye.z, height: eye.y, angle, pitch: mix(from.pitch, clamp(mix(now.pitch, seen.pitch, near), -0.5, 1.35), turned), tele: mix(from.tele ?? 1, now.tele ?? 1, soft(u)) };
      },
    };
  }
}
// The speed it has is gone by the end, and it is not carried far off by it.
const coastsFor = (takes: number) => Math.min(1, 5 / takes);

// Whether there is room all the way. The other end goes on as it does now. Where it begins and
// ends in a narrow place it gets out and in, but it goes through nothing on the way.
function roomy(space: Clearance, place: (u: number) => [number, number, number], takes: number, from: Eye, to: Eye, along: Speed, far: number) {
  const count = Math.round(clamp((1.3 * far) / EVERY, ...LOOKS));
  // Where it is now may be a narrow place, and then it takes a few steps to get out of that.
  const room = NARROW.find((r) => space.free(from.x, from.z, from.height, r)) ?? 0.1;
  for (let i = 1; i < count; i++) {
    const u = i / count, [ox, oy, oz] = place(u), t = u * takes, x = to.x + along[0] * t + ox, y = to.height + along[1] * t + oy, z = to.z + along[2] * t + oz;
    if (space.free(x, z, y)) continue;
    if (room < BODY && Math.hypot(x - from.x, y - from.height, z - from.z) < GETS_OUT && space.free(x, z, y, room)) continue;
    const start = Math.hypot(x - from.x, y - from.height, z - from.z), end = Math.hypot(ox, oy, oz);
    if ((start > ENDS && end > ENDS) || !space.free(x, z, y, 0.1)) return false;
  }
  return true;
}
