// Who makes the plates of a moving camera, and which of them is on screen when.
//
// Every frame orders the plate that will be shown `lead` frames later, from where the
// camera will be by then. The hands, which are workers in the page, make them side by
// side, so no frame waits for its own. A plate that comes too late is skipped, never
// shown late: the camera would stutter. If that keeps happening the plates get
// smaller, and if that does not help either there are no moving shots for a while.
//
// Pure. What a hand is, and how a plate gets there and back, is up to whoever makes
// the crew: components/street-crew.ts for the page, `alone` below for the tools.
import type { Light } from '@/lib/shared/light';
import { plateBytes, plateOf, type Order, type Plate, type PlateMaker, type Soon } from './plate';

export type Hand = {
  // Get ready for the plates of this light, and call `ready` once it is.
  warm(light: Light): void;
  // Make this plate in this memory, and call `delivered` with it.
  make(order: Order, buffer: ArrayBuffer): void;
  // Get a little further with a place that will be cut to, and call `prepared` with this
  // number and whether that was all.
  soon?(place: Soon, number: number): void;
};
// A plate on order, for the moment `time`, and what `note` says about it.
type Job<Note> = { order: Order; time: number; note: Note; hand: number; plate?: Plate };

// Frames between the order and the picture. With three hands each has three frames for a
// plate, and there are two more for the times that everything takes longer.
const LEAD = 5;
// A plate may be shown this part of a frame before its moment, but not later than the
// next one is due. More than half: a picture that slips by one refresh of the screen is half
// a frame off, and would be given now the plate before it and now the one after.
const EARLY = 0.6;
// How much of their time the hands may be at work, for the larger plates to be used.
const BUSY = 0.8;
// What a large plate takes is not a fixed number of small ones: that is 1.8 to 2.4, and depends
// on the light, the weather and the place. So while they are small, a hand with nothing to do
// makes a large one that nobody will see, once in so many plates, and the last few of those say
// it. Where even LEAST times a small one is too much there is no need to ask.
const SAMPLE = 30, SAMPLES = 5, ENOUGH = 3, LEAST = 1.7;
// One late plate in fifteen, over some seconds, is too many.
const LATE = 0.065, PATIENCE = 60;
const FIRST_REST = 60, LONGEST_REST = 1800;

export class Crew<Note> {
  private readonly queue: Job<Note>[] = [];
  // On order, but nobody is waiting for them any more.
  private readonly dropped = new Map<number, Job<Note>>();
  private readonly memory: Record<1 | 2, ArrayBuffer[]> = { 1: [], 2: [] };
  private readonly load: number[];
  private readonly warm: boolean[];
  private readonly alive: boolean[];
  private shown?: Job<Note>;
  private count = 0;
  private night?: boolean;
  // Seconds between two frames, of late, and when the last one was.
  private interval = 1 / 30;
  private looked = -Infinity;
  private late = 0;
  private asked = 0;
  // What a plate takes, in milliseconds, by size. Nothing until one was made.
  private readonly takes: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private size: 1 | 2 = 1;
  // What the large plates took that were only made to know it, the number of the one that is
  // being made, and its memory in between.
  private readonly samples: number[] = [];
  private sampling = 0;
  private spare?: ArrayBuffer;
  // How long the next rest from moving shots is, and the next one from large plates.
  private rest = FIRST_REST;
  private wait = FIRST_REST;
  private restingTo = -Infinity;
  // When a larger plate may be tried again.
  private again = -Infinity;
  // Where will be cut to, with a number for every other place, which hands have been asked
  // to do some more for it, and which have all of it.
  private place?: Soon;
  private number = 0;
  private readonly busy: boolean[];
  private readonly there: boolean[];

  constructor(private readonly hands: readonly Hand[], private readonly lead = LEAD) {
    this.load = hands.map(() => 0);
    this.warm = hands.map(() => false);
    this.alive = hands.map(() => true);
    this.busy = hands.map(() => false);
    this.there = hands.map(() => false);
  }

  // How many seconds after its order a plate will be on screen.
  get ahead() {
    return this.lead * this.interval;
  }

  // Whether a moving shot can start, or go on. The first question about a light that
  // is new to the hands sends them to get ready for it.
  open(light: Light, seconds: number) {
    const night = light === 'night';
    if (this.night !== night) {
      this.night = night;
      this.warm.fill(false);
      this.samples.length = 0;
      this.place = undefined;
      this.forgive();
      this.hands.forEach((hand, i) => this.alive[i] && hand.warm(light));
    }
    if (seconds < this.looked) this.restingTo = this.again = -Infinity;
    return seconds >= this.restingTo && this.warm.some((ready, i) => ready && this.alive[i]);
  }

  // A hand is warm. It may say what a full plate took it while it got there.
  ready(hand: number, milliseconds = 0) {
    this.warm[hand] = true;
    // The first plates of all are slow, and say little about those to come.
    this.forgive(PATIENCE);
    if (milliseconds) this.takes[1] = Math.max(this.takes[1], milliseconds);
    if (!this.fits(1)) this.size = 2;
  }

