// What a plate is painted from: the square, and the parts of the town that its camera sees,
// each with what is known of the light on its faces. See `Batch` in ./groups.
import type { Afar } from '../afar';
import type { Camera } from '../lens';
import { LAMPS_WEST } from '../lamps';
import { blockEnd, LAMPS_END, SHADE_END, SHADE_FULL, shading } from '../needs';
import { ORIGIN, PAGE, type Pages } from '../pages';
import type { Part } from '../parts';
import { LEAN_X, LEAN_Z, SHADE_WEST } from '../shadows';
import type { Batch } from './groups';
import { poolsOn, sunOn } from './light';
import type { Packed } from './packed';

export type Shine = 'sun' | 'lamps' | 'none';

export function batchesOf(pack: Packed, lit: Uint8Array, parts: readonly Part[], camera: Camera, far: number, shine: Shine): Batch[] {
  const share = shading(camera), west = shine === 'lamps' ? LAMPS_WEST : shine === 'sun' && share ? SHADE_WEST : -Infinity, lean = shine === 'sun' ? LEAN_X : 0;
  const block: Batch = { pack, lit, far: blockEnd(camera, far), sure: Infinity, doubt: parts.length ? west : -Infinity, lean };
  return [block, ...parts.map(({ pack, lit, layer }): Batch => ({
    pack, lit: shine === 'none' ? nothing(pack.faces) : lit, far, reach: layer.reach, sure: share === 1 ? SHADE_FULL : -Infinity, doubt: -Infinity, lean: 0,
  }))];
}
let empty = new Uint8Array(0);
const nothing = (faces: number) => (empty.length < faces ? (empty = new Uint8Array(faces * 2)) : empty);

// A group that is wider than this has sun and shade on it anyway.
const WIDE = 16;
// Faces whose light is looked up in one plate.
const SETTLED = 500;

// Look up what light the faces of these parts get, wherever all the pages it takes are
// there. The rest is asked pixel by pixel until they are: the picture is the same.
export function settle(parts: readonly Part[], afar: Afar, { x: eyeX, z: eyeZ }: Camera, shadows: Float32Array | undefined) {
  const { made } = shadows ? afar.sun : afar.pools, end = shadows ? SHADE_END : LAMPS_END;
  let left = SETTLED;
  for (const part of parts) {
    // Of what is farther away than the light goes there are no pages, and where some were
    // missing the last time there has to be a new one before it is worth another look.
    if (!part.unknown || part.looked === made || afar.parts!.away(part.key, eyeX, eyeZ) > end) continue;
    const { pack: { spheres, groups, faces }, known } = part;
    for (let group = 0; group < groups && left > 0; group++) {
      if (known[group]) continue;
      const at = group * 4, x = spheres[at], y = spheres[at + 1], z = spheres[at + 2], radius = spheres[at + 3];
      let done = radius > WIDE;
      if (!done && shadows) {
        // The sun throws the ball that is round it onto the map as an oval.
        const u = x + LEAN_X * y, v = z + LEAN_Z * y, wide = radius * 1.61, deep = radius * 1.09;
        if (!covered(afar.sun, u - wide, u + wide, v - deep, v + deep, SHADE_WEST)) continue;
        sunOn(part.pack, shadows, part.lit, group * 16, Math.min(faces, group * 16 + 16), afar.sun);
        done = true;
      } else if (!done) {
        done = x + radius > LAMPS_WEST - 30;
        if (!done) {
          if (!covered(afar.pools, x - radius, x + radius, z - radius, z + radius, Infinity)) continue;
          poolsOn(part.pack, afar.pools, part.lit, group * 16, Math.min(faces, group * 16 + 16));
          done = true;
        }
      }
      left -= 16;
      known[group] = 1;
      part.unknown--;
    }
    if (left <= 0) return;
    part.looked = made;
  }
}

// Whether all the pages of a piece of the map are there, as far east as they go.
function covered(pages: Pages, west: number, east: number, north: number, south: number, end: number) {
  const page = (v: number) => Math.floor((v * pages.scale + ORIGIN) / PAGE), last = page(Math.min(east, end));
  for (let v = page(north); v <= page(south + 1); v++) for (let u = page(west); u <= last; u++) if (!pages.has(u, v)) return false;
  return true;
}
