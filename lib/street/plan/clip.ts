// Cutting convex shapes on the ground out of each other. A corner is a list of numbers
// of which the first and the third are where it is, x and z, as in the mesh: whatever
// else is in it, such as its height and its place on a texture, is cut along.
export type Corner = number[];
export type Shape = readonly Readonly<Corner>[];

// Twice the area, more than 0 for corners that go round with x towards z.
export function turning(shape: Shape) {
  let sum = 0;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i], b = shape[(i + 1) % shape.length];
    sum += a[0] * b[2] - b[0] * a[2];
  }
  return sum;
}
export const area = (shape: Shape) => Math.abs(turning(shape)) / 2;

// How far a place is on the inner side of the line from `a` to `b`, times its length.
export const inner = (a: Readonly<Corner>, b: Readonly<Corner>, x: number, z: number) =>
  (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);

// What is left of a shape on one side of the line from `a` to `b`: 1 is the inner one.
export function half<T extends Corner>(shape: readonly T[], a: Readonly<Corner>, b: Readonly<Corner>, side: 1 | -1): T[] {
  const part: T[] = [];
  for (let i = 0; i < shape.length; i++) {
    const p = shape[i], q = shape[(i + 1) % shape.length];
    const from = side * inner(a, b, p[0], p[2]), to = side * inner(a, b, q[0], q[2]);
    if (from >= 0) part.push(p);
    if (from * to < 0) part.push(p.map((v, k) => v + ((q[k] - v) * from) / (from - to)) as T);
  }
  return part;
}

export type Box = [x0: number, z0: number, x1: number, z1: number];
export function boxOf(shape: Shape): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, , z] of shape) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], z);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], z);
  }
  return box;
}
export const apart = (a: Box, b: Box) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3];

// Less than this is nothing: a sliver that rounding has left along an edge.
const NOTHING = 1e-4;
// A shape without the part of it inside `hole`, in convex pieces: the shape itself when
// they do not touch. The corners of the hole go round with x towards z.
export function without<T extends Corner>(shape: readonly T[], hole: Shape): (readonly T[])[] {
  let rest: readonly T[] = shape;
  const pieces: T[][] = [];
  for (let i = 0; i < hole.length; i++) {
    const a = hole[i], b = hole[(i + 1) % hole.length], outside = half(rest, a, b, -1);
    if (outside.length > 2 && area(outside) > NOTHING) pieces.push(outside);
    rest = half(rest, a, b, 1);
    if (rest.length < 3 || area(rest) <= NOTHING) return [shape];
  }
  return pieces;
}

// Which part of the line from `a` to `b` is inside a convex shape whose corners go round
// with x towards z: from 0 at `a` to 1 at `b`. Nothing for one that passes it by.
export function within(shape: Shape, a: Readonly<Corner>, b: Readonly<Corner>): [number, number] | undefined {
  let from = 0, to = 1;
  for (let i = 0; i < shape.length; i++) {
    const p = shape[i], q = shape[(i + 1) % shape.length];
    const start = inner(p, q, a[0], a[2]), end = inner(p, q, b[0], b[2]);
    if (start < 0 && end < 0) return undefined;
    if (start < 0) from = Math.max(from, start / (start - end));
    else if (end < 0) to = Math.min(to, start / (start - end));
  }
  return from < to ? [from, to] : undefined;
}
// What is left of some stretches of a line without one of them.
export function outside(stretches: readonly [number, number][], gap: readonly [number, number] | undefined) {
  if (!gap) return stretches;
  return stretches.flatMap(([from, to]): [number, number][] => {
    const parts: [number, number][] = [[from, Math.min(to, gap[0])], [Math.max(from, gap[1]), to]];
    return parts.filter(([a, b]) => b - a > 1e-9);
  });
}

// The height at a place of the plane through the first corners of a shape.
export function heightOn(shape: Shape, x: number, z: number) {
  const a = shape[0], b = shape[1], c = shape[2];
  const det = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
  if (!det) return a[1];
  const s = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / det;
  const t = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / det;
  return a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]);
}
