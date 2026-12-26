// What the inside of a car is made of: its colours, and the textures only it wears. The
// lamps in there are always on, so every colour shines a little, by day as by night and in
// a tunnel. What they were taken from is in docs/RAILWAY.md.
import { texture, type Texture } from '@/lib/street/render';
import { random } from '../materials';

const lit = 0x1000000;
export const WALL = lit | 0xc3c5c3, PANEL = lit | 0xa9adad, FRAME = lit | 0xd6d8d5;
export const PALE = lit | 0xbdbfba, BLUE = lit | 0x24408c, LAMPS = lit | 0xfff0b8, CHROME = lit | 0x9a9c98;
export const FLOORING = lit | 0x7f858b, PLATE = lit | 0x6c7074, FOLDS = lit | 0x1c1e24;
export const PLUSH = lit | 0x233f8e, SHELL = lit | 0x2d55b4, TEAL = lit | 0x1b9aa3, PILLAR = lit | 0x24439f, STEEL = lit | 0xc4c8c8;
export const BOARD = lit | 0x14141a, LED = lit | 0xff3a35, RED = lit | 0xc02a35, PAPER = lit | 0xf1f1ea, RUBBER = lit | 0x23252a, GREEN = lit | 0x1f8c4a;

// Dark blue cloth with lighter patches in it, as large as a coin.
const chance = random(4021);
export const plush: Texture = (() => {
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = 13 + chance() * 3;
  for (let n = 0; n < 230; n++) {
    const x = chance() * 128, y = chance() * 128, value = n % 3 ? 20 + chance() * 9 : 9, size = 1.5 + chance() * 4;
    for (let k = 0; k < size * 4; k++) {
      const u = (x + (chance() - 0.5) * size * 2) & 126, v = (y + (chance() - 0.5) * size * 2) & 126;
      for (const at of [0, 1, 128, 129]) pixels[v * 128 + u + at] = value;
    }
  }
  return { pixels, size: 1.1 };
})();
plush.coarse = texture(1.1, (x, y) => 15 + 2 * Math.sin(x * 0.2) * Math.cos(y * 0.25)).pixels;
// The same in a row of seats, half a metre each.
export const row: Texture = { ...plush, size: 1, pixels: plush.pixels.map((v, i) => ((i & 127) % 64 < 3 ? 5 : v)) };
// The backs of the ones that are folded up.
export const slats = texture(1, (x, y) => (x % 64 < 3 ? 5 : y % 12 < 2 ? 13 : 16));
export const speckle = texture(1.6, () => 14.5 + chance() * 3);
export const ribs = texture(0.5, (x) => (x % 21 < 6 ? 10 : 16));
export const folds = texture(0.32, (x) => [6, 14, 26, 16][Math.floor(x / 8) & 3]);
export const mesh = texture(0.6, (x, y) => (x % 16 < 5 && y % 16 < 5 ? 11 : 16));

// The line on the board over the way through: a name for every station, slanting up from its
// dot, as they are from Farum to Høje Taastrup. Too small to read, as it is from a seat.
export const stations = ['Farum', 'Værløse', 'Hareskov', 'Skovbrynet', 'Bagsværd', 'Stengården', 'Buddinge', 'Kildebakke', 'Vangede', 'Dyssegård', 'Emdrup',
  'Ryparken', 'Svanemøllen', 'Nordhavn', 'Østerport', 'Nørreport', 'Vesterport', 'København H', 'Dybbølsbro', 'Carlsberg', 'Valby', 'Danshøj', 'Hvidovre', 'Rødovre',
  'Brøndbyøster', 'Glostrup', 'Albertslund', 'Taastrup', 'Høje Taastrup'] as const;
export const names = texture(1, (x, y) => {
  const up = 116 - y, gap = 3.9;
  if (up < -4) return x < 118 && (x / gap) % 1 < 0.45 ? 16 : 0;
  if (up < 0) return 0;
  const along = x - up * 0.115, i = Math.floor(along / gap);
  if (i < 0 || i >= stations.length || (along / gap) % 1 > 0.52) return 0;
  // A letter, and a hair of dark to the next one.
  return up < stations[i].length * 9.5 && up % 9.5 > 1.6 && stations[i][Math.floor(up / 9.5)] !== ' ' ? 16 : 0;
});
// A bicycle and an arrow in white paint on the floor.
export const bicycle = texture(1, (x, y) => {
  const near = (u: number, v: number, a: number, b: number) => {
    const t = Math.max(0, Math.min(1, ((x - u) * (a - u) + (y - v) * (b - v)) / ((a - u) ** 2 + (b - v) ** 2)));
    return Math.hypot(x - u - t * (a - u), y - v - t * (b - v));
  };
  const wheel = Math.min(Math.abs(Math.hypot(x - 28, y - 60) - 21), Math.abs(Math.hypot(x - 100, y - 60) - 21));
  const lines = [[28, 60, 42, 32], [42, 32, 84, 32], [84, 32, 58, 60], [58, 60, 42, 32], [28, 60, 58, 60], [100, 60, 82, 20], [82, 20, 92, 18], [36, 26, 48, 26], [64, 92, 64, 122], [64, 122, 52, 110], [64, 122, 76, 110]];
  return wheel < 2.6 || lines.some(([a, b, c, d]) => near(a, b, c, d) < 2.8) ? 16 : 0;
});
// A poster: a few lines of writing.
export const lines = texture(1, (x, y) => (y > 20 && y < 104 && y % 24 > 9 && x > 10 && x < (y < 60 ? 78 : 58) && (x * 7) % 31 > 4 ? 16 : 0));
