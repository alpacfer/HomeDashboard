import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import type { ConditionKind } from '@/lib/data/weather';
import type { orbit, Point } from './render';
import { EAST, NORTH, SKEW, WEST } from './traffic';

type Camera = ReturnType<typeof orbit>;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// streetColour in two parts. An opaque colour is above 2^31 when unsigned, and
// JavaScript then allocates it wherever it crosses a call that is not inlined,
// which was a megabyte a frame. Signed, it is a small integer.
function blend(a: number, b: number, k: number) {
  const n = (a + (b - a) * k + 4) | 0;
  return n < 0 ? 0 : n > 255 ? 248 : n & 248;
}
const opaque = (r: number, g: number, b: number) => 0xff000000 | (b << 16) | (g << 8) | r;

// Amount of direct sunlight, distance where haze starts, metres to full
// haze, sky opacity. Only the current hour drives this, never the headline
// about rain later in the day.
const air: Record<ConditionKind, number[]> = {
  clear: [1, 36, 238, 0],
  partly: [0.82, 24, 185, 0.13],
  cloudy: [0.34, 18, 162, 0.55],
  overcast: [0, 14, 145, 0.9],
  fog: [0, 1, 55, 1],
  drizzle: [0, 12, 126, 0.86],
  rain: [0, 9, 112, 0.95],
  'heavy-rain': [0, 5, 84, 1],
  sleet: [0, 8, 90, 0.98],
  snow: [0, 6, 97, 1],
};

export function atmosphere(kind: ConditionKind, light: Light) {
  const [sun, start, range, cloud] = air[kind];
  const night = light === 'night',
    winter = kind === 'snow' || kind === 'sleet',
    fog = kind === 'fog';
  const low = night
    ? [70, 73, 118]
    : light === 'day'
      ? [255, 227, 181]
      : light === 'dawn'
        ? [255, 190, 154]
        : [255, 161, 103];
  const high = night
    ? [13, 21, 59]
    : light === 'day'
      ? [53, 142, 209]
      : light === 'dawn'
        ? [95, 131, 192]
        : [137, 92, 155];
  const haze = night
    ? fog
      ? [83, 94, 124]
      : winter
        ? [79, 97, 132]
        : [51, 62, 90]
    : fog
      ? [195, 206, 214]
      : winter
        ? [205, 220, 236]
        : kind === 'heavy-rain'
          ? [128, 150, 175]
          : [170, 190, 209];
  const ceiling = night
    ? [22, 32, 55]
    : fog
      ? [156, 176, 194]
      : winter
        ? [136, 159, 189]
        : kind === 'heavy-rain'
          ? [47, 63, 92]
          : [80, 103, 133];
  const top = high.map((v, i) => mix(v, ceiling[i], cloud));
  const horizon = low.map((v, i) => mix(v, haze[i], cloud));
  const base = night ? [0.32, 0.4, 0.65] : light === 'day' ? [1.1, 1.02, 0.92] : [1.12, 0.8, 0.67];
  const muted = winter
    ? [0.83, 0.89, 1]
    : fog
      ? [0.81, 0.86, 0.92]
      : kind === 'heavy-rain'
        ? [0.54, 0.63, 0.79]
        : [0.7, 0.78, 0.9];
  const tint = night ? base : base.map((v, i) => mix(v, muted[i], cloud));
  return { kind, night, sun, start, hazeRate: 31 / range, cloud, top, horizon, tint };
}

// These are visual coverage fractions, not observed snow depths. Keep only
// two numbers between forecasts. A cold pavement retains snow, a warm one
// thaws into water which then evaporates. No timer or history buffer.
export class GroundWeather {
  private at?: number;
  private cover = 0;
  private wet = 0;

