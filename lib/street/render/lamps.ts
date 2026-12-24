// The street lamps at night: the light they pool on the ground, and the halo
// round each bulb in view.
import { streetColour } from '@/lib/shared/tv-art';
import { CLIMB, CREASE, FALL, TOP, flat, type Land } from '@/lib/street/land';
import { NEAR, type Lens } from './lens';
import type { Instance, Mesh, Point } from './mesh';
import type { Raster } from './raster';

export const POOLS = 1024, POOL_SCALE = 2;
// The light of each strength in the pools, from none to all of it.
const share = Float64Array.from({ length: 256 }, (_, i) => i / 255);
// A bulb in view: where, how far, the depth cell that can hide it, and its halo.
export type Glow = { u: number; v: number; d: number; at: number; limit: number; radius: number; shown: boolean };

export class Lamps {
  pools = new Uint8Array(0);
  // Every lamp of the block that nobody has driven into.
  active: Point[] = [];
  private mesh?: Mesh;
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

  light(mesh: Mesh, outages: string) {
    if (this.mesh === mesh && outages === this.outages) return false;
    this.mesh = mesh;
    this.outages = outages;
    this.active = (mesh.lights ?? []).filter((_, i) => !outages.includes('/' + i + '/'));
    if (this.pools.length) this.pools.fill(0);
    else this.pools = new Uint8Array(POOLS * POOLS);
    for (const [lx, , lz] of this.active) {
      const cx = Math.round(lx * POOL_SCALE) + 512,
        cz = Math.round(lz * POOL_SCALE) + 512;
      for (let v = -25; v <= 25; v++)
        for (let u = -25; u <= 25; u++) {
          if (cx + u < 0 || cx + u >= POOLS || cz + v < 0 || cz + v >= POOLS) continue;
          const weight = Math.max(0, 1 - (u * u + v * v) / 625);
          const k = (cz + v) * POOLS + cx + u;
          this.pools[k] = Math.min(255, this.pools[k] + Math.round(weight ** 3 * 215));
        }
    }
    return true;
  }
}

// Light what stands in a pool. Given a raster, only the actors in it. No row
// needs another, here or in the halos, so they can be done some at a time.
export function lampPools(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, pools: Uint8Array, land: Land = flat, only?: Raster, from = 0, to = lens.height,
) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, sideRay, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera, materials = only?.materials, actor = only?.actor;
  // `land`, written out: to ask it for every pixel would allocate each answer.
  const climb = land === flat ? 0 : CLIMB, fall = land === flat ? 0 : FALL;
  for (let row = from; row < to; row++) {
    const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
      forward = cp - sp * vy,
      up = -sp - cp * vy;
    const left = only ? only.lefts[row] : 0, right = only ? only.rights[row] : WIDTH;
    for (let col = left, i = row * WIDTH + left; col < right; col++, i++) {
      if ((materials && materials[i] !== actor) || depth[i] < 0.006) continue;
      const d = 1 / depth[i], side = sideRay[col];
      const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c);
      // Bias by half a cell before truncating positive map coordinates.
      const u = wx * POOL_SCALE + 512.5,
        v = wz * POOL_SCALE + 512.5;
      if (u < 0 || v < 0 || u >= POOLS || v >= POOLS) continue;
      const strength = pools[(v | 0) * POOLS + (u | 0)];
      if (!strength) continue;
      // Above the road, though not to the centimetre. The lawns are at nought, give or
      // take a rounding error.
      const y = height + d * up - climb * (wz < TOP ? wz : TOP) - (wx < CREASE ? fall * (wx - CREASE) : 0);
      if (y < -0.1 || y > 6) continue;
      const p = pixels[i] | 0, r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
      const k = share[strength] * (y > 0 ? 1 - y / 6 : 1) * (d > 85 ? (170 - d) / 85 : 1);
      // `streetColour`, written out: a big lorry close by is thirty thousand pixels,
      // and to hand each its three fractions costs more than all the rest.
      const red = (r + (r * 1.6 + 29) * k + 4) | 0, green = (g + (g * 0.86 + 20) * k + 4) | 0, blue = (b + 10 * k + 4) | 0;
      pixels[i] = 0xff000000 | (blue > 255 ? 248 : blue & 248) << 16 | (green > 255 ? 248 : green & 248) << 8 | (red > 255 ? 248 : red & 248);
    }
  }
}

// The bulbs the block leaves in view. Only actors can cover them after that.
export function findGlows(lens: Lens, depth: Float32Array, lamps: Point[], fog: boolean) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, zoom, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera;
  const glows: Glow[] = [];
  for (const [lx, ly, lz] of lamps) {
    const dx = lx - x,
      dz = lz - z,
      dy = ly - height,
      f = -s * dx - c * dz,
      d = cp * f - sp * dy;
    if (d < NEAR) continue;
    const u = Math.round(WIDTH / 2 + (FOCAL * (c * dx - s * dz)) / d),
      v = Math.round(HEIGHT / 2 - (FOCAL * (sp * f + cp * dy)) / d);
    const at = v * WIDTH + u, limit = 1 / Math.max(0.1, d - 0.65);
    if (u < 0 || u >= WIDTH || v < 0 || v >= HEIGHT || depth[at] > limit) continue;
    const radius = Math.min(46, 4 + 450 / d) * (fog ? 1.65 : 1) / zoom;
    glows.push({ u, v, d, at, limit, radius, shown: true });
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
  for (const { u, v, d, radius, shown } of glows) {
    if (!shown) continue;
    for (let row = Math.max(from, Math.floor(v - radius)); row < Math.min(to, v + radius); row++)
      for (let col = Math.max(0, Math.floor(u - radius)); col < Math.min(WIDTH, u + radius); col++) {
        const i = row * WIDTH + col;
        if (materials && materials[i] !== actor) continue;
        const r = ((row - v) ** 2 + (col - u) ** 2) / (radius * radius);
        if (r >= 1) continue;
        if (depth[i] > 1 / Math.max(0.1, d - 0.9)) continue;
        const falloff = 1 - r;
        const k = (falloff * falloff * falloff) / (1 + 12 * r), p = pixels[i];
        pixels[i] = streetColour((p & 255) + 167 * k, ((p >> 8) & 255) + 113 * k, ((p >> 16) & 255) + 45 * k);
      }
  }
}
