// The 36 metres of air that rain and snow fall through. The volume follows the
// camera and repeats; the seeds live in world space, so turning a corner changes
// both parallax and apparent wind.
import type { WeatherBuffer } from './surface';

const SIZE = 36;
export const wrap = (v: number) => v - SIZE * Math.floor(v / SIZE + 0.5);

// The wind moves every drop alike, so seen from above they are one pattern that
// slides. Cut into columns, it takes a few hundred sums to say which of them the
// camera sees and between which heights. The drops are kept column by column, so
// all of a column that is out of view are passed over at once. Never one that is
// in view.
const COLUMNS = 16, COLUMN = SIZE / COLUMNS;

// All that is known of a drop or a flake from its number alone: where it starts,
// how fast it falls and how bright it is. Those of one column of air follow each
// other, from `starts` on and by number, because a lighter shower has only the
// drops with the lowest.
export type Swarm = ReturnType<typeof swarm>;
export function swarm(flakes: boolean, count: number) {
  const x = new Float64Array(count), y = new Float64Array(count), z = new Float64Array(count);
  const speed = new Float64Array(count), gleam = new Float64Array(count), number = new Uint16Array(count);
  const starts = new Uint16Array(COLUMNS * COLUMNS + 1), seeds = new Uint32Array(count), column = new Uint8Array(count);
  const place = (seed: number, by: number) => ((Math.imul(seed, by) >>> 0) / 4294967296) * SIZE;
  for (let i = 0; i < count; i++) {
    const h = Math.imul(i + 1 + (flakes ? 9000 : 0), 0x9e3779b1), seed = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
    seeds[i] = seed;
    column[i] = Math.floor(place(seed, 0x85ebca6b) / COLUMN) * COLUMNS + Math.floor(place(seed, 1) / COLUMN);
    starts[column[i] + 1]++;
  }
  for (let c = 0; c < COLUMNS * COLUMNS; c++) starts[c + 1] += starts[c];
  const next = starts.slice();
  for (let i = 0; i < count; i++) {
    const seed = seeds[i], at = next[column[i]]++;
    number[at] = i;
    x[at] = place(seed, 1);
    y[at] = place(seed, 0x51d7348d);
    z[at] = place(seed, 0x85ebca6b);
    speed[at] = (flakes ? 1.15 : 6.8) * (0.78 + (seed & 255) / 570);
    gleam[at] = 0.64 + (seed & 31) * 0.011;
  }
  return { count, x, y, z, speed, gleam, number, starts };
}

export const NEAREST = 1.6, FURTHEST = 23;

export class Columns {
  // World heights. A column that is out of view has none.
  readonly low = new Float64Array(COLUMNS * COLUMNS);
  readonly high = new Float64Array(COLUMNS * COLUMNS);

  // `slideX` and `slideZ` are how far the wind has carried the pattern, and
  // `sway` how far a flake may stray from it.
  look(b: WeatherBuffer, centreX: number, centreZ: number, slideX: number, slideZ: number, sway: number) {
    const { low, high } = this, { camera, cp, sp } = b, { x, z, c, s, height } = camera;
    const wide = b.width / (2 * b.focal), tall = b.height / (2 * b.focal);
    low.fill(Infinity);
    high.fill(-Infinity);
    // Metres along the ground for each metre of depth, at the two edges of the
    // picture, and the slope of the view there.
    const least = cp - Math.abs(sp) * tall, most = cp + Math.abs(sp) * tall;
    if (least < 0.05) {
      // Straight down or up: the ground says little about what is in view.
      low.fill(-Infinity);
      high.fill(Infinity);
      return;
    }
    const down = (-sp - cp * tall) / (cp - sp * tall), up = (-sp + cp * tall) / (cp + sp * tall);
    const radius = (COLUMN / 2 + sway) * (Math.abs(s) + Math.abs(c)) + 0.01;
    // The first column starts just outside the volume, so the one that is cut in
    // two by its edge is seen to on both sides. A flake can sway over that edge
    // and come back in at the other, so with a sway it is one more at each end.
    const extra = sway ? 1 : 0;
    const startX = wrap(slideX - centreX), startZ = wrap(slideZ - centreZ);
    const beforeX = Math.floor((startX + SIZE / 2) / COLUMN) + 1, beforeZ = Math.floor((startZ + SIZE / 2) / COLUMN) + 1;
    for (let j = 0; j <= COLUMNS; j++) {
      const dz = centreZ + startZ + (j - beforeZ + 0.5) * COLUMN - z, row = ((j - beforeZ) & (COLUMNS - 1)) * COLUMNS;
      for (let i = -extra; i <= COLUMNS + extra; i++) {
        const dx = centreX + startX + (i - beforeX + 0.5) * COLUMN - x;
        const middle = -s * dx - c * dz, near = Math.max(0, middle - radius), far = middle + radius;
        if (far < NEAREST * least || near > FURTHEST * most) continue;
        if (Math.abs(c * dx - s * dz) - radius > wide * Math.min(FURTHEST, far / least)) continue;
        const at = row + ((i - beforeX) & (COLUMNS - 1));
        let floor = Math.min(near * down, far * down);
        if (sp > 0.05) floor = Math.max(floor, (cp * near - FURTHEST) / sp);
        low[at] = Math.min(low[at], height + floor - 0.01);
        high[at] = Math.max(high[at], height + Math.max(near * up, far * up) + 0.01);
      }
    }
  }
}
