// Small software rasterizer. Camera-space clipping precedes projection.
// Inverse depth, u/depth and v/depth are linear across each screen triangle.
import { createFrame, type Frame } from './pixel';
import {
  atmosphere,
  Exposed,
  lampReflections,
  GroundWeather,
  MAP_SIZE,
  SHELTER_SCALE,
  paintSurfaces,
  precipitation,
  SurfaceMaps,
  FOLIAGE,
  ROOF,
  ROAD,
  PAVEMENT,
  type Air,
  type WeatherBuffer,
} from './street-weather';
import { streetColour } from './tv-art';
import type { ForecastView, Light } from './tv-script';

export const WIDTH = 640,
  HEIGHT = 360;
const FOCAL = 386,
  NEAR = 0.65;
export type Point = [number, number, number];
type Vertex = [number, number, number, number, number];
export type Texture = {
  pixels: Uint8Array;
  size: number;
  surface?: number;
  coarse?: Uint8Array;
  // Weathers like its surface, but is not the ground that actors stand on.
  overlay?: boolean;
};
type Face = { outward?: boolean; points: Vertex[]; texture: Texture; colour: number; shade: number; surface: number };
export type Mesh = Face[] & { lights?: Point[]; distant?: Mesh };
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

// Eight seconds between camera marks. Interpolate the viewing angles rather
// than the target. Passing a nearby target otherwise whips the view around.
// [eye x, eye z, height, look x, look z, look height]
const marks = [
  [9, 1, 5.5, -14, -23, 3.8],
  [1, -17.3, 3.6, -12.7, -23.6, 2.67],
  [3, -32, 3.9, -9, -39, 3.48],
  [9, -45, 6, -10, -46, 3.9],
  [20, -60, 14, -16, -41, 2.8],
  [13, -79, 19, -19, -41, 2.4],
  [-1, -89, 17, -22, -48, 2],
  [-24, -77, 9, -24, -56, 4.4],
  [-46, -87, 17, -22, -45, 2],
  [-57, -75, 25, -20, -40, 1],
  [-61, -52, 57, -29, -38, 3],
  [-59, -43, 38, -11, -51, 0],
  [-42, -52, 32, 14, -81, 0],
  [-13, -62, 21, 30, -80, 0],
  [18, -63, 24, 52, -34, 0],
  [39, -27, 18, 72, 5, 0],
  [55, 13, 3.8, 76, 5, 1.9],
  [77, 41, 6.6, 100, 75, 1.8],
  [98, 67, 4.1, 79, 87, 1.7],
  [76, 90, 19, 32, 65, 1],
  [24, 38, 51, -9, 6, 0],
  [-10, -5, 6.4, -32, 5.3, 4.7],
  [-15, -5, 7.5, -32, -24, 3.8],
  [-8, 2, 5, -18, -20, 3.8],
].map(([x, z, height, tx, tz, ty]) => [
  x,
  z,
  height,
  Math.atan2(x - tx, z - tz),
  Math.atan2(height - ty, Math.hypot(x - tx, z - tz)),
]);
const shortTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export function orbit(seconds: number) {
  const at = seconds / 8;
  const i = Math.floor(at),
    t = at - i;
  const sample = (axis: number) => {
    const value = (j: number) => marks[(i + j + marks.length) % marks.length][axis];
    const b = value(0);
    // Unwrap yaw locally across the -π/π boundary, including the loop seam.
    const offset = (j: number) => (axis === 3 ? shortTurn(value(j) - value(j - 1)) : value(j) - value(j - 1));
    const a = b - offset(0),
      c = b + offset(1),
      d = c + offset(2);
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
  const x = sample(0),
    z = sample(1),
    height = sample(2);
  const angle = sample(3);
  return { x, z, height, c: Math.cos(angle), s: Math.sin(angle), angle, pitch: sample(4) };
}

type Camera = ReturnType<typeof orbit>;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// 32 texture values and 32 fog steps per material. 0 is a cutout, 16 is
// neutral. Colours above 24 bits are self-lit (signals, lamps, lit windows).
function ramp(colour: number, sky: Air) {
  const result = new Uint32Array(1024);
  const lit = colour > 0xffffff;
  const tint = lit ? [1, 1, 1] : sky.tint;
  const fog = sky.horizon;
  const r = ((colour >> 16) & 255) * tint[0];
  const g = ((colour >> 8) & 255) * tint[1];
  const b = (colour & 255) * tint[2];
  for (let i = 0; i < 1024; i++) {
    const level = (i & 31) / 16,
      haze = (i >> 5) / 31;
    result[i] = streetColour(mix(r * level, fog[0], haze), mix(g * level, fog[1], haze), mix(b * level, fog[2], haze));
  }
  return result;
}

function clip(vertices: Vertex[]) {
  const out: Vertex[] = [];
  let a = vertices[vertices.length - 1];
  for (const b of vertices) {
    if (a[2] < NEAR !== b[2] < NEAR) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      out.push([mix(a[0], b[0], t), mix(a[1], b[1], t), NEAR, mix(a[3], b[3], t), mix(a[4], b[4], t)]);
    }
    if (b[2] >= NEAR) out.push(b);
    a = b;
  }
  return out;
}

export type Ground = (x: number, z: number) => number;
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

// Index the actual driveable quads once. Street markings are paint, an
// overlay lies on the road that counts, and the motorway has its own level
// below both bridges.
export function roadSurface(mesh: Mesh): Ground {
  const tiles = new Map<number, Face[]>();
  for (const face of mesh) {
    const { surface, points, texture } = face;
    if (
      (surface !== ROAD && surface !== PAVEMENT) ||
      texture.overlay ||
      points.length !== 4 ||
      points[0][1] < 0.05 ||
      points[0][1] > 0.25 ||
      !points.every((p) => p[1] === points[0][1])
    )
      continue;
    const xs = points.map((p) => Math.floor(p[0] / 12)),
      zs = points.map((p) => Math.floor(p[2] / 12));
    for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
      for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
        const key = i * 128 + j;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key)!.push(face);
      }
  }
  return (x, z) => {
    let height = 0.08;
    for (const { points } of tiles.get(Math.floor(x / 12) * 128 + Math.floor(z / 12)) ?? []) {
      if (points[0][1] <= height) continue;
      let signs = 0;
      for (let i = 0; i < 4; i++) {
        const a = points[i],
          b = points[(i + 1) % 4];
        const cross = (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
        signs |= cross > 0 ? 1 : cross < 0 ? 2 : 0;
      }
      if (signs !== 3) height = points[0][1];
    }
    return height;
  };
}

