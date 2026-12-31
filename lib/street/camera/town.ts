// What a camera must not run into past the edge of the square. The maps are pages like
// those of the sun (see lib/street/render/pages.ts), made from the parts of the town when
// somebody first asks about a place, and forgotten when there are too many of them.
import { flat, type Land } from '@/lib/street/land';
import { FINE as STEPS, NOTHING, ORIGIN, outskirts, PAGE, Pages, Parts, type Mesh, type Packed } from '@/lib/street/render';
import { byRailway, CUTTING, locate, railAt } from '@/lib/street/town/rail';
import { Slender, slender } from './slender';

// Whoever has the parts already, as the view does.
export type Loader = { readonly parts?: Parts };

// Nothing smaller than this is in the way, and this much is left above and below.
export const SMALL = 0.7, SKIN = 0.2;

// Cells to a metre. The map of what is in the way has two rows for each: how high something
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
export const GROUND = 0.5;
// How far around a camera to be ready, and how much of the town may be built for that in a frame.
const AROUND = 46, SPARE = 120;

// A bridge is as low as the street that goes over it, but down on the rails one is under it.
const CROSSES = 3, ROW = 65536;
const bridges = (x: number, z: number, y: number) => x > CUTTING.to && x < CUTTING.from && byRailway(x, z) && y > railAt(locate(x, z).d) + CROSSES;

export class TownClearance {
  // West of here the town has something to say.
  readonly edge: number;
  private readonly walls = new Pages(FINE, WALLS, NOTHING, (u, v, cells) => this.stand(u, v, cells));
  private readonly tops = new Pages(FINE, TOPS, NOTHING, (u, v, cells) => this.cover(u, v, cells));
  private readonly posts = new Slender();
  // How high the bridges are over the rails, by their cells.
  private readonly decks = new Map<number, number>();
  private readonly loader: Loader;
  private readonly land: Land;

  constructor(mesh: Mesh, loader?: Loader) {
    this.edge = mesh.beyond!.edge + OVER;
    this.land = mesh.land ?? flat;
    this.loader = loader ?? { parts: new Parts([outskirts(mesh), mesh.beyond!], this.land) };
  }

  // Tries something out and says what came of it, or nothing if that depends on a place that has
  // not been looked at yet: whoever only wonders is no reason to build a street of houses at once.
  private wonders = false;
  guessed = false;
  trial<T>(work: () => T): T | undefined {
    this.wonders = true;
    this.guessed = false;
    try {
      const result = work();
      return this.guessed ? undefined : result;
    } finally {
      this.wonders = this.guessed = false;
    }
  }
  private at(pages: Pages, u: number, v: number) {
    if (!this.wonders) return pages.at(u, v);
    const cell = pages.peek(u, v);
    this.guessed ||= cell === undefined;
    return cell ?? NOTHING;
  }

  // One page on each call, or a part of what stands on it: the nearest one that is not there.
  tend(x: number, z: number) {
    if (x - AROUND > this.edge) return;
    const page = (v: number, side: number) => Math.floor(v / side) + ORIGIN / PAGE;
    let near = Infinity, west = 0, north = 0, wants: Pages | undefined;
    for (const [pages, wide, deep] of [[this.walls, WIDE, DEEP], [this.tops, WIDE, WIDE]] as const)
      for (let j = page(z - AROUND, deep); j <= page(z + AROUND, deep); j++) for (let i = page(x - AROUND, wide); i <= page(Math.min(this.edge, x + AROUND), wide); i++) {
        if (pages.has(i, j)) continue;
        const u = (i - ORIGIN / PAGE) * wide, v = (j - ORIGIN / PAGE) * deep, far = Math.max(u - x, 0, x - u - wide) + Math.max(v - z, 0, z - v - deep);
        if (far < near) [near, west, north, wants] = [far, u, v, pages];
      }
    if (!wants) return;
    const deep = wants === this.walls ? DEEP : WIDE;
    if (this.grown(west, west + WIDE, north, north + deep)) wants.make(page(west, WIDE), page(north, deep));
  }

  // Whether all that may stand on a piece of ground has been built. Gets on with it if not.
  private grown(west: number, east: number, north: number, south: number) {
    const { parts } = this.loader;
    if (!parts) return true;
    const until = parts.work + SPARE;
    for (let layer = 0; layer < parts.layers.length; layer++)
      if (parts.layers[layer].reach === undefined) for (const key of parts.over(layer, west, east, north, south)) if (!parts.grow(key, until)) return false;
    return true;
  }

  stands(x: number, z: number, y: number) {
    const u = Math.floor(x * FINE) + ORIGIN, v = Math.floor(z * FINE) * 2 + ORIGIN, high = this.at(this.walls, u, v);
    return high !== NOTHING && y * STEPS < high + SKIN * STEPS && y * STEPS > -this.at(this.walls, u, v + 1) - SKIN * STEPS;
  }

