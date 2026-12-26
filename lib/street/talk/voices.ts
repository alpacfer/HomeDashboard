// Who says what now. It follows whoever the camera is with, and most of the time nobody says
// anything: about every two minutes there is one thing to hear, a whole dialog or one thought.
// Two who talk come first, so for a while only they are waited for, and after that whoever the
// camera is with thinks of something. Two who have stopped for a chat stay until it has been said.
import type { ConditionKind } from '@/lib/data/weather';
import type { Actor } from '@/lib/street/model';
import { DO, outdoors, type Person } from '@/lib/street/people/person';
import type { Talk } from '@/lib/street/people/scene';
import { remaining } from '@/lib/street/people/way';
import { isChild } from '@/lib/street/who';
import { Deck, dialogsOf, linesOf } from './decks';
import { afterwards, children, strangers } from './lines/company';
import { dialogs } from './lines/dialogs';
import { life } from './lines/life';
import { moments } from './lines/moments';
import { things } from './lines/things';
import { world } from './lines/world';
import { moodOf, type Moment } from './moments';
import { lasts, lineOf, type Line } from './words';

// What is in the air: `who` by the name of the actor, and `age` seconds since the first word.
export type Speech = { who: string; line: Line; kind: 'say' | 'think'; age: number };
export type Heard = {
  t: number;
  actors: readonly Actor[];
  // Whom the camera is with, or nobody: then nobody says anything new.
  about?: string;
  // Whether they are too far off for anybody to read it.
  far?: boolean;
  // Whether the camera has come to them and will stay. Before that nobody begins, and two who
  // have stopped to talk wait for it.
  ready?: boolean;
  night: boolean;
  weather?: ConditionKind;
  people?: readonly Person[];
  // Where it is left for them who has the word.
  floor?: { talk?: Talk };
};
type Said = { who: string; line: Line; kind: 'say' | 'think'; began: number; lasts: number; mood?: Moment };
type Dialog = { turns: readonly string[]; next: number; a: Person; b: Person; strange: boolean };

// How long after the camera has come to somebody they begin.
const FIRST = 0.5, SOON = 0.3;
// For how long two people talk at the most before anybody hears them.
const PATIENT = 45;
// From the end of one thing to when two may talk again, at least and how much more, and how much
// later than that somebody may think of something. Then the same for the first one of all.
const QUIET = [75, 40] as const, THINKS = 25, BEGINS = [15, 20] as const;
// How often a thought is said out loud.
const ALOUD = 0.15;
// How near the two of them are, and how far apart they have lost each other.
const NEAR = 3, LOST = 6;
// Between one who speaks and the other, and what is left of a chat for a wave.
const BREATH = 0.12, WAVE = 1.4;

export class Voices {
  private said?: Said;
  private dialog?: Dialog;
  private about?: string;
  // When the next one is due, and from when on whoever the camera is with now may begin.
  private due = Infinity;
  private next = Infinity;
  private last = -Infinity;
  // Of which chat all has been said, and whether they had never met.
  private done = '';
  private wonders = false;
  private readonly any: Deck<string>;
  private readonly at: Record<Moment, Deck<string>>;
  private readonly known: Deck<readonly string[]>;
  private readonly unknown: Deck<readonly string[]>;
  private readonly small: Deck<readonly string[]>;
  private readonly after: Deck<string>;

  // `often` is for whoever wants to see a lot of them in a short time: see scripts/street-film.mjs.
  constructor(seed: number, private readonly random = dice(seed), public often = false) {
    this.any = new Deck([world, life, things].flatMap(linesOf), random);
    this.at = Object.fromEntries(Object.entries(moments).map(([name, text]) => [name, new Deck(linesOf(text), random)])) as Record<Moment, Deck<string>>;
    this.known = new Deck(dialogsOf(dialogs), random);
    this.unknown = new Deck(dialogsOf(strangers), random);
    this.small = new Deck(dialogsOf(children), random);
    this.after = new Deck(linesOf(afterwards), random);
  }

  // What there is to see of it.
  get speech(): Speech | undefined {
    const { said, last } = this;
    if (!said) return;
    return { who: said.who, line: said.line, kind: said.kind, age: last - said.began };
  }
  // Whom the camera is with.
  get with() {
    return this.about;
  }
  // Whether something is due to be said, so that a camera that has come to somebody had better stay.
  get eager() {
    return !this.said && this.last >= this.due;
  }
  // Whether two who talk would be heard now: until then no camera has to look for them.
  get listens() {
    return !this.dialog && this.last >= this.due;
  }
  // Whether a camera had better stay for the end of it.
  get talking() {
    return !!this.speech;
  }

