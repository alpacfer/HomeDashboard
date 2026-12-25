// On the wing: with a gull over the roofs, low through the motorway and under the bridges,
// and down with a snowflake.
import { gullOf } from '@/lib/street/model';
import { land } from '@/lib/street/land';
import { CUT, EAST, NORTH, SKEW } from '@/lib/street/traffic';
import { hash } from '../framing';
import type { Clearance } from '../clearance';
import { clamp, ease, either, frame, mix, part, toward, turn, type Place, type Rig, type Stage } from '../stage';

// Where a gull has reason to go: the lake, the roofs, the square and what is round it.
const haunts = [
  [-112, -58], [-60, -52], [-28, -84], [-26, -30], [0, 0], [-34, 22], [-12, 60], [-14, 96], [19, 58], [19, -52], [19, -98],
  [40, 24], [66, 58], [98, 44], [62, -28], [74, -88], [40, -104], [104, -6],
] as const;

// A way through the air from place to place, smooth and above all roofs, by how far
// one has come along it.
function airway(space: Clearance, marks: Place[], margin: number) {
  const points: Place[] = [];
  for (let i = 0; i < marks.length - 1; i++) {
    const [a, b, c, d] = [marks[Math.max(0, i - 1)], marks[i], marks[i + 1], marks[Math.min(marks.length - 1, i + 2)]];
    for (let j = i ? 1 : 0; j <= 20; j++) {
      const t = j / 20, through = (p: number, q: number, r: number, s: number) =>
        q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
      points.push({ x: through(a.x, b.x, c.x, d.x), z: through(a.z, b.z, c.z, d.z), y: mix(b.y, c.y, ease(t)) });
    }
  }
  const roofs = points.map(({ x, z }) => space.roof(x, z, 5) + margin);
  const steps = points.map((p, i) => (i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0));
  const heights = points.map(({ y }, i) => Math.max(y, roofs[i]));
  // A gull climbs one metre in three, so it begins before the wall.
  for (let i = 1; i < heights.length; i++) heights[i] = Math.max(heights[i], heights[i - 1] - steps[i] * 0.34);
  for (let i = heights.length - 2; i >= 0; i--) heights[i] = Math.max(heights[i], heights[i + 1] - steps[i + 1] * 0.34);
  for (let round = 0; round < 6; round++)
    for (let i = 1; i < heights.length - 1; i++)
      heights[i] = Math.max(roofs[i], (heights[i - 1] + 2 * heights[i] + heights[i + 1]) / 4);
  const all = steps.reduce((sum, step) => sum + step, 0);
  let near = 1, before = 0;
  const at = (distance: number): Place => {
    const d = clamp(distance, 0, all);
    if (d < before) [near, before] = [1, 0];
    while (near < points.length - 1 && before + steps[near] < d) before += steps[near++];
    const u = steps[near] ? (d - before) / steps[near] : 0, a = points[near - 1], b = points[near];
    return { x: mix(a.x, b.x, u), z: mix(a.z, b.z, u), y: mix(heights[near - 1], heights[near], u) };
  };
  return { all, at };
}
type Airway = ReturnType<typeof airway>;

// Flies along it: where the nose points comes after where the way goes.
function pilot(way: Airway, dip: number) {
  let angle = NaN, pitch = dip;
  return (gone: number, dt: number) => {
    const here = way.at(gone), there = way.at(gone + 11), level = Math.hypot(there.x - here.x, there.z - here.z);
    if (level > 1) {
      const to = Math.atan2(here.x - there.x, here.z - there.z);
      angle = Number.isNaN(angle) ? to : angle + turn(to - angle) * toward(2.2, dt);
      pitch += (dip + 0.75 * Math.atan2(here.y - there.y, level) - pitch) * toward(1.8, dt);
    }
    return { x: here.x, z: here.z, height: here.y, angle, pitch };
  };
}

