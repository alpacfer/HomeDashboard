// Water and snow on the block, and the lamps in the wet road.
import { flat } from '@/lib/street/land';
import type { Point } from '@/lib/street/render';
import { blend, clamp, opaque, tint } from './colour';
import type { Climate } from './climate';
import { fractions, grainOf, kept, mapCell, pools, reach, snowLevel, type SurfaceMaps } from './maps';
import { FOLIAGE, overhead, PAVEMENT, ROAD, ROOF, type WeatherBuffer } from './surface';

// Which of the two maps this weather needs.
const viewOf = (wet: number, cover: number) => (wet ? 1 : 0) | (cover ? 2 : 0);

// What a drop adds to the sky in the water where it lands.
const RIPPLE = 44;
// The ground with a ripple everywhere, while it is painted. Made on first use.
let ruffled = new Uint32Array(0);

// The open ground in one view of the block: which pixels rain or snow reaches
// and what the maps say there. Water dries and snow settles a little in every
// frame, but where they lie only changes with the camera.
//
// One of these is one shot, and nothing in it is shared: a second can be found
// and painted a few rows at a time, into pixels of its own, for the shot after
// this one. `forget` it when its camera changes.
export class Exposed {
  private view = 0;
  // Rows found so far, from the top.
  private found = 0;
  readonly rows: Uint32Array;
  readonly at: Uint32Array;
  readonly cells: Uint32Array;
  readonly visibility: Float64Array;
  readonly share: Float64Array;
  readonly drift: Uint8Array;
  readonly puddle: Uint8Array;
  // The part of it where water can stand, in the same order: where a row starts,
  // the pixels, their cells, and what is painted there with a ripple and without.
  // Signed, because a colour is a small integer that way: see ./colour.
  readonly pools: Uint32Array;
  readonly poolAt: Uint32Array;
  readonly poolCells: Uint32Array;
  readonly calm: Int32Array;
  readonly rippled: Int32Array;
  // How many rows, from the top, have those two colours.
  private ready = 0;

  constructor(width: number, height: number) {
    const size = width * height;
    this.rows = new Uint32Array(height + 1);
    this.at = new Uint32Array(size);
    this.cells = new Uint32Array(size);
    this.visibility = new Float64Array(size);
    this.share = new Float64Array(size);
    this.drift = new Uint8Array(size);
    this.puddle = new Uint8Array(size);
    this.pools = new Uint32Array(height + 1);
    this.poolAt = new Uint32Array(size);
    this.poolCells = new Uint32Array(size);
    this.calm = new Int32Array(size);
    this.rippled = new Int32Array(size);
  }

  forget() {
    this.view = 0;
    this.found = 0;
    this.ready = 0;
  }

  // Whether ripples can come and go in this weather without painting the ground.
  ripples({ wet, cover }: Climate) {
    return this.view === viewOf(wet, cover) && this.ready === this.pools.length - 1;
  }

  // Remember these rows as they have just been painted: `pixels` without ripples,
  // and `ruffled` with one everywhere.
  keep(pixels: Uint32Array, ruffled: Uint32Array, from: number, to: number, step: number) {
    const { pools, poolAt, calm, rippled } = this;
    for (let row = from; row < to; row += step)
      for (let k = pools[row], end = pools[row + 1]; k < end; k++) {
        const i = poolAt[k];
        calm[k] = pixels[i];
        rippled[k] = ruffled[i];
      }
    if (step === 1 && from <= this.ready) this.ready = Math.max(this.ready, to);
  }

  // The ground was painted for a dry sky, so the colours kept in the last shower
  // are not those of the next.
  drop() {
    this.ready = 0;
  }

