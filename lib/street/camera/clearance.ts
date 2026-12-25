// What a moving camera must not run into: the walls, signs, trees and roofs of the
// block. Read off its faces once, into two coarse maps seen from above, some faces in
// every frame: all of them at once would be a frame that everybody sees.
//
// The town past its edge is too large for that. There the maps are pages (see ./town),
// each read off the parts that are over it when somebody first asks for it.
import { land } from '@/lib/street/land';
import type { Mesh } from '@/lib/street/render';
import { SKIN, SMALL, TownClearance, upright, type Loader } from './town';

type Vertex = Mesh[number]['points'][number];

// Both maps cover the same square, with the crossing in the middle.
const HALF = 170;
// Cells to a metre: of what stands up, and of how high the block is.
const FINE = 2, COARSE = 0.5;
const ACROSS = 2 * HALF * FINE, WIDE = 2 * HALF * COARSE;
const cell = (v: number) => Math.floor((v + HALF) * FINE);

export class Clearance {
  // From where to where something stands up in a cell. Nothing: from high to low.
  private readonly low = new Float32Array(ACROSS * ACROSS).fill(Infinity);
  private readonly high = new Float32Array(ACROSS * ACROSS).fill(-Infinity);
  private readonly top = new Float32Array(WIDE * WIDE).fill(-Infinity);

  private read = 0;
  private readonly town?: TownClearance;

  // `loader` has the parts of the town, if somebody else needs them too.
  constructor(private readonly mesh: Mesh, loader?: Loader) {
    if (mesh.beyond) this.town = new TownClearance(mesh, loader);
  }

  // Be ready for questions about what is around a place in the town, a little on each call.
  tend(x: number, z: number) {
    this.town?.tend(x, z);
  }

  // Whether all of the block is on the maps. Until then this does some more of it.
  ready(faces = 500) {
    const { mesh } = this, end = Math.min(mesh.length, this.read + faces);
    for (; this.read < end; this.read++) {
      const { points } = mesh[this.read];
      let bottom = Infinity, top = -Infinity, west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
      for (const [x, y, z] of points) {
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
        west = Math.min(west, x);
        east = Math.max(east, x);
        north = Math.min(north, z);
        south = Math.max(south, z);
      }
      this.cover(west, east, north, south, top);
      // Two points are a wire or a thin post, which passes in a blink.
      if (points.length < 3 || top - bottom < SMALL || Math.max(east - west, south - north) < SMALL) continue;
      const [a, b] = points, c = points[2];
      if (!upright(b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2])) continue;
      for (let i = 0; i < points.length; i++) {
        this.stand(points[i], points[(i + 1) % points.length]);
      }
    }
    return end === mesh.length;
  }

  private cover(west: number, east: number, north: number, south: number, y: number) {
    const at = (v: number) => Math.floor((v + HALF) * COARSE);
    const x1 = Math.min(WIDE - 1, at(east)), z1 = Math.min(WIDE - 1, at(south));
    for (let z = Math.max(0, at(north)); z <= z1; z++)
      for (let x = Math.max(0, at(west)); x <= x1; x++) if (y > this.top[z * WIDE + x]) this.top[z * WIDE + x] = y;
  }

  // Along an edge, at the height that it has there: the long walls go up with the land.
  // The one above and the one below it have the same cells, and so what is between them.
  private stand([x, y, z]: Vertex, [tx, ty, tz]: Vertex) {
    const steps = Math.ceil(Math.max(Math.abs(tx - x), Math.abs(tz - z)) * FINE) + 1;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, u = cell(x + (tx - x) * k), v = cell(z + (tz - z) * k), h = y + (ty - y) * k;
      if (u < 0 || v < 0 || u >= ACROSS || v >= ACROSS) continue;
      const at = v * ACROSS + u;
      if (h < this.low[at]) this.low[at] = h;
      if (h > this.high[at]) this.high[at] = h;
    }
  }

  // Whether something stands in this place, at this height above the sea.
  stands(x: number, z: number, y: number) {
    if (this.town && x < this.town.edge && this.town.stands(x, z, y)) return true;
    const u = cell(x), v = cell(z);
    if (u < 0 || v < 0 || u >= ACROSS || v >= ACROSS) return false;
    const at = v * ACROSS + u;
    return y > this.low[at] - SKIN && y < this.high[at] + SKIN;
  }

  // How far one can go on a straight line before something stands in the way, as a
  // part of it: 1 is all the way. Heights are above the sea.
  reach(x: number, z: number, y: number, tx: number, tz: number, ty: number) {
    const steps = Math.ceil(Math.hypot(tx - x, tz - z) * FINE * 1.3) + 1;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      if (this.stands(x + (tx - x) * u, z + (tz - z) * u, y + (ty - y) * u)) return (i - 1) / steps;
    }
    return 1;
  }

  // The highest thing within `r` metres. Outside the map that is the ground.
  roof(x: number, z: number, r = 0) {
    let y = land(x, z);
    if (this.town && x - r < this.town.edge) y = Math.max(y, this.town.roof(x, z, r));
    const at = (v: number) => Math.floor((v + HALF) * COARSE);
    const x1 = Math.min(WIDE - 1, at(x + r)), z1 = Math.min(WIDE - 1, at(z + r));
    for (let v = Math.max(0, at(z - r)); v <= z1; v++)
      for (let u = Math.max(0, at(x - r)); u <= x1; u++) if (this.top[v * WIDE + u] > y) y = this.top[v * WIDE + u];
    return y;
  }
}
