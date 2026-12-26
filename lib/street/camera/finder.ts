// There are more places to look from than anybody could write down. While one shot is on, the
// camera looks for the next: it tries places round itself, one in every frame, between two
// parked cars, over a hedge, from a balcony or a roof, and keeps those from which there is
// something near, something far, and somebody in between. They are aimed at who is there now and
// at where they go, so there is always somebody in them, and hardly any comes twice: whatever
// is near a place that the film has looked from before is worth less (./shown).
//
// From the best of them it looks for a way on: along the pavement past the shops, up from behind
// a hedge until the whole road is there, or down from over the roofs to somebody's height. A way
// is good if there is room all along it, if one hardly has to turn, and if there is somebody to
// see at its beginning, on the way and at its end, by the time one is there. The best of all
// begin where the camera is already and as it looks already: it just goes on.
import { land } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import type { Clearance } from './clearance';
import { depthOf, livesIn } from './compose';
import { hash } from './framing';
import type { Pace } from './outing';
import type { Shown } from './shown';
import { course } from './rigs/glide';
import { clamp, look, mix, part, turn, type Eye, type Offer, type Place, type Stage } from './stage';
import { HEAT, moved, vista, type Move, type View } from './vistas';

// Between which heights over the ground, how far off whoever it looks at, and how far from where
// the camera is now.
const HIGH = [0.7, 20] as const, AWAY = [6, 34] as const, NEAR = [6, 46] as const;
// The lens: a longer one brings what is far behind them close.
const LENS = [0.88, 1.7] as const;
// How many are kept, and for how many seconds: by then they are all somewhere else.
const KEEPS = 7, STAYS = 9;
// How much room it needs, and how long its move is, in metres.
const ROOM = 0.8, MOVES = [1.6, 4.5] as const, moves: readonly Move[] = ['in', 'left', 'right', 'up', 'down', 'out', 'in'];
// What it must be worth, and how many seconds later one looks again who is there.
const LEAST = 1.5, LATER = 7;

// How long a way is, in metres, how fast one goes along it, and how much one may turn.
const WAY = [13, 46] as const, PACE = [1.25, 2.7] as const, TURNS = 0.95, STEPS = 14;
// How many of them are kept, and what they gain for being one.
const WAYS = 4, MOVING = 0.9;

export type Find = { from: View; to: View; tele: number; value: number; t: number; n: number; eye: Eye };
export type Way = { eyes: Place[]; aims: Place[]; tele: number; seconds: number; value: number; t: number; n: number };

export class Finder {
  readonly finds: Find[] = [];
  readonly ways: Way[] = [];
  private n = 0;
  constructor(private readonly seed = 0) {}

  forget() {
    this.finds.length = this.ways.length = 0;
  }

  // Tries one more. `holds` says whether a place belongs to where the film is.
  look(stage: Stage, shown: Shown, holds: (at: { x: number; z: number }) => boolean, paceOf: (key: string) => Pace | undefined) {
    const { finds, seed } = this, { t, actors, space, eye: now } = stage, salt = hash(seed * 53 + ++this.n * 7919);
    for (const list of [finds, this.ways]) for (let i = list.length; i--; ) if (t - list[i].t > STAYS || t < list[i].t) list.splice(i, 1);
    if (finds.length > 1 && this.n % 2) return this.goOn(stage, shown, salt, holds, paceOf);
    // Somebody who is there, and moves.
    const a = actors[hash(salt + 1) % (actors.length || 1)];
    if (!now || !a?.key || !LIVES.has(a.kind ?? '') || a.parentKey || a.guided || Math.hypot(a.x - now.x, a.z - now.z) > NEAR[1] + AWAY[1] || !holds(a)) return;
    const pace = paceOf(a.key), soon = 3.5 + 4 * part(salt, 2), ax = a.x + (pace?.vx ?? 0) * soon, az = a.z + (pace?.vz ?? 0) * soon;
    const round = 2 * Math.PI * part(salt, 3), far = AWAY[0] * (AWAY[1] / AWAY[0]) ** part(salt, 4), x = ax + far * Math.cos(round), z = az + far * Math.sin(round), way = Math.hypot(x - now.x, z - now.z);
    if (way < NEAR[0] || way > NEAR[1] || !holds({ x, z })) return;
    const ground = land(x, z), high = HIGH[0] * (HIGH[1] / HIGH[0]) ** part(salt, 5), y = ground + high;
    if (high > 0.75 * far || !space.free(x, z, y, ROOM) || stands(actors, x, z, high)) return;
    // Not in the middle: a third of the picture to one side.
    const off = (part(salt, 6) - 0.5) * 0.36 * far, dx = (ax - x) / far, dz = (az - z) / far, view: View = [x, z, high, ax - dz * off, az + dx * off, mix(0.6, 1.9, part(salt, 7))];
    const tele = far < 11 ? LENS[0] + 0.15 * part(salt, 8) : mix(0.95, LENS[1], part(salt, 8) ** 2), eye = look({ x, z, y }, { x: view[3], z: view[4], y: land(view[3], view[4]) + view[5] }, tele);
    const to = moved(view, moves[hash(salt + 9) % moves.length], mix(...MOVES, part(salt, 10)) * clamp(far / 14, 0.5, 1.2));
    if (to[2] < 0.6 || !clear(space, view, to) || !space.sure) return;
    const value = worth(stage, eye, high, paceOf) - shown.stale(eye);
    if (value < LEAST || (finds.length >= KEEPS && value <= finds[finds.length - 1].value)) return;
    finds.push({ from: view, to, tele, value, t, n: this.n, eye });
    finds.sort((p, q) => q.value - p.value);
    if (finds.length > KEEPS) finds.pop();
  }