// How far ahead of the camera the gull is, and how far below the middle of the picture, as
// an angle, so that it is clear of what is written there. Some of them have another one
// with them, further on and to one side.
const LEAD = 2.3, BELOW = 0.075, OTHER = { ahead: 8.5, aside: 2.6 };

// One gull and how it flies: its nose where the way goes, leaning into the bends and
// looking about.
function flier(way: Airway, salt: number, pace: number) {
  const steer = pilot(way, 0), draw = gullOf(), first = 9 * part(salt, 11);
  let before: number | undefined, bank = 0;
  // `seconds` is when, and `at` puts it somewhere else than on the way.
  return (gone: number, seconds: number, dt: number, at: (here: { x: number; z: number; height: number }, angle: number) => { x: number; z: number; height: number }) => {
    const { angle: nose, pitch, ...here } = steer(gone, dt), angle = -Math.PI / 2 - nose, time = seconds + first;
    const spin = before === undefined || !dt ? 0 : turn(angle - before) / dt, beat = flapping(time);
    before = angle;
    bank += (clamp(-Math.atan((spin * pace) / 9.8), -0.85, 0.85) - bank) * toward(3.5, dt);
    const place = at(here, angle);
    // Every stroke down lifts it.
    return draw({ ...place, height: place.height - 0.045 * beat, angle, slope: -0.7 * pitch, bank, beat, after: flapping(time - 0.1), gaze: 0.75 * Math.sin(time * 0.9) ** 3 });
  };
}

// Just behind a gull, on its way over the roofs. `to` is where something goes on that is
// worth the way.
export function gull(space: Clearance, salt: number, to?: { x: number; z: number }): Rig {
  const marks: Place[] = [], used = new Set<number>();
  let at = to ?? { x: haunts[hash(salt) % haunts.length][0], z: haunts[hash(salt) % haunts.length][1] }, back: number | undefined;
  // The end comes first, and the way there is found from it, without a sharp corner.
  const heights = [8, 19, 10, 24, 15].map((h) => h + 5 * part(salt, h));
  for (const high of heights) {
    marks.unshift({ ...at, y: land(at.x, at.z) + high });
    let best = -1, most = -Infinity;
    for (const [i, [x, z]] of haunts.entries()) {
      const far = Math.hypot(x - at.x, z - at.z), way = Math.atan2(z - at.z, x - at.x);
      if (used.has(i) || far < 34 || far > 105) continue;
      const bend = back === undefined ? 0 : Math.abs(turn(way - back));
      const score = part(salt, 40 + i + marks.length * 31) - bend * 1.1;
      if (score > most) [most, best] = [score, i];
    }
    if (best < 0) break;
    used.add(best);
    back = Math.atan2(haunts[best][1] - at.z, haunts[best][0] - at.x);
    at = { x: haunts[best][0], z: haunts[best][1] };
  }
  // Nowhere to come from, so far out: then it does not fly at all.
  if (marks.length < 2) return { name: 'gull', family: 'flight', length: 0, at: () => undefined };
  const way = airway(space, marks, 4), fly = pilot(way, 0.32), pace = 16 + 4 * part(salt, 7);
  const length = Math.min(17, way.all / pace - 0.6), start = way.all - length * pace;
  const one = flier(way, salt, pace), other = part(salt, 12) < 0.6 ? flier(way, salt + 1, pace) : undefined, hand = either(salt, 5);
  return {
    name: 'gull', family: 'flight', length,
    at({ t, moment = t, ahead }: Stage, age, dt) {
      const gone = start + age * pace, eye = fly(gone, dt), now = moment + ahead;
      // It drifts about ahead of the camera, but never out of the picture.
      const far = LEAD + 0.22 * Math.sin(age * 0.47), aside = 0.36 * Math.sin(age * 0.6 + salt), c = Math.cos(eye.angle), s = Math.sin(eye.angle);
      const cast = [one(gone + LEAD, now, dt, () => ({
        x: eye.x - far * s + aside * c, z: eye.z - far * c - aside * s, height: eye.height - far * Math.tan(eye.pitch + BELOW + 0.02 * Math.sin(age * 0.8)),
      }))];
      if (other) cast.push(other(gone + OTHER.ahead, now, dt, (here, angle) => {
        const out = hand * (OTHER.aside + 0.5 * Math.sin(age * 0.41));
        return { x: here.x - out * Math.sin(angle), z: here.z + out * Math.cos(angle), height: here.height - 0.9 + 0.4 * Math.sin(age * 0.7) };
      }));
      return frame(eye, { cast });
    },
  };
}
// The wings go up and down a few times, and are then held out for a while. From -1, down,
// to 1.
export function flapping(seconds: number) {
  const round = seconds % 4.6;
  return round < 1.7 ? Math.sin((round / 1.7) * Math.PI) * Math.sin(round * 14.8) : 0;
}

