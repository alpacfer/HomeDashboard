// What runs along the edge of a garden: the hedges, and every kind of fence and low wall
// there is on the way to the Lidl. Along the road it is what stands there in Street View, by
// lib/street/town/fronts.ts, and anywhere else what the map has guessed.
import { Model, solid, texture } from '@/lib/street/render';
import { edgeAt, type Front } from '@/lib/street/town/fronts';
import type { Hedge } from '@/lib/street/town/tiles';
import { lawn, paving, PI, ribbed, white } from '../../materials';
import { boards } from '../homes/shell';

const GREENS = [0x5a7436, 0x6a8040, 0x4c6833, 0x748548, 0x55703f], BROWN = 0x7a6238, CONCRETE = 0x9d988f;
// Split sticks close together, no two quite alike, and round stones with dark between them.
const sticks = texture(1.3, (x) => (x % 9 < 2 ? 9 : 13 + ((x / 9) | 0) * 5 % 4));
sticks.coarse = solid.pixels;
const rubble = texture(1.7, (x, y) => {
  const row = (y / 32) | 0, u = ((x + row * 19) % 42) - 21, v = (y % 32) - 16, r = (u / 21) ** 2 + (v / 16) ** 2;
  return r > 0.95 ? 9 : 16 - 4 * r + (((x + row * 19) / 42) | 0) * 7 % 3 - v * 0.08;
});
rubble.coarse = solid.pixels;
const WOOD = [0x6d5a48, 0x4a4540, 0x8a7a66, 0x9c9484, 0x7a3b30], ROCK = [0xa9a093, 0xb5ab98, 0x97928b];

// How thick each is, and how high where nobody has looked.
const sizes: Record<Front, readonly [height: number, thick: number]> = {
  low: [1.1, 0.6], hedge: [1.6, 0.75], tall: [2.2, 0.9], pickets: [1.05, 0.07], boards: [1.7, 0.08], stones: [0.6, 0.35], iron: [1.1, 0.06],
  paling: [1.8, 0.08], planks: [1.5, 0.06], slats: [0.95, 0.06], boulders: [0.6, 0.6], blocks: [0.5, 0.35], railing: [1.1, 0.06], rail: [1.05, 0.06], plaster: [1.6, 0.25], open: [0, 0], bare: [0, 0],
};
export const fenceSize = (kind: Front) => sizes[kind];

// The front there is at a hedge of the map, how high it is and what is on top of it.
export function frontOf(o: Hedge) {
  const u = o.length / 2, seen = edgeAt(o.x + u * Math.cos(o.angle), o.z + u * Math.sin(o.angle), o.angle), luck = Math.abs(Math.round(o.x * 7 + o.z * 3));
  const kind: Front = seen?.kind ?? (o.kind === 'boards' && luck % 5 === 0 ? 'planks' : o.kind === 'pickets' && luck % 3 === 0 ? 'slats' : o.kind === 'stones' && luck % 2 ? 'boulders' : o.kind === 'iron' && luck % 2 ? 'railing' : o.kind);
  return { kind, height: seen?.height ?? sizes[kind][0] + (luck % 5) * 0.08, over: seen?.over ?? (kind === 'stones' || kind === 'boulders' ? 0.95 : 0), colour: seen?.colour, luck, seen: !!seen };
}

export function hedges(m: Model, list: readonly Hedge[]) {
  for (const o of list) fence(m, o);
}
function fence(m: Model, o: Hedge) {
  const { kind, height: h, over, colour, luck } = frontOf(o), p = m.at(o.x, 0, o.z, o.angle), { length } = o, thick = sizes[kind][1];
  const green = luck % 9 === 0 ? BROWN : GREENS[luck % GREENS.length];
  const both = (y: number, high: number, paint: number, tex = solid, half = thick / 2, from = 0, to = length) => {
    p.wall(from, y, half, to - from, high, paint, tex);
    p.at(to, 0, -half, PI).wall(0, y, 0, to - from, high, paint, tex);
  };
  const posts = (step: number, high: number, wide: number, paint: number) => {
    const n = Math.max(1, Math.round(length / step));
    for (let i = 0; i <= n; i++) p.box((i * (length - wide)) / n, -0.1, -wide / 2, wide, high + 0.1, wide, paint);
  };
  if (kind === 'low' || kind === 'hedge' || kind === 'tall') {
    p.box(0, 0, -thick / 2, length, h, thick, green, lawn);
    // Often on a low edge.
    if (luck % 3 === 0) both(-0.1, 0.3, CONCRETE, solid, thick / 2 + 0.06);
    return;
  }
  if (kind === 'boulders' || kind === 'blocks' || kind === 'stones' || kind === 'plaster') {
    p.box(0, -0.25, -thick / 2, length, h + 0.25, thick, colour ?? ROCK[luck % 3], kind === 'plaster' ? solid : kind === 'boulders' ? rubble : paving);
    if (over > h) p.box(0.2, h - 0.05, -0.32, length - 0.4, over - h + 0.05, 0.64, green, lawn);
  } else if (kind === 'railing' || kind === 'iron') {
    if (kind === 'railing') p.box(0, -0.25, -0.12, length, 0.6, 0.24, CONCRETE);
    both(h - 0.12, 0.06, 0x2e3138);
    both(kind === 'railing' ? 0.5 : 0.18, 0.06, 0x2e3138);
    posts(2.2, h, 0.08, 0x2e3138);
  } else if (kind === 'rail') {
    const paint = colour ?? 0x9aa0a6;
    both(h - 0.07, 0.07, paint);
    both(h * 0.5, 0.06, paint);
    posts(2.4, h, 0.07, paint);
  } else if (kind === 'pickets') {
    both(h * 0.72, 0.12, white);
    both(h * 0.2, 0.12, white);
    posts(1.5, h, 0.1, white);
  } else if (kind === 'slats') {
    for (const y of [0.12, 0.42, 0.72]) both(y * h, 0.2 * h, colour ?? white);
    posts(2.2, h, 0.1, colour ?? white);
  } else if (kind !== 'open' && kind !== 'bare') {
    // A closed one: sticks, boards that stand, or boards that lie between posts.
    const wood = colour ?? WOOD[luck % WOOD.length], tex = kind === 'paling' ? sticks : kind === 'planks' ? boards : ribbed;
    both(0, h, kind === 'paling' ? 0x8b7a63 : wood, tex);
    if (kind === 'planks') posts(1.9, h + 0.05, 0.09, 0x77797d);
    // What grows over the top of it.
    if (over > h) p.box(0, h * 0.62, -0.5, length, over - h * 0.62, 0.42, green, lawn);
  }
}
