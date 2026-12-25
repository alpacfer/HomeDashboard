// What grows round the houses: the hedges and fences along the gardens, in the folder beside
// this file, and the trees. What stands in the gardens is in ../details.
import { Model, type Point } from '@/lib/street/render';
import type { Tree } from '@/lib/street/town/tiles';
import { canopy, lawn, PI } from '../materials';

export { hedges } from './gardens/fences';

// How wide a crown is for its height, where it begins, and its colours.
const crowns = {
  fruit: [1, 0.3, [0x6e8a3f, 0x7d9447, 0x8a7a3c]], round: [0.85, 0.2, [0x5f7f38, 0x6c8a3e, 0x557236, 0x83943c]], birch: [0.55, 0.22, [0x8a9c4a, 0x7d9447]],
  pine: [0.62, 0.42, [0x3f5e3a, 0x47653c]], spruce: [0.5, 0.05, [0x35543a, 0x3d5c3f]], column: [0.3, 0.05, [0x3f5e3a]], bush: [1.3, 0, [0x66813f, 0x4f6d35, 0x7a8f46]],
  // A hornbeam that grows straight up.
  slim: [0.36, 0.24, [0x6c8a3e, 0x7d9447, 0x62803a]],
} as const;
export const crownOf = ({ x, z, kind, height }: Tree) => {
  const luck = Math.abs(Math.round(x * 11 + z * 5)), [ratio, low, colours] = crowns[kind];
  return { luck, low, wide: height * ratio, colour: colours[luck % colours.length] as number };
};
// A crown of two or three leaves across each other, and the trunk.
export function woods(m: Model, list: readonly Tree[]) {
  for (const o of list) {
    const { luck, low, wide, colour } = crownOf(o), h = o.height;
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
    bough(p, 0, wide, h * low, h, colour);
  }
}
// Leaves from one height to another, as three planes across each other that are all as light.
export function bough(p: Model, y: number, wide: number, low: number, top: number, colour: number) {
  const r = wide / 2;
  for (let i = 0; i < 3; i++) p.at(0, y, 0, (i * PI) / 3).face([[-r, top, 0], [r, top, 0], [r, low, 0], [-r, low, 0]], colour, canopy, 0.97, true);
}
