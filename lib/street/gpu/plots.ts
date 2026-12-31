// Every plot of the street and the town that is on the graphics chip, and which of them a picture needs.
// There are some two thousand, and somebody asks about all of them sixty times a second on a computer
// thirty times slower than this one. So they are not things in a list, but numbers in rows.
import { bandOf, COUNTS, type Counts } from './far';
import type { Frame, Lay } from './frame';
import { BETWEEN, CLOSE, IDLE, NEVER, runs, WANTED, type Span } from './runs';
import type { Box } from './vertex';

// What a plot is: something that throws a shadow, something to be seen and not only its shadow, and a part of
// the town, which nobody sees any more where there is nothing but haze.
export const SOLID = 1, SEEN = 2, TOWN = 4;
export type Put = (page: number, from: number, many: number) => void;
// Room for so many at first, and the most there may be: the number of a plot has so many bits.
const ROOM = 2048, BITS = 13, FROM = 2 ** 20;
// The lists: what is whole, the paint on the ground, and what has holes. More orders than this for each of them
// are not worth the triangles that they save.
const LISTS = [0, 1, 2] as const, [WHOLE, , CUT] = LISTS, MOST = [60, 10, 60];
type Three<T> = [T, T, T];
const three = <T>(make: () => T): Three<T> => [make(), make(), make()];
// On a map of the ground a cell is ten centimetres and more. What cannot be seen from so far is less.
const COARSE = bandOf(80);

export class Plots {
  many = 0;
  private boxes = new Float64Array(ROOM * 6);
  private kinds = new Uint8Array(ROOM);
  private sets = new Int32Array(ROOM);
  private states = new Uint8Array(ROOM);
  // Where each is in the lists of the chip: page, from and many. One row for each of the lists.
  private spans = three(() => new Int32Array(ROOM * 3));
  // How much of that there is to draw from which distance (./far), and how much of it this time.
  private counts = three(() => new Int32Array(ROOM * COUNTS));
  private shown = three(() => new Int32Array(ROOM));
  // What may lie between two pieces of one order, for each of the lists, and the orders.
  private readonly between = three(() => CLOSE);
  private found = new Int32Array(3 * 256);
  // The plots as they lie there, one behind the other.
  private orders = three(() => new Uint16Array(0));
  private sorted = true;
  private readonly spare: number[] = [];

  // Gives the number of it.
  add(box: Box, kind: number, set: number, whole: Span, marks: Span, cut: Span, counts?: Counts): number {
    const i = this.spare.pop() ?? this.many++;
    if (i >= 1 << BITS) throw new Error('[street] too many plots');
    if (i >= this.kinds.length) this.grow();
    this.boxes.set(box, i * 6);
    this.kinds[i] = kind;
    this.sets[i] = set;
    for (const [k, { page, from, many }] of [whole, marks, cut].entries()) {
      this.spans[k].set([page, from, many], i * 3);
      const list = k === WHOLE ? counts?.whole : k === CUT ? counts?.cut : undefined;
      for (let n = 0; n < COUNTS; n++) this.counts[k][i * COUNTS + n] = list ? list[n] : many;
    }
    this.sorted = false;
    return i;
  }

  remove(i: number) {
    this.kinds[i] = 0;
    for (const spans of this.spans) spans[i * 3 + 2] = 0;
    this.spare.push(i);
    this.sorted = false;
  }

  private grow() {
    this.boxes = grown(this.boxes);
    this.kinds = grown(this.kinds);
    this.sets = grown(this.sets);
    this.states = grown(this.states);
    this.spans = this.spans.map((row) => grown(row)) as Three<Int32Array<ArrayBuffer>>;
    this.counts = this.counts.map((row) => grown(row)) as Three<Int32Array<ArrayBuffer>>;
    this.shown = this.shown.map((row) => grown(row)) as Three<Int32Array<ArrayBuffer>>;
  }