  // A hand is no more. What it was making is lost.
  lost(hand: number) {
    this.alive[hand] = false;
    // It may have been the one with the sample.
    this.sampling = 0;
    for (let i = this.queue.length - 1; i >= 0; i--)
      if (this.queue[i].hand === hand && !this.queue[i].plate) this.queue.splice(i, 1);
  }

  // Have the hands get ready for a cut to a place that may be far off, a little on each call,
  // and say whether they all are. Between two calls they make the plates that are on order.
  soon(place: Soon) {
    const { camera, light, climate: { kind, wet, cover } } = place, { place: last, busy, there, warm, alive } = this;
    if (!last || last.camera.x !== camera.x || last.camera.z !== camera.z || last.camera.angle !== camera.angle || last.camera.height !== camera.height ||
        last.light !== light || last.climate.kind !== kind || !last.climate.wet !== !wet || !last.climate.cover !== !cover) {
      this.place = { ...place, camera: { ...camera } };
      this.number++;
      there.fill(false);
    }
    this.hands.forEach((hand, i) => {
      if (!alive[i] || !warm[i] || there[i] || busy[i]) return;
      if (!hand.soon) return void (there[i] = true);
      busy[i] = true;
      hand.soon(this.place!, this.number);
    });
    return this.hands.every((_, i) => there[i] || !alive[i] || !warm[i]);
  }

  // What a hand says to that.
  prepared(hand: number, number: number, all: boolean) {
    this.busy[hand] = false;
    if (number === this.number) this.there[hand] = all;
  }

  // The next plates will be late, and that says nothing about how fast the hands are: there
  // was a cut to a place that they were not told about.
  excuse() {
    this.forgive(PATIENCE);
  }

  // Order the plate for the moment `time`. A larger size waits for `cut`, the first
  // plate of another shot, where nobody sees it change.
  order(what: Omit<Order, 'id' | 'zoom'>, wanted: 1 | 2, time: number, note: Note, cut = false) {
    const hand = this.free();
    if (hand < 0) return;
    // They are so far behind that this one is late before it was begun.
    if (this.queue.length > this.lead + 2) return this.judge(this.looked, true);
    if (cut && this.size === 2 && time >= this.again && this.sampled()) this.size = 1;
    const zoom = wanted > this.size ? wanted : this.size;
    const order: Order = { ...what, id: ++this.count, zoom };
    this.queue.push({ order, time, note, hand });
    this.load[hand]++;
    this.hands[hand].make(order, this.memory[zoom].pop() ?? new ArrayBuffer(plateBytes(zoom)));
    if (wanted < this.size && time >= this.again && this.count % SAMPLE === 0) this.sample(what);
  }

  // What a hand sends back, and how long it was at it.
  delivered(hand: number, id: number, buffer: ArrayBuffer, milliseconds: number) {
    this.load[hand]--;
    if (id === this.sampling) {
      this.sampling = 0;
      this.spare = buffer;
      if (this.samples.push(milliseconds) > SAMPLES) this.samples.shift();
      return;
    }
    const job = this.queue.find(({ order }) => order.id === id) ?? this.dropped.get(id);
    if (!job) return;
    const { order } = job, { zoom } = order, { takes } = this;
    takes[zoom] = takes[zoom] ? takes[zoom] + (milliseconds - takes[zoom]) / 15 : milliseconds;
    if (this.dropped.delete(id)) this.keep(zoom, buffer);
    else job.plate = plateOf(order, buffer);
  }

  // Whether the plate for this moment is still being made. Whoever has pictures in hand
  // had better wait for it: `due` would do without.
  waits(seconds: number) {
    const { queue } = this, until = seconds + EARLY * this.interval;
    let newest: Job<Note> | undefined;
    for (let i = 0; i < queue.length && queue[i].time <= until; i++) newest = queue[i];
    return !!newest && !newest.plate;
  }

  // For which moment the street is to be worked out, if a picture is wanted for this one: that
  // of the plate which `due` will give out. A plate has the camera of its own moment, and
  // whoever that follows would jump in the picture if they were anywhere else by then. `last`
  // is the moment before, and time only goes on. Behind a camera that stands still any plate
  // will do, and everybody goes on evenly in front of it.
  moment(seconds: number, last: number) {
    const { queue } = this, at = this.newest(seconds), next = queue[Math.max(0, at)];
    if (next && next.order.camera === this.shown?.order.camera) return Math.max(last, seconds);
    if (at >= 0) return Math.max(last, queue[at].time);
    // They are all late. Do not go past the first of them, which can be shown next then.
    if (queue.length && queue[0].time <= seconds + EARLY * this.interval && queue[0].time > last) return (last + queue[0].time) / 2;
    return Math.max(last, seconds);
  }

  // The last plate that is there of those for this moment or before it, by its place in the
  // queue. -1: there is none.
  private newest(seconds: number) {
    const { queue } = this, until = seconds + EARLY * this.interval;
    let at = -1;
    for (let i = 0; i < queue.length && queue[i].time <= until; i++) if (queue[i].plate) at = i;
    return at;
  }

