// Two people who stand and talk, and the shots for that. What they say is in lib/street/talk.ts,
// and waits for the camera.
import { EDGE } from '@/lib/street/land';
import type { Pace } from './outing';
import * as rigs from './rigs';
import { Subject, type Offer, type Stage } from './stage';

// Somebody may be on their way when it begins, so they must stay for a few seconds more.
const STAYS = 2.6;
// How much there is to hear. More than in anybody who only goes by, and less than in a siren.
const HEAT = 49;

export function chatOffers({ t, chats = [], actors }: Stage, offers: Offer[], paceOf: (key: string) => Pace | undefined) {
  for (const { a, b, since, until } of chats) {
    if (until - t < STAYS) continue;
    const one = actors.find(({ key }) => key === a), other = actors.find(({ key }) => key === b);
    if (!one || !other) continue;
    const { x, z } = one, where = x < EDGE ? { x, z } : undefined, about = 'chat:' + a + ':' + since.toFixed(1);
    const add = (rig: 'gossip' | 'confidant', heat: number, who: typeof one, whom: typeof one) => offers.push({
      rig, family: rig === 'gossip' ? 'tripod' : 'inside', about, heat, hot: true, where,
      make: (salt) => rigs[rig](subject(who), subject(whom), salt),
    });
    const subject = (actor: typeof one) => {
      const pace = paceOf(actor.key!);
      return new Subject(actor, pace?.vx, pace?.vz);
    };
    add('gossip', HEAT, one, other);
    add('confidant', HEAT - 1, one, other);
    add('confidant', HEAT - 1, other, one);
  }
}
