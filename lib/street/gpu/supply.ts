// The street and the town for the graphics chip: which parts of them it is to have by now, and
// one after the other of those. It keeps what it is given, so each is built once, and nobody has
// to hold on to the faces. All of this runs in a worker of its own.
import type { Face, Layer, Mesh, Point } from '@/lib/street/render';
import { laneAt, SurfaceMaps, atmosphere, type Air } from '@/lib/street/weather';
import type { Light } from '@/lib/shared/light';
import { panorama, woods } from './backdrop';
import { steps as layered } from './coplanar';
import { SHARPER } from './reach';
import { Skins, type Skin } from './skins';
import { chunks, Reaches, type Chunk } from './vertex';

// Where the camera will be, and in which light and weather.
export type Outlook = { x: number; z: number; light: Light; kind: Air['kind']; wet: boolean; white: boolean };

// A part of the street. `set` is which copy of the street it is of: by night it has other colours, and the
// old one stays until enough of the new one is there. `solid` throws shadows and keeps off the
// rain; the small things that are only there from close by do neither. What is not `seen` does only
// that: a lamp post is somebody of its own, whom a car can knock over, but its shadow lies on the street.
export type Piece = { set: number; key: number; solid: boolean; seen: boolean; chunks: Chunk[]; lamps: readonly Point[] };
export type Delivery = {
  piece?: Piece;
  skins?: Skin[];
  reaches?: Reaches['list'];
  // What need not be kept any longer.
  drop?: { set: number; keys: number[] };
  // The street can be shown from this copy by now.
  ready?: number;
  sky?: { pixels: Uint8Array; woods: Uint8Array };
  // Where water gathers, where snow drifts and how rough it is: one byte each.
  ground?: Uint8Array;
  // How far a square of the ground is from the lanes: see `LANES`.
  lanes?: { u: number; v: number; cells: Uint8Array };
};

// So many textures there is room for. The square and the town have 175.
export const STACK = 250;
// The square is sent in pieces of so many faces, and drawn in squares of so many metres.
const TOGETHER = 2500, CELL = 28, TILE_CELL = 43;
// What is only there from close by is built so many metres before anybody would miss it, and let
// go so much farther away.
const SOON = 14, GONE = 40;
// The legs of a table are there for as long as one sees a table, and there are only a few thousand
// faces of them.
const BEARS = 300;
const reachOf = ({ reach, bears }: Layer) => (reach === undefined ? 1700 : bears ? BEARS : reach * SHARPER);
// The first copy is shown once everything this near to the camera is there, because there is nothing
// on the screen until then, and one that takes the place of another when all one can see is. Small things
// count as so much farther off: see `nearest`. What the old one had is let go then, so that the chip never
// has two whole towns.
const FIRST = 110, ENOUGH = 280;
// The map of the lanes goes round and round: so many squares to a side, of so many cells, two to a
// metre. A distance is so many steps to a metre.
export const LANES = { squares: 8, cells: 64, scale: 2, steps: 60 };
const HALF = 512;
// The map of the ground is so many cells to a side, eight to a metre, and goes on for ever.
export const GROUND = 512;

export class Supply {
  private readonly skins = new Skins(STACK);
  private readonly reaches = new Reaches();
  private told = 0;
  private outlook?: Outlook;
  private night?: boolean;
  private set = 0;
  private layers: readonly Layer[] = [];
  private land: (x: number, z: number) => number = () => 0;
  // What is left of the square, and whether it has lamps to go with the first of it.
  private rest: Mesh = [];
  private lamps?: readonly Point[];
  private loose: Mesh = [];
  private readonly there = new Set<number>();
  private ready = false;
  private air = '';
  private grounded = false;
  private readonly laid = new Map<number, number>();

  // `build` gives the square without what stands there loose, or with it.
  constructor(private readonly build: (night: boolean, loose: boolean) => Mesh) {}

  look(outlook: Outlook) {
    this.outlook = outlook;
  }