  update(view: ForecastView | null, seconds: number) {
    const kind = view?.kind ?? 'partly',
      hour = view?.ribbon[0];
    const mm = hour?.millimetres ?? 0;
    const rain =
      kind === 'heavy-rain'
        ? 1
        : kind === 'rain'
          ? 0.45 + 0.32 * clamp(mm / 4)
          : kind === 'drizzle'
            ? 0.18
            : kind === 'sleet'
              ? 0.4
              : 0;
    const snow = kind === 'snow' ? 0.5 + 0.5 * clamp(mm / 2) : kind === 'sleet' ? 0.33 : 0;
    const temperature = view?.temperature ?? 8,
      wind = Math.min(16, hour?.windSpeed ?? 2);
    const bearing = ((hour?.windFrom ?? 255) * Math.PI) / 180;
    // Frozen frames have no simulation clock. Read the current hour afresh
    // so a past shower cannot stay on screen forever in reduced motion.
    const first = !view || seconds === 0 || this.at === undefined || seconds < this.at;
    const elapsed = first ? 0 : seconds - (this.at ?? seconds);
    this.at = view ? seconds : undefined;
    const load = snow * clamp(1.05 - 0.13 * Math.max(0, temperature));
    const melt = Math.min(this.cover, elapsed * (Math.max(0, temperature) * 0.00016 + rain * 0.001));
    const packed = Math.min(load * 1.45, this.cover + elapsed * load * 0.0009);
    this.cover = first ? load : clamp(Math.max(load * 0.6, Math.max(this.cover, packed) - melt));
    const drying = (0.00025 + Math.max(0, temperature) * 0.00004 + wind * 0.00002) * (kind === 'clear' ? 1.5 : 1);
    const filling = Math.min(rain * 1.5, this.wet + elapsed * rain * 0.0012);
    this.wet = first
      ? rain
      : clamp(Math.max(rain * 0.68, Math.max(this.wet, filling) + melt - (rain ? 0 : elapsed * drying)));
    return {
      kind,
      rain,
      snow,
      cover: this.cover,
      wet: this.wet,
      seconds,
      wx: -Math.sin(bearing) * wind,
      wz: Math.cos(bearing) * wind,
    };
  }
}
export type Climate = ReturnType<GroundWeather['update']>;
export type Air = ReturnType<typeof atmosphere>;
export const ROAD = 1,
  PAVEMENT = 2,
  GRASS = 3,
  ROOF = 4,
  FOLIAGE = 5;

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
const reach = [0.54, 0.54, 0.78, 1.07, 1.07, 0.54];
const fractions = Float64Array.from({ length: 256 }, (_, i) => i / 255 - 0.5);
const grainOf = (cell: number) => Math.imul(cell, 0x9e3779b1) >>> 24;
const kept = (surface: number, x: number, z: number, y: number, drift: number, grain: number) =>
  surface === ROAD ? 1 - (0.75 + grain * 0.17) * tracks(x, z, y, drift + grain * 0.22) : 1;
