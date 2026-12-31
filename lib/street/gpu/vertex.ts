// Faces as the graphics chip wants them: one list of corners, and one of the triangles between
// them. Every corner is the same bytes, thirty-two of them on whoever walks in the street and four more on
// what stands there:
//
//    0  x, y, z          three floats
//   12  u, v             two floats, in texels. Of a wire: which way it goes
//   20  red, green, blue one byte each, or the number of a dye, and what kind of colour it is
//   24  layer, shade, what it is, how high above the land: a byte each
//   28  where its fade is from here, and which one: four signed bytes
//   32  which way the face looks, east, up and south, and nothing at all for a wire: four signed bytes
//
// What is painted on the ground (./paint) has other things in some of these places, unless it is a sign or a word:
//
//   12  how far it is from its middle to its end, and to its side: two floats
//   28  the way to its end, and on which side of the middle this corner is: four signed bytes. The last is one
//       more if another mark goes on from its start, and two more if one does from its end
//   32  the way to its side, and which side: two instead of one if it runs to a point at its end
import { cutAway, solid, type Face, type Fade, type Vertex } from '@/lib/street/render';
import { stepOf } from './coplanar';
import { nearestLast, type Counts } from './far';
import { laid as laidAs, markOf, meetings } from './paint';
import type { Skins } from './skins';

export const WORN = 32, STRIDE = 36;
// The kinds of colour. What shines by itself knows no sun, no shade and no night.
export const LIT = 255, DYED = 128, PAINT = 0;
// In the byte that says what it is: the surface in the lowest three bits, then these, and in the
// highest three how many steps it lies behind another face: see ./coplanar.
export const WIRE = 8, WORDS = 16, BEHIND = 32;
// Shades go up to 1.4, and heights from the motorway to the ridge of a tower block.
export const SHADES = 128, LOW = -10, STEPS = 5;
// A fade is so many steps of its byte away for every metre.
const NEARBY = 6;

// How things come and go with distance: from so many metres to so many. There are about a
// hundred, and each has a number. Nought is what is always there.
export class Reaches {
  readonly list: [from: number, to: number][] = [[0, Infinity]];
  private readonly known = new Map<string, number>();

  // There is room for so many, in a byte. Beyond that the nearest of them will do.
  constructor(private readonly most = 126) {}

  of({ from, to }: Fade) {
    // As near as anybody could tell.
    const key = from.toFixed(1) + ' ' + to.toFixed(1);
    let n = this.known.get(key);
    if (n !== undefined) return n;
    if (this.list.length < this.most) n = this.list.push([from, to]) - 1;
    else {
      n = 1;
      const off = (i: number) => Math.abs(this.list[i][0] - from) + Math.abs(this.list[i][1] - to);
      for (let i = 2; i < this.list.length; i++) if (off(i) < off(n)) n = i;
    }
    this.known.set(key, n);
    return n;
  }
}

// What a list of faces is as numbers. The triangles come in runs, one behind the other: first those that are all
// there, then what is laid over them (./paint), which is the lanes, the paint on the ground and the letters, and then
// whatever has holes in it or comes and goes, which takes longer to draw.
export const WHOLE = 0, LANE = 1, MARK = 2, WORD = 3, CUT = 4, RUNS = [WHOLE, LANE, MARK, WORD, CUT] as const;
// `runs` is how many corners of triangles each of them has, and `whole` is that of the first.
export type Solid = { vertices: ArrayBuffer; indices: Uint32Array; runs: number[]; whole: number; corners: number };

const holed = ({ texture, fade }: Face) => !!fade || cutAway(texture);
// A wall ten metres wide has its texture a hundred times. Counted from nought the numbers stay small.
const wrapped = (values: number[]) => Math.floor(Math.min(...values) / 128) * 128;

