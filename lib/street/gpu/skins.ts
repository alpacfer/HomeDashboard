// The textures of the street as the graphics chip has them: each is a layer of one stack, and
// each layer has smaller and smaller copies of itself under it. From across the street a wall is
// drawn from a small copy, where every texel is the middle of many. Drawn from the large one it
// would show whichever of them happens to be under the pixel, another one in every picture: that
// is the noise on everything far away, and the crawling when the camera moves.
import { solid, type Texture } from '@/lib/street/render';

export const SIDE = 128, LEVELS = 8;
// Two bytes a texel: how light it is, with 128 for neutral, and how much of it is there.
export const TEXEL = 2;
// Where each copy starts, in texels, and how many there are in all of them.
export const STARTS = Array.from({ length: LEVELS + 1 }, (_, i) => Array.from({ length: i }, (_, k) => (SIDE >> k) ** 2).reduce((a, b) => a + b, 0));

// All of the copies of one texture, the largest first.
export function copies(pixels: Uint8Array): Uint8Array {
  const all = new Uint8Array(STARTS[LEVELS] * TEXEL);
  // Light is counted by how much of a texel is there. Otherwise the black behind the holes of a
  // hedge would creep into its leaves.
  let light = new Float32Array(SIDE * SIDE), there = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < pixels.length; i++) {
    there[i] = pixels[i] ? 1 : 0;
    light[i] = pixels[i] * 8;
  }
  for (let level = 0; level < LEVELS; level++) {
    const side = SIDE >> level;
    for (let i = 0, at = STARTS[level] * TEXEL; i < side * side; i++, at += TEXEL) {
      all[at] = there[i] ? Math.min(255, Math.round(light[i] / there[i])) : 0;
      all[at + 1] = Math.round(there[i] * 255);
    }
    // What has a hole in it is as light there as what is left of it, or its edges would be dark.
    if (there.includes(0)) bleed(all, STARTS[level] * TEXEL, side);
    const half = side >> 1, less = new Float32Array(half * half), part = new Float32Array(half * half);
    for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) for (const at of [2 * y * side + 2 * x, 2 * y * side + 2 * x + 1, (2 * y + 1) * side + 2 * x, (2 * y + 1) * side + 2 * x + 1]) {
      less[y * half + x] += light[at] / 4;
      part[y * half + x] += there[at] / 4;
    }
    [light, there] = [less, part];
  }
  return all;
}

// Give every texel that is not there the light of one beside it that is.
function bleed(all: Uint8Array, from: number, side: number) {
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const at = from + (y * side + x) * TEXEL;
    if (all[at + 1]) continue;
    let sum = 0, count = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const near = from + (((y + v) & (side - 1)) * side + ((x + u) & (side - 1))) * TEXEL;
      if (all[near + 1]) {
        sum += all[near];
        count++;
      }
    }
    all[at] = count ? sum / count : 128;
  }
}

// Which layer each texture is on. The first is the plain one.
export class Skins {
  private readonly known = new Map<Uint8Array, number>();
  private readonly made: { layer: number; pixels: Uint8Array }[] = [];

  constructor(private readonly most: number) {
    this.of(solid);
  }

  // A stack that is full gives the plain one: a wall without its bricks, and no fault.
  of({ pixels }: Texture) {
    let layer = this.known.get(pixels);
    if (layer !== undefined) return layer;
    if (this.known.size >= this.most) return 0;
    this.known.set(pixels, (layer = this.known.size));
    this.made.push({ layer, pixels });
    return layer;
  }

  get count() {
    return this.known.size;
  }

  // Those that are new since the last time.
  fresh() {
    return this.made.splice(0).map(({ layer, pixels }) => ({ layer, texels: copies(pixels) }));
  }
}
export type Skin = ReturnType<Skins['fresh']>[number];
