// The town round a camera, wherever that is: which parts of it are in view, and the maps of
// its shadows, its shelter and the light of its lamps. The view has one of these, and so has
// everybody who makes plates.
//
// What a picture needs and is not there yet is made at once, so that no picture is ever
// without it, and it looks the same whoever makes it and whatever they made before. (A plate
// may differ in a few pixels on the edges of faces, as on the square: see `sunOn`.) All the
// rest is about having it ready: `tend` works ahead of a camera that moves, a little in
// every frame, and `prepare` on the place that a cut will go to.
import { EDGE, flat, type Land } from '@/lib/street/land';
import { SHELTER_SCALE } from '@/lib/street/weather';
import { LAMPS_WEST, POOL_SCALE, pool } from './lamps';
import { Lens, type Camera } from './lens';
import type { Layer, Mesh, Point } from './mesh';
import type { Needs } from './needs';
import { FINE, NOTHING, ORIGIN, PAGE, Pages } from './pages';
import { Parts, type Part } from './parts';
import { LEAN_X, LEAN_Z, raisePack, SHADE_WEST, SUN_SCALE } from './shadows';
import { Sight } from './sight';

// Pages at a time: about three times what one camera needs. A page is 8 kB.
const SUNS = 384, SHELTERS = 224, POOLS = 144;
// What it costs to make one, in faces built. Measured, with something to spare.
const SUN_COST = 45, SHELTER_COST = 35, POOL_COST = 15;
// How far a lamp shines, with a little to spare.
const LIGHT = 13.5;
// The faces of the square that throw a shadow beyond its own map or stand past the edge.
const OUTSKIRTS = -86;
// How many frames ahead of a camera to work, how far it may get by then in metres and in
// radians, how often to look again, and how far it has to have moved or turned for that. After
// `LATE` frames it looks again although it has not done all of it: what comes into the picture
// by now matters more than what is behind the camera.
const AHEAD = 45, FARTHEST = 60, TURNED = 1, AGAIN = 5, LATE = 12, MOVED = 1.5, SWUNG = 0.05;

// The outskirts of the square as a part of their own, for the maps. It is never drawn.
export const outskirts = (mesh: Mesh): Layer => ({
  side: 1024, over: 512, holds: (i, j) => i === -1 && j === -1,
  *build() {
    const found: Mesh = [];
    let told = 0;
    for (let i = 0; i < mesh.length; i++) {
      if (i % 4000 === 3999 || found.length - told >= 150) yield (told = found.length);
      const { points } = mesh[i];
      if (points.some((p) => p[0] < OUTSKIRTS)) found.push(mesh[i]);
    }
    return found;
  },
});

type Kind = 1 | 2 | 3;
// The maps, and how their pages lie: how many metres the ground slides for every metre up,
// and the last page to the east that is ever read.
type Lay = { pages: Pages; leanX: number; leanZ: number; last: number; cost: number };
// Things to be made, the nearest first: parts by their key, and pages by their number with
// that of the map above it.
export type Errand = { items: number[]; next: number };
const MAP = 1 << 24;

export class Afar {
  parts?: Parts;
  private lays: Record<Kind, Lay> = this.blank();
  private land: Land = flat;
  private mesh?: Mesh;
  private lamps: readonly Point[] = [];
  private pageWork = 0;
  private readonly lens = new Lens(1);
  private readonly sight = new Sight();
  // The way a camera goes.
  private going?: Errand;
  private looked = -Infinity;
  private from?: Camera;
  private wanted?: Needs;
  private share = 0;
  private last?: Camera;
  private when = -Infinity;
  // The places somebody wants to cut to, the last one asked for first: a still shot and one
  // that moves may be got ready at the same time.
  private cuts: { camera: Camera; needs: Needs; errand: Errand }[] = [];

  // The same block by night has other colours, other windows are lit and the lamps burn.
  follow(mesh: Mesh) {
    if (this.mesh === mesh) return;
    this.mesh = mesh;
    this.land = mesh.land ?? flat;
    this.lamps = mesh.lights ?? [];
    this.going = this.last = undefined;
    this.cuts = [];
    this.lays = this.blank();
    this.parts = mesh.beyond && new Parts([outskirts(mesh), mesh.beyond, ...(mesh.close ?? [])], this.land);
  }