// Bake the highest surface on each sun ray once per block. A low sun from
// the west casts the balcony rails on the pavement and the bridges on traffic.
const MAP = MAP_SIZE,
  SCALE = 5;
function heightMap(mesh: Mesh, vertical = false) {
  const scale = vertical ? SHELTER_SCALE : SCALE;
  const map = new Float32Array(MAP * MAP).fill(-10);
  const projected: Vertex[] = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
  const cutouts = new Map<Uint8Array, boolean>();
  for (const { points, texture } of mesh) {
    if (points.length < 3 || points.every((p) => p[1] < (vertical ? 0.1 : 0.3))) continue;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], q = projected[i];
      q[0] = (vertical ? p[0] : p[0] + p[1] * 1.25) * scale + 512;
      q[1] = (vertical ? p[2] : p[2] + p[1] * 0.43) * scale + 512;
      q[2] = p[1];
      q[3] = p[3];
      q[4] = p[4];
    }
    const { pixels } = texture;
    let cutout = cutouts.get(pixels);
    if (cutout === undefined) cutouts.set(pixels, (cutout = pixels.includes(0)));
    for (let i = 2; i < points.length; i++)
      raise(map, projected[0], projected[i - 1], projected[i], cutout ? pixels : undefined);
  }
  return map;
}

function sameShape(a: Mesh | undefined, b: Mesh) {
  return a?.length === b.length && a.every(({ points, texture }, i) => {
    const other = b[i];
    return texture.pixels === other.texture.pixels && points.length === other.points.length &&
      points.every((p, j) => p.every((n, axis) => n === other.points[j][axis]));
  });
}

// Raise the map to one triangle, wherever its texture is not cut away.
function raise(map: Float32Array, a: Vertex, b: Vertex, c: Vertex, holes?: Uint8Array) {
  const bx = b[0] - a[0],
    bz = b[1] - a[1],
    cx = c[0] - a[0],
    cz = c[1] - a[1],
    det = bx * cz - bz * cx;
  if (Math.abs(det) < 0.01) return;
  // Most of these are long slivers across the map. Follow the edges down and
  // look only between them, with a cell to spare for roundoff.
  let low = a, middle = b, high = c;
  if (middle[1] < low[1]) [low, middle] = [middle, low];
  if (high[1] < low[1]) [low, high] = [high, low];
  if (high[1] < middle[1]) [middle, high] = [high, middle];
  const z0 = Math.max(0, Math.ceil(low[1] - 0.500001)),
    z1 = Math.min(MAP - 1, Math.floor(high[1] - 0.499999));
  const level = a[2] === b[2] && a[2] === c[2];
  for (let z = z0; z <= z1; z++) {
    const centre = z + 0.5, at = Math.min(high[1], Math.max(low[1], centre));
    const from = at < middle[1] ? low : middle, to = at < middle[1] ? middle : high;
    const p = low[0] + (high[0] - low[0]) * ((at - low[1]) / (high[1] - low[1]));
    const q = to[1] > from[1] ? from[0] + (to[0] - from[0]) * ((at - from[1]) / (to[1] - from[1])) : from[0];
    const left = Math.min(p, q), right = Math.max(p, q);
    const x0 = Math.max(0, Math.floor(left) - 1), x1 = Math.min(MAP, right + 1);
    // Well inside a level triangle there is nothing left to work out.
    const filled = level && !holes && centre > low[1] + 1e-6 && centre < high[1] - 1e-6;
    const dz = centre - a[1],
      sz = dz * cx,
      tz = dz * bx;
    for (let x = x0, j = z * MAP + x0; x < x1; x++, j++) {
      if (level) {
        if (a[2] <= map[j]) continue;
        if (filled && x > left + 1 && x < right - 2) {
          map[j] = a[2];
          continue;
        }
      }
      const dx = x + 0.5 - a[0];
      const s = (dx * cz - sz) / det,
        t = (tz - dx * bz) / det;
      if (s < 0 || t < 0 || s + t > 1) continue;
      const height = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]);
      if (height <= map[j]) continue;
      if (holes) {
        const u = a[3] + s * (b[3] - a[3]) + t * (c[3] - a[3]);
        const v = a[4] + s * (b[4] - a[4]) + t * (c[4] - a[4]);
        if (!holes[(u & 127) + ((v & 127) << 7)]) continue;
      }
      map[j] = height;
    }
  }
}

// Bake clouds once per forecast and project a strip of the panorama
// each frame. Overlapping cloud layers otherwise cost more than the street.
const SKY_WIDTH = 2048,
  SKY_HEIGHT = 174,
  bearings = SKY_WIDTH / (Math.PI * 2);
function skyStrip({ horizon, top, cloud }: Air) {
  const sky = new Uint32Array(SKY_WIDTH * SKY_HEIGHT);
  for (let y = 0; y < SKY_HEIGHT; y++) {
    const a = clamp(y / 157);
    sky.fill(
      streetColour(mix(horizon[0], top[0], a), mix(horizon[1], top[1], a), mix(horizon[2], top[2], a)),
      y * SKY_WIDTH,
      (y + 1) * SKY_WIDTH,
    );
  }
  for (let i = 0; i < 44 + cloud * 225; i += 5) {
    const x = Math.round(i * 2.4 * bearings),
      y = 14 + ((i * 83) % 140);
    const grey = cloud > 0.7 && i % 2 === 0 ? 55 : 0;
    for (let j = 0; j < 13; j++) {
      const radius = 7 + ((j * i + 37 * j) % 21) + cloud * 17,
        h = 2 + Math.floor(radius / 6) + cloud * 4;
      const px = x - j * 10,
        py = y - Math.round(4 * Math.sin(j * 1.32 + i) + Math.sin(j * 2.7));
      for (let row = Math.max(1, Math.ceil(py - h)); row <= Math.min(SKY_HEIGHT - 1, py + h); row++) {
        const w = Math.floor(radius * Math.sqrt(1 - ((row - py) / h) ** 2));
        const opacity = (1 - Math.abs(row - py) / h) * 0.19 + 0.078;
        for (let col = px - w; col <= px + w; col++) {
          const idx = row * SKY_WIDTH + (col & (SKY_WIDTH - 1)),
            p = sky[idx];
          sky[idx] = streetColour(
            mix(p & 255, horizon[0] + 22 - grey, opacity),
            mix((p >> 8) & 255, horizon[1] + 23 - grey, opacity),
            mix((p >> 16) & 255, horizon[2] + 32 - grey, opacity),
          );
        }
      }
    }
  }
  return sky;
}

