// The sky all round, as a picture that the graphics chip keeps: the clouds of one forecast or the
// stars, from the horizon up. The same clouds as in ../render/sky, but in every colour there is and
// with soft edges, because here nobody has to be quick.
import type { Air } from '@/lib/street/weather';
import { HIGHEST, ridges, ROUND } from '@/lib/street/render';

// Columns all round, and rows of a picture of 360 with the usual lens.
export const WIDE = ROUND, TALL = 176, RISE = 157;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function panorama({ horizon, top, cloud, night, sun }: Air): Uint8Array {
  const sky = new Float32Array(WIDE * TALL * 3);
  for (let y = 0; y < TALL; y++) {
    const a = Math.min(1, y / RISE);
    for (let x = 0; x < WIDE; x++) for (let k = 0; k < 3; k++) sky[(y * WIDE + x) * 3 + k] = mix(horizon[k], top[k], a);
  }
  // Lay a colour over a place, by so much of it.
  const lay = (x: number, y: number, colour: readonly number[], share: number) => {
    const at = (y * WIDE + (((x % WIDE) + WIDE) % WIDE)) * 3;
    for (let k = 0; k < 3; k++) sky[at + k] = mix(sky[at + k], colour[k], share);
  };
  const bearings = WIDE / (2 * Math.PI);
  if (night) {
    for (let i = 0; i < 180 * sun; i++) {
      const x = i * 2.4 * bearings, y = 14 + ((i * 83) % 140), size = 0.62 + ((i * 37) % 11) / 24;
      for (let v = Math.floor(y - 2); v <= y + 2; v++) for (let u = Math.floor(x - 2); u <= x + 2; u++)
        if (v >= 0 && v < TALL) lay(u, v, [186, 201, 228], Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (size * size)) * 0.9);
    }
  } else for (let i = 0; i < 44 + cloud * 225; i += 5) {
    const x = Math.round(i * 2.4 * bearings), y = 14 + ((i * 83) % 140), grey = cloud > 0.7 && i % 2 === 0 ? 55 : 0;
    const colour = [horizon[0] + 22 - grey, horizon[1] + 23 - grey, horizon[2] + 32 - grey].map((v) => Math.min(255, Math.max(0, v)));
    for (let j = 0; j < 13; j++) {
      const radius = 7 + ((j * i + 37 * j) % 21) + cloud * 17, h = 2 + Math.floor(radius / 6) + cloud * 4;
      const px = x - j * 10, py = y - (4 * Math.sin(j * 1.32 + i) + Math.sin(j * 2.7));
      for (let row = Math.max(0, Math.ceil(py - h)); row <= Math.min(TALL - 1, py + h); row++) {
        const off = (row - py) / h, wide = radius * Math.sqrt(Math.max(0, 1 - off * off)), most = (1 - Math.abs(off)) * 0.21 + 0.05;
        for (let col = Math.floor(px - wide); col <= px + wide; col++) lay(col, row, colour, most * Math.min(1, Math.max(0, (wide - Math.abs(col - px)) / 4)));
      }
    }
  }
  const pixels = new Uint8Array(WIDE * TALL * 4);
  for (let i = 0; i < WIDE * TALL; i++) {
    for (let k = 0; k < 3; k++) pixels[i * 4 + k] = Math.round(Math.min(255, sky[i * 3 + k]));
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

// How high the woods on the horizon are, the farther row of them and the nearer one, and whether
// a window is lit there: three bytes and one to spare for every column.
export function woods(): Uint8Array {
  const rows = new Uint8Array(WIDE * 4), [far, near] = ridges;
  for (let i = 0; i < WIDE; i++) {
    rows[i * 4] = (far[i] * 255) / HIGHEST;
    rows[i * 4 + 1] = (near[i] * 255) / HIGHEST;
    rows[i * 4 + 2] = i % 13 === 0 && (Math.imul(i ^ (i >>> 7), 0x9e3779b1) >>> 0) / 4294967296 < 0.45 ? 255 : 0;
  }
  return rows;
}
