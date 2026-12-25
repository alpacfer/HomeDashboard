// Out on the way to the Lidl: from beside the bus over the gardens, from high up behind it,
// from the masts it comes past, and slow moves at the places it is going to.
import { land } from '@/lib/street/land';
import { Boom, clamp, ease, either, frame, head, look, mix, part, toward, type Place, type Rig, type Subject } from '../stage';
import { Over } from './above';
import { trailing } from './behind';

// Beside somebody on the road, over the front gardens and the hedges, with the houses
// going by in between. It drifts forward past them on the way.
export function escort(subject: Subject, salt: number): Rig {
  const trail = trailing(1.3), over = new Over(), boom = new Boom(), side = either(salt), length = 13 + 5 * part(salt, 1);
  const out = 21 + 6 * part(salt, 2), high = 12.5 + 4 * part(salt, 3);
  return {
    name: 'escort', family: 'flight', length, subject, blind: boom.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt), u = ease(age / length);
      const eye = subject.from(mix(-13, 9, u), side * mix(out, out * 0.72, u), heading), to = subject.from(5, 0, heading);
      const at = over.clear(stage, dt, look({ ...eye, y: land(subject.x, subject.z) + mix(high, high - 3, u) }, { ...to, y: subject.up(0.6) }), 4);
      // A tall tree or a block of flats may hide the road for a moment, but not for long.
      boom.hold(stage, dt, { x: subject.x, z: subject.z, y: subject.up(2.4) }, { x: at.x, z: at.z, y: at.height }, subject.actor, 4);
      if (boom.hidden > 1.6) return;
      return frame(at);
    },
  };
}

// From high up behind them, with the road ahead and the whole neighbourhood round it. It
// comes down slowly and swings from one side of the road to the other.
export function drone(subject: Subject, salt: number): Rig {
  const trail = trailing(0.9), over = new Over(), side = either(salt), length = 14 + 5 * part(salt, 1), top = 27 + 9 * part(salt, 2);
  return {
    name: 'drone', family: 'above', length, subject,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      const heading = trail(subject, dt), u = ease(age / length), swing = side * mix(0.42, -0.3, u);
      const eye = subject.from(-mix(34, 23, u), 0, heading + swing), to = subject.from(mix(15, 8, u), 0, heading);
      return frame(over.clear(stage, dt, look({ ...eye, y: land(subject.x, subject.z) + mix(top, 13, u) }, { ...to, y: subject.up(0) }, 0.94), 3));
    },
  };
}

// Where a camera on a lamp post or a roof would hang along the way: x, z and how high.
const masts = [
  [-206, -84, 7], [-252, -90, 7.4], [-300, -101, 7.4], [-392, -148, 7.6], [-430, -204, 7.4], [-478, -254, 7.2], [-513, -322, 7.4], [-545, -416, 7.4], [-600, -487, 7.4],
  [-640, -562, 7.4], [-672, -620, 8], [-722, -716, 8.4], [-744, -669, 7.6], [-780, -683, 10], [-806, -664, 7.4], [-796, -627, 8], [-826, -688, 7.6],
] as const;
// The one that they come past next, from far enough away to see them come.
type Heading = { x: number; z: number; angle: number };
function nextMast(subject: Heading) {
  const c = Math.cos(subject.angle), s = Math.sin(subject.angle);
  let best: (typeof masts)[number] | undefined, least = Infinity;
  for (const mast of masts) {
    const dx = mast[0] - subject.x, dz = mast[1] - subject.z, ahead = dx * c + dz * s, aside = Math.abs(dz * c - dx * s);
    if (ahead < 16 || ahead > 105 || aside > 26 || ahead > least) continue;
    [best, least] = [mast, ahead];
  }
  return best;
}
export const hasMast = (subject: Heading) => !!nextMast(subject);

