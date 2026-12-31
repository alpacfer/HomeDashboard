// The parts of the town that are there at the moment. Each is a square of a layer (see
// `Layer` in ./mesh), built when a camera comes near enough to see it and forgotten once
// nobody has looked at it for a while and there is no room.
//
// To build and pack one takes longer than a frame has, so both are done in small steps
// and whoever asks says how much may be done now. What a step costs is counted and not
// timed: one for every face that was built, so that it is the same on every computer.
// `whole` does all that is left of it at once, for a picture that cannot do without.
import type { Land } from '@/lib/street/land';
import type { Layer, Mesh, Point } from './mesh';
import { CORNERS } from './needs';
import { packing, type Packed } from './plates/packed';
import type { Sight } from './sight';

export type Part = {
  readonly key: number;
  readonly layer: Layer;
  // Its faces as lists of numbers. The mesh itself takes five times the memory and is let go.
  readonly pack: Packed;
  readonly lights: readonly Point[];
  // What light can fall on each face, as ./plates/light has it, and of which groups of
  // them that has been looked up.
  readonly lit: Uint8Array;
  readonly known: Uint8Array;
  // How many groups it has not been, and how many pages of the light there were when that
  // was last tried.
  unknown: number;
  looked: number;
  readonly box: Box;
  used: number;
};
// From west to east, from low to high and from north to south.
type Box = readonly [west: number, east: number, low: number, high: number, north: number, south: number];
type Making = { build: Iterator<number, Mesh>; faces: number; mesh?: Mesh; pack?: Iterator<void, Packed> };

// Faces packed in one step, what that costs next to building them, and what any step does
// besides.
const PACKED = 200, PACKING = 0.35, STEP = 3;
// So many faces are kept: that is some eight megabytes. It is room for all seventy thousand of
// the town, so that none of it is built twice, and for the small things round two places. What
// was asked for in the last few turns stays even so.
// A part takes some memory even if there is nothing in it: as much as so many faces do.
const ROOM = 86000, STAYS = 45, EACH = 20;
// What may be below the land in the middle of a part, and above it, before it is known.
const BELOW = 16, ABOVE = 26;
const HALF = 512;
const keyOf = (layer: number, i: number, j: number) => layer << 20 | (i + HALF) << 10 | (j + HALF);

export class Parts {
  private readonly there = new Map<number, Part>();
  private readonly making = new Map<number, Making>();
  // How far each of them reaches, once it has been built. A few numbers, kept for good.
  private readonly boxes = new Map<number, Box>();
  private turns = 0;
  // Faces of all that is there.
  faces = 0;
  private held = 0;
  // What has been done so far, in faces built.
  work = 0;

  // The first layers are drawn last to first where nothing decides it, as they are listed.
  constructor(readonly layers: readonly Layer[], private readonly land: Land) {}

  get count() {
    return this.there.size;
  }

  // Another picture. What is not asked for in many of these may go.
  turn() {
    this.turns++;
  }

  at(key: number) {
    const part = this.there.get(key);
    if (part) part.used = this.turns;
    return part;
  }

  box(key: number): Box {
    const box = this.boxes.get(key);
    if (box) return box;
    const { side, over } = this.layers[key >> 20], x = ((key >> 10 & 1023) - HALF) * side, z = ((key & 1023) - HALF) * side;
    const ground = this.land(x + side / 2, z + side / 2);
    return [x - over, x + side + over, ground - BELOW, ground + ABOVE, z - over, z + side + over];
  }

  // The parts of a layer that `sort` lets through, among those that may come into a piece
  // of ground. It is given what a part measures, or may measure if nobody knows yet.
  private among(layer: number, west: number, east: number, north: number, south: number, sort: (box: Box) => boolean) {
    const { side, over } = this.layers[layer], keys: number[] = [];
    for (let j = Math.floor((north - over) / side); j * side <= south + over; j++) for (let i = Math.floor((west - over) / side); i * side <= east + over; i++) {
      if (i < -HALF || i >= HALF || j < -HALF || j >= HALF || !this.layers[layer].holds(i, j)) continue;
      const key = keyOf(layer, i, j), box = this.box(key);
      if (box[0] <= east && box[1] >= west && box[4] <= south && box[5] >= north && sort(box)) keys.push(key);
    }
    return keys;
  }

  // The parts of a layer over a piece of ground that slides to the west and to the north by
  // so much for every metre up, as the shadows on it do.
  over(layer: number, west: number, east: number, north: number, south: number, slideX = 0, slideZ = 0) {
    // As far as anything in the town is above or below the sea.
    const low = -35, high = 45;
    return this.among(layer, west - slideX * high, east - slideX * low, north - slideZ * high, south - slideZ * low, (box) =>
      box[0] + slideX * box[2] <= east && box[1] + slideX * box[3] >= west && box[4] + slideZ * box[2] <= south && box[5] + slideZ * box[3] >= north);
  }