  // The lamps of the square that burn. One that is run over shines on the first gardens of
  // the town as well.
  light(lamps: readonly Point[]) {
    if (this.lamps === lamps) return;
    this.lamps = lamps;
    this.pools.forget((u) => u + PAGE > (LAMPS_WEST - 2 * LIGHT) * POOL_SCALE);
  }

  get sun() {
    return this.lays[1].pages;
  }
  get shelter() {
    return this.lays[2].pages;
  }
  get pools() {
    return this.lays[3].pages;
  }

  // What has been done so far, in faces built.
  get work() {
    return (this.parts?.work ?? 0) + this.pageWork;
  }
  get bytes() {
    return (this.parts?.bytes ?? 0) + this.sun.bytes + this.shelter.bytes + this.pools.bytes;
  }

  // Everything that this camera sees of the town, up to `far` metres ahead, or without what
  // is only there from close by.
  seen(lens: Lens, far: number, all = true): Part[] {
    const { parts } = this, found: Part[] = [];
    if (!parts) return found;
    parts.turn();
    this.sight.aim(lens, far);
    // Nobody knows how far a part reaches until it has been built, so look twice.
    for (let layer = 1; layer < parts.layers.length; layer++) {
      if (!all && parts.layers[layer].reach !== undefined) continue;
      for (const key of parts.seen(layer, this.sight, far)) parts.whole(key);
      for (const key of parts.seen(layer, this.sight, far)) found.push(parts.whole(key));
    }
    return found;
  }

  // Work ahead of a camera that moves, frame `n` of it, for as long as the budget lasts.
  tend(camera: Camera, needs: Needs, n: number, budget: number) {
    if (!this.parts) return;
    // Nothing would ever be old for somebody who only looks ahead.
    this.parts.turn();
    const until = this.work + budget, { last, when } = this, gap = n - when;
    const jumped = !last || gap <= 0 || gap > 6 || Math.hypot(camera.x - last.x, camera.z - last.z) > 2.5 * gap;
    if (jumped) {
      this.going = undefined;
      this.share = 0;
    }
    if (!this.going || n - this.looked >= (this.going.next === this.going.items.length ? AGAIN : LATE)) {
      this.looked = n;
      const { from, wanted } = this;
      // One that holds still has all it needs, as long as nothing of it makes room for others.
      if (!this.going || !from || !wanted || Math.hypot(camera.x - from.x, camera.z - from.z) > MOVED || Math.abs(camera.height - from.height) > MOVED ||
          Math.abs(camera.angle - from.angle) > SWUNG || Math.abs(camera.pitch - from.pitch) > SWUNG || camera.tele !== from.tele || !alike(needs, wanted) || !this.hold(this.going)) {
        this.share = Math.min(1, this.share + 0.34);
        this.going = this.plan(jumped ? camera : this.later(last!, camera, gap), needs);
        this.from = this.last && !jumped ? { ...camera } : undefined;
        this.wanted = needs;
      }
    }
    this.last = { ...camera };
    this.when = n;
    this.run(this.going, until);
  }

  // Get everything ready for a picture from here, and say whether it is. In steps, one on
  // each call, so long as it is asked for the same place.
  prepare(camera: Camera, needs: Needs, budget: number) {
    if (!this.parts) return true;
    const { cuts } = this;
    let cut = cuts.find((one) => same(one.camera, camera) && alike(one.needs, needs));
    // What has made room for others in the meantime is made again.
    if (cut && !this.hold(cut.errand)) cut.errand.next = 0;
    cut ??= { camera: { ...camera }, needs, errand: this.plan(camera, needs) };
    this.cuts = [cut, ...cuts.filter((one) => one !== cut)].slice(0, 2);
    return this.run(cut.errand, this.work + budget);
  }

