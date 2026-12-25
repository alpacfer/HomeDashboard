// Bicycles that stand in rows by the dozen, at the station and in front of the Lidl. Each is
// one plane with a bicycle cut out of it, and two lines for what one sees of it from behind.
import { type Model, type Texture, texture } from '@/lib/street/render';
import { metal, PI } from '../materials';

// 1.8 m to a side. What is dark on it are the tyres, the saddle and the grips.
const near = (x: number, y: number, a: readonly [number, number], b: readonly [number, number]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
const BACK = [27, 102], FORE = [101, 102], PEDAL = [57, 102], SADDLE = [47, 66], HEAD = [88, 70], GRIPS = [86, 54];
const frame = [[BACK, PEDAL], [PEDAL, SADDLE], [PEDAL, HEAD], [SADDLE, HEAD], [BACK, SADDLE], [FORE, GRIPS]] as unknown as [[number, number], [number, number]][];
const shape: Texture = texture(1.8, (x, y) => {
  for (const [u, v] of [BACK, FORE]) {
    const r = Math.hypot(x - u, y - v);
    if (r < 25 && r > 20) return 3;
    if (r < 3) return 10;
  }
  if (y > 58 && y < 65 && x > 37 && x < 56) return 3;
  if (y > 50 && y < 56 && x > 78 && x < 92) return 4;
  return frame.some(([a, b]) => near(x, y, a, b) < 2.4) ? 17 : 0;
});
shape.coarse = shape.pixels;
const FRAMES = [0x3f7fb8, 0xc24a3e, 0x4a6a5c, 0x5a5f68, 0xd9d2c0, 0x6f93b8, 0xc9a43c, 0x7a4a6a];

// One that stands along x, with its middle here.
export function bicycle(m: Model, seed: number) {
  const colour = FRAMES[seed % FRAMES.length];
  m.wall(-0.9, -0.02, 0, 1.8, 1.8, colour, shape, true);
  m.wire([0.31, 1.02, -0.27], [0.31, 1.02, 0.27], 0x3b3d42);
  m.wire([-0.55, 0.05, 0], [-0.24, 0.86, 0], 0x26272c);
}
// A row of places for them along x, as wide as each needs, with the bars that they lean on.
// Some of them are free: more of them the higher `free` is, of ten.
export function rack(m: Model, count: number, every: number, seed: number, free: number) {
  for (const y of [0.42, 0.78]) m.wire([-every / 2, y, 0.6], [(count - 0.5) * every, y, 0.6], metal);
  for (let i = 0; i < count; i++) {
    const n = (i * 7 + seed * 5 + ((i * i) % 5)) % 10;
    if (i % 3 === 0) m.wire([i * every - every / 2, 0, 0.6], [i * every - every / 2, 0.78, 0.6], metal);
    // No two of them stand quite the same.
    if (n >= free) bicycle(m.at(i * every, 0, (n % 3) * 0.06, PI / 2 + ((n % 4) - 1.5) * 0.05), i * 3 + seed);
  }
}
