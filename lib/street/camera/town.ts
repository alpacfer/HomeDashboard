// What a camera must not run into past the edge of the square. The maps are pages like
// those of the sun (see lib/street/render/pages.ts), made from the parts of the town when
// somebody first asks about a place, and forgotten when there are too many of them.
import { flat, type Land } from '@/lib/street/land';
import { FINE as STEPS, NOTHING, ORIGIN, outskirts, PAGE, Pages, Parts, type Mesh, type Packed } from '@/lib/street/render';

// Whoever has the parts already, as the view does.
export type Loader = { readonly parts?: Parts };

// Nothing smaller than this is in the way, and this much is left above and below.
export const SMALL = 0.7, SKIN = 0.2;
// Whether a face is steep enough to be a wall, from where two of its sides go. A slope is a
// roof or a road.
export function upright(ux: number, uy: number, uz: number, vx: number, vy: number, vz: number) {
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  return Math.abs(ny) <= 0.6 * Math.hypot(nx, ny, nz);
}

// Cells to a metre. The map of what stands up has two rows for each: how high something
// reaches there, and how low, upside down, so that it is the highest number that counts in
// both. The other one says how high the town is.
const FINE = 2;
const WIDE = PAGE / FINE, DEEP = WIDE / 2;
// Pages of each: 32 x 16 m and 32 x 32 m, of 8 kB. A larger one would be too much work for
// one frame.
const WALLS = 96, TOPS = 64;
// A house of the town may stand this far over the edge.
const OVER = 15;
// What is no higher than this above the land is the ground, and that is known without a map.
const GROUND = 0.5;
// How far around a camera to be ready.
const AROUND = 36;

export class TownClearance {
  // West of here the town has something to say.
  readonly edge: number;
  private readonly walls = new Pages(FINE, WALLS, NOTHING, (u, v, cells) => this.stand(u, v, cells));
  private readonly tops = new Pages(FINE, TOPS, NOTHING, (u, v, cells) => this.cover(u, v, cells));
  private readonly loader: Loader;
  private readonly land: Land;

  constructor(mesh: Mesh, loader?: Loader) {
    this.edge = mesh.beyond!.edge + OVER;
    this.land = mesh.land ?? flat;
    this.loader = loader ?? { parts: new Parts([outskirts(mesh), mesh.beyond!], this.land) };
  }

  // One page on each call.
  tend(x: number, z: number) {
    if (x - AROUND > this.edge) return;
    const page = (v: number, side: number) => Math.floor(v / side) + ORIGIN / PAGE;
    for (const [pages, wide, deep] of [[this.walls, WIDE, DEEP], [this.tops, WIDE, WIDE]] as const)
      for (let j = page(z - AROUND, deep); j <= page(z + AROUND, deep); j++) for (let i = page(x - AROUND, wide); i <= page(Math.min(this.edge, x + AROUND), wide); i++)
        if (!pages.has(i, j)) {
          pages.make(i, j);
          return;
        }
  }

  stands(x: number, z: number, y: number) {
    const u = Math.floor(x * FINE) + ORIGIN, v = Math.floor(z * FINE) * 2 + ORIGIN, high = this.walls.at(u, v);
    return high !== NOTHING && y * STEPS < high + SKIN * STEPS && y * STEPS > -this.walls.at(u, v + 1) - SKIN * STEPS;
  }

  roof(x: number, z: number, r: number) {
    let y = -Infinity;
    const cell = (v: number) => Math.floor(v * FINE) + ORIGIN;
    for (let v = cell(z - r); v <= cell(z + r); v++) for (let u = cell(x - r), last = cell(Math.min(this.edge, x + r)); u <= last; u++) {
      const top = this.tops.at(u, v);
      if (top > y) y = top;
    }
    return y === NOTHING ? -Infinity : y / STEPS;
  }

  get bytes() {
    return this.walls.bytes + this.tops.bytes;
  }