  // A way on from one of them.
  private goOn(stage: Stage, shown: Shown, salt: number, holds: (at: { x: number; z: number }) => boolean, paceOf: (key: string) => Pace | undefined) {
    const { finds, ways } = this, { space, t, eye: now } = stage, on = this.n % 4 === 1, { from: [x, z, high, tx, tz, ty], tele } = on ? { from: ahead(now!), tele: now!.tele ?? 1 } : finds[hash(salt + 21) % finds.length];
    if (on && (high < HIGH[0] || high > HIGH[1])) return;
    const far = WAY[0] * (WAY[1] / WAY[0]) ** part(salt, 22), way = 2 * Math.PI * part(salt, 23), dx = far * Math.cos(way), dz = far * Math.sin(way), end = { x: x + dx, z: z + dz };
    if (!holds(end)) return;
    const up = HIGH[0] * (HIGH[1] / HIGH[0]) ** part(salt, 24), high2 = far > 30 ? mix(high, up, 0.5) : up, bow = (part(salt, 25) - 0.5) * 0.3, along = mix(0.45, 1, part(salt, 26));
    const eyes = [0, 0.5, 1].map((u) => {
      const side = bow * 4 * u * (1 - u), px = x + dx * u - dz * side, pz = z + dz * u + dx * side;
      return { x: px, z: pz, y: land(px, pz) + mix(high, high2, u) };
    });
    // It goes along with what it looks at, or on the way it looks round to somebody else.
    const to = finds[hash(salt + 28) % finds.length].from, [bx, bz, by] = part(salt, 29) < 0.5 ? [to[3], to[4], to[5]] : [tx + dx * along, tz + dz * along, ty];
    const aims = [0, 0.5, 1].map((u) => ({ x: mix(tx, bx, u), z: mix(tz, bz, u), y: land(mix(tx, bx, u), mix(tz, bz, u)) + mix(ty, by, u) }));
    if (eyes.some(({ x: px, z: pz, y }, i) => !space.free(px, pz, y, on && !i ? 0.4 : ROOM) || Math.hypot(aims[i].x - px, aims[i].z - pz) < 0.8 * AWAY[0])) return;
    // The same way to look all along, more or less.
    const [a, b, c] = eyes.map((eye, i) => look(eye, aims[i], tele)), swing = Math.abs(turn(b.angle - a.angle)) + Math.abs(turn(c.angle - b.angle));
    if (swing > TURNS || c.pitch > 0.6 || !open(space, eyes) || !space.sure) return;
    const long = Math.hypot(far, high2 - high), seconds = clamp(long / mix(...PACE, part(salt, 27)), 15, 30);
    // Down where they drive it is in nobody's way, neither at the beginning nor at the end.
    if (stands(stage.actors, end.x, end.z, high2) || stands(stage.actors, eyes[1].x, eyes[1].z, mix(high, high2, 0.5))) return;
    const there = [a, b, c].map((eye, i) => worth(stage, eye, eye.height - land(eye.x, eye.z), paceOf, (seconds / 2) * i));
    const least = Math.min(...there), value = 0.4 * least + (0.6 * (there[0] + there[1] + there[2])) / 3 + MOVING + 0.05 * Math.abs(high2 - high) - 0.5 * swing - 0.5 * ((on ? 0 : shown.stale(a)) + shown.stale(c));
    if (least < 0.8 || value < LEAST || (ways.length >= WAYS && value <= ways[ways.length - 1].value)) return;
    ways.push({ eyes, aims, tele, seconds, value, t, n: this.n });
    ways.sort((p, q) => q.value - p.value);
    if (ways.length > WAYS) ways.pop();
  }