// Neighbouring faces usually belong to the same building or prop. Bound
// consecutive runs so entirely invisible groups can skip vertex transforms
// without reordering coplanar details or changing the collision mesh.
const GROUP = 16;
const halfX = WIDTH / (2 * FOCAL), halfY = HEIGHT / (2 * FOCAL);
const planeX = Math.hypot(1, halfX), planeY = Math.hypot(1, halfY);

// Rigid parts rotate about their local origin. Cache a conservative radius
// per shared mesh, never per actor or frame.
const radii = new WeakMap<Mesh, number>();
function radiusOf(mesh: Mesh) {
  const cached = radii.get(mesh);
  if (cached !== undefined) return cached;
  let squared = 0;
  for (const face of mesh)
    for (const p of face.points) squared = Math.max(squared, p[0] ** 2 + p[1] ** 2 + p[2] ** 2);
  const radius = Math.sqrt(squared) + 1e-6;
  radii.set(mesh, radius);
  return radius;
}

// The faces of an actor share most of their corners, and most cover no pixel
// at all. Keep each distinct corner once, in one flat array, so that a face can
// be turned down on two small integers per corner. The first eight are the
// corners of the bounding box. Texture coordinates stay with the face.
type Pack = { places: Float64Array; corners: Uint16Array; starts: Uint16Array };
const packs = new WeakMap<Mesh, Pack>();
function packOf(mesh: Mesh) {
  const cached = packs.get(mesh);
  if (cached) return cached;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const face of mesh)
    for (const p of face.points)
      for (let axis = 0; axis < 3; axis++) {
        low[axis] = Math.min(low[axis], p[axis]);
        high[axis] = Math.max(high[axis], p[axis]);
      }
  const places: number[] = [], corners: number[] = [], starts = [0];
  for (let i = 0; i < 8; i++)
    for (let axis = 0; axis < 3; axis++) places.push((i >> axis) & 1 ? high[axis] : low[axis]);
  for (const face of mesh) {
    for (const [x, y, z] of face.points) {
      // Shared corners belong to the same box or limb, never far back.
      let at = places.length - 3;
      const oldest = Math.max(24, places.length - 48);
      while (at >= oldest && (places[at] !== x || places[at + 1] !== y || places[at + 2] !== z)) at -= 3;
      if (at < oldest) at = places.push(x, y, z) - 3;
      corners.push(at / 3);
    }
    starts.push(corners.length);
  }
  const pack = { places: Float64Array.from(places), corners: Uint16Array.from(corners), starts: Uint16Array.from(starts) };
  packs.set(mesh, pack);
  return pack;
}

function blockBounds(mesh: Mesh) {
  const bounds = [];
  for (let start = 0; start < mesh.length; start += GROUP) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity;
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = start; i < Math.min(start + GROUP, mesh.length); i++) {
      for (const p of mesh[i].points) {
        x0 = Math.min(x0, p[0]);
        y0 = Math.min(y0, p[1]);
        z0 = Math.min(z0, p[2]);
        x1 = Math.max(x1, p[0]);
        y1 = Math.max(y1, p[1]);
        z1 = Math.max(z1, p[2]);
      }
    }
    bounds.push({
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2,
      radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1e-6,
    });
  }
  return bounds;
}

// Corners of the actor being drawn: on the screen with inverse depth, or in
// camera space with depth when it is close enough to be clipped. Then the first
// pixel centre at or after each, across and down.
const cornerRoom = (count: number) => ({
  across: new Float64Array(count),
  down: new Float64Array(count),
  nearness: new Float64Array(count),
  columns: new Uint16Array(count),
  rows: new Uint16Array(count),
});
let placed = cornerRoom(1024);
// Distant wheel silhouettes use a single convex octagon.
const scratch: Vertex[] = Array.from({ length: 8 }, () => [0, 0, 0, 0, 0]);
// Marks the pixels of an actor among the surface IDs of the block, none of
// which collect rain or snow.
const ACTOR = 255;
const POOLS = 1024, POOL_SCALE = 2;
type Glow = { u: number; v: number; d: number; at: number; limit: number; radius: number; shown: boolean };

export class StreetView {
  // The camera holds still for a whole shot, so everything but the actors and
  // the falling rain or snow is the same picture from one frame to the next.
  // Keep it in layers, each until something it is made of changes:
  //   bare       the block alone, with its depth and surface IDs
  //   lit        bare, with the sky behind it and the sun or the lamps on it
  //   weathered  lit, with wet asphalt, puddles and snow
  // A frame starts as a copy of lit or weathered. Actors go on top, and only
  // the pixels they cover are lit again.
  private previous?: Camera;
  private readonly bare: Uint32Array;
  private readonly bareDepth: Float32Array;
  private readonly bareMaterials: Uint8Array;
  private readonly lit: Uint32Array;
  private weathered?: Uint32Array;
  private exposed?: Exposed;
  private coat = '';
  private origin = 0;
  // The farthest thing in every 8 x 8 pixels of the block. An actor whose
  // nearest point is behind all of its tiles cannot show.
  private readonly tiles: Float32Array;
  private readonly tilesAcross: number;
  private bounds: ReturnType<typeof blockBounds> = [];
  private strip?: Uint32Array;
  readonly frame: Frame = createFrame(WIDTH, HEIGHT);
  private pixels = new Uint32Array(this.frame.data.buffer);
  // Off, a 320 x 180 world is left as drawn, packed at the start of the buffer.
  doubled = true;
  private readonly depth: Float32Array;
  private readonly materials: Uint8Array;
  private readonly width: number;
  private readonly height: number;
  private readonly focal: number;
  private readonly skyColumn: Int16Array;
  private readonly sideRay: Float64Array;
  private ramps = new Map<number, Uint32Array>();
  private light: Light = 'day';
  private block?: Mesh;
  private ground: Ground = () => 0;
  private hazeStart = 0;
  private air = atmosphere('partly', 'day');
  private weather = new GroundWeather();
  private maps?: SurfaceMaps;
  private shelter = new Float32Array(0);
  private shadows = new Float32Array(0);

  constructor(private readonly zoom: 1 | 2 = 1) {
    this.width = WIDTH / zoom;
    this.height = HEIGHT / zoom;
    this.focal = FOCAL / zoom;
    this.depth = new Float32Array(this.width * this.height);
    this.materials = new Uint8Array(this.depth.length);
    this.bare = new Uint32Array(this.depth.length);
    this.bareDepth = new Float32Array(this.depth.length);
    this.bareMaterials = new Uint8Array(this.depth.length);
    this.lit = new Uint32Array(this.depth.length);
    this.tilesAcross = Math.ceil(this.width / 8);
    this.tiles = new Float32Array(this.tilesAcross * Math.ceil(this.height / 8));
    this.skyColumn = Int16Array.from({ length: this.width }, (_, i) =>
      Math.round(bearings * Math.atan((i - this.width / 2) / this.focal)),
    );
    this.sideRay = Float64Array.from({ length: this.width }, (_, i) => (i + 0.5 - this.width / 2) / this.focal);
  }

