// The height map, looked at along the sun's rays or from straight above, and
// the pass that darkens what the sun cannot reach. Rain and snow ask the one
// from above which ground is open to the sky.
import { MAP_SIZE, SHELTER_SCALE } from '@/lib/street/weather';
import { streetColour } from '@/lib/shared/tv-art';
import { flat, type Land } from '@/lib/street/land';
import { GROUP } from './block';
import { WIDTH, type Lens } from './lens';
import { ALIKE } from './lamps';
import { cutAway, type Mesh, type Vertex } from './mesh';
import { SHADE_END, SHADE_FULL, shading } from './needs';
import { FINE, ORIGIN, type Pages } from './pages';
import { HOLES, type Packed } from './plates/packed';
import { ANY, type Raster } from './raster';
import { Tops } from './tops';

// What is lower over the land than this casts no shadow, and shelters nothing. The road is
// what is over the motorway where it goes across.
const SHADE = 0.3, ROOF = 0.015;
// Bake the highest surface on each sun ray once per block. A low sun from
// the west casts the balcony rails on the pavement and the bridges on traffic.
const MAP = MAP_SIZE,
  SCALE = 5;
// Cells to a metre, for whoever else reads the map.
export const SUN_SCALE = SCALE;
// Where it ends in the west and the pages of the town begin: see ./afar.
export const SHADE_WEST = -MAP / 2 / SCALE;
//
// It takes as long as ten frames, so it can be made ahead of the first shower or
// the first sunrise: `grow` does some faces, and `whole` whatever is left.
export class HeightMap {
  private map?: Float32Array;
  private done = 0;
  // Let go once the map is made.
  private mesh?: Mesh;
  private coarse?: Tops;

  constructor(mesh: Mesh, private readonly vertical = false) {
    this.mesh = mesh;
  }

  get whole() {
    this.grow(Infinity);
    return this.map!;
  }

  // The same for a whole neighbourhood at a time.
  get tops() {
    return (this.coarse ??= new Tops(this.whole, MAP));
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
      const cutout = cutAway(texture);
      for (let i = 2; i < points.length; i++)
        raise(map, MAP, projected[0], projected[i - 1], projected[i], cutout ? pixels : undefined);
    }
    this.done = end;
    if (end === mesh.length) this.mesh = undefined;
    return true;
  }
}
// How the ground slides under the rays of the sun: so far to the west and to the north for
// every metre up.
export const LEAN_X = 1.25, LEAN_Z = 0.43;
// What casts a shadow has to be this much higher, or everything would lie in its own.
export const SLACK = 0.48;

// The same map for a square of the town, `size` cells to a side with (u, v) as the first of
// them, and heights in so many steps to a metre. Says whether anything of the pack is on it.
export function raisePack(
  map: Float32Array, size: number, u: number, v: number, steps: number, { corners, starts, spheres, groups, faces, kinds, skins, textures }: Packed,
  vertical: boolean, land: Land,
) {
  const scale = vertical ? SHELTER_SCALE : SCALE, leanX = vertical ? 0 : LEAN_X, leanZ = vertical ? 0 : LEAN_Z, least = vertical ? ROOF : SHADE;
  const wide = scale * Math.hypot(1, leanX), deep = scale * Math.hypot(1, leanZ);
  let any = false;
  for (let group = 0; group < groups; group++) {
    const at = group * 4, y = spheres[at + 1], radius = spheres[at + 3];
    const across = (spheres[at] + leanX * y) * scale - u, down = (spheres[at + 2] + leanZ * y) * scale - v;
    if (across + radius * wide < 0 || across - radius * wide > size || down + radius * deep < 0 || down - radius * deep > size) continue;
    for (let face = group * GROUP, end = Math.min(faces, face + GROUP); face < end; face++) {
      const from = starts[face] * 5, count = starts[face + 1] - starts[face];
      if (count < 3) continue;
      let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
      for (let i = 0, k = from; i < count; i++, k += 5) {
        const p = projected[i], h = corners[k + 1];
        p[0] = (corners[k] + h * leanX) * scale - u;
        p[1] = (corners[k + 2] + h * leanZ) * scale - v;
        p[2] = h * steps;
        p[3] = corners[k + 3];
        p[4] = corners[k + 4];
        west = Math.min(west, p[0]);
        east = Math.max(east, p[0]);
        north = Math.min(north, p[1]);
        south = Math.max(south, p[1]);
      }
      if (east < 0 || west > size || south < 0 || north > size) continue;
      let low = true;
      for (let k = from, last = from + count * 5; low && k < last; k += 5) low = corners[k + 1] - land(corners[k], corners[k + 2]) < least;
      if (low) continue;
      any = true;
      const holes = kinds[face] & HOLES ? textures[skins[face]].pixels : undefined;
      for (let i = 2; i < count; i++) raise(map, size, projected[0], projected[i - 1], projected[i], holes);
    }
  }
  return any;
}
// The corners of the face being raised, and which textures have holes in them.
const projected: Vertex[] = Array.from({ length: 8 }, () => [0, 0, 0, 0, 0]);

// Night only changes the colours, so the maps of the day still hold.
export function sameShape(a: Mesh | undefined, b: Mesh) {
  return a?.length === b.length && a.every(({ points, texture }, i) => {
    const other = b[i];
    return texture.pixels === other.texture.pixels && points.length === other.points.length &&
      points.every((p, j) => p.every((n, axis) => n === other.points[j][axis]));
  });
}

