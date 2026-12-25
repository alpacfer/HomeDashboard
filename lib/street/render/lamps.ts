// The street lamps at night: the light they pool on the ground, and the halo
// round each bulb in view.
import { streetColour } from '@/lib/shared/tv-art';
import { flat, found, sink, slope, type Land } from '@/lib/street/land';
import { NEAR, WIDTH, type Lens } from './lens';
import type { Instance, Mesh, Point } from './mesh';
import { ORIGIN, type Pages } from './pages';
import { ANY, type Raster } from './raster';
import { Tops } from './tops';

export const POOLS = 1024, POOL_SCALE = 2;
// The first lamp of the town shines as far as this, and there its own maps begin: in metres,
// and in cells of the map of the square. And how to count cells as those maps do.
export const LAMPS_WEST = -157, LAMPS_SEAM = LAMPS_WEST * POOL_SCALE + POOLS / 2 + 0.5, CORNER = ORIGIN - POOLS / 2;
// Two pixels are of one piece if they are as near as each other, but for this part.
export const ALIKE = 0.02;
// The light of each strength in the pools, from none to all of it.
const shares = Float64Array.from({ length: 256 }, (_, i) => i / 255);
// A bulb in view: where, how far, the depth cell that can hide it, and its halo, and how much
// of that the haze leaves.
export type Glow = { u: number; v: number; d: number; at: number; limit: number; radius: number; shown: boolean; share: number };

export class Lamps {
  pools = new Uint8Array(0);
  // Every lamp of the block that nobody has driven into.
  active: Point[] = [];
  private mesh?: Mesh;
  private coarse?: Tops;
  // The numbers of those that are out, each between two strokes.
  outages = '';

  // Bake illumination once for each night scene, then sample it with the
  // surface position from the depth buffer. Road paint and kerbs stay visible.
  // Says whether the lamps are different from the last frame's.
  update(mesh: Mesh, actors: Instance[]) {
    let outages = '';
    for (const actor of actors) if (actor.broken && actor.bulb !== undefined) outages += '/' + actor.bulb + '/';
    return this.light(mesh, outages);
  }

  // Where the light of any of them falls, a neighbourhood at a time.
  get tops() {
    return (this.coarse ??= new Tops(this.pools, POOLS));
  }

  light(mesh: Mesh, outages: string) {
    if (this.mesh === mesh && outages === this.outages) return false;
    this.mesh = mesh;
    this.outages = outages;
    this.coarse = undefined;
    this.active = (mesh.lights ?? []).filter((_, i) => !outages.includes('/' + i + '/'));
    if (this.pools.length) this.pools.fill(0);
    else this.pools = new Uint8Array(POOLS * POOLS);
    for (const lamp of this.active) pool(this.pools, POOLS, lamp, -POOLS / 2, -POOLS / 2);
    return true;
  }
}

// The light that one lamp gives to a map of so many cells to a side, of which (west, north) is
// the first. Says whether it reaches that far.
export function pool(map: Uint8Array | Float32Array, size: number, [x, , z]: Point, west: number, north: number) {
  const cx = Math.round(x * POOL_SCALE) - west, cz = Math.round(z * POOL_SCALE) - north;
  if (cx < -25 || cz < -25 || cx >= size + 25 || cz >= size + 25) return false;
  for (let v = -25; v <= 25; v++)
    for (let u = -25; u <= 25; u++) {
      if (cx + u < 0 || cx + u >= size || cz + v < 0 || cz + v >= size) continue;
      const weight = Math.max(0, 1 - (u * u + v * v) / 625);
      const k = (cz + v) * size + cx + u;
      map[k] = Math.min(255, map[k] + Math.round(weight ** 3 * 215));
    }
  return true;
}

