// What people think and say, in a bubble over their heads. Only whoever the camera is with has
// one, and whoever they talk to: nobody could read more than that. The parts are in ./talk/:
//
//   lines/       the words: world.ts, life.ts and things.ts are thoughts for any time, moments.ts
//                those for when something is going on, dialogs.ts and company.ts what two say
//   decks.ts     a pile of them that is gone through before anything comes again
//   moments.ts   which of the moments somebody is in the middle of
//   voices.ts    who says what now, and when the next one is
//   words.ts     a line in words, how fast they come and how long it stays
//   letters.ts   the small letters, and where the lines break
//   place.ts     where on the picture somebody's head is, and where the bubble goes
//   bubble.ts    a cloud for what is thought, a box with a tail for what is said
//
// How the lines are written: docs/TALK.md.
import type { Frame } from '@/lib/shared/pixel';
import type { People } from './people';
import { DO, outdoors } from './people/person';
import { remaining } from './people/way';
import type { Chat } from './camera';
import type { Actor } from './model';
import type { Camera } from './render';
import { Bubble, type Said } from './talk/bubble';
import { headOf, H, unreadable, W } from './talk/place';
import { Voices, type Heard } from './talk/voices';

export { Bubble, Voices };
export type { Heard, Speech } from './talk/voices';
export type { Said };

// All of it together, for lib/street/street.ts: one for each street.
export class Talks {
  readonly voices: Voices;
  private readonly bubble = new Bubble();
  private readonly pairs: Chat[] = [];
  private t = 0;
  private far = false;
  private readonly out = new Set<string>();

  constructor(seed: number) {
    this.voices = new Voices(seed);
  }

  // Once a frame, when it is known whom the camera is with in it.
  step(heard: Omit<Heard, 'people' | 'floor' | 'far'> & { own?: boolean }, camera?: Camera, population?: Pick<People, 'list' | 'scene'>) {
    const { about, actors } = heard, actor = about && camera ? actors.find(({ key }) => key === about) : undefined;
    this.t = heard.t;
    // No picture came: it is as far as it was.
    if (actor) this.far = unreadable(actor, camera!) || (!heard.own && !shown(actor, camera!));
    this.voices.step({ ...heard, far: this.far, people: population?.list, floor: population?.scene });
  }

  draw(frame: Frame, camera: Camera, actors: readonly Actor[], own: boolean) {
    const { speech } = this.voices;
    if (!speech) return;
    this.bubble.draw(frame, camera, speech, actors.find(({ key }) => key === speech.who), own && speech.who === this.voices.with, this.t);
  }

  // The same for a picture that somebody else puts together.
  tell(camera: Camera, actors: readonly Actor[], own: boolean) {
    const { speech } = this.voices;
    return speech && this.bubble.tell(camera, speech, actors.find(({ key }) => key === speech.who), own && speech.who === this.voices.with, this.t);
  }
  forget() {
    this.bubble.forget();
  }

  get talking() {
    return this.voices.talking;
  }
  get eager() {
    return this.voices.eager;
  }

  // Who stands and talks to whom, for a camera that looks for something to listen to.
  chats(people: People['list'] = []) {
    this.pairs.length = 0;
    if (this.voices.listens) for (const p of people) if (p.state === DO.chat && p.friend > p.index && people[p.friend].state === DO.chat)
      this.pairs.push({ a: p.body.key, b: people[p.friend].body.key, since: p.since, until: p.until });
    return this.pairs;
  }

  // How far somebody has to go before they are gone.
  left(key: string, people: People['list'] = []) {
    const p = people.find(({ body }) => body.key === key);
    return !p || p.state === DO.chat ? undefined : !outdoors(p) || p.state === DO.enter ? 0 : p.state === DO.walk ? remaining(p) : undefined;
  }

  // Those who are out with somebody, by name: they have something to say on the way.
  company(people: People['list'] = []) {
    this.out.clear();
    if (this.voices.listens) for (const p of people) {
      const other = people[p.leader >= 0 ? p.leader : p.follower];
      if (other && outdoors(p) && outdoors(other) && Math.hypot(p.x - other.x, p.z - other.z) < 2.5) this.out.add(p.body.key);
    }
    return this.out;
  }
}
// Whether their head is well in the picture, with room for a bubble over it.
function shown(actor: Actor, camera: Camera) {
  const { x, y, far } = headOf(actor, camera);
  return far > 0.4 && x > 0.1 * W && x < 0.9 * W && y > 0.12 * H && y < 0.8 * H;
}
