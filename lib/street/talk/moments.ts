// Which of the moments in ./lines/moments.ts somebody is in the middle of.
import type { ConditionKind } from '@/lib/data/weather';
import type { Actor } from '@/lib/street/model';
import { DO, type Person } from '@/lib/street/people/person';
import { places } from '@/lib/street/people/places';
import { POSE, isChild, isSenior, loadOf } from '@/lib/street/who';
import type { moments } from './lines/moments';

export type Moment = keyof typeof moments;
export type Sky = { night: boolean; weather?: ConditionKind };
// `only`: there is nothing else to think of just now. `often` is how likely it is that they think
// of one of these, and not of anything at all.
export type Mood = { of: readonly Moment[]; often: number };
const only = (moment: Moment): Mood => ({ of: [moment], often: 1 });

export function moodOf(actor: Actor, person: Person | undefined, { night, weather }: Sky): Mood {
  const of: Moment[] = [], { kind, step = 0, look = 0 } = actor;
  if (kind === 'bus') return { of: ['bus'], often: 0.6 };
  if (kind === 'car') return actor.service && actor.urgent ? only('siren') : { of: ['drive'], often: 0.6 };
  if (kind !== 'bike') {
    if (person?.state === DO.hurt) return only('hurt');
    if (person?.state === DO.watch) return only('watch');
    if (step === POSE.phone) return { of: ['phone'], often: 0.8 };
    if (isChild(look)) return { of: ['child'], often: 0.85 };
    if (isSenior(look)) of.push('old', 'old');
    const load = loadOf(step);
    if (person?.state === DO.kerb) of.push('kerb', 'kerb');
    if (person?.state === DO.visit && places[person.goal]?.kind === 'stop') of.push('stop', 'stop');
    if (load === POSE.box) of.push('pizza', 'pizza', 'pizza');
    if (load === POSE.bag) of.push('bag', 'bag', 'bag');
    if (step >= POSE.eat && step < POSE.sit) of.push('eating', 'eating', 'eating');
    if (step === POSE.sit) of.push('bench');
  } else of.push('cycle', 'cycle');
  if (weather === 'rain' || weather === 'heavy-rain' || weather === 'sleet') of.push('rain');
  if (weather === 'snow') of.push('snow');
  if (weather === 'fog') of.push('fog');
  if (night) of.push('night');
  return { of, often: of.length ? 0.55 : 0 };
}
