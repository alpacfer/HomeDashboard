// Rain and snow in the air.
import { flat } from '@/lib/street/land';
import { CUT } from '@/lib/street/traffic';
import { clamp, tint } from './colour';
import { mapCell, type SurfaceMaps } from './maps';
import { overhead, PAVEMENT, ROAD, type WeatherBuffer } from './surface';
import { Columns, FURTHEST, NEAREST, swarm, wrap, type Swarm } from './volume';

// Made on first use, as many as this size of picture can ask for.
let drops: Swarm | undefined, flakes: Swarm | undefined;
const columns = new Columns();
// How far a flake sways to either side.
const SWAY = 0.34;
// The motorway where it is deepest, at the north end of the slope.
const LOWEST = -11.5;
// How far off a window mostly is for somebody inside. Nothing falls nearer than that.
const PANE = 2.4;

export function precipitation(b: WeatherBuffer, maps: SurfaceMaps) {
  const { rain, snow } = b.climate, zoom = b.zoom ?? 1;
  const most = Math.floor(8800 / zoom), thickest = Math.floor(8200 / zoom);
  if (rain) {
    if (!drops || drops.count < most) drops = swarm(false, most);
    fall(b, maps, drops, Math.floor(rain * 8800 / zoom), false);
  }
  if (snow) {
    if (!flakes || flakes.count < thickest) flakes = swarm(true, thickest);
    fall(b, maps, flakes, Math.floor(snow * 8200 / zoom), true);
  }
}

function fall(b: WeatherBuffer, maps: SurfaceMaps, swarm: Swarm, count: number, flake: boolean) {
  const zoom = b.zoom ?? 1;
  const { climate, camera, depth, pixels, width, height, focal, cp, sp, shelter, afar, material, sky, land = flat, indoors = -1 } = b;
  const { seconds, wx, wz, wet } = climate;
  const { x, z, c, s } = camera;
  const { x: startX, y: startY, z: startZ, speed, gleam, number, starts } = swarm;
  const { low, high } = columns, road = ROAD, pavement = PAVEMENT, nearest = indoors < 0 ? NEAREST : PANE, furthest = FURTHEST;
  const centreX = x - 9 * s * cp,
    centreZ = z - 9 * c * cp,
    centreY = camera.height - 9 * sp,
    halfWidth = width / (2 * focal),
    halfHeight = height / (2 * focal);
  const vx = wx * (flake ? 0.39 : 0.55),
    vz = wz * (flake ? 0.39 : 0.55);
  const puddles = flake || !wet ? undefined : maps.puddles, levels = maps.prepareWater(wet);
  const lateralSpeed = c * vx - s * vz, towards = sp * (s * vx + c * vz);
  columns.look(b, centreX, centreZ, seconds * vx, seconds * vz, flake ? SWAY : 0);
  for (let area = 0; area < high.length; area++) {
    const top = high[area], bottom = Math.max(LOWEST, low[area]);
    // Nothing is worth drawing below the motorway.
    if (top < LOWEST) continue;
    for (let i = starts[area], end = starts[area + 1]; i < end && number[i] < count; i++) {
      const y = centreY + wrap(startY[i] - speed[i] * seconds - centreY);
      if (y > top || y < bottom) continue;
      const dy = y - camera.height;
      const v = centreZ + wrap(startZ[i] + seconds * vz - centreZ), dz = v - z;
      const across = startX[i] + seconds * vx - centreX;
      let u = centreX + wrap(across);
      if (flake) {
        // The sway costs more than all the rest. Turn down first what is out of
        // view with the most it could add.
        if (Math.abs(u - centreX) < 17.6) {
          const dx = u - x, f = -s * dx - c * dz, d = cp * f - sp * dy;
          if (d < 1.25 || d > 23.35 || Math.abs(c * dx - s * dz) > (d + 0.35) * halfWidth + 0.35 ||
            Math.abs(sp * f + cp * dy) > (d + 0.35) * halfHeight + 0.35) continue;
        }
        u = centreX + wrap(across + SWAY * Math.sin(seconds * 1.6 + number[i]));
      }
      const dx = u - x;
      const f = -s * dx - c * dz,
        d = cp * f - sp * dy;
      if (d < nearest || d > furthest) continue;
      const scale = focal / d;
      const col = Math.floor(width / 2 + (c * dx - s * dz) * scale);
      const row = Math.floor(height / 2 - (sp * f + cp * dy) * scale);
      if (col < 2 || row < 2 || col >= width - 2 || row >= height - 2) continue;
      const at = row * width + col;
      // Behind something. Only a drop near the ground can still leave a ring.
      const hidden = depth[at] * d > 1;
      const street = land(u, v);
      if (hidden && (flake || y > street + 0.3)) continue;
      const roof = overhead(shelter, u, v, afar);
      const ground = Math.max(roof, street + (u > CUT.west && u < CUT.east ? CUT.floor : 0.12));
      if (y < ground) {
        // Expanding rings where drops have just hit open water.
        if (
          !puddles ||
          ground - y > 1.3 ||
          ground > street + 0.3 ||
          (material[at] !== road && material[at] !== pavement) ||
          levels[puddles[mapCell(u, v)] + (material[at] === road ? 0 : 256)] < 0.45
        )
          continue;
        const hit = Math.round(row - (ground - y) * cp * scale);
        const radius = Math.min(8 / zoom, Math.round((ground - y) * scale * 0.17));
        if (hit < 3 || hit >= height - 3 || col < radius || col >= width - radius || radius < 2) continue;
        for (let j = -radius; j <= radius; j++) {
          const share = j / radius, offset = Math.round(1.6 * (1 - share * share));
          for (let k = -1; k <= 1; k += 2) {
            const n = (hit + k * offset) * width + col + j;
            if ((material[n] === road || material[n] === pavement) && Math.abs(depth[n] * d - 1) < 0.12)
              pixels[n] = tint(pixels[n] | 0, 185, 210, 239, 0.43);
          }
        }
        continue;
      }
      if (hidden) continue;
      const alpha = clamp((23 - d) * 0.19) * clamp((d - 1.6) * 0.6) * gleam[i];
      if (flake) {
        const size = Math.ceil((d < 6 ? 3 : d < 14 ? 2 : 1) / zoom);
        for (let j = 0; j < size; j++)
          for (let k = 0; k < size; k++) {
            const n = at + j * width + k;
            if (depth[n] * d <= 1 && material[n] !== indoors) pixels[n] = tint(pixels[n] | 0, 244, 249, 255, alpha * (j === k ? 1 : 0.75));
          }
      } else {
        const lateral = lateralSpeed * scale * 0.024;
        const drop = (cp * speed[i] + towards) * scale * 0.024;
        // Not Math.hypot, which allocates.
        const length = Math.max(1, Math.min(14, Math.ceil(Math.sqrt(lateral * lateral + drop * drop))));
        const strength = sky.night ? 0.46 : 0.57;
        for (let j = 0; j < length; j++) {
          const t = j / length;
          const px = col - Math.round(t * lateral),
            py = row - Math.round(t * drop);
          if (px < 0 || py < 0 || px >= width || py >= height) break;
          const n = py * width + px;
          if (depth[n] * d <= 1 && material[n] !== indoors)
            pixels[n] = tint(pixels[n] | 0, 173, 206, 239, alpha * (1 - t * 0.72) * strength);
        }
      }
    }
  }
}
