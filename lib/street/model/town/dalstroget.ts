// How Dalstrøget behind the Lidl looks, with the kindergarten and the pitch: where all of it is
// comes from lib/street/town/dalstroget.ts.
import { Model, texture, type Point } from '@/lib/street/render';
import { LEVEL } from '@/lib/street/plan/paving';
import { bumps, nursery, pitch, waiting } from '@/lib/street/town/dalstroget';
import { motorwayCars } from '../vehicles';
import { asphalt, brick, dark, lawn, paving, PI, ribbed, roofFelt, white } from '../materials';
import { cage, rod } from '../details/kit';
import { boards } from './homes/shell';
import { lay } from './ground';
import { put } from './kerbside';
import type { Work } from './railway';

const SAND = 0xd0a877, TURF = 0x4f9a72, NET = 0x5f8a78, WOOD = 0x9a7a55, BLOCK = 0xa8a69e;
// Two rows of squares, white and not.
const checks = texture(1, (x, y) => (((x >> 5) + (y >> 6)) & 1 ? 16 : 0));
const flat = (m: Model, list: readonly (readonly [number, number])[], y: number, colour: number, stuff = asphalt) => lay(m, list.map(([x, z]): Point => [x, y, z]), colour, stuff);

// Low, of blue and dark boards, under a roof that hardly slopes and reaches far out.
function house(m: Model, { x, z, angle, long, deep, wall }: (typeof nursery)[number], n: number) {
  const p = m.at(x, 0, z, angle).level(), w = long / 2, d = deep / 2, top = wall + deep * 0.17, colour = n === 3 ? 0x6f93b0 : n === 1 ? 0x5a4a40 : 0x6a5a4c, o = 0.8;
  for (const [turned, far, half] of [[0, long, d], [PI, long, d], [PI / 2, deep, w], [-PI / 2, deep, w]] as const) {
    const q = p.at(0, 0, 0, turned);
    q.wall(-far / 2, -1, half, far, wall + 1, colour, boards);
    q.wall(-far / 2 + 0.8, 0.8, half + 0.03, far - 1.6, 1.35, dark);
    for (let u = -far / 2 + 0.9, k = 0; u < far / 2 - 2; u += 2.1, k++) q.wall(u, 0.9, half + 0.05, 1.8, 1.15, [0x4b5a68, 0x56707e, 0xb5633a, 0x4b5a68, 0x3f4c5a, 0xc7a04a][(k + n) % 6]);
    if (far === deep) q.face([[0, top, half], [far / 2, wall, half], [-far / 2, wall, half]], colour, boards, 0.9);
  }
  for (const turned of [0, PI]) p.at(0, 0, 0, turned).face([[-w - o, top + 0.16, 0], [w + o, top + 0.16, 0], [w + o, wall - 0.02, d + o], [-w - o, wall - 0.02, d + o]], 0x4a4b50, roofFelt, turned ? 0.9 : 1.05);
}
// Sand with a wooden castle in it, a hut, a round bed with a tree, and tracks for tricycles.
function playground(m: Model) {
  flat(m, [[-857.4, -574.4], [-854.6, -581.6], [-850.6, -580.8], [-849, -577.4], [-850.4, -571.8]], 0.03, SAND);
  flat(m, [[-863.6, -573], [-858, -574.6], [-850.8, -572], [-846.4, -575.4], [-845, -572.6], [-850, -567.4], [-861.6, -566]], 0.02, 0xb9a48c);
  const p = m.at(-853.4, 0, -578, 0.3);
  for (const x of [-1.3, 1.3]) for (const z of [-0.9, 0.9]) p.box(x - 0.08, 0, z - 0.08, 0.16, 3, 0.16, WOOD);
  p.box(-1.4, 1.3, -1, 2.8, 0.12, 2, WOOD, boards);
  for (const [z, a] of [[1, 0], [-1, PI]] as const) p.at(0, 0, z, a).wall(-1.4, 1.4, 0, 2.8, 0.7, 0xb5503a, boards);
  for (const turned of [0, PI]) p.at(0, 0, 0, turned).face([[-1.6, 3.7, 0], [1.6, 3.7, 0], [1.6, 2.9, 1.3], [-1.6, 2.9, 1.3]], 0x3f6e8a, boards, turned ? 0.85 : 1);
  p.face([[1.4, 1.4, -0.35], [1.4, 1.4, 0.35], [4, 0.12, 0.35], [4, 0.12, -0.35]], 0xe0b23a);
  // Two swings beside it.
  const q = m.at(-859.4, 0, -579.8, -0.5);
  for (const x of [-1.7, 1.7]) for (const z of [-0.8, 0.8]) rod(q, [x, 0, z], [x, 2.3, 0], 0.06, 0xc0453a);
  rod(q, [-1.7, 2.3, 0], [1.7, 2.3, 0], 0.06, 0xc0453a);
  for (const x of [-0.8, 0.8]) {
    for (const u of [-0.22, 0.22]) q.wire([x + u, 0.5, 0.2], [x + u, 2.3, 0], 0x6b7078);
    q.box(x - 0.25, 0.45, 0.05, 0.5, 0.06, 0.3, dark);
  }
  const hut = m.at(-846.6, 0, -579, 0.3);
  hut.box(-1.4, 0, -1.1, 2.8, 2.1, 2.2, 0x7f9aa8, boards);
  hut.box(-1.6, 2.1, -1.3, 3.2, 0.14, 2.6, 0x8d9296);
}
function street(m: Model) {
  for (const { x, z, angle } of bumps) {
    m.at(x, LEVEL.paint, z, angle + PI / 2).face([[-4, 0, -0.8], [4, 0, -0.8], [4, 0, 0.8], [-4, 0, 0.8]], white, repeated);
  }
  // A line in its middle, and the wall of blocks that holds the ground of the shop.
  for (const [x, z] of [[-878, -598.4], [-868, -596.2], [-858, -594], [-846, -591], [-824, -584], [-814, -580.8]] as const) m.at(x, LEVEL.line, z, 0.26).floor(-1.2, 0, -0.06, 2.4, 0.12, white);
  for (const [[x, z], [u, v]] of [[[-849.6, -597.4], [-836, -594.2]], [[-836, -594.2], [-821, -589.8]]] as const) {
    const far = Math.hypot(u - x, v - z);
    m.at(x, 0, z, Math.atan2(v - z, u - x)).box(0, -0.4, -0.15, far, 1.25, 0.3, BLOCK, brick);
  }
  // Where those who work with the children leave their cars.
  flat(m, [[-879, -591], [-866.6, -587.4], [-868.4, -583], [-880, -586.4]], 0.025, 0x8a8480);
  flat(m, [[-830.4, -577.4], [-819.4, -574.2], [-815.6, -561.6], [-829.6, -562.8]], 0.025, 0x9a9088);
  flat(m, [[-812, -575.6], [-803.4, -572.6], [-803, -566], [-810.6, -566]], 0.025, 0xa39a8d, paving);
}
// The checks go on along the strip, as a texture does that is not stretched over it.
const repeated = { ...checks, size: 1.6 };

