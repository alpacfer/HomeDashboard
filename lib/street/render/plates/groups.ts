// Which parts of the block a moving camera draws, and in which order: the nearest
// first, so that what they hide is turned down pixel by pixel, and once the
// picture has filled up, whole groups at a time.
import { NEAR, type Lens } from '../lens';
import { GROUP } from '../block';
import { ALL, dotsOf } from '../fades';
import type { Raster } from '../raster';
import { across, ahead, brush, down, fill, lay, project, texU, texV } from './spans';
import { HOLES, OUTWARD, PLAIN, tones, WHOLE, WORDS, type Packed } from './packed';
import type { Texture } from '../mesh';

// The farthest thing in every 8 x 8 pixels, as `Tiles` has it. Nearness is never less than
// nought, and of two such fractions the larger is the larger as a whole number too, bit for
// bit: so they are compared as those, and none has to be turned into another kind first.
export function readTiles(depth: Float32Array, width: number, height: number, farthest: Float32Array) {
  const tiles = Math.ceil(width / 8), bits = new Int32Array(depth.buffer, depth.byteOffset, depth.length);
  const least = new Int32Array(farthest.buffer, farthest.byteOffset, farthest.length);
  farthest.fill(Infinity);
  for (let y = 0, i = 0; y < height; y++) {
    const first = (y >> 3) * tiles;
    for (let tile = first; tile < first + tiles; tile++, i += 8) {
      let far = least[tile];
      if (far === 0) continue;
      for (let k = i; k < i + 8; k++) if (bits[k] < far) far = bits[k];
      least[tile] = far;
    }
  }
}

// One of the packs that a picture is made of: the square, or a part of the town.
export type Batch = {
  pack: Packed;
  // What light can fall on each face: see ./light.
  lit: Uint8Array;
  // Nothing of it is drawn that is farther ahead than this, or farther away.
  far: number;
  reach?: number;
  // A face that is in the shade all over is so only if it is nearer than this: further
  // off the shade is lighter, and each pixel is asked.
  sure: number;
  // Light or shade may also come from elsewhere on what lies west of this, in metres on the
  // ground or, with a `lean`, where the sun throws it.
  doubt: number;
  lean: number;
};

// What covers less than this many pixels, on a street that is moving, is not missed.
const SPECK = 0.7;
// How much of the list is drawn before the first look at what it hides, and
// between that and the second.
const LOOKS = [0.22, 0.5];
// The number of a group and that of its batch go into the fraction of a key.
const GROUPS = 4096, BATCHES = 256, KEYS = GROUPS * BATCHES;

export class Groups {
  // Of the groups in view: how near, with its number in the fraction.
  private keys = new Float64Array(0);
  private readonly farthest: Float32Array;
  private readonly tiles: number;
  // How many faces the last picture took.
  drawn = 0;

  constructor(private readonly lens: Lens) {
    this.tiles = Math.ceil(lens.width / 8);
    this.farthest = new Float32Array(this.tiles * Math.ceil(lens.height / 8));
  }

  // The whole block with what there is of the town, over a raster that has been cleared.
  draw(raster: Raster, batches: readonly Batch[], dark: (ink: number) => Uint32Array) {
    const { lens } = this, { width, height } = lens;
    const count = this.sort(batches), { keys } = this;
    brush.pixels = raster.pixels;
    brush.depth = raster.depth;
    brush.marks = raster.materials;
    brush.width = width;
    brush.height = height;
    brush.focal = lens.focal;
    brush.hazeStart = raster.hazeStart;
    brush.hazeRate = raster.shades.air.hazeRate;
    brush.tones = tones;
    brush.farthest = undefined;
    this.drawn = 0;
    let look = 0, hides = false;
    for (let k = 0; k < count; k++) {
      if (look < LOOKS.length && k >= count * LOOKS[look]) {
        readTiles(raster.depth, width, height, this.farthest);
        brush.farthest = this.farthest;
        hides = true;
        look++;
      }
      const key = keys[k], number = Math.round((key - Math.floor(key)) * KEYS), batch = batches[number >> 12], group = number & (GROUPS - 1);
      if (hides && this.hidden(batch.pack.spheres, group * 4)) continue;
      this.group(raster, batch, group, dark);
    }
  }

