// The height map, looked at along the sun's rays or from straight above, and
// the pass that darkens what the sun cannot reach. Rain and snow ask the one
// from above which ground is open to the sky.
import { MAP_SIZE, SHELTER_SCALE } from '@/lib/street/weather';
import { streetColour } from '@/lib/shared/tv-art';
import { flat } from '@/lib/street/land';
import type { Lens } from './lens';
import type { Mesh, Vertex } from './mesh';
import type { Raster } from './raster';

// What is lower over the land than this casts no shadow, and shelters nothing. The road is
// what is over the motorway where it goes across.
const SHADE = 0.3, ROOF = 0.015;
// Bake the highest surface on each sun ray once per block. A low sun from
// the west casts the balcony rails on the pavement and the bridges on traffic.
const MAP = MAP_SIZE,
  SCALE = 5;
// Cells to a metre, for whoever else reads the map.
export const SUN_SCALE = SCALE;
//
// It takes as long as ten frames, so it can be made ahead of the first shower or
// the first sunrise: `grow` does some faces, and `whole` whatever is left.
export class HeightMap {
  private map?: Float32Array;
  private done = 0;
  // Let go once the map is made.
  private mesh?: Mesh;

  constructor(mesh: Mesh, private readonly vertical = false) {
    this.mesh = mesh;
  }

  get whole() {
    this.grow(Infinity);
    return this.map!;
  }

  // Says whether there was anything left to do.
  grow(faces: number) {
    const { mesh, vertical } = this;
    if (!mesh) return false;
    const scale = vertical ? SHELTER_SCALE : SCALE, land = mesh.land ?? flat;
    const map = (this.map ??= new Float32Array(MAP * MAP).fill(-20));
    const end = Math.min(mesh.length, this.done + faces);
    for (let index = this.done; index < end; index++) {
      const { points, texture } = mesh[index];
      if (points.length < 3 || points.every((p) => p[1] - land(p[0], p[2]) < (vertical ? ROOF : SHADE))) continue;
      for (let i = 0; i < points.length; i++) {
        const p = points[i], q = projected[i];
        q[0] = (vertical ? p[0] : p[0] + p[1] * 1.25) * scale + 512;
        q[1] = (vertical ? p[2] : p[2] + p[1] * 0.43) * scale + 512;
        q[2] = p[1];
        q[3] = p[3];
        q[4] = p[4];
      }
      const { pixels } = texture;
      let cutout = cutouts.get(pixels);
      if (cutout === undefined) cutouts.set(pixels, (cutout = pixels.includes(0)));
      for (let i = 2; i < points.length; i++)
        raise(map, projected[0], projected[i - 1], projected[i], cutout ? pixels : undefined);
    }
    this.done = end;
    if (end === mesh.length) this.mesh = undefined;
    return true;
  }
}
// The corners of the face being raised, and which textures have holes in them.
const projected: Vertex[] = Array.from({ length: 8 }, () => [0, 0, 0, 0, 0]);
const cutouts = new WeakMap<Uint8Array, boolean>();

// Night only changes the colours, so the maps of the day still hold.
export function sameShape(a: Mesh | undefined, b: Mesh) {
  return a?.length === b.length && a.every(({ points, texture }, i) => {
    const other = b[i];
    return texture.pixels === other.texture.pixels && points.length === other.points.length &&
      points.every((p, j) => p.every((n, axis) => n === other.points[j][axis]));
  });
}

// Raise the map to one triangle, wherever its texture is not cut away.
function raise(map: Float32Array, a: Vertex, b: Vertex, c: Vertex, holes?: Uint8Array) {
  const bx = b[0] - a[0],
    bz = b[1] - a[1],
    cx = c[0] - a[0],
    cz = c[1] - a[1],
    det = bx * cz - bz * cx;
  if (Math.abs(det) < 0.01) return;
  // Most of these are long slivers across the map. Follow the edges down and
  // look only between them, with a cell to spare for roundoff.
  let low = a, middle = b, high = c;
  if (middle[1] < low[1]) [low, middle] = [middle, low];
  if (high[1] < low[1]) [low, high] = [high, low];
  if (high[1] < middle[1]) [middle, high] = [high, middle];
  const z0 = Math.max(0, Math.ceil(low[1] - 0.500001)),
    z1 = Math.min(MAP - 1, Math.floor(high[1] - 0.499999));
  const level = a[2] === b[2] && a[2] === c[2];
  for (let z = z0; z <= z1; z++) {
    const centre = z + 0.5, at = Math.min(high[1], Math.max(low[1], centre));
    const from = at < middle[1] ? low : middle, to = at < middle[1] ? middle : high;
    const p = low[0] + (high[0] - low[0]) * ((at - low[1]) / (high[1] - low[1]));
    const q = to[1] > from[1] ? from[0] + (to[0] - from[0]) * ((at - from[1]) / (to[1] - from[1])) : from[0];
    const left = Math.min(p, q), right = Math.max(p, q);
    const x0 = Math.max(0, Math.floor(left) - 1), x1 = Math.min(MAP, right + 1);
    // Well inside a level triangle there is nothing left to work out.
    const filled = level && !holes && centre > low[1] + 1e-6 && centre < high[1] - 1e-6;
    const dz = centre - a[1],
      sz = dz * cx,
      tz = dz * bx;
    for (let x = x0, j = z * MAP + x0; x < x1; x++, j++) {
      if (level) {
        if (a[2] <= map[j]) continue;
        if (filled && x > left + 1 && x < right - 2) {
          map[j] = a[2];
          continue;
        }
      }
      const dx = x + 0.5 - a[0];
      const s = (dx * cz - sz) / det,
        t = (tz - dx * bz) / det;
      if (s < 0 || t < 0 || s + t > 1) continue;
      const height = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]);
      if (height <= map[j]) continue;
      if (holes) {
        const u = a[3] + s * (b[3] - a[3]) + t * (c[3] - a[3]);
        const v = a[4] + s * (b[4] - a[4]) + t * (c[4] - a[4]);
        if (!holes[(u & 127) + ((v & 127) << 7)]) continue;
      }
      map[j] = height;
    }
  }
}

// Darken what the block keeps the sun from. Given a raster, only the actors in
// it. No row needs another, so they can be done some at a time.
export function sunlight(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, shadows: Float32Array, sun: number, only?: Raster,
  from = 0, to = lens.height,
) {
  const { width: WIDTH, height: HEIGHT, focal: FOCAL, sideRay, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera, materials = only?.materials, actor = only?.actor;
  for (let row = from; row < to; row++) {
    const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
      forward = cp - sp * vy,
      up = -sp - cp * vy;
    const left = only ? only.lefts[row] : 0, right = only ? only.rights[row] : WIDTH;
    for (let col = left, i = row * WIDTH + left; col < right; col++, i++) {
      if ((materials && materials[i] !== actor) || depth[i] < 0.009) continue;
      const d = 1 / depth[i],
        side = sideRay[col],
        y = height + d * up;
      const u = (x + d * (side * c - forward * s) + 1.25 * y) * SCALE + 512;
      const v = (z - d * (side * s + forward * c) + 0.43 * y) * SCALE + 512;
      if (u < 0 || u >= MAP || v < 0 || v >= MAP || shadows[(v | 0) * MAP + (u | 0)] < y + 0.48) continue;
      const p = pixels[i];
      pixels[i] = streetColour(
        (p & 255) * (1 - 0.44 * sun) + 6 * sun,
        ((p >> 8) & 255) * (1 - 0.39 * sun) + 5 * sun,
        ((p >> 16) & 255) * (1 - 0.22 * sun) + 9 * sun,
      );
    }
  }
}