  // The plate for this moment, with its note, or nothing if there is none. It stays
  // whole until the next one is given out.
  due(seconds: number): { plate: Plate; note: Note } | undefined {
    // Asked before the interval is another one, so that it is the plate `moment` spoke of.
    const { queue } = this, gap = seconds - this.looked, at = this.newest(seconds);
    const wanted = queue.length > 0 && queue[0].time <= seconds + EARLY * this.interval;
    if (gap > 0 && gap < 0.2) this.interval += (gap - this.interval) / 20;
    this.looked = seconds;
    const job = queue[at], fresh = job && job.time > seconds - 1.5 * this.interval;
    if (wanted) this.judge(seconds, !fresh);
    if (!job) return;
    this.release();
    for (const old of queue.splice(0, at + 1)) if (old !== job) this.drop(old);
    this.shown = job;
    return { plate: job.plate!, note: job.note };
  }

  // Another kind of shot is on, or time has jumped: nothing on order will be shown.
  clear() {
    this.release();
    for (const job of this.queue) this.drop(job);
    this.queue.length = 0;
  }

  // For the panel of numbers.
  get report() {
    return { hands: this.alive.filter(Boolean).length, zoom: this.size, takes: this.takes[this.size], late: this.late };
  }

  private free() {
    const { load, alive, warm } = this;
    let best = -1;
    for (let i = 0; i < load.length; i++) if (alive[i] && warm[i] && (best < 0 || load[i] < load[best])) best = i;
    return best;
  }

  // Whether the hands keep up with plates of this size, as far as is known.
  private fits(zoom: 1 | 2) {
    return this.takes[zoom] < this.limit;
  }

  // The most milliseconds that a plate may take.
  private get limit() {
    return BUSY * this.alive.filter(Boolean).length * this.interval * 1000;
  }

  // Whether they would keep up with large ones, by those made on the side.
  private sampled() {
    const { samples } = this;
    return samples.length >= ENOUGH && samples.reduce((sum, took) => sum + took, 0) / samples.length < this.limit;
  }

  // Have one made on the side, if somebody has nothing else to do.
  private sample(what: Omit<Order, 'id' | 'zoom'>) {
    const hand = this.free();
    if (hand < 0 || this.load[hand] || this.sampling || this.takes[2] * LEAST > this.limit) return;
    this.sampling = ++this.count;
    this.load[hand]++;
    this.hands[hand].make({ ...what, id: this.sampling, zoom: 1 }, this.spare ?? new ArrayBuffer(plateBytes(1)));
    this.spare = undefined;
  }

  // Begin to count again, after so many frames.
  private forgive(after = 0) {
    this.late = 0;
    this.asked = -after;
  }

  private judge(seconds: number, late: boolean) {
    if (++this.asked <= 0) return;
    this.late += (Number(late) - this.late) / PATIENCE;
    if (this.asked < PATIENCE / 2 || this.late <= LATE) {
      // It went well for a whole minute.
      if (this.asked === 1800) {
        this.rest = FIRST_REST;
        if (this.size === 1) this.wait = FIRST_REST;
      }
      return;
    }
    // The hands have a pile of large plates to get through first.
    this.forgive(PATIENCE);
    if (this.size === 1) {
      this.size = 2;
      // What was too much once is not tried on every cut.
      this.takes[1] = this.samples.length = 0;
      this.again = seconds + this.wait;
      this.wait = Math.min(LONGEST_REST, this.wait * 2);
    } else {
      this.restingTo = seconds + this.rest;
      this.rest = Math.min(LONGEST_REST, this.rest * 2);
    }
  }

  private release() {
    if (this.shown) this.keep(this.shown.order.zoom, this.shown.plate!.buffer);
    this.shown = undefined;
  }

  private drop(job: Job<Note>) {
    if (job.plate) this.keep(job.order.zoom, job.plate.buffer);
    else if (this.alive[job.hand]) this.dropped.set(job.order.id, job);
  }

  private keep(zoom: 1 | 2, buffer: ArrayBuffer) {
    const { memory, lead } = this;
    if (memory[zoom].length < lead + 3) memory[zoom].push(buffer);
    // The other size is gone for now, and its memory with it.
    memory[zoom === 1 ? 2 : 1].length = 0;
  }
}

// A crew of one that makes a plate the moment it is ordered, for the tools and the
// tests: they play the street without a page, and wait for every picture.
export function alone<Note>(maker: () => PlateMaker) {
  let own: PlateMaker | undefined;
  const crew: Crew<Note> = new Crew<Note>([{
    warm: () => crew.ready(0),
    make(order, buffer) {
      crew.delivered(0, order.id, (own ??= maker()).make(order, buffer).buffer, 0);
    },
    soon: (place, number) => crew.prepared(0, number, (own ??= maker()).prepare(place)),
  }], 0);
  return crew;
}
