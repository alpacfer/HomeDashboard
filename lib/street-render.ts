// Small software rasterizer. Camera-space clipping precedes projection.
// Inverse depth, u/depth and v/depth are linear across each screen triangle.
import { createFrame, type Frame } from './pixel';
import {
  atmosphere,
  lampReflections,
  GroundWeather,
  MAP_SIZE,
  SHELTER_SCALE,
  paintSurfaces,
  precipitation,
  SurfaceMaps,
  FOLIAGE,
  ROOF,
  type Air,
} from './street-weather';
import { streetColour } from './tv-art';
import type { ForecastView, Light } from './tv-script';

export const WIDTH = 640,
  HEIGHT = 360;
const FOCAL = 386,
  NEAR = 0.65;
export type Point = [number, number, number];
type Vertex = [number, number, number, number, number];
export type Texture = { pixels: Uint8Array; size: number; surface?: number };
type Face = { points: Vertex[]; texture: Texture; colour: number; shade: number; surface: number };
export type Mesh = Face[] & { lights?: Point[] };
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

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// 32 texture values and 32 fog steps per material. 0 is a cutout, 16 is
// neutral. Colours above 24 bits are self-lit (signals, lamps, lit windows).
function ramp(colour: number, sky: Air) {
  const result = new Uint32Array(1024);
  const lit = colour > 0xffffff;
  const tint = lit ? [1, 1, 1] : sky.tint;
  const fog = sky.horizon;
  for (let i = 0; i < 1024; i++) {
    const level = (i & 31) / 16,
      haze = (i >> 5) / 31;
    const get = (n: number) => mix(((colour >> (16 - 8 * n)) & 255) * tint[n] * level, fog[n], haze);
    result[i] = streetColour(get(0), get(1), get(2));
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

export type Instance = { mesh: Mesh; x: number; y: number; z: number; angle: number };

// Bake the highest surface on each sun ray once per block. A low sun from
// the west casts the balcony rails on the pavement and the bridges on traffic.
const MAP = MAP_SIZE,
  SCALE = 5;
function heightMap(mesh: Mesh, vertical = false) {
  const scale = vertical ? SHELTER_SCALE : SCALE;
  const map = new Float32Array(MAP * MAP).fill(-10);
  for (const { points, texture } of mesh) {
    if (points.every((p) => p[1] < (vertical ? 0.1 : 0.3))) continue;
    const projected = points.map(([x, y, z, u, v]) => [
      (vertical ? x : x + y * 1.25) * scale + 512,
      (vertical ? z : z + y * 0.43) * scale + 512,
      y,
      u,
      v,
    ]);
    for (let i = 2; i < points.length; i++) {
      const a = projected[0],
        b = projected[i - 1],
        c = projected[i];
      const bx = b[0] - a[0],
        bz = b[1] - a[1],
        cx = c[0] - a[0],
        cz = c[1] - a[1],
        det = bx * cz - bz * cx;
      if (Math.abs(det) < 0.01) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
        x1 = Math.min(MAP, Math.max(a[0], b[0], c[0]));
      const z0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
        z1 = Math.min(MAP, Math.max(a[1], b[1], c[1]));
      for (let z = z0; z < z1; z++)
        for (let x = x0; x < x1; x++) {
          const dx = x + 0.5 - a[0],
            dz = z + 0.5 - a[1];
          const s = (dx * cz - dz * cx) / det,
            t = (dz * bx - dx * bz) / det;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const at = (k: number) => a[k] + s * (b[k] - a[k]) + t * (c[k] - a[k]);
          const j = z * MAP + x;
          if (texture.pixels[(at(3) & 127) + ((at(4) & 127) << 7)]) map[j] = Math.max(map[j], at(2));
        }
    }
  }
  return map;
}

// Bake clouds once per forecast and project a strip of the panorama
// each frame. Overlapping cloud layers otherwise cost more than the street.
const SKY_WIDTH = 2048,
  SKY_HEIGHT = 174,
  bearings = SKY_WIDTH / (Math.PI * 2);
const skyColumn = Int16Array.from({ length: WIDTH }, (_, i) => Math.round(bearings * Math.atan((i - WIDTH / 2) / FOCAL)));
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

export class StreetView {
  private strip?: Uint32Array;
  readonly frame: Frame = createFrame(WIDTH, HEIGHT);
  private pixels = new Uint32Array(this.frame.data.buffer);
  private depth = new Float32Array(WIDTH * HEIGHT);
  private ramps = new Map<number, Uint32Array>();
  private light: Light = 'day';
  private block?: Mesh;
  private hazeStart = 0;
  private air = atmosphere('partly', 'day');
  private weather = new GroundWeather();
  private materials = new Uint8Array(WIDTH * HEIGHT);
  private maps?: SurfaceMaps;
  private shelter = new Float32Array(0);
  private shadows = new Float32Array(0);

  draw(
    camera: ReturnType<typeof orbit>,
    light: Light,
    mesh: Mesh,
    actors: Instance[] = [],
    forecast: ForecastView | null = null,
    seconds = 0,
  ) {
    const climate = this.weather.update(forecast, seconds);
    if (light !== this.light || climate.kind !== this.air.kind) {
      this.light = light;
      this.air = atmosphere(climate.kind, light);
      this.strip = undefined;
      this.ramps.clear();
    }
    if (this.block !== mesh) {
      this.block = mesh;
      this.shadows = new Float32Array(0);
      this.shelter = new Float32Array(0);
    }
    const { pitch } = camera;
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    this.depth.fill(0);
    const { top, horizon, sun, cloud } = this.air;
    // Keep detail immediately below a high camera above the fog layer.
    this.hazeStart = this.air.start + Math.max(0, camera.height - 8) * cloud * 0.78;
    const skyline = HEIGHT / 2 - FOCAL * Math.tan(pitch);
    if (light === 'night') {
      for (let y = 0; y < HEIGHT; y++) {
        const a = clamp((skyline - y) / 157);
        this.pixels.fill(
          streetColour(mix(horizon[0], top[0], a), mix(horizon[1], top[1], a), mix(horizon[2], top[2], a)),
          y * WIDTH,
          (y + 1) * WIDTH,
        );
      }
      for (let i = 0; i < 180 * sun; i++) {
        const angle = camera.angle - i * 2.4;
        if (Math.cos(angle) < 0.62) continue;
        const x = Math.round(WIDTH / 2 + FOCAL * Math.tan(angle)),
          y = Math.round(skyline - 14 - ((i * 83) % 140));
        if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) this.pixels[y * WIDTH + x] = streetColour(162, 177, 203);
      }
    } else {
      const strip = (this.strip ??= skyStrip(this.air));
      const drift = seconds * (climate.wx * 0.00034 + climate.wz * 0.00017);
      const origin = Math.round((camera.angle + drift) * bearings);
      const last = Math.max(0, Math.min(HEIGHT, Math.round(skyline)));
      this.pixels.fill(strip[0], last * WIDTH);
      for (let row = 0; row < last; row++) {
        const base = Math.min(SKY_HEIGHT - 1, Math.round(skyline) - row) * SKY_WIDTH;
        for (let col = 0; col < WIDTH; col++)
          this.pixels[row * WIDTH + col] = strip[base + ((origin - skyColumn[col]) & (SKY_WIDTH - 1))];
      }
    }
    const sunX = WIDTH / 2 + FOCAL * Math.sin(camera.angle - 1.61);
    const sunY = skyline - (light === 'day' ? 98 : 47);
    if (sun > 0 && Math.cos(camera.angle - 1.61) > 0) {
      for (let y = Math.max(0, Math.floor(sunY - 96)); y < Math.min(HEIGHT, sunY + 96); y++) {
        for (let i = Math.max(0, Math.floor(sunX - 96)); i < Math.min(WIDTH, sunX + 96); i++) {
          const r = (i - sunX) ** 2 + (y - sunY) ** 2;
          const ray = light !== 'night' && sun > 0.6 ? Math.max(0, Math.cos(Math.atan2(y - sunY, i - sunX) * 12)) ** 6 * 0.22 : 0;
          const k = sun * (r < 190 ? 1 : (0.78 + ray) * Math.max(0, 1 - Math.sqrt(r) / 96) ** 2);
          const at = y * WIDTH + i,
            p = this.pixels[at];
          this.pixels[at] = streetColour(
            mix(p & 255, 255, k),
            mix((p >> 8) & 255, 250, k),
            mix((p >> 16) & 255, light === 'night' ? 255 : 191, k),
          );
        }
      }
    }
    const scratch: Vertex[] = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
    for (const item of [{ mesh, x: 0, y: 0, z: 0, angle: 0 }, ...actors]) {
      const rx = camera.x - item.x,
        rz = camera.z - item.z;
      if (item.mesh !== mesh) {
        const distance = (camera.s * rx + camera.c * rz) * cp + (camera.height - item.y) * sp;
        if (distance < -8 || Math.abs(camera.c * rx - camera.s * rz) > (distance * WIDTH) / (2 * FOCAL) + 11) continue;
      }
      const cos = Math.cos(item.angle),
        sin = Math.sin(item.angle);
      const x = rx * cos + rz * sin,
        z = rz * cos - rx * sin,
        height = camera.height - item.y;
      const c = camera.c * cos - camera.s * sin,
        s = camera.s * cos + camera.c * sin;
      for (const face of item.mesh) {
        let mask = 31,
          near = false;
        const count = face.points.length;
        for (let i = 0; i < count; i++) {
          const p = face.points[i],
            q = scratch[i];
          const dx = p[0] - x,
            dy = p[1] - height,
            dz = p[2] - z,
            forward = -s * dx - c * dz;
          const u = (q[0] = c * dx - s * dz),
            v = (q[1] = -(sp * forward + cp * dy)),
            d = (q[2] = cp * forward - sp * dy);
          q[3] = p[3];
          q[4] = p[4];
          if (d < NEAR) near = true;
          const w = (d * WIDTH) / (2 * FOCAL),
            h = (d * HEIGHT) / (2 * FOCAL);
          mask &= (u < -w ? 1 : 0) | (u > w ? 2 : 0) | (v < -h ? 4 : 0) | (v > h ? 8 : 0) | (d < NEAR ? 16 : 0);
        }
        if (mask) continue;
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
        let colours = this.ramps.get(face.colour);
        if (!colours) {
          colours = ramp(face.colour, this.air);
          this.ramps.set(face.colour, colours);
        }
        for (let i = 2; i < n; i++)
          this.triangle(points[0], points[i - 1], points[i], face, colours, item.mesh === mesh ? face.surface : 0);
      }
    }
    if (light === 'night') this.nightLights(camera, mesh, cp, sp);
    else if (sun > 0) {
      if (!this.shadows.length) this.shadows = heightMap(mesh);
      const { x, z, height, c, s } = camera;
      for (let row = 0; row < HEIGHT; row++) {
        const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
          forward = cp - sp * vy,
          up = -sp - cp * vy;
        for (let i = row * WIDTH, end = i + WIDTH; i < end; i++) {
          if (this.depth[i] < 0.009) continue;
          const d = 1 / this.depth[i],
            side = ((i % WIDTH) + 0.5 - WIDTH / 2) / FOCAL,
            y = height + d * up;
          const u = (x + d * (side * c - forward * s) + 1.25 * y) * SCALE + 512;
          const v = (z - d * (side * s + forward * c) + 0.43 * y) * SCALE + 512;
          if (u < 0 || u >= MAP || v < 0 || v >= MAP || this.shadows[(v | 0) * MAP + (u | 0)] < y + 0.48) continue;
          const p = this.pixels[i];
          this.pixels[i] = streetColour(
            (p & 255) * (1 - 0.44 * sun) + 6 * sun,
            ((p >> 8) & 255) * (1 - 0.39 * sun) + 5 * sun,
            ((p >> 16) & 255) * (1 - 0.22 * sun) + 9 * sun,
          );
        }
      }
    }
    if (climate.wet || climate.cover || climate.rain || climate.snow) {
      this.maps ??= new SurfaceMaps();
      if (!this.shelter.length) this.shelter = heightMap(mesh, true);
      const buffer = {
        pixels: this.pixels,
        depth: this.depth,
        material: this.materials,
        width: WIDTH,
        height: HEIGHT,
        focal: FOCAL,
        camera,
        cp,
        sp,
        climate,
        sky: { ...this.air, start: this.hazeStart },
        shelter: this.shelter,
      };
      paintSurfaces(buffer, this.maps);
      if (light === 'night' && climate.wet && mesh.lights) lampReflections(buffer, this.maps, mesh.lights);
      if (climate.snow || climate.rain) precipitation(buffer, this.maps);
    }
    return this.frame;
  }

  private pools = new Uint8Array(0);
  private lamps?: Mesh;
  // Bake illumination once for each night scene, then sample it with the
  // surface position from the depth buffer. Road paint and kerbs stay visible.
  private nightLights(camera: ReturnType<typeof orbit>, mesh: Mesh, cp: number, sp: number) {
    const { x, z, height, c, s } = camera;
    const lamps = mesh.lights ?? [];
    const size = 1024,
      scale = 2;
    if (this.lamps !== mesh) {
      this.lamps = mesh;
      this.pools = new Uint8Array(size * size);
      for (const [lx, , lz] of lamps) {
        const cx = Math.round(lx * scale) + 512,
          cz = Math.round(lz * scale) + 512;
        for (let v = -25; v <= 25; v++)
          for (let u = -25; u <= 25; u++) {
            if (cx + u < 0 || cx + u >= size || cz + v < 0 || cz + v >= size) continue;
            const weight = Math.max(0, 1 - (u * u + v * v) / 625);
            const k = (cz + v) * size + cx + u;
            this.pools[k] = Math.min(255, this.pools[k] + Math.round(weight ** 3 * 215));
          }
      }
    }
    for (let row = 0; row < HEIGHT; row++) {
      const vy = (row + 0.5 - HEIGHT / 2) / FOCAL,
        forward = cp - sp * vy,
        up = -sp - cp * vy;
      for (let i = row * WIDTH, end = i + WIDTH; i < end; i++) {
        if (this.depth[i] < 0.006) continue;
        const d = 1 / this.depth[i],
          y = height + d * up;
        if (y < 0 || y > 6) continue;
        const side = ((i % WIDTH) + 0.5 - WIDTH / 2) / FOCAL;
        const u = Math.round((x + d * (side * c - forward * s)) * scale) + 512,
          v = Math.round((z - d * (side * s + forward * c)) * scale) + 512;
        if (u < 0 || v < 0 || u >= size || v >= size) continue;
        const strength = this.pools[v * size + u];
        if (!strength) continue;
        const p = this.pixels[i],
          r = p & 255,
          g = (p >> 8) & 255,
          b = (p >> 16) & 255;
        const k = (strength / 255) * (1 - y / 6) * Math.min(1, (170 - d) / 85);
        this.pixels[i] = streetColour(r + (r * 1.6 + 29) * k, g + (g * 0.86 + 20) * k, b + 10 * k);
      }
    }
    // A small warm halo only where the actual bulb is visible.
    for (const [lx, ly, lz] of lamps) {
      const dx = lx - x,
        dz = lz - z,
        dy = ly - height,
        f = -s * dx - c * dz,
        d = cp * f - sp * dy;
      if (d < NEAR) continue;
      const u = Math.round(WIDTH / 2 + (FOCAL * (c * dx - s * dz)) / d),
        v = Math.round(HEIGHT / 2 - (FOCAL * (sp * f + cp * dy)) / d);
      if (u < 0 || u >= WIDTH || v < 0 || v >= HEIGHT || this.depth[v * WIDTH + u] > 1 / Math.max(0.1, d - 0.65)) continue;
      const radius = Math.min(46, 4 + 450 / d) * (this.air.kind === 'fog' ? 1.65 : 1);
      for (let row = Math.max(0, Math.floor(v - radius)); row < Math.min(HEIGHT, v + radius); row++)
        for (let col = Math.max(0, Math.floor(u - radius)); col < Math.min(WIDTH, u + radius); col++) {
          const r = ((row - v) ** 2 + (col - u) ** 2) / (radius * radius);
          if (r >= 1) continue;
          const k = (1 - r) ** 3 / (1 + 12 * r),
            i = row * WIDTH + col,
            p = this.pixels[i];
          if (this.depth[i] > 1 / Math.max(0.1, d - 0.9)) continue;
          this.pixels[i] = streetColour((p & 255) + 167 * k, ((p >> 8) & 255) + 113 * k, ((p >> 16) & 255) + 45 * k);
        }
    }
  }

  private triangle(a: Vertex, b: Vertex, c: Vertex, face: Face, colours: Uint32Array, surface: number) {
    if (b[1] < a[1]) [a, b] = [b, a];
    if (c[1] < a[1]) [a, c] = [c, a];
    if (c[1] < b[1]) [b, c] = [c, b];
    const y0 = Math.max(0, Math.ceil(a[1] - 0.5)),
      y1 = Math.min(HEIGHT, Math.ceil(c[1] - 0.5));
    if (y0 >= y1) return;
    const dy = c[1] - a[1],
      k = (b[1] - a[1]) / dy,
      width = b[0] - mix(a[0], c[0], k);
    if (Math.abs(width) < 0.00001) return;
    const dx = (b[2] - mix(a[2], c[2], k)) / width;
    const du = (b[3] - mix(a[3], c[3], k)) / width,
      dv = (b[4] - mix(a[4], c[4], k)) / width;
    const texture = face.texture.pixels,
      shade = face.shade;
    for (let y = y0; y < y1; y++) {
      const py = y + 0.5,
        t = (py - a[1]) / dy,
        edge = mix(a[0], c[0], t);
      const other = py < b[1] ? mix(a[0], b[0], (py - a[1]) / (b[1] - a[1])) : mix(b[0], c[0], (py - b[1]) / (c[1] - b[1]));
      const left = Math.max(0, Math.ceil(Math.min(edge, other) - 0.5)),
        right = Math.min(WIDTH, Math.ceil(Math.max(edge, other) - 0.5));
      const offset = left + 0.5 - edge;
      let inv = mix(a[2], c[2], t) + dx * offset,
        u = mix(a[3], c[3], t) + du * offset,
        v = mix(a[4], c[4], t) + dv * offset;
      for (let i = y * WIDTH + left, end = y * WIDTH + right; i < end; i++, inv += dx, u += du, v += dv) {
        if (inv <= this.depth[i]) continue;
        const d = 1 / inv;
        const texel = texture[(((v * d) & 127) << 7) | ((u * d) & 127)];
        if (!texel) continue;
        const haze = Math.min(31, Math.max(0, (d - this.hazeStart) * this.air.hazeRate)) | 0;
        const detail = texture === solid.pixels || texel < 10 || texel > 22 ? 1 : Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
        this.pixels[i] = colours[(haze << 5) | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
        this.depth[i] = inv;
        this.materials[i] = surface;
      }
    }
  }
}