// Raise a map of so many cells to a side to one triangle, wherever its texture is not cut away.
function raise(map: Float32Array, size: number, a: Vertex, b: Vertex, c: Vertex, holes?: Uint8Array) {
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
    z1 = Math.min(size - 1, Math.floor(high[1] - 0.499999));
  const level = a[2] === b[2] && a[2] === c[2];
  for (let z = z0; z <= z1; z++) {
    const centre = z + 0.5, at = Math.min(high[1], Math.max(low[1], centre));
    const from = at < middle[1] ? low : middle, to = at < middle[1] ? middle : high;
    const p = low[0] + (high[0] - low[0]) * ((at - low[1]) / (high[1] - low[1]));
    const q = to[1] > from[1] ? from[0] + (to[0] - from[0]) * ((at - from[1]) / (to[1] - from[1])) : from[0];
    const left = Math.min(p, q), right = Math.max(p, q);
    const x0 = Math.max(0, Math.floor(left) - 1), x1 = Math.min(size, right + 1);
    // Well inside a level triangle there is nothing left to work out.
    const filled = level && !holes && centre > low[1] + 1e-6 && centre < high[1] - 1e-6;
    const dz = centre - a[1],
      sz = dz * cx,
      tz = dz * bx;
    for (let x = x0, j = z * size + x0; x < x1; x++, j++) {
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

// How much of the shade there is on a place in the town, so far ahead of a camera, and the
// number that makes a cell of the map of the square one of the pages.
export const fades = 1 / (SHADE_END - SHADE_FULL), CORNER = ORIGIN - MAP / 2;

// What the sun leaves of a colour in full shade, channel by channel: `shade[red]`, and the
// same 32 and 64 further on for green and blue. A channel has only 32 steps, so looking it
// up is the same as working it out.
const shade = new Uint32Array(96);
let shadeOf = -1;
export function inShade(sun: number) {
  if (shadeOf === sun) return shade;
  shadeOf = sun;
  for (let i = 0; i < 32; i++) {
    const v = i << 3;
    shade[i] = streetColour(v * (1 - 0.44 * sun) + 6 * sun, 0, 0) & 0xff;
    shade[32 + i] = streetColour(0, v * (1 - 0.39 * sun) + 5 * sun, 0) & 0xff00;
    shade[64 + i] = (streetColour(0, 0, v * (1 - 0.22 * sun) + 9 * sun) & 0xffffff | 0xff000000) >>> 0;
  }
  return shade;
}

// Of every two columns of two rows: how near the pixel was that asked, and whether it is in
// the shade.
const known = new Float32Array(WIDTH >> 1), shaded = new Uint8Array(WIDTH >> 1);

// Darken what the block keeps the sun from. Given a raster, only the actors in
// it. No row needs another, so they can be done some at a time. `afar` has the
// shadows of the town, west of what the map of the square covers. With `shared`, four pixels
// that lie together and are of one piece have one answer, as they do on a plate.
export function sunlight(
  lens: Lens, pixels: Uint32Array, depth: Float32Array, shadows: Float32Array, sun: number, only?: Raster,
  from = 0, to = lens.height, afar?: Pages, shared = false,
) {
  const { width, height: HEIGHT, focal: FOCAL, sideRay, camera, cp, sp } = lens;
  const { x, z, height, c, s } = camera, materials = only?.materials, actor = only?.actor, fours = only?.fours, any = ANY, slack = SLACK;
  const share = afar ? shading(camera) : 0, full = inShade(sun);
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
      if ((materials && materials[i] !== actor) || near < 0.009) continue;
      if (shared) {
        const at = col >> 1, before = known[at];
        if (near <= before * (1 + ALIKE) && near >= before * (1 - ALIKE)) {
          if (shaded[at]) {
            const p = pixels[i];
            pixels[i] = full[(p >> 3) & 31] | full[32 + ((p >> 11) & 31)] | full[64 + ((p >> 19) & 31)];
          }
          continue;
        }
        known[at] = near;
        shaded[at] = 0;
      }
      const d = 1 / near,
        side = sideRay[col],
        y = height + d * up;
      const u = (x + d * (side * c - forward * s) + 1.25 * y) * SCALE + 512;
      const v = (z - d * (side * s + forward * c) + 0.43 * y) * SCALE + 512;
      let dark = sun;
      if (u < 0) {
        if (!share || afar!.at((u + CORNER) | 0, (v + CORNER) | 0) < (y + slack) * FINE) continue;
        dark = sun * share * (d > SHADE_FULL ? (SHADE_END - d) * fades : 1);
        if (dark <= 0) continue;
      } else if (u >= MAP || v < 0 || v >= MAP || shadows[(v | 0) * MAP + (u | 0)] < y + slack) continue;
      const p = pixels[i];
      if (dark === sun) {
        if (shared) shaded[col >> 1] = 1;
        pixels[i] = full[(p >> 3) & 31] | full[32 + ((p >> 11) & 31)] | full[64 + ((p >> 19) & 31)];
        continue;
      }
      // Every pixel of a shade that fades has its own.
      known[col >> 1] = 0;
      pixels[i] = streetColour(
        (p & 255) * (1 - 0.44 * dark) + 6 * dark,
        ((p >> 8) & 255) * (1 - 0.39 * dark) + 5 * dark,
        ((p >> 16) & 255) * (1 - 0.22 * dark) + 9 * dark,
      );
    }
  }
}
