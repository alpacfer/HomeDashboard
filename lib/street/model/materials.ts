// What things are made of: the named colours, the textures, and the lettering
// on signs. A colour above 24 bits (0x1rrggbb) is self-lit.
//
// The textures as far as `leaves` draw from one seeded stream, so the order
// they are made in decides their pixels. A new one that calls noise() goes
// after `leaves`, and none of those above it may move or be taken out. A texture
// that only one thing wears is with that thing, like the plaid in ./people.

import { ROAD, GRASS, ROOF, PAVEMENT, FOLIAGE } from '@/lib/street/weather';
import { texture, solid, type Texture } from '@/lib/street/render';
import { createFrame, drawText, FONT_SMALL, FONT_TEXT, textWidth } from '@/lib/shared/pixel';

export const PI = Math.PI,
  turn = PI / 2;
export const white = 0xefe7ce,
  metal = 0x555864,
  dark = 0x222334,
  glass = 0x435369,
  red = 0xad5036,
  gold = 0xffb52a;
export const lamp = 0x1ffda81,
  green = 0x628137;
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const noise = random(18);
export const brick = texture(3.2, (x, y) => (y % 5 === 0 || (x + 10 * Math.floor(y / 5)) % 20 === 0 ? 18 : 14 + noise() * 4));
export const tile = texture(3.2, (x, y) => (y % 12 < 2 ? 11 : 14 + 2 * Math.sin((x * PI) / 4) + noise() * 3), ROOF);
export const asphalt = texture(9, () => 14 + noise() * 3, ROAD);
// At four TV pixels per sample, individual grains shimmer during pans.
// Keep road paint and weather as separate layers over a quiet base.
asphalt.coarse = solid.pixels;
export const roofFelt = { ...asphalt, surface: ROOF };
// With a rib every 68 centimetres. As strips of their own they were thinner than a pixel, and crawled.
export const awning = texture(2.72, (x) => (x % 32 === 12 || x % 32 === 13 ? 5 : 16), ROOF);
awning.coarse = solid.pixels;
// Laid over the bridge deck: rain and snow settle on it, wheels ride the deck.
export const crossing = { ...asphalt, overlay: true };
export const lawn = texture(6, (x, y) => 12 + noise() * 6 + Math.sin(x * 0.2) * Math.cos(y * 0.25) * 2, GRASS);
export const paving = texture(5, (x, y) => (x % 16 === 0 || y % 16 === 0 ? 10 : 14 + noise() * 4), PAVEMENT);
paving.coarse = texture(5, (x, y) => (x % 32 < 2 || y % 32 < 2 ? 14 : 16)).pixels;
lawn.coarse = texture(6, (x, y) => 15 + Math.round(1.5 * Math.sin(x * 0.098) * Math.cos(y * 0.147))).pixels;
export const windows = texture(3.2, (x, y) => {
  if (x < 26 || x > 99 || y < 19 || y > 93) return y > 93 && y < 99 && x > 25 && x < 100 ? 9 : 14 + noise() * 3;
  return x < 31 || x > 94 || y < 24 || y > 88 || Math.abs(x - 58) < 3 ? 28 : 5 + y / 18;
});
export const reflection = texture(3, (x, y) => 11 + (6 * y) / 128 + ((x + Math.floor(y * 0.6)) % 54 < 8 ? 4 : 0));
export const leaves = (() => {
  // Layer translucent-looking clusters with real holes between the leaves.
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < 190; i++) {
    const a = noise() * PI * 2,
      r = Math.sqrt(noise());
    const x = 64 + 49 * r * Math.cos(a),
      y = 61 + 45 * r * Math.sin(a);
    const value = 11 + (125 - y - x) * 0.095 + noise() * 5;
    for (let j = 0; j < 100; j++) {
      const px = x + (noise() - 0.5) * 24,
        py = y + (noise() - 0.5) * 20;
      const at = Math.floor(py) * 128 + Math.floor(px);
      pixels[at] = pixels[at + 1] = pixels[at + 128] = Math.max(4, value + noise() * 6);
    }
  }
  return { pixels, size: 1, surface: FOLIAGE };
})();

