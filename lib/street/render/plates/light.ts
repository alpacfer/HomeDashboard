// Sun, shadow and street lamps on a plate. `sunlight` and `lampPools` ask of every
// pixel where on the street it is, and that costs as much as drawing the block. Most
// faces have one answer for all of them: a wall away from the sun is dark all over,
// and no lamp reaches a roof. Those are painted in the right colour to begin with.
// Of the rest, four pixels that lie together share one answer.
import { MAP_SIZE } from '@/lib/street/weather';
import { flat, found, sink, slope, type Land } from '@/lib/street/land';
import type { Point } from '../mesh';
import { SHADE_END, SHADE_FULL, shading } from '../needs';
import { FINE, type Pages } from '../pages';
import { CORNER, fades, inShade, SUN_SCALE } from '../shadows';
import { CORNER as LAMPS_CORNER, LAMPS_SEAM, POOLS, POOL_SCALE } from '../lamps';
import type { Raster, Shades } from '../raster';
import { MIXED } from './groups';
import type { Packed } from './packed';

// What light a face gets: none to think about, shade all over, or it depends.
export const OPEN = 0, DARK = 1, DEPENDS = 2;
// The sun's colour in the shade, as `sunlight` has it, and how far it is worked out. And how
// far a lamp is seen to light anything.
const FAR = 0.009, DIM = 0.006;

const shadeOf = (sun: number) => [1 - 0.44 * sun, 1 - 0.39 * sun, 1 - 0.22 * sun, 6 * sun + 4, 5 * sun + 4, 9 * sun + 4];
const darken = (p: number, [r, g, b, r0, g0, b0]: number[]) =>
  0xff000000 | ((((p >> 16) & 255) * b + b0) & 248) << 16 | ((((p >> 8) & 255) * g + g0) & 248) << 8 | (((p & 255) * r + r0) & 248);

// The colours of a face that is in the shade all over.
export class DarkShades {
  private ramps: (Uint32Array | undefined)[] = [];
  private from?: Shades;
  private sun = -1;

  constructor() {
    this.of = this.of.bind(this);
  }

  under(shades: Shades) {
    // Another sky is another list of ramps, and `air` a new object with it.
    if (this.from !== shades || this.sun !== shades.air.sun || this.air !== shades.air) this.ramps = [];
    this.from = shades;
    this.air = shades.air;
    this.sun = shades.air.sun;
    return this.of;
  }
  private air?: Shades['air'];

  private of(ink: number) {
    let ramp = this.ramps[ink];
    if (!ramp) {
      const shade = shadeOf(this.sun);
      while (this.ramps.length <= ink) this.ramps.push(undefined);
      ramp = this.ramps[ink] = this.from!.of(ink).map((colour) => darken(colour, shade));
    }
    return ramp;
  }
}

// Look at every cell of the shadow map under a face, corner to corner, a cell apart.
// `faces` at a time, because all of them take a second on the stick. `afar` is given for
// what is in the town, once it has all the pages under these.
export function sunOn(pack: Packed, shadows: Float32Array, lit: Uint8Array, from: number, to: number, afar?: Pages) {
  const { corners, starts } = pack, size = MAP_SIZE, scale = SUN_SCALE;
  for (let face = from; face < to; face++) {
    const at = starts[face] * 5, count = starts[face + 1] - starts[face];
    let open = false, dark = false;
    for (let i = 2; i < count && !(open && dark); i++) {
      const b = at + (i - 1) * 5, c = at + i * 5;
      const px = corners[b] - corners[at], py = corners[b + 1] - corners[at + 1], pz = corners[b + 2] - corners[at + 2];
      const qx = corners[c] - corners[at], qy = corners[c + 1] - corners[at + 1], qz = corners[c + 2] - corners[at + 2];
      const u0 = (corners[at] + 1.25 * corners[at + 1]) * scale + size / 2, v0 = (corners[at + 2] + 0.43 * corners[at + 1]) * scale + size / 2;
      const pu = (px + 1.25 * py) * scale, pv = (pz + 0.43 * py) * scale, qu = (qx + 1.25 * qy) * scale, qv = (qz + 0.43 * qy) * scale;
      const m = Math.min(4000, Math.max(1, Math.ceil(Math.hypot(pu, pv)))), n = Math.min(4000, Math.max(1, Math.ceil(Math.hypot(qu, qv))));
      for (let j = 0; j <= n && !(open && dark); j++)
        for (let k = 0, most = Math.ceil(m * (1 - j / n)); k <= most; k++) {
          const s = Math.min(k / m, 1 - j / n), t = j / n, u = u0 + s * pu + t * qu, v = v0 + s * pv + t * qv;
          // Beyond the map nothing is dark. It is far from any camera.
          const y = corners[at + 1] + s * py + t * qy;
          if (u < 0 && afar) {
            if (afar.at((u + CORNER) | 0, (v + CORNER) | 0) < (y + 0.48) * FINE) open = true;
            else dark = true;
          } else if (u < 0 || u >= size || v < 0 || v >= size || shadows[(v | 0) * size + (u | 0)] < y + 0.48) open = true;
          else dark = true;
          if (open && dark) break;
        }
    }
    lit[face] = open && dark ? DEPENDS : dark ? DARK : OPEN;
  }
}