  private sort(batches: readonly Batch[]) {
    const { camera, cp, sp, halfX, halfY, planeX, planeY, focal } = this.lens, { x, z, height, c, s } = camera;
    let count = 0, most = 0;
    for (const { pack } of batches) most += pack.groups;
    if (this.keys.length < most) this.keys = new Float64Array(most);
    const { keys } = this;
    for (let n = 0; n < batches.length; n++) {
      const { pack: { spheres, groups, fades }, far, reach = Infinity } = batches[n];
      for (let group = 0; group < groups; group++) {
        const at = group * 4, radius = spheres[at + 3];
        const dx = spheres[at] - x, dy = spheres[at + 1] - height, dz = spheres[at + 2] - z;
        const forward = -s * dx - c * dz, d = cp * forward - sp * dy;
        if (d + radius < NEAR || d - radius > far || d * halfX - Math.abs(c * dx - s * dz) < -radius * planeX ||
            d * halfY - Math.abs(sp * forward + cp * dy) < -radius * planeY || radius * 2 * focal < SPECK * d) continue;
        const most = fades ? fades.reach[group] : reach;
        if (most < Infinity && dx * dx + dy * dy + dz * dz > most * most) continue;
        // A group is as near as its middle, but the ground that everything stands on
        // is large and goes last: it is what the rest hides.
        keys[count++] = Math.floor(Math.max(0, d + radius) * 8) + (n * GROUPS + group) / KEYS;
      }
    }
    keys.subarray(0, count).sort();
    return count;
  }

  // Whether everything in this sphere is behind what has been drawn.
  private hidden(spheres: Float32Array, at: number) {
    const { width, height, focal, camera, cp, sp } = this.lens, { farthest, tiles } = this, radius = spheres[at + 3];
    const dx = spheres[at] - camera.x, dy = spheres[at + 1] - camera.height, dz = spheres[at + 2] - camera.z;
    const forward = -camera.s * dx - camera.c * dz, d = cp * forward - sp * dy;
    const part = radius / d;
    if (d <= NEAR || part > 0.25) return false;
    const scale = focal / d, u = width / 2 + (camera.c * dx - camera.s * dz) * scale, v = height / 2 - (sp * forward + cp * dy) * scale;
    const far = part * (1 + 1.34 * part), wide = far * (focal + Math.abs(u - width / 2)) + 1, tall = far * (focal + Math.abs(v - height / 2)) + 1;
    const nearest = 1.000001 / (d - radius);
    const x0 = Math.max(0, u - wide) >> 3, x1 = Math.min(width - 1, u + wide) >> 3;
    const y0 = Math.max(0, v - tall) >> 3, y1 = Math.min(height - 1, v + tall) >> 3;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (farthest[y * tiles + x] < nearest) return false;
    return true;
  }

