// Every plot of the street and the town that is on the graphics chip, and which of them a picture needs.
// There are some two thousand, and somebody asks about all of them sixty times a second on a computer
// thirty times slower than this one. So they are not things in a list, but numbers in rows.
import type { Frame, Lay } from './frame';
import { IDLE, NEVER, runs, WANTED, type Span } from './runs';
import type { Box } from './vertex';

// What a plot is: something that throws a shadow, something to be seen and not only its shadow, and a part of
// the town, which nobody sees any more where there is nothing but haze.
export const SOLID = 1, SEEN = 2, TOWN = 4;
export type Put = (page: number, from: number, many: number) => void;
// Room for so many at first, and the most there may be: the number of a plot has so many bits.
const ROOM = 2048, BITS = 13, FROM = 2 ** 20;

export class Plots {
  many = 0;
  private boxes = new Float64Array(ROOM * 6);
  private kinds = new Uint8Array(ROOM);
  private sets = new Int32Array(ROOM);
  private states = new Uint8Array(ROOM);
  // Where each is in the lists of the chip: page, from and many. First what is whole, then what has holes.
  private spans = [new Int32Array(ROOM * 3), new Int32Array(ROOM * 3)] as const;
  // The plots as they lie there, one behind the other.
  private orders: [Uint16Array, Uint16Array] = [new Uint16Array(0), new Uint16Array(0)];
  private sorted = true;
  private readonly spare: number[] = [];

  // Gives the number of it.
  add(box: Box, kind: number, set: number, whole: Span, cut: Span): number {
    const i = this.spare.pop() ?? this.many++;
    if (i >= 1 << BITS) throw new Error('[street] too many plots');
    if (i >= this.kinds.length) this.grow();
    this.boxes.set(box, i * 6);
    this.kinds[i] = kind;
    this.sets[i] = set;
    for (const [k, { page, from, many }] of [whole, cut].entries()) this.spans[k].set([page, from, many], i * 3);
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
    const twice = <A extends Float64Array | Uint8Array | Int32Array>(old: A) => {
      const made = new (old.constructor as new (size: number) => A)(old.length * 2);
      made.set(old);
      return made;
    };
    this.boxes = twice(this.boxes);
    this.kinds = twice(this.kinds);
    this.sets = twice(this.sets);
    this.states = twice(this.states);
    this.spans = [twice(this.spans[0]), twice(this.spans[1])];
  }

  private sort() {
    if (this.sorted) return;
    this.sorted = true;
    this.orders = this.spans.map((spans) => {
      const keys = new Float64Array(this.many);
      let n = 0;
      for (let i = 0; i < this.many; i++) if (spans[i * 3 + 2]) keys[n++] = (spans[i * 3] * FROM + spans[i * 3 + 1]) * (1 << BITS) + i;
      return Uint16Array.from(keys.subarray(0, n).sort(), (key) => key % (1 << BITS));
    }) as [Uint16Array, Uint16Array];
  }
  private put(puts: readonly [Put, Put]) {
    this.sort();
    runs(this.spans[0], this.orders[0], this.states, puts[0]);
    runs(this.spans[1], this.orders[1], this.states, puts[1]);
  }

  // What the camera sees of this set. The square itself is always all there: what is too far off to
  // see still stands in front of the sky.
  look(frame: Frame, set: number, puts: readonly [Put, Put]) {
    const { boxes, kinds, sets, states } = this;
    for (let i = 0; i < this.many; i++) {
      const kind = kinds[i];
      states[i] = !(kind & SEEN) || sets[i] !== set || (kind & TOWN && frame.away(boxes, i * 6) > frame.end) ? NEVER : frame.sees(boxes, i * 6) ? WANTED : IDLE;
    }
    this.put(puts);
  }

  // And what is on a map of the ground, or throws its shadow onto it.
  on({ x, z, half }: Lay, [leanX, leanZ]: readonly [number, number], set: number, puts: readonly [Put, Put]) {
    const { boxes: b, kinds, sets, states } = this;
    for (let i = 0, k = 0; i < this.many; i++, k += 6) {
      if (!(kinds[i] & SOLID) || sets[i] !== set) states[i] = NEVER;
      else {
        const low = b[k + 2], high = b[k + 3];
        states[i] = b[k + 1] + leanX * high < x - half || b[k] + leanX * low > x + half || b[k + 5] + leanZ * high < z - half || b[k + 4] + leanZ * low > z + half ? IDLE : WANTED;
      }
    }
    this.put(puts);
  }
}
