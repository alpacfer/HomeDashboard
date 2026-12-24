// What the police and the ambulances that are built like a van wear: squares along the
// side, words on both flanks and behind, and the lights on the roof.

import { Model, type Point } from '@/lib/street/render';
import { PI, letters, white } from '../materials';
import { lightBar } from './beacons';
import { patch } from './lamps';
import type { Shape } from './shape';

const blue = 0x214896, yellow = 0xe8ed43, green = 0x1f7a4e, red = 0xb32b27;

// A strip of squares by turns, each lying on the metal wherever that bends.
function squares(m: Model, shape: Shape, from: number, to: number, count: number, colours: number[], place: (x: number) => [number, number]) {
  const { side, pillar, deckAt } = shape, wide = (to - from) / count;
  for (const hand of [-1, 1]) for (let i = 0; i < count; i++) {
    const a = from + i * wide, b = a + wide - (count > 1 ? 0.02 : 0), [low, high] = place(a), [under, over] = place(b);
    const spot = (x: number, y: number): Point => [x, y, hand * ((y > deckAt(x) ? pillar(x, y) : side(x, y)) + 0.013)];
    m.face([spot(a, high), spot(b, over), spot(b, under), spot(a, low)], colours[i % colours.length]);
  }
}
// Read from either side, and never in a mirror.
export function words(m: Model, text: string, x: number, y: number, wide: number, tall: number, z: number, colour: number) {
  for (const hand of [-1, 1])
    m.at(x, 0, hand * z, hand > 0 ? 0 : PI).wall(-wide / 2, y, 0, wide, tall, colour, letters(text), true);
}

function police(m: Model, shape: Shape, near: boolean) {
  const { tail, nose, half, waist, make } = shape, low = (x: number) => Math.max(waist(x), 0.74);
  // One that is white, and one in the dark blue of the night, with a single line.
  const plain = make.colour === 0xefe7ce;
  if (plain) squares(m, shape, tail + 0.3, nose - 0.42, 9, [blue, yellow], (x) => [low(x), low(x) + 0.13]);
  else squares(m, shape, tail + 0.3, nose - 0.42, 3, [yellow], (x) => [low(x) + 0.02, low(x) + 0.1]);
  if (near) words(m, 'POLITI', 0, 0.42, 1, 0.24, half + 0.016, plain ? blue : white);
  patch(m, shape, false, 0.72, 0.9, -0.42, 0.42, plain ? blue : yellow, 0.014);
  if (near && plain) patch(m, shape, false, 0.74, 0.88, 0.38, -0.38, white, 0.02);
}

function patrol(m: Model, shape: Shape, near: boolean) {
  const { tail, half } = shape, from = tail + 0.2, to = 1.98;
  if (near) squares(m, shape, from, to, 9, [yellow, blue], () => [0.82, 0.95]);
  squares(m, shape, from, to, 9, [blue, yellow], () => (near ? [0.95, 1.08] : [0.82, 1.08]));
  words(m, 'POLITI', -0.02, 0.4, 1.7, 0.34, half + 0.016, blue);
  patch(m, shape, false, 0.84, 1.04, -0.5, 0.5, blue, 0.014);
}

function medic(m: Model, shape: Shape, near: boolean) {
  const { tail, pillar, roof } = shape, from = tail + 0.2;
  squares(m, shape, from, 2.74, 9, [green, yellow], () => [0.88, 1.16]);
  if (near) squares(m, shape, from, 2.3, 1, [red], () => [1.4, 1.46]);
  words(m, 'AMBULANCE', -1.05, 1.62, 3, 0.5, pillar(-1, 1.62) + 0.014, red);
  patch(m, shape, false, 0.9, 1.14, -0.66, 0.66, yellow, 0.014);
  // The heating and the fan on the roof.
  if (near) m.box(-1.9, roof[0][1] - 0.02, -0.42, 1.1, 0.1, 0.84, white);
}

const wear: Partial<Record<Shape['look']['body'], typeof police>> = { police, patrol, medic };
export function livery(m: Model, shape: Shape, near: boolean) {
  const own = wear[shape.look.body];
  if (!own) return;
  own(m, shape, near);
  lightBar(m, shape.paint, near);
}
