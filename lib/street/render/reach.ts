// Whom the light of the place makes no difference to. Of everybody in view at noon one in
// forty pixels is in some shade, and all of them were asked. Here a car is asked once, by the
// box around it and a coarse copy of the map: if nothing near is high enough to come between
// it and the sun, or no lamp shines that far, its pixels are marked as PLAIN and left alone.
import { POSE, type Cast } from './actors';
import { CORNER, LAMPS_SEAM, POOLS, POOL_SCALE, type Lamps } from './lamps';
import type { Lens } from './lens';
import { SHADE_END, shading } from './needs';
import { FINE, type Pages } from './pages';
import { MAP_SIZE } from '@/lib/street/weather';
import { CORNER as SHADES, LEAN_X, LEAN_Z, SLACK, SUN_SCALE, type HeightMap } from './shadows';

// A wire may be a pixel beside itself, and a hair is for roundoff.
const SPARE = 0.02, BESIDE = 1.5;
// A box as the map has it: from u and v, to u and v, and the lowest of it.
const box = new Float64Array(5);
// Piece `i` of `across` along an actor and `j` of `up` from its lowest to its highest: the
// piece is lifted by its own share of a slope, and falls on the map where that height does.
function boxOf(cast: Cast, index: number, { focal }: Lens, sun: boolean, i: number, across: number, j: number, up: number) {
  const { poses } = cast, { box: corners, radius } = cast.packs[index], k = index * POSE;
  const c = Math.cos(poses[k + 3]), s = Math.sin(poses[k + 3]), pitch = poses[k + 5], roll = poses[k + 6], pivot = poses[k + 7];
  let wide = (corners[3] - corners[0]) / 2 / across, tall = (corners[7] - corners[1]) / 2 / up, deep = (corners[14] - corners[2]) / 2;
  let x = corners[0] + wide * (2 * i + 1), y = corners[1] + tall * (2 * j + 1), z = corners[2] + deep;
  if (poses[k + 4] || (!pivot && roll)) {
    // What turns about an axle, or leans on one, can have any corner anywhere.
    x = y = z = 0;
    wide = tall = deep = radius;
  }
  const above = y - pivot, a = Math.abs(pitch), b = Math.abs(roll);
  const lx = x - pitch * above, lz = z - roll * above, height = poses[k + 1] + y + pitch * x + roll * z;
  const spare = SPARE + (BESIDE * (Math.max(0, cast.distances[index]) + radius)) / focal;
  const long = wide + a * tall + spare, broad = deep + b * tall + spare, high = tall + a * wide + b * deep + spare;
  const px = poses[k] + c * lx - s * lz, pz = poses[k + 2] + s * lx + c * lz, leanX = sun ? LEAN_X : 0, leanZ = sun ? LEAN_Z : 0;
  const aside = Math.abs(c) * long + Math.abs(s) * broad + leanX * high, along = Math.abs(s) * long + Math.abs(c) * broad + leanZ * high;
  const scale = sun ? SUN_SCALE : POOL_SCALE, middle = sun ? MAP_SIZE / 2 : POOLS / 2 + 0.5;
  box[0] = (px + leanX * height - aside) * scale + middle;
  box[1] = (pz + leanZ * height - along) * scale + middle;
  box[2] = (px + leanX * height + aside) * scale + middle;
  box[3] = (pz + leanZ * height + along) * scale + middle;
  box[4] = height - high;
}

// Smaller than this on the screen it is quicker to ask its pixels, and only what is larger
// than that is worth asking a piece at a time.
const WORTH = 10, LARGE = 60;
const size = ({ packs, distances }: Cast, index: number, { focal }: Lens) => (packs[index].radius * focal) / Math.max(0.1, distances[index]);

// Whether the sun is on all of an actor, as `sunlight` would find. West of the map are the
// shadows of the `town`, for a camera that is near enough to them.
export function sunny(cast: Cast, index: number, lens: Lens, shadows: HeightMap, town?: Pages) {
  const large = size(cast, index, lens);
  if (large < WORTH) return false;
  const pages = town && cast.distances[index] - cast.packs[index].radius < SHADE_END && shading(lens.camera) ? town : undefined;
  boxOf(cast, index, lens, true, 0, 1, 0, 1);
  if (clear(shadows, pages)) return true;
  if (large < LARGE) return false;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    boxOf(cast, index, lens, true, i, 3, j, 3);
    if (!clear(shadows, pages)) return false;
  }
  return true;
}
function clear(shadows: HeightMap, town: Pages | undefined) {
  const limit = (box[4] += SLACK), right = box[2];
  if (town && box[0] < 0) {
    box[4] *= FINE;
    box[2] = Math.min(-1, right);
    if (!town.below(box, SHADES)) return false;
    box[4] = limit;
    box[2] = right;
  }
  return right < 0 || shadows.tops.below(box);
}

// Whether no lamp shines on any of it, as `lampPools` would find.
export function unlit(cast: Cast, index: number, lens: Lens, lamps: Lamps, town?: Pages) {
  if (size(cast, index, lens) < WORTH) return false;
  boxOf(cast, index, lens, false, 0, 1, 0, 1);
  box[4] = 1;
  const right = box[2];
  if (town && box[0] < LAMPS_SEAM) {
    box[2] = Math.min(LAMPS_SEAM, right);
    if (!town.below(box, CORNER)) return false;
    box[2] = right;
  }
  return lamps.tops.below(box);
}