  // The next thing to send, or nothing if all of it is there.
  next(): Delivery | undefined {
    const { outlook } = this;
    if (!outlook) return undefined;
    const { light, kind } = outlook, night = light === 'night';
    if (this.air !== light + kind) {
      this.air = light + kind;
      return { sky: { pixels: panorama(atmosphere(kind, light)), woods: woods() } };
    }
    if (this.night !== night) {
      const mesh = this.build(night, false), fixed = new Set(mesh.map(nameOf));
      this.loose = this.build(night, true).filter((face) => !fixed.has(nameOf(face)));
      layered(mesh);
      this.night = night;
      this.set++;
      this.there.clear();
      this.ready = false;
      this.rest = mesh.slice().sort((a, b) => this.away(a.points[0][0], a.points[0][2]) - this.away(b.points[0][0], b.points[0][2]));
      this.lamps = mesh.lights ?? [];
      this.layers = [...(mesh.beyond ? [mesh.beyond] : []), ...(mesh.close ?? [])];
      this.land = mesh.land ?? (() => 0);
    }
    if (this.rest.length) {
      const some = this.rest.splice(0, TOGETHER), lamps = this.lamps ?? [];
      this.lamps = undefined;
      return this.send(this.rest.length + 1, true, chunks(some, CELL, this.skins, this.reaches, this.land), lamps);
    }
    if (this.loose.length) return this.send(LOOSE, true, chunks(this.loose.splice(0), CELL, this.skins, this.reaches, this.land), [], false);
    if ((outlook.wet || outlook.white) && !this.grounded) {
      this.grounded = true;
      return { ground: surface() };
    }
    const next = this.nearest();
    if (!this.ready && (!next || next.rank > (this.set === 1 ? FIRST : ENOUGH))) {
      this.ready = true;
      return { ready: this.set };
    }
    if (outlook.white) {
      const lanes = this.lanes(outlook);
      if (lanes) return { lanes };
    }
    if (next) {
      const layer = this.layers[next.layer], steps = layer.build(next.i, next.j);
      let step = steps.next();
      while (!step.done) step = steps.next();
      const solid = layer.reach === undefined, mesh = step.value;
      if (layer.bears) for (const [n, face] of mesh.entries()) mesh[n] = { ...face, fade: undefined };
      layered(mesh);
      this.there.add(next.key);
      return this.send(next.key, solid, chunks(mesh, solid ? TILE_CELL : layer.side, this.skins, this.reaches, this.land), mesh.lights ?? []);
    }
    return this.forget();
  }

  private send(key: number, solid: boolean, list: Chunk[], lamps: readonly Point[], seen = true): Delivery {
    const skins = this.skins.fresh(), more = this.reaches.list.length > this.told;
    this.told = this.reaches.list.length;
    return { piece: { set: this.set, key, solid, seen, chunks: list, lamps }, skins: skins.length ? skins : undefined, reaches: more ? this.reaches.list.slice() : undefined };
  }

  private away(x: number, z: number) {
    return Math.hypot(x - this.outlook!.x, z - this.outlook!.z);
  }

  // How near a square of a layer comes to the camera.
  private off({ side, over }: Layer, i: number, j: number) {
    const { x, z } = this.outlook!;
    return Math.hypot(Math.max(i * side - over - x, 0, x - (i + 1) * side - over), Math.max(j * side - over - z, 0, z - (j + 1) * side - over));
  }