  // The world occupies the first quarter of the output buffer. Expand
  // backwards so unread rows survive. The HUD is drawn afterwards at 1:1.
  private doublePixels() {
    const p = this.pixels;
    for (let y = this.height - 1; y >= 0; y--) {
      const source = y * this.width, target = y * 2 * WIDTH;
      for (let x = this.width - 1; x >= 0; x--) {
        const colour = p[source + x];
        p[target + 2 * x] = colour;
        p[target + 2 * x + 1] = colour;
      }
      p.copyWithin(target + WIDTH, target, target + WIDTH);
    }
  }

  draw(
    camera: Camera,
    light: Light,
    mesh: Mesh,
    actors: Instance[] = [],
    forecast: ForecastView | null = null,
    seconds = 0,
  ) {
    const { zoom } = this;
    const climate = this.weather.update(forecast, seconds);
    if (light !== this.light || climate.kind !== this.air.kind) {
      this.light = light;
      this.air = atmosphere(climate.kind, light);
      this.previous = undefined;
      this.strip = undefined;
      this.ramps.clear();
    }
    if (this.block !== mesh) {
      this.previous = undefined;
      this.bounds = blockBounds(mesh);
      this.ground = roadSurface(mesh);
      // Night only changes the colours, so the maps of the day still hold.
      if (!sameShape(this.block, mesh)) {
        this.shadows = new Float32Array(0);
        this.shelter = new Float32Array(0);
      }
      this.block = mesh;
    }
    const cp = Math.cos(camera.pitch),
      sp = Math.sin(camera.pitch);
    const last = this.previous;
    const cut = !last || camera.x !== last.x || camera.z !== last.z || camera.height !== last.height ||
      camera.pitch !== last.pitch || camera.angle !== last.angle || camera.s !== last.s || camera.c !== last.c;
    if (cut) {
      this.previous = { ...camera };
      // Keep detail immediately below a high camera above the fog layer.
      this.hazeStart = this.air.start + Math.max(0, camera.height - 8) * this.air.cloud * 0.78;
      this.drawBlock(camera, cp, sp, mesh);
      this.exposed?.forget();
    }

    const night = light === 'night', sunny = !night && this.air.sun > 0;
    const drift = seconds * (climate.wx * 0.00034 + climate.wz * 0.00017);
    const origin = night ? 0 : Math.round((camera.angle + drift) * bearings);
    const relit = (night && this.poolLamps(mesh, actors)) || cut;
    if (night && relit) this.findGlows(camera, cp, sp);
    if (relit) this.lightBlock(camera, cp, sp, origin);
    else if (origin !== this.origin) {
      this.paintSky(this.lit, camera, origin);
      if (this.weathered) this.paintSky(this.weathered, camera, origin);
    }
    this.origin = origin;

    const settled = climate.wet || climate.cover, falling = climate.rain || climate.snow;
    if (settled || falling) {
      this.maps ??= new SurfaceMaps();
      if (!this.shelter.length) this.shelter = heightMap(mesh, true);
    }
    const buffer = {
      pixels: this.pixels,
      depth: this.depth,
      material: this.materials,
      width: this.width,
      height: this.height,
      focal: this.focal,
      sideRay: this.sideRay,
      zoom,
      camera,
      cp,
      sp,
      climate,
      sky: { ...this.air, start: this.hazeStart },
      shelter: this.shelter,
    };
    // Ripples move nine times a second, and only in the rain.
    const pulse = climate.wet && climate.rain ? Math.floor(seconds * 9) : 0;
    const coat = [climate.wet, climate.cover, climate.rain, pulse].join();
    if (settled && (relit || coat !== this.coat)) this.weatherBlock(buffer);
    this.coat = coat;

    const { pixels, depth, materials } = this;
    pixels.set(settled ? this.weathered! : this.lit);
    depth.set(this.bareDepth);
    materials.set(this.bareMaterials);
    this.drawActors(actors, camera, cp, sp);
    // Someone has just stepped in front of a bulb, or out of the way.
    if (night && this.glowsChanged()) {
      this.lightBlock(camera, cp, sp, origin);
      if (settled) this.weatherBlock(buffer);
      const block = settled ? this.weathered! : this.lit;
      for (let i = 0; i < block.length; i++) if (materials[i] !== ACTOR) pixels[i] = block[i];
    }
    if (night) {
      this.lampPools(pixels, depth, camera, cp, sp, materials);
      this.lampGlows(pixels, depth, materials);
    } else if (sunny) this.sunlight(pixels, depth, camera, cp, sp, materials);
    if (falling) precipitation(buffer, this.maps!);
    if (zoom === 2 && this.doubled) this.doublePixels();
    return this.frame;
  }

  private lightBlock(camera: Camera, cp: number, sp: number, origin: number) {
    const { lit, bareDepth } = this;
    lit.set(this.bare);
    this.paintSky(lit, camera, origin);
    if (this.light === 'night') {
      this.lampPools(lit, bareDepth, camera, cp, sp);
      this.lampGlows(lit, bareDepth);
    } else if (this.air.sun > 0) this.sunlight(lit, bareDepth, camera, cp, sp);
  }

  private weatherBlock(frame: WeatherBuffer) {
    const pixels = (this.weathered ??= new Uint32Array(this.lit.length));
    this.exposed ??= new Exposed(this.width, this.height);
    pixels.set(this.lit);
    const buffer = { ...frame, pixels, depth: this.bareDepth, material: this.bareMaterials };
    paintSurfaces(buffer, this.maps!, this.exposed);
    if (this.light === 'night' && frame.climate.wet && this.activeLamps.length)
      lampReflections(buffer, this.maps!, this.activeLamps);
  }