  // Where a camera will be if it goes on like this.
  private later(from: Camera, to: Camera, gap: number): Camera {
    const frames = (AHEAD * this.share) / gap, far = Math.hypot(to.x - from.x, to.z - from.z) * frames, k = frames * Math.min(1, FARTHEST / Math.max(1, far));
    const turn = Math.atan2(Math.sin(to.angle - from.angle), Math.cos(to.angle - from.angle)) * frames * 0.5;
    const angle = to.angle + Math.max(-TURNED, Math.min(TURNED, turn));
    return {
      ...to, angle, c: Math.cos(angle), s: Math.sin(angle), x: to.x + (to.x - from.x) * k, z: to.z + (to.z - from.z) * k,
      height: to.height + (to.height - from.height) * k,
    };
  }

  private plan(camera: Camera, needs: Needs): Errand {
    const parts = this.parts!, { lens, sight } = this, { x, z } = camera, tiles = new Set<number>(), small = new Set<number>(), rest = new Set<number>();
    lens.aim(camera);
    for (let layer = 1; layer < parts.layers.length; layer++) {
      const { reach = Infinity } = parts.layers[layer], keys = reach < Infinity ? small : tiles;
      if (!needs.drawn && reach < Infinity) continue;
      for (const key of parts.seen(layer, sight.aim(lens, needs.far), needs.far)) keys.add(key);
      // What has a reach is there all round as far as that goes: it is little, and a camera that
      // turns a corner sees all of it at once.
      for (const key of parts.around(layer, x, z, needs.around && reach < Infinity ? reach : needs.around)) if (!keys.has(key)) rest.add(key);
    }
    const near = (list: number[], away: (item: number) => number) => {
      const far = new Map(list.map((item) => [item, away(item)]));
      return list.sort((a, b) => far.get(a)! - far.get(b)!);
    };
    // First what will be in the picture, however far off: the tiles, which take the longest, and
    // the small things in them. Then what is there in case the camera turns.
    const away = (key: number) => parts.away(key, x, z), items = [tiles, small, rest].flatMap((keys) => near([...keys], away));
    for (const [kind, far] of [[1, needs.sun], [2, needs.shelter], [3, needs.pools]] as const) {
      const { pages, leanX, leanZ } = this.lays[kind], side = PAGE / pages.scale;
      if (far) items.push(...near(this.under(kind, far), (item) =>
        Math.hypot((item & 255) * side - ORIGIN / pages.scale - leanX * camera.height - x, (item >> 8 & 255) * side - ORIGIN / pages.scale - leanZ * camera.height - z)));
    }
    return { items, next: 0 };
  }

  // The pages of a map that a camera reads, up to so many metres ahead. There may be one more
  // in some corner: that is made when it is asked for.
  private under(kind: Kind, far: number) {
    const { pages: { scale }, leanX, leanZ, last } = this.lays[kind], { lens, sight, land } = this, { camera, cp, sp, halfX, halfY } = lens;
    const side = PAGE / scale, items: number[] = [];
    let west = camera.x, east = west, north = camera.z, south = north;
    for (const across of [-halfX, halfX]) for (const up of [-halfY, halfY]) {
      const forward = far * (cp + sp * up), aside = far * across, x = camera.x + aside * camera.c - forward * camera.s, z = camera.z - aside * camera.s - forward * camera.c;
      west = Math.min(west, x);
      east = Math.max(east, x);
      north = Math.min(north, z);
      south = Math.max(south, z);
    }
    sight.aim(lens, far);
    const until = Math.min(last, Math.floor((east + leanX * 22) / side));
    for (let i = Math.floor((west - leanX * 12) / side); i <= until; i++) for (let j = Math.floor((north - leanZ * 12) / side); j <= (south + leanZ * 22) / side; j++) {
      const u = (i + 0.5) * side, v = (j + 0.5) * side, low = land(u, v);
      // From a little below the ground to above the ridge of a low roof.
      const y = land(u - leanX * low, v - leanZ * low) + 4;
      if (sight.sees(u - leanX * y, y, v - leanZ * y, side / 2, 6, side / 2, leanX, leanZ))
        items.push(MAP * kind + ((j + ORIGIN / PAGE) << 8 | (i + ORIGIN / PAGE)));
    }
    return items;
  }

