// Small software rasterizer. Camera-space clipping precedes projection.
// Inverse depth, u/depth and v/depth are linear across each screen triangle.
//
// Nothing here makes an object or hands a fraction to another function, which
// JavaScript does by making one: a corner is a slot in `slots`, and a number.
import { streetColour } from '@/lib/shared/tv-art';
import type { Air } from '@/lib/street/weather';
import { ALL } from './fades';
import { NEAR, type Lens } from './lens';
import { solid, type Face, type Lettering } from './mesh';

// Marks the pixels of an actor among the surface IDs of the block, none of
// which collect rain or snow. Read it into a local before a loop over pixels:
// an import is looked up again each time round.
export const ACTOR = 255;
// Every mark of an actor has the highest bit of its byte and no surface has, so that four
// pixels without any can be told at a glance and passed over: the same bit four times.
export const ANY = 0x80808080 | 0;
// But one that the light of the place makes no difference to has not: see ./reach.
export const PLAIN = ACTOR & 127;

// The corners on their way to the screen. The first eight slots are the face
// being drawn: distant wheel silhouettes use a single convex octagon. Then come
// what clipping leaves of it, the corners a group of faces shares, and, for as
// many as there are, the middles of those groups. See ./pack and ./actors.
export const CLIPPED = 8, OWN = 24, MIDDLES = 48;
const room = (count: number) => ({
  // Across and down, in pixels, and 1 over the distance ahead. Before
  // `project` they are metres in camera space, with the distance itself.
  x: new Float64Array(count),
  y: new Float64Array(count),
  w: new Float64Array(count),
  // Where on the texture, times w. Only read where there is a texture.
  u: new Float64Array(count),
  v: new Float64Array(count),
  // How far into the haze: a step for each of its 31 shades.
  haze: new Float64Array(count),
  // The first pixel centre at or after it: the row, 16 bits up, and the column.
  cell: new Int32Array(count),
});
export let slots = room(MIDDLES + 128);
export function makeRoom(count: number) {
  if (slots.x.length < count) slots = room(count * 2);
}
// The slots of the corners of the face to fill, in the order they go round it.
export const ring = new Int32Array(8);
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

// Every colour of every mesh by a number of its own, small enough to look its
// ramp up in a list.
const inks = new Map<number, number>(), colours: number[] = [];
export function inkOf(colour: number) {
  let ink = inks.get(colour);
  if (ink === undefined) inks.set(colour, (ink = colours.push(colour) - 1));
  return ink;
}

// The ramp of every colour seen so far, under one sky. Every raster of a view
// draws with the same ones.
export class Shades {
  private ramps: (Uint32Array | undefined)[] = [];

  constructor(public air: Air) {}

  // Another sky tints every colour and mixes in another haze.
  recolour(air: Air) {
    this.air = air;
    this.ramps = [];
  }

  of(ink: number) {
    return this.ramps[ink] ?? this.mix(ink);
  }

  private mix(ink: number) {
    while (this.ramps.length <= ink) this.ramps.push(undefined);
    return (this.ramps[ink] = ramp(colours[ink], this.air));
  }
}

export class Raster {
  // Nearness, 1 over the distance ahead. Nothing at all is 0.
  readonly depth: Float32Array;
  // The surface ID of the face at each pixel, or the mark of an actor.
  readonly materials: Uint8Array;
  // The same, four at a time: see ANY.
  readonly fours: Int32Array;
  // Where the haze begins for this shot.
  hazeStart = 0;
  // Which dots of every 4 x 4 are drawn: see ./fades. All of them, but for things that come
  // or go.
  dots = ALL;
  // The columns of each row that an actor may have been drawn in: from, and to.
  // Lighting them looks nowhere else.
  readonly lefts: Int16Array;
  readonly rights: Int16Array;

  constructor(
    readonly lens: Lens,
    readonly pixels: Uint32Array,
    readonly shades: Shades,
    // What marks the pixels of the actors in it.
    readonly actor = ACTOR,
    // The memory of a picture that is there already.
    depth: Float32Array = new Float32Array(lens.width * lens.height),
    materials: Uint8Array = new Uint8Array(depth.length),
  ) {
    this.depth = depth;
    this.materials = materials;
    this.fours = new Int32Array(materials.buffer, materials.byteOffset, materials.length >> 2);
    this.lefts = new Int16Array(lens.height);
    this.rights = new Int16Array(lens.height);
  }

  // Start again from a picture without actors.
  reset(depth: Float32Array, materials: Uint8Array) {
    this.depth.set(depth);
    this.materials.set(materials);
    this.untouched();
  }

  // No actor has been drawn yet.
  untouched() {
    this.lefts.fill(this.lens.width);
    this.rights.fill(0);
  }

