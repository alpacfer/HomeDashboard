import type { Frame, Lay } from '@/lib/street/gpu/frame';
import type { Delivery } from '@/lib/street/gpu/supply';
import { Plots, SEEN, SOLID, TOWN as AWAY, type Put } from '@/lib/street/gpu/plots';
import { RUNS } from '@/lib/street/gpu/vertex';
import type { GL } from './chip';
import { Batch, Store, type Kept } from './store';

// Everything that stands still, in squares of the ground. By night it has other colours, so for a
// while there are two copies of it, and one of them is on.

// The two maps of heights: see ./maps.
export type Lying = 'sun' | 'over';
type Plot = { kept: Kept; number: number };
type Piece = { plots: Plot[]; lamps: readonly (readonly number[])[] };
// Keys of the square itself are lower than those of the town.
const TOWN = 1 << 20;

export class Town {
  readonly store: Store;
  private readonly sets = new Map<number, Map<number, Piece>>();
  private shown = 0;
  // What a picture has of each of the runs in lib/street/gpu/vertex.
  readonly batches: readonly Batch[];
  private readonly puts: readonly Put[];
  // For the maps, which are drawn in between. Each keeps its own for some pictures.
  private readonly flat: Record<Lying, readonly [Batch, Batch]>;
  // For whoever draws a part of one of the others.
  readonly spare: Batch;
  private out = '';
  private changed = false;
  private readonly plots = new Plots();

  constructor(gl: GL) {
    this.store = new Store(gl);
    this.batches = RUNS.map(() => new Batch(gl, this.store));
    this.puts = this.batches.map(({ put }) => put);
    const two = () => [new Batch(gl, this.store), new Batch(gl, this.store)] as const;
    this.spare = new Batch(gl, this.store);
    this.flat = { sun: two(), over: two() };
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
        return kept ? [{ kept, number: this.plots.add(chunk.box, kind, set, kept.lists, chunk.counts) }] : [];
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
    for (const batch of this.batches) batch.clear();
    this.plots.look(frame, this.shown, this.puts);
  }

  // And what is on a map of the ground, or throws its shadow onto it.
  readonly on = (map: Lying, lay: Lay, lean: readonly [number, number]) => {
    const [whole, cut] = this.flat[map];
    whole.clear();
    cut.clear();
    this.plots.on(lay, lean, this.shown, [whole.put, cut.put]);
    return this.flat[map];
  };
}
