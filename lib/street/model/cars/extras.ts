// What a car carries on its roof or behind it: see `Extra` in
// lib/street/chassis/makes.ts. A roof of another colour is in ./shape.

import { Model, solid, type Point } from '@/lib/street/render';
import type { Extra } from '@/lib/street/chassis';
import { dark, letters, metal, red, white } from '../materials';
import { chrome, panel, tyre } from './panel';
import type { Shape } from './shape';

// Two bars across, for whatever is tied to them.
function bars(m: Model, shape: Shape, places: number[]) {
  const { roofAt, brow } = shape, z = brow(1) + 0.05;
  for (const x of places) m.box(x - 0.03, roofAt(x) + 0.01, -z, 0.06, 0.07, z * 2, metal);
}

function rails(m: Model, shape: Shape, near: boolean) {
  const { roof, roofAt, brow } = shape, from = roof[0][0] + 0.12, to = roof[roof.length - 1][0] - 0.1, z = brow(1) + 0.03;
  for (const hand of [-1, 1]) {
    const a = roofAt(from) + 0.09, b = roofAt(to) + 0.06, middle = (from + to) / 2 - 0.2, c = roofAt(middle) + 0.09;
    if (!near) {
      m.wire([from, a, hand * z], [to, b, hand * z], chrome);
      continue;
    }
    // A bar over a gap, bent once like the roof below it. Its upper edge is a wire,
    // for the one beyond the roof shows nothing else.
    for (const [x, y, u, v] of [[from, a, middle, c], [middle, c, to, b]]) {
      m.wire([x, y, hand * z], [u, v, hand * z], chrome);
      panel(m, [[x, y, hand * z + 0.025], [u, v, hand * z + 0.025], [u, v - 0.05, hand * z + 0.025], [x, y - 0.05, hand * z + 0.025]], chrome, 0.8);
      panel(m, [[x, y, hand * z - 0.025], [u, v, hand * z - 0.025], [u, v - 0.05, hand * z - 0.025], [x, y - 0.05, hand * z - 0.025]], chrome, 0.7);
    }
  }
}

function luggage(m: Model, shape: Shape, near: boolean) {
  if (near) bars(m, shape, [-1.05, -0.15]);
  const y = Math.max(...[-1.2, -0.5, 0].map(shape.roofAt)) + (near ? 0.09 : 0.03), z = 0.05;
  // Pointed at the front, like a boat upside down.
  const low: Point[] = [[-1.42, y, -0.32], [0.05, y, -0.32], [0.38, y, -0.16], [0.38, y, 0.16], [0.05, y, 0.32], [-1.42, y, 0.32]];
  const high = low.map(([x, , w], i): Point => [x + (i === 0 || i === 5 ? 0.06 : -0.12), y + (i === 2 || i === 3 ? 0.16 : 0.32), w * 0.84]);
  const place = (p: Point): Point => [p[0], p[1], p[2] + z];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    m.face([high[i], high[j], low[j], low[i]].map(place), 0x3b3e46, solid, [0.72, 0.9, 1.05, 0.9, 0.92, 0.75][i]);
  }
  m.face([high[0], high[1], high[4], high[5]].map(place), 0x3b3e46, solid, 1.25);
  m.face([high[1], high[2], high[3], high[4]].map(place), 0x3b3e46, solid, 1.4);
}

function ladder(m: Model, shape: Shape, near: boolean) {
  bars(m, shape, near ? [-1.9, -0.7, 0.45] : [-1.9, 0.45]);
  const y = shape.roofAt(-1) + 0.09;
  for (const z of [0.1, 0.5]) m.box(-2.3, y, z, 3.1, 0.07, 0.05, 0xc9a24a);
  for (let x = -2.1; x < 0.8; x += 0.35) m.wire([x, y + 0.05, 0.12], [x, y + 0.05, 0.53], 0xc9a24a);
  // A pipe with what is too long to go inside.
  m.box(-2.2, y, -0.55, 2.9, 0.16, 0.18, 0x8b9298);
}

// Read from ahead and from behind.
function sign(m: Model, shape: Shape, words: string, wide: number, tall: number, box: number, ink: number) {
  const x = -0.05, y = shape.roofAt(x) + 0.02;
  m.box(x - 0.09, y, -wide / 2, 0.18, tall, wide, box);
  for (const hand of [-1, 1])
    m.at(x + hand * 0.095, 0, 0, (-hand * Math.PI) / 2).wall(-wide / 2 + 0.04, y + 0.03, 0.004, wide - 0.08, tall - 0.06, ink, letters(words), true);
}

// Two bicycles on a rack behind the tailgate, one the other way round.
function bicycles(m: Model, shape: Shape, near: boolean) {
  const { end } = shape;
  m.box(-end - 0.34, 0.5, -0.5, 0.36, 0.06, 1, metal);
  [0x4288af, red].slice(0, near ? 2 : 1).forEach((paint, i) => {
    const x = -end - 0.12 - i * 0.16, way = i ? -1 : 1, y = 0.88;
    const at = (z: number, up: number): Point => [x, up, way * z];
    for (const z of [-0.5, 0.5]) {
      const rim = Array.from({ length: 8 }, (_, k) => at(z + 0.31 * Math.cos((k * Math.PI) / 4), y + 0.31 * Math.sin((k * Math.PI) / 4)));
      for (let k = 0; k < 8; k++) m.wire(rim[k], rim[(k + 1) % 8], tyre);
    }
    const lines: [Point, Point, number][] = [
      [at(-0.5, y), at(-0.12, y - 0.02), paint], [at(-0.12, y - 0.02), at(0.34, y + 0.36), paint], [at(-0.22, y + 0.38), at(0.34, y + 0.36), paint],
      [at(-0.12, y - 0.02), at(-0.24, y + 0.5), paint], [at(-0.5, y), at(-0.22, y + 0.38), paint], [at(0.5, y), at(0.3, y + 0.5), paint],
      [at(-0.34, y + 0.51), at(-0.14, y + 0.51), dark], [at(0.3, y + 0.5), at(0.42, y + 0.56), dark],
    ];
    for (const line of lines) m.wire(...line);
  });
}

export function extras(m: Model, shape: Shape, extra: Extra | undefined, near: boolean) {
  if (extra === 'rails') rails(m, shape, near);
  else if (extra === 'box') luggage(m, shape, near);
  else if (extra === 'ladder') ladder(m, shape, near);
  else if (extra === 'taxi') sign(m, shape, 'TAXI', 0.62, 0.2, 0x1ffe9a8, 0x222334);
  else if (extra === 'learner') sign(m, shape, 'SKOLEVOGN', 1.06, 0.24, white, 0xb32b27);
  else if (extra === 'bikes') bicycles(m, shape, near);
}
