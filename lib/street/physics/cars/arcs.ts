// A manoeuvre as it is thought of: bits of straight line and of circle that the back axle
// rolls along, forwards or backwards. They become ways like any other (./ways), and end at the
// very place that they were thought out for, with the car standing as it was meant to.
import { wrap } from '../body';
import { EASES, LEANS, here, read, unlaid, type Way } from './ways';

// From x, z on, where the nose points along `a`, for `length` metres: forwards if `gear` is 1.
// A `bend` is one part in so many metres, more than 0 to the right.
export type Arc = { x: number; z: number; a: number; gear: 1 | -1; bend: number; length: number };
export const spot = { x: 0, z: 0, a: 0 };
// Where one is on it after so many metres. One object for whoever asks last.
export function rolled({ x, z, a, gear, bend }: Arc, far: number) {
  const u = gear * far, to = a + bend * u;
  if (Math.abs(bend) < 1e-6) {
    spot.x = x + u * Math.cos(a);
    spot.z = z + u * Math.sin(a);
  } else {
    spot.x = x + (Math.sin(to) - Math.sin(a)) / bend;
    spot.z = z - (Math.cos(to) - Math.cos(a)) / bend;
  }
  spot.a = to;
  return spot;
}
// The same the other way round: how one came to where this begins.
export function turnedBack(arc: Arc): Arc {
  const { x, z, a } = rolled(arc, arc.length);
  return { x, z, a: wrap(a), gear: arc.gear > 0 ? -1 : 1, bend: arc.bend, length: arc.length };
}
// Cut up where the gear changes.
export function byGear(arcs: readonly Arc[]) {
  const list: Arc[][] = [];
  for (const arc of arcs) {
    const last = list[list.length - 1];
    if (last && last[0].gear === arc.gear) last.push(arc);
    else list.push([arc]);
  }
  return list;
}

// So much of a road as it is.
export type Stretch = { way: Way; from: number; to: number };
export type Part = Stretch | readonly Arc[];
const isStretch = (part: Part): part is Stretch => 'way' in part;
export const lengthOf = (part: Part) => (isStretch(part) ? part.to - part.from : part.reduce((sum, { length }) => sum + length, 0));

const FINE = 0.5;
// Arms take their time to turn a wheel, so where a bend begins or ends they go as slowly as
// that asks for: this much, divided by how sharp it is, from a little before to a little after.
const TURNS = 0.26, BEFORE = 0.9, AFTER = 1.2;
// One way out of parts that go on where the last one ended, all in the same gear. The last
// point of it is the end of the last part. What a road says of its lanes, its lights and its
// zebras goes along; on the rest `limit` is as fast as they go.
export function lay(name: string, parts: readonly Part[], limit: number): Way {
  const length = parts.reduce((sum, part) => sum + lengthOf(part), 0), count = Math.max(4, Math.ceil(length / FINE) + 1), step = length / (count - 1);
  const first = parts[0], gear = isStretch(first) ? 1 : first[0].gear, way = unlaid(name, step, count, gear), top = new Float32Array(count), slow = new Float32Array(count).fill(Infinity);
  way.exact = true;
  let begins = 0, i = 0;
  parts.forEach((part, k) => {
    const end = begins + lengthOf(part), last = k === parts.length - 1;
    for (; i < count && (last || i * step < end); i++) stand(way, i, part, Math.min(end, i * step) - begins, top, limit);
    if (!isStretch(part)) part.reduce((at, { bend, length }, n) => {
      const last = n ? part[n - 1].bend : k ? way.bend[Math.max(0, Math.floor(at / step) - 1)] : bend, sharp = Math.abs(bend - last);
      if (sharp > 0.02) for (let j = Math.max(0, Math.ceil((at - BEFORE) / step)); j < count && j * step < at + AFTER; j++) slow[j] = Math.min(slow[j], TURNS / sharp);
      return at + length;
    }, begins);
    if (isStretch(part)) {
      const { way: { gates, zebras }, from, to } = part, by = begins - from;
      for (const gate of gates) if (gate.line > from - 2 && gate.line < to) way.gates.push({ ...gate, line: gate.line + by, hold: gate.hold + by, clear: gate.clear + by, foes: gate.foes.map((foe) => ({ ...foe, at: foe.at + by })) });
      for (const zebra of zebras) if (zebra.line > from - 2 && zebra.line < to) way.zebras.push({ ...zebra, line: zebra.line + by });
      way.town ||= part.way.town;
    }
    begins = end;
  });
  for (i = count - 1; i >= 0; i--) {
    const next = i < count - 1 ? way.pace[i + 1] : Infinity;
    way.pace[i] = Math.min(top[i], slow[i], Math.sqrt(LEANS / Math.max(1e-4, Math.abs(way.bend[i]))), Math.sqrt(next * next + 2 * EASES * step));
  }
  return way;
}
function stand(way: Way, i: number, part: Part, at: number, top: Float32Array, limit: number) {
  if (isStretch(part)) {
    const { way: road, from } = part, k = Math.max(0, Math.min(road.count - 1, Math.round((from + at) / road.step)));
    read(road, from + at);
    way.x[i] = here.x;
    way.z[i] = here.z;
    way.c[i] = here.c;
    way.s[i] = here.s;
    way.bend[i] = here.bend;
    way.left[i] = road.left[k];
    way.right[i] = road.right[k];
    way.over[i] = road.over[k];
    top[i] = road.pace[k];
    return;
  }
  let n = 0, left = at;
  while (n < part.length - 1 && left > part[n].length) left -= part[n++].length;
  const { x, z, a } = rolled(part[n], Math.min(left, part[n].length));
  way.x[i] = x;
  way.z[i] = z;
  way.c[i] = Math.cos(a);
  way.s[i] = Math.sin(a);
  way.bend[i] = part[n].bend;
  top[i] = limit;
}
export const longOf = (way: Way) => (way.count - 1) * way.step;
