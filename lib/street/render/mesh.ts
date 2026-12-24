// What everything on the street is made of: faces with a texture, and the
// `Model` that builds them. A mesh is a plain list of faces, so the maps, the
// collisions and the tests read it without the renderer.
import { FOLIAGE, ROOF } from '@/lib/street/weather';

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
// they are.
export type Mesh = Face[] & { lights?: Point[]; distant?: Mesh; beams?: number };
export const solid: Texture = { pixels: new Uint8Array(128 * 128).fill(16), size: 1 };

export function texture(size: number, sample: (x: number, y: number) => number, surface = 0): Texture {
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = sample(i % 128, i >> 7);
  return { pixels, size, surface };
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
    );
  }

  light(x: number, y: number, z: number) {
    (this.mesh.lights ??= []).push([this.x + this.c * x - this.s * z, this.y + y, this.z + this.s * x + this.c * z]);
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
    this.mesh.push({ points: vertices, colour, texture: tex, shade, surface });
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
    this.wall(x, y, z + d, w, h, colour, tex);
    this.at(x + w, y, z, Math.PI).wall(0, 0, 0, w, h, colour, tex);
    this.at(x + w, y, z + d, -Math.PI / 2).wall(0, 0, 0, d, h, colour, tex);
    this.at(x, y, z, Math.PI / 2).wall(0, 0, 0, d, h, colour, tex);
    // Closed sides, open underside. Only cull sides seen from above.
    if (w > 0 && h > 0 && d > 0)
      for (let i = this.mesh.length - 4; i < this.mesh.length; i++) this.mesh[i].outward = true;
  }
}

// The height of the road or pavement under a point.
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