  // As far down as the row `to`, going on from where it was left. Painting asks
  // for the rows it needs, so finding ahead of it is only to spread the work.
  find(b: WeatherBuffer, maps: SurfaceMaps, to = b.height) {
    const { depth, material, width, height, focal, cp, sp, camera, climate, sky, shelter, afar, land = flat } = b;
    const { x, z, c, s } = camera;
    const { wet, cover } = climate;
    // Read only the maps this weather needs, since each is made on first use.
    const view = viewOf(wet, cover);
    if (view !== this.view) {
      this.forget();
      this.view = view;
    }
    if (to <= this.found) return this;
    const snow = cover ? maps.snow : undefined, puddles = wet ? maps.puddles : undefined;
    // The first two materials receive rain. Snow also settles on the rest.
    const lastSurface = cover ? FOLIAGE : PAVEMENT;
    const minDepth = Math.max(0.006, 1 / (sky.start + 31 / sky.hazeRate + 0.001));
    const { rows, at, cells, visibility, share, drift, puddle } = this, foliage = FOLIAGE;
    const { pools: poolRows, poolAt, poolCells } = this, holds = pools, road = ROAD, pavement = PAVEMENT;
    // The lists are packed, so a row starts where the one above it ended.
    let n = this.found ? rows[this.found] : 0, k = this.found ? poolRows[this.found] : 0;
    for (let row = this.found; row < to; row++) {
      const vy = (row + 0.5 - height / 2) / focal,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      rows[row] = n;
      poolRows[row] = k;
      // Adjacent pixels of horizontal surfaces share depth within a row.
      // Reuse only exact matches, leaving sloped roofs fully perspective correct.
      let previous = -1, d = 0, y = 0, seen = 0;
      for (let col = 0, i = row * width; col < width; col++, i++) {
        const surface = material[i];
        if (!surface || surface > lastSurface || depth[i] < minDepth) continue;
        if (previous !== depth[i]) {
          previous = depth[i];
          d = 1 / previous;
          y = camera.height + d * up;
          seen = 1 - clamp(((d - sky.start) * sky.hazeRate) / 31);
        }
        if (!seen) continue;
        const side = b.sideRay ? b.sideRay[col] : (col + 0.5 - width / 2) / focal;
        const wx = x + d * (side * c - forward * s),
          wz = z - d * (side * s + forward * c);
        if (surface !== foliage && overhead(shelter, wx, wz, afar) > y + 0.42) continue;
        const cell = mapCell(wx, wz);
        at[n] = i;
        cells[n] = cell;
        visibility[n] = seen;
        if (puddles) {
          const sample = (puddle[n] = puddles[cell]);
          if (surface <= pavement && holds[sample + (surface === road ? 0 : 256)]) {
            poolAt[k] = i;
            poolCells[k++] = cell;
          }
        }
        if (snow) {
          const depth = (drift[n] = snow[cell]);
          share[n] = kept(surface, wx, wz, y - land(wx, wz), fractions[depth], fractions[grainOf(cell)]);
        }
        n++;
      }
    }
    rows[to] = n;
    poolRows[to] = k;
    this.found = to;
    return this;
  }

  // Where a strip that starts at `from` ends, with the open ground shared out
  // evenly over so many. Rows with none, such as the sky, come with the next.
  // Every row has to be found by now.
  strip(from: number, strips: number) {
    const { rows } = this, height = rows.length - 1, all = rows[height];
    const end = Math.min(all, rows[from] + Math.max(1, Math.ceil(all / strips)));
    let to = from + 1;
    while (to < height && rows[to] < end) to++;
    return rows[to] < all ? to : height;
  }
}

// All that weather does to the ground, on the rows from `from` to `to` or every
// `step`th of them, which must be as the light left them. Finds the ones `exposed`
// has not come to yet.
export function paintGround(
  buffer: WeatherBuffer, maps: SurfaceMaps, exposed: Exposed, lamps: readonly Point[] = [],
  from = 0, to = buffer.height, step = 1,
) {
  const { pixels, climate } = buffer, raining = climate.rain > 0 && climate.wet > 0;
  if (raining && ruffled.length < pixels.length) ruffled = new Uint32Array(pixels.length);
  const other = raining ? ruffled : undefined;
  paintSurfaces(buffer, maps, exposed, from, to, step, other);
  if (climate.wet && lamps.length) lampReflections(buffer, maps, lamps, from, to, step, other);
  if (!other) {
    exposed.drop();
    return;
  }
  exposed.keep(pixels, other, from, to, step);
  paintRipples(pixels, climate, exposed, from, to, step);
}

