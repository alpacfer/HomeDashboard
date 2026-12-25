// In front of Vangede station: slabs behind a railing, green strips, and bicycles, as
// everywhere at a station. Where they stand is in lib/street/town/forecourt.ts, and what is
// small in lib/street/town/details/stationfront.ts.
import type { Model } from '@/lib/street/render';
import { EVERY, inFront, lights, railing, stands } from '@/lib/street/town/forecourt';
import { house } from '@/lib/street/town/rail';
import { along, halfAt, roads, TRACK, WALK } from '@/lib/street/town/roads';
import { lawn, letters, metal, paving, PI, white } from '../materials';
import { rack } from './bicycles';
import { lay } from './ground';
import { boards } from './homes/shell';
import type { Work } from './railway';

const SLAB = 0xb9b2a2, STEEL = 0x6f8494, GREEN = 0x7f954d;
const piece = (m: Model, list: readonly (readonly [number, number])[], y: number, colour: number, stuff = paving) =>
  lay(m, list.map(([u, v]) => { const { x, z } = inFront(u, v); return [x, y, z]; }), colour, stuff);

function slabs(m: Model) {
  piece(m, [[-18, -7.5], [2, -8.8], [52.5, -10.2], [50.6, 2.7], [34, 1.6], [0, 1.6], [-13.8, 0.2]], 0.035, SLAB);
  piece(m, [[-13.8, 0], [0.2, 0], [0.2, 10.8], [-6, 11.4], [-12, 7]], 0.034, SLAB);
  // What is planted between the slabs and the railing.
  for (const [a, b, wide] of [[30.4, 46.4, 2.1], [-3, 7.6, 1.9]] as const) {
    const back = (u: number) => -8.7 - 0.028 * u;
    piece(m, [[a, back(a)], [b, back(b)], [b, back(b) + wide], [a, back(a) + wide]], 0.06, GREEN, lawn);
  }
}
const rows: Work = (m, here) => {
  for (const [n, { u, v, count, out, free }] of stands.entries()) {
    const at = inFront(out ? u + count * EVERY : u, v);
    if (here(at.x, at.z)) rack(m.at(at.x, 0.03, at.z, house.angle + (out ? PI : 0)), count, EVERY, n * 3 + 1, free);
  }
};
// The roof over the last of them, and the shed behind that.
function roofs(m: Model) {
  const o = inFront(-9.2, 2.2), p = m.at(o.x, 0.03, o.z, house.angle), GREY = 0x5a6068;
  for (const x of [0, 3.6, 7.2]) for (const z of [0, 2.6]) p.box(x, 0, z, 0.09, z ? 2.35 : 2.6, 0.09, GREY);
  p.face([[-0.3, 2.68, -0.4], [7.6, 2.68, -0.4], [7.6, 2.38, 3.1], [-0.3, 2.38, 3.1]], 0x9fb4bd);
  p.wall(0, 0.35, 2.66, 7.2, 1.7, 0x7d93a3);
  const q = m.at(...((a) => [a.x, 0, a.z] as const)(inFront(-9.4, 8.2)), house.angle);
  q.box(0, -0.4, 0, 3.4, 2.7, 2.6, 0x4a4540, boards);
  q.box(-0.15, 2.3, -0.15, 3.7, 0.14, 2.9, 0x33363f);
}
// Low ones with a round shade, for whoever looks for their bicycle.
const lamps: Work = (m, here, night) => {
  for (const [u, v] of lights) {
    const o = inFront(u, v), p = m.at(o.x, 0, o.z, house.angle);
    if (!here(o.x, o.z)) continue;
    p.box(-0.06, 0, -0.06, 0.12, 3.9, 0.12, 0x3b3d42);
    p.box(-0.36, 4.02, -0.36, 0.72, 0.1, 0.72, 0x3b3d42);
    p.box(-0.2, 3.72, -0.2, 0.4, 0.3, 0.4, night ? 0x1fff2c1 : white);
    if (night) p.light(0, 3.9, 0);
  }
};
// The red sign of the S-train.
function sign(m: Model, night: boolean) {
  const o = inFront(29.6, -8.4), post = m.at(o.x, 0, o.z, house.angle + PI / 2);
  post.box(-0.07, 0, -0.07, 0.14, 4.4, 0.14, metal);
  for (const turned of [0, PI]) {
    const f = post.at(0, 0, 0, turned);
    f.face(Array.from({ length: 6 }, (_, i): [number, number, number] => [0.75 * Math.cos((-i * PI) / 3), 4.5 + 0.75 * Math.sin((-i * PI) / 3), 0.09]), night ? 0x1d8232a : 0xc8202a);
    f.wall(-0.3, 4.12, 0.11, 0.6, 0.76, white, letters('S'), true);
  }
}
// One side of the bridge: what carries it, and a railing of blue-grey steel.
const bridge = (side: 1 | -1, from: number, to: number) => (m: Model) => {
  const road = roads.bridge, n = 8;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => from + ((to - from) * k) / n).map((at) => along(road, at, side * (halfAt(road, at) + TRACK + WALK + 0.1)));
    const p = m.at(a.x, 0, a.z, Math.atan2(b.z - a.z, b.x - a.x)), long = Math.hypot(b.x - a.x, b.z - a.z);
    p.box(0, -1.3, -0.15, long, 1.45, 0.3, 0x9b978f);
    p.box(0, 1.1, -0.05, long, 0.09, 0.1, STEEL);
    p.box(0, 0.6, -0.03, long, 0.05, 0.06, STEEL);
    // A post is a strip to the road and a line for whoever looks along them: there are many.
    for (let u = 0; u < long; u += 1.75) {
      p.wall(u, 0.15, 0, 0.08, 1, STEEL);
      p.wire([u + 0.04, 0.15, 0], [u + 0.04, 1.15, 0], STEEL);
    }
  }
};

const at = (o: { x: number; z: number }, draw: (m: Model, night: boolean) => void): Work => (m, here, night) => {
  if (here(o.x, o.z)) draw(m, night);
};
export const forecourt: readonly Work[] = [
  at(house, slabs), rows, lamps, at(house, roofs), at(house, sign), at(house, bridge(-1, railing.from, railing.to)), at(house, bridge(1, 22, 78)),
];
