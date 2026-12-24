// What everything on the street is made of: faces with a texture, and the
// `Model` that builds them. A mesh is a plain list of faces, so the maps, the
// collisions and the tests read it without the renderer.
import { FOLIAGE, ROOF } from '@/lib/street/weather';
import { CREASE, TOP, type Land } from '@/lib/street/land';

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
export type Face = { outward?: boolean; points: Vertex[]; texture: Texture; colour: number; shade: number; surface: number };
// `beams`, on a vehicle with its headlights on, is how far ahead of its middle
// they are. A mesh with `land` is built on it: a height is then one above the
// ground there. On an actor with `dyes`, a face whose colour is less than how many
// there are wears the dye of that number: people share the faces of their clothes,
// each in colours of their own. `worn` says which colour that is.
export type Mesh = Face[] & { lights?: Point[]; distant?: Mesh; beams?: number; land?: Land; dyes?: readonly number[] };
export const worn = ({ dyes }: Mesh, colour: number) => (dyes && colour < dyes.length ? dyes[colour] : colour);
export const solid: Texture = { pixels: new Uint8Array(128 * 128).fill(16), size: 1 };

export function texture(size: number, sample: (x: number, y: number) => number, surface = 0): Texture {
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = sample(i % 128, i >> 7);
  return { pixels, size, surface };
}

// The part of a face on one side of a line, across `axis`. The corners keep
// their order, so a wall still starts with its two upper ones.
function cut(points: Vertex[], axis: 0 | 2, at: number, side: 1 | -1) {
  const part: Vertex[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length], from = (a[axis] - at) * side, to = (b[axis] - at) * side;
    if (from >= 0) part.push(a);
    if (from * to < 0) part.push(a.map((v, k) => v + ((b[k] - v) * from) / (from - to)) as Vertex);
  }
  return part;
}
// The land bends along two lines. A face across one of them is two faces, or
// its middle would hang in the air or sink into the ground.
function folded(points: Vertex[]) {
  let parts = [points];
  for (const [axis, at] of [[0, CREASE], [2, TOP]] as const)
    parts = parts.flatMap((part) => {
      const values = part.map((p) => p[axis]), low = Math.min(...values), high = Math.max(...values);
      return low < at - 0.5 && high > at + 0.5 ? [cut(part, axis, at, -1), cut(part, axis, at, 1)] : [part];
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
  assemble?: (ground: Ground, near: boolean) => Instance[];
};