// Drops ruffle the puddles, other ones nine times a second. Where they do is all
// that changes in the rain from one frame to the next, and both colours of every
// puddle are known: see `Exposed.keep`.
export function paintRipples(
  pixels: Uint32Array, { rain, seconds }: Climate, exposed: Exposed, from: number, to: number, step = 1,
) {
  const { pools, poolAt, poolCells, calm, rippled } = exposed;
  const pulse = Math.floor(seconds * 9), share = Math.ceil(rain * 9);
  for (let row = from; row < to; row += step)
    for (let k = pools[row], end = pools[row + 1]; k < end; k++) {
      const noise = Math.imul(poolCells[k] ^ pulse, 2654435761) >>> 24;
      pixels[poolAt[k]] = noise < share ? rippled[k] : calm[k];
    }
}

// Water takes the sky colour at grazing angles. Keep lamp streaks and
// rain ripples without tracing reflected rays through the depth buffer.
// `ruffled` gets the same ground as `pixels`, but with a ripple in all its water.
export function paintSurfaces(
  buffer: WeatherBuffer, maps: SurfaceMaps, exposed = new Exposed(buffer.width, buffer.height),
  from = 0, to = buffer.height, step = 1, ruffled?: Uint32Array,
) {
  const { material, pixels, height, focal, cp, sp, climate, sky } = buffer;
  const { wet, cover } = climate;
  const { rows, at, cells, visibility, share, drift, puddle } = exposed.find(buffer, maps, to);
  const night = sky.night, road = ROAD, pavement = PAVEMENT, roof = ROOF, foliage = FOLIAGE;
  const levels = maps.prepareWater(wet);
  const [skyR, skyG, skyB] = sky.horizon;
  const wetR = night ? 13 : 24, wetG = night ? 20 : 38, wetB = night ? 40 : 61;
  const frostR = night ? 122 : 224, frostG = night ? 151 : 237, frostB = night ? 192 : 248;
  const snowR = night ? 47 : 177, snowG = night ? 72 : 192, snowB = night ? 112 : 211;
  const amount = reach.map((k) => cover * k), strength = clamp(cover * 4);
  for (let row = from; row < to; row += step) {
    const vy = (row + 0.5 - height / 2) / focal,
      up = -sp - cp * vy,
      grazing = 0.59 + 0.32 * up;
    for (let n = rows[row]; n < rows[row + 1]; n++) {
      const i = at[n], surface = material[i], seen = visibility[n];
      const p = pixels[i], bright = p & 255;
      // Three channels all the way down: a packed colour would have to be
      // taken apart again for each coat.
      let r = bright, g = (p >> 8) & 255, b = (p >> 16) & 255;
      // The same three with a ripple, where there is water.
      let r2 = 0, g2 = 0, b2 = 0, water = 0;
      if (surface === foliage) {
        const dust = clamp((g * (night ? 2.3 : 1) - 85) / 38 + drift[n] / 255 - 0.45) * cover * seen;
        pixels[i] = opaque(blend(r, frostR, dust), blend(g, frostG, dust), blend(b, frostB, dust));
        continue;
      }
      if (wet && surface <= pavement) {
        const sheen = wet * seen * 0.56;
        r = blend(r, wetR, sheen);
        g = blend(g, wetG, sheen);
        b = blend(b, wetB, sheen);
        water = up < 0 ? levels[puddle[n] + (surface === road ? 0 : 256)] : 0;
        if (water > 0) {
          const alpha = water * seen * grazing;
          const glint = night ? Math.max(0, bright - 47) * 1.8 : 0;
          if (ruffled) {
            r2 = blend(r, skyR + glint + RIPPLE, alpha);
            g2 = blend(g, skyG + glint * 0.65 + RIPPLE + 6, alpha);
            b2 = blend(b, skyB + glint * 0.26 + RIPPLE + 12, alpha);
          }
          r = blend(r, skyR + glint, alpha);
          g = blend(g, skyG + glint * 0.65 + 6, alpha);
          b = blend(b, skyB + glint * 0.26 + 12, alpha);
        }
      }
      if (cover) {
        const snow = snowLevel(amount[surface], fractions[drift[n]], fractions[grainOf(cells[n])], share[n]) * strength * seen;
        if (snow) {
          const shade = surface === roof ? Math.min(1, bright / 140) : 0.7;
          const light = night ? Math.max(0, bright - 36) : 0;
          const l = drift[n] * 0.09 + shade * 29;
          r = blend(r, snowR + l + light * 1.6, snow);
          g = blend(g, snowG + l + light, snow);
          b = blend(b, snowB + l + light * 0.45, snow);
          if (ruffled && water > 0) {
            r2 = blend(r2, snowR + l + light * 1.6, snow);
            g2 = blend(g2, snowG + l + light, snow);
            b2 = blend(b2, snowB + l + light * 0.45, snow);
          }
        }
      }
      pixels[i] = opaque(r, g, b);
      if (ruffled) ruffled[i] = water > 0 ? opaque(r2, g2, b2) : pixels[i];
    }
  }
}

