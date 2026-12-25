// A part of the town into a still shot, face by face, as `drawBlock` does it with the square.
// Of these there are only lists of numbers: see ./parts.
import { GROUP } from './block';
import { ALL, dotsOf } from './fades';
import { NEAR } from './lens';
import { solid, type Face } from './mesh';
import { OUTWARD, SHADES, type Packed } from './plates/packed';
import { slots, type Raster } from './raster';

// What `Raster.project` wants to know of a face, for one that only exists as numbers.
const face: Face = { points: [], texture: solid, colour: 0, shade: 1, surface: 0 };

// Over what has been drawn, nothing of it that is farther ahead than `far`, or farther away
// than `reach`.
export function drawPart(raster: Raster, pack: Packed, far: number, reach = Infinity) {
  const { camera, cp, sp, halfX, halfY, planeX, planeY } = raster.lens, { x, z, height, c, s } = camera, corner = slots;
  const { spheres, groups, faces, corners, starts, kinds, inks, shades, surfaces, skins, textures, fades } = pack;
  for (let group = 0; group < groups; group++) {
    const ball = group * 4, radius = spheres[ball + 3];
    const mx = spheres[ball] - x, my = spheres[ball + 1] - height, mz = spheres[ball + 2] - z;
    const before = -s * mx - c * mz, middle = cp * before - sp * my;
    if (middle + radius < NEAR || middle - radius > far || middle * halfX - Math.abs(c * mx - s * mz) < -radius * planeX ||
        middle * halfY - Math.abs(sp * before + cp * my) < -radius * planeY ||
        mx * mx + my * my + mz * mz > (fades ? fades.reach[group] : reach) ** 2) continue;
    let fade = -1;
    for (let index = group * GROUP, end = Math.min(faces, index + GROUP); index < end; index++) {
      if (fades) {
        if (fades.of[index] !== fade) raster.dots = dotsOf(fades, (fade = fades.of[index]), camera);
        if (!raster.dots) continue;
      }
      const from = starts[index] * 5, count = starts[index + 1] - starts[index];
      if (kinds[index] & OUTWARD && height >= corners[from + 11] &&
          (corners[from + 5] - corners[from]) * (z - corners[from + 2]) < (corners[from + 7] - corners[from + 2]) * (x - corners[from])) continue;
      let outside = 31, near = false;
      for (let i = 0, at = from; i < count; i++, at += 5) {
        const dx = corners[at] - x, dy = corners[at + 1] - height, dz = corners[at + 2] - z, forward = -s * dx - c * dz;
        const u = (corner.x[i] = c * dx - s * dz), v = (corner.y[i] = -(sp * forward + cp * dy)), d = (corner.w[i] = cp * forward - sp * dy);
        corner.u[i] = corners[at + 3];
        corner.v[i] = corners[at + 4];
        if (d < NEAR) near = true;
        const w = d * halfX, h = d * halfY;
        outside &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
      }
      if (outside || (count === 2 && near)) continue;
      face.texture = textures[skins[index]];
      face.shade = shades[index] / SHADES;
      raster.project(face, count, near, raster.shades.of(inks[index]), surfaces[index]);
    }
  }
  raster.dots = ALL;
}
