// What is fixed to the metal: bumpers, grille, number plates, mirrors, and what a
// few cars have besides: stripes, a wing, a spare wheel, the words on a van.

import { Model, solid, type Point } from '@/lib/street/render';
import { dark, letters, metal, white } from '../materials';
import { headlamps, patch, tailLamps } from './lamps';
import { chrome, panel, plastic, shaded, tyre } from './panel';
import type { Shape } from './shape';
import type { Detail } from './shell';

function bumper(m: Model, shape: Shape, forward: boolean, near: boolean) {
  const { look, colour, floor, side, nose, tail, half, front, back, face, from, to, arch, wheels } = shape;
  const paint = look.bumper === 'chrome' ? chrome : look.bumper === 'black' ? plastic : shaded(colour, 0.9);
  const dir = forward ? 1 : -1, slim = look.bumper === 'chrome';
  const low = slim ? 0.4 : floor - 0.02, high = slim ? 0.52 : Math.max(0.5, floor + 0.22);
  const outer = forward ? front : back, x = forward ? nose : tail, edge = side(x, low) + 0.01;
  // Round the corner as far as the wheel, along the line of the metal.
  const a = forward ? wheels[1] + arch : wheels[0] - arch, b = forward ? to : Math.max(from, tail + 0.02), z = half + 0.012;
  panel(m, [[outer, high, -edge], [outer, high, edge], [outer, low, edge], [outer, low, -edge]], paint, 0.94);
  const inner = face(forward, high) - dir * 0.02;
  panel(m, [[inner, high, -edge], [inner, high, edge], [outer, high, edge], [outer, high, -edge]], paint);
  for (const hand of [-1, 1])
    for (const [p, q, u, v] of [[a, z, b, z], [b, z, outer, edge]])
      if (Math.abs(p - u) > (near ? 0.03 : 0.09)) panel(m, [[p, high, hand * q], [u, high, hand * v], [u, low, hand * v], [p, low, hand * q]], paint);
  // The number plate, and the dark below a painted bumper.
  const plate = (y: number, out: number) =>
    m.face([[outer + dir * out, y + 0.1, -0.23], [outer + dir * out, y + 0.1, 0.23], [outer + dir * out, y, 0.23], [outer + dir * out, y, -0.23]], white);
  if (look.bumper === 'body')
    m.face([[outer + dir * 0.008, low + 0.09, -edge + 0.2], [outer + dir * 0.008, low + 0.09, edge - 0.2],
      [outer + dir * 0.008, low, edge - 0.3], [outer + dir * 0.008, low, -edge + 0.3]], dark);
  if (forward || !look.spare) plate(slim ? 0.41 : high - 0.13, 0.014);
}

function grille(m: Model, shape: Shape) {
  const { look, body, side, nose } = shape, [low, high, width] = body.front;
  const room = side(nose, high) - (look.round ? high - low + 0.08 : width) - 0.07;
  if (look.grille === 'none') return;
  if (look.grille === 'low') return patch(m, shape, true, 0.3, 0.45, -0.5, 0.5, dark, 0.1);
  if (look.grille === 'slot') return patch(m, shape, true, low + 0.03, high - 0.02, -room, room, dark);
  const wide = Math.min(room, shape.make.style === 'classic' ? 0.46 : 0.5);
  patch(m, shape, true, low - 0.03, high + 0.03, -wide, wide, chrome, 0.012);
  patch(m, shape, true, low, high, -wide + 0.04, wide - 0.04, dark, 0.02);
  if (shape.make.style !== 'classic') patch(m, shape, true, (low + high) / 2 - 0.015, (low + high) / 2 + 0.02, -wide + 0.04, wide - 0.04, chrome, 0.026);
}

function mirrors(m: Model, shape: Shape, near: boolean) {
  const { cabin, deckAt, pillar, look, cover, door: [, hinge], make } = shape;
  const x = Math.min(hinge + 0.02, cabin[cabin.length - 1][0] - 0.1), y = deckAt(x) + 0.03;
  const tall = make.style === 'van' ? 0.28 : look.bumper === 'chrome' ? 0.1 : 0.14;
  const paint = look.bumper === 'chrome' ? chrome : make.style === 'van' ? plastic : cover;
  for (const hand of [-1, 1]) {
    const z = hand * (pillar(x, y) + 0.01), out = hand * (shape.half + 0.13);
    const back: Point[] = [[x, y + tall, z], [x, y + tall, out], [x, y + 0.02, out], [x, y, z]];
    m.face(back, near ? dark : paint, solid, 0.9);
    if (!near) continue;
    panel(m, [[x + 0.1, y + tall - 0.02, z], [x + 0.01, y + tall, out], [x + 0.01, y + 0.02, out], [x + 0.1, y, z]], paint);
    panel(m, [[x, y + tall, z], [x, y + tall, out], [x + 0.1, y + tall - 0.02, z]], paint);
  }
}

