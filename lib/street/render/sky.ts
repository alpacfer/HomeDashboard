// Everything behind the block.
import { streetColour } from '@/lib/shared/tv-art';
import type { Light } from '@/lib/shared/light';
import type { Air } from '@/lib/street/weather';
import type { Lens } from './lens';
import { skyline as horizonLine } from './skyline';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// Bake clouds once per forecast and project a strip of the panorama
// each frame. Overlapping cloud layers otherwise cost more than the street.
const SKY_WIDTH = 2048,
  SKY_HEIGHT = 174;
// Columns of the panorama to a radian.
export const bearings = SKY_WIDTH / (Math.PI * 2);
function skyStrip({ horizon, top, cloud }: Air) {
  const sky = new Uint32Array(SKY_WIDTH * SKY_HEIGHT);
  for (let y = 0; y < SKY_HEIGHT; y++) {
    const a = clamp(y / 157);
    sky.fill(
      streetColour(mix(horizon[0], top[0], a), mix(horizon[1], top[1], a), mix(horizon[2], top[2], a)),
      y * SKY_WIDTH,
      (y + 1) * SKY_WIDTH,
    );
  }
  for (let i = 0; i < 44 + cloud * 225; i += 5) {
    const x = Math.round(i * 2.4 * bearings),
      y = 14 + ((i * 83) % 140);
    const grey = cloud > 0.7 && i % 2 === 0 ? 55 : 0;
    for (let j = 0; j < 13; j++) {
      const radius = 7 + ((j * i + 37 * j) % 21) + cloud * 17,
        h = 2 + Math.floor(radius / 6) + cloud * 4;
      const px = x - j * 10,
        py = y - Math.round(4 * Math.sin(j * 1.32 + i) + Math.sin(j * 2.7));
      for (let row = Math.max(1, Math.ceil(py - h)); row <= Math.min(SKY_HEIGHT - 1, py + h); row++) {
        const w = Math.floor(radius * Math.sqrt(1 - ((row - py) / h) ** 2));
        const opacity = (1 - Math.abs(row - py) / h) * 0.19 + 0.078;
        for (let col = px - w; col <= px + w; col++) {
          const idx = row * SKY_WIDTH + (col & (SKY_WIDTH - 1)),
            p = sky[idx];
          sky[idx] = streetColour(
            mix(p & 255, horizon[0] + 22 - grey, opacity),
            mix((p >> 8) & 255, horizon[1] + 23 - grey, opacity),
            mix((p >> 16) & 255, horizon[2] + 32 - grey, opacity),
          );
        }
      }
    }
  }
  return sky;
}

export class Sky {
  private strip?: Uint32Array;
  // How far each column of the picture is from the middle one in the panorama,
  // by the width of the picture.
  private readonly columns = new Map<number, Int16Array>();
  // The same for a lens that zooms, and the focal length it is for.
  private zoomed = new Int16Array(0);
  private reach = 0;

  private column({ width, focal, tele }: Lens) {
    const measure = (column: Int16Array) => {
      for (let i = 0; i < width; i++) column[i] = Math.round(bearings * Math.atan((i - width / 2) / focal));
      return column;
    };
    if (tele !== 1) {
      if (this.reach === focal && this.zoomed.length === width) return this.zoomed;
      this.reach = focal;
      return measure((this.zoomed = this.zoomed.length === width ? this.zoomed : new Int16Array(width)));
    }
    let column = this.columns.get(width);
    if (!column) this.columns.set(width, (column = measure(new Int16Array(width))));
    return column;
  }

  // The clouds of another forecast, or another time of day.
  forget() {
    this.strip = undefined;
  }

