import type { Frame, Lay } from '@/lib/street/gpu/frame';
import type { Delivery } from '@/lib/street/gpu/supply';
import { Plots, SEEN, SOLID, TOWN as AWAY } from '@/lib/street/gpu/plots';
import type { GL } from './chip';
import { Batch, Store, type Kept } from './store';

// Everything that stands still, in squares of the ground. By night it has other colours, so for a
// while there are two copies of it, and one of them is on.

type Plot = { kept: Kept; number: number };
type Piece = { plots: Plot[]; lamps: readonly (readonly number[])[] };
// Keys of the square itself are lower than those of the town.
const TOWN = 1 << 20;

export class Town {
  readonly store: Store;
  private readonly sets = new Map<number, Map<number, Piece>>();
  private shown = 0;
  readonly whole: Batch;
  // The paint on the ground: see lib/street/gpu/paint.
  readonly marks: Batch;
  readonly cut: Batch;
  // For the maps, which are drawn in between.
  private readonly flat: readonly [Batch, Batch];
  private out = '';
  private changed = false;
  private readonly plots = new Plots();

  constructor(gl: GL) {
    this.store = new Store(gl);
    this.whole = new Batch(gl, this.store);
    this.marks = new Batch(gl, this.store);
    this.cut = new Batch(gl, this.store);
    this.flat = [new Batch(gl, this.store), new Batch(gl, this.store)];
  }

  // Says whether the maps are out of date.
  take({ piece, drop, ready }: Delivery) {
    let stale = false;
    if (piece) {
      const { set, key, solid, seen, chunks, lamps } = piece, pieces = this.sets.get(set) ?? new Map<number, Piece>();
      this.sets.set(set, pieces);
      const kind = (solid ? SOLID : 0) | (seen ? SEEN : 0) | (key >= TOWN ? AWAY : 0);
      const plots = chunks.flatMap((chunk) => {
        const kept = this.store.add(chunk);
        return kept ? [{ kept, number: this.plots.add(chunk.box, kind, set, kept.whole, kept.marks, kept.cut, chunk.counts) }] : [];
      });
      pieces.set(key, { plots, lamps });
      if (set === this.shown) {
        stale = solid;
        this.changed ||= lamps.length > 0;
      }
    }
    if (drop) for (const key of drop.keys) this.forget(drop.set, key);
    if (ready !== undefined && ready !== this.shown) {
      for (const [set, pieces] of [...this.sets]) if (set < ready) {
        for (const key of [...pieces.keys()]) this.forget(set, key);
        this.sets.delete(set);
      }
      this.shown = ready;
      this.changed = stale = true;
    }
    return stale;
  }
  get ready() {
    return this.shown > 0;
  }

  private forget(set: number, key: number) {
    const pieces = this.sets.get(set), piece = pieces?.get(key);
    if (!piece) return;
    for (const { kept, number } of piece.plots) {
      this.store.drop(kept);
      this.plots.remove(number);
    }
    pieces!.delete(key);
  }

  // Where the lamps are that burn, if that is something else than the last time.
  burning(out: readonly number[]): Float32Array | undefined {
    const key = out.join();
    if (!this.changed && key === this.out) return undefined;
    this.changed = false;
    this.out = key;
    const all: number[] = [];
    for (const [at, { lamps }] of this.sets.get(this.shown) ?? []) lamps.forEach(([x, y, z], i) => {
      if (at >= TOWN || !out.includes(i)) all.push(x, y, z);
    });
    return new Float32Array(all);
  }

  // What the camera sees.
  look(frame: Frame) {
    const { whole, marks, cut } = this;
    whole.clear();
    marks.clear();
    cut.clear();
    this.plots.look(frame, this.shown, [whole.put, marks.put, cut.put]);
  }

  // And what is on a map of the ground, or throws its shadow onto it.
  readonly on = (lay: Lay, lean: readonly [number, number]) => {
    const [whole, cut] = this.flat;
    whole.clear();
    cut.clear();
    this.plots.on(lay, lean, this.shown, [whole.put, cut.put]);
    return this.flat;
  };
}