// Mirror each lamp below the road plane. Rough wet paving stretches the
// highlight toward the camera. Only open, visible road pixels receive it.
// Goes over the same rows as paintSurfaces, after it.
export function lampReflections(
  b: WeatherBuffer, maps: SurfaceMaps, lamps: readonly Point[], from = 0, to = b.height, step = 1, ruffled?: Uint32Array,
) {
  const zoom = b.zoom ?? 1;
  const { pixels, width, height, depth, material, camera, cp, sp, focal, climate, shelter, afar, land = flat } = b;
  const { x, z, c, s } = camera, road = ROAD, pavement = PAVEMENT;
  const { wet } = climate, { puddles } = maps, levels = maps.prepareWater(wet);
  // By number: taking each lamp apart in the head of the loop puts all of it
  // inside a hidden `try`, where every fraction is allocated.
  for (let n = 0; n < lamps.length; n++) {
    const lamp = lamps[n], lx = lamp[0], ly = lamp[1], lz = lamp[2];
    const dx = lx - x,
      dz = lz - z,
      f = -s * dx - c * dz;
    if (f < 2 || f > 76) continue;
    // As far below the road there as the lamp is above it.
    const drop = camera.height + ly - 2 * land((x + lx) / 2, (z + lz) / 2) - 0.3;
    const d = f * cp + sp * drop;
    const u = width / 2 + (focal * (c * dx - s * dz)) / d;
    const v = height / 2 + (focal * (cp * drop - sp * f)) / d;
    const span = Math.min(65, 12 + 1200 / d) / zoom,
      radius = Math.min(12, 2 + 164 / d) / zoom;
    if (u < -radius || u >= width + radius || v < -span || v >= height + span) continue;
    const above = Math.max(0, Math.ceil((Math.floor(v - span) - from) / step));
    for (let row = from + above * step; row < Math.min(to, v + span); row += step) {
      const fall = 1 - Math.abs(row - v) / span;
      const w = radius * (0.37 + 0.63 * fall);
      const shift = ((Math.imul(row, 0x6a09e667) >>> 24) / 255 - 0.5) * w * 0.55;
      const mid = u + shift;
      const vy = (row + 0.5 - height / 2) / focal,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      for (let col = Math.max(0, Math.floor(mid - w)); col < Math.min(width, mid + w); col++) {
        const i = row * width + col;
        if (material[i] !== road && material[i] !== pavement) continue;
        const dist = 1 / depth[i];
        if (dist > f) continue;
        const side = (col + 0.5 - width / 2) / focal;
        const wx = x + dist * (side * c - forward * s),
          wz = z - dist * (side * s + forward * c);
        const ground = land(wx, wz);
        if (Math.abs(camera.height + dist * up - ground - 0.14) > 0.22) continue;
        if (overhead(shelter, wx, wz, afar) > ground + 0.58) continue;
        const water = levels[puddles[mapCell(wx, wz)] + (material[i] === road ? 0 : 256)];
        const k =
          clamp(1 - Math.abs(col - mid) / w) * fall * fall * wet * (0.25 + 0.72 * water) * (1 - f / 115);
        pixels[i] = tint(pixels[i] | 0, 255, 191, 99, k);
        if (ruffled) ruffled[i] = tint(ruffled[i] | 0, 255, 191, 99, k);
      }
    }
  }
}
