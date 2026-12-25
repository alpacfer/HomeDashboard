// What people at the station make up their minds about: where to wait, what to do
// meanwhile, which door to go to, whether to run. Each of it is decided when it comes up,
// by what they can see from where they are.
import { edgeAt, PLATFORM, STAIRS } from '../town/rail';
import { isSenior, POSE } from '../who';
import { blocks, LINE, ROOF, screenAt } from './places';
import type { Rider } from './riders';
import { CAR, carAt, lengthOf, MARK, type Train } from './run';
import { ROOM, seatCount, seatOf } from './walk';

export type Random = () => number;
// What is known to everybody on the platform.
export type Scene = {
  riders: readonly Rider[];
  // The train that goes their way, if it can be seen, and how long until it does.
  trains: readonly Train[];
  due: (way: Rider['way']) => number;
  wet: boolean;
  random: Random;
};
const QUARTER = Math.PI / 2;

// The one they want, if they can see it: on its way in, or at the platform.
const SIGHT = 170;
export function trainOf(p: Rider, trains: readonly Train[]) {
  for (let i = 0; i < trains.length; i++) {
    const train = trains[i];
    if (train.way === p.way && train.doing !== 'leaving' && Math.abs(train.d - p.d) < SIGHT + (train.way < 0 ? 60 : 0)) return train;
  }
}
export const open = (train: Train | undefined) => !!train && train.doing === 'standing' && train.opening > 0 && !train.closing;

function clear(d: number, off: number) {
  if (d < PLATFORM.from + 1 || d > STAIRS.from - 1.2 || Math.abs(off) > edgeAt(d) - LINE - 0.1) return false;
  for (let i = 0; i < blocks.length; i++) {
    const [x, z, long, wide] = blocks[i];
    if (Math.abs(d - x) < long + ROOM + 0.1 && Math.abs(off - z) < wide + ROOM + 0.1) return false;
  }
  return true;
}
function company(p: Rider, riders: readonly Rider[], d: number, off: number) {
  let near = 0;
  for (let i = 0; i < riders.length; i++) {
    const q = riders[i];
    if (q === p || q.zone !== 'platform') continue;
    const away = Math.hypot((q.aim === 'waits' ? q.toD : q.d) - d, (q.aim === 'waits' ? q.toOff : q.off) - off);
    if (away < 3) near += away < 0.8 ? 9 : 3 - away;
  }
  return near;
}

// Somewhere to wait: a few places that come to mind, and the best of them. They think of
// how far it is, who stands there, the rain, and where their door will be.
export function choosePlace(p: Rider, { riders, trains, due, wet, random }: Scene) {
  const time = due(p.way), soon = time < 60 || !!trainOf(p, trains), tired = isSenior(p.who) ? 2.2 : 0.4 + (p.id % 7) * 0.16;
  // Everybody has a part of the train that they like, and most like the one near the stairs.
  const like = ((p.id * 7) % 11) / 11, end = MARK - 3 - like * like * (lengthOf(8) - 12);
  let best = -Infinity;
  p.seat = -1;
  for (let i = 0; i < 9; i++) {
    const seat = i < 3 && !soon ? Math.floor(random() * seatCount) : -1;
    let d = end + (random() - 0.5) * 16, off = p.way * (edgeAt(d) - LINE - 0.35 - 1.6 * random()), worth = random() * 1.5;
    if (seat >= 0) {
      if (riders.some((q) => q !== p && q.seat === seat)) continue;
      const { d: x, side } = seatOf(seat);
      d = x;
      off = side * SIT;
      worth += tired + Math.min(2, time / 200) - 0.8 - (side === p.way ? 0 : 0.5);
    } else if (!clear(d, off)) continue;
    worth -= Math.abs(d - p.d) * 0.035 + company(p, riders, d, off) * (seat >= 0 ? 0.25 : 0.7);
    if (wet && (d < ROOF.from + 1 || d > ROOF.to)) worth -= 5;
    if (worth <= best) continue;
    best = worth;
    p.toD = d;
    p.toOff = off;
    p.seat = seat;
  }
  p.think = 6 + 10 * random();
}
// Up to the line, about where one of the doors will be, as the train comes in.
export function comeForward(p: Rider, train: Train, { riders, random }: Scene) {
  const first = MARK - lengthOf(train.cars), car = Math.max(0, Math.min(train.cars - 1, Math.round((p.d - first) / CAR - 0.5)));
  let best = -Infinity;
  p.seat = -1;
  for (let i = 0; i < 5; i++) {
    const d = first + (car + 0.5) * CAR + (random() < 0.5 ? -1 : 1) * (1.1 + 1.9 * random()), off = p.way * (edgeAt(d) - 1.28 - 0.9 * random());
    const worth = -Math.abs(d - p.d) * 0.1 - company(p, riders, d, off);
    if (worth <= best || !clear(d, off)) continue;
    best = worth;
    p.toD = d;
    p.toOff = off;
  }
  p.look = p.way * (QUARTER + 0.4 * random());
  p.pose = POSE.stand;
  p.think = 5 + 4 * random();
}
// In front of a seat, before one sits down on it.
export const SIT = 0.98;