  // Wherever `depth` holds nothing: a gradient and stars at night, a strip of the
  // drifting panorama by day, and the sun or the moon. All rows or some of them. `farthest`
  // is the farthest thing in every 8 x 8 pixels, if that is known: where it is something
  // there is no sky.
  paint(
    pixels: Uint32Array, depth: Float32Array, air: Air, light: Light, origin: number,
    from: number, to: number, lens: Lens, farthest?: Float32Array,
  ) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, zoom, camera } = lens, column = this.column(lens);
    const { top, horizon, sun } = air;
    const skyline = HEIGHT / 2 - FOCAL * Math.tan(camera.pitch), tiles = WIDTH / 8;
    if (light === 'night') {
      for (let y = from; y < to; y++) {
        const a = clamp(((skyline - y) * zoom) / 157);
        const colour = streetColour(mix(horizon[0], top[0], a), mix(horizon[1], top[1], a), mix(horizon[2], top[2], a));
        for (let tile = 0, first = y * WIDTH, at = (y >> 3) * tiles; tile < tiles; tile++, first += 8) {
          if (farthest && farthest[at + tile]) continue;
          for (let i = first; i < first + 8; i++) if (!depth[i]) pixels[i] = colour;
        }
      }
      for (let i = 0; i < (180 * sun) / zoom; i++) {
        const angle = camera.angle - i * 2.4;
        if (Math.cos(angle) < 0.62) continue;
        const x = Math.round(WIDTH / 2 + FOCAL * Math.tan(angle)),
          y = Math.round(skyline - (14 + ((i * 83) % 140)) / zoom);
        if (x >= 0 && x < WIDTH && y >= from && y < to && !depth[y * WIDTH + x])
          pixels[y * WIDTH + x] = streetColour(162, 177, 203);
      }
    } else {
      const strip = (this.strip ??= skyStrip(air));
      const last = Math.max(0, Math.min(HEIGHT, Math.round(skyline)));
      for (let row = from; row < to; row++) {
        const base = Math.min(SKY_HEIGHT - 1, (Math.round(skyline) - row) * zoom) * SKY_WIDTH;
        for (let tile = 0, at = (row >> 3) * tiles; tile < tiles; tile++) {
          if (farthest && farthest[at + tile]) continue;
          for (let col = tile * 8, end = col + 8, i = row * WIDTH + col; col < end; col++, i++)
            if (!depth[i]) pixels[i] = strip[row < last ? base + ((origin - column[col]) & (SKY_WIDTH - 1)) : 0];
        }
      }
    }
    horizonLine(pixels, depth, air, from, to, lens, column);
    const sunX = WIDTH / 2 + FOCAL * Math.sin(camera.angle - 1.61);
    const sunY = skyline - (light === 'day' ? 98 : 47) / zoom;
    const glow = 96 / zoom;
    if (sun <= 0 || Math.cos(camera.angle - 1.61) <= 0) return;
    for (let y = Math.max(from, Math.floor(sunY - glow)); y < Math.min(to, sunY + glow); y++) {
      for (let i = Math.max(0, Math.floor(sunX - glow)); i < Math.min(WIDTH, sunX + glow); i++) {
        if (depth[y * WIDTH + i]) continue;
        const xx = ((i - sunX) * zoom) ** 2, yy = ((y - sunY) * zoom) ** 2;
        const r = xx + yy;
        if (r >= 96 * 96) continue;
        let ray = 0;
        if (r >= 190 && light !== 'night' && sun > 0.6) {
          // cos(12θ) via double and triple angles, without per-pixel
          // atan2, cos or a general power. The solar disc skips r = 0.
          const cos2 = (xx - yy) / r;
          const cos4 = 2 * cos2 * cos2 - 1;
          const lobes = Math.max(0, cos4 * (4 * cos4 * cos4 - 3));
          const cube = lobes * lobes * lobes;
          ray = cube * cube * 0.22;
        }
        const k = sun * (r < 190 ? 1 : (0.78 + ray) * Math.max(0, 1 - Math.sqrt(r) / 96) ** 2);
        const at = y * WIDTH + i,
          p = pixels[at];
        pixels[at] = streetColour(
          mix(p & 255, 255, k),
          mix((p >> 8) & 255, 250, k),
          mix((p >> 16) & 255, light === 'night' ? 255 : 191, k),
        );
      }
    }
  }
}