function field(m: Model) {
  const p = m.at(pitch.x, 0, pitch.z, pitch.angle), a = pitch.long / 2, b = pitch.wide / 2;
  p.floor(-a, 0.03, -b, 2 * a, 2 * b, TURF, lawn);
  const paint = (x: number, z: number, w: number, d: number) => p.floor(x, 0.036, z, w, d, 0xdfe8d8);
  for (const z of [-b + 0.3, b - 0.36]) paint(-a + 0.3, z, 2 * a - 0.6, 0.06);
  for (const x of [-a + 0.3, -0.03, a - 0.36]) paint(x, -b + 0.3, 0.06, 2 * b - 0.6);
  for (const way of [1, -1]) {
    const q = p.at(way * a, 0, 0, way > 0 ? -PI / 2 : PI / 2);
    // Seen from both sides: the net behind the goal, and the goal.
    for (let i = 0; i < 4; i++) q.box(-b + (i * 2 * b) / 3 - 0.05, 0, -0.05, 0.1, 3.4, 0.1, 0x3f5e50);
    q.wall(-b, 0.9, 0, 2 * b, 2.5, NET, cage);
    q.wall(-b, 0, 0, 2 * b, 0.9, 0x3f6e58, ribbed);
    for (const x of [-1.5, 1.42]) q.box(x, 0, -0.9, 0.08, 1.9, 0.08, white);
    q.box(-1.5, 1.86, -0.9, 3, 0.08, 0.08, white);
  }
  for (const z of [-b, b - 0.06]) p.box(-a, 0, z, 2 * a, 0.75, 0.06, 0x6f7a72, boards);
}
const at = (x: number, z: number, draw: (m: Model) => void): Work => (m, here) => {
  if (here(x, z)) draw(m);
};
export const dalstroget: readonly Work[] = [
  at(-840, -588, street), at(-853, -577, playground), at(pitch.x, pitch.z, field), ...nursery.map((o, n) => at(o.x, o.z, (m) => house(m, o, n))),
  (m, here) => { for (const o of waiting) if (here(o.x, o.z)) put(m, motorwayCars[o.make], o.x, LEVEL.road, o.z, o.angle); },
];
