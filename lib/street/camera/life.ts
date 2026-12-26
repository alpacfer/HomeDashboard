// Everybody else, on the square and out in the town: whoever drives, cycles or walks by, who
// parks or backs out of a drive, who stands at a front door and who crosses the road. They are
// followed for as long as they go on.
import { EDGE } from '@/lib/street/land';
import type { Actor } from '@/lib/street/model';
import { centres, roads, zebras } from '@/lib/street/town';
import { garden, homeAt } from './flights';
import { Focus } from './focus';
import { hash } from './framing';
import type { Pace } from './outing';
import { doorstep, lampPost, longLens, ridge, type Mover } from './posts';
import { perch, type Post } from './rigs/perch';
import { voyage, type Opening } from './rigs/voyage';
import type { Shown } from './shown';
import { sightOffers } from './sights';
import { vistaOffers } from './vistas';
import { clamp, mix, part, Subject, type Offer, type Rig, type Stage } from './stage';
import { at, markOf, staysOn, type Near } from './ways';

export type Trace = Mover & { actor: Actor };
type PaceOf = (key: string) => Pace | undefined;

const families: Record<Opening, Rig['family']> = { along: 'behind', aloft: 'above', close: 'low' };
// How long a take of them is, at least and at most.
const LASTS = [30, 46] as const;
// And of whoever goes where the film wants to go: all the way, if they do.
const RIDES = 85;
// What it is worth that they are out with somebody, and talk. Then how much there is to see in
// somebody who only goes by, in somebody who parks or backs out,
// and in somebody at their own front door.
const COMPANY = 9;
const PLAIN = 31, PARKS = 45, DOOR = 43, CROSSES = 35;
// They must be there for so many seconds more, by what they go by.
const STAYS = 15;

const crossingsOut = [centres.station, centres.lidl, ...zebras.map((d) => at({ road: 'avenue', d }))];
const none: Rig = { name: 'none', family: 'tripod', length: 0, at: () => undefined };
// The middle of the road is no place to park.
const offRoad = ({ away, road }: Near) => away > roads[road].half[0] + 0.6;
// Of all who are far from the camera only every so manieth is looked at, others each time.
const SOME = 3, OTHERS = 20;

export function lifeOffers(stage: Stage, traces: Iterable<Trace>, offers: Offer[], paceOf: PaceOf, shown: Shown) {
  const { near } = stage, turn = Math.floor(stage.t / OTHERS);
  for (const trace of traces) {
    const { actor, x, z, vx, vz } = trace, { kind, key = '', queued, guided, parentKey } = actor, speed = Math.hypot(vx, vz), town = x < EDGE;
    if (parentKey || queued || (town && near && !near(x, z) && (hash(turn) + key.charCodeAt(key.length - 1)) % SOME)) continue;
    const mark = town ? markOf(trace) : undefined;
    const foot = kind === 'walker', slow = kind === 'car' && speed < 3.6, where = town ? { x, z } : undefined;
    const add = (rig: string, family: Rig['family'], heat: number, make: (salt: number) => Rig) => offers.push({ rig, family, about: key, heat, where, make });
    const focus = () => new Focus(new Subject(actor, vx, vz)), long = (opening: Opening, heat: number) => add(opening, families[opening], heat, (salt) =>
      voyage(focus(), salt, { opening, length: stage.rides && town && speed > 3 ? RIDES : mix(...LASTS, part(salt, 41)), unseen: shown.unseen, seen: shown.seen }));
    const post = (name: Post['name'], family: Rig['family'], heat: number, find: (salt: number) => Post | undefined) => add(name, family, heat, (salt) => {
      const place = find(salt);
      return place ? perch(place, focus(), salt) : none;
    });

    const home = town && foot && speed > 0.3 ? homeAt(trace) : undefined;
    if (home) {
      post('doorstep', 'tripod', DOOR, (salt) => doorstep(trace, home.door, salt));
      if (!guided) add('garden', 'flight', DOOR - 3, (salt) => garden(home, salt, false, focus()));
    }
    // Whoever creeps along off the road looks for a place, or backs out of one.
    if (town && slow && speed > 0.35 && offRoad(mark!)) {
      long('close', PARKS);
      long('aloft', PARKS - 1);
      long('along', PARKS - 3);
      post('lamp', 'tripod', PARKS - 1, (salt) => lampPost(trace, salt));
      continue;
    }
    if (guided || speed < (foot ? 0.6 : kind === 'bike' ? 2 : 3) || !staysOn(trace, STAYS, mark)) continue;
    const more = (actor.signal ? 3 : 0) + (actor.cargo ? 7 : 0) + (kind === 'bus' ? 4 : 0) + clamp((speed - 9) / 6) * 3 - (foot ? 3 : 0) + (stage.company?.has(key) ? COMPANY : 0);
    long('along', PLAIN + more);
    long('aloft', PLAIN - 1 + more);
    long('close', PLAIN - 1 + more - (kind === 'bus' ? 5 : 0));
    if (!town) continue;
    const crosses = foot && crossingsOut.some((one) => Math.hypot(one.x - x, one.z - z) < 13);
    post('lamp', 'tripod', crosses ? CROSSES : PLAIN - 7 + more, (salt) => lampPost(trace, salt));
    if (foot) continue;
    post('lens', 'tripod', PLAIN - 7 + more, (salt) => longLens(trace, salt));
    post('ridge', 'tripod', PLAIN - 8 + more, (salt) => ridge(trace, salt, stage.space));
  }
  // And what one flies past, whoever is there.
  offers.push(...sightOffers, ...vistaOffers);
}