// `land` is how high the ground is under a place, for what is built on it.
export function pack(faces: readonly Face[], skins: Skins, reaches: Reaches, dyes = 0, land: (x: number, z: number) => number = () => 0, stride = STRIDE): Solid {
  let corners = 0, triangles = 0;
  const kinds = new Uint8Array(faces.length);
  for (const [i, face] of faces.entries()) {
    const { points, texture } = face, holes = holed(face), as = stride === STRIDE ? laidAs(face, texture.pixels === solid.pixels, holes, land) : undefined, mark = !!as;
    kinds[i] = as ? { lane: LANE, mark: MARK, word: WORD }[as] : holes ? CUT : WHOLE;
    corners += points.length === 2 || mark ? 4 : points.length;
    triangles += points.length === 2 || mark ? 2 : points.length - 2;
  }
  const meets = meetings(faces, (i) => kinds[i] === MARK || kinds[i] === LANE);
  const vertices = new ArrayBuffer(corners * stride), floats = new Float32Array(vertices), bytes = new Uint8Array(vertices), signed = new Int8Array(vertices);
  const indices = new Uint32Array(triangles * 3);
  const runs: number[] = [];
  let at = 0, next = 0;
  for (const run of RUNS) {
    const from = next;
    for (const [n, face] of faces.entries()) {
      if (kinds[n] !== run) continue;
      const { colour, texture, shade, surface, fade } = face, mark = run === LANE || (run === MARK && texture.pixels === solid.pixels) ? markOf(face.points) : undefined, joined = mark && meets(face);
      const points = mark ? mark.corners.map(({ at: p }): Vertex => [...p, 0, 0]) : face.points, wire = points.length === 2;
      const layer = skins.of(texture), first = at;
      const u0 = layer && !wire ? wrapped(points.map((p) => p[3])) : 0, v0 = layer && !wire ? wrapped(points.map((p) => p[4])) : 0;
      const kind = colour > 0xffffff ? LIT : colour < dyes ? DYED : PAINT, what = surface | (wire ? WIRE : 0) | (texture.words ? WORDS : 0) | (stepOf(face) * BEHIND);
      const looks = wire || stride < STRIDE ? undefined : facing(points);
      for (let i = 0; i < (wire ? 4 : points.length); i++, at++) {
        // A wire is a ribbon that always faces the camera: two corners at either end, which are
        // moved apart once it is known where they are on the screen.
        const p = points[wire ? i >> 1 : i], b = at * stride, f = b / 4;
        floats[f] = p[0];
        floats[f + 1] = p[1];
        floats[f + 2] = p[2];
        if (wire) {
          const [q, r] = points, long = Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]) || 1, side = i & 1 ? 1 : -1;
          // The way it goes, as an angle and a slope, and which side of it this is.
          floats[f + 3] = Math.atan2(r[2] - q[2], r[0] - q[0]);
          floats[f + 4] = side * (2 + (r[1] - q[1]) / long);
        } else {
          floats[f + 3] = p[3] - u0;
          floats[f + 4] = p[4] - v0;
        }
        if (kind === DYED) bytes[b + 20] = colour;
        else {
          bytes[b + 20] = (colour >> 16) & 255;
          bytes[b + 21] = (colour >> 8) & 255;
          bytes[b + 22] = colour & 255;
        }
        bytes[b + 23] = kind;
        bytes[b + 24] = layer;
        bytes[b + 25] = Math.min(255, Math.round(shade * SHADES));
        bytes[b + 26] = what;
        bytes[b + 27] = Math.max(0, Math.min(255, Math.round((p[1] - land(p[0], p[2]) - LOW) * STEPS)));
        if (fade) {
          for (const [k, away] of [fade.x - p[0], fade.y - p[1], fade.z - p[2]].entries()) signed[b + 28 + k] = Math.max(-127, Math.min(127, Math.round(away * NEARBY)));
          signed[b + 31] = reaches.of(fade);
        }
        if (looks) signed.set(looks, b + 32);
        if (mark && joined) {
          const { along, across } = mark.corners[i], bytesOf = (way: readonly number[]) => way.map((k) => Math.round(k * 127));
          floats.set([mark.long, mark.wide], f + 3);
          signed.set([...bytesOf(mark.end), along * (1 + Number(joined[0]) + 2 * Number(joined[1]))], b + 28);
          signed.set([...bytesOf(mark.side), across * (mark.pointed ? 2 : 1)], b + 32);
        }
      }
      if (wire) for (const k of [0, 1, 2, 2, 1, 3]) indices[next++] = first + k;
      else for (let i = 2; i < points.length; i++) {
        indices[next++] = first;
        indices[next++] = first + i - 1;
        indices[next++] = first + i;
      }
    }
    runs.push(next - from);
  }
  return { vertices, indices, runs, whole: runs[WHOLE], corners };
}

// Which way a face looks, a hundred and twenty-seven long. Which of its two sides that is depends on the
// order of its points, and whoever draws it takes the one that the camera sees.
export function facing(points: Face['points']): [number, number, number] {
  let x = 0, y = 0, z = 0;
  // All round it, so that three points in one line do no harm.
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    x += (p[1] - q[1]) * (p[2] + q[2]);
    y += (p[2] - q[2]) * (p[0] + q[0]);
    z += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const long = Math.hypot(x, y, z);
  return long ? [Math.round((x / long) * 127), Math.round((y / long) * 127), Math.round((z / long) * 127)] : [0, 0, 0];
}

// The same cut into squares of the ground, so that what is behind the camera need not be sent
// through the chip: each with the box that is around it.
export type Box = [west: number, east: number, low: number, high: number, north: number, south: number];
export type Chunk = Solid & { box: Box; counts: Counts };
export function chunks(faces: readonly Face[], side: number, skins: Skins, reaches: Reaches, land?: (x: number, z: number) => number): Chunk[] {
  const cells = new Map<string, Face[]>();
  for (const face of faces) {
    let x = 0, z = 0;
    for (const p of face.points) {
      x += p[0] / face.points.length;
      z += p[2] / face.points.length;
    }
    const key = Math.floor(x / side) + ' ' + Math.floor(z / side), cell = cells.get(key);
    if (cell) cell.push(face);
    else cells.set(key, [face]);
  }
  return [...cells.values()].map((cell) => {
    const solid = pack(cell, skins, reaches, 0, land);
    return { ...solid, box: around(cell), counts: nearestLast(solid, reaches.list, STRIDE) };
  });
}
function around(faces: readonly Face[]): Box {
  const box: Box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const { points } of faces) for (const p of points) for (let k = 0; k < 3; k++) {
    if (p[k] < box[2 * k]) box[2 * k] = p[k];
    if (p[k] > box[2 * k + 1]) box[2 * k + 1] = p[k];
  }
  return box;
}
