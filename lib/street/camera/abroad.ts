// What goes on out in the town, between the square and the Lidl: who goes shopping, the 164
// they take, and the trains at the station. Nobody out there does anything for the camera. So
// this keeps an eye on all of them, picks one shopper to stay with, their star, from the stop
// on the square to the door of the shop, and says where it pays to be when a train comes.
//
// The shots for a shopper are listed in ./outing and those for a train in ./rigs/rail.
import type { Actor } from '@/lib/street/model';
import type { Outing as Errand } from '@/lib/street/people/town/outing';
import { EDGE } from '@/lib/street/land';
import { edgeAt, PLATFORM, spotAt } from '@/lib/street/town/rail';
import type { Train, Way } from '@/lib/street/trains';
import { aim } from './framing';
import { outingOffers, type Leg, type Pace } from './outing';
import * as rigs from './rigs';
import { Subject, type Offer, type Stage } from './stage';
import { outskirts } from './viewpoints';

// What each part of an errand is to ./outing, and how much it is worth to be there.
const parts: Record<Errand['leg'], readonly [leg: Leg, worth: number]> = {
  'to the stop': ['waiting', 1], waiting: ['waiting', 2], riding: ['riding', 5], 'walking there': ['arriving', 6], inside: ['shopping', 2],
  'walking back': ['leaving', 3], 'waiting there': ['waiting', 1], 'riding home': ['returning', 3], 'walking home': ['home', 0],
  'getting in': ['waiting', 2], parking: ['riding', 5], 'parking at home': ['returning', 3],
};
// One does not leave somebody for the next one who is a little more interesting. And from
// this on nothing else out there is worth leaving them for.
const LOYAL = 2.5, TOLD = 5;

// How many seconds before a train stands at the platform it is worth getting ready to be
// there, and how much there is to see in its coming, for whoever is.
const SOON = [6, 40] as const, COMES = 64, TRAIN = 48;
const ways: readonly Way[] = [-1, 1];
// About the middle of the platform, near the stairs.
const MIDDLE = PLATFORM.to - 34;

// How far ahead of somebody a camera may stand that waits for them, at the least and at the
// most, in seconds of their way.
const AHEAD = [2, 13] as const, BESIDE = 38;

export type PaceOf = (key: string) => Pace | undefined;
// Where the star is, and where to: on foot or in a bus.
export type Star = { x: number; z: number; vx: number; vz: number };

export class Abroad {
  private star?: string;

  forget() {
    this.star = undefined;
  }

  // The errand that is told, if there is any.
  private errand({ outings }: Stage) {
    let best: Errand | undefined, most = 0;
    if (outings) for (const one of outings) {
      const worth = parts[one.leg][1] + (one.key === this.star ? LOYAL : 0);
      if (parts[one.leg][1] && worth > most) [best, most] = [one, worth];
    }
    this.star = best?.key;
    return best;
  }

  offers(stage: Stage, offers: Offer[], paceOf: PaceOf) {
    const one = this.errand(stage);
    if (one) offers.push(...outingOffers(stage, { leg: parts[one.leg][0], person: one.key, bus: one.ride }, paceOf));
    // A 164 with nobody on it whom one knows is worth a look too, but no more than one.
    else for (const { town, x } of stage.trips) if (town && x < EDGE) {
      for (const offer of outingOffers(stage, { leg: 'returning', person: '', bus: town.key }, paceOf)) offers.push({ ...offer, story: false });
    }
    if (!one || parts[one.leg][1] < TOLD) this.trains(stage, offers, TRAIN);
  }

  // What cannot wait: a train comes in, and everything there is ready for a camera.
  urgent(stage: Stage, offers: Offer[]) {
    const one = this.errand(stage);
    if (!one || parts[one.leg][1] < TOLD) this.trains(stage, offers, COMES, true);
  }

  private trains(stage: Stage, offers: Offer[], heat: number, only = false) {
    const { rail, near } = stage;
    if (!rail?.trains.length || (near && !near(platform.x, platform.z))) return;
    for (const train of rail.trains) {
      if (only && train.doing !== 'coming') continue;
      const key = rigs.frontCar(train), actor = stage.actors.find((a) => a.key === key);
      if (!actor) continue;
      rigs.shotsOf(train).forEach((shot, i) => {
        const make = (salt: number) => shot(new Subject(actor, ...speedOf(actor, train)), salt), { name, family } = make(0);
        offers.push({ rig: name, family, about: 'train:' + train.id, heat: heat - 4 * i, hot: only, story: !only, make });
      });
    }
  }

  // Where to get ready for what comes next out there, or nothing: a train, before it is in
  // sight.
  soon(stage: Stage) {
    const { rail, near } = stage;
    if (!rail || near?.(platform.x, platform.z)) return;
    const one = this.errand(stage);
    if (one && parts[one.leg][1] >= TOLD) return;
    for (const way of ways) {
      const due = rail.due(way);
      if (due > SOON[0] && due < SOON[1]) return platform;
    }
  }

  // The star, if they are out in the town and one of the two who are told to the end.
  out(stage: Stage, paceOf: PaceOf): Star | undefined {
    const one = this.errand(stage);
    if (!one || one.x > EDGE || parts[one.leg][1] < TOLD) return;
    const { vx, vz } = paceOf(one.ride ?? one.key) ?? { vx: 0, vz: 0 };
    return { x: one.x, z: one.z, vx, vz };
  }
}

const place = spotAt(MIDDLE, -edgeAt(MIDDLE) + 2), look = spotAt(MIDDLE - 30, 0);
const platform = aim(place.x, place.z, 4, look.x, look.z, 0);
const speedOf = ({ angle }: Actor, { speed }: Train): [vx: number, vz: number] => [speed * Math.cos(angle), speed * Math.sin(angle)];

// The places out there, by their number in `outskirts`, where one can stand and see `star`
// come past, if they go on like this for `later` seconds first.
export function waysideOf({ x, z, vx, vz }: Star, later = 0): number[] {
  const speed = Math.hypot(vx, vz), px = x + vx * later, pz = z + vz * later, list: number[] = [];
  outskirts.forEach(([, , , tx, tz], i) => {
    const dx = tx - px, dz = tz - pz, far = Math.hypot(dx, dz);
    if (speed < 3 ? far < BESIDE : far > AHEAD[0] * speed && far < AHEAD[1] * speed && dx * vx + dz * vz > 0.5 * far * speed) list.push(i);
  });
  return list;
}
