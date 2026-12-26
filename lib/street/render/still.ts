// The actors that stand still: parked cars, a queue at the lights, people
// waiting, poles. They are drawn once, over a copy of the depth of the block,
// and a frame starts from that copy and draws only the rest.
//
// The layer holds their own pixels and nothing of the block's colours, since an
// actor is opaque. So the sky may drift and rain or snow may settle below them
// and the layer still holds. It is made again when
//   the block is drawn again    another camera, another block, another light
//   one of them does not stand  moved, gone, another mesh, another order, or
//   there as it did             something of the same vehicle that began to move
//   others have come to rest    a second after the last time, all of them at once
// and only its colours are worked out again when the lamps or halos change.
//
// The frame that makes it draws every actor once, as a frame without it would.
import { drawActor, POSE, type Cast, type Stage } from './actors';
import type { Mesh } from './mesh';
import { Raster, type Shades } from './raster';

// Marks their pixels, as ACTOR does for what moves.
export const STILL = 254;
// Seconds without moving before an actor joins, and between one batch and the next.
const REST = 1, BATCH = 1;
// A stopped car goes on settling by less than an atom, for minutes. Compared
// with the pose it came to rest in, never with the last one.
const TREMOR = 1e-9;
const BUCKETS = 1024;

// Everything in view in one frame: which mesh, where, since when, and whether
// it is in the layer. An actor is known by its mesh and the numbers of its
// pose, never by its object, which the simulation may use again for another.
type Roll = { count: number; meshes: (Mesh | undefined)[]; poses: Float64Array; since: Float64Array; member: Uint8Array };
const roll = (room: number): Roll => ({
  count: 0,
  meshes: [],
  poses: new Float64Array(room * POSE),
  since: new Float64Array(room),
  member: new Uint8Array(room),
});
const bucket = (x: number, z: number) => (x * 4093.7 + z * 7919.3) & (BUCKETS - 1);

export class StillLayer {
  // The block with them in front of it. Of the pixels only theirs mean anything.
  private raster?: Raster;
  // How many parts it holds, and how often it has been made.
  size = 0;
  made = 0;
  // Its colours are from before the lamps changed.
  stale = false;
  private since = -Infinity;
  private last = -Infinity;
  private now = roll(256);
  private before = roll(256);
  private readonly heads = new Int32Array(BUCKETS).fill(-1);
  private next = new Int32Array(256);
  // Their pixels, one after another: where, as drawn, and as lit.
  private count = 0;
  private at = new Uint32Array(0);
  private raw = new Uint32Array(0);
  private lit = new Uint32Array(0);

  // The block is about to be drawn again.
  forget() {
    this.size = 0;
    this.now.count = 0;
    this.heads.fill(-1);
    this.since = -Infinity;
  }

  get depth() {
    return this.raster!.depth;
  }
  get materials() {
    return this.raster!.materials;
  }
  holds(index: number) {
    return this.now.member[index] === 1;
  }

  // Look at everything in view, and say whether the layer has to be made again.
  follow(cast: Cast, seconds: number) {
    if (seconds < this.last) this.forget();
    this.last = seconds;
    const { count, meshes, units, rests } = cast;
    const before = this.now, now = (this.now = this.room(this.before, count));
    this.before = before;
    now.count = count;
    let held = 0, order = -1, whole = true;
    for (let i = 0; i < count; i++) {
      const j = this.find(before, cast, i), known = j >= 0;
      now.meshes[i] = meshes[i];
      const from = known ? before.poses : cast.poses, at = (known ? j : i) * POSE;
      for (let k = 0; k < POSE; k++) now.poses[i * POSE + k] = from[at + k];
      // Those that are kept are all lit by the street, which these are not.
      now.since[i] = known && !meshes[i].indoors ? before.since[j] : seconds;
      now.member[i] = known ? before.member[j] : 0;
      if (!known) continue;
      // One goes with one, so that twins in the same place are both found.
      before.meshes[j] = undefined;
      if (!before.member[j]) continue;
      // Of two things at the same depth the first drawn shows.
      if (j < order) whole = false;
      order = j;
      held++;
    }
    this.index(now);
    // The parts of one vehicle go together. They meet and cross each other, and
    // there the order in which they are drawn shows. So does anything else in
    // the same place: the hazard lights of a car are flush with its bodywork,
    // and while they flash the car is not at rest.
    for (let i = 0; i < count; i++) if (seconds - now.since[i] < REST) this.disturb(now, i);
    let waiting = 0;
    for (let i = 0, end = 0; i < count; i = end) {
      let latest = -Infinity, members = 0;
      for (end = i; end < count && units[end] === units[i]; end++) {
        latest = Math.max(latest, now.since[end]);
        members += now.member[end];
      }
      const rested = seconds - latest >= REST;
      if (members && (!rested || members < end - i)) whole = false;
      if (rested && !members) waiting += end - i;
      for (let k = i; k < end; k++) rests[k] = rested ? 1 : 0;
    }
    if (whole && held === this.size && (!waiting || seconds - this.since < BATCH)) return false;
    this.size = 0;
    for (let i = 0; i < count; i++) this.size += now.member[i] = rests[i];
    this.since = seconds;
    return this.size > 0;
  }