// Down into the cut, under both bridges between the lanes, and up again.
export function lowpass(salt: number): Rig {
  const dir = either(salt), shoulder = CUT.middle + either(salt, 2) * 1.55, from = -152, to = 82, pace = 23;
  const length = (to - from) / pace;
  let angle = dir > 0 ? Math.PI : 0, pitch = 0.3, last: Place | undefined;
  // How deep, by the way south: down before the north bridge, and up after the south one.
  const south = CUT.middle * SKEW;
  const deep = (z: number) => {
    const under = CUT.floor + 2.75, high = 17;
    if (z < NORTH - 14) return mix(high, under, ease((z - from) / (NORTH - 16 - from)));
    return z < south + 13 ? under : mix(under, high + 3, ease((z - south - 13) / (to - south - 13)));
  };
  const place = (gone: number): Place => {
    const z = dir > 0 ? from + gone : to - gone, between = clamp((z - NORTH - 16) / 25) * clamp((south - 20 - z) / 25);
    // Between the bridges there is time to look at the wall from close by.
    const x = shoulder + ease(between) * 3.6 * Math.sin(z * 0.075);
    return { x, z, y: land(x, z) + deep(z) };
  };
  return {
    name: 'lowpass', family: 'flight', length,
    at(_stage: Stage, age, dt) {
      const here = place(age * pace), there = place(age * pace + 13), first = !last;
      const heading = Math.atan2(here.x - there.x, here.z - there.z);
      last = here;
      angle = first ? heading : angle + turn(heading - angle) * toward(3, dt);
      const want = 0.06 + 0.8 * Math.atan2(here.y - there.y, 13);
      pitch = first ? want : pitch + (want - pitch) * toward(3, dt);
      return frame({ x: here.x, z: here.z, height: here.y, angle, pitch, tele: 0.86 });
    },
  };
}

// Places in the open where a snowflake may come down.
const landings = [[-7, -13], [EAST + 8, 12], [-6, 34], [0.5, -34], [-23, -73], [66, 60], [19, 11.5], [-8.5, 90]] as const;

// Down with one of them, round and round, to the ground.
export function flake(salt: number): Rig {
  const [x, z] = landings[hash(salt) % landings.length], length = 14, high = 27, spin = either(salt) * (0.2 + 0.12 * part(salt, 1));
  const first = 2 * Math.PI * part(salt, 2), ground = land(x, z);
  return {
    name: 'flake', family: 'flight', length,
    at(_stage: Stage, age) {
      const u = clamp(age / (length - 1.5)), fall = high * (1 - u) ** 1.25, r = 0.5 + 1.8 * (1 - u);
      const a = first + age * 0.9 * Math.sign(spin);
      const eye = { x: x + r * Math.cos(a), z: z + r * Math.sin(a) };
      const y = ground + 0.55 + fall + 0.5 * (1 - u) * Math.sin(age * 1.7);
      return frame({ ...eye, height: y, angle: first + spin * age * (1.6 - 0.6 * u), pitch: mix(0.95, 0.03, ease(u * 1.05)) });
    },
  };
}
