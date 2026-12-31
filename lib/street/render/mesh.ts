// What everything on the street is made of: faces with a texture, and the
// `Model` that builds them. A mesh is a plain list of faces, so the maps, the
// collisions and the tests read it without the renderer.
import type { Fade } from './fades';
import type { Axles } from './tilt';
import { FOLIAGE, ROOF } from '@/lib/street/weather';
import { creases, type Land } from '@/lib/street/land';

export type Point = [number, number, number];
// x, y, z, and where on the texture.
export type Vertex = [number, number, number, number, number];
export type Texture = {
  pixels: Uint8Array;
  size: number;
  surface?: number;
  coarse?: Uint8Array;
  // Weathers like its surface, but is not the ground that actors stand on.
  overlay?: boolean;
  // The same words again and again, each with less to read than the one before
  // it. The first that has a pixel for all its rows and columns is drawn, or else
  // the last. `pixels` is the first of them.
  words?: readonly Lettering[];
};
export type Lettering = { rows: number; columns: number; pixels: Uint8Array };
// `fade`: it is only there for a camera at some distance, see ./fades.
export type Face = { fade?: Fade; outward?: boolean; skin?: Skin; points: Vertex[]; texture: Texture; colour: number; shade: number; surface: number };
// What the faces of a body have that is closed all round but for its underside: which way
// round their corners go when one looks at them from outside, 1 or -1, and how high one has
// to be never to see any of them from behind. Only for actors: see ./shut.
export type Skin = { out: 1 | -1; floor: number };
// `beams`, on a vehicle with its headlights on, is how far ahead of its middle
// they are. A mesh with `land` is built on it: a height is then one above the
// ground there. On an actor with `dyes`, a face whose colour is less than how many
// there are wears the dye of that number: people share the faces of their clothes,
// each in colours of their own. `worn` says which colour that is.
// `beyond` is the rest of the world that this is the middle of, and `close` what is only
// there for a camera that is near it, both here and beyond.
// `indoors` is what the camera is inside of: it has lamps of its own, and no sun, shade or
// street lamp makes a difference to it.
// `distant` is the same thing in a simpler form, drawn from `until` metres on, and may have
// one that is simpler still: see `levels` in lib/street/model/shapes.ts.
export type Mesh = Face[] & {
  lights?: Point[]; distant?: Mesh; until?: number; beams?: number; land?: Land; dyes?: readonly number[]; beyond?: Beyond; close?: readonly Layer[]; indoors?: boolean;
};
// Something in square parts of `side` metres that are built when a camera comes near and
// forgotten when it has gone: see ./parts. Part (i, j) starts at i * side, j * side. What
// stands near its border reaches over it, by up to `over` metres.
export type Layer = {
  readonly side: number;
  readonly over: number;
  // From how many metres away anybody would miss it. It throws no shadow and gives no light
  // or shelter then, because how near the camera is must not change those. Without a reach
  // it is there as far as the haze lets one see, and does all three.
  readonly reach?: number;
  // Whether it has the legs and posts of what is there from any distance. A small picture can do
  // without them, and in a sharp one a table without legs hangs in the air.
  readonly bears?: boolean;
  // Whether there is such a part.
  holds(i: number, j: number): boolean;
  // Builds it, a little at each step, and says how many faces there are by then: the last
  // one has the mesh, with its own `lights`.
  build(i: number, j: number): Iterator<number, Mesh>;
};
// What lies past the edge of a mesh. It only has what is west of `edge`.
export type Beyond = Layer & {
  readonly edge: number;
  // How high one stands there, above the land. Needs no part to be built.
  floor: Ground;
};
export const worn = ({ dyes }: Mesh, colour: number) => (dyes && colour < dyes.length ? dyes[colour] : colour);
export const solid: Texture = { pixels: new Uint8Array(128 * 128).fill(16), size: 1 };

// Whether parts of a texture are cut away, so that one sees through it.
const holes = new WeakMap<Uint8Array, boolean>();
export function cutAway({ pixels }: Texture) {
  let cut = holes.get(pixels);
  if (cut === undefined) holes.set(pixels, (cut = pixels.includes(0)));
  return cut;
}

export function texture(size: number, sample: (x: number, y: number) => number, surface = 0): Texture {
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = sample(i % 128, i >> 7);
  return { pixels, size, surface };
}

// The part of a face on one side of a line: across x, across z, or where x - z is `at`.
// The corners keep their order, so a wall still starts with its two upper ones.
type Axis = 'x' | 'z' | 'x-z';
const reach = (p: Vertex, axis: Axis) => (axis === 'x' ? p[0] : axis === 'z' ? p[2] : p[0] - p[2]);
function cut(points: Vertex[], axis: Axis, at: number, side: 1 | -1) {
  const part: Vertex[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length], from = (reach(a, axis) - at) * side, to = (reach(b, axis) - at) * side;
    // One that lies on the line belongs to both parts, each with a corner of its own: the
    // height of the land is added to it later.
    if (from >= 0) part.push(from ? a : [...a]);
    if (from * to < 0) part.push(a.map((v, k) => v + ((b[k] - v) * from) / (from - to)) as Vertex);
  }
  return part;
}
// The land bends along some lines. A face across one of them is two faces, or its middle
// would hang in the air or sink into the ground. By how much it has to reach over one:
// round the square the ground bends little, and further west a kerb would show it.
const OVER = 0.5, WEST_OVER = 0.04;
function folded(points: Vertex[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, , z] of points) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const { across, down, slant, west } = creases(x0, x1, z0, z1), over = west ? WEST_OVER : OVER;
  let parts = [points];
  for (const [axis, lines] of [['x', across], ['z', down], ['x-z', slant]] as const) for (const at of lines)
    parts = parts.flatMap((part) => {
      let low = Infinity, high = -Infinity;
      for (const p of part) {
        const v = reach(p, axis);
        if (v < low) low = v;
        if (v > high) high = v;
      }
      return low < at - over && high > at + over ? [cut(part, axis, at, -1), cut(part, axis, at, 1)] : [part];
    });
  return parts;
}