// From end to end over the bonnet, the roof and the boot.
function stripes(m: Model, shape: Shape, colour: number) {
  const { bonnet, cabin, boot, roof } = shape, up = 0.014;
  for (const line of [[...boot, cabin[0]], roof, [cabin[cabin.length - 1], ...bonnet]])
    for (let i = 1; i < line.length; i++) for (const z of [-0.25, 0.09]) {
      const [a, y] = line[i - 1], [b, v] = line[i];
      m.face([[a, y + up, z], [b, v + up, z], [b, v + up, z + 0.16], [a, y + up, z + 0.16]], colour);
    }
}

function wing(m: Model, shape: Shape) {
  const { roof, eaves, pillar, make, tail, deck, half } = shape;
  if (make.style === 'coupe') {
    // On two struts over the boot.
    const x = tail + 0.02, y = deck[0][1] + 0.2;
    m.box(x, y, -half + 0.12, 0.26, 0.045, half * 2 - 0.24, plastic);
    for (const z of [-0.5, 0.5]) m.wall(x + 0.04, y - 0.2, z, 0.14, 0.2, plastic);
    return;
  }
  const z = pillar(...eaves[0]) - 0.06, [x, y] = roof[0];
  panel(m, [[x + 0.12, y + 0.05, -z], [x + 0.12, y + 0.05, z], [x - 0.2, y + 0.02, z], [x - 0.2, y + 0.02, -z]], plastic, 1.2);
  panel(m, [[x - 0.2, y + 0.02, -z], [x - 0.2, y + 0.02, z], [x - 0.16, y - 0.06, z], [x - 0.16, y - 0.06, -z]], plastic);
}

// The spare wheel on the back door, in a cover of its own.
function spare(m: Model, shape: Shape) {
  const { tail, end, radius, colour } = shape, y = 1, r = radius * 0.94;
  const ring = (x: number, k: number, i: number): Point => [x, y + r * k * Math.sin((i + 0.5) * Math.PI / 4), 0.12 + r * k * Math.cos((i + 0.5) * Math.PI / 4)];
  for (let i = 0; i < 8; i++) panel(m, [ring(tail - 0.03, 1, i), ring(tail - 0.03, 1, i + 1), ring(-end, 1, i + 1), ring(-end, 1, i)], tyre);
  m.face(Array.from({ length: 8 }, (_, i) => ring(-end, 1, i)), tyre);
  m.face(Array.from({ length: 8 }, (_, i) => ring(-end - 0.008, 0.72, i)), colour, solid, 0.86);
}

// Whose van it is, on both sides.
function firm(m: Model, shape: Shape, name: string, band: number) {
  const { side, body, half, tail } = shape, to = body.door[0] - 0.12, from = tail + 0.16, wide = to - from;
  const words = Math.min(wide - 0.2, name.length * 0.3), y = 1.3;
  for (const hand of [-1, 1]) {
    const lean = half - 0.045 - side(0, y), z = shape.pillar(0, y) + 0.012;
    const p = m.at((from + to) / 2, 0, hand * (z + Math.min(0, lean)), hand > 0 ? 0 : Math.PI);
    p.wall(-wide / 2, 0.82, 0.075, wide, 0.12, band);
    p.wall(-words / 2, y, 0.02, words, 0.42, name.length > 6 ? band : shaded(band, 0.9), letters(name), true);
  }
}

export function trim(m: Model, shape: Shape, { near }: Detail) {
  const { look } = shape;
  bumper(m, shape, true, near);
  bumper(m, shape, false, near);
  grille(m, shape);
  headlamps(m, shape, false);
  tailLamps(m, shape, false);
  mirrors(m, shape, near);
  if (look.stripe !== undefined) stripes(m, shape, look.stripe);
  if (look.wing) wing(m, shape);
  if (look.spare) spare(m, shape);
  if (look.firm) firm(m, shape, ...look.firm);
  if (near && shape.make.style !== 'electric') m.box(-shape.end - 0.01, shape.floor - 0.03, -0.52, 0.12, 0.05, 0.08, metal);
}
