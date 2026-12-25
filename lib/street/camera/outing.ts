// Somebody goes shopping at the Lidl, and the camera goes along: with the bus up the avenue,
// over the crossing and in at the door, and home again. This lists the shots there are for
// each part of the way. The director in ./director chooses among them as among all others,
// but does not tire of the one it is about.
import type { Actor } from '@/lib/street/model';
import { EDGE } from '@/lib/street/land';
import { lidl } from '@/lib/street/town';
import * as rigs from './rigs';
import { Subject, type Rig, type Stage } from './stage';
import type { Offer } from './stories';

// Where they are on it, who they are and what they ride in, by the names of their actors.
export type Leg = 'waiting' | 'riding' | 'arriving' | 'shopping' | 'leaving' | 'returning' | 'home';
export type Outing = { leg: Leg; person: string; bus?: string };

// How fast somebody goes, if that is known.
export type Pace = { vx: number; vz: number };
type Shot = 'escort' | 'drone' | 'mast' | 'roof' | 'seat' | 'chase' | 'lead' | 'overhead' | 'trackside' | 'stroll' | 'portrait' | 'eyes';
const families: Record<Shot, Rig['family']> = {
  escort: 'flight', drone: 'above', mast: 'tripod', roof: 'low', seat: 'inside', chase: 'behind', lead: 'behind', overhead: 'above', trackside: 'tripod',
  stroll: 'behind', portrait: 'behind', eyes: 'inside',
};
// How much there is to see in each, on the way there. On the way home it is less of a story.
const RIDE = 58, HOME = 30, WALK = 60;
// How near the door the place itself is worth a look, and how near the bus must be to it.
const DOOR = 22, COMING = 60;

export function outingOffers(stage: Stage, { leg, person, bus }: Outing, paceOf: (key: string) => Pace | undefined): Offer[] {
  const offers: Offer[] = [], find = (key?: string) => (key ? stage.actors.find((a) => a.key === key) : undefined);
  const follow = (rig: Shot, actor: Actor, heat: number) => {
    const { vx, vz } = paceOf(actor.key!) ?? { vx: 0, vz: 0 };
    offers.push({ rig, family: families[rig], about: actor.key!, heat, story: true, make: (salt) => rigs[rig](new Subject(actor, vx, vz), salt) });
  };
  const place = (name: string, heat: number) => {
    const one = rigs.settings.find((s) => s.name === name)!;
    offers.push({ rig: name, family: 'tripod', about: name, heat, story: true, make: (salt) => rigs.setting(one, salt) });
  };
  const onFoot = find(person), ridden = find(bus);
  const door = (a: Actor) => Math.hypot(a.x - lidl.door.x, a.z - lidl.door.z);

  if ((leg === 'riding' || leg === 'returning') && ridden) {
    const heat = leg === 'riding' ? RIDE : HOME, { vx, vz } = paceOf(ridden.key!) ?? { vx: 0, vz: 0 }, speed = Math.hypot(vx, vz);
    // On the square the ordinary shots of a bus will do. From above there is nothing in the way.
    const out = ridden.x < EDGE + 40;
    if (speed > 2.5) {
      follow('roof', ridden, heat - 3);
      follow('seat', ridden, heat - 1);
      follow('chase', ridden, heat - 8);
      follow('lead', ridden, heat - 10);
      follow('overhead', ridden, heat - 10);
    }
    if (!out) return offers;
    follow('drone', ridden, heat + 3);
    if (speed > 2.5) follow('escort', ridden, heat + 4);
    if (speed > 5) {
      follow('trackside', ridden, heat - 4);
      if (rigs.hasMast(ridden)) follow('mast', ridden, heat + 1);
    }
    if (leg === 'riding' && door(ridden) < 2 * COMING && door(ridden) > COMING) place('corner', heat + 6);
  } else if ((leg === 'arriving' || leg === 'leaving') && onFoot) {
    follow('stroll', onFoot, WALK);
    follow('portrait', onFoot, WALK - 5);
    follow('eyes', onFoot, WALK - 3);
    if (leg === 'arriving' && door(onFoot) < DOOR) place('tower', WALK + 4);
  } else if (leg === 'waiting' && onFoot) follow('portrait', onFoot, 30);
  else if (leg === 'shopping') {
    // A look at the place, and then back to the square until they come out.
    for (const name of ['park', 'trolleys']) place(name, 24);
  }
  return offers;
}