  // Every face near a piece of ground, with the numbers of its first corner and the one
  // after its last.
  private faces(west: number, east: number, north: number, south: number, see: (pack: Packed, from: number, to: number) => void) {
    const { parts } = this.loader;
    if (!parts) return;
    for (let layer = 0; layer < parts.layers.length; layer++) {
      if (parts.layers[layer].reach !== undefined) continue;
      for (const key of parts.over(layer, west, east, north, south)) {
        const { pack } = parts.whole(key), { spheres, groups, starts, faces } = pack;
        for (let group = 0; group < groups; group++) {
          const at = group * 4, r = spheres[at + 3];
          if (spheres[at] + r < west || spheres[at] - r > east || spheres[at + 2] + r < north || spheres[at + 2] - r > south) continue;
          for (let face = group * 16, end = Math.min(faces, face + 16); face < end; face++) see(pack, starts[face] * 5, starts[face + 1] * 5);
        }
      }
    }
  }

  private stand(u: number, v: number, cells: Float32Array) {
    const west = u / FINE, north = v / FINE / 2;
    let any = false;
    this.faces(west, west + WIDE, north, north + DEEP, ({ corners: c }, from, to) => {
      // Two points are a wire or a thin post, which passes in a blink.
      if (to - from < 15) return;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = from; i < to; i += 5) {
        x0 = Math.min(x0, c[i]);
        x1 = Math.max(x1, c[i]);
        y0 = Math.min(y0, c[i + 1]);
        y1 = Math.max(y1, c[i + 1]);
        z0 = Math.min(z0, c[i + 2]);
        z1 = Math.max(z1, c[i + 2]);
      }
      if (x1 < west || x0 > west + WIDE || z1 < north || z0 > north + DEEP || y1 - y0 < SMALL || Math.max(x1 - x0, z1 - z0) < SMALL) return;
      const a = from, b = from + 5, d = from + 10;
      if (!upright(c[b] - c[a], c[b + 1] - c[a + 1], c[b + 2] - c[a + 2], c[d] - c[a], c[d + 1] - c[a + 1], c[d + 2] - c[a + 2])) return;
      // Along every edge, at the height that it has there: the walls go up with the land.
      for (let i = from; i < to; i += 5) {
        const j = i + 5 < to ? i + 5 : from, dx = c[j] - c[i], dy = c[j + 1] - c[i + 1], dz = c[j + 2] - c[i + 2];
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * FINE) + 1;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, across = Math.floor((c[i] + dx * t) * FINE) - u, down = Math.floor((c[i + 2] + dz * t) * FINE) * 2 - v, h = (c[i + 1] + dy * t) * STEPS;
          if (across < 0 || down < 0 || across >= PAGE || down >= PAGE) continue;
          const at = down * PAGE + across;
          if (h > cells[at]) cells[at] = h;
          if (-h > cells[at + PAGE]) cells[at + PAGE] = -h;
          any = true;
        }
      }
    });
    return any;
  }

  private cover(u: number, v: number, cells: Float32Array) {
    const west = u / FINE, north = v / FINE, { land } = this;
    let any = false;
    this.faces(west, west + WIDE, north, north + WIDE, ({ corners: c }, from, to) => {
      let x0 = Infinity, x1 = -Infinity, y = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = from; i < to; i += 5) {
        x0 = Math.min(x0, c[i]);
        x1 = Math.max(x1, c[i]);
        y = Math.max(y, c[i + 1] * STEPS);
        z0 = Math.min(z0, c[i + 2]);
        z1 = Math.max(z1, c[i + 2]);
      }
      const cell = (value: number, first: number) => Math.max(0, Math.min(PAGE - 1, Math.floor(value * FINE) - first));
      if (x1 < west || x0 >= west + WIDE || z1 < north || z0 >= north + WIDE) return;
      let above = false;
      for (let i = from; i < to && !above; i += 5) above = c[i + 1] > land(c[i], c[i + 2]) + GROUND;
      if (!above) return;
      for (let j = cell(z0, v); j <= cell(z1, v); j++) for (let i = cell(x0, u); i <= cell(x1, u); i++) if (y > cells[j * PAGE + i]) cells[j * PAGE + i] = y;
      any = true;
    });
    return any;
  }
}
