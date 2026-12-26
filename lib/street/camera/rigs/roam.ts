// The camera with nobody to follow: it hangs in the air for a moment and looks at whatever
// goes on, or it flies on to the next place, along the road where there is one and over the
// roofs where there is none. Both begin where it is.
import { EDGE, land } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import type { Clearance } from '../clearance';
import type { Spot } from '../journey';
import { clamp, ease, frame, look, mix, part, toward, type Eye, type Place, type Rig } from '../stage';
import { Airway, markOf, way } from '../ways';
import { glide } from './glide';

// How far off whoever is looked at may be.
const SEES = [7, 46] as const;
// How much there is to see in somebody who moves about like that.
const worth = ({ kind, service, look, queued, length = 0 }: Actor) => (service ? 30 : 0) + (look !== undefined ? 7 : 0) + (kind === 'bus' ? 9 : 0) + (kind === 'bike' ? 8 : 0) + (length > 2.5 && !queued ? 5 : 0);

// Where there is room all the way up, if there is none above it: the nearest such place that
// it can get to straight away.
const OUT_IN = 3.5;
function opening(space: Clearance, { x, z, height }: Eye, high: number) {
  const open = (u: number, v: number) => {
    for (let y = height; y <= high + 0.5; y += 1) if (!space.free(u, v, y)) return false;
    return true;
  };
  if (open(x, z)) return;
  for (let r = 1.5; r < 12; r += 1.5) for (let i = 0; i < 12; i++) {
    const u = x + r * Math.cos((i * Math.PI) / 6), v = z + r * Math.sin((i * Math.PI) / 6);
    if (open(u, v) && space.reach(x, z, height, u, v, height) === 1) return { x: u, z: v };
  }
}

// Goes on a little as it went, and comes to rest at a height from which one sees something.
const HIGH = 5.5, COASTS = 1.6, CALM = 1;
export function hover(from: Eye, speed: readonly number[], home: Spot, space: Clearance): Rig {
  let x = from.x, z = from.z, aim: Place | undefined, who: string | undefined;
  const ground = land(x, z), high = Math.max(from.height, ground + HIGH), out = opening(space, from, high);
  return {
    name: 'hover', family: 'tripod', length: 14, patient: true,
    at({ actors }, age, dt) {
      const left = Math.exp(-age / COASTS);
      // From under a roof it goes out into the open first, and only then up.
      if (out) {
        const k = ease(age / OUT_IN);
        [x, z] = [mix(from.x, out.x, k), mix(from.z, out.z, k)];
      } else if (space.free(x + speed[0] * left * 0.6, z + speed[2] * left * 0.6, from.height)) [x, z] = [x + speed[0] * left * dt, z + speed[2] * left * dt];
      const y = mix(from.height, high, ease((age - (out ? 0.7 * OUT_IN : 0)) / 5));
      // For a moment it only goes on as it went. Then it looks at one of them, and at nobody else.
      let seen = actors.find(({ key }) => key && key === who);
      if (!who && age > CALM) {
        let most = 0;
        for (const a of actors) {
          const far = Math.hypot(a.x - x, a.z - z);
          if (!a.key || !a.kind || a.parentKey || far < SEES[0] || far > SEES[1]) continue;
          // Whoever is in front of it already is worth more than whoever is behind.
          const turned = Math.cos(Math.atan2(x - a.x, z - a.z) - from.angle), value = worth(a) * (1 + turned) - far * 0.12;
          if (value > most && space.reach(x, z, y, a.x, a.z, land(a.x, a.z) + 1.2) > 0.95) [most, seen] = [value, a];
        }
        who = seen?.key ?? '-';
      }
      const to = age <= CALM ? { x: from.x - 20 * Math.sin(from.angle), z: from.z - 20 * Math.cos(from.angle), y: from.height - 20 * Math.tan(from.pitch) } : seen ? { x: seen.x, z: seen.z, y: land(seen.x, seen.z) + 1 } : Math.hypot(home.x - x, home.z - z) > 9 ? { ...home, y: land(home.x, home.z) + 1 }
        : { x: x - 20 * Math.sin(from.angle), z: z - 20 * Math.cos(from.angle), y: ground + 1 };
      const k = toward(0.7, dt);
      aim = aim ? { x: mix(aim.x, to.x, k), z: mix(aim.z, to.z, k), y: mix(aim.y, to.y, k) } : to;
      const eye = look({ x, z, y }, aim, 1);
      return frame({ ...eye, pitch: clamp(eye.pitch, -0.1, 0.75) });
    },
  };
}

// How high it flies over the ground, in the middle of the way and where it arrives, and how
// near the place one is there.
const CRUISES = [9, 14] as const, ARRIVES = [6, 9] as const, THERE = 22;
// Off the square and back onto it there is only the avenue.
const OUT = EDGE + 25, EVERY = 4;
// And what is as near as this it goes to straight over the roofs.
const SHORT = 150;
export function travel(from: Eye, to: Spot, salt: number): Rig & { arrived(): boolean } {
  const start = { x: from.x, z: from.z }, points: Spot[] = [start], line = (a: Spot, b: Spot) => {
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / EVERY));
    for (let i = 1; i <= count; i++) points.push({ x: mix(a.x, b.x, i / count), z: mix(a.z, b.z, i / count) });
  };
  if ((start.x > OUT && to.x > OUT) || Math.hypot(to.x - start.x, to.z - start.z) < SHORT) {
    // A little to one side, so that it is no straight line.
    const far = Math.hypot(to.x - start.x, to.z - start.z), bend = (part(salt, 51) - 0.5) * 0.36, middle = { x: (start.x + to.x) / 2 + bend * (to.z - start.z), z: (start.z + to.z) / 2 - bend * (to.x - start.x) };
    const count = Math.max(4, Math.round(far / EVERY));
    for (let i = 1; i <= count; i++) {
      const u = i / count, a = mix(start.x, middle.x, u), b = mix(middle.x, to.x, u), c = mix(start.z, middle.z, u), d = mix(middle.z, to.z, u);
      points.push({ x: mix(a, b, u), z: mix(c, d, u) });
    }
  } else {
    const road = way(markOf(start), markOf(to));
    // It gets onto the road by and by, and off it again before the place.
    let on = 0, off = road.length - 1;
    while (on < road.length - 1 && Math.hypot(road[on].x - road[0].x, road[on].z - road[0].z) < 1.3 * Math.hypot(road[0].x - start.x, road[0].z - start.z)) on++;
    const last = road[off];
    while (off > on && Math.hypot(road[off].x - last.x, road[off].z - last.z) < 1.3 * Math.hypot(last.x - to.x, last.z - to.z)) off--;
    line(start, road[on]);
    points.push(...road.slice(on + 1, off + 1));
    line(road[off], to);
  }
  const begins = Math.max(3, from.height - land(start.x, start.z)), top = Math.max(mix(...CRUISES, part(salt, 52)), Math.min(begins, 30)), ends = mix(...ARRIVES, part(salt, 53));
  const path = new Airway(points, (u) => (u < 0.35 ? mix(begins, top, ease(u / 0.35)) : mix(top, ends, ease((u - 0.35) / 0.65))));
  return glide({ name: 'travel', way: path, aim: { ...to, y: land(to.x, to.z) + 1.5 }, near: THERE, seconds: path.length / 10 + 8 });
}
