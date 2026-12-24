// A body over its axles: where the metal is at any place along the car and at any
// height. Whatever is fixed to a car asks here, so that lamps, seams and mirrors lie
// on it, however wide or round it is.

import { makes } from '@/lib/street/chassis';
import type { Point } from '@/lib/street/render';
import { bodies, type Body, type BodyName } from './bodies';
import { lookOf } from './look';
import type { Outline } from './panel';

// The roof lies this far above the upper edge of the sides, and in from it.
const CROWN = 0.05, BROW = 0.1;
// How far the arch of a wheel is from the tyre, round it and above.
const GAP = 0.075, OVER = 0.05;

function along(points: Outline, x: number) {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < x) i++;
  const [a, b] = [points[i - 1], points[i]];
  return a[1] + ((b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))));
}

export function shapeOf(paint: number) {
  const make = makes[paint], look = lookOf(paint), body: Body = bodies[look.body as BodyName];
  const { colour, extra, length, width: wide, radius } = make;
  const { boot = [], cabin, bonnet, floor = 0.22, tuck = 0.06, lean = 0.28, round = 0.1 } = body;
  const end = length / 2, half = wide / 2 - 0.012;
  const deck = [...boot, cabin[0], cabin[cabin.length - 1], ...bonnet];
  const tail = deck[0][0], nose = deck[deck.length - 1][0];
  const arch = radius + GAP, top = radius * 2 + OVER;
  // Between these two places the car is as wide as it gets. They are corners of the
  // deck, so that the bonnet, the boot and the sides share their edges.
  const wheels = [-make.rear, make.front], from = boot.length ? deck[1][0] : tail, to = deck[deck.length - 2][0];

  const deckAt = (x: number) => along(deck, x);
  // The crease along the side: over the wheels, or lower where the bonnet falls.
  const waist = (x: number) => Math.min(top + 0.03, deckAt(x) - 0.05);
  const widthAt = (x: number) => {
    const past = x < from && from > tail ? (from - x) / (from - tail) : x > to ? (x - to) / (nose - to) : 0;
    return half - round * Math.min(1, past);
  };
  // How far out the side is. It leans in above the crease.
  const side = (x: number, y: number) => {
    const low = waist(x), up = Math.min(1, Math.max(0, (y - low) / (deckAt(x) - low)));
    return widthAt(x) - tuck * up;
  };
  // The front and the back lean a little, their lower edges being further out.
  const face = (forward: boolean, y: number) => {
    const [x, high] = forward ? deck[deck.length - 1] : deck[0];
    return x + ((forward ? 1 : -1) * 0.024 * (high - y)) / (high - floor);
  };

  // The same for the ends of the sides, which meet the front and the back there.
  const edge = (x: number, y: number) => (x === tail || x === nose ? face(x === nose, y) : x);

  // The cabin: its sides lean in evenly from the edge of the deck.
  const pillar = (x: number, y: number) => widthAt(x) - tuck - lean * (y - deckAt(x));
  const roof = cabin.slice(1, -1);
  // The edge of the roof, which at either end lies in the plane of the window.
  const eaves = roof.map(([x, y], i): [number, number] => {
    const foot = i === 0 ? cabin[0] : i === roof.length - 1 ? cabin[cabin.length - 1] : undefined;
    return [foot ? x + ((foot[0] - x) * CROWN) / (y - foot[1]) : x, y - CROWN];
  });
  const sideways: Outline = [cabin[0], ...eaves, cabin[cabin.length - 1]];
  const brow = (i: number) => pillar(...eaves[i]) - BROW;
  const roofAt = (x: number) => along(roof, x);

  // A place on the windscreen or the rear window: `s` across from -1 to 1 and `t`
  // up from 0 to 1, lying `out` in front of the glass.
  const window = (forward: boolean, s: number, t: number, out = 0): Point => {
    const foot = forward ? cabin[cabin.length - 1] : cabin[0], i = forward ? roof.length - 1 : 0;
    const x = foot[0] + (roof[i][0] - foot[0]) * t, y = foot[1] + (roof[i][1] - foot[1]) * t;
    const size = Math.hypot(roof[i][0] - foot[0], roof[i][1] - foot[1]);
    const low = pillar(...foot), high = pillar(...eaves[i]);
    return [
      x + ((forward ? 1 : -1) * out * (roof[i][1] - foot[1])) / size, y + (out * Math.abs(roof[i][0] - foot[0])) / size,
      s * (low + (high - low) * t),
    ];
  };
  return {
    paint, make, look, colour, radius, floor, tuck, lean, half, end, deck, tail, nose, arch, top, wheels, from, to,
    // Where the bumpers end: at the full length, but for a spare wheel behind them.
    back: look.spare ? tail - 0.1 : -end, front: end,
    deckAt, waist, widthAt, side, face, edge, pillar, cabin, roof, eaves, sideways, brow, roofAt, window,
    cover: extra === 'black' ? 0x2b2b35 : extra === 'white' ? 0xefe7ce : colour,
    boot, bonnet, body, door: body.door,
  };
}
export type Shape = ReturnType<typeof shapeOf>;
