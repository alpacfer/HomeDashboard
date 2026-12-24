// Small software rasterizer. Camera-space clipping precedes projection.
// Inverse depth, u/depth and v/depth are linear across each screen triangle.
import { streetColour } from '@/lib/shared/tv-art';
import type { Air } from '@/lib/street/weather';
import { NEAR, type Lens } from './lens';
import { solid, type Face, type Vertex } from './mesh';

// Marks the pixels of an actor among the surface IDs of the block, none of
// which collect rain or snow. Read it into a local before a loop over pixels:
// an import is looked up again each time round.
export const ACTOR = 255;
// The corners of the face on its way to the screen. Fill them, then call
// `project` with camera space in them, or `polygon` with the screen.
// Distant wheel silhouettes use a single convex octagon.
export const scratch: Vertex[] = Array.from({ length: 8 }, () => [0, 0, 0, 0, 0]);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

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

// The ramp of every colour seen so far, under one sky. Every raster of a view
// draws with the same ones.
export class Shades {
  private readonly ramps = new Map<number, Uint32Array>();

  constructor(public air: Air) {}

  // Another sky tints every colour and mixes in another haze.
  recolour(air: Air) {
    this.air = air;
    this.ramps.clear();
  }

  of(colour: number) {
    let colours = this.ramps.get(colour);
    if (!colours) this.ramps.set(colour, (colours = ramp(colour, this.air)));
    return colours;
  }
}

export class Raster {
  // Nearness, 1 over the distance ahead. Nothing at all is 0.
  readonly depth: Float32Array;
  // The surface ID of the face at each pixel, or ACTOR.
  readonly materials: Uint8Array;
  // Where the haze begins for this shot.
  hazeStart = 0;

  constructor(
    readonly lens: Lens,
    readonly pixels: Uint32Array,
    private readonly shades: Shades,
  ) {
    this.depth = new Float32Array(lens.width * lens.height);
    this.materials = new Uint8Array(this.depth.length);
  }

  // Clip and project the corners in scratch, then draw them.
  project(face: Face, count: number, near: boolean, surface: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL } = this.lens;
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

  polygon(points: Vertex[], n: number, face: Face, surface: number) {
    const colours = this.shades.of(face.colour);
    if (n === 2) this.wire(points[0], points[1], colours, surface);
    for (let i = 2; i < n; i++) this.triangle(points[0], points[i - 1], points[i], face, colours, surface);
  }

  private wire(a: Vertex, b: Vertex, colours: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT } = this.lens;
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
      const haze = Math.min(31, Math.max(0, (1 / inv - this.hazeStart) * this.shades.air.hazeRate)) | 0;
      this.pixels[at] = colours[(haze << 5) | 16];
      this.depth[at] = inv;
      this.materials[at] = surface;
    }
  }

  private triangle(a: Vertex, b: Vertex, c: Vertex, face: Face, colours: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT, zoom } = this.lens;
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
    const texture = zoom === 2 && face.texture.coarse ? face.texture.coarse : face.texture.pixels,
      shade = face.shade;
    const flat = texture === solid.pixels;
    const level = Math.min(31, 16 * shade + 0.5) | 0;
    const start = this.hazeStart, rate = this.shades.air.hazeRate;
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
