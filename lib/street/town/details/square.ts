// The small things round the square itself, in the gardens of its villas. They stand on grass
// where nobody walks: whoever crosses the square goes on as before, and does not know of them.
import { plots, roadBounds, sheds, streets, wings } from '../../plan';
import { beds, hedges, trees } from '../../plan/greenery';
import { JOIN, roadPose } from '../../traffic';
import { chances } from '../plots';
import { halfAt, nearest, roads, TRACK, WALK } from '../roads';
import { rounds } from './room';
import { sizes, type Kind } from './sizes';
import type { Item } from './yards';

type Villa = { x: number; z: number; w: number; d: number; angle: number; c: number; s: number };
const boxed = ([x, z, w, d, angle]: readonly number[]): Villa => ({ x, z, w, d, angle, c: Math.cos(angle), s: Math.sin(angle) });
const homes = plots.map(boxed), built = [...homes, ...wings.map(boxed), ...sheds.map(boxed)];
// Those that lib/street/model/surroundings.ts gives a door and two hedges in front.
const villas = homes.filter(({ x, z, w, d }) => Math.hypot(x, z) < 148 && w > 6 && w < 17 && d < 19);

const lines = hedges.flatMap(({ width, line }) => line.slice(1).map(([u, v], i) => ({ x: line[i][0], z: line[i][1], u, v, half: width / 2 })));
// Drives and yards, and the car park of the pizzeria with its hedge and its shed.
const paved = [[-122.3, 24.5, 3], [-101.3, -30.5, 3.5], [-91.8, -2.2, 1.5], [-28, 83, 9.5], [-37.6, 73.6, 2], [103.5, 75.2, 2]].map(([x, z, r]) => ({ x, z, r }));
const spots = [...paved, ...trees.map(([x, z, crown]) => ({ x, z, r: crown > 9 ? 0.6 : 0.4 })), ...beds.map(([x, z, w, d]) => ({ x, z, r: Math.hypot(w, d) / 2 }))];
// The side streets, out to the far edge of their pavements.
const avenue = [-14, -45, -80, -120, JOIN].map((at) => roadPose(at, 0));
const ways = [
  ...streets.map(([x, z, u, v]) => ({ x, z, u, v, half: 4.8 + 0.25 })),
  ...avenue.slice(1).map((p, i) => ({ x: avenue[i].x, z: avenue[i].z, u: p.x, v: p.z, half: 10.8 })),
];
function free(x: number, z: number, r: number, taken: readonly { x: number; z: number; r: number }[]) {
  for (const { x: hx, z: hz, w, d, c, s } of built) {
    const u = Math.abs((x - hx) * c + (z - hz) * s) - w / 2, v = Math.abs((z - hz) * c - (x - hx) * s) - d / 2;
    if ((u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)) < r) return false;
  }
  for (const o of [...lines, ...ways]) {
    const dx = o.u - o.x, dz = o.v - o.z, t = Math.max(0, Math.min(1, ((x - o.x) * dx + (z - o.z) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - o.x - t * dx, z - o.z - t * dz) < o.half + r) return false;
  }
  for (const [bx, bz, w, d, angle] of roadBounds) {
    const c = Math.cos(angle), s = Math.sin(angle);
    if (Math.abs((x - bx) * c + (z - bz) * s) < w / 2 + r && Math.abs((z - bz) * c - (x - bx) * s) < d / 2 + r) return false;
  }
  // Ellegårdsvej goes by behind some of them.
  const { d, off } = nearest(roads.avenue, x, z);
  if (Math.abs(off) < halfAt(roads.avenue, Math.max(0, d)) + TRACK + WALK + 0.4 + r) return false;
  return ![...spots, ...taken].some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r);
}

const LARGE: readonly Kind[] = ['table', 'trampoline', 'greenhouse', 'swing', 'playhouse', 'pool', 'table', 'bench'];
const GROWS: readonly Kind[] = ['rose', 'hydrangea', 'shrub', 'ball', 'lavender', 'rhododendron', 'forsythia', 'heather'];
// What stands in one garden is in the way of the next one's too.
const items: Item[] = [], taken: { x: number; z: number; r: number }[] = [];
for (const [n, { x, z, w, d, angle, c, s }] of villas.entries()) {
  const { rng, pick } = chances(7919 * (n + 1));
  // As the house has it: `u` along its front, and `v` out of it.
  const put = (kind: Kind, u: number, v: number, turned = 0) => {
    const size = sizes[kind], seed = Math.floor(rng() * 1e9), at = { x: x + c * u - s * v, z: z + s * u + c * v }, a = angle + turned;
    const parts = rounds(size.w, size.d).map((p) => ({ x: at.x + Math.cos(a) * p.u - Math.sin(a) * p.v, z: at.z + Math.sin(a) * p.u + Math.cos(a) * p.v, r: p.r }));
    if (!parts.every((p) => free(p.x, p.z, p.r, taken))) return;
    taken.push(...parts);
    items.push({ kind, ...at, y: 0, angle: a, seed });
  };
  const back = -d / 2, front = d / 2, side = rng() < 0.5 ? 1 : -1;
  // On the step, between the wall and the hedge in front of it.
  for (const u of rng() < 0.5 ? [-1.25, 1.25] : [side * 1.25]) put('pot', u, front + 0.32);
  // Along the wall behind, and out on the lawn there.
  for (let u = -w / 2 + 1 + rng(); u < w / 2 - 0.8; u += 1.9 + 2.2 * rng()) {
    const kind = pick(GROWS);
    put(kind, u, back - 0.15 - sizes[kind].d / 2, Math.PI);
  }
  const large = pick(LARGE);
  put(large, (rng() - 0.5) * w * 0.6, back - 2.2 - sizes[large].d / 2 - 1.5 * rng(), Math.PI + 0.4 * (rng() - 0.5));
  if (rng() < 0.6) put(pick(['grill', 'parasol', 'bench', 'vegetables'] as const), side * w * 0.35, back - 3 - rng(), Math.PI);
  // Beside the house: the bins on one side, and firewood or a bicycle on the other.
  for (let k = 0; k < 2; k++) put('bin', side * (w / 2 + 0.6), front - 1 - 0.8 * k, side * -Math.PI / 2);
  put(rng() < 0.6 ? 'woodpile' : 'bicycle', -side * (w / 2 + 0.55), (rng() - 0.5) * d * 0.4, side * Math.PI / 2);
}
export const square: readonly Item[] = items;