// Which faces come near enough to a lamp, lit or not, for its pool to reach them.
export function lampsOn(pack: Packed, lamps: Point[], lit: Uint8Array) {
  const { corners, starts, faces } = pack, reach = 25 / POOL_SCALE + 1;
  for (let face = 0; face < faces; face++) {
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let at = starts[face] * 5; at < starts[face + 1] * 5; at += 5) {
      west = Math.min(west, corners[at]);
      east = Math.max(east, corners[at]);
      north = Math.min(north, corners[at + 2]);
      south = Math.max(south, corners[at + 2]);
    }
    lit[face] = lamps.some(([x, , z]) => x > west - reach && x < east + reach && z > north - reach && z < south + reach) ? DEPENDS : OPEN;
  }
}

// The same for some faces of the town, once all the pages under them are there. Everything
// near the seam depends, because there a lamp of the square may be run over.
export function poolsOn({ corners, starts }: Packed, afar: Pages, lit: Uint8Array, from: number, to: number) {
  const cell = (v: number) => (v * POOL_SCALE + POOLS / 2 + 0.5 + LAMPS_CORNER) | 0;
  for (let face = from; face < to; face++) {
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let at = starts[face] * 5; at < starts[face + 1] * 5; at += 5) {
      west = Math.min(west, corners[at]);
      east = Math.max(east, corners[at]);
      north = Math.min(north, corners[at + 2]);
      south = Math.max(south, corners[at + 2]);
    }
    let any = 0;
    for (let v = cell(north), end = cell(south); v <= end && !any; v++) for (let u = cell(west), last = cell(east); u <= last && !any; u++) any = afar.at(u, v);
    lit[face] = any ? DEPENDS : OPEN;
  }
}

// How the light of one pixel is handed to its neighbours: they lie on the same
// surface if they are nearly as far away.
const ALIKE = 0.02;
// The mark on two pixels side by side, read as one number: most of a picture has it on all
// four that share an answer, or on none, and either can be told at a glance.
const PAIR = MIXED | (MIXED << 8);
const pairsOf = (marks: Uint8Array) => new Uint16Array(marks.buffer, marks.byteOffset, marks.length >> 1);

// The sun on the pixels that still depend, `step` at a time across and down.
export function sunOver({ lens, pixels, depth, materials }: Raster, shadows: Float32Array, sun: number, step: 1 | 2, afar?: Pages) {
  const { width, height, focal, sideRay, camera, cp, sp } = lens, { x, z, c, s } = camera, eye = camera.height;
  const size = MAP_SIZE, scale = SUN_SCALE, [kr, kg, kb, r0, g0, b0] = shadeOf(sun), mixed = MIXED;
  const share = afar ? shading(camera) : 0, full = inShade(sun);
  const ends = step === 2 ? [0, 1, width, width + 1] : [0], pairs = step === 2 ? pairsOf(materials) : undefined, pair = PAIR;
  for (let row = 0; row < height; row += step) {
    const vy = (row + step / 2 - height / 2) / focal, forward = cp - sp * vy, up = -sp - cp * vy;
    // Along a row the place on the map runs evenly for every metre ahead.
    const ux = c, u0 = -forward * s + 1.25 * up, vx = -s, v0 = -forward * c + 0.43 * up;
    const ax = (x + 1.25 * eye) * scale + size / 2, az = (z + 0.43 * eye) * scale + size / 2;
    for (let col = 0, first = row * width; col < width; col += step, first += step) {
      let known = -1, dark = false, faint = false, part = 1, whole = false;
      if (pairs) {
        const upper = first >> 1, lower = (first + width) >> 1, a = pairs[upper], b = pairs[lower];
        if (!((a | b) & pair)) continue;
        if ((a & b & pair) === pair) {
          // All four have it. If they are of one piece as well, the first answers for all.
          const near = depth[first], most = near * (1 + ALIKE), least = near * (1 - ALIKE);
          const right = depth[first + 1], below = depth[first + width], across = depth[first + width + 1];
          whole = near >= FAR && right >= FAR && below >= FAR && across >= FAR && right <= most && right >= least &&
            below <= most && below >= least && across <= most && across >= least;
          if (whole) {
            pairs[upper] = a ^ pair;
            pairs[lower] = b ^ pair;
          }
        }
      }
      for (let k = 0; k < ends.length; k++) {
        const i = first + ends[k];
        if (!whole) {
          if (materials[i] < mixed) continue;
          materials[i] -= mixed;
        }
        const near = depth[i];
        if (near < FAR) continue;
        if (known < 0 || near > known * (1 + ALIKE) || near < known * (1 - ALIKE)) {
          known = near;
          const d = 1 / near, side = sideRay[col], y = eye + d * up;
          const u = ax + d * (side * ux + u0) * scale, v = az + d * (side * vx + v0) * scale;
          if (u < 0) {
            // The shadows of the town fade out in the distance.
            dark = share > 0 && d < SHADE_END && afar!.at((u + CORNER) | 0, (v + CORNER) | 0) >= (y + 0.48) * FINE;
            if (dark) part = d > SHADE_FULL ? share * (SHADE_END - d) * fades : share;
            faint = part < 1;
          } else {
            dark = !(u >= size || v < 0 || v >= size || shadows[(v | 0) * size + (u | 0)] < y + 0.48);
            faint = false;
          }
        }
        if (!dark) {
          if (whole) break;
          continue;
        }
        const p = pixels[i] | 0;
        if (faint) {
          const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
          pixels[i] = 0xff000000 | ((b + (b * (kb - 1) + b0 - 4) * part + 4) & 248) << 16 | ((g + (g * (kg - 1) + g0 - 4) * part + 4) & 248) << 8 | ((r + (r * (kr - 1) + r0 - 4) * part + 4) & 248);
        } else pixels[i] = full[(p >> 3) & 31] | full[32 + ((p >> 11) & 31)] | full[64 + ((p >> 19) & 31)];
      }
    }
  }
}

