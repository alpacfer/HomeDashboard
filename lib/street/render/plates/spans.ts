// A flat face onto the pixels, for a camera that moves. `Raster.cover` divides
// for every pixel, which is right to the last one and the dearest thing the
// stick's processor can be asked for. Here a stretch of sixteen shares one
// division, and what lies between is taken to be even. A row of level ground is one
// stretch, but only if its texture is then nowhere out of place: `HARDLY` says how.
import { ALL } from '../fades';
import { NEAR } from '../lens';

// Pixels that share a division, and the bits of a texel's fraction.
const STRETCH = 16, BITS = 12, ONE = 1 << BITS;
// The most that nearness may change along a row that is one stretch, as a part of it. And that
// times the texels it runs over: a quarter of this is how far the texture is off at the most.
// Ground that is almost level is not level enough. The place on a texture counts from the
// middle of the world, so what is a hundredth out there is a paving stone.
const HARDLY = 0.02, ASTRAY = 0.25;

// Everything a face is drawn with. One object, filled anew for each face, because
// a dozen numbers handed to a function are a dozen numbers made.
export const brush = {
  pixels: new Uint32Array(0) as Uint32Array,
  depth: new Float32Array(0) as Float32Array,
  marks: new Uint8Array(0) as Uint8Array,
  width: 0,
  height: 0,
  focal: 1,
  hazeStart: 0,
  hazeRate: 0,
  ramp: new Uint32Array(1024) as Uint32Array,
  // Undefined for a plain face, whose shade is then `level`.
  texels: undefined as Uint8Array | undefined,
  tones: new Uint8Array(0) as Uint8Array,
  // Where in `tones` the shade of this face begins.
  shade: 0,
  level: 16,
  holes: false,
  mark: 0,
  // The farthest thing in every 8 x 8 pixels, once there is enough in the picture to hide
  // anything: a face behind that is not begun.
  farthest: undefined as Float32Array | undefined,
  // Which dots of every 4 x 4 are drawn, a bit each: see ../fades. Then those of this row.
  dots: ALL,
  row: 15,
};

// The corners in camera space: across, down, ahead, and on the texture. The near
// plane may add one.
export const across = new Float64Array(12), down = new Float64Array(12), ahead = new Float64Array(12);
export const texU = new Float64Array(12), texV = new Float64Array(12);
// The same on the screen, after clipping.
const col = new Float64Array(12), row = new Float64Array(12);
let sides = 0;

// Cut off what is nearer than NEAR and put the rest on the screen. Says whether any
// is left.
export function project(count: number) {
  const { width, height, focal } = brush, midX = width / 2, midY = height / 2;
  let n = 0;
  for (let b = 0, a = count - 1; b < count; a = b++) {
    const before = ahead[a], here = ahead[b];
    if (before < NEAR !== here < NEAR) {
      const t = (NEAR - before) / (here - before), scale = focal / NEAR;
      col[n] = midX + (across[a] + (across[b] - across[a]) * t) * scale;
      row[n++] = midY + (down[a] + (down[b] - down[a]) * t) * scale;
    }
    if (here < NEAR) continue;
    const scale = focal / here;
    col[n] = midX + across[b] * scale;
    row[n++] = midY + down[b] * scale;
  }
  sides = n;
  return n > 2;
}

