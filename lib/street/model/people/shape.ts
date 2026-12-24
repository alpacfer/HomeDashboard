// What people are put together from: tapered blocks, and pieces that everybody who
// wears the same thing shares.
//
// 64 people in 55 poses are three and a half thousand meshes. So a piece, the left arm of
// somebody tall in a wide sleeve halfway through a stride, is drawn once, in the
// numbers below instead of in colours. A mesh is a list of pieces, and its dyes
// say what those numbers are on this person: see `Mesh` in lib/street/render/mesh.ts.

import { Model, solid, type Mesh, type Point, type Texture } from '@/lib/street/render';
import { model } from '../shapes';

// The number of each colour of a person, in the order of their dyes.
export const SKIN = 0, HAIR = 1, HAT = 2, BAND = 3, TOP = 4, SLEEVE = 5, TRIM = 6, HAND = 7, BOTTOM = 8, SHIN = 9, SHOE = 10,
  GEAR = 11, POCKET = 12, SCARF = 13, UMBRELLA = 14, PANEL = 15;
export const DYES = 16;

// One end of a block: its middle, and half its size along the walk and across.
export type End = readonly [x: number, y: number, along: number, across: number, z?: number];
type Look = {
  texture?: Texture;
  // How light its sides are against those of the body.
  tone?: number;
  // Closed at the first end, or at both. What is open is hidden, or shows the
  // inside in the same colour.
  lids?: 0 | 1 | 2;
};

// The sides in the order they are drawn, lit as those of a box: away from the
// light, ahead, towards the light, behind.
const LIT = [0.68, 1, 1.03, 0.72];

// From the upper end to the lower one, each `along` in the direction of `u`.
function sides(m: Model, a: End, b: End, u: number, v: number, colour: number, { texture = solid, tone = 1, lids = 0 }: Look) {
  const ring = ([x, y, along, across, z = 0]: End): Point[] =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + p * u * along, y + p * v * along, z + q * across]);
  const top = ring(a), low = ring(b);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.face([top[i], top[j], low[j], low[i]], colour, texture, LIT[i] * tone);
  }
  if (lids) m.face(top, colour, texture, tone);
  if (lids === 2) m.face(low, colour, texture, 0.6 * tone);
}
// With level ends: a chest, a skirt, a hat.
export const block = (m: Model, a: End, b: End, colour: number, look: Look = {}) => sides(m, a, b, 1, 0, colour, { lids: 1, ...look });
// With ends square to its length: an arm, a leg, a stick.
export function tube(m: Model, a: End, b: End, colour: number, look: Look = {}) {
  const x = b[0] - a[0], y = b[1] - a[1], length = Math.hypot(x, y) || 1;
  sides(m, a, b, -y / length, x / length, colour, look);
}
// A rectangle facing ahead at x, or behind with `z` the other way round.
export const front = (m: Model, x: number, y: number, z: number, h: number, d: number, colour: number) =>
  m.face([[x, y + h, z], [x, y + h, z + d], [x, y, z + d], [x, y, z]], colour);

export const pieces = new Map<string, Mesh>();
export function piece(name: string, draw: (m: Model) => void) {
  let made = pieces.get(name);
  if (!made) pieces.set(name, (made = thrifty(model(draw))));
  return made;
}
// A corner of a block belongs to three of its faces. Without a texture it is the
// same corner for all of them.
function thrifty(mesh: Mesh) {
  const corners = new Map<string, Mesh[number]['points'][number]>();
  for (const face of mesh)
    if (face.texture === solid)
      face.points = face.points.map(([x, y, z]) => {
        // The sides of a box, turned round one by one, meet but for an atom.
        const at = Math.round(x * 1e6) + ' ' + Math.round(y * 1e6) + ' ' + Math.round(z * 1e6);
        if (!corners.has(at)) corners.set(at, [x, y, z, 0, 0]);
        return corners.get(at)!;
      });
  return mesh;
}
// Where a piece is moved to once it is drawn, each corner by itself.
export type Move = (p: Point) => void;
export function moved(m: Model, move: Move) {
  for (const face of m.mesh) for (const v of face.points) {
    const p: Point = [v[0], v[1], v[2]];
    move(p);
    [v[0], v[1], v[2]] = p;
  }
}