// Local x runs along a frontage. Local +z faces out onto the street.
export class Model {
  constructor(
    readonly mesh: Mesh,
    readonly x = 0,
    readonly y = 0,
    readonly z = 0,
    readonly c = 1,
    readonly s = 0,
    // Where a house stands its floors are level: the height they count from.
    readonly base?: number,
  ) {}

  at(x: number, y: number, z: number, angle = 0) {
    const a = Math.cos(angle),
      b = Math.sin(angle);
    return new Model(
      this.mesh,
      this.x + this.c * x - this.s * z,
      this.y + y,
      this.z + this.s * x + this.c * z,
      this.c * a - this.s * b,
      this.s * a + this.c * b,
      this.base,
    );
  }

  // From here on heights count from one level: the ground at this place, unless
  // another is given.
  level(base = this.mesh.land?.(this.x, this.z)) {
    return new Model(this.mesh, this.x, this.y, this.z, this.c, this.s, base);
  }

  // And from here on from the ground again: what stands in front of a house stands in its garden.
  grounded() {
    return new Model(this.mesh, this.x, this.y, this.z, this.c, this.s);
  }

  // The ground under a place in the world.
  private under(x: number, z: number) {
    return this.base ?? this.mesh.land?.(x, z) ?? 0;
  }

  light(x: number, y: number, z: number) {
    const u = this.x + this.c * x - this.s * z, v = this.z + this.s * x + this.c * z;
    (this.mesh.lights ??= []).push([u, this.y + y + this.under(u, v), v]);
  }

  face(points: Point[], colour: number, tex = solid, shade = 1, fit = false) {
    const [a, b, , d] = points;
    const length = (p: Point) => (fit ? 128 : (Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) * 128) / tex.size);
    const w = length(b),
      h = length(d ?? points[2]);
    const vertices = points.map(([x, y, z], i): Vertex => [
      this.x + this.c * x - this.s * z,
      this.y + y,
      this.z + this.s * x + this.c * z,
      i === 1 || i === 2 ? w : 0,
      i >= 2 ? h : 0,
    ]);
    // Only horizontal surfaces and roof slopes receive precipitation.
    // Paint, signs and building walls retain their own materials.
    const flat = points.every((p) => p[1] === a[1]);
    const surface =
      tex.surface === ROOF || (!flat && tex.surface === FOLIAGE)
        ? tex.surface
        : flat && a[1] + this.y > 0.5
          ? ROOF
          : flat && tex.surface !== FOLIAGE
            ? (tex.surface ?? 0)
            : 0;
    const { land } = this.mesh;
    for (const part of land && this.base === undefined ? folded(vertices) : [vertices]) {
      if (land) for (const p of part) p[1] += this.under(p[0], p[2]);
      this.mesh.push({ points: part, colour, texture: tex, shade, surface });
    }
  }

  // Narrow rods can project to less than a pixel. Send their centre
  // lines through the same depth buffer as the surrounding solid faces.
  wire(a: Point, b: Point, colour: number) {
    const points = [a, b].map(([x, y, z]): Vertex => [
      this.x + this.c * x - this.s * z,
      this.y + y,
      this.z + this.s * x + this.c * z,
      0,
      0,
    ]);
    for (const p of points) p[1] += this.under(p[0], p[2]);
    this.mesh.push({ points, colour, texture: solid, shade: 1, surface: 0 });
  }

  floor(x: number, y: number, z: number, w: number, d: number, colour: number, tex = solid) {
    this.face(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y, z + d],
        [x, y, z + d],
      ],
      colour,
      tex,
    );
  }

  wall(x: number, y: number, z: number, w: number, h: number, colour: number, tex = solid, fit = false) {
    this.face(
      [
        [x, y + h, z],
        [x + w, y + h, z],
        [x + w, y, z],
        [x, y, z],
      ],
      colour,
      tex,
      0.83 + 0.2 * this.c - 0.17 * this.s,
      fit,
    );
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, tex = solid) {
    this.floor(x, y + h, z, w, d, colour, tex);
    const sides = this.mesh.length;
    this.wall(x, y, z + d, w, h, colour, tex);
    this.at(x + w, y, z, Math.PI).wall(0, 0, 0, w, h, colour, tex);
    this.at(x + w, y, z + d, -Math.PI / 2).wall(0, 0, 0, d, h, colour, tex);
    this.at(x, y, z, Math.PI / 2).wall(0, 0, 0, d, h, colour, tex);
    // Closed sides, open underside. Only cull sides seen from above.
    if (w > 0 && h > 0 && d > 0)
      for (let i = sides; i < this.mesh.length; i++) this.mesh[i].outward = true;
  }
}

// The height of the road or pavement under a point, above the land.
export type Ground = (x: number, z: number) => number;
// One mesh standing somewhere. `assemble` gives its parts instead, once the
// ground under it is known.
export type Instance = {
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  angle: number;
  pitch?: number;
  roll?: number;
  spin?: number;
  pivot?: number;
  bulb?: number;
  broken?: boolean;
  // Of a vehicle, which lies as the road does, and the vehicle that something is a part of
  // and lies with: see ./tilt.
  axles?: Axles;
  aboard?: Instance;
  // `near` is near enough to see how it moves, and `far` so far that one mesh will do.
  assemble?: (ground: Ground, near: boolean, far: boolean) => Instance[];
};