  // Draw them all, each once and in the order of the frame.
  make(stage: Stage, shades: Shades, cast: Cast, depth: Float32Array, materials: Uint8Array) {
    const size = depth.length;
    const raster = (this.raster ??= new Raster(stage.lens, new Uint32Array(size), shades, STILL));
    if (!this.at.length) {
      this.at = new Uint32Array(size);
      this.raw = new Uint32Array(size);
      this.lit = new Uint32Array(size);
    }
    raster.hazeStart = stage.raster.hazeStart;
    raster.reset(depth, materials);
    for (let i = 0; i < cast.count; i++) {
      const next = cast.order[i];
      if (this.now.member[next]) drawActor(stage, raster, cast, next);
    }
    const { at, raw } = this, still = STILL, { pixels, materials: marks, lefts, rights } = raster, { width } = stage.lens;
    let n = 0;
    for (let row = 0; row < lefts.length; row++)
      for (let i = row * width + lefts[row], end = row * width + rights[row]; i < end; i++) {
        if (marks[i] !== still) continue;
        at[n] = i;
        raw[n++] = pixels[i];
      }
    this.count = n;
    this.made++;
    this.stale = true;
  }

  // Put them into the frame, wherever nothing has been drawn in front of them.
  lay(pixels: Uint32Array, materials: Uint8Array, light: (raster: Raster) => void) {
    const { count, at, raw, lit, raster } = this, still = STILL;
    if (this.stale) {
      const own = raster!.pixels;
      for (let n = 0; n < count; n++) own[at[n]] = raw[n];
      light(raster!);
      for (let n = 0; n < count; n++) lit[n] = own[at[n]];
      this.stale = false;
    }
    for (let n = 0; n < count; n++) {
      const i = at[n];
      if (materials[i] === still) pixels[i] = lit[n];
    }
  }

  private room(old: Roll, count: number) {
    if (this.next.length < count) {
      const { next } = this;
      (this.next = new Int32Array(count * 2)).set(next);
    }
    return old.since.length < count ? roll(count * 2) : old;
  }

  // Lists of what stands in the same place, for this frame and the next.
  private index({ count, poses }: Roll) {
    const { heads, next } = this;
    heads.fill(-1);
    // Backwards, so that each list runs forwards.
    for (let j = count - 1; j >= 0; j--) {
      const b = bucket(poses[j * POSE], poses[j * POSE + 2]);
      next[j] = heads[b];
      heads[b] = j;
    }
  }

  // Whatever shares the place of one that is not at rest has not rested longer.
  private disturb({ poses, since }: Roll, index: number) {
    const { next } = this, i = index * POSE;
    for (let j = this.heads[bucket(poses[i], poses[i + 2])]; j >= 0; j = next[j])
      if (since[j] < since[index] && poses[j * POSE] === poses[i] && poses[j * POSE + 2] === poses[i + 2]) since[j] = since[index];
  }

  // The same part in the last frame, or -1.
  private find({ meshes, poses }: Roll, cast: Cast, index: number) {
    const { next } = this, own = cast.poses, i = index * POSE, mesh = cast.meshes[index];
    for (let j = this.heads[bucket(own[i], own[i + 2])]; j >= 0; j = next[j]) {
      const k = j * POSE;
      if (meshes[j] === mesh && poses[k] === own[i] && poses[k + 1] === own[i + 1] && poses[k + 2] === own[i + 2] &&
          poses[k + 3] === own[i + 3] && Math.abs(poses[k + 4] - own[i + 4]) < TREMOR &&
          Math.abs(poses[k + 5] - own[i + 5]) < TREMOR && Math.abs(poses[k + 6] - own[i + 6]) < TREMOR &&
          poses[k + 7] === own[i + 7]) return j;
    }
    return -1;
  }
}
