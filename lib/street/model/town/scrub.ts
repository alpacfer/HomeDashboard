// What nobody planted on the slopes of the cutting, on either side of Vangede station:
// bushes and young birches, from the foot of the slope up to the grass.
import { land } from '@/lib/street/land';
import { BED, brinkAt, halfAt, PLATFORM, TUNNEL } from '@/lib/street/town/rail';
import { PI } from '../materials';
import { bough } from './gardens';
import { beside, sea, type Work } from './railway';

const GREENS = [0x5f7f38, 0x6c8a3e, 0x7a8f46, 0x557236, 0x83843c];
// No wider than leaves the trains their room: so far from the foot at the least.
const FREE = 0.5;
type Bush = { x: number; y: number; z: number; wide: number; high: number; colour: number; birch: boolean; turned: number };
export const bushes: readonly Bush[] = [[PLATFORM.from + 14, TUNNEL.from - 5], [TUNNEL.to + 5, TUNNEL.to + 74]].flatMap(([from, to], part) => ([1, -1] as const).flatMap((side) => {
  const list: Bush[] = [];
  for (let d = from, i = part * 3 + side; d < to; i++) {
    const luck = Math.abs((i * 37 + (d | 0) * 11) % 23) / 23, foot = halfAt(d) + BED, brink = brinkAt(d, side), room = brink - foot;
    d += 3.4 + 3.2 * luck;
    if (room < 2.2) continue;
    const up = 0.34 + 0.5 * ((luck * 7) % 1), wide = Math.min(1.5 + 1.7 * ((luck * 3) % 1), 2 * (up * room - FREE)), off = side * (foot + up * room);
    if (wide < 0.9) continue;
    const [x, y, z] = beside(d, off, 0), [u, , v] = beside(d, side * (brink + 0.4), 0), birch = i % 6 === 2 && up > 0.6;
    list.push({ x, y: y + up * (land(u, v) - y) - 0.3, z, wide: birch ? Math.min(wide, 2.2) : wide, high: birch ? 5 : wide * 0.8 + 0.3, colour: birch ? 0x8a9c4a : GREENS[Math.abs(i) % GREENS.length], birch, turned: luck * PI });
  }
  return list;
}));
export const scrub: Work = (m, here) => {
  const deep = sea(m);
  for (const { x, y, z, wide, high, colour, birch, turned } of bushes) if (here(x, z)) {
    const p = deep.at(x, 0, z, turned);
    if (birch) p.wire([0, y, 0], [0, y + high * 0.7, 0], 0xd9d6cb);
    bough(p, y, wide, birch ? 1.1 : 0, high, colour);
  }
};
