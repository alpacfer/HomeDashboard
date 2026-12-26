// What stands on the horizon all round, far beyond the last house there is: woods, and the
// roofs of a town that goes on. The haze has nearly swallowed it. It is as far off wherever the
// camera goes, so it is drawn with the sky, a few pixels high.
import { streetColour } from '@/lib/shared/tv-art';
import type { Air } from '@/lib/street/weather';
import type { Lens } from './lens';

// Columns all round, as many as the panorama of the sky has.
export const ROUND = 2048;
// How high it is at the most, at the full size and without a tele lens, and how much of the
// haze is left out in the farther row of it and in the nearer one.
export const HIGHEST = 11;
const FAR = 0.13, NEAR = 0.24;
// Its foot is lost in the haze, over so many rows below the horizon: from higher up one sees
// down on that, and past where the last garden is.
const FOOT = 30, SHADES = 10;
// The colour that woods and roofs have from there, by day and by night, and a window.
const WOODS = [58, 84, 74] as const, DARK = [16, 24, 46] as const, WINDOW = [214, 170, 96] as const;

// A few waves that meet again after one time round, and crowns and gables on top of them.
const wave = (i: number, ...parts: readonly (readonly [times: number, high: number, from: number])[]) =>
  parts.reduce((sum, [times, high, from]) => sum + high * Math.sin((i * times * 2 * Math.PI) / ROUND + from), 0);
const luck = (n: number) => (Math.imul(n ^ (n >>> 7), 0x9e3779b1) >>> 0) / 4294967296;
const farther = new Uint8Array(ROUND), nearer = new Uint8Array(ROUND);
for (let i = 0; i < ROUND; i++) {
  farther[i] = Math.round(Math.min(HIGHEST, Math.max(3, 6.6 + wave(i, [3, 1.8, 0.4], [7, 1.2, 2], [31, 0.7, 1], [97, 0.6, 5]))));
  // Every sixteen columns it is a clump of trees, a roof with its gable, or a gap.
  const block = i >> 4, at = i & 15, kind = luck(block * 7 + 3), wide = 5 + Math.floor(3 * luck(block * 11 + 1)), away = Math.abs(at - 7.5);
  const thing = away > wide ? 0 : kind < 0.5 ? 2.4 * Math.sqrt(1 - (away / (wide + 1)) ** 2) : kind < 0.85 ? Math.min(2.4, 0.6 * (wide + 1 - away)) : 0;
  nearer[i] = Math.round(Math.min(HIGHEST, Math.max(1, 2.6 + wave(i, [5, 1, 1], [13, 0.6, 3]) + thing)));
}
export const ridges: readonly [far: Uint8Array, near: Uint8Array] = [farther, nearer];

// Wherever `depth` holds nothing, in some rows of a picture. `column` says how many columns of
// it all each column of the picture is from the middle one.
export function skyline(pixels: Uint32Array, depth: Float32Array, { horizon, night }: Air, from: number, to: number, { width, height, focal, zoom, tele, camera }: Lens, column: Int16Array) {
  const line = Math.round(height / 2 - focal * Math.tan(camera.pitch)), scale = tele / zoom, first = Math.max(from, line - Math.ceil(HIGHEST * scale)), last = Math.min(to, line + Math.round(FOOT / zoom));
  if (first >= last) return;
  const { round } = Math, origin = round((camera.angle * ROUND) / (2 * Math.PI)), body = night ? DARK : WOODS;
  const tone = (k: number) => streetColour(round(horizon[0] + (body[0] - horizon[0]) * k), round(horizon[1] + (body[1] - horizon[1]) * k), round(horizon[2] + (body[2] - horizon[2]) * k));
  const far = tone(night ? 2 * FAR : FAR), near = tone(night ? 2 * NEAR : NEAR), lit = streetColour(...(WINDOW.map((v, i) => round(horizon[i] + (v - horizon[i]) * 0.55)) as [number, number, number]));
  const foot = Array.from({ length: SHADES }, (_, i) => tone((night ? 2 : 1) * NEAR * (1 - (i + 0.5) / SHADES) ** 1.5)), deep = FOOT / zoom / SHADES;
  for (let x = 0; x < width; x++) {
    const at = (origin - column[x]) & (ROUND - 1), high = round(farther[at] * scale), low = round(nearer[at] * scale);
    for (let y = Math.max(first, line - Math.max(high, low)); y < last; y++) {
      const i = y * width + x;
      if (depth[i]) continue;
      const up = line - y;
      pixels[i] = up <= 0 ? foot[Math.min(SHADES - 1, Math.floor(-up / deep))] : up > low ? far : night && up === 1 + round(scale) && at % 13 === 0 && luck(at) < 0.45 ? lit : near;
    }
  }
}
