// What the small things are put together with: see ../details.ts for what there is.
import { Model, solid, texture, type Point, type Texture } from '@/lib/street/render';
import { chances } from '@/lib/street/town/plots';
import { leaves, PI, random } from '../materials';

export type Chance = ReturnType<typeof chances> & { between: (a: number, b: number) => number };
export const chanceOf = (seed: number): Chance => {
  const { rng, pick } = chances(seed ^ 0x51ed270b);
  return { rng, pick, between: (a, b) => a + (b - a) * rng() };
};
// How it is drawn standing at (0, 0) with its face to +z. `rich` is the form for close by, and
// the other the plain one. Both have to ask for the same chances first, or a thing would be
// another one from close by.
export type Draw = (m: Model, r: Chance, rich: boolean, night: boolean) => void;
// How light a face is that looks this way: as a wall that does, and lighter the more it
// looks up.
export const lit = (m: Model, x: number, y: number, z: number) => 0.83 + 0.17 * (m.c * x - m.s * z) + 0.2 * (m.s * x + m.c * z) + 0.2 * y;

// Something round, turned on a lathe: how wide it is at which height, from the top down.
// `n` sides, and `sx`, `sz` to make it wider one way.
export function lathe(m: Model, x: number, z: number, line: readonly (readonly [radius: number, y: number])[], n: number, colour: number, tex: Texture = solid, sx = 1, sz = 1, spin = 0) {
  const at = (r: number, y: number, i: number): Point => [x + sx * r * Math.sin(spin + (2 * PI * i) / n), y, z + sz * r * Math.cos(spin + (2 * PI * i) / n)];
  for (let k = 1; k < line.length; k++) {
    const [r, y] = line[k - 1], [s, v] = line[k], run = Math.hypot(s - r, y - v) || 1, up = (s - r) / run, out = (y - v) / run;
    for (let i = 0; i < n; i++) {
      const a = spin + (2 * PI * (i + 0.5)) / n, shade = lit(m, out * Math.sin(a), up, out * Math.cos(a));
      const points = r < 0.001 ? [at(r, y, i), at(s, v, i + 1), at(s, v, i)] : s < 0.001 ? [at(r, y, i), at(r, y, i + 1), at(s, v, i)] : [at(r, y, i), at(r, y, i + 1), at(s, v, i + 1), at(s, v, i)];
      m.face(points, colour, tex, shade);
      m.mesh[m.mesh.length - 1].outward = true;
    }
  }
}
// A flat round thing, lying or standing.
export const plate = (m: Model, x: number, y: number, z: number, r: number, colour: number, n = 8, tex: Texture = solid) =>
  m.face(Array.from({ length: n }, (_, i): Point => [x + r * Math.cos((2 * PI * (i + 0.5)) / n), y, z + r * Math.sin((2 * PI * (i + 0.5)) / n)]), colour, tex, 1.02);
export const disc = (m: Model, x: number, y: number, z: number, r: number, colour: number, n = 8) =>
  m.face(Array.from({ length: n }, (_, i): Point => [x - r * Math.cos((2 * PI * (i + 0.5)) / n), y + r * Math.sin((2 * PI * (i + 0.5)) / n), z]), colour, solid, lit(m, 0, 0, 1));
// A bar from one place to another, as two flat strips across each other: thin things cost
// two faces that way and are seen from every side.
export function rod(m: Model, [x, y, z]: Point, [u, v, w]: Point, r: number, colour: number) {
  const steep = Math.abs(v - y) > Math.hypot(u - x, w - z);
  if (steep) {
    m.face([[x - r, y, z], [x + r, y, z], [u + r, v, w], [u - r, v, w]], colour, solid, 1);
    m.face([[x, y, z - r], [x, y, z + r], [u, v, w + r], [u, v, w - r]], colour, solid, 0.85);
  } else {
    const run = Math.hypot(u - x, w - z) || 1, a = (-r * (w - z)) / run, b = (r * (u - x)) / run;
    m.face([[x + a, y, z + b], [u + a, v, w + b], [u - a, v, w - b], [x - a, y, z - b]], colour, solid, 1.03);
    m.face([[x, y + r, z], [u, v + r, w], [u, v - r, w], [x, y - r, z]], colour, solid, 0.88);
  }
}

