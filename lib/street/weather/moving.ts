// Water and snow under a camera that moves. `paintGround` finds the open ground of
// a view once and then lives off that for the whole shot; here every frame is another
// view. So this looks once for every four pixels that lie together on one surface, and
// keeps nothing. The colours are those of `paintSurfaces`, so that nobody sees the
// weather change at a cut.
import { flat, found, sink, slope } from '@/lib/street/land';
import { clamp } from './colour';
import { fractions, grainOf, kept, mapCell, pools, reach, snowLevel, type SurfaceMaps } from './maps';
import { FOLIAGE, overhead, PAVEMENT, ROAD, ROOF, type WeatherBuffer } from './surface';

// Two pixels are of one piece when they are nearly as far away.
const ALIKE = 0.015;
// What a ring adds to the water it is in, and the colour of wet ground. A plate of a rainy
// night has a loop of its own, with the same: see ../render/plates/rain.
export const RIPPLE = 44, WET_DAY = [24, 38, 61], WET_NIGHT = [13, 20, 40];

export function paintMoving(b: WeatherBuffer, maps: SurfaceMaps, step: 1 | 2) {
  const { pixels, depth, material, width, height, focal, cp, sp, camera, climate, sky, shelter, afar, land = flat, sideRay } = b;
  const { x, z, c, s } = camera, { wet, cover, rain, seconds } = climate;
  if (!wet && !cover) return;
  const snow = cover ? maps.snow : undefined, puddles = wet ? maps.puddles : undefined, levels = maps.prepareWater(wet);
  const last = cover ? FOLIAGE : PAVEMENT, minDepth = Math.max(0.006, 1 / (sky.start + 31 / sky.hazeRate + 0.001));
  const [climb, fall, top, crease, none, edge] = slope(land);
  const night = sky.night, road = ROAD, pavement = PAVEMENT, roof = ROOF, foliage = FOLIAGE, holds = pools;
  const [skyR, skyG, skyB] = sky.horizon;
  const [wetR, wetG, wetB] = night ? WET_NIGHT : WET_DAY;
  const frostR = night ? 122 : 224, frostG = night ? 151 : 237, frostB = night ? 192 : 248;
  const snowR = night ? 47 : 177, snowG = night ? 72 : 192, snowB = night ? 112 : 211;
  const strength = clamp(cover * 4), pulse = Math.floor(seconds * 9), drops = rain && wet ? Math.ceil(rain * 9) : 0;
  const ends = step === 2 ? [0, 1, width, width + 1] : [0], { start, hazeRate } = sky;
  // The surfaces of two pixels side by side, read as one number. With this added, the top bit
  // of either half says that it is a wall or the like, on which nothing lies.
  const pairs = step === 2 ? new Uint16Array(material.buffer, material.byteOffset, material.length >> 1) : undefined, over = (127 - last) * 257;
  for (let row = 0; row < height; row += step) {
    const vy = (row + step / 2 - height / 2) / focal, forward = cp - sp * vy, up = -sp - cp * vy, grazing = 0.59 + 0.32 * up;
    for (let col = 0, first = row * width; col < width; col += step, first += step) {
      if (pairs) {
        const upper = pairs[first >> 1], lower = pairs[(first + width) >> 1];
        if (!(upper | lower) || ((upper + over) & (lower + over) & 0x8080) === 0x8080) continue;
      }
      // What the four have in common, worked out for the first and again for any that
      // is not beside it.
      let known = -1, on = 0, sheen = 0, water = 0, ripple = 0, white = 0, drift = 0, seen = 0;
      for (let n = 0; n < ends.length; n++) {
        const i = first + ends[n], surface = material[i];
        if (!surface || surface > last) continue;
        const near = depth[i];
        if (near < minDepth) continue;
        if (surface !== on || near > known * (1 + ALIKE) || near < known * (1 - ALIKE)) {
          known = near;
          on = surface;
          sheen = water = ripple = white = 0;
          const d = 1 / near, y = camera.height + d * up;
          const haze = ((d - start) * hazeRate) / 31;
          seen = haze <= 0 ? 1 : haze >= 1 ? 0 : 1 - haze;
          if (seen) {
            const side = sideRay ? sideRay[col] : (col + 0.5 - width / 2) / focal;
            const wx = x + d * (side * c - forward * s), wz = z - d * (side * s + forward * c);
            if (surface !== foliage && overhead(shelter, wx, wz, afar) > y + 0.42) seen = 0;
            else {
              const cell = mapCell(wx, wz);
              if (puddles && surface <= pavement) {
                sheen = wet * seen * 0.56;
                const at = puddles[cell] + (surface === road ? 0 : 256);
                if (up < 0 && holds[at]) {
                  water = levels[at] * seen * grazing;
                  if (drops && Math.imul(cell ^ pulse, 2654435761) >>> 24 < drops) ripple = RIPPLE;
                }
              }
              if (snow) {
                drift = snow[cell];
                const grain = fractions[grainOf(cell)];
                let above = y;
                if (wx < edge) {
                  sink(wx, wz);
                  above -= found[0];
                } else above -= climb * (wz < top ? wz : top) + (wx < crease ? fall * (wx - crease) : none);
                white = snowLevel(cover * reach[surface], fractions[drift], grain, kept(surface, wx, wz, above, fractions[drift], grain)) * strength * seen;
              }
            }
          }
        }
        if (!seen) continue;
        const p = pixels[i] | 0, bright = p & 255;
        let r = bright, g = (p >> 8) & 255, blue = (p >> 16) & 255;
        if (surface === foliage) {
          const dust = clamp((g * (night ? 2.3 : 1) - 85) / 38 + drift / 255 - 0.45) * cover * seen;
          if (dust <= 0) continue;
          r += (frostR - r) * dust;
          g += (frostG - g) * dust;
          blue += (frostB - blue) * dust;
        } else {
          if (sheen) {
            r += (wetR - r) * sheen;
            g += (wetG - g) * sheen;
            blue += (wetB - blue) * sheen;
            if (water > 0) {
              const glint = night && bright > 47 ? (bright - 47) * 1.8 : 0;
              r += (skyR + glint + ripple - r) * water;
              g += (skyG + glint * 0.65 + ripple + 6 - g) * water;
              blue += (skyB + glint * 0.26 + ripple + 12 - blue) * water;
            }
          }
          if (white > 0) {
            const light = night && bright > 36 ? bright - 36 : 0;
            const l = drift * 0.09 + (surface === roof ? (bright < 140 ? bright / 140 : 1) : 0.7) * 29;
            r += (snowR + l + light * 1.6 - r) * white;
            g += (snowG + l + light - g) * white;
            blue += (snowB + l + light * 0.45 - blue) * white;
          }
        }
        const r2 = (r + 4) | 0, g2 = (g + 4) | 0, b2 = (blue + 4) | 0;
        pixels[i] = 0xff000000 | (b2 > 255 ? 248 : b2 & 248) << 16 | (g2 > 255 ? 248 : g2 & 248) << 8 | (r2 > 255 ? 248 : r2 & 248);
      }
    }
  }
}