  // The same for something that reaches so far to every side.
  free(x: number, z: number, y: number, r: number) {
    const cell = (v: number) => Math.floor(v * FINE), low = (y - r) * STEPS, high = (y + r) * STEPS;
    for (let v = cell(z - r); v <= cell(z + r); v++) for (let u = cell(x - r); u <= cell(x + r); u++) {
      const top = this.at(this.walls, u + ORIGIN, 2 * v + ORIGIN);
      if (top !== NOTHING && low < top && high > -this.at(this.walls, u + ORIGIN, 2 * v + 1 + ORIGIN)) return false;
    }
    // Whoever makes a page finds these as well.
    return this.posts.free(x, z, y, r) && !this.decked(x, z, y, r);
  }

  private decked(x: number, z: number, y: number, r: number) {
    if (!this.decks.size || x < CUTTING.to - r || x > CUTTING.from + r) return false;
    const cell = (v: number) => Math.floor(v * FINE);
    for (let v = cell(z - r); v <= cell(z + r); v++) for (let u = cell(x - r); u <= cell(x + r); u++) if (Math.abs((this.decks.get(v * ROW + u) ?? Infinity) - y) < r) return true;
    return false;
  }

  roof(x: number, z: number, r: number) {
    let y = -Infinity;
    const cell = (v: number) => Math.floor(v * FINE) + ORIGIN;
    for (let v = cell(z - r); v <= cell(z + r); v++) for (let u = cell(x - r), last = cell(Math.min(this.edge, x + r)); u <= last; u++) {
      const top = this.at(this.tops, u, v);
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
    const west = u / FINE, north = v / FINE / 2, { land } = this;
    let any = false;
    this.faces(west, west + WIDE, north, north + DEEP, ({ corners: c }, from, to) => {
      // Two points are a wire.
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
      if (x1 < west || x0 > west + WIDE || z1 < north || z0 > north + DEEP) return;
      if (Math.max(x1 - x0, z1 - z0) < SMALL) {
        if (slender(x1 - x0, z1 - z0, y1 - y0, y0 - land((x0 + x1) / 2, (z0 + z1) / 2))) this.posts.mark((x0 + x1) / 2, (z0 + z1) / 2, y0, y1);
        return;
      }
      let above = false;
      for (let i = from; i < to && !above; i += 5) above = c[i + 1] > land(c[i], c[i + 2]) + GROUND;
      if (!above && !bridges((x0 + x1) / 2, (z0 + z1) / 2, y0)) return;
      const mark = (across: number, down: number, h: number) => {
        // A deck is not one with the roof of what stands on it: one goes between the two.
        if (!above) return void this.decks.set((down / 2 + v / 2) * ROW + across + u, h / STEPS);
        const at = down * PAGE + across;
        if (h > cells[at]) cells[at] = h;
        if (-h > cells[at + PAGE]) cells[at + PAGE] = -h;
        any = true;
      };
      // Along every edge, at the height that it has there: the walls go up with the land.
      for (let i = from; i < to; i += 5) {
        const j = i + 5 < to ? i + 5 : from, dx = c[j] - c[i], dy = c[j + 1] - c[i + 1], dz = c[j + 2] - c[i + 2];
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * FINE) + 1;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, across = Math.floor((c[i] + dx * t) * FINE) - u, down = Math.floor((c[i + 2] + dz * t) * FINE) * 2 - v, h = (c[i + 1] + dy * t) * STEPS;
          if (across < 0 || down < 0 || across >= PAGE || down >= PAGE) continue;
          mark(across, down, h);
        }
      }
      // And between the edges, for a roof.
      const [ax, ay, az] = [c[from], c[from + 1], c[from + 2]];
      for (let i = from + 5; i + 5 < to; i += 5) {
        const bx = c[i] - ax, bz = c[i + 2] - az, dx = c[i + 5] - ax, dz = c[i + 7] - az, all = bx * dz - dx * bz;
        if (Math.abs(all) < 0.05) continue;
        const u0 = Math.max(0, Math.floor((ax + Math.min(0, bx, dx)) * FINE) - u), u1 = Math.min(PAGE - 1, Math.floor((ax + Math.max(0, bx, dx)) * FINE) - u);
        const v0 = Math.max(0, Math.floor((az + Math.min(0, bz, dz)) * FINE) - v / 2), v1 = Math.min(PAGE / 2 - 1, Math.floor((az + Math.max(0, bz, dz)) * FINE) - v / 2);
        for (let down = v0; down <= v1; down++) for (let across = u0; across <= u1; across++) {
          const x = (u + across + 0.5) / FINE - ax, z = (v / 2 + down + 0.5) / FINE - az, b = (x * dz - dx * z) / all, d = (bx * z - x * bz) / all;
          if (b >= 0 && d >= 0 && b + d <= 1) mark(across, 2 * down, (ay + (c[i + 1] - ay) * b + (c[i + 6] - ay) * d) * STEPS);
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