  private sort() {
    if (this.sorted) return;
    this.sorted = true;
    this.orders = this.spans.map((spans) => {
      const keys = new Float64Array(this.many);
      let n = 0;
      for (let i = 0; i < this.many; i++) if (spans[i * 3 + 2]) keys[n++] = (spans[i * 3] * FROM + spans[i * 3 + 1]) * (1 << BITS) + i;
      return Uint16Array.from(keys.subarray(0, n).sort(), (key) => key % (1 << BITS));
    }) as Three<Uint16Array<ArrayBuffer>>;
  }
  private put(whole: Put, cut: Put) {
    this.sort();
    // There is no paint on a map: it is as high as what it lies on.
    for (const [k, put] of [[WHOLE, whole], [CUT, cut]] as const) runs(this.spans[k], this.shown[k], this.orders[k], this.states, put, BETWEEN);
  }
  // The same for a picture. How close together is one order goes by how many there were the last time, and
  // is found anew when there are too many of them.
  private putFew(puts: Readonly<Three<Put>>) {
    this.sort();
    for (const k of LISTS) {
      let many: number;
      const { between } = this, note: Put = (page, from, size) => {
        if (many * 3 === this.found.length) this.found = grown(this.found);
        this.found.set([page, from, size], many++ * 3);
      };
      for (;;) {
        many = 0;
        runs(this.spans[k], this.shown[k], this.orders[k], this.states, note, between[k]);
        if (many <= MOST[k] || between[k] >= BETWEEN) break;
        between[k] *= 2;
      }
      for (let i = 0; i < many; i++) puts[k](this.found[i * 3], this.found[i * 3 + 1], this.found[i * 3 + 2]);
      if (many < MOST[k] / 2 && between[k] > CLOSE) between[k] /= 2;
    }
  }
  // Show as much of a plot as there is to see from a distance.
  private cutTo(i: number, whole: number, cut: number) {
    for (const k of LISTS) this.shown[k][i] = this.counts[k][i * COUNTS + (k === CUT ? cut : whole)];
  }

  // What the camera sees of this set. The square itself is always all there: what is too far off to
  // see still stands in front of the sky.
  look(frame: Frame, set: number, puts: Readonly<Three<Put>>) {
    const { boxes, kinds, sets, states } = this;
    for (let i = 0; i < this.many; i++) {
      const kind = kinds[i];
      states[i] = !(kind & SEEN) || sets[i] !== set || (kind & TOWN && frame.away(boxes, i * 6) > frame.end) ? NEVER : frame.sees(boxes, i * 6) ? WANTED : IDLE;
      // What comes and goes does so by how far it is and not by how near a lens brings it.
      if (states[i] === WANTED) this.cutTo(i, bandOf(frame.looks(boxes, i * 6)), bandOf(frame.away(boxes, i * 6)));
    }
    this.putFew(puts);
  }

  // And what is on a map of the ground, or throws its shadow onto it.
  on({ x, z, half }: Lay, [leanX, leanZ]: readonly [number, number], set: number, puts: readonly [whole: Put, cut: Put]) {
    const { boxes: b, kinds, sets, states } = this;
    for (let i = 0, k = 0; i < this.many; i++, k += 6) {
      if (!(kinds[i] & SOLID) || sets[i] !== set) states[i] = NEVER;
      else {
        const low = b[k + 2], high = b[k + 3];
        states[i] = b[k + 1] + leanX * high < x - half || b[k] + leanX * low > x + half || b[k + 5] + leanZ * high < z - half || b[k + 4] + leanZ * low > z + half ? IDLE : WANTED;
        this.cutTo(i, COARSE, 0);
      }
    }
    this.put(...puts);
  }
}
function grown<A extends Float64Array | Uint8Array | Int32Array>(old: A): A {
  const made = new (old.constructor as new (size: number) => A)(old.length * 2);
  made.set(old);
  return made;
}
