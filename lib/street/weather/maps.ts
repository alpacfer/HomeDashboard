// Where water gathers and where snow drifts.
import { EAST, NORTH, SKEW, WEST } from '@/lib/street/traffic';
import { clamp, mix } from './colour';
import { PAVEMENT, ROAD } from './surface';

// Two seamless scalar maps, sampled at 8 cells/metre in world x,z. Coarse
// basins set the outline, smaller undulations break up the water line.
// Using independent seeds avoids snow simply following the same hollows.
function field(seed: number) {
  const values = new Float32Array(512 * 512);
  for (const [grid, weight] of [
    [16, 0.44],
    [32, 0.31],
    [64, 0.15],
    [128, 0.07],
    [256, 0.03],
  ]) {
    const samples = new Float32Array(grid * grid);
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = seed / 4294967296;
    }
    const step = 512 / grid;
    // Both axes repeat the same smooth interpolation within each grid cell.
    const weights = Float64Array.from({ length: step }, (_, i) => {
      const t = i / step;
      return t * t * (3 - 2 * t);
    });
    for (let y = 0; y < 512; y++) {
      const row = Math.floor(y / step) * grid,
        next = (row + grid) % samples.length;
      const fy = weights[y % step];
      let index = y * 512;
      for (let a = 0; a < grid; a++) {
        const b = (a + 1) % grid;
        const top = samples[row + a], bottom = samples[next + a];
        const right = samples[row + b], below = samples[next + b];
        for (let i = 0; i < step; i++, index++) {
          const fx = weights[i];
          values[index] += weight * mix(mix(top, right, fx), mix(bottom, below, fx), fy);
        }
      }
    }
  }
  const field = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) field[i] = values[i] * 255;
  return field;
}
export function mapCell(x: number, z: number) {
  return ((Math.floor(z * 8) & 511) << 9) | (Math.floor(x * 8) & 511);
}
const westSlope = Math.tan(WEST),
  westCos = Math.cos(WEST),
  eastCos = 1 / Math.hypot(1, SKEW);
// Pairs of wheel paths run along the two service roads, motorway and bridges.
// Keep the road paint itself visible, even as the quieter edges whiten.
function tracks(x: number, z: number, y: number, drift: number) {
  let lane = Math.min(Math.abs(x), Math.abs(x - EAST));
  if (y < -3) lane = Math.abs(((x - (x < 24 ? 8 : 10) + 50) % 5) - 2.5);
  else if (lane < 5.3) lane = Math.min(lane, Math.abs(lane - 3.54));
  const crossing = Math.abs(z - (x < 0 ? westSlope : SKEW) * x) * (x < 0 ? westCos : eastCos);
  if (y >= 0 && crossing < 7.3) lane = Math.min(lane, Math.abs(crossing - 1.75), Math.abs(crossing - 5.3));
  if (y >= 0 && Math.abs(z - NORTH) < 5.3) lane = Math.min(lane, Math.abs(Math.abs(z - NORTH) - 1.72));
  return clamp((0.33 + drift * 0.13 - Math.abs(lane - 0.76 + drift * 0.29)) * 4.7);
}

// How readily each material whitens, how far a cell is from the average, and
// the share of its snow that passing wheels leave.
export const reach = [0.54, 0.54, 0.78, 1.07, 1.07, 0.54];
export const fractions = Float64Array.from({ length: 256 }, (_, i) => i / 255 - 0.5);
export const grainOf = (cell: number) => Math.imul(cell, 0x9e3779b1) >>> 24;
export const kept = (surface: number, x: number, z: number, y: number, drift: number, grain: number) =>
  surface === ROAD ? 1 - (0.75 + grain * 0.17) * tracks(x, z, y, drift + grain * 0.22) : 1;
export function snowLevel(amount: number, drift: number, grain: number, share: number) {
  const level = amount + drift - 0.12 + grain * 0.115;
  return level <= 0 ? 0 : clamp(level * 1.95) * share;
}

export class SurfaceMaps {
  private snowMap?: Uint8Array;
  private waterMap?: Uint8Array;
  private readonly waterLevels = new Float64Array(512);
  private lastWet = -1;
  get snow() {
    return this.snowMap ??= field(207);
  }
  get puddles() {
    return this.waterMap ??= field(673);
  }
  snowAt(cell: number, amount: number, surface: number, x: number, z: number, y: number) {
    const drift = fractions[this.snow[cell]], grain = fractions[grainOf(cell)];
    return snowLevel(amount * reach[surface], drift, grain, kept(surface, x, z, y, drift, grain)) * clamp(amount * 4);
  }
  waterAt(cell: number, wet: number, surface: number) {
    if (surface !== ROAD && surface !== PAVEMENT) return 0;
    const sample = this.puddles[cell];
    if (wet === this.lastWet) return this.waterLevels[sample + (surface === ROAD ? 0 : 256)];
    return clamp((sample / 255 + wet * 0.265 - (surface === ROAD ? 0.764 : 0.837)) * 18) * clamp(wet * 3.5);
  }
  // Only 256 puddle samples exist for each of the two wet materials.
  prepareWater(wet: number) {
    if (!wet || wet === this.lastWet) return this.waterLevels;
    const strength = clamp(wet * 3.5);
    for (let i = 0; i < 256; i++) {
      const level = i / 255 + wet * 0.265;
      this.waterLevels[i] = clamp((level - 0.764) * 18) * strength;
      this.waterLevels[i + 256] = clamp((level - 0.837) * 18) * strength;
    }
    this.lastWet = wet;
    return this.waterLevels;
  }
}
