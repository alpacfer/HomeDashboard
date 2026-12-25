// Where two straight pieces of track meet, seen from a place near there on either.
import type { Pose } from '@/lib/street/traffic';
import { wrap } from '../body';

export type At = (d: number, out: Pose) => Pose;
const spot: Pose = { x: 0, z: 0, angle: 0 };
// The result is how far along each of them that is, and how one turns from the one into the
// other.
export function corner(a: At, near: number, b: At, by: number) {
  const p = { ...a(near, spot) }, q = { ...b(by, spot) };
  const c = Math.cos(p.angle), s = Math.sin(p.angle), u = Math.cos(q.angle), v = Math.sin(q.angle);
  const reach = ((q.x - p.x) * v - (q.z - p.z) * u) / (c * v - s * u);
  const passed = (p.x + reach * c - q.x) * u + (p.z + reach * s - q.z) * v;
  return { on: near + reach, off: by + passed, angle: p.angle, turn: wrap(q.angle - p.angle) };
}