// Over the picture, nearness and place on the texture times nearness change evenly:
// so much a column, so much a row, and so much in the middle.
const plane = new Float64Array(9);
// What a row is handed: how near its first pixel is, and how far it is from the middle.
// As plain numbers they would be a new object for every row, half a megabyte a plate.
const line = new Float64Array(2);
// Worked out in camera space from three of the corners. Nothing is lost to a corner
// behind the camera, as it is when they come from the screen.
export function lay(a: number, b: number, c: number) {
  const ax = across[a], ay = down[a], az = ahead[a];
  const px = across[b] - ax, py = down[b] - ay, pz = ahead[b] - az;
  const qx = across[c] - ax, qy = down[c] - ay, qz = ahead[c] - az;
  const nx = py * qz - pz * qy, ny = pz * qx - px * qz, nz = px * qy - py * qx;
  const off = nx * ax + ny * ay + nz * az, size = nx * nx + ny * ny + nz * nz;
  // Seen exactly from the side.
  if (off * off < 1e-10 * size || size === 0) return false;
  const over = 1 / off, per = 1 / brush.focal;
  const ix = nx * over, iy = ny * over, iz = nz * over;
  plane[0] = ix * per;
  plane[1] = iy * per;
  plane[2] = iz;
  if (!brush.texels) return true;
  const share = 1 / size;
  // Along the face, square to each of the two sides.
  const ex = (qy * nz - qz * ny) * share, ey = (qz * nx - qx * nz) * share, ez = (qx * ny - qy * nx) * share;
  const fx = (ny * pz - nz * py) * share, fy = (nz * px - nx * pz) * share, fz = (nx * py - ny * px) * share;
  for (let k = 3; k < 9; k += 3) {
    const from = k === 3 ? texU : texV, start = from[a], p = from[b] - start, q = from[c] - start;
    const gx = p * ex + q * fx, gy = p * ey + q * fy, gz = p * ez + q * fz;
    const rest = start - gx * ax - gy * ay - gz * az;
    plane[k] = (gx + rest * ix) * per;
    plane[k + 1] = (gy + rest * iy) * per;
    plane[k + 2] = gz + rest * iz;
  }
  return true;
}

// Fill what `project` left, with the plane that `lay` found.
export function fill() {
  const n = sides, { width, height } = brush;
  let top = 0, high = row[0], low = high, west = col[0], east = west;
  for (let i = 1; i < n; i++) {
    const x = col[i], y = row[i];
    if (y < high) {
      high = y;
      top = i;
    }
    if (y > low) low = y;
    if (x < west) west = x;
    if (x > east) east = x;
  }
  const y0 = high <= 0.5 ? 0 : Math.ceil(high - 0.5) | 0, y1 = low >= height ? height : Math.ceil(low - 0.5) | 0;
  if (y0 >= y1 || east <= 0.5 || west >= width - 0.5 || Math.ceil(west - 0.5) >= Math.ceil(east - 0.5)) return;
  const dx = plane[0], base = plane[2] - (width / 2 - 0.5) * dx;
  if (brush.farthest && behind(brush.farthest, west, east, y0, y1)) return;
  let i = top, j = top, iEnd = -Infinity, jEnd = -Infinity;
  let ix = 0, iy = 0, iTurn = 0, jx = 0, jy = 0, jTurn = 0;
  for (let y = y0; y < y1; y++) {
    const middle = y + 0.5;
    while (iEnd <= middle) {
      const from = i;
      i = i + 1 === n ? 0 : i + 1;
      ix = col[from];
      iy = row[from];
      iEnd = row[i];
      if (iEnd > middle) iTurn = (col[i] - ix) / (iEnd - iy);
    }
    while (jEnd <= middle) {
      const from = j;
      j = (j || n) - 1;
      jx = col[from];
      jy = row[from];
      jEnd = row[j];
      if (jEnd > middle) jTurn = (col[j] - jx) / (jEnd - jy);
    }
    const one = ix + (middle - iy) * iTurn, other = jx + (middle - jy) * jTurn;
    const left = one < other ? one : other, right = one < other ? other : one;
    const first = left <= 0.5 ? 0 : Math.ceil(left - 0.5) | 0, last = right >= width ? width : Math.ceil(right - 0.5) | 0;
    if (first >= last) continue;
    const drop = middle - height / 2;
    line[0] = base + drop * plane[1] + first * dx;
    line[1] = drop;
    brush.row = (brush.dots >> ((y & 3) << 2)) & 15;
    span(y * width + first, y * width + last, first);
  }
}

// Whether all of a face is behind what is there already, by the tiles that the box around it
// touches. Nearness changes evenly, so it is greatest in one of the corners of that box.
function behind(farthest: Float32Array, west: number, east: number, y0: number, y1: number) {
  const { width, height } = brush, dx = plane[0], dy = plane[1];
  const left = west > 0 ? west : 0, right = east < width ? east : width;
  // Room for roundoff.
  const nearest = (plane[2] + ((dx > 0 ? right : left) - width / 2) * dx + ((dy > 0 ? y1 : y0) - height / 2) * dy) * 1.000001;
  const tiles = width >> 3, x0 = left >> 3, x1 = (right < width ? right : width - 1) >> 3;
  for (let y = y0 >> 3; y <= (y1 - 1) >> 3; y++) for (let x = x0; x <= x1; x++) if (farthest[y * tiles + x] <= nearest) return false;
  return true;
}

