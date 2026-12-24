// Rain and snow in the air.
import { clamp, tint } from './colour';
import { mapCell, type SurfaceMaps } from './maps';
import { overhead, PAVEMENT, ROAD, type WeatherBuffer } from './surface';

// A repeating 36 m volume follows the camera. The seeds live in world
// space, so turning a corner changes both parallax and apparent wind.
function wrap(v: number) {
  return v - 36 * Math.floor(v / 36 + 0.5);
}
export function precipitation(b: WeatherBuffer, maps: SurfaceMaps) {
  const zoom = b.zoom ?? 1;
  const { climate, camera, depth, pixels, width, height, focal, cp, sp, shelter, material, sky } = b;
  const { seconds, wx, wz, rain, snow } = climate;
  const { x, z, c, s } = camera;
  const centreX = x - 9 * s * cp,
    centreZ = z - 9 * c * cp,
    centreY = camera.height - 9 * sp,
    halfWidth = width / (2 * focal);
  for (let mode = 0; mode < 2; mode++) {
    const flake = mode === 1,
      amount = flake ? snow : rain;
    const count = Math.floor(amount * (flake ? 8200 : 8800) / zoom);
    const vx = wx * (flake ? 0.39 : 0.55),
      vz = wz * (flake ? 0.39 : 0.55);
    for (let i = 0; i < count; i++) {
      const h = Math.imul(i + 1 + mode * 9000, 0x9e3779b1);
      const seed = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
      const speed = (flake ? 1.15 : 6.8) * (0.78 + (seed & 255) / 570);
      const y = centreY + wrap(((Math.imul(seed, 0x51d7348d) >>> 0) / 4294967296) * 36 - speed * seconds - centreY);
      if (y < -7.1) continue;
      const v = centreZ + wrap(((Math.imul(seed, 0x85ebca6b) >>> 0) / 4294967296) * 36 + seconds * vz - centreZ);
      const across = (seed / 4294967296) * 36 + seconds * vx - centreX;
      if (flake) {
        // The sway costs more than all the rest and most flakes are out of
        // view. Turn those down first, allowing for the most it could add.
        const still = wrap(across);
        if (Math.abs(still) < 17.6) {
          const dx = centreX + still - x,
            dz = v - z,
            f = -s * dx - c * dz,
            d = cp * f - sp * (y - camera.height);
          if (d < 1.25 || d > 23.35 || Math.abs(c * dx - s * dz) > (d + 0.35) * halfWidth + 0.35) continue;
        }
      }
      const u = centreX + wrap(across + (flake ? 0.34 * Math.sin(seconds * 1.6 + i) : 0));
      const dx = u - x,
        dz = v - z,
        dy = y - camera.height;
      const f = -s * dx - c * dz,
        d = cp * f - sp * dy;
      if (d < 1.6 || d > 23) continue;
      const scale = focal / d;
      const col = Math.floor(width / 2 + (c * dx - s * dz) * scale);
      const row = Math.floor(height / 2 - (sp * f + cp * dy) * scale);
      if (col < 2 || row < 2 || col >= width - 2 || row >= height - 2) continue;
      const at = row * width + col;
      const roof = overhead(shelter, u, v);
      const ground = Math.max(roof, u > 8 && u < 41 ? -5.7 : 0.12);
      if (y < ground) {
        // Expanding rings where drops have just hit open water.
        if (
          flake ||
          ground - y > 1.3 ||
          ground > 0.3 ||
          !material[at] ||
          maps.waterAt(mapCell(u, v), climate.wet, material[at]) < 0.45
        )
          continue;
        const hit = Math.round(row - (ground - y) * cp * scale);
        const radius = Math.min(8 / zoom, Math.round((ground - y) * scale * 0.17));
        if (hit < 3 || hit >= height - 3 || col < radius || col >= width - radius || radius < 2) continue;
        for (let j = -radius; j <= radius; j++) {
          const offset = Math.round(1.6 * (1 - (j / radius) ** 2));
          for (let k = -1; k <= 1; k += 2) {
            const n = (hit + k * offset) * width + col + j;
            if ((material[n] === ROAD || material[n] === PAVEMENT) && Math.abs(depth[n] * d - 1) < 0.12)
              pixels[n] = tint(pixels[n], 185, 210, 239, 0.43);
          }
        }
        continue;
      }
      if (depth[at] * d > 1) continue;
      const alpha = clamp((23 - d) * 0.19) * clamp((d - 1.6) * 0.6) * (0.64 + (seed & 31) * 0.011);
      if (flake) {
        const size = Math.ceil((d < 6 ? 3 : d < 14 ? 2 : 1) / zoom);
        for (let j = 0; j < size; j++)
          for (let k = 0; k < size; k++) {
            const n = at + j * width + k;
            if (depth[n] * d <= 1) pixels[n] = tint(pixels[n], 244, 249, 255, alpha * (j === k ? 1 : 0.75));
          }
      } else {
        const lateral = (c * vx - s * vz) * scale * 0.024;
        const fall = (cp * speed + sp * (s * vx + c * vz)) * scale * 0.024;
        const length = Math.max(1, Math.min(14, Math.ceil(Math.hypot(lateral, fall))));
        for (let j = 0; j < length; j++) {
          const t = j / length;
          const px = col - Math.round(t * lateral),
            py = row - Math.round(t * fall);
          if (px < 0 || py < 0 || px >= width || py >= height) break;
          const n = py * width + px;
          if (depth[n] * d <= 1)
            pixels[n] = tint(pixels[n], 173, 206, 239, alpha * (1 - t * 0.72) * (sky.night ? 0.46 : 0.57));
        }
      }
    }
  }
}
