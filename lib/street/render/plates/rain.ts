// The lamps and the wet ground of a rainy night, in one go. `lampsOver` and `paintMoving` do
// the same one after the other, and each works out where on the street every pixel is: on a
// wet road under lamps, which is most of the picture in the dearest weather there is, that is
// done twice. The colours are theirs.
import { flat, found, sink, slope, type Land } from '@/lib/street/land';
import { mapCell, overhead, PAVEMENT, pools as holds, RIPPLE, ROAD, WET_NIGHT, type SurfaceMaps, type WeatherBuffer } from '@/lib/street/weather';
import { CORNER as LAMPS_CORNER, LAMPS_SEAM, POOLS, POOL_SCALE } from '../lamps';
import type { Pages } from '../pages';
import { MIXED } from './groups';

// Pixels are of one piece when they are as near as each other, but for this part. How far
// a lamp is seen to light anything.
const ALIKE = 0.015, DIM = 0.006;
// What is kept of a colour is counted in so many parts, and a channel has 32 steps: together
// they just fit into 16 bits, and so red and blue are worked out in one multiplication.
const PARTS = 2048, FIVE = 0x001f001f, EIGHT = 0x00f800f8;
// What is brighter than this shines in a puddle, by so much, and warmly.
const BRIGHT = 47, GLINT = 1.8, GREEN = 0.65, BLUE = 0.26;

