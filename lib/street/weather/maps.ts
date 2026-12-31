// Where water gathers and where snow drifts.
import { EDGE } from '@/lib/street/land';
import { CUT, EAST, MOTORWAY_LANES, NORTH, SKEW, WEST } from '@/lib/street/traffic';
import { clamp } from './colour';
import { offLane } from './lanes';
import { PAVEMENT, ROAD } from './surface';
import { Terrain } from './terrain';

// Two seamless scalar maps, sampled at 8 cells/metre in world x,z. Using
// independent seeds avoids snow simply following the same hollows.
export function mapCell(x: number, z: number) {
  return ((Math.floor(z * 8) & 511) << 9) | (Math.floor(x * 8) & 511);
}
const westSlope = Math.tan(WEST),
  westCos = Math.cos(WEST),
  eastCos = 1 / Math.hypot(1, SKEW);
// How far from the middle of its lane a place on the motorway is. All of the hard
// shoulder counts as the edge of a lane, where nobody drives.
const apart = MOTORWAY_LANES[1] - MOTORWAY_LANES[0], half = apart / 2;
function off(x: number) {
  const from = Math.abs(x - CUT.middle) - MOTORWAY_LANES[0];
  return from - apart * Math.max(0, Math.min(2, Math.round(from / apart)));
}
// Pairs of wheel paths run along the two service roads, motorway and bridges.
// Keep the road paint itself visible, even as the quieter edges whiten.
// The place comes in an array and not as arguments: this is asked twenty thousand
// times a frame, and every fraction that crosses such a call becomes an object.
const spot = new Float64Array(4);
// Over so many metres they begin at the edge of the town.
const BEGIN = 15;
const wheels = (lane: number, drift: number) => clamp((0.33 + drift * 0.13 - Math.abs(lane - 0.76 + drift * 0.29)) * 4.7);
function lane() {
  const x = spot[0], z = spot[1], y = spot[2];
  if (x < EDGE) return offLane(spot);
  let lane = Math.min(Math.abs(x), Math.abs(x - EAST));
  if (y < -3) lane = Math.abs(Math.min(half, Math.max(-half, off(x))));
  else if (lane < 5.3) lane = Math.min(lane, Math.abs(lane - 3.54));
  const crossing = Math.abs(z - (x < 0 ? westSlope : SKEW) * x) * (x < 0 ? westCos : eastCos);
  if (y >= 0 && crossing < 7.3) lane = Math.min(lane, Math.abs(crossing - 1.75), Math.abs(crossing - 5.3));
  if (y >= 0 && Math.abs(z - NORTH) < 5.3) lane = Math.min(lane, Math.abs(Math.abs(z - NORTH) - 1.72));
  return lane;
}
function tracks() {
  const share = spot[0] < EDGE ? Math.min(1, (EDGE - spot[0]) / BEGIN) : 1;
  return wheels(lane(), spot[3]) * share;
}
// How far a place is from the middle of the nearest lane, for whoever draws the tracks from a map.
// Past the edges of the bridges the motorway is what lies there.
export function laneAt(x: number, z: number) {
  const { west, east } = CUT, bridge = Math.abs(z - (x < 0 ? westSlope : SKEW) * x) * (x < 0 ? westCos : eastCos) < 7.3;
  spot[0] = x;
  spot[1] = z;
  spot[2] = x > west && x < east && !bridge ? CUT.floor : 0;
  return lane();
}

// How readily each material whitens, how far a cell is from the average, and
// the share of its snow that passing wheels leave.
export const reach = [0.54, 0.54, 0.78, 1.07, 1.07, 0.54];
export const fractions = Float64Array.from({ length: 256 }, (_, i) => i / 255 - 0.5);
export const grainOf = (cell: number) => Math.imul(cell, 0x9e3779b1) >>> 24;
export function kept(surface: number, x: number, z: number, y: number, drift: number, grain: number) {
  if (surface !== ROAD) return 1;
  spot[0] = x;
  spot[1] = z;
  spot[2] = y;
  spot[3] = drift + grain * 0.22;
  return 1 - (0.75 + grain * 0.17) * tracks();
}
export function snowLevel(amount: number, drift: number, grain: number, share: number) {
  const level = amount + drift - 0.12 + grain * 0.115;
  return level <= 0 ? 0 : clamp(level * 1.95) * share;
}

// Whether water stands there when the street is as wet as it gets. By sample of
// the puddle map, first for the road and then for the pavement, as in `prepareWater`.
export const pools = Uint8Array.from({ length: 512 }, (_, i) => Number((i & 255) / 255 + 0.265 > (i < 256 ? 0.764 : 0.837)));

export class SurfaceMaps {
  private readonly drifts = new Terrain(207);
  private readonly basins = new Terrain(673);
  private readonly waterLevels = new Float64Array(512);
  private lastWet = -1;
  get snow() {
    return this.drifts.whole;
  }
  get puddles() {
    return this.basins.whole;
  }
  // Up to so many rows of what is still to be made. Call it from dry frames, a
  // few rows in each, and the first shower or snowfall finds both maps ready.
  prepare(rows: number) {
    const made = this.basins.grow(rows);
    if (made < rows) this.drifts.grow(rows - made);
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