  // Everything behind the block: a gradient and stars at night, a strip of the
  // drifting panorama by day, and the sun or the moon.
  private paintSky(pixels: Uint32Array, camera: Camera, origin: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, zoom, light, skyColumn, bareDepth } = this;
    const { top, horizon, sun } = this.air;
    const skyline = HEIGHT / 2 - FOCAL * Math.tan(camera.pitch);
    if (light === 'night') {
      for (let y = 0; y < HEIGHT; y++) {
        const a = clamp(((skyline - y) * zoom) / 157);
        const colour = streetColour(mix(horizon[0], top[0], a), mix(horizon[1], top[1], a), mix(horizon[2], top[2], a));
        for (let i = y * WIDTH; i < (y + 1) * WIDTH; i++) if (!bareDepth[i]) pixels[i] = colour;
      }
      for (let i = 0; i < (180 * sun) / zoom; i++) {
        const angle = camera.angle - i * 2.4;
        if (Math.cos(angle) < 0.62) continue;
        const x = Math.round(WIDTH / 2 + FOCAL * Math.tan(angle)),
          y = Math.round(skyline - (14 + ((i * 83) % 140)) / zoom);
        if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && !bareDepth[y * WIDTH + x])
          pixels[y * WIDTH + x] = streetColour(162, 177, 203);
      }
    } else {
      const strip = (this.strip ??= skyStrip(this.air));
      const last = Math.max(0, Math.min(HEIGHT, Math.round(skyline)));
      for (let row = 0; row < HEIGHT; row++) {
        const base = Math.min(SKY_HEIGHT - 1, (Math.round(skyline) - row) * zoom) * SKY_WIDTH;
        for (let col = 0, i = row * WIDTH; col < WIDTH; col++, i++)
          if (!bareDepth[i]) pixels[i] = strip[row < last ? base + ((origin - skyColumn[col]) & (SKY_WIDTH - 1)) : 0];
      }
    }
    const sunX = WIDTH / 2 + FOCAL * Math.sin(camera.angle - 1.61);
    const sunY = skyline - (light === 'day' ? 98 : 47) / zoom;
    const glow = 96 / zoom;
    if (sun <= 0 || Math.cos(camera.angle - 1.61) <= 0) return;
    for (let y = Math.max(0, Math.floor(sunY - glow)); y < Math.min(HEIGHT, sunY + glow); y++) {
      for (let i = Math.max(0, Math.floor(sunX - glow)); i < Math.min(WIDTH, sunX + glow); i++) {
        if (bareDepth[y * WIDTH + i]) continue;
        const xx = ((i - sunX) * zoom) ** 2, yy = ((y - sunY) * zoom) ** 2;
        const r = xx + yy;
        if (r >= 96 * 96) continue;
        let ray = 0;
        if (r >= 190 && light !== 'night' && sun > 0.6) {
          // cos(12θ) via double and triple angles, without per-pixel
          // atan2, cos or a general power. The solar disc skips r = 0.
          const cos2 = (xx - yy) / r;
          const cos4 = 2 * cos2 * cos2 - 1;
          const lobes = Math.max(0, cos4 * (4 * cos4 * cos4 - 3));
          const cube = lobes * lobes * lobes;
          ray = cube * cube * 0.22;
        }
        const k = sun * (r < 190 ? 1 : (0.78 + ray) * Math.max(0, 1 - Math.sqrt(r) / 96) ** 2);
        const at = y * WIDTH + i,
          p = pixels[at];
        pixels[at] = streetColour(
          mix(p & 255, 255, k),
          mix((p >> 8) & 255, 250, k),
          mix((p >> 16) & 255, light === 'night' ? 255 : 191, k),
        );
      }
    }
  }

  // Draw the block once per shot, straight into the frame, and keep a copy.
  private drawBlock(camera: Camera, cp: number, sp: number, mesh: Mesh) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, depth, tiles, tilesAcross } = this;
    const { x, z, height, c, s } = camera;
    depth.fill(0);
    this.materials.fill(0);
    let inside = false;
    for (let index = 0; index < mesh.length; index++) {
      if (index % GROUP === 0) {
        const group = this.bounds[index / GROUP];
        const dx = group.x - x, dy = group.y - height, dz = group.z - z;
        const forward = -s * dx - c * dz, d = cp * forward - sp * dy;
        const marginX = d * halfX - Math.abs(c * dx - s * dz);
        const marginY = d * halfY - Math.abs(sp * forward + cp * dy);
        if (d + group.radius < NEAR || marginX < -group.radius * planeX || marginY < -group.radius * planeY) {
          index += GROUP - 1;
          continue;
        }
        // Only groups straddling a plane need per-vertex rejection.
        inside = d - group.radius > NEAR && marginX > group.radius * planeX && marginY > group.radius * planeY;
      }
      const face = mesh[index];
      if (face.outward) {
        const a = face.points[0], b = face.points[1];
        if (height >= face.points[2][1] &&
            (b[0] - a[0]) * (z - a[2]) < (b[2] - a[2]) * (x - a[0])) continue;
      }
      let mask = inside ? 0 : 31,
        near = false;
      const count = face.points.length;
      for (let i = 0; i < count; i++) {
        const p = face.points[i],
          q = scratch[i];
        const dx = p[0] - x,
          dy = p[1] - height,
          dz = p[2] - z;
        const forward = -s * dx - c * dz;
        const u = (q[0] = c * dx - s * dz),
          v = (q[1] = -(sp * forward + cp * dy)),
          d = (q[2] = cp * forward - sp * dy);
        q[3] = p[3];
        q[4] = p[4];
        if (d < NEAR) near = true;
        // Once no plane excludes the whole face, only near clipping matters.
        if (!mask) continue;
        const w = (d * WIDTH) / (2 * FOCAL),
          h = (d * HEIGHT) / (2 * FOCAL);
        mask &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
      }
      if (mask || (count === 2 && near)) continue;
      this.project(face, count, near, face.surface);
    }
    this.bare.set(this.pixels.subarray(0, depth.length));
    this.bareDepth.set(depth);
    this.bareMaterials.set(this.materials);
    tiles.fill(Infinity);
    for (let i = 0; i < depth.length; i++) {
      const tile = (((i / WIDTH) | 0) >> 3) * tilesAcross + ((i % WIDTH) >> 3);
      if (depth[i] < tiles[tile]) tiles[tile] = depth[i];
    }
  }

  private drawActors(actors: Instance[], camera: Camera, cp: number, sp: number) {
    const { width: WIDTH, focal: FOCAL, zoom } = this;
    // Parts are drawn after every whole actor.
    const parts: Instance[] = [];
    for (let i = 0; i < actors.length + parts.length; i++) {
      const item = i < actors.length ? actors[i] : parts[i - actors.length];
      const rx = camera.x - item.x,
        rz = camera.z - item.z;
      const distance = (camera.s * rx + camera.c * rz) * cp + (camera.height - item.y) * sp;
      if (distance < -8 || Math.abs(camera.c * rx - camera.s * rz) > (distance * WIDTH) / (2 * FOCAL) + 11) continue;
      if (item.assemble) {
        parts.push(...item.assemble(this.ground, rx * rx + rz * rz < (42 / zoom) ** 2));
        continue;
      }
      if (!item.pitch && !item.roll) {
        const radius = radiusOf(item.mesh);
        const vertical = sp * (camera.s * rx + camera.c * rz) + cp * (item.y - camera.height);
        if (distance + radius < NEAR ||
            Math.abs(camera.c * rx - camera.s * rz) > distance * halfX + radius * planeX ||
            Math.abs(vertical) > distance * halfY + radius * planeY) continue;
      }
      // Distant models only affect drawing. Physics and the camera still
      // follow the original actor, including its wheels and steering.
      const far = zoom === 2 && item.mesh.distant && rx * rx + rz * rz > 36 * 36;
      this.drawActor(item, far ? item.mesh.distant! : item.mesh, distance, camera, cp, sp);
    }
  }

  private drawActor(
    item: Instance, mesh: Mesh, distance: number, camera: Camera, cp: number, sp: number,
  ) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL } = this;
    const { places, corners, starts } = packOf(mesh);
    const count = places.length / 3;
    if (placed.across.length < count) placed = cornerRoom(count);
    const { across, down, nearness, columns, rows } = placed;
    const spin = item.spin, pitch = item.pitch ?? 0, roll = item.roll ?? 0, pivot = item.pivot ?? 0.54;
    const lean = item.pivot === 0 && item.roll ? item.roll : 0;
    const leanC = lean ? Math.cos(lean) : 1,
      leanS = lean ? Math.sin(lean) : 0;
    const spinC = spin ? Math.cos(spin) : 1,
      spinS = spin ? Math.sin(spin) : 0;
    const cos = Math.cos(item.angle),
      sin = Math.sin(item.angle);
    const rx = camera.x - item.x,
      rz = camera.z - item.z;
    const x = rx * cos + rz * sin,
      z = rz * cos - rx * sin,
      height = camera.height - item.y;
    const c = camera.c * cos - camera.s * sin,
      s = camera.s * cos + camera.c * sin;
    const tilt = pitch || roll;
    // How far tilting can carry a corner beyond the radius of the mesh.
    const radius = radiusOf(mesh);
    const reach = radius + (Math.abs(pitch) + Math.abs(roll)) * (2 * radius + Math.abs(pivot));
    // Too close to project without clipping, so keep camera space.
    const close = distance - reach < NEAR + 1e-6;
    for (let i = 0, j = 0; i < count; i++, j += 3) {
      if (i === 8 && !close && this.hidden()) return;
      const px = places[j], py = places[j + 1], pz = places[j + 2];
      let dx = px - x,
        dy = py - height,
        dz = pz - z;
      if (spin) {
        dx = spinC * px - spinS * py - x;
        dy = spinS * px + spinC * py - height;
      }
      if (lean) {
        // A spinning wheel and its fork share a rigid lean about
        // the axle. A shear here would stretch the tyre in bends.
        const localY = dy + height;
        dy = leanC * localY + leanS * pz - height + pitch * px;
        dz = leanC * pz - leanS * localY - z;
      } else if (tilt) {
        // Small-angle suspension rotation around the chassis centre.
        dx -= pitch * (dy + height - pivot);
        dz -= roll * (dy + height - pivot);
        dy += pitch * px + roll * pz;
      }
      const forward = -s * dx - c * dz;
      const u = c * dx - s * dz,
        v = -(sp * forward + cp * dy),
        d = cp * forward - sp * dy;
      if (close) {
        across[i] = u;
        down[i] = v;
        nearness[i] = d;
        continue;
      }
      const inv = 1 / d;
      across[i] = WIDTH / 2 + u * FOCAL * inv;
      down[i] = HEIGHT / 2 + v * FOCAL * inv;
      nearness[i] = inv;
      columns[i] = Math.min(WIDTH, Math.max(0, Math.ceil(across[i] - 0.5)));
      rows[i] = Math.min(HEIGHT, Math.max(0, Math.ceil(down[i] - 0.5)));
    }
    for (let index = 0; index < mesh.length; index++) {
      const from = starts[index], sides = starts[index + 1] - from;
      if (close) {
        this.drawClose(mesh[index], corners, from, sides);
        continue;
      }
      if (sides > 2) {
        // With no pixel centre between its corners, a face covers nothing.
        const first = corners[from];
        let wide = 0, tall = 0;
        for (let i = from + 1; i < from + sides; i++) {
          wide |= columns[corners[i]] ^ columns[first];
          tall |= rows[corners[i]] ^ rows[first];
        }
        if (!wide || !tall) continue;
      }
      const face = mesh[index];
      for (let i = 0; i < sides; i++) {
        const at = corners[from + i], p = face.points[i], q = scratch[i];
        const inv = nearness[at];
        q[0] = across[at];
        q[1] = down[at];
        q[2] = inv;
        q[3] = p[3] * inv;
        q[4] = p[4] * inv;
      }
      this.polygon(scratch, sides, face, ACTOR);
    }
  }

  // Whether the box around an actor, in the first eight corners, is off the
  // screen or wholly behind the block.
  private hidden() {
    const { width: WIDTH, height: HEIGHT, tiles, tilesAcross } = this;
    const { across, down, nearness } = placed;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, nearest = 0;
    for (let i = 0; i < 8; i++) {
      left = Math.min(left, across[i]);
      right = Math.max(right, across[i]);
      top = Math.min(top, down[i]);
      bottom = Math.max(bottom, down[i]);
      nearest = Math.max(nearest, nearness[i]);
    }
    // Leave room for roundoff on every side.
    if (right < -0.01 || left > WIDTH + 0.01 || bottom < -0.01 || top > HEIGHT + 0.01) return true;
    nearest *= 1.000001;
    const x0 = Math.max(0, left - 0.01) >> 3, x1 = Math.min(WIDTH - 1, right + 0.01) >> 3;
    const y0 = Math.max(0, top - 0.01) >> 3, y1 = Math.min(HEIGHT - 1, bottom + 0.01) >> 3;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) if (tiles[y * tilesAcross + x] < nearest) return false;
    return true;
  }

  // A face that may cross the near plane, its corners still in camera space.
  private drawClose(face: Face, corners: Uint16Array, from: number, sides: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL } = this;
    const { across, down, nearness } = placed;
    let mask = 31, near = false;
    for (let i = 0; i < sides; i++) {
      const at = corners[from + i], p = face.points[i], q = scratch[i];
      const u = (q[0] = across[at]), v = (q[1] = down[at]), d = (q[2] = nearness[at]);
      q[3] = p[3];
      q[4] = p[4];
      if (d < NEAR) near = true;
      const w = (d * WIDTH) / (2 * FOCAL),
        h = (d * HEIGHT) / (2 * FOCAL);
      mask &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
    }
    if (!mask && (sides > 2 || !near)) this.project(face, sides, near, ACTOR);
  }

  // Clip and project the corners in scratch, then draw them.
  private project(face: Face, count: number, near: boolean, surface: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL } = this;
    const points = near ? clip(scratch.slice(0, count)) : scratch;
    const n = near ? points.length : count;
    for (let i = 0; i < n; i++) {
      const p = points[i],
        inv = 1 / p[2];
      p[0] = WIDTH / 2 + p[0] * FOCAL * inv;
      p[1] = HEIGHT / 2 + p[1] * FOCAL * inv;
      p[2] = inv;
      p[3] *= inv;
      p[4] *= inv;
    }
    this.polygon(points, n, face, surface);
  }

  private polygon(points: Vertex[], n: number, face: Face, surface: number) {
    let colours = this.ramps.get(face.colour);
    if (!colours) {
      colours = ramp(face.colour, this.air);
      this.ramps.set(face.colour, colours);
    }
    if (n === 2) this.wire(points[0], points[1], colours, surface);
    for (let i = 2; i < n; i++) this.triangle(points[0], points[i - 1], points[i], face, colours, surface);
  }

  // Darken what the block keeps the sun from. Given the materials, only actors.
  private sunlight(
    pixels: Uint32Array, depth: Float32Array, camera: Camera, cp: number, sp: number,
    materials?: Uint8Array,
  ) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, sideRay } = this;
    const { x, z, height, c, s } = camera;
    const { sun } = this.air;
    if (!this.shadows.length) this.shadows = heightMap(this.block!);
    const { shadows } = this;
    for (let row = 0; row < HEIGHT; row++) {
      const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      for (let col = 0, i = row * WIDTH; col < WIDTH; col++, i++) {
        if ((materials && materials[i] !== ACTOR) || depth[i] < 0.009) continue;
        const d = 1 / depth[i],
          side = sideRay[col],
          y = height + d * up;
        const u = (x + d * (side * c - forward * s) + 1.25 * y) * SCALE + 512;
        const v = (z - d * (side * s + forward * c) + 0.43 * y) * SCALE + 512;
        if (u < 0 || u >= MAP || v < 0 || v >= MAP || shadows[(v | 0) * MAP + (u | 0)] < y + 0.48) continue;
        const p = pixels[i];
        pixels[i] = streetColour(
          (p & 255) * (1 - 0.44 * sun) + 6 * sun,
          ((p >> 8) & 255) * (1 - 0.39 * sun) + 5 * sun,
          ((p >> 16) & 255) * (1 - 0.22 * sun) + 9 * sun,
        );
      }
    }
  }

  private pools = new Uint8Array(0);
  private lamps?: Mesh;
  private activeLamps: Point[] = [];
  private outages = '';
  private glows: Glow[] = [];
  // Bake illumination once for each night scene, then sample it with the
  // surface position from the depth buffer. Road paint and kerbs stay visible.
  // Says whether the lamps are different from the last frame's.
  private poolLamps(mesh: Mesh, actors: Instance[]) {
    let outages = '';
    for (const actor of actors) if (actor.broken && actor.bulb !== undefined) outages += '/' + actor.bulb + '/';
    if (this.lamps === mesh && outages === this.outages) return false;
    this.lamps = mesh;
    this.outages = outages;
    this.activeLamps = (mesh.lights ?? []).filter((_, i) => !outages.includes('/' + i + '/'));
    if (this.pools.length) this.pools.fill(0);
    else this.pools = new Uint8Array(POOLS * POOLS);
    for (const [lx, , lz] of this.activeLamps) {
      const cx = Math.round(lx * POOL_SCALE) + 512,
        cz = Math.round(lz * POOL_SCALE) + 512;
      for (let v = -25; v <= 25; v++)
        for (let u = -25; u <= 25; u++) {
          if (cx + u < 0 || cx + u >= POOLS || cz + v < 0 || cz + v >= POOLS) continue;
          const weight = Math.max(0, 1 - (u * u + v * v) / 625);
          const k = (cz + v) * POOLS + cx + u;
          this.pools[k] = Math.min(255, this.pools[k] + Math.round(weight ** 3 * 215));
        }
    }
    return true;
  }

  private lampPools(
    pixels: Uint32Array, depth: Float32Array, camera: Camera, cp: number, sp: number,
    materials?: Uint8Array,
  ) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, sideRay, pools } = this;
    const { x, z, height, c, s } = camera;
    for (let row = 0; row < HEIGHT; row++) {
      const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      for (let col = 0, i = row * WIDTH; col < WIDTH; col++, i++) {
        if ((materials && materials[i] !== ACTOR) || depth[i] < 0.006) continue;
        const d = 1 / depth[i],
          y = height + d * up;
        if (y < 0 || y > 6) continue;
        const side = sideRay[col];
        // Bias by half a cell before truncating positive map coordinates.
        const u = (x + d * (side * c - forward * s)) * POOL_SCALE + 512.5,
          v = (z - d * (side * s + forward * c)) * POOL_SCALE + 512.5;
        if (u < 0 || v < 0 || u >= POOLS || v >= POOLS) continue;
        const strength = pools[(v | 0) * POOLS + (u | 0)];
        if (!strength) continue;
        const p = pixels[i],
          r = p & 255,
          g = (p >> 8) & 255,
          b = (p >> 16) & 255;
        const k = (strength / 255) * (1 - y / 6) * Math.min(1, (170 - d) / 85);
        pixels[i] = streetColour(r + (r * 1.6 + 29) * k, g + (g * 0.86 + 20) * k, b + 10 * k);
      }
    }
  }

  // The bulbs the block leaves in view. Only actors can cover them after that.
  private findGlows(camera: Camera, cp: number, sp: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL, zoom, bareDepth } = this;
    const { x, z, height, c, s } = camera;
    this.glows = [];
    for (const [lx, ly, lz] of this.activeLamps) {
      const dx = lx - x,
        dz = lz - z,
        dy = ly - height,
        f = -s * dx - c * dz,
        d = cp * f - sp * dy;
      if (d < NEAR) continue;
      const u = Math.round(WIDTH / 2 + (FOCAL * (c * dx - s * dz)) / d),
        v = Math.round(HEIGHT / 2 - (FOCAL * (sp * f + cp * dy)) / d);
      const at = v * WIDTH + u, limit = 1 / Math.max(0.1, d - 0.65);
      if (u < 0 || u >= WIDTH || v < 0 || v >= HEIGHT || bareDepth[at] > limit) continue;
      const radius = Math.min(46, 4 + 450 / d) * (this.air.kind === 'fog' ? 1.65 : 1) / zoom;
      this.glows.push({ u, v, d, at, limit, radius, shown: true });
    }
  }

  private glowsChanged() {
    let changed = false;
    for (const glow of this.glows) {
      const shown = this.depth[glow.at] <= glow.limit;
      if (shown === glow.shown) continue;
      glow.shown = shown;
      changed = true;
    }
    return changed;
  }

  // A small warm halo only where the actual bulb is visible.
  private lampGlows(pixels: Uint32Array, depth: Float32Array, materials?: Uint8Array) {
    const { width: WIDTH, height: HEIGHT } = this;
    for (const { u, v, d, radius, shown } of this.glows) {
      if (!shown) continue;
      for (let row = Math.max(0, Math.floor(v - radius)); row < Math.min(HEIGHT, v + radius); row++)
        for (let col = Math.max(0, Math.floor(u - radius)); col < Math.min(WIDTH, u + radius); col++) {
          const i = row * WIDTH + col;
          if (materials && materials[i] !== ACTOR) continue;
          const r = ((row - v) ** 2 + (col - u) ** 2) / (radius * radius);
          if (r >= 1) continue;
          if (depth[i] > 1 / Math.max(0.1, d - 0.9)) continue;
          const falloff = 1 - r;
          const k = (falloff * falloff * falloff) / (1 + 12 * r), p = pixels[i];
          pixels[i] = streetColour((p & 255) + 167 * k, ((p >> 8) & 255) + 113 * k, ((p >> 16) & 255) + 45 * k);
        }
    }
  }

  private wire(a: Vertex, b: Vertex, colours: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT } = this;
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        x = Math.floor(a[0] + dx * t),
        y = Math.floor(a[1] + dy * t);
      if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
      const at = y * WIDTH + x,
        inv = mix(a[2], b[2], t);
      if (inv <= this.depth[at]) continue;
      const haze = Math.min(31, Math.max(0, (1 / inv - this.hazeStart) * this.air.hazeRate)) | 0;
      this.pixels[at] = colours[(haze << 5) | 16];
      this.depth[at] = inv;
      this.materials[at] = surface;
    }
  }

  private triangle(a: Vertex, b: Vertex, c: Vertex, face: Face, colours: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT } = this;
    if (b[1] < a[1]) [a, b] = [b, a];
    if (c[1] < a[1]) [a, c] = [c, a];
    if (c[1] < b[1]) [b, c] = [c, b];
    const y0 = Math.max(0, Math.ceil(a[1] - 0.5)),
      y1 = Math.min(HEIGHT, Math.ceil(c[1] - 0.5));
    if (y0 >= y1) return;
    // Slender distant details can cover many rows but no pixel centres.
    if (Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5) >= Math.ceil(Math.max(a[0], b[0], c[0]) - 0.5)) return;
    const { depth, pixels, materials } = this;
    const dy = c[1] - a[1],
      k = (b[1] - a[1]) / dy,
      width = b[0] - mix(a[0], c[0], k);
    if (Math.abs(width) < 0.00001) return;
    const dx = (b[2] - mix(a[2], c[2], k)) / width;
    const du = (b[3] - mix(a[3], c[3], k)) / width,
      dv = (b[4] - mix(a[4], c[4], k)) / width;
    const texture = this.zoom === 2 && face.texture.coarse ? face.texture.coarse : face.texture.pixels,
      shade = face.shade;
    const flat = texture === solid.pixels;
    const level = Math.min(31, 16 * shade + 0.5) | 0;
    const start = this.hazeStart, rate = this.air.hazeRate;
    // The whole triangle is in the first fog band if even the farthest
    // vertex is inside it. Leave a margin for scanline roundoff.
    const clear = flat && Math.min(a[2], b[2], c[2]) > 1 / (start + 0.999 / rate);
    for (let y = y0; y < y1; y++) {
      const py = y + 0.5,
        t = (py - a[1]) / dy,
        edge = mix(a[0], c[0], t);
      const other =
        py < b[1] ? mix(a[0], b[0], (py - a[1]) / (b[1] - a[1])) : mix(b[0], c[0], (py - b[1]) / (c[1] - b[1]));
      const left = Math.max(0, Math.ceil(Math.min(edge, other) - 0.5)),
        right = Math.min(WIDTH, Math.ceil(Math.max(edge, other) - 0.5));
      if (left >= right) continue;
      const offset = left + 0.5 - edge;
      let inv = mix(a[2], c[2], t) + dx * offset;
      if (clear) {
        const colour = colours[level];
        for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, inv += dx) {
          if (inv <= depth[i]) continue;
          pixels[i] = colour;
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      if (flat) {
        for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, inv += dx) {
          if (inv <= depth[i]) continue;
          const haze = Math.min(31, Math.max(0, (1 / inv - start) * rate)) | 0;
          pixels[i] = colours[(haze << 5) | level];
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      let u = mix(a[3], c[3], t) + du * offset,
        v = mix(a[4], c[4], t) + dv * offset;
      // Wide road and roof spans often have exactly constant depth. Test
      // the actual increment so even a slight slope keeps full perspective.
      if (right - left >= 16 && inv + dx === inv) {
        const d = 1 / inv;
        const fog = Math.min(31, Math.max(0, (d - start) * rate)) << 5;
        const fade = Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
        if (fade === 1 && shade === 1) {
          for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, u += du, v += dv) {
            if (inv <= depth[i]) continue;
            const texel = texture[(((v * d) & 127) << 7) | ((u * d) & 127)];
            if (!texel) continue;
            pixels[i] = colours[fog | Math.min(31, texel)];
            depth[i] = inv;
            materials[i] = surface;
          }
          continue;
        }
        for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, u += du, v += dv) {
          if (inv <= depth[i]) continue;
          const texel = texture[(((v * d) & 127) << 7) | ((u * d) & 127)];
          if (!texel) continue;
          const detail = texel < 10 || texel > 22 ? 1 : fade;
          pixels[i] = colours[fog | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, inv += dx, u += du, v += dv) {
        if (inv <= depth[i]) continue;
        const d = 1 / inv;
        const texel = texture[(((v * d) & 127) << 7) | ((u * d) & 127)];
        if (!texel) continue;
        const haze = Math.min(31, Math.max(0, (d - start) * rate)) | 0;
        const detail =
          texel < 10 || texel > 22 ? 1 : Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
        pixels[i] = colours[(haze << 5) | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
        depth[i] = inv;
        materials[i] = surface;
      }
    }
  }
}