  step(heard: Heard) {
    const { t, about, actors, floor, ready = true } = heard;
    if (t < this.last || t - this.last > 1) this.forget(t, floor);
    this.last = t;
    if (this.dialog) {
      this.goOn(this.dialog, heard);
      if (this.dialog) {
        this.about = about;
        return;
      }
    }
    const { said } = this;
    if (said) {
      // To the end, wherever they and the camera have got to: only whoever is knocked over has
      // something else on their mind.
      const hit = said.mood !== 'hurt' && heard.people?.some((p) => p.body.key === said.who && p.state === DO.hurt);
      if (!hit && t - said.began < said.lasts) return;
      this.said = undefined;
      this.rest(t);
      return;
    }
    if (about !== this.about) {
      this.about = about;
      this.wonders = false;
      this.next = t + FIRST;
    }
    if (!about) return;
    const person = heard.people?.find((p) => p.body.key === about);
    if (person?.state === DO.chat && !ready && t >= this.due) this.keep(person, heard);
    if (!ready) this.next = Math.max(this.next, t + SOON);
    if (!ready || heard.far || t < this.next || (person && !stays(person))) return;
    if (this.wonders) this.due = t - THINKS;
    if (t < this.due) return;
    if (!this.wonders && person && this.meet(person, heard)) return;
    if (t < this.due + (this.often ? 0 : THINKS)) return;
    const actor = actors.find((one) => one.key === about);
    if (actor) this.think(actor, person, heard);
  }

  // The camera is on its way to two who talk: they do not part before it has come.
  private keep(p: Person, { t, floor, people }: Heard) {
    const other = people![p.friend];
    if (!floor || !other || t - p.since > PATIENT || this.done === chatOf(p)) return;
    floor.talk = { speaker: p.index, listener: other.index, until: t + 1 + WAVE, last: false };
  }

  private think(actor: Actor, person: Person | undefined, heard: Heard) {
    const { random } = this, mood = moodOf(actor, person, heard);
    const moment = random() < mood.often ? mood.of[Math.floor(random() * mood.of.length)] : undefined;
    const text = this.wonders ? this.after.next() : (moment ? this.at[moment] : this.any).next();
    this.say(actor.key!, text, !this.wonders && (moment === 'phone' || (moment !== 'hurt' && random() < ALOUD)) ? 'say' : 'think', heard.t, moment);
    this.wonders = false;
  }

  private say(who: string, text: string, kind: Said['kind'], t: number, mood?: Moment, answered = false) {
    const line = lineOf(text);
    this.said = { who, line, kind, began: t, lasts: lasts(line, answered), mood };
  }

  // Begins to talk to whoever they have stopped for, or are out with.
  private meet(p: Person, heard: Heard) {
    const { people, t } = heard, chat = p.state === DO.chat, key = chatOf(p);
    const other = people![chat ? p.friend : p.leader >= 0 ? p.leader : p.follower];
    if (!other || !stays(other) || p.state === DO.hurt || other.state === DO.hurt || away(p, other) > NEAR) return false;
    // Everything there was to say has been said, or they wave already.
    if (chat && (this.done === key || p.until - t < 0.5)) return false;
    if (!chat && (p.body.guided || other.body.guided || !far(p) || !far(other))) return false;
    const small = isChild(p.who) !== isChild(other.who), strange = chat && p.circle !== other.circle;
    const first = small ? isChild(p.who) : this.random() < 0.5;
    const turns = (small ? this.small : strange ? this.unknown : this.known).next();
    this.dialog = { turns, next: 0, a: first ? p : other, b: first ? other : p, strange };
    if (chat) this.done = key;
    this.goOn(this.dialog, heard);
    return true;
  }

  private goOn(dialog: Dialog, { t, floor }: Heard) {
    const { a, b, turns, strange } = dialog, { said } = this;
    const hurt = a.state === DO.hurt || b.state === DO.hurt, lost = hurt || away(a, b) > LOST || gone(a) || gone(b);
    // Whoever is lost, they are read to the end of the line.
    if (said && !hurt && t - said.began < said.lasts + BREATH) return;
    if (lost || dialog.next === turns.length) {
      this.dialog = this.said = undefined;
      if (floor) floor.talk = undefined;
      this.wonders = strange && !lost;
      this.rest(t);
      this.next = t + WAVE + 0.6;
      return;
    }
    const [who, other] = dialog.next & 1 ? [b, a] : [a, b], last = dialog.next === turns.length - 1;
    this.say(who.body.key, turns[dialog.next++], 'say', t, undefined, !last);
    if (floor) floor.talk = { speaker: who.index, listener: other.index, until: t + this.said!.lasts + BREATH + WAVE, last };
  }

  private rest(t: number, [least, more]: readonly [number, number] = QUIET) {
    this.due = t + (this.often ? 3 : least + more * this.random());
  }

  private forget(t: number, floor: Heard['floor']) {
    this.said = this.dialog = this.about = undefined;
    this.next = Infinity;
    this.rest(t, BEGINS);
    this.done = '';
    this.wonders = false;
    if (floor) floor.talk = undefined;
  }
}

// In at a door, or on their way through it: what they say would be left hanging in front of it.
const gone = (p: Person) => !outdoors(p) || p.state === DO.enter;
// Whether there is time to say something before that.
const DOOR = 15, DOORS = 28;
const far = (p: Person) => p.state !== DO.walk || remaining(p) > DOORS;
const stays = (p: Person) => !gone(p) && (p.state !== DO.walk || remaining(p) > DOOR);
const chatOf = (p: Person) => p.index + ':' + p.since;
const away = (a: Person, b: Person) => Math.hypot(a.x - b.x, a.z - b.z);

// Dice of its own, so that what people say changes nothing about where they go.
function dice(seed: number) {
  let state = Math.imul((seed % 1e9) + 4211, 0x9e3779b1) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
