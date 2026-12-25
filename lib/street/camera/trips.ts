// Somebody sets out from their front door and comes home again, by whatever they go by, and
// the camera is with them all the way: into the car, down the drive, along the avenue, round
// the car park, in at the shop, and the whole of it back. This lists the shots there are for
// where they are on it. Whom to stay with is decided in ./abroad.
//
// A long take goes on with them from one thing into the next, since it is told who they are
// and not what they sit in.
import type { Actor } from '@/lib/street/model';
import type { Leg, Outing as Errand } from '@/lib/street/people/town/outing';
import { EDGE } from '@/lib/street/land';
import { homes, lidl } from '@/lib/street/town';
import { garden } from './flights';
import { Focus, type Who } from './focus';
import { doorstep, fromTheirCar, lampPost, longLens, ridge, type Mover } from './posts';
import type { Pace } from './outing';
import { perch, type Post } from './rigs/perch';
import { voyage, type Opening } from './rigs/voyage';
import type { Shown } from './shown';
import { mix, part, Subject, type Offer, type Rig, type Stage } from './stage';

// How much there is to see in each part of a trip. What one must not miss is worth more than
// the way in between: how they get in, where they leave the car, and who opens the door.
export const worths: Record<Leg, number> = {
  'to the stop': 38, waiting: 30, 'getting in': 64, riding: 56, parking: 66, 'walking there': 60, inside: 0,
  'walking back': 58, 'waiting there': 30, 'riding home': 53, 'parking at home': 66, 'walking home': 64,
};
// From this on somebody is worth coming back for, whatever else is on.
export const MUST = 60;
// But whoever goes the whole way on foot only walks, for minutes, until they come to a door.
const WALKS = 46, BY_A_DOOR = 70;
type Way = Pick<Errand, 'leg' | 'x' | 'z' | 'home'>;
const isBy = (one: Way, door: { x: number; z: number } | undefined, reach = BY_A_DOOR) => !!door && Math.hypot(one.x - door.x, one.z - door.z) < reach;
export const isHome = (one: Way) => one.leg === 'parking at home' || (one.leg === 'walking home' && (!one.home || isBy(one, one.home)));
export const worthOf = (one: Way) => {
  const walks = one.leg === 'walking there' ? !isBy(one, lidl.door) && !isBy(one, one.home, 25) : one.leg === 'walking home' && !isHome(one);
  return walks ? Math.min(WALKS, worths[one.leg]) : worths[one.leg];
};
// How close to a door somebody is as good as inside, in metres.
const AT_THE_DOOR = 2.5;
// How long a take is, by how it begins: at least and at most.
const LASTS: Record<Opening, readonly [number, number]> = { along: [26, 44], aloft: [24, 42], close: [22, 38] };
const families: Record<Opening, Rig['family']> = { along: 'behind', aloft: 'above', close: 'low' };

// Who somebody is, by their trip or the name that it goes by now: themselves, or what they are
// in or on. The name is another one after a ride between the square and the town.
export const whoIs = (trip: Errand | string): Who => ({ outings, actors }) => {
  const key = typeof trip === 'string' ? trip : trip.key, one = outings?.find((outing) => outing === trip) ?? outings?.find((outing) => outing.key === key);
  return one && actors.find((actor) => actor.key === (one.ride ?? one.key));
};
const none: Rig = { name: 'none', family: 'tripod', length: 0, at: () => undefined };

export function tripOffers(stage: Stage, one: Errand, paceOf: (key: string) => Pace | undefined, shown: Shown): Offer[] {
  const who = whoIs(one), actor = who(stage), offers: Offer[] = [], heat = worthOf(one);
  if (!actor || !heat) return offers;
  const { vx, vz } = paceOf(actor.key!) ?? { vx: 0, vz: 0 }, mover: Mover = { x: actor.x, z: actor.z, vx, vz }, speed = Math.hypot(vx, vz), where = actor.x < EDGE ? { x: actor.x, z: actor.z } : undefined;
  const focus = () => new Focus(new Subject(actor, vx, vz), who);
  const add = (rig: string, family: Rig['family'], more: number, make: (salt: number) => Rig) => offers.push({ rig, family, about: one.key, heat: heat + more, story: true, where, make });
  const long = (opening: Opening, more: number) => add(opening, families[opening], more, (salt) =>
    voyage(focus(), salt, { opening, length: mix(...LASTS[opening], part(salt, 41)), unseen: shown.unseen, seen: shown.seen, holds: true }));
  const post = (name: Post['name'], family: Rig['family'], more: number, find: (salt: number) => Post | undefined) => add(name, family, more, (salt) => {
    const at = find(salt);
    return at ? perch(at, focus(), salt) : none;
  });

  // It is too late for whoever is on their way in at a door.
  const door = one.leg === 'walking there' ? lidl.door : one.leg === 'walking home' ? one.home : undefined;
  if (door && actor.guided && speed > 0.25 && Math.hypot(actor.x - door.x, actor.z - door.z) < AT_THE_DOOR) return offers;
  const waits = one.leg === 'waiting' || one.leg === 'waiting there', foot = actor.kind === 'walker';
  // Whoever stands at the stop is looked at now and then, but not for long.
  if (waits) {
    add('along', 'behind', 0, (salt) => voyage(focus(), salt, { opening: 'along', length: 13 + 5 * part(salt, 42), unseen: shown.unseen, seen: shown.seen }));
    return offers;
  }
  long('along', 2);
  long('aloft', 1);
  long('close', actor.kind === 'bus' ? -4 : 1);
  if (!where) return offers;
  if (!foot && speed > 3) {
    post('lamp', 'tripod', 0, (salt) => lampPost(mover, salt));
    post('ridge', 'tripod', -1, (salt) => ridge(mover, salt, stage.space));
    post('lens', 'tripod', 0, (salt) => longLens(mover, salt));
  }
  if (one.leg === 'parking' || one.leg === 'walking there' || one.leg === 'walking back') post('lamp', 'tripod', 2, (salt) => lampPost(mover, salt));
  const { home, own } = one, car = own ? stage.actors.find(({ key }: Actor) => key === own) : undefined;
  if (car && foot && (one.leg === 'walking there' || one.leg === 'walking back' || one.leg === 'getting in')) post('boot', 'inside', 7, (salt) => fromTheirCar(mover, car, salt));
  if (home) {
    const near = Math.hypot(home.x - actor.x, home.z - actor.z);
    if (near < 40 && one.leg !== 'riding') post('doorstep', 'tripod', 5, (salt) => doorstep(mover, home, salt));
    const house = foot && near < 14 ? homes.find(({ door }) => Math.hypot(door.x - home.x, door.z - home.z) < 1) : undefined;
    // Up and away over the roof as they set out, or down to the door as they come.
    if (house) add('garden', 'flight', one.leg === 'walking home' ? -2 : 1, (salt) => garden(house, salt, false, focus()));
  }
  return offers;
}
