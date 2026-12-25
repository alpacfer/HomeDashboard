// The block as a moving camera wants it: plain lists of numbers. A camera that
// stands still draws the block once a shot and can take its time over nineteen
// thousand faces. One that moves draws it in every frame, so all that can be known
// of a face beforehand is worked out here, once.
import type { Mesh, Texture } from '../mesh';
import { solid } from '../mesh';
import { blockBounds, GROUP } from '../block';
import { fadesOf, type Fades } from '../fades';
import { inkOf } from '../raster';

// What a face is, in `kinds`.
export const OUTWARD = 1, // a side of a closed box, which has a back
  PLAIN = 2, // no texture
  HOLES = 4, // a texture with parts cut away
  WHOLE = 8, // flat, and its texture runs evenly over it: filled in one go
  WORDS = 16; // lettering, of which there are several sizes

// The shade of a texel by how light its face is and how far its detail has faded
// with distance: `tones[(shade << 8) | (fade << 5) | texel]`. The formula is that
// of `Raster.cover`, in 64 and 8 steps.
export const SHADES = 48, FADES = 8;
export const tones = new Uint8Array((64 << 8) | 256);
for (let shade = 0; shade < 64; shade++)
  for (let fade = 0; fade < FADES; fade++)
    for (let texel = 0; texel < 32; texel++) {
      const detail = texel < 10 || texel > 22 ? 1 : 0.22 + (0.78 * fade) / (FADES - 1);
      tones[(shade << 8) | (fade << 5) | texel] = Math.min(31, ((16 + (texel - 16) * detail) * shade) / SHADES + 0.5);
    }
export const shadeStep = (shade: number) => Math.min(63, Math.max(0, Math.round(shade * SHADES)));

export type Packed = {
  faces: number;
  // x, y, z, u, v of every corner, and where each face starts, counted in corners.
  corners: Float32Array;
  starts: Uint32Array;
  kinds: Uint8Array;
  inks: Uint16Array;
  shades: Uint8Array;
  surfaces: Uint8Array;
  // The length of its longest side or diagonal: what it can cover at the very most.
  sizes: Float32Array;
  // Its texture, as a number in `textures`.
  skins: Uint16Array;
  textures: Texture[];
  // x, y, z and radius of a sphere around every GROUP faces.
  spheres: Float32Array;
  groups: number;
  // Which of them are only there for a camera that is near, or only for one that is not.
  fades?: Fades;
};

const holes = new WeakMap<Uint8Array, boolean>();
function cutAway({ pixels }: Texture) {
  let cut = holes.get(pixels);
  if (cut === undefined) holes.set(pixels, (cut = pixels.includes(0)));
  return cut;
}

// Whether the corners are those of a parallelogram, on the ground and on the
// texture alike. Nearly all of them are.
function even(points: Mesh[number]['points']) {
  if (points.length !== 4) return points.length === 3;
  const [a, b, c, d] = points;
  for (let k = 0; k < 5; k++) if (Math.abs(a[k] + c[k] - b[k] - d[k]) > 1e-6) return false;
  return true;
}

const made = new WeakMap<Mesh, Packed>();
export function packed(mesh: Mesh): Packed {
  let pack = made.get(mesh);
  if (!pack) {
    const steps = packing(mesh, mesh.length);
    let step = steps.next();
    while (!step.done) step = steps.next();
    made.set(mesh, (pack = step.value));
  }
  return pack;
}

// The same in steps of so many faces, for a mesh that comes while the camera moves.
export function* packing(mesh: Mesh, faces: number): Generator<void, Packed> {
  const all = mesh.length, bounds = blockBounds(mesh), groups = Math.ceil(all / GROUP);
  let total = 0;
  for (const face of mesh) total += face.points.length;
  const corners = new Float32Array(total * 5), starts = new Uint32Array(all + 1);
  const kinds = new Uint8Array(all), inks = new Uint16Array(all), shades = new Uint8Array(all);
  const sizes = new Float32Array(all), surfaces = new Uint8Array(all), skins = new Uint16Array(all), spheres = new Float32Array(groups * 4);
  const textures: Texture[] = [], known = new Map<Texture, number>();
  bounds.forEach(({ x, y, z, radius }, i) => spheres.set([x, y, z, radius], i * 4));
  let n = 0;
  for (let i = 0; i < all; i++) {
    if (i && i % faces === 0) yield;
    const { points, texture, colour, shade, surface, outward } = mesh[i];
    let skin = known.get(texture);
    if (skin === undefined) known.set(texture, (skin = textures.push(texture) - 1));
    const plain = texture.pixels === solid.pixels;
    skins[i] = skin;
    inks[i] = inkOf(colour);
    shades[i] = shadeStep(shade);
    surfaces[i] = surface;
    kinds[i] = (outward ? OUTWARD : 0) | (plain ? PLAIN : 0) | (!plain && cutAway(texture) ? HOLES : 0) |
      (even(points) ? WHOLE : 0) | (texture.words && points.length === 4 ? WORDS : 0);
    for (const p of points) {
      for (const q of points) sizes[i] = Math.max(sizes[i], Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      corners.set(p, 5 * n++);
    }
    starts[i + 1] = n;
  }
  return { faces: all, corners, starts, kinds, inks, shades, surfaces, sizes, skins, textures, spheres, groups, fades: fadesOf(mesh, GROUP, spheres) };
}