// The pools under the lamps on the pixels that depend: see `lampPools`.
const share = Float64Array.from({ length: 256 }, (_, i) => i / 255);
export function lampsOver({ lens, pixels, depth, materials }: Raster, pools: Uint8Array, land: Land = flat, step: 1 | 2, afar?: Pages) {
  const { width, height, focal, sideRay, camera, cp, sp } = lens, { x, z, c, s } = camera, eye = camera.height;
  const [climb, fall, top, crease, none, edge] = slope(land), mixed = MIXED, seam = afar ? LAMPS_SEAM : -Infinity;
  const ends = step === 2 ? [0, 1, width, width + 1] : [0], pairs = step === 2 ? pairsOf(materials) : undefined, pair = PAIR;
  for (let row = 0; row < height; row += step) {
    const vy = (row + step / 2 - height / 2) / focal, forward = cp - sp * vy, up = -sp - cp * vy;
    for (let col = 0, first = row * width; col < width; col += step, first += step) {
      let known = -1, k = 0, whole = false;
      // As in `sunOver`.
      if (pairs) {
        const upper = first >> 1, lower = (first + width) >> 1, a = pairs[upper], b = pairs[lower];
        if (!((a | b) & pair)) continue;
        if ((a & b & pair) === pair) {
          const near = depth[first], most = near * (1 + ALIKE), least = near * (1 - ALIKE);
          const right = depth[first + 1], below = depth[first + width], across = depth[first + width + 1];
          whole = near >= DIM && right >= DIM && below >= DIM && across >= DIM && right <= most && right >= least &&
            below <= most && below >= least && across <= most && across >= least;
          if (whole) {
            pairs[upper] = a ^ pair;
            pairs[lower] = b ^ pair;
          }
        }
      }
      for (let n = 0; n < ends.length; n++) {
        const i = first + ends[n];
        if (!whole) {
          if (materials[i] < mixed) continue;
          materials[i] -= mixed;
        }
        const near = depth[i];
        if (near < DIM) continue;
        if (known < 0 || near > known * (1 + ALIKE) || near < known * (1 - ALIKE)) {
          known = near;
          k = 0;
          const d = 1 / near, side = sideRay[col];
          const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c);
          const u = wx * POOL_SCALE + 512.5, v = wz * POOL_SCALE + 512.5;
          const strength = u < seam ? afar!.at((u + LAMPS_CORNER) | 0, (v + LAMPS_CORNER) | 0) : u < 0 || v < 0 || u >= POOLS || v >= POOLS ? 0 : pools[(v | 0) * POOLS + (u | 0)];
          if (strength) {
            let y = eye + d * up;
            if (wx < edge) {
              sink(wx, wz);
              y -= found[0];
            } else y = y - climb * (wz < top ? wz : top) - (wx < crease ? fall * (wx - crease) : none);
            if (y >= -0.1 && y <= 6) k = share[strength] * (y > 0 ? 1 - y / 6 : 1) * (d > 85 ? (170 - d) / 85 : 1);
          }
        }
        if (k <= 0) {
          if (whole) break;
          continue;
        }
        const p = pixels[i] | 0, r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
        const red = (r + (r * 1.6 + 29) * k + 4) | 0, green = (g + (g * 0.86 + 20) * k + 4) | 0, blue = (b + 10 * k + 4) | 0;
        pixels[i] = 0xff000000 | (blue > 255 ? 248 : blue & 248) << 16 | (green > 255 ? 248 : green & 248) << 8 | (red > 255 ? 248 : red & 248);
      }
    }
  }
}
