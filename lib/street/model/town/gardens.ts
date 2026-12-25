// What grows and stands round the houses: the hedges and fences along the gardens, the
// trees, and now and then a flag, a trampoline or the bins by the drive.
import { Model, type Point } from '@/lib/street/render';
import type { Hedge, Tile, Tree } from '@/lib/street/town/tiles';
import { lawn, leaves, paving, ribbed, white } from '../materials';
import { PI } from '../materials';

const GREENS = [0x5a7436, 0x6a8040, 0x4c6833, 0x748548, 0x55703f];
// How high each kind is, how thick, and what of.
const kinds = {
  low: [1.1, 0.6], hedge: [1.7, 0.8], tall: [2.3, 0.9], pickets: [1, 0.07], boards: [1.8, 0.08], stones: [0.8, 0.35], iron: [1.1, 0.06],
} as const;
export function hedges(m: Model, list: readonly Hedge[]) {
  for (const o of list) {
    const p = m.at(o.x, 0, o.z, o.angle), [h, thick] = kinds[o.kind], luck = Math.abs(Math.round(o.x * 7 + o.z * 3)), tall = h + (luck % 5) * 0.08;
    if (o.kind === 'low' || o.kind === 'hedge' || o.kind === 'tall') {
      // Beech keeps its brown leaves.
      p.box(0, 0, -thick / 2, o.length, tall, thick, luck % 9 === 0 ? 0x7a6238 : GREENS[luck % GREENS.length], lawn);
      continue;
    }
    const colour = o.kind === 'pickets' ? white : o.kind === 'stones' ? 0xa9a093 : o.kind === 'iron' ? 0x3d4048 : [0x6d5a48, 0x4a4540, 0x8a7a66, 0x9c9484][luck % 4];
    const both = (y: number, high: number, texture: typeof lawn) => {
      p.wall(0, y, thick / 2, o.length, high, colour, texture);
      p.at(o.length, 0, -thick / 2, PI).wall(0, y, 0, o.length, high, colour, texture);
    };
    if (o.kind === 'stones') p.box(0, -0.2, -thick / 2, o.length, h + 0.2, thick, colour, paving);
    else if (o.kind === 'boards') both(0, h, ribbed);
    else {
      both(h * 0.72, 0.14, lawn);
      both(h * 0.2, 0.14, lawn);
      for (let u = 0.1; u < o.length; u += 1.5) p.box(u, 0, -0.05, 0.1, h, 0.1, colour);
    }
  }
}

// A crown of two or three leaves across each other, and the trunk.
const crowns = {
  fruit: [1, 0.3, [0x6e8a3f, 0x7d9447, 0x8a7a3c]], round: [0.85, 0.2, [0x5f7f38, 0x6c8a3e, 0x557236, 0x83943c]], birch: [0.55, 0.22, [0x8a9c4a, 0x7d9447]],
  pine: [0.62, 0.42, [0x3f5e3a, 0x47653c]], spruce: [0.5, 0.05, [0x35543a, 0x3d5c3f]], column: [0.3, 0.05, [0x3f5e3a]], bush: [1.3, 0, [0x66813f, 0x4f6d35, 0x7a8f46]],
} as const;
export function woods(m: Model, list: readonly Tree[]) {
  for (const o of list) {
    const luck = Math.abs(Math.round(o.x * 11 + o.z * 5)), [ratio, low, colours] = crowns[o.kind], h = o.height, wide = h * ratio, colour = colours[luck % colours.length];
    const p = m.at(o.x, 0, o.z, luck);
    if (low > 0.1) p.box(-0.14, 0, -0.14, 0.28, h * (low + 0.25), 0.28, o.kind === 'birch' ? 0xd9d6cb : o.kind === 'pine' ? 0x8a5a40 : 0x574032);
    if (o.kind === 'spruce' || o.kind === 'column') {
      // A cone of four sides, twice over, as a clipped or a wild one looks from the road.
      for (const [foot, top, r] of o.kind === 'column' ? [[0.1, h, wide / 2]] : [[h * low, h * 0.66, wide / 2], [h * 0.4, h, wide * 0.36]]) for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2, b = a + PI / 2;
        p.face([[0, top, 0], [r * Math.cos(b), foot, r * Math.sin(b)], [r * Math.cos(a), foot, r * Math.sin(a)]] as Point[], colour, lawn, [1.05, 0.8, 0.68, 0.9][i]);
      }
      continue;
    }
    for (let i = 0; i < 3; i++) p.at(0, 0, 0, (i * PI) / 3).wall(-wide / 2, h * low, 0, wide, h * (1 - low), colour, leaves, true);
  }
}

// Things that a garden has or not.
export function odds(m: Model, tile: Tile) {
  for (const o of tile.houses) if (o.near && o.style !== 'shed' && o.style !== 'garage') {
    const luck = Math.abs(Math.round(o.x * 13 + o.z * 29)) % 24, p = m.at(o.x, 0, o.z, o.angle);
    if (luck === 0) {
      const f = p.at(o.w * 0.3, 0, o.d / 2 + 3);
      f.box(-0.05, 0, -0.05, 0.1, 8, 0.1, white);
      f.box(0.05, 6.5, 0, 1.7, 1.25, 0.03, 0xc0273a);
      for (const side of [0.05, -0.02]) {
        f.wall(0.5, 6.5, side, 0.22, 1.25, white);
        f.wall(0.05, 7.02, side, 1.7, 0.2, white);
      }
    } else if (luck === 1) {
      const t = p.at(0, 0, -o.d / 2 - 4);
      t.box(-1.8, 0.75, -1.8, 3.6, 0.12, 3.6, 0x2c3040);
      t.box(-1.9, 0.7, -1.9, 3.8, 0.12, 3.8, 0x3f7fb5);
    }
  }
  for (const [n, o] of tile.drives.entries()) if (n % 2 === 0) {
    const p = m.at(o.x, 0, o.z, o.angle);
    for (const side of n % 4 ? [1.6] : [1.6, 2.3]) p.box(1.1, 0, side, 0.6, 1.05, 0.55, side > 2 ? 0x3f5a3a : 0x2e3138);
  }
}