// Light what stands in a pool. Given a raster, only the actors in it. No row
// needs another, here or in the halos, so they can be done some at a time. `afar` has the
// pools of the town, where those of the square end. With `shared`, four pixels that lie
// together and are of one piece have one answer, as they do on a plate.
export function lampPools(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, pools: Uint8Array, land: Land = flat, only?: Raster, from = 0, to = lens.height, afar?: Pages,
  shared = false,
) {
  if (squarePools(lens, pixels, depth, pools, land, only, from, to, afar ? LAMPS_SEAM : 0, shared) && afar) townPools(lens, pixels, depth, afar, land, only, from, to, shared);
}
// The pools on what is east of `seam`. Says whether there was anything west of it. The two of
// them are apart because this one is on every frame of the square at night, and with the town
// in the middle of it, it took half as long again.
function squarePools(lens: Lens, pixels: Uint32Array, depth: Float32Array, pools: Uint8Array, land: Land, only: Raster | undefined, from: number, to: number, seam: number, shared: boolean) {
  const { width, height: HEIGHT, focal: FOCAL, sideRay, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera, materials = only?.materials, actor = only?.actor, fours = only?.fours, any = ANY;
  const [climb, fall, top, crease, none] = slope(land);
  let west = false;
  for (let row = from; row < to; row++) {
    const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
      forward = cp - sp * vy,
      up = -sp - cp * vy;
    const left = only ? only.lefts[row] : 0, right = only ? only.rights[row] : width;
    if (!(row & 1)) known.fill(0);
    for (let col = left, i = row * width + left; col < right; col++, i++) {
      if (fours && !(i & 3)) {
        while (col < right && !(fours[i >> 2] & any)) {
          col += 4;
          i += 4;
        }
        if (col >= right) break;
      }
      const near = depth[i];
      if ((materials && materials[i] !== actor) || near < 0.006) continue;
      if (shared) {
        const at = col >> 1, before = known[at];
        if (near <= before * (1 + ALIKE) && near >= before * (1 - ALIKE)) {
          if (answers[at]) lighten(pixels, i, answers[at]);
          continue;
        }
        known[at] = near;
        answers[at] = 0;
      }
      const d = 1 / near, side = sideRay[col];
      const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c);
      // Bias by half a cell before truncating positive map coordinates.
      const u = wx * POOL_SCALE + 512.5,
        v = wz * POOL_SCALE + 512.5;
      if (u < seam) {
        west = true;
        // The other pass has the answer to this one, and the pixel beside it may be ours.
        known[col >> 1] = 0;
        continue;
      }
      if (v < 0 || u >= POOLS || v >= POOLS) continue;
      const strength = pools[(v | 0) * POOLS + (u | 0)];
      if (!strength) continue;
      // Above the road, though not to the centimetre. The lawns are at nought, give or
      // take a rounding error.
      const y = height + d * up - climb * (wz < top ? wz : top) - (wx < crease ? fall * (wx - crease) : none);
      if (y < -0.1 || y > 6) continue;
      const k = shares[strength] * (y > 0 ? 1 - y / 6 : 1) * (d > 85 ? (170 - d) / 85 : 1);
      if (shared) answers[col >> 1] = k;
      lighten(pixels, i, k);
    }
  }
  return west;
}
// The same on what is west of the seam, where the ground is that of the town.
function townPools(lens: Lens, pixels: Uint32Array, depth: Float32Array, afar: Pages, land: Land, only: Raster | undefined, from: number, to: number, shared: boolean) {
  const { width, height: HEIGHT, focal: FOCAL, sideRay, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera, materials = only?.materials, actor = only?.actor, fours = only?.fours, any = ANY;
  const [climb, fall, top, crease, none, edge] = slope(land);
  for (let row = from; row < to; row++) {
    const vy = (row + 0.5 - HEIGHT / 2) / FOCAL, forward = cp - sp * vy, up = -sp - cp * vy;
    const left = only ? only.lefts[row] : 0, right = only ? only.rights[row] : width;
    if (!(row & 1)) known.fill(0);
    for (let col = left, i = row * width + left; col < right; col++, i++) {
      if (fours && !(i & 3)) {
        while (col < right && !(fours[i >> 2] & any)) {
          col += 4;
          i += 4;
        }
        if (col >= right) break;
      }
      const near = depth[i];
      if ((materials && materials[i] !== actor) || near < 0.006) continue;
      if (shared) {
        const at = col >> 1, before = known[at];
        if (near <= before * (1 + ALIKE) && near >= before * (1 - ALIKE)) {
          if (answers[at]) lighten(pixels, i, answers[at]);
          continue;
        }
        known[at] = near;
        answers[at] = 0;
      }
      const d = 1 / near, side = sideRay[col];
      const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c), u = wx * POOL_SCALE + 512.5;
      if (u >= LAMPS_SEAM) {
        known[col >> 1] = 0;
        continue;
      }
      const strength = afar.at((u + CORNER) | 0, (wz * POOL_SCALE + 512.5 + CORNER) | 0);
      if (!strength) continue;
      let y = height + d * up;
      if (wx < edge) {
        sink(wx, wz);
        y -= found[0];
      } else y = y - climb * (wz < top ? wz : top) - (wx < crease ? fall * (wx - crease) : none);
      if (y < -0.1 || y > 6) continue;
      const k = shares[strength] * (y > 0 ? 1 - y / 6 : 1) * (d > 85 ? (170 - d) / 85 : 1);
      if (shared) answers[col >> 1] = k;
      lighten(pixels, i, k);
    }
  }
}