function snowLevel(amount: number, drift: number, grain: number, share: number) {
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

export type WeatherBuffer = {
  pixels: Uint32Array;
  depth: Float32Array;
  material: Uint8Array;
  width: number;
  height: number;
  focal: number;
  sideRay?: Float64Array;
  zoom?: 1 | 2;
  camera: Camera;
  cp: number;
  sp: number;
  sky: Air;
  climate: Climate;
  shelter: Float32Array;
};
export const SHELTER_SCALE = 3,
  MAP_SIZE = 1024;
function overhead(map: Float32Array, x: number, z: number) {
  const u = x * SHELTER_SCALE + MAP_SIZE / 2,
    v = z * SHELTER_SCALE + MAP_SIZE / 2;
  return u < 0 || u >= MAP_SIZE || v < 0 || v >= MAP_SIZE ? -10 : map[(v | 0) * MAP_SIZE + (u | 0)];
}
function tint(p: number, r: number, g: number, b: number, k: number) {
  return opaque(blend(p & 255, r, k), blend((p >> 8) & 255, g, k), blend((p >> 16) & 255, b, k));
}

// The open ground in one view of the block: which pixels rain or snow reaches
// and what the maps say there. Water dries and snow settles a little in every
// frame, but where they lie only changes with the camera.
export class Exposed {
  private view = 0;
  readonly rows: Uint32Array;
  readonly at: Uint32Array;
  readonly cells: Uint32Array;
  readonly visibility: Float64Array;
  readonly share: Float64Array;
  readonly drift: Uint8Array;
  readonly puddle: Uint8Array;

  constructor(width: number, height: number) {
    const size = width * height;
    this.rows = new Uint32Array(height + 1);
    this.at = new Uint32Array(size);
    this.cells = new Uint32Array(size);
    this.visibility = new Float64Array(size);
    this.share = new Float64Array(size);
    this.drift = new Uint8Array(size);
    this.puddle = new Uint8Array(size);
  }

  forget() {
    this.view = 0;
  }

  find(b: WeatherBuffer, maps: SurfaceMaps) {
    const { depth, material, width, height, focal, cp, sp, camera, climate, sky, shelter } = b;
    const { x, z, c, s } = camera;
    const { wet, cover } = climate;
    // Read only the maps this weather needs, since each is made on first use.
    const view = (wet ? 1 : 0) | (cover ? 2 : 0);
    if (view === this.view) return this;
    this.view = view;
    const snow = cover ? maps.snow : undefined, puddles = wet ? maps.puddles : undefined;
    // The first two materials receive rain. Snow also settles on the rest.
    const lastSurface = cover ? FOLIAGE : PAVEMENT;
    const minDepth = Math.max(0.006, 1 / (sky.start + 31 / sky.hazeRate + 0.001));
    let n = 0;
    for (let row = 0; row < height; row++) {
      const vy = (row + 0.5 - height / 2) / focal,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      this.rows[row] = n;
      // Adjacent pixels of horizontal surfaces share depth within a row.
      // Reuse only exact matches, leaving sloped roofs fully perspective correct.
      let previous = -1, d = 0, y = 0, visibility = 0;
      for (let col = 0, i = row * width; col < width; col++, i++) {
        const surface = material[i];
        if (!surface || surface > lastSurface || depth[i] < minDepth) continue;
        if (previous !== depth[i]) {
          previous = depth[i];
          d = 1 / previous;
          y = camera.height + d * up;
          visibility = 1 - clamp(((d - sky.start) * sky.hazeRate) / 31);
        }
        if (!visibility) continue;
        const side = b.sideRay ? b.sideRay[col] : (col + 0.5 - width / 2) / focal;
        const wx = x + d * (side * c - forward * s),
          wz = z - d * (side * s + forward * c);
        if (surface !== FOLIAGE && overhead(shelter, wx, wz) > y + 0.42) continue;
        const cell = mapCell(wx, wz);
        this.at[n] = i;
        this.cells[n] = cell;
        this.visibility[n] = visibility;
        if (puddles) this.puddle[n] = puddles[cell];
        if (snow) {
          const drift = (this.drift[n] = snow[cell]);
          this.share[n] = kept(surface, wx, wz, y, fractions[drift], fractions[grainOf(cell)]);
        }
        n++;
      }
    }
    this.rows[height] = n;
    return this;
  }
}

// Water takes the sky colour at grazing angles. Keep lamp streaks and
// rain ripples without tracing reflected rays through the depth buffer.
export function paintSurfaces(
  buffer: WeatherBuffer, maps: SurfaceMaps, exposed = new Exposed(buffer.width, buffer.height),
) {
  const { material, pixels, height, focal, cp, sp, climate, sky } = buffer;
  const { wet, cover, seconds, rain } = climate;
  const { rows, at, cells, visibility, share, drift, puddle } = exposed.find(buffer, maps);
  const night = sky.night;
  const pulse = Math.floor(seconds * 9);
  const levels = maps.prepareWater(wet);
  const [skyR, skyG, skyB] = sky.horizon;
  const wetR = night ? 13 : 24, wetG = night ? 20 : 38, wetB = night ? 40 : 61;
  const frostR = night ? 122 : 224, frostG = night ? 151 : 237, frostB = night ? 192 : 248;
  const snowR = night ? 47 : 177, snowG = night ? 72 : 192, snowB = night ? 112 : 211;
  const amount = reach.map((k) => cover * k), strength = clamp(cover * 4);
  for (let row = 0; row < height; row++) {
    const vy = (row + 0.5 - height / 2) / focal,
      up = -sp - cp * vy,
      grazing = 0.59 + 0.32 * up;
    for (let n = rows[row]; n < rows[row + 1]; n++) {
      const i = at[n], surface = material[i], seen = visibility[n];
      const p = pixels[i], bright = p & 255;
      // Three channels all the way down: a packed colour would have to be
      // taken apart again for each coat.
      let r = bright, g = (p >> 8) & 255, b = (p >> 16) & 255;
      if (surface === FOLIAGE) {
        const dust = clamp((g * (night ? 2.3 : 1) - 85) / 38 + drift[n] / 255 - 0.45) * cover * seen;
        pixels[i] = opaque(blend(r, frostR, dust), blend(g, frostG, dust), blend(b, frostB, dust));
        continue;
      }
      if (wet && surface <= PAVEMENT) {
        const sheen = wet * seen * 0.56;
        r = blend(r, wetR, sheen);
        g = blend(g, wetG, sheen);
        b = blend(b, wetB, sheen);
        const water = levels[puddle[n] + (surface === ROAD ? 0 : 256)];
        if (water > 0 && up < 0) {
          const noise = Math.imul(cells[n] ^ pulse, 2654435761) >>> 24;
          const alpha = water * seen * grazing;
          const ripple = noise < rain * 9 ? 44 : 0;
          const glint = night ? Math.max(0, bright - 47) * 1.8 : 0;
          r = blend(r, skyR + glint + ripple, alpha);
          g = blend(g, skyG + glint * 0.65 + ripple + 6, alpha);
          b = blend(b, skyB + glint * 0.26 + ripple + 12, alpha);
        }
      }
      if (cover) {
        const snow = snowLevel(amount[surface], fractions[drift[n]], fractions[grainOf(cells[n])], share[n]) * strength * seen;
        if (snow) {
          const shade = surface === ROOF ? Math.min(1, bright / 140) : 0.7;
          const light = night ? Math.max(0, bright - 36) : 0;
          const l = drift[n] * 0.09 + shade * 29;
          r = blend(r, snowR + l + light * 1.6, snow);
          g = blend(g, snowG + l + light, snow);
          b = blend(b, snowB + l + light * 0.45, snow);
        }
      }
      pixels[i] = opaque(r, g, b);
    }
  }
}

// Mirror each lamp below the road plane. Rough wet paving stretches the
// highlight toward the camera. Only open, visible road pixels receive it.
export function lampReflections(b: WeatherBuffer, maps: SurfaceMaps, lamps: Point[]) {
  const zoom = b.zoom ?? 1;
  const { pixels, width, height, depth, material, camera, cp, sp, focal, climate, shelter } = b;
  const { x, z, c, s } = camera;
  for (const [lx, ly, lz] of lamps) {
    const dx = lx - x,
      dz = lz - z,
      f = -s * dx - c * dz;
    if (f < 2 || f > 76) continue;
    const drop = camera.height + ly - 0.3;
    const d = f * cp + sp * drop;
    const u = width / 2 + (focal * (c * dx - s * dz)) / d;
    const v = height / 2 + (focal * (cp * drop - sp * f)) / d;
    const span = Math.min(65, 12 + 1200 / d) / zoom,
      radius = Math.min(12, 2 + 164 / d) / zoom;
    if (u < -radius || u >= width + radius || v < -span || v >= height + span) continue;
    for (let row = Math.max(0, Math.floor(v - span)); row < Math.min(height, v + span); row++) {
      const fall = 1 - Math.abs(row - v) / span;
      const w = radius * (0.37 + 0.63 * fall);
      const shift = ((Math.imul(row, 0x6a09e667) >>> 24) / 255 - 0.5) * w * 0.55;
      const mid = u + shift;
      const vy = (row + 0.5 - height / 2) / focal,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      for (let col = Math.max(0, Math.floor(mid - w)); col < Math.min(width, mid + w); col++) {
        const i = row * width + col;
        if (material[i] !== ROAD && material[i] !== PAVEMENT) continue;
        const dist = 1 / depth[i];
        if (Math.abs(camera.height + dist * up - 0.14) > 0.22 || dist > f) continue;
        const side = (col + 0.5 - width / 2) / focal;
        const wx = x + dist * (side * c - forward * s),
          wz = z - dist * (side * s + forward * c);
        if (overhead(shelter, wx, wz) > 0.58) continue;
        const cell = mapCell(wx, wz),
          water = maps.waterAt(cell, climate.wet, material[i]);
        const k =
          clamp(1 - Math.abs(col - mid) / w) * fall * fall * climate.wet * (0.25 + 0.72 * water) * (1 - f / 115);
        pixels[i] = tint(pixels[i], 255, 191, 99, k);
      }
    }
  }
}

// A repeating 36 m volume follows the camera. The seeds live in world
// space, so turning a corner changes both parallax and apparent wind.
function wrap(v: number) {
  return v - 36 * Math.floor(v / 36 + 0.5);
}
export function precipitation(b: WeatherBuffer, maps: SurfaceMaps) {
  const zoom = b.zoom ?? 1;
  const { climate, camera, depth, pixels, width, height, focal, cp, sp, shelter, material, sky } = b;
  const { seconds, wx, wz, rain, snow } = climate;
  const { x, z, c, s } = camera;
  const centreX = x - 9 * s * cp,
    centreZ = z - 9 * c * cp,
    centreY = camera.height - 9 * sp,
    halfWidth = width / (2 * focal);
  for (let mode = 0; mode < 2; mode++) {
    const flake = mode === 1,
      amount = flake ? snow : rain;
    const count = Math.floor(amount * (flake ? 8200 : 8800) / zoom);
    const vx = wx * (flake ? 0.39 : 0.55),
      vz = wz * (flake ? 0.39 : 0.55);
    for (let i = 0; i < count; i++) {
      const h = Math.imul(i + 1 + mode * 9000, 0x9e3779b1);
      const seed = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
      const speed = (flake ? 1.15 : 6.8) * (0.78 + (seed & 255) / 570);
      const y = centreY + wrap(((Math.imul(seed, 0x51d7348d) >>> 0) / 4294967296) * 36 - speed * seconds - centreY);
      if (y < -7.1) continue;
      const v = centreZ + wrap(((Math.imul(seed, 0x85ebca6b) >>> 0) / 4294967296) * 36 + seconds * vz - centreZ);
      const across = (seed / 4294967296) * 36 + seconds * vx - centreX;
      if (flake) {
        // The sway costs more than all the rest and most flakes are out of
        // view. Turn those down first, allowing for the most it could add.
        const still = wrap(across);
        if (Math.abs(still) < 17.6) {
          const dx = centreX + still - x,
            dz = v - z,
            f = -s * dx - c * dz,
            d = cp * f - sp * (y - camera.height);
          if (d < 1.25 || d > 23.35 || Math.abs(c * dx - s * dz) > (d + 0.35) * halfWidth + 0.35) continue;
        }
      }
      const u = centreX + wrap(across + (flake ? 0.34 * Math.sin(seconds * 1.6 + i) : 0));
      const dx = u - x,
        dz = v - z,
        dy = y - camera.height;
      const f = -s * dx - c * dz,
        d = cp * f - sp * dy;
      if (d < 1.6 || d > 23) continue;
      const scale = focal / d;
      const col = Math.floor(width / 2 + (c * dx - s * dz) * scale);
      const row = Math.floor(height / 2 - (sp * f + cp * dy) * scale);
      if (col < 2 || row < 2 || col >= width - 2 || row >= height - 2) continue;
      const at = row * width + col;
      const roof = overhead(shelter, u, v);
      const ground = Math.max(roof, u > 8 && u < 41 ? -5.7 : 0.12);
      if (y < ground) {
        // Expanding rings where drops have just hit open water.
        if (
          flake ||
          ground - y > 1.3 ||
          ground > 0.3 ||
          !material[at] ||
          maps.waterAt(mapCell(u, v), climate.wet, material[at]) < 0.45
        )
          continue;
        const hit = Math.round(row - (ground - y) * cp * scale);
        const radius = Math.min(8 / zoom, Math.round((ground - y) * scale * 0.17));
        if (hit < 3 || hit >= height - 3 || col < radius || col >= width - radius || radius < 2) continue;
        for (let j = -radius; j <= radius; j++) {
          const offset = Math.round(1.6 * (1 - (j / radius) ** 2));
          for (let k = -1; k <= 1; k += 2) {
            const n = (hit + k * offset) * width + col + j;
            if ((material[n] === ROAD || material[n] === PAVEMENT) && Math.abs(depth[n] * d - 1) < 0.12)
              pixels[n] = tint(pixels[n], 185, 210, 239, 0.43);
          }
        }
        continue;
      }
      if (depth[at] * d > 1) continue;
      const alpha = clamp((23 - d) * 0.19) * clamp((d - 1.6) * 0.6) * (0.64 + (seed & 31) * 0.011);
      if (flake) {
        const size = Math.ceil((d < 6 ? 3 : d < 14 ? 2 : 1) / zoom);
        for (let j = 0; j < size; j++)
          for (let k = 0; k < size; k++) {
            const n = at + j * width + k;
            if (depth[n] * d <= 1) pixels[n] = tint(pixels[n], 244, 249, 255, alpha * (j === k ? 1 : 0.75));
          }
      } else {
        const lateral = (c * vx - s * vz) * scale * 0.024;
        const fall = (cp * speed + sp * (s * vx + c * vz)) * scale * 0.024;
        const length = Math.max(1, Math.min(14, Math.ceil(Math.hypot(lateral, fall))));
        for (let j = 0; j < length; j++) {
          const t = j / length;
          const px = col - Math.round(t * lateral),
            py = row - Math.round(t * fall);
          if (px < 0 || py < 0 || px >= width || py >= height) break;
          const n = py * width + px;
          if (depth[n] * d <= 1)
            pixels[n] = tint(pixels[n], 173, 206, 239, alpha * (1 - t * 0.72) * (sky.night ? 0.46 : 0.57));
        }
      }
    }
  }
}