// One of them, which turns after somebody and zooms: they come up the road, go past
// underneath and away.
export function mast(subject: Subject, salt: number): Rig {
  const length = 11 + 4 * part(salt, 1), pan = head(1.6), seen = new Boom();
  let spot: Place | undefined, zoom = 1.9, aim = { x: 0, z: 0 };
  return {
    name: 'mast', family: 'tripod', length, subject, blind: seen.blind,
    at(stage, age, dt) {
      if (!subject.follow(stage)) return;
      if (!spot) {
        const at = nextMast(subject);
        if (!at) return;
        spot = { x: at[0], z: at[1], y: land(at[0], at[1]) + at[2] };
        aim = { x: subject.x, z: subject.z };
      }
      const k = age ? toward(5, dt) : 1, far = Math.hypot(subject.x - spot.x, subject.z - spot.z);
      aim = { x: mix(aim.x, subject.x, k), z: mix(aim.z, subject.z, k) };
      seen.hold(stage, dt, { x: subject.x, z: subject.z, y: subject.up(2) }, spot, subject.actor);
      if (seen.hidden > 1.8 || far > 120) return;
      zoom += (clamp(far / (subject.length > 8 ? 19 : 11), 0.9, 2.8) - zoom) * toward(2, dt);
      return frame(pan(look(spot, { ...aim, y: subject.up(0.8) }, zoom), dt));
    },
  };
}

// Slow moves at the places on the way: from an eye to another eye, from a point it looks at
// to another, all of them x, z and height above the ground, and how long the lens is.
type Point = readonly [number, number, number];
export type Setting = { name: string; eye: readonly [Point, Point]; to: readonly [Point, Point]; tele?: readonly [number, number] };
export const settings: readonly Setting[] = [
  // From the signs on the tower down to the doors.
  { name: 'tower', eye: [[-808, -653, 5.4], [-815, -649, 2]], to: [[-830, -643, 8.6], [-834, -639.5, 1.5]], tele: [1.7, 1] },
  // In over the car park from the road.
  { name: 'park', eye: [[-789, -622, 13], [-806, -630, 4.2]], to: [[-826, -634, 1], [-833, -638, 2.4]] },
  // Along the trolleys, by the door.
  { name: 'trolleys', eye: [[-822, -622, 1.5], [-821, -633, 1.9]], to: [[-832, -634, 1.4], [-835, -640, 1.6]] },
  // Over the crossing, with the shop behind it.
  { name: 'corner', eye: [[-762, -674, 12], [-783, -683, 7]], to: [[-802, -664, 0], [-822, -650, 3]] },
  // Along the platform and up to the bridge.
  { name: 'platform', eye: [[-708, -596, 7], [-713, -618, 3.4]], to: [[-722, -664, -3], [-726, -676, 0.5]] },
  // Out over the roofs beside the avenue, and round to it.
  { name: 'gardens', eye: [[-520, -300, 17], [-540, -338, 14]], to: [[-566, -330, 3], [-520, -372, 0]] },
  { name: 'roofs', eye: [[-636, -470, 21], [-622, -500, 16]], to: [[-590, -480, 2], [-606, -540, 0]] },
  { name: 'bend', eye: [[-408, -205, 13], [-432, -218, 9]], to: [[-396, -166, 1], [-440, -190, 0]] },
];
export function setting({ name, eye: [a, b], to: [c, d], tele = [1, 1] }: Setting, salt: number): Rig {
  const length = 9 + 3 * part(salt, 1);
  return {
    name, family: 'tripod', length,
    at(_stage, age) {
      const u = ease(age / length), at = (p: Point, q: Point): Place => {
        const x = mix(p[0], q[0], u), z = mix(p[1], q[1], u);
        return { x, z, y: mix(land(p[0], p[1]) + p[2], land(q[0], q[1]) + q[2], u) };
      };
      return frame(look(at(a, b), at(c, d), mix(tele[0], tele[1], u)));
    },
  };
}