// Leaves cut out of a sheet, for the outline of what grows. These draw from a stream of
// their own: the one in ../materials gives the square its pixels.
const noise = random(7411);
const cut = (fill: (dot: (x: number, y: number, r: number, value: number) => void) => void, coarse = 13): Texture => {
  const pixels = new Uint8Array(128 * 128), rough = new Uint8Array(128 * 128);
  fill((x, y, r, value) => {
    for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++)
      if ((i - x) ** 2 + (j - y) ** 2 <= r * r) pixels[(((j % 128) + 128) % 128) * 128 + (((i % 128) + 128) % 128)] = Math.max(4, value);
  });
  for (let i = 0; i < pixels.length; i++) rough[i] = pixels[i] && coarse;
  return { pixels, size: 1, coarse: rough };
};
// Blossoms on a bush, in clusters with much between them.
export const blossom = cut((dot) => {
  for (let i = 0; i < 34; i++) {
    const a = noise() * 2 * PI, r = 54 * Math.sqrt(noise()), x = 64 + r * Math.cos(a), y = 62 + 0.86 * r * Math.sin(a);
    for (let j = 0; j < 5; j++) dot(x + 6 * noise() - 3, y + 6 * noise() - 3, 2.6 + noise(), 13 + 5 * noise());
  }
}, 15);
// The same without an end, to wrap round one.
export const petals = cut((dot) => {
  for (let i = 0; i < 22; i++) {
    const x = noise() * 128, y = noise() * 128;
    for (let j = 0; j < 5; j++) dot(x + 9 * noise() - 4, y + 9 * noise() - 4, 3.2 + 1.4 * noise(), 13 + 5 * noise());
  }
}, 0);
// Blades that spread from the foot, as wide as high.
export const blades = cut((dot) => {
  for (let i = 0; i < 46; i++) {
    const lean = (noise() - 0.5) * 2, high = 0.55 + 0.45 * noise() - 0.25 * Math.abs(lean), value = 11 + 6 * noise();
    for (let t = 0; t < 1; t += 0.01) dot(64 + lean * 60 * t ** 1.6, 127 - 126 * high * (t - 0.22 * lean * lean * t * t), 1.5 * (1 - 0.6 * t), value + 3 * t);
  }
});
// Stalks that stand up with their flowers at the end, side by side along a row.
export const spikes = cut((dot) => {
  for (let i = 0; i < 54; i++) {
    const x = noise() * 128, top = 8 + 46 * noise(), value = 13 + 5 * noise();
    for (let y = top; y < 128; y += 2) dot(x + 2 * Math.sin(y / 17 + i), y, y < top + 34 ? 2.4 : 1, y < top + 34 ? value : 8);
  }
}, 14);
// Leaves without an outline of their own, that can go on for ever: laid over a hedge, on the
// ground, on a wall.
export const twigs = cut((dot) => {
  for (let i = 0; i < 520; i++) dot(noise() * 128, noise() * 128, 1.3 + 1.3 * noise(), 10 + 8 * noise());
});
twigs.size = 1.4;
// The ragged top of a hedge: close below, and thinner the higher it gets. Of the texture only
// the upper rows are used, by a wall that is 17 cm high.
export const fringe = cut((dot) => {
  for (let i = 0; i < 420; i++) {
    const y = 24 - 24 * noise() ** 1.9;
    if (y < 23) dot(noise() * 128, y, 1.1 + 1.2 * noise(), 11 + 7 * noise());
    else dot(noise() * 128, y, 2.2, 10 + 6 * noise());
  }
}, 0);
export const fallen = cut((dot) => {
  for (let i = 0; i < 90; i++) dot(noise() * 128, noise() * 128, 1.6 + noise(), 11 + 7 * noise());
}, 0);
fallen.size = 2.2;
// A net with wide meshes.
export const net: Texture = { ...texture(1, (x, y) => (x % 16 < 2 || y % 16 < 2 ? 12 : 0)), coarse: new Uint8Array(128 * 128) };
// The basket of a trolley: more wire than air.
export const cage: Texture = { ...texture(0.6, (x, y) => (x % 16 < 6 || y % 16 < 5 ? 14 : 0)), coarse: new Uint8Array(128 * 128).fill(12) };

// A card of leaves, or several across each other.
export function cards(m: Model, n: number, w: number, y: number, h: number, colour: number, tex: Texture = leaves, spin = 0) {
  for (let i = 0; i < n; i++) m.at(0, 0, 0, spin + (i * PI) / n).wall(-w / 2, y, 0, w, h, colour, tex, true);
}