export function lampsInRain(b: WeatherBuffer, maps: SurfaceMaps, pools: Uint8Array, step: 1 | 2, town?: Pages) {
  const { pixels, depth, material, width, height, focal, cp, sp, camera, climate, sky, shelter, afar, sideRay, land = flat as Land } = b;
  const { x, z, c, s, height: eye } = camera, { wet, rain, seconds } = climate, { puddles } = maps, levels = maps.prepareWater(wet);
  const [climb, fall, top, crease, none, edge] = slope(land), seam = town ? LAMPS_SEAM : -Infinity;
  const mixed = MIXED, road = ROAD, pavement = PAVEMENT, dry = holds, [wetR, wetG, wetB] = WET_NIGHT, [skyR, skyG, skyB] = sky.horizon;
  const pulse = Math.floor(seconds * 9), drops = rain ? Math.ceil(rain * 9) : 0, { start, hazeRate } = sky, minDepth = Math.max(DIM, 1 / (start + 31 / hazeRate + 0.001));
  const ends = step === 2 ? [0, 1, width, width + 1] : [0], pairs = new Uint16Array(material.buffer, material.byteOffset, material.length >> 1);
  for (let row = 0; row < height; row += step) {
    const vy = (row + step / 2 - height / 2) / focal, forward = cp - sp * vy, up = -sp - cp * vy, grazing = 0.59 + 0.32 * up;
    for (let col = 0, first = row * width; col < width; col += step, first += step) {
      let whole = false;
      if (step === 2) {
        const upper = pairs[first >> 1], lower = pairs[(first + width) >> 1];
        if (!(upper | lower)) continue;
        if (upper === lower && (upper & 255) === upper >> 8) {
          // All of a roof, or of a wall that no lamp reaches.
          const surface = upper & 255;
          if (surface < mixed && surface !== road && surface !== pavement) continue;
          const near = depth[first], most = near * (1 + ALIKE), least = near * (1 - ALIKE);
          const right = depth[first + 1], below = depth[first + width], across = depth[first + width + 1];
          whole = right <= most && right >= least && below <= most && below >= least && across <= most && across >= least;
        }
      }
      // What they have in common, worked out for the first and again for any that is not
      // beside it. `k` is the light of a lamp, and the rest is the water.
      let known = -1, on = 0, k = 0, soaked = false, keep = 0, redBlue = 0, green = 0, glow = 0;
      for (let n = 0; n < ends.length; n++) {
        const i = first + ends[n], mark = material[i], lit = mark >= mixed, surface = lit ? mark - mixed : mark, ground = surface === road || surface === pavement;
        if (lit) material[i] = surface;
        else if (!ground) continue;
        if (!whole || !n) {
          const near = depth[i];
          if (near < DIM) continue;
          if (mark !== on || near > known * (1 + ALIKE) || near < known * (1 - ALIKE)) {
            known = near;
            on = mark;
            k = 0;
            soaked = false;
            const d = 1 / near, side = sideRay ? sideRay[col] : (col + 0.5 - width / 2) / focal;
            const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c), over = eye + d * up;
            if (lit) {
              const u = wx * POOL_SCALE + 512.5, v = wz * POOL_SCALE + 512.5;
              const strength = u < seam ? town!.at((u + LAMPS_CORNER) | 0, (v + LAMPS_CORNER) | 0) : u < 0 || v < 0 || u >= POOLS || v >= POOLS ? 0 : pools[(v | 0) * POOLS + (u | 0)];
              if (strength) {
                let y = over;
                if (wx < edge) {
                  sink(wx, wz);
                  y -= found[0];
                } else y = y - climb * (wz < top ? wz : top) - (wx < crease ? fall * (wx - crease) : none);
                if (y >= -0.1 && y <= 6) k = (strength / 255) * (y > 0 ? 1 - y / 6 : 1) * (d > 85 ? (170 - d) / 85 : 1);
              }
            }
            if (ground && near >= minDepth) {
              const haze = ((d - start) * hazeRate) / 31, seen = haze <= 0 ? 1 : haze >= 1 ? 0 : 1 - haze;
              if (seen && overhead(shelter, wx, wz, afar) <= over + 0.42) {
                const cell = mapCell(wx, wz), at = puddles[cell] + (surface === road ? 0 : 256), sheen = wet * seen * 0.56;
                const water = up < 0 && dry[at] ? levels[at] * seen * grazing : 0, damp = sheen * (1 - water);
                const ring = water && drops && Math.imul(cell ^ pulse, 2654435761) >>> 24 < drops ? RIPPLE : 0;
                soaked = true;
                keep = ((1 - sheen) * (1 - water) * PARTS) | 0;
                // The lightest there is must not run over into the channel beside it.
                const room = 255.9 - (keep * 248) / PARTS;
                const r = wetR * damp + (skyR + ring) * water + 4, g = wetG * damp + (skyG + ring + 6) * water + 4, blue = wetB * damp + (skyB + ring + 12) * water + 4;
                redBlue = ((r < room ? r : room) * 256) | (((blue < room ? blue : room) * 256) << 16);
                green = ((g < room ? g : room) * 256) | 0;
                glow = (GLINT * 256 * water) | 0;
              }
            }
          }
        }
        let p = pixels[i] | 0;
        if (k > 0) {
          const r = p & 255, g = (p >> 8) & 255, blue = (p >> 16) & 255;
          const r2 = (r + (r * 1.6 + 29) * k + 4) | 0, g2 = (g + (g * 0.86 + 20) * k + 4) | 0, b2 = (blue + 10 * k + 4) | 0;
          p = 0xff000000 | (b2 > 255 ? 248 : b2 & 248) << 16 | (g2 > 255 ? 248 : g2 & 248) << 8 | (r2 > 255 ? 248 : r2 & 248);
          if (!soaked) pixels[i] = p;
        }
        if (!soaked) {
          if (whole && k <= 0) {
            // Nothing for the other three either, but for the mark.
            if (lit) material[first + 1] = material[first + width] = material[first + width + 1] = surface;
            break;
          }
          continue;
        }
        const rb = (Math.imul((p >>> 3) & FIVE, keep) + redBlue) | 0, g = Math.imul((p >>> 11) & 31, keep) + green;
        if (glow && (p & 255) > BRIGHT) {
          const glint = Math.imul((p & 255) - BRIGHT, glow);
          const red = ((rb & 0xffff) + glint) >> 8, lime = (g + glint * GREEN) >> 8, blue = ((rb >>> 16) + glint * BLUE) >> 8;
          pixels[i] = 0xff000000 | (blue > 255 ? 248 : blue & 248) << 16 | (lime > 255 ? 248 : lime & 248) << 8 | (red > 255 ? 248 : red & 248);
        } else pixels[i] = 0xff000000 | ((rb >>> 8) & EIGHT) | (g & 0xf800);
      }
    }
  }
}
