// The lie of the land, as far as water and snow are concerned: a seamless map of
// 512 x 512 heights. Coarse basins set the outline, smaller undulations break up
// the water line.
import { mix } from './colour';

const SIDE = 512;
// Points to a side, and how much of the height they decide.
const OCTAVES = [
  [16, 0.44],
  [32, 0.31],
  [64, 0.15],
  [128, 0.07],
  [256, 0.03],
];

// The random numbers: the next one, and the one `count` further on. Doing a step
// twice is a step too, so that takes a few sums and not `count` of them.
const TIMES = 1664525, PLUS = 1013904223;
const next = (seed: number) => (Math.imul(seed, TIMES) + PLUS) | 0;
function skip(seed: number, count: number) {
  for (let times = TIMES, plus = PLUS; count; count >>= 1) {
    if (count & 1) seed = (Math.imul(seed, times) + plus) | 0;
    plus = Math.imul(plus, times + 1);
    times = Math.imul(times, times);
  }
  return seed;
}

// One layer of random points. A row of the map lies between two rows of points,
// so those are all it keeps, with the first, which also comes after the last.
class Octave {
  private readonly step: number;
  private readonly ease: Float64Array;
  private readonly first: Float32Array;
  private above: Float32Array;
  private below: Float32Array;
  private drawn = 0;

  constructor(private readonly grid: number, private readonly weight: number, private seed: number) {
    const step = this.step = SIDE / grid;
    this.ease = Float64Array.from({ length: step }, (_, i) => {
      const t = i / step;
      return t * t * (3 - 2 * t);
    });
    // One more than there are, so the last point has a neighbour too.
    this.first = new Float32Array(grid + 1);
    this.above = new Float32Array(grid + 1);
    this.below = new Float32Array(grid + 1);
    this.draw(this.first);
    this.below.set(this.first);
  }

  private draw(points: Float32Array) {
    const { grid } = this;
    let { seed } = this;
    for (let i = 0; i < grid; i++) {
      seed = next(seed);
      points[i] = (seed >>> 0) / 4294967296;
    }
    points[grid] = points[0];
    this.seed = seed;
    this.drawn++;
  }

  // Add this layer to row `y`. Rows have to come in order.
  add(line: Float32Array, y: number) {
    const { step, ease, grid, weight } = this;
    if (y % step === 0) {
      const { above } = this;
      this.above = this.below;
      this.below = above;
      if (this.drawn < grid) this.draw(above);
      else above.set(this.first);
    }
    const { above, below } = this, down = ease[y % step];
    for (let a = 0, index = 0; a < grid; a++) {
      const left = mix(above[a], below[a], down), right = mix(above[a + 1], below[a + 1], down);
      for (let i = 0; i < step; i++, index++) line[index] += weight * mix(left, right, ease[i]);
    }
  }
}

// Made on first use, all at once if nobody saw it coming: a long frame. `grow` it
// a few rows at a time beforehand and there is nothing left to make.
export class Terrain {
  private field?: Uint8Array;
  private octaves: Octave[] = [];
  private readonly line = new Float32Array(SIDE);
  private row = 0;

  constructor(private readonly seed: number) {}

  get whole() {
    if (this.row < SIDE) this.grow(SIDE);
    return this.field!;
  }

  // Up to so many rows more. Says how many it made.
  grow(rows: number) {
    if (this.row === SIDE) return 0;
    if (!this.field) this.begin();
    const { field, octaves, row, line } = this, end = Math.min(SIDE, row + rows);
    for (let y = row; y < end; y++) {
      line.fill(0);
      for (const octave of octaves) octave.add(line, y);
      for (let i = 0, at = y * SIDE; i < SIDE; i++, at++) field![at] = line[i] * 255;
    }
    this.row = end;
    if (end === SIDE) this.octaves = [];
    return end - row;
  }

  // All the points come from one run of numbers, a layer after another.
  private begin() {
    this.field = new Uint8Array(SIDE * SIDE);
    let { seed } = this;
    for (const [grid, weight] of OCTAVES) {
      this.octaves.push(new Octave(grid, weight, seed));
      seed = skip(seed, grid * grid);
    }
  }
}