// One row of it. `inv` is the nearness at the pixel it has come to.
function span(at: number, end: number, first: number) {
  const { depth, texels } = brush, dx = plane[0], drop = line[1];
  let inv = line[0];
  // What is in front of it already, at either end.
  while (at < end && inv <= depth[at]) {
    at++;
    first++;
    inv += dx;
  }
  if (at === end) return;
  if (inv <= 0) return;
  // A level road or roof is as far away along all of a row.
  const { hazeStart, hazeRate } = brush;
  if (!texels) {
    line[0] = inv;
    return plain(at, end, dx * dx * 1e10 < inv * inv);
  }
  const { pixels, marks, ramp, tones, shade, mark, row, width } = brush, one = ONE, holes = brush.holes || row !== 15;
  const du = plane[3], dv = plane[6], off = first + 0.5 - width / 2;
  let s = plane[5] + drop * plane[4] + off * du, r = plane[8] + drop * plane[7] + off * dv;
  let d = 1 / inv, u = s * d, v = r * d;
  let stretch = STRETCH;
  const all = end - at, turn = Math.abs(dx * all * d);
  if (all > STRETCH && turn < HARDLY) {
    const last = 1 / (inv + dx * all), wide = Math.abs((s + du * all) * last - u) + Math.abs((r + dv * all) * last - v);
    if (wide * turn < ASTRAY) stretch = all;
  }
  while (at < end) {
    const stop = at + stretch < end ? at + stretch : end, n = stop - at;
    // Haze and faded detail are those of the middle of the stretch.
    const next = inv + dx * n, far = next > 1e-4 ? 1 / next : 1e4;
    s += du * n;
    r += dv * n;
    const u2 = s * far, v2 = r * far, mean = (d + far) / 2;
    const haze = (mean - hazeStart) * hazeRate, band = (haze <= 0 ? 0 : haze >= 31 ? 31 : haze | 0) << 5;
    const fade = 1.3 - mean * 0.014, tone = shade | ((fade >= 1 ? 7 : fade <= 0.22 ? 0 : ((fade - 0.22) * 8.97 + 0.5) | 0) << 5);
    const share = one / n, su = ((u2 - u) * share) | 0, sv = ((v2 - v) * share) | 0;
    let tu = (u * one) | 0, tv = (v * one) | 0;
    if (holes) {
      for (; at < stop; at++, inv += dx, tu = (tu + su) | 0, tv = (tv + sv) | 0) {
        if (inv <= depth[at]) continue;
        const texel = texels[((tv >> 5) & 0x3f80) | ((tu >> 12) & 127)];
        if (!texel || !((row >> (at & 3)) & 1)) continue;
        pixels[at] = ramp[band | tones[tone | texel]];
        depth[at] = inv;
        marks[at] = mark;
      }
    } else {
      for (; at < stop; at++, inv += dx, tu = (tu + su) | 0, tv = (tv + sv) | 0) {
        if (inv <= depth[at]) continue;
        pixels[at] = ramp[band | tones[tone | texels[((tv >> 5) & 0x3f80) | ((tu >> 12) & 127)]]];
        depth[at] = inv;
        marks[at] = mark;
      }
    }
    inv = next;
    d = far;
    u = u2;
    v = v2;
  }
}

function plain(at: number, end: number, steady: boolean) {
  const { depth, pixels, marks, ramp, level, mark, row, hazeStart, hazeRate } = brush, dx = plane[0], stretch = steady ? end - at : STRETCH;
  let inv = line[0];
  while (at < end) {
    const stop = at + stretch < end ? at + stretch : end, n = stop - at, next = inv + dx * n, mean = (inv + next) / 2;
    const haze = mean > 1e-4 ? (1 / mean - hazeStart) * hazeRate : 31;
    const colour = ramp[((haze <= 0 ? 0 : haze >= 31 ? 31 : haze | 0) << 5) | level];
    for (; at < stop; at++, inv += dx) {
      if (inv <= depth[at] || !((row >> (at & 3)) & 1)) continue;
      pixels[at] = colour;
      depth[at] = inv;
      marks[at] = mark;
    }
    inv = next;
  }
}