  // Clip and project the face in the first slots, in camera space, then draw it. The
  // ramp is that of its colour, which an actor may have dyed. Says how many corners are
  // left, from the first slot on or, when `near`, from CLIPPED.
  project(face: Face, count: number, near: boolean, ramp: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT, focal: FOCAL } = this.lens, { x, y, w, u, v, haze } = slots;
    const start = this.hazeStart, rate = this.shades.air.hazeRate;
    const first = near ? CLIPPED : 0, n = near ? clip(count) : count;
    for (let i = first; i < first + n; i++) {
      const d = w[i], inv = 1 / d;
      x[i] = WIDTH / 2 + x[i] * FOCAL * inv;
      y[i] = HEIGHT / 2 + y[i] * FOCAL * inv;
      w[i] = inv;
      u[i] *= inv;
      v[i] *= inv;
      haze[i] = (d - start) * rate;
    }
    this.polygon(first, n, face, ramp, surface);
    return n;
  }

  // Draw the face in the slots from `first` on, in pixels.
  polygon(first: number, n: number, face: Face, ramp: Uint32Array, surface: number) {
    const { texture } = face;
    if (n === 2) return this.wire(first, first + 1, ramp, surface);
    const texels = texture.words && n === 4 ? legible(first, texture.words) :
      this.lens.zoom === 2 && texture.coarse ? texture.coarse : texture.pixels;
    if (texels === solid.pixels) {
      const level = Math.min(31, 16 * face.shade + 0.5) | 0;
      ring[0] = first;
      for (let i = 2; i < n; i++) {
        ring[1] = first + i - 1;
        ring[2] = first + i;
        this.fill(3, ramp, level, surface);
      }
    } else for (let i = 2; i < n; i++) this.cover(first, first + i - 1, first + i, texels, face, ramp, surface);
  }

  wire(a: number, b: number, ramp: Uint32Array, surface: number) {
    const { width: WIDTH, height: HEIGHT } = this.lens, { x, y, w } = slots;
    const dx = x[b] - x[a],
      dy = y[b] - y[a];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        col = Math.floor(x[a] + dx * t),
        row = Math.floor(y[a] + dy * t);
      if (col < 0 || row < 0 || col >= WIDTH || row >= HEIGHT) continue;
      const at = row * WIDTH + col,
        inv = mix(w[a], w[b], t);
      if (inv <= this.depth[at] || !((this.dots >> (((row & 3) << 2) | (col & 3))) & 1)) continue;
      const haze = Math.min(31, Math.max(0, (1 / inv - this.hazeStart) * this.shades.air.hazeRate)) | 0;
      this.pixels[at] = ramp[(haze << 5) | 16];
      this.depth[at] = inv;
      this.materials[at] = surface;
    }
  }

  // A flat convex face of one shade, its `n` corners listed in `ring`. Most of
  // what moves is made of these, a few pixels each, so the work is in getting to
  // the first pixel: one division for the plane, one for each edge that is
  // followed and none for a row.
  fill(n: number, ramp: Uint32Array, level: number, surface: number) {
    const { x, y, w, haze } = slots, { width: WIDTH, height: HEIGHT } = this.lens;
    const a = ring[0], ax = x[a], ay = y[a], aw = w[a];
    let top = 0, high = ay, low = ay, left = ax, right = ax, near = haze[a], far = near;
    for (let i = 1; i < n; i++) {
      const at = ring[i], px = x[at], py = y[at], h = haze[at];
      if (py < high) {
        high = py;
        top = i;
      }
      if (py > low) low = py;
      if (px < left) left = px;
      if (px > right) right = px;
      if (h < near) near = h;
      if (h > far) far = h;
    }
    const y0 = Math.max(0, Math.ceil(high - 0.5)) | 0,
      y1 = Math.min(HEIGHT, Math.ceil(low - 0.5)) | 0;
    // Slender distant details can cover many rows but no pixel centres.
    if (y0 >= y1 || Math.ceil(left - 0.5) >= Math.ceil(right - 0.5)) return;
    // How nearness changes across and down, from two diagonals or two sides.
    const b = ring[1], c = ring[2], d = n > 3 ? ring[3] : b, e = n > 3 ? b : a;
    const px = x[c] - ax, py = y[c] - ay, pw = w[c] - aw, qx = x[d] - x[e], qy = y[d] - y[e], qw = w[d] - w[e];
    const twice = px * qy - py * qx;
    if (Math.abs(twice) < 0.00001 * (low - high)) return;
    const over = 1 / twice, dx = (pw * qy - py * qw) * over, dy = (px * qw - pw * qx) * over;
    // All of it is in one band of haze if its corners are. Leave a margin for
    // scanline roundoff.
    const band = Math.min(31, Math.max(0, near - 1e-6)) | 0, even = band === (Math.min(31, Math.max(0, far + 1e-6)) | 0);
    const colour = ramp[(band << 5) | level];
    const { depth, pixels, materials, dots } = this;
    const start = this.hazeStart, rate = this.shades.air.hazeRate;
    // From the highest corner one side goes round forwards, the other backwards.
    let i = top, j = top, iEnd = -Infinity, jEnd = -Infinity;
    let ix = 0, iy = 0, iTurn = 0, jx = 0, jy = 0, jTurn = 0;
    for (let row = y0; row < y1; row++) {
      const middle = row + 0.5;
      while (iEnd <= middle) {
        const from = ring[i], to = ring[(i = i + 1 === n ? 0 : i + 1)];
        ix = x[from];
        iy = y[from];
        iEnd = y[to];
        if (iEnd > middle) iTurn = (x[to] - ix) * (1 / (iEnd - iy));
      }
      while (jEnd <= middle) {
        const from = ring[j], to = ring[(j = (j || n) - 1)];
        jx = x[from];
        jy = y[from];
        jEnd = y[to];
        if (jEnd > middle) jTurn = (x[to] - jx) * (1 / (jEnd - jy));
      }
      const one = ix + (middle - iy) * iTurn, other = jx + (middle - jy) * jTurn;
      const first = Math.max(0, Math.ceil(Math.min(one, other) - 0.5)) | 0,
        last = Math.min(WIDTH, Math.ceil(Math.max(one, other) - 0.5)) | 0;
      if (first >= last) continue;
      let inv = aw + (middle - ay) * dy + (first + 0.5 - ax) * dx;
      if (dots !== ALL) {
        const some = (dots >> ((row & 3) << 2)) & 15;
        for (let i = row * WIDTH + first, end = row * WIDTH + last; i < end; i++, inv += dx) {
          if (inv <= depth[i] || !((some >> (i & 3)) & 1)) continue;
          pixels[i] = ramp[(Math.min(31, Math.max(0, (1 / inv - start) * rate)) << 5) | level];
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      if (even) {
        for (let i = row * WIDTH + first, end = row * WIDTH + last; i < end; i++, inv += dx) {
          if (inv <= depth[i]) continue;
          pixels[i] = colour;
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      for (let i = row * WIDTH + first, end = row * WIDTH + last; i < end; i++, inv += dx) {
        if (inv <= depth[i]) continue;
        const haze = Math.min(31, Math.max(0, (1 / inv - start) * rate)) | 0;
        pixels[i] = ramp[(haze << 5) | level];
        depth[i] = inv;
        materials[i] = surface;
      }
    }
  }

  // A triangle with a texture on it.
  private cover(a: number, b: number, c: number, texels: Uint8Array, face: Face, ramp: Uint32Array, surface: number) {
    const { x, y, w, u, v } = slots;
    if (y[b] < y[a]) {
      const swap = a;
      a = b;
      b = swap;
    }
    if (y[c] < y[a]) {
      const swap = a;
      a = c;
      c = swap;
    }
    if (y[c] < y[b]) {
      const swap = b;
      b = c;
      c = swap;
    }
    const { width: WIDTH, height: HEIGHT } = this.lens;
    const ay = y[a], by = y[b], cy = y[c];
    const y0 = Math.max(0, Math.ceil(ay - 0.5)) | 0,
      y1 = Math.min(HEIGHT, Math.ceil(cy - 0.5)) | 0;
    if (y0 >= y1) return;
    const ax = x[a], bx = x[b], cx = x[c];
    if (Math.ceil(Math.min(ax, bx, cx) - 0.5) >= Math.ceil(Math.max(ax, bx, cx) - 0.5)) return;
    const { depth, pixels, materials, dots } = this;
    const dy = cy - ay,
      k = (by - ay) / dy,
      width = bx - mix(ax, cx, k);
    if (Math.abs(width) < 0.00001) return;
    const aw = w[a], cw = w[c], au = u[a], cu = u[c], av = v[a], cv = v[c];
    const dw = (w[b] - mix(aw, cw, k)) / width;
    const du = (u[b] - mix(au, cu, k)) / width,
      dv = (v[b] - mix(av, cv, k)) / width;
    const { shade } = face;
    const start = this.hazeStart, rate = this.shades.air.hazeRate;
    for (let row = y0; row < y1; row++) {
      const py = row + 0.5,
        t = (py - ay) / dy,
        edge = mix(ax, cx, t);
      const other = py < by ? mix(ax, bx, (py - ay) / (by - ay)) : mix(bx, cx, (py - by) / (cy - by));
      const left = Math.max(0, Math.ceil(Math.min(edge, other) - 0.5)) | 0,
        right = Math.min(WIDTH, Math.ceil(Math.max(edge, other) - 0.5)) | 0;
      if (left >= right) continue;
      const offset = left + 0.5 - edge;
      let inv = mix(aw, cw, t) + dw * offset;
      let s = mix(au, cu, t) + du * offset,
        r = mix(av, cv, t) + dv * offset;
      if (dots !== ALL) {
        const some = (dots >> ((row & 3) << 2)) & 15;
        for (let i = row * WIDTH + left, end = row * WIDTH + right; i < end; i++, inv += dw, s += du, r += dv) {
          if (inv <= depth[i] || !((some >> (i & 3)) & 1)) continue;
          const d = 1 / inv, texel = texels[(((r * d) & 127) << 7) | ((s * d) & 127)];
          if (!texel) continue;
          const detail = texel < 10 || texel > 22 ? 1 : Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
          pixels[i] = ramp[(Math.min(31, Math.max(0, (d - start) * rate)) << 5) | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      // Wide road and roof spans often have exactly constant depth. Test
      // the actual increment so even a slight slope keeps full perspective.
      if (right - left >= 16 && inv + dw === inv) {
        const d = 1 / inv;
        const fog = Math.min(31, Math.max(0, (d - start) * rate)) << 5;
        const fade = Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
        if (fade === 1 && shade === 1) {
          for (let i = row * WIDTH + left, end = row * WIDTH + right; i < end; i++, s += du, r += dv) {
            if (inv <= depth[i]) continue;
            const texel = texels[(((r * d) & 127) << 7) | ((s * d) & 127)];
            if (!texel) continue;
            pixels[i] = ramp[fog | Math.min(31, texel)];
            depth[i] = inv;
            materials[i] = surface;
          }
          continue;
        }
        for (let i = row * WIDTH + left, end = row * WIDTH + right; i < end; i++, s += du, r += dv) {
          if (inv <= depth[i]) continue;
          const texel = texels[(((r * d) & 127) << 7) | ((s * d) & 127)];
          if (!texel) continue;
          const detail = texel < 10 || texel > 22 ? 1 : fade;
          pixels[i] = ramp[fog | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
          depth[i] = inv;
          materials[i] = surface;
        }
        continue;
      }
      for (let i = row * WIDTH + left, end = row * WIDTH + right; i < end; i++, inv += dw, s += du, r += dv) {
        if (inv <= depth[i]) continue;
        const d = 1 / inv;
        const texel = texels[(((r * d) & 127) << 7) | ((s * d) & 127)];
        if (!texel) continue;
        const haze = Math.min(31, Math.max(0, (d - start) * rate)) | 0;
        const detail =
          texel < 10 || texel > 22 ? 1 : Math.max(0.22, Math.min(1, 1.3 - d * 0.014));
        pixels[i] = ramp[(haze << 5) | Math.min(31, (16 + (texel - 16) * detail) * shade + 0.5)];
        depth[i] = inv;
        materials[i] = surface;
      }
    }
  }
}

// Which lettering a sign has room for on the screen, give or take a column. Seven
// rows of letters on five rows of pixels are neither letters nor a sign. The side
// that is further off decides, because that is where columns go missing.
function legible(first: number, words: readonly Lettering[]) {
  const { x, y } = slots, b = first + 1, c = first + 2, d = first + 3;
  const across = Math.min(Math.hypot(x[b] - x[first], y[b] - y[first]), Math.hypot(x[c] - x[d], y[c] - y[d]));
  const down = Math.min(Math.hypot(x[d] - x[first], y[d] - y[first]), Math.hypot(x[c] - x[b], y[c] - y[b]));
  let i = 0;
  while (i < words.length - 1 && (across < words[i].columns * 0.94 || down < words[i].rows * 0.86)) i++;
  return words[i].pixels;
}

// Cut off what is nearer than NEAR. From the first slots to CLIPPED.
function clip(count: number) {
  const { x, y, w, u, v } = slots;
  let n = CLIPPED;
  for (let b = 0, a = count - 1; b < count; a = b++) {
    if (w[a] < NEAR !== w[b] < NEAR) {
      const t = (NEAR - w[a]) / (w[b] - w[a]);
      x[n] = mix(x[a], x[b], t);
      y[n] = mix(y[a], y[b], t);
      w[n] = NEAR;
      u[n] = mix(u[a], u[b], t);
      v[n++] = mix(v[a], v[b], t);
    }
    if (w[b] < NEAR) continue;
    x[n] = x[b];
    y[n] = y[b];
    w[n] = w[b];
    u[n] = u[b];
    v[n++] = v[b];
  }
  return n - CLIPPED;
}
