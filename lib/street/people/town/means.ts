// What somebody goes by who has made up their mind to go: each way takes its time and has its
// bother, and nobody minds the same things as much as anybody else. So the same person takes
// the car today and walks tomorrow, because it is dry, or the bus is due, or for no reason.
import type { Means } from './outing';

export type Choice = {
  // How far it is by the road, in metres, and whether they come home with something to carry.
  far: number; load: boolean;
  wet: boolean; night: boolean;
  // Whether their car and their bicycle are there to be taken.
  car: boolean; bike: boolean;
  // How many seconds it is until the next bus leaves their stop, how far it is to there and from
  // where it halts, and how far one rides.
  bus: number; walk: number; ride: number;
};
// How much each of them is to somebody's liking: 1 is as with most people, and less is better.
export type Liking = Record<Means, number>;

// Seconds for a metre, on foot, by bicycle, in a bus and by car.
const PACE = { foot: 1 / 1.35, bike: 1 / 4.4, bus: 1 / 8, car: 1 / 7.5 };
// What it takes besides: to get it out and leave it somewhere, and to look for a place.
const FUSS = { foot: 0, bike: 75, bus: 50, car: 150 };
// Beyond so many seconds on foot it is a long way, and nobody waits longer than this for a bus.
const FAR = 330, PATIENCE = 240;
// How much their mood makes of it, up or down.
const MOOD = 0.28;

export function bother(by: Means, { far, load, wet, night, car, bike, bus, walk, ride }: Choice) {
  if (by === 'foot') {
    const time = far * PACE.foot;
    return time + Math.max(0, time - FAR) + (load ? 0.25 : 0) * time + (wet ? 0.7 : 0) * time;
  }
  if (by === 'bike') return bike ? FUSS.bike + far * PACE.bike * (wet ? 3 : night ? 1.4 : 1) + (wet ? 120 : 0) : Infinity;
  if (by === 'car') return car ? FUSS.car + far * PACE.car : Infinity;
  const there = walk * PACE.foot;
  return bus < there + 6 || bus > there + PATIENCE ? Infinity : FUSS.bus + there + (bus - there) * (wet ? 1.2 : 0.8) + ride * PACE.bus;
}

// The least of them, by their liking and their mood.
const all: readonly Means[] = ['foot', 'bike', 'bus', 'car'];
export function choose(choice: Choice, liking: Liking, random: () => number): Means {
  let best: Means = 'foot', least = Infinity;
  for (let i = 0; i < all.length; i++) {
    const cost = bother(all[i], choice) * liking[all[i]] * (1 + MOOD * (2 * random() - 1));
    if (cost >= least) continue;
    least = cost;
    best = all[i];
  }
  return best;
}