// The same for a crown that is drawn as planes across each other: its light comes from above
// and from no side, or one would see where the planes meet as an edge down the middle.
export const canopy = (() => {
  const pixels = new Uint8Array(128 * 128), chance = random(907);
  for (let i = 0; i < 210; i++) {
    const a = chance() * PI * 2, r = Math.sqrt(chance());
    const x = 64 + 50 * r * Math.cos(a), y = 62 + 48 * r * Math.sin(a), value = 9.5 + (70 - y) * 0.1 + chance() * 6;
    for (let j = 0; j < 95; j++) {
      const px = Math.floor(x + (chance() - 0.5) * 22), py = Math.floor(y + (chance() - 0.5) * 18), at = py * 128 + px;
      if (px >= 0 && px < 127 && py >= 0 && py < 127) pixels[at] = pixels[at + 1] = pixels[at + 128] = Math.max(4, value + chance() * 5);
    }
  }
  return { pixels, size: 1, surface: FOLIAGE };
})();

export const enamel = texture(3, (x, y) => 14 + Math.floor((128 - y) / 42) + (y < 13 ? 2 : 0));
export const ribbed = texture(1.6, (x) => (x % 10 < 2 ? 12 : 16));

// The ribs of a lorry are narrower than a pixel from across the street, and then
// come and go as it drives by. A few wide seams do not.
ribbed.coarse = texture(1.6, (x) => (x % 64 < 11 ? 14 : 16)).pixels;

// Small square stones, row by row and none quite like the next, and two rows of slabs with such
// stones on either side and between them, for one side of a road: across is the whole pavement.
const chip = random(4711), stone = Array.from({ length: 256 }, () => 12.5 + chip() * 3.5);
export const setts = texture(1.6, (x, y) => {
  const row = y >> 3, u = x + (row & 1) * 4;
  return u % 8 === 0 || y % 8 === 0 ? 9 : stone[((u >> 3) % 16) * 16 + (row % 16)];
}, PAVEMENT);
setts.coarse = texture(1.6, (x, y) => ((x >> 5) + (y >> 5) & 1 ? 13 : 14)).pixels;
const joint = (x: number, y: number) => (y > 8 && y < 62 ? (x % 43 < 1 || y < 10 || y > 60 ? 10 : 15.5 - ((x / 43) | 0) * 0.6) : y > 68 && y < 118 ? ((x + 21) % 43 < 1 || y < 70 || y > 116 ? 10 : 15 + (((x + 21) / 43) | 0) * 0.4) : x % 6 === 0 || y % 5 === 0 ? 8.5 : 11.5 + ((x * 7 + y * 3) % 5) * 0.4);
export const slabs = texture(2.2, joint, PAVEMENT);
slabs.coarse = texture(2.2, (_, y) => (y > 8 && y < 62 ? 15 : y > 68 && y < 118 ? 14.8 : 12)).pixels;

// Words on a sign. In seven rows of pixels, in five, and as a bar for each word
// where there is no room for either.
const signs = new Map<string, Texture>();
export function letters(text: string) {
  const cached = signs.get(text);
  if (cached) return cached;
  const words = [FONT_TEXT, FONT_SMALL].map((font) => {
    const rows = font.height, columns = textWidth(font, text), frame = createFrame(columns, rows);
    drawText(frame, font, text, 0, 0, [255, 255, 255]);
    return { rows, columns, pixels: written((col, row) => frame.data[4 * (row * columns + col)] > 0, columns, rows) };
  });
  const bar = written((col, row) => row > 0 && row < 4 && text[col] !== ' ', text.length, 5);
  const result = { pixels: words[0].pixels, size: 1, words: [...words, { rows: 0, columns: 0, pixels: bar }] };
  signs.set(text, result);
  return result;
}
const written = (ink: (col: number, row: number) => boolean, columns: number, rows: number) =>
  texture(1, (x, y) => (ink((x * columns) >> 7, (y * rows) >> 7) ? 16 : 0)).pixels;
