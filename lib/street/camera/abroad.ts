// What goes on out in the town, between the square and the Lidl: who goes there from their
// front door and comes home again, by bus, by car, by bicycle or on foot, and the trains at
// the station. Nobody out there does anything for the camera. So this keeps an eye on all of
// them, and of those who are near the camera it picks one to stay with, their star, from the
// door to the shop and back.
//
// The shots for a star are listed in ./trips, some more for those in a bus in ./outing, and
// those for a train in ./rigs/rail.
import type { Actor } from '@/lib/street/model';
import type { Leg as Part, Means, Outing } from '@/lib/street/people/town/outing';
import { EDGE } from '@/lib/street/land';
import { edgeAt, PLATFORM, spotAt } from '@/lib/street/town/rail';
import type { Train } from '@/lib/street/trains';
import { stopOf } from '@/lib/street/trains/run';
import { aim, hash } from './framing';
import { outingOffers, type Leg, type Pace } from './outing';
import * as rigs from './rigs';
import { atVangede, Shown } from './shown';
import { Subject, type Offer, type Stage } from './stage';
import { isHome, MUST, tripOffers, worthOf } from './trips';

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

// How much there is to see in the coming of a train, for whoever is there, and in a train.
const COMES = 64, TRAIN = 48;
// And in a ride with one, which nothing at the station is better than: how near it is by then, in
// metres, how many seconds there are between two of them, and for how long one waits for it.
const RIDE = 88, BOARDS = 240, RIDES = 1500, SOON = 85, DUE = 240, LATER = 720;
// The shots that go along with it, and are where it is.
const beside: ReadonlySet<string> = new Set(['cab', 'cutting']);
// About the middle of the platform, near the stairs.
const MIDDLE = PLATFORM.to - 34;

export type PaceOf = (key: string) => Pace | undefined;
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
  private errand({ outings, t, near }: Stage) {
    const { told, stands } = this, here = (one: Outing) => !near || near(one.x, one.z), before = outings?.find((one) => one === this.trip) ?? outings?.find(({ key }) => key === this.star);
    // Whom the camera did not go along with is gone.
    const star = before && here(before) ? before : undefined;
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
      if ((one === star && !now) || !here(one)) continue;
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
    else if (paceOf) for (const offer of tripOffers(stage, one, paceOf, this.shown)) offers.push({ ...offer, hot: true });
  }

  // Whether it is worth staying at the station a little longer, or going there: a train into
  // town is due, and nobody has gone along with one for a while.
  expects({ rail }: Stage) {
    const due = rail && this.shown.since('aboard') > RIDES ? rail.due(-1) : Infinity;
    return due < SOON ? 'now' : due < DUE ? 'soon' : due < LATER ? 'later' : undefined;
  }

  private trains(stage: Stage, offers: Offer[], heat: number, only = false) {
    const { rail, near = () => true } = stage;
    if (!rail?.trains.length) return;
    const here = near(platform.x, platform.z);
    for (const train of rail.trains) {
      const { id, way, cars, d, doing } = train, about = 'train:' + id;
      if (here && way < 0 && doing === 'coming' && d - stopOf(way, cars) < BOARDS && this.shown.since('aboard') > RIDES)
        offers.push({ rig: 'aboard', family: 'inside', about, heat: RIDE, hot: only, story: !only, where: platform, goes: true, make: (salt) => rigs.aboard(id, cars, salt) });
      if (only && doing !== 'coming') continue;
      const key = rigs.frontCar(train), actor = stage.actors.find((a) => a.key === key);
      if (!actor || !(here || near(actor.x, actor.z))) continue;
      rigs.shotsOf(train).forEach((shot, i) => {
        const make = (salt: number) => shot(new Subject(actor, ...speedOf(actor, train)), salt), { name, family } = make(0), goes = beside.has(name);
        if (goes || here) offers.push({ rig: name, family, about, heat: heat - 4 * i, hot: only, story: !only, where: goes ? { x: actor.x, z: actor.z } : platform, make });
      });
    }
  }
}

const place = spotAt(MIDDLE, -edgeAt(MIDDLE) + 2), look = spotAt(MIDDLE - 30, 0);
const platform = aim(place.x, place.z, 4, look.x, look.z, 0);
const speedOf = ({ angle }: Actor, { speed }: Train): [vx: number, vz: number] => [speed * Math.cos(angle), speed * Math.sin(angle)];