// What to do while there is nothing to do.
export function passTime(p: Rider, scene: Scene) {
  const { random, due, wet } = scene, time = due(p.way), luck = random();
  p.think = 4 + 14 * random();
  p.pose = POSE.stand;
  const track = p.way * (QUARTER + (random() - 0.5) * 1.2);
  if (p.sits === 2) {
    // Legs that have rested, or a train that is about to come.
    if (time < 35 || (luck < 0.05 && !isSenior(p.who))) p.sits = 3;
    return;
  }
  if (time < 45) {
    // They look down the track for it.
    p.look = p.way * (QUARTER + 0.5 + 0.7 * random());
    p.pose = luck < 0.2 ? POSE.phone : POSE.stand;
    p.think = 3 + 5 * random();
  } else if (luck < 0.42) {
    p.pose = POSE.phone;
    p.look = track;
    p.think += 10;
  } else if (luck < 0.52) p.look = Math.atan2(-p.off, screenAt - p.d);
  else if (luck < 0.64) {
    // A few steps up and down.
    const d = p.d + (random() - 0.5) * 9, off = p.off + (random() - 0.5) * 1.6;
    if (clear(d, off) && company(p, scene.riders, d, off) < 1 && (!wet || (d > ROOF.from && d < ROOF.to))) {
      p.toD = d;
      p.toOff = off;
    }
  } else if (luck < 0.74 && time > 100) choosePlace(p, scene);
  else p.look = track + (luck < 0.85 ? Math.PI * (random() - 0.5) : 0);
}

// The door with the least way to it and the fewest people before it.
export function chooseDoor(p: Rider, train: Train, riders: readonly Rider[], full: (car: number) => boolean) {
  let best = 0, least = Infinity;
  for (let car = 0; car < train.cars; car++) {
    if (full(car)) continue;
    let cost = Math.abs(carAt(train, car) - p.d) + (car === p.car ? -1.5 : 0);
    for (let i = 0; i < riders.length; i++) {
      const q = riders[i];
      if (q !== p && q.train === train && q.car === car && (q.aim === 'boards' || q.aim === 'alights')) cost += 2.2;
    }
    if (cost < least) [least, best] = [cost, car];
  }
  p.train = train;
  p.car = best;
  p.seat = -1;
  p.think = 1 + 0.4 * (p.id % 3);
}
// Whether they had better run: their train stands there or is almost there, and they are
// still a good way off. Who walks badly walks a little faster.
export function hurries(p: Rider, trains: readonly Train[]) {
  const train = trainOf(p, trains);
  if (!train || train.closing) return false;
  if (train.doing === 'coming' && train.speed > 14) return false;
  let least = Infinity;
  for (let car = 0; car < train.cars; car++) least = Math.min(least, Math.abs(carAt(train, car) - p.d));
  return p.zone === 'hall' || p.zone === 'stairs' || (train.doing === 'standing' && least > CAR * 0.7);
}
export const paceOf = (p: Rider) => (p.hurry ? (isSenior(p.who) ? p.pace * 1.35 : Math.max(2.7, p.pace * 2)) : p.pace);
