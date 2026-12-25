// What goes on out in the town, between the square and the Lidl: who goes there from their
// front door and comes home again, by bus, by car, by bicycle or on foot, and the trains at
// the station. Nobody out there does anything for the camera. So this keeps an eye on all of
// them, picks one to stay with, their star, from the door to the shop and back, and says where
// it pays to be when a train comes.
//
// The shots for a star are listed in ./trips, some more for those in a bus in ./outing, and
// those for a train in ./rigs/rail.
import type { Actor } from '@/lib/street/model';
import type { Leg as Part, Means, Outing } from '@/lib/street/people/town/outing';
import { EDGE } from '@/lib/street/land';
import { edgeAt, PLATFORM, spotAt } from '@/lib/street/town/rail';
import type { Train, Way } from '@/lib/street/trains';
import { aim, hash } from './framing';
import { outingOffers, type Leg, type Pace } from './outing';
import * as rigs from './rigs';
import { atVangede, Shown } from './shown';
import { Subject, type Offer, type Stage } from './stage';
import { isHome, MUST, tripOffers, worthOf, worths } from './trips';
import { outskirts } from './viewpoints';

// What each part of a trip in a bus is to ./outing.
const parts: Partial<Record<Part, Leg>> = {
  waiting: 'waiting', riding: 'riding', 'walking there': 'arriving', inside: 'shopping', 'walking back': 'leaving', 'waiting there': 'waiting', 'riding home': 'returning',
};
// How good each part is to begin with somebody: at the door, for the whole of it is to be told,
// or on the way home, which ends in front of a house with somebody getting out and going in.
// Nobody is chosen who walks home, unless one has told how they went and they are nearly there.
const begins: Record<Part, number> = {
  'getting in': 9, 'riding home': 8, 'walking back': 7.5, riding: 7, parking: 6, 'parking at home': 5.5, 'walking there': 5, 'to the stop': 3.5, waiting: 3, inside: 2, 'waiting there': 2,
  'walking home': 0,
};
const LAST = 7.5;
// For how many seconds one goes along with somebody who only walks, or rides. After that
// anybody who is better to begin with may take over, and one looks in on them again later.
const ENOUGH: Partial<Record<Part, number>> = { 'walking there': 55, 'walking back': 55, 'walking home': 55, riding: 150, 'riding home': 150 };
// While they only wait or are inside, somebody else may take over who is this much better to
// begin with. Else one stays with them until they are home.
const dull: ReadonlySet<Part> = new Set(['to the stop', 'waiting', 'waiting there', 'inside']), LOYAL = 2.5;
// What somebody loses who was the star not long ago, and who goes by what the last one went by.
// And what somebody has over the others who was left in the shop: how do they get home?
// Whoever is at the station or the Lidl already has a little more to show than somebody on the way.
const KNOWN = 4, ALIKE = 2.5, OPEN = 1, THERE = 2;
// How long somebody on the way may be in one place, in seconds: longer than at any light.
const STUCK = 75;
// What the shots of a bus are worth next to the long takes.
const LESS = 9;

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
  // Their trip. They have another name after a ride between the square and the town, and it is
  // the same trip.
  private trip?: Outing;
  // Since when they have been where they are.
  private stands?: { x: number; z: number; t: number };
  // Since when one has been with them in this part of it.
  private goes?: { leg: Part; t: number };
  // Who were it before, what they went by, and whether there is no more to tell of them.
  private readonly told: { trip: Outing; key: string; by: Means; done: boolean }[] = [];

  constructor(private readonly shown = new Shown()) {}

  forget() {
    this.star = this.trip = this.stands = this.goes = undefined;
    this.told.length = 0;
  }

  // The trip that is told, if there is any.
  private errand({ outings, t }: Stage) {
    const { told, stands } = this, star = outings?.find((one) => one === this.trip) ?? outings?.find(({ key }) => key === this.star);
    if (star && (!stands || dull.has(star.leg) || Math.hypot(star.x - stands.x, star.z - stands.z) > 3 || t < stands.t)) this.stands = { x: star.x, z: star.z, t };
    // Whoever gets nowhere may do that without a camera.
    const now = star && t - this.stands!.t < STUCK ? star : undefined, latest = told[told.length - 1];
    if (star) {
      this.star = star.key;
      this.trip = star;
      if (latest) {
        latest.key = star.key;
        latest.done ||= !now || isHome(star);
      }
      if (this.goes?.leg !== star.leg || t < this.goes.t) this.goes = { leg: star.leg, t };
    }
    const enough = !!now && worthOf(now) < MUST && t - this.goes!.t > (ENOUGH[now.leg] ?? Infinity);
    if (now && !dull.has(now.leg) && !enough) return now;
    let best = now, most = now ? begins[now.leg] + (enough ? 0 : LOYAL) : 0;
    if (outings) for (const one of outings) {
      if (one === star && !now) continue;
      const before = told.find(({ trip, key }) => trip === one || key === one.key), open = !!before && !before.done;
      const least = open && one.leg === 'walking home' && isHome(one) ? LAST : begins[one.leg];
      const worth = least && least + (one === now || !before ? 0 : open ? OPEN : -KNOWN) - (one !== now && !open && latest?.by === one.by ? ALIKE : 0) + (atVangede(one.x, one.z) ? THERE : 0) + (hash(one.who) % 100) / 400;
      if (one !== now && worth > most) [best, most] = [one, worth];
    }
    if (best && best !== star) {
      const again = told.findIndex(({ trip }) => trip === best);
      if (again >= 0) told.splice(again, 1);
      told.push({ trip: best, key: best.key, by: best.by, done: false });
      if (told.length > 5) told.shift();
    }
    if (best !== star) this.stands = this.goes = undefined;
    this.star = best?.key;
    this.trip = best;
    return best;
  }

  offers(stage: Stage, offers: Offer[], paceOf: PaceOf) {
    const one = this.errand(stage), leg = one && parts[one.leg];
    if (one) {
      offers.push(...tripOffers(stage, one, paceOf, this.shown));
      if (leg && (one.by === 'bus' || leg === 'shopping')) for (const offer of outingOffers(stage, { leg, person: one.key, bus: one.ride }, paceOf)) {
        const { about, heat } = offer, them = about === one.key || about === one.ride;
        offers.push({ ...offer, about: them ? one.key : about, heat: them ? heat - LESS : heat, where: one.x < EDGE ? one : undefined });
      }
    }
    // A 164 with nobody on it whom one knows is worth a look too, but no more than one.
    else for (const { town, x, z } of stage.trips) if (town && x < EDGE) {
      for (const offer of outingOffers(stage, { leg: 'returning', person: '', bus: town.key }, paceOf)) offers.push({ ...offer, story: false, where: { x, z } });
    }
    if (!one || worthOf(one) < MUST) this.trains(stage, offers, TRAIN);
  }

  // What cannot wait: a train comes in, and everything there is ready for a camera.
  // Or the star is where one must not miss them, while the camera is somewhere else.
  urgent(stage: Stage, offers: Offer[], paceOf?: PaceOf) {
    const one = this.errand(stage);
    if (!one || worthOf(one) < MUST) this.trains(stage, offers, COMES, true);
    else if (paceOf && (!stage.near || stage.near(one.x, one.z))) for (const offer of tripOffers(stage, one, paceOf, this.shown)) offers.push({ ...offer, hot: true });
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
        offers.push({ rig: name, family, about: 'train:' + train.id, heat: heat - 4 * i, hot: only, story: !only, where: platform, make });
      });
    }
  }

  // Where to get ready for what comes next out there, or nothing: a train, before it is in
  // sight.
  soon(stage: Stage) {
    const { rail, near } = stage;
    if (!rail || near?.(platform.x, platform.z)) return;
    const one = this.errand(stage);
    if (one && worthOf(one) >= MUST) return;
    for (const way of ways) {
      const due = rail.due(way);
      if (due > SOON[0] && due < SOON[1]) return platform;
    }
  }

  // The star, if they are out in the town and on their way there.
  out(stage: Stage, paceOf: PaceOf): Star | undefined {
    const one = this.errand(stage);
    if (!one || one.x > EDGE || !worths[one.leg] || dull.has(one.leg)) return;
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