  // The nearest part that is not there yet. All of the town is wanted at some time, and the small
  // things as far as one sees them. Those come first: they are what is missing close by.
  private nearest() {
    const { x, z } = this.outlook!;
    let best: { key: number; layer: number; i: number; j: number; away: number; rank: number } | undefined;
    for (const [n, layer] of this.layers.entries()) {
      const { side, over } = layer, far = reachOf(layer) + over + (layer.reach === undefined ? 0 : SOON);
      for (let j = Math.floor((z - far) / side); j * side <= z + far; j++) for (let i = Math.floor((x - far) / side); i * side <= x + far; i++) {
        const key = keyOf(n, i, j);
        if (this.there.has(key) || !layer.holds(i, j)) continue;
        const away = this.off(layer, i, j);
        // Without the small things a tile a hundred metres off is still a street.
        const rank = layer.reach === undefined || layer.bears ? away : away * (100 / layer.reach);
        if (away <= far && (!best || rank < best.rank)) best = { key, layer: n, i, j, away, rank };
      }
    }
    return best;
  }

  private forget(): Delivery | undefined {
    const keys: number[] = [];
    for (const key of this.there) {
      const layer = this.layers[(key >> 20) - 1];
      if (layer.reach !== undefined && this.off(layer, ((key >> 10) & 1023) - HALF, (key & 1023) - HALF) > reachOf(layer) + GONE) keys.push(key);
    }
    for (const key of keys) this.there.delete(key);
    return keys.length ? { drop: { set: this.set, keys } } : undefined;
  }

  // The nearest square of the map of the lanes that has another place in it by now.
  private lanes({ x, z }: Outlook) {
    const { squares, cells, scale, steps } = LANES, side = cells / scale;
    let best: { i: number; j: number; away: number } | undefined;
    for (let b = -squares / 2; b < squares / 2; b++) for (let a = -squares / 2; a < squares / 2; a++) {
      const i = Math.round(x / side) + a, j = Math.round(z / side) + b, at = mod(j, squares) * squares + mod(i, squares);
      if (this.laid.get(at) === keyOf(0, i, j)) continue;
      const away = this.away((i + 0.5) * side, (j + 0.5) * side);
      if (!best || away < best.away) best = { i, j, away };
    }
    if (!best) return undefined;
    const { i, j } = best, u = mod(i, squares), v = mod(j, squares), out = new Uint8Array(cells * cells);
    this.laid.set(v * squares + u, keyOf(0, i, j));
    for (let b = 0; b < cells; b++) for (let a = 0; a < cells; a++) out[b * cells + a] = Math.min(255, laneAt(i * side + (a + 0.5) / scale, j * side + (b + 0.5) / scale) * steps);
    return { u: u * cells, v: v * cells, cells: out };
  }
}
// The key of what stands loose on the square, which has some twenty other pieces.
const LOOSE = 9999;
const nameOf = ({ points, colour }: Face) => colour + ' ' + points.map((p) => p[0].toFixed(3) + ',' + p[1].toFixed(3) + ',' + p[2].toFixed(3)).join(' ');
const keyOf = (layer: number, i: number, j: number) => (layer + 1) << 20 | (i + HALF) << 10 | (j + HALF);
const mod = (n: number, by: number) => ((n % by) + by) % by;

function surface() {
  const maps = new SurfaceMaps(), { snow, puddles } = maps, out = new Uint8Array(puddles.length * 4);
  for (let i = 0; i < puddles.length; i++) {
    out[i * 4] = puddles[i];
    out[i * 4 + 1] = snow[i];
    out[i * 4 + 2] = Math.imul(i, 0x9e3779b1) >>> 24;
    // And another, for where drops fall.
    out[i * 4 + 3] = Math.imul(i ^ (i >>> 9), 0x85ebca6b) >>> 24;
  }
  return out;
}

// The memory of a delivery, which goes over without being copied.
export function moved({ piece, skins, sky, ground, lanes }: Delivery): ArrayBuffer[] {
  const lists = [...(skins ?? []).map(({ texels }) => texels), ...(sky ? [sky.pixels, sky.woods] : []), ...(ground ? [ground] : []), ...(lanes ? [lanes.cells] : [])];
  return [...lists.map((list) => list.buffer as ArrayBuffer), ...(piece?.chunks ?? []).flatMap(({ vertices, indices }) => [vertices, indices.buffer as ArrayBuffer])];
}