  // The parts of a layer that a camera sees, up to `far` metres ahead or to where the
  // layer itself ends.
  seen(layer: number, sight: Sight, far: number) {
    const { reach } = this.layers[layer], { x, z } = sight, around = reach ?? far * CORNERS;
    return this.among(layer, x - around, x + around, z - around, z + around, ([west, east, low, high, north, south]) => {
      // Nothing farther away than this is in the picture, not even in its corners. `around`
      // goes by the same circle: what is only in here would never be ready in time.
      const dx = Math.max(west - x, 0, x - east), dz = Math.max(north - z, 0, z - south);
      if (dx * dx + dz * dz > around * around) return false;
      return sight.sees((west + east) / 2, (low + high) / 2, (north + south) / 2, (east - west) / 2, (high - low) / 2, (south - north) / 2);
    });
  }

  // All of them within so many metres.
  around(layer: number, x: number, z: number, r: number) {
    return this.among(layer, x - r, x + r, z - r, z + r, ([west, east, , , north, south]) =>
      Math.max(west - x, 0, x - east) ** 2 + Math.max(north - z, 0, z - south) ** 2 < r * r);
  }

  // How near a part comes to a place.
  away(key: number, x: number, z: number) {
    const [west, east, , , north, south] = this.box(key);
    return Math.hypot(Math.max(west - x, 0, x - east), Math.max(north - z, 0, z - south));
  }

  // Get on with one of them until `work` has come to so much, and say whether it is there.
  grow(key: number, until: number): boolean {
    while (!this.at(key)) {
      if (this.work >= until) return false;
      this.step(key);
    }
    return true;
  }

  whole(key: number) {
    this.grow(key, Infinity);
    return this.at(key)!;
  }

  private step(key: number) {
    const { making } = this, layer = this.layers[key >> 20];
    let one = making.get(key);
    if (!one) {
      making.set(key, (one = { build: layer.build((key >> 10 & 1023) - HALF, (key & 1023) - HALF), faces: 0 }));
      // Somebody turned round before the first of these was there. It will not be missed.
      if (making.size > 12) making.delete(making.keys().next().value!);
    }
    this.work += STEP;
    if (!one.mesh) {
      const { value, done } = one.build.next(), faces = done ? value.length : value;
      // It may have said more than there are faces, for what else it had to do.
      this.work += Math.max(0, faces - one.faces);
      one.faces = faces;
      if (done) {
        one.mesh = value;
        one.pack = packing(value, PACKED);
      }
      return;
    }
    const { value, done } = one.pack!.next();
    this.work += Math.min(PACKED, one.faces) * PACKING;
    if (!done) return;
    making.delete(key);
    this.add(key, layer, one.mesh, value);
  }

  private add(key: number, layer: Layer, mesh: Mesh, pack: Packed) {
    let box = this.boxes.get(key);
    if (!box) {
      const { corners, fades } = pack, own = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < corners.length; i += 5) for (let k = 0; k < 3; k++) {
        own[2 * k] = Math.min(own[2 * k], corners[i + k]);
        own[2 * k + 1] = Math.max(own[2 * k + 1], corners[i + k]);
      }
      // And the places by which they come and go, or it would be found too late.
      if (fades) for (let i = 0; i < fades.list.length; i += 5) if (fades.list[i + 4] < Infinity) for (let k = 0; k < 3; k++) {
        own[2 * k] = Math.min(own[2 * k], fades.list[i + k]);
        own[2 * k + 1] = Math.max(own[2 * k + 1], fades.list[i + k]);
      }
      this.boxes.set(key, (box = own as unknown as Box));
    }
    this.there.set(key, {
      // Until it is known what light a face gets, every pixel of it is asked: that is a 2.
      key, layer, pack, lights: mesh.lights ?? [], lit: new Uint8Array(pack.faces).fill(2), known: new Uint8Array(pack.groups), unknown: pack.groups, looked: -1, box, used: this.turns,
    });
    this.faces += pack.faces;
    this.held += pack.faces + EACH;
    // Those that nobody has asked for the longest go first, and before any other those that are
    // only there from close by: a tile takes ten times as long to build as one of these.
    while (this.held > ROOM) {
      let oldest: Part | undefined;
      for (const part of this.there.values()) if (part.used < this.turns - STAYS) {
        const small = part.layer.reach !== undefined, first = oldest && oldest.layer.reach !== undefined;
        if (!oldest || (small === first ? part.used < oldest.used : small)) oldest = part;
      }
      if (!oldest) break;
      this.there.delete(oldest.key);
      this.faces -= oldest.pack.faces;
      this.held -= oldest.pack.faces + EACH;
    }
  }

  // Bytes of all the lists of what is there.
  get bytes() {
    let sum = 0;
    for (const { pack, lit, known } of this.there.values())
      for (const list of [lit, known, ...Object.values(pack), ...Object.values(pack.fades ?? {})]) if (ArrayBuffer.isView(list)) sum += list.byteLength;
    return sum;
  }
}