  private group(raster: Raster, { pack, lit, sure, doubt, lean }: Batch, group: number, dark: (ink: number) => Uint32Array) {
    const { lens } = this, { camera, cp, sp, halfX, halfY } = lens, { x, z, height, c, s } = camera, { shades } = raster;
    const { corners, starts, kinds, inks, surfaces, sizes, skins, textures, fades } = pack, half = lens.zoom === 2;
    const speck = SPECK / lens.focal, { spheres } = pack, ball = group * 4, up = spheres[ball + 1], radius = spheres[ball + 3];
    const shaded = cp * (-s * (spheres[ball] - x) - c * (spheres[ball + 2] - z)) - sp * (up - height) + radius < sure;
    const open = spheres[ball] + lean * up - radius * (1 + lean) >= doubt;
    let fade = -1;
    brush.dots = ALL;
    for (let face = group * GROUP, end = Math.min(pack.faces, face + GROUP); face < end; face++) {
      if (fades) {
        if (fades.of[face] !== fade) brush.dots = dotsOf(fades, (fade = fades.of[face]), camera);
        if (!brush.dots) continue;
      }
      const from = starts[face] * 5, count = starts[face + 1] - starts[face], kind = kinds[face];
      if (kind & OUTWARD && height >= corners[from + 11] &&
          (corners[from + 5] - corners[from]) * (z - corners[from + 2]) <
          (corners[from + 7] - corners[from + 2]) * (x - corners[from])) continue;
      // How far ahead its first corner is says how small it is.
      const ahead0 = cp * (-s * (corners[from] - x) - c * (corners[from + 2] - z)) - sp * (corners[from + 1] - height);
      if (sizes[face] < speck * ahead0) continue;
      let outside = 31, near = false;
      for (let i = 0, at = from; i < count; i++, at += 5) {
        const dx = corners[at] - x, dy = corners[at + 1] - height, dz = corners[at + 2] - z;
        const forward = -s * dx - c * dz;
        const u = (across[i] = c * dx - s * dz), v = (down[i] = -(sp * forward + cp * dy)), d = (ahead[i] = cp * forward - sp * dy);
        const w = d * halfX, h = d * halfY;
        outside &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
        if (d < NEAR) near = true;
      }
      if (outside || (count === 2 && near)) continue;
      this.drawn++;
      const light = lit[face], all = light === 1 && shaded, ramp = all ? dark(inks[face]) : shades.of(inks[face]);
      // The pixels that still have to be looked at for light carry a mark.
      const mark = surfaces[face] | (!all && (light || !open) ? MIXED : 0);
      if (count === 2) {
        wire(raster, ramp, mark);
        continue;
      }
      if (!project(count)) continue;
      brush.ramp = ramp;
      brush.mark = mark;
      if (kind & PLAIN) {
        brush.texels = undefined;
        brush.level = tones[(pack.shades[face] << 8) | 16];
      } else {
        const texture = textures[skins[face]];
        brush.texels = kind & WORDS ? legible(texture, lens.focal) : half && texture.coarse ? texture.coarse : texture.pixels;
        brush.shade = pack.shades[face] << 8;
        brush.holes = !!(kind & HOLES);
        for (let i = 0, at = from + 3; i < count; i++, at += 5) {
          texU[i] = corners[at];
          texV[i] = corners[at + 1];
        }
      }
      if (kind & (WHOLE | PLAIN)) {
        if (lay(0, 1, 2)) fill();
      } else fan(count);
    }
  }
}

// On a pixel whose light has not been settled by its face.
export const MIXED = 8;

// A face whose texture is stretched, or that is not quite flat: each triangle for
// itself. The corners of the second are put in front of it.
const spare = new Float64Array(60);
function fan(count: number) {
  const lists = [across, down, ahead, texU, texV];
  for (let k = 0; k < 5; k++) for (let i = 0; i < count; i++) spare[k * 12 + i] = lists[k][i];
  for (let i = 2; i < count; i++) {
    for (let k = 0; k < 5; k++) {
      lists[k][1] = spare[k * 12 + i - 1];
      lists[k][2] = spare[k * 12 + i];
    }
    if (project(3) && lay(0, 1, 2)) fill();
  }
}

// The lettering that a sign has room for, as in `../raster`, from its size and
// distance alone.
function legible(texture: Texture, focal: number) {
  const words = texture.words!, scale = focal / Math.max(ahead[0], ahead[1], ahead[2], ahead[3]);
  const wide = Math.min(Math.hypot(across[1] - across[0], down[1] - down[0]), Math.hypot(across[2] - across[3], down[2] - down[3])) * scale;
  const tall = Math.min(Math.hypot(across[3] - across[0], down[3] - down[0]), Math.hypot(across[2] - across[1], down[2] - down[1])) * scale;
  let i = 0;
  while (i < words.length - 1 && (wide < words[i].columns * 0.94 || tall < words[i].rows * 0.86)) i++;
  return words[i].pixels;
}

function wire({ pixels, depth, materials, lens: { width, height, focal } }: Raster, ramp: Uint32Array, mark: number) {
  const a = focal / ahead[0], b = focal / ahead[1];
  const x = width / 2 + across[0] * a, y = height / 2 + down[0] * a;
  const dx = width / 2 + across[1] * b - x, dy = height / 2 + down[1] * b - y;
  const steps = Math.min(2000, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, col = Math.floor(x + dx * t), row = Math.floor(y + dy * t);
    if (col < 0 || row < 0 || col >= width || row >= height) continue;
    const at = row * width + col, inv = (a + (b - a) * t) / focal;
    if (inv <= depth[at] || !((brush.dots >> (((row & 3) << 2) | (col & 3))) & 1)) continue;
    const haze = Math.min(31, Math.max(0, (1 / inv - brush.hazeStart) * brush.hazeRate)) | 0;
    pixels[at] = ramp[(haze << 5) | 16];
    depth[at] = inv;
    materials[at] = mark;
  }
}