// Of every two columns of two rows: how near the pixel was that asked, and what it heard.
const known = new Float32Array(WIDTH >> 1), answers = new Float64Array(WIDTH >> 1);

// `streetColour`, written out: a big lorry close by is thirty thousand pixels, and to hand
// each its three fractions costs more than all the rest.
function lighten(pixels: Uint32Array, i: number, k: number) {
  const p = pixels[i] | 0, r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
  const red = (r + (r * 1.6 + 29) * k + 4) | 0, green = (g + (g * 0.86 + 20) * k + 4) | 0, blue = (b + 10 * k + 4) | 0;
  pixels[i] = 0xff000000 | (blue > 255 ? 248 : blue & 248) << 16 | (green > 255 ? 248 : green & 248) << 8 | (red > 255 ? 248 : red & 248);
}

// How many metres before the end of what is drawn a halo begins to fade.
const FADING = 60;

// The bulbs the block leaves in view. Only actors can cover them after that. None is seen
// from `far` metres on.
export function findGlows(lens: Lens, depth: Float32Array, lamps: readonly Point[], fog: boolean, far = Infinity, glows: Glow[] = []) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, zoom, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera;
  for (const [lx, ly, lz] of lamps) {
    const dx = lx - x,
      dz = lz - z,
      dy = ly - height,
      f = -s * dx - c * dz,
      d = cp * f - sp * dy;
    if (d < NEAR || d >= far) continue;
    const u = Math.round(WIDTH / 2 + (FOCAL * (c * dx - s * dz)) / d),
      v = Math.round(HEIGHT / 2 - (FOCAL * (sp * f + cp * dy)) / d);
    const at = v * WIDTH + u, limit = 1 / Math.max(0.1, d - 0.65);
    if (u < 0 || u >= WIDTH || v < 0 || v >= HEIGHT || depth[at] > limit) continue;
    const radius = Math.min(46, 4 + 450 / d) * (fog ? 1.65 : 1) / zoom;
    glows.push({ u, v, d, at, limit, radius, shown: true, share: Math.min(1, (far - d) / FADING) });
  }
  return glows;
}

// The rows with the halo of every bulb that an actor has just stepped in front
// of, or out of the way. Nothing when there is none.
export function glowsChanged(glows: Glow[], depth: Float32Array, height: number) {
  let from = height, to = 0;
  for (let i = 0; i < glows.length; i++) {
    const glow = glows[i], shown = depth[glow.at] <= glow.limit;
    if (shown === glow.shown) continue;
    glow.shown = shown;
    from = Math.min(from, Math.max(0, Math.floor(glow.v - glow.radius)));
    to = Math.max(to, Math.min(height, Math.ceil(glow.v + glow.radius)));
  }
  return from < to ? { from, to } : undefined;
}

// A small warm halo only where the actual bulb is visible.
export function lampGlows(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, glows: Glow[], only?: Raster, from = 0, to = lens.height,
) {
  const { width: WIDTH } = lens, materials = only?.materials, actor = only?.actor;
  for (const { u, v, d, radius, shown, share } of glows) {
    if (!shown) continue;
    for (let row = Math.max(from, Math.floor(v - radius)); row < Math.min(to, v + radius); row++)
      for (let col = Math.max(0, Math.floor(u - radius)); col < Math.min(WIDTH, u + radius); col++) {
        const i = row * WIDTH + col;
        if (materials && (materials[i] | 128) !== actor) continue;
        const r = ((row - v) ** 2 + (col - u) ** 2) / (radius * radius);
        if (r >= 1) continue;
        if (depth[i] > 1 / Math.max(0.1, d - 0.9)) continue;
        const falloff = 1 - r;
        const k = (share * falloff * falloff * falloff) / (1 + 12 * r), p = pixels[i];
        pixels[i] = streetColour((p & 255) + 167 * k, ((p >> 8) & 255) + 113 * k, ((p >> 16) & 255) + 45 * k);
      }
  }
}