  offers(offers: Offer[]) {
    for (const { eyes, aims, tele, seconds, value, n } of this.ways) offers.push({
      rig: 'track', family: 'flight', about: 'way:' + n, heat: HEAT + GOOD * value, where: eyes[0], make: () => course({ name: 'track', eyes, aims, seconds, tele: [tele, tele] }),
    });
    for (const { from, to, tele, value, n } of this.finds) offers.push({
      rig: 'vista', family: 'tripod', about: 'find:' + n, heat: HEAT + GOOD * value, where: { x: from[0], z: from[1] }, make: (salt) => vista({ name: 'found', from, to, tele }, salt),
    });
  }
}
// How much a good one is worth next to one that somebody has chosen.
const GOOD = 1.6;
const LIVES = new Set(['walker', 'bike', 'car', 'bus']);

// What there is to see from there: who is in it now and in a moment, how far one sees, whether
// something near frames it, and that nothing stands right in front.
const RAYS = [-0.34, -0.17, 0, 0.17, 0.34];
function worth(stage: Stage, eye: Eye, high: number, paceOf: (key: string) => Pace | undefined, when = 0) {
  const rays = RAYS.map((off) => depthOf(stage, { ...eye, angle: eye.angle + off / (eye.tele ?? 1) })), least = Math.min(...rays);
  if (rays[2] < 0.2 || least < 0.045) return 0;
  const lives = livesIn(stage, eye, undefined, when, paceOf), later = lives > 0.2 && !when ? livesIn(stage, eye, undefined, LATER, paceOf) : lives;
  if (Math.min(lives, later) < 0.25) return 0;
  const sides = Math.min(rays[0], rays[4]), framed = sides > 0.06 && sides < 0.3 ? 1 : 0;
  // From somebody's height, or from well over it: in between nobody ever is.
  return 0.55 * Math.min(3, lives) + 0.75 * Math.min(3, later) + 1.1 * Math.max(...rays) + 0.6 * rays[2] + 0.7 * framed + (high < 2.4 ? 0.5 : high > 5 ? 0.25 : 0) - 1.4 * Math.max(0, eye.pitch - 0.42);
}
// Where the camera is and what it looks at, as numbers of a view.
function ahead({ x, z, height, angle, pitch }: Eye): View {
  const far = 16, tx = x - far * Math.sin(angle), tz = z - far * Math.cos(angle);
  return [x, z, height - land(x, z), tx, tz, clamp(height - far * Math.tan(pitch) - land(tx, tz), 0, 6)];
}
// Whether there is room all along a way, which bends a little.
function open(space: Clearance, [a, b, c]: readonly Place[]) {
  for (let i = 1; i < 3 * STEPS; i++) {
    const u = i / (3 * STEPS), [p, q, v] = u < 0.5 ? [a, b, 2 * u] : [b, c, 2 * u - 1], x = mix(p.x, q.x, v), z = mix(p.z, q.z, v);
    if (!space.free(x, z, mix(p.y, q.y, v), 0.65)) return false;
  }
  return true;
}
const clear = (space: Clearance, a: View, b: View) => [0.25, 0.5, 0.75, 1].every((u) => {
  const x = mix(a[0], b[0], u), z = mix(a[1], b[1], u);
  return space.free(x, z, land(x, z) + mix(a[2], b[2], u), 0.6);
});
// Whether it would stand in somebody's way: in the road down where they drive, or in front of them.
const PASSES = 5;
function stands(actors: readonly Actor[], x: number, z: number, high: number) {
  if (high > 4.2) return false;
  for (const a of actors) {
    if (!a.length || a.kind === 'pole' || a.kind === 'wall') continue;
    const dx = x - a.x, dz = z - a.z, far = dx * dx + dz * dz;
    if (far > 900) continue;
    const c = Math.cos(a.angle), s = Math.sin(a.angle), ahead = dx * c + dz * s, aside = Math.abs(dz * c - dx * s), wide = (a.width ?? 0.5) / 2 + 0.7;
    if (aside < wide && ahead > -a.length / 2 - 1 && ahead < (a.kind === 'parked' ? a.length / 2 + 1 : a.kind === 'walker' ? PASSES : 28)) return true;
  }
  return false;
}