  // Say of all of them that they are still wanted, and find out whether they are still there.
  private hold({ items, next }: Errand) {
    let all = true;
    for (let i = 0; i < next; i++) {
      const item = items[i], kind = Math.floor(item / MAP);
      if (!(kind ? this.lays[kind as Kind].pages.has(item & 255, item >> 8 & 255) : this.parts!.at(item))) all = false;
    }
    return all;
  }

  private run(errand: Errand, until: number) {
    const { items } = errand, parts = this.parts!;
    while (errand.next < items.length) {
      const item = items[errand.next], kind = Math.floor(item / MAP);
      if (!(kind ? this.lay(kind as Kind, item & 255, item >> 8 & 255, until) : parts.grow(item, until - this.pageWork))) return false;
      errand.next++;
    }
    return true;
  }

  // Make a page, unless it is there, with all the parts that it is about.
  private lay(kind: Kind, across: number, down: number, until: number) {
    const { pages, cost } = this.lays[kind], parts = this.parts!;
    if (pages.has(across, down)) return true;
    for (const key of this.about(kind, across * PAGE - ORIGIN, down * PAGE - ORIGIN)) if (!parts.grow(key, until - this.pageWork)) return false;
    if (this.work + cost > until + 1) return false;
    pages.make(across, down);
    return true;
  }

  // The parts that throw a shadow or a light on a page, or shelter it.
  private about(kind: Kind, u: number, v: number) {
    const { pages: { scale }, leanX, leanZ } = this.lays[kind], parts = this.parts!, more = kind === 3 ? LIGHT : 0, keys: number[] = [];
    for (let layer = kind === 3 ? 1 : 0; layer < parts.layers.length; layer++)
      if (parts.layers[layer].reach === undefined)
        keys.push(...parts.over(layer, u / scale - more, (u + PAGE) / scale + more, v / scale - more, (v + PAGE) / scale + more, leanX, leanZ));
    return keys;
  }

  private blank(): Record<Kind, Lay> {
    const heights = (kind: 1 | 2) => (u: number, v: number, cells: Float32Array) => {
      const { parts, land } = this;
      let any = false;
      this.pageWork += this.lays[kind].cost;
      if (parts) for (const key of this.about(kind, u, v)) any = raisePack(cells, PAGE, u, v, FINE, parts.whole(key).pack, kind === 2, land) || any;
      return any;
    };
    const lit = (u: number, v: number, cells: Float32Array) => {
      const { parts } = this;
      this.pageWork += POOL_COST;
      let any = false;
      for (const lamp of this.lamps) any = pool(cells, PAGE, lamp, u, v) || any;
      if (parts) for (const key of this.about(3, u, v)) for (const lamp of parts.whole(key).lights) any = pool(cells, PAGE, lamp, u, v) || any;
      return any;
    };
    const last = (west: number, scale: number) => Math.ceil((west * scale) / PAGE) - 1;
    return {
      1: { pages: new Pages(SUN_SCALE, SUNS, NOTHING, heights(1)), leanX: LEAN_X, leanZ: LEAN_Z, last: last(SHADE_WEST, SUN_SCALE), cost: SUN_COST },
      2: { pages: new Pages(SHELTER_SCALE, SHELTERS, NOTHING, heights(2)), leanX: 0, leanZ: 0, last: last(EDGE, SHELTER_SCALE), cost: SHELTER_COST },
      3: { pages: new Pages(POOL_SCALE, POOLS, 0, lit), leanX: 0, leanZ: 0, last: last(LAMPS_WEST, POOL_SCALE), cost: POOL_COST },
    };
  }
}

const alike = (a: Needs, b: Needs) => a.far === b.far && a.around === b.around && a.sun === b.sun && a.shelter === b.shelter && a.pools === b.pools && a.drawn === b.drawn;
const same = (a: Camera, b: Camera) =>
  a.x === b.x && a.z === b.z && a.height === b.height && a.angle === b.angle && a.pitch === b.pitch && a.tele === b.tele;
