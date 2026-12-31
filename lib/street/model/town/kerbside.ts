// What stands along the roads of the town: the lamps, the cars at the kerb, the bus stops,
// and the zebras on Ellegårdsvej with the gantry over one of them.
import { Model, type Point } from '@/lib/street/render';
import { LEVEL } from '@/lib/street/plan/paving';
import { along, gapAt, halfAt, roads, TRACK } from '@/lib/street/town/roads';
import { lampsOf, parked, parkedPose, poleOf, stops, zebras } from '@/lib/street/town/places';
import { ISLAND } from '@/lib/street/town/crossings';
import { busPost, lampPost, shelter } from '../furniture';
import { distantCars } from '../vehicles';
import { dark, lamp, metal, white } from '../materials';
import type { Here } from './ground';
import { curvedLamp } from './lamps';

const { avenue } = roads;

// Another mesh, set down here: its faces are copied, so it costs no building.
export function put(m: Model, mesh: readonly { points: readonly (readonly number[])[]; colour: number }[], x: number, y: number, z: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle), { land } = m.mesh, foot = y + (land?.(x, z) ?? 0);
  // It stands on the slope, as whatever has wheels does.
  const nose = land ? (land(x + c, z + s) - land(x - c, z - s)) / 2 : 0, side = land ? (land(x - s, z + c) - land(x + s, z - c)) / 2 : 0;
  for (const face of mesh as typeof m.mesh) m.mesh.push({ ...face, points: face.points.map(([u, h, v, p, q]) => [x + c * u - s * v, foot + h + nose * u + side * v, z + s * u + c * v, p, q]) });
}

export function kerbside(m: Model, here: Here, night: boolean) {
  for (const road of Object.values(roads)) for (const o of lampsOf(road)) if (here(o.x, o.z)) {
    const p = m.at(o.x, 0.1, o.z, o.angle);
    // Vangedevej has bent ones, over the bridge and on to the south, and so has the allé.
    if (road !== roads.avenue && road !== roads.north) {
      curvedLamp(p, night);
      continue;
    }
    lampPost(p, night);
    if (night) p.light(2.92, 7.56, 0);
  }
  for (const o of parked) {
    const p = parkedPose(o);
    if (here(p.x, p.z)) put(m, distantCars[o.make], p.x, LEVEL.road, p.z, p.angle);
  }
  for (const [name, stop] of Object.entries(stops)) {
    const pole = poleOf(stop);
    if (!here(pole.x, pole.z)) continue;
    const p = m.at(pole.x, LEVEL.pavement - 0.1, pole.z, pole.angle);
    busPost(p);
    // A shelter where most get on, behind the pole.
    if (name !== 'kærvangen' && name !== 'ellemosevej') shelter(p.at(-5.5, 0, 0.1), night);
  }
}

const SIGN = 0x2a5fb0;
export function footZebras(m: Model, here: Here, night: boolean) {
  for (const at of zebras) {
    const middle = along(avenue, at, 0), half = halfAt(avenue, at), gap = gapAt(avenue, at);
    if (!here(middle.x, middle.z)) continue;
    const quad = (from: number, to: number, a: number, b: number, y: number): Point[] =>
      [along(avenue, from, a), along(avenue, to, a), along(avenue, to, b), along(avenue, from, b)].map((p) => [p.x, y, p.z]);
    for (let off = -half + 0.3; off < half - 0.4; off += 1) if (gap < ISLAND || Math.abs(off + 0.25) > gap + 0.25) m.face(quad(at - 1.5, at + 1.5, off, off + 0.5, LEVEL.paint), white);
    // The triangles in front of it.
    for (const side of [-1, 1]) for (let off = gap + 0.4; off < half - 0.5; off += 0.75) {
      const d = at - side * 2.9, tip = at - side * 3.5;
      const [a, b, c] = [along(avenue, d, side * off), along(avenue, d, side * (off + 0.5)), along(avenue, tip, side * (off + 0.25))];
      m.face([[a.x, LEVEL.paint, a.z], [b.x, LEVEL.paint, b.z], [c.x, LEVEL.paint, c.z]], white);
    }
    const p = m.at(middle.x, 0, middle.z, middle.angle);
    // A blue square with a white triangle, seen from both ways.
    const sign = (q: Model, x: number, y: number, z: number, size: number) => {
      for (const turned of [Math.PI / 2, -Math.PI / 2]) {
        const f = q.at(x, 0, z, turned);
        f.wall(-size / 2, y, 0.06, size, size, SIGN);
        f.face([[0, y + size * 0.88, 0.08], [size * 0.4, y + size * 0.14, 0.08], [-size * 0.4, y + size * 0.14, 0.08]], white);
        f.wall(-size * 0.07, y + size * 0.24, 0.1, size * 0.14, size * 0.34, dark);
      }
    };
    if (at === zebras[0]) {
      const out = half + TRACK + 0.3;
      for (const side of [-1, 1]) p.box(-0.09, 0, side * out - 0.09, 0.18, 5.9, 0.18, 0x8b9098);
      p.box(-0.08, 5.6, -out, 0.16, 0.2, 2 * out, 0x8b9098);
      for (const z of [-2.4, 2.4]) {
        sign(p, 0, 4.55, z, 1);
        for (const u of [-0.75, 0.75]) p.box(-0.12, 4.9, z + u - 0.12, 0.24, 0.24, 0.24, night ? lamp : 0xffae24);
      }
    } else for (const z of [-half - TRACK - 0.4, half + TRACK + 0.4]) {
      p.box(-0.05, 0, z - 0.05, 0.1, 3, 0.1, metal);
      sign(p, 0, 2.3, z, 0.7);
    }
  }
}
