// What a garden has, in front of the house and behind it, as often as it was seen along the
// way: see docs/DETAILS.md. Everything is by a chance of the house's own, and is left out
// where there is no room for it.
import { chances, plotOf } from '../plots';
import type { Drive, House } from '../tiles';
import type { Room } from './room';
import { sizes, type Kind } from './sizes';

// Something small, and where. `y` is above the land.
export type Item = { kind: Kind; x: number; z: number; y: number; angle: number; seed: number; name?: string };

const PI = Math.PI;
// Sets things down for one house. Places are from its middle: u to the right for whoever looks
// out of it, v towards the street.
class Setter {
  readonly c: number;
  readonly s: number;
  constructor(readonly o: House, readonly room: Room, readonly out: Item[], readonly rng: () => number) {
    this.c = Math.cos(o.angle);
    this.s = Math.sin(o.angle);
  }
  world(u: number, v: number) {
    return { x: this.o.x + this.c * u - this.s * v, z: this.o.z + this.s * u + this.c * v };
  }
  between = (a: number, b: number) => a + (b - a) * this.rng();
  // How far one can go from here along v before something is in the way.
  reach(u: number, v: number, way: 1 | -1, most: number) {
    let far = 0;
    for (; far < most; far += 0.8) {
      const { x, z } = this.world(u, v + way * (far + 0.8));
      if (!this.room.free(x, z, 0.35) || this.room.owner(x, z) !== this.o) break;
    }
    return far;
  }
  // With a `way` it stands beside that drive, which may be past the middle between two houses.
  put(kind: Kind, u: number, v: number, turned = 0, way?: Drive) {
    const { w, d } = sizes[kind], { x, z } = this.world(u, v), { room } = this, angle = this.o.angle + turned;
    if ((way ? room.besides(x, z) !== way : room.owner(x, z) !== this.o) || !room.fits(x, z, angle, w, d, !!way)) return false;
    room.fill(x, z, angle, w, d);
    this.out.push({ kind, x, z, y: 0, angle, seed: Math.floor(this.rng() * 1e9) });
    return true;
  }
  // Somewhere in a part of the garden, if there is room.
  some(kind: Kind, [u0, u1]: readonly [number, number], [v0, v1]: readonly [number, number], angle?: number, tries = 7) {
    if (v1 <= v0 || u1 <= u0) return undefined;
    for (let i = 0; i < tries; i++) {
      const u = this.between(u0, u1), v = this.between(v0, v1), a = angle ?? this.rng() * 2 * PI;
      if (this.put(kind, u, v, a)) return { u, v, a };
    }
  }
}

// The way into the garden that is nearest to its front, seen from the house.
function driveOf(o: House, room: Room): Drive | undefined {
  let least = 17, found: Drive | undefined;
  for (const tile of room.tiles) for (const d of tile.drives) {
    const away = Math.hypot(d.x - o.x, d.z - o.z), u = d.x + d.length * 0.6 * Math.cos(d.angle), v = d.z + d.length * 0.6 * Math.sin(d.angle);
    if (away < least && room.owner(u, v) === o) [least, found] = [away, d];
  }
  return found;
}

export function garden(o: House, room: Room, out: Item[]) {
  const plot = plotOf(o), { rng, pick } = chances(plot.seed ^ 0x6a09e667), s = new Setter(o, room, out, rng), { style, w, d } = o, { shape } = plot.like;
  if (shape === 'garages' || shape === 'carport' || shape === 'fuel') return;
  const chance = (share: number) => rng() < share, front = d / 2, sides = [-w / 2 - 2.5, w / 2 + 2.5] as const, door = plot.door?.x;
  if (shape === 'hut') return allotment(s, front);
  const deep = Math.max(...[-w / 4, w / 4].map((u) => s.reach(u, front + 0.2, 1, 13))), behind = Math.max(...[-w / 4, w / 4].map((u) => s.reach(u, -front - 0.2, -1, 15)));
  const many = style === 'flats' || style === 'terrace' || style === 'offices', shops = !!plot.like.has.shops;

  // The drive first: what is there has to be there.
  const way = driveOf(o, room);
  if (way && !shops) drive(s, way, rng, pick, many);
  else if (!shops && deep > 2) {
    s.put('letterBox', (door ?? 0) + 1.6, front + deep - 0.4, 0);
    // Without one the bins stand at a corner of the house.
    const side = chance(0.5) ? 1 : -1;
    for (let i = 0; i < pick([2, 2, 3]); i++) s.put('bin', side * (w / 2 - 0.5 - i * 0.72), front + 0.55, 0);
  }
  if (shops) return;
  if (many) return shared(s, front, deep, behind, door ?? 0, chance, pick);

  if (deep > 2) {
    const near = [front + 0.55, front + 0.75] as const, lawn = [front + 1.4, front + deep - 0.4] as const;
    // Along the wall, under the windows.
    const by: Kind[] = pick([['rose', 'rose', 'lavender'], ['hydrangea', 'hydrangea', 'ball'], ['ball', 'ball', 'ball', 'cube'], ['lavender', 'lavender', 'rose'], ['flowers', 'rose', 'shrub'], ['heather', 'juniper', 'ball'], ['trellis', 'rose', 'hydrangea']] as const).slice();
    for (const kind of by) if (chance(0.8)) s.some(kind, [-w / 2 + 0.4, w / 2 - 0.4], near, 0, 4);
    if (chance(0.13)) s.some('flagpole', [-w / 2, w / 2], [front + deep * 0.4, front + deep - 0.3]);
    if (chance(0.45)) s.some('rhododendron', sides, lawn);
    if (chance(0.22)) s.some('rhododendron', sides, lawn);
    for (const [kind, share] of [['juniper', 0.16], ['pampas', 0.1], ['maple', 0.12], ['forsythia', 0.1], ['sapling', 0.3], ['shrub', 0.5], ['shrub', 0.3], ['hydrangea', 0.3], ['greenhouse', 0.03], ['tent', 0.03], ['stones', 0.2]] as const)
      if (chance(share)) s.some(kind, sides, lawn, kind === 'greenhouse' || kind === 'tent' ? 0 : undefined);
    if (chance(0.13)) s.some('bench', [-w / 2 + 1, w / 2 - 1], near, 0);
    for (const [kind, share] of [['cat', 0.1], ['gnome', 0.09], ['birdHouse', 0.1]] as const) if (chance(share)) s.some(kind, sides, lawn);
    if (chance(0.14)) row(s, 'thuja', pick([3, 4, 5]), pick([-1, 1]) * (w / 2 + 0.6), front + deep - 0.9, 0.85, PI / 2);
    // Along the front, inside the hedge: balls at even steps, lavender, or heather.
    const edge = front + deep - 0.1;
    if (chance(0.42)) {
      const kind = pick(['ball', 'lavender', 'lavender', 'heather', 'rose'] as const), step = kind === 'lavender' ? 1.55 : kind === 'ball' ? 1.6 : 1.4;
      row(s, kind, pick([3, 4, 5, 6]), -w / 2 + rng() * 2, edge - 0.3, step, 0);
    }
    if (chance(0.12) && door !== undefined) for (const v of [front + deep * 0.35, front + deep * 0.75]) s.put('pathLamp', door + 0.95, v);
  }

  if (behind > 2.5) {
    const lawn = [-front - behind + 1, -front - 1.6] as const, corner = pick([-1, 1]);
    if (chance(0.72)) {
      const at = s.some('table', [-w / 2, w / 2], [-front - 2.4, -front - 1.5], pick([0, PI / 2, 0.2]));
      if (at && chance(0.5)) s.some('parasol', [at.u - 2.4, at.u + 2.4], [at.v - 2, at.v + 0.6]);
      if (at && chance(0.45)) s.some('grill', [at.u - 3, at.u + 3], [-front - 1.8, -front - 0.6], 0);
    }
    if (chance(0.26)) s.some('trampoline', [-w / 2 - 1, w / 2 + 1], lawn);
    if (chance(0.17)) s.some('greenhouse', [corner * w * 0.2, corner * w * 0.2 + w * 0.5], lawn, pick([0, PI / 2]));
    if (chance(0.22)) for (let i = 0; i < pick([1, 2, 3]); i++) s.some('vegetables', [-w / 2, w / 2], lawn, 0);
    for (const [kind, share] of [['playhouse', 0.08], ['swing', 0.06], ['pool', 0.012], ['woodpile', 0.2], ['bench', 0.15], ['laundry', 0.13], ['hammock', 0.07], ['birdHouse', 0.09], ['shrub', 0.7], ['shrub', 0.5], ['sapling', 0.35], ['rhododendron', 0.25], ['flowers', 0.25]] as const)
      if (chance(share)) s.some(kind, [-w / 2 - 1.5, w / 2 + 1.5], lawn, kind === 'shrub' ? undefined : pick([0, PI / 2]));
  }
}
function row(s: Setter, kind: Kind, n: number, u: number, v: number, step: number, along: number) {
  for (let i = 0; i < n; i++) s.put(kind, u + (along ? 0 : i * step), v - (along ? i * step : 0), 0);
}

// What stands beside the drive, from the pavement in: the letter box at its mouth, the bins,
// and further back whatever has wheels.
function drive(s: Setter, way: Drive, rng: () => number, pick: <T>(list: readonly T[]) => T, many: boolean) {
  const c = Math.cos(way.angle), z = Math.sin(way.angle), side = rng() < 0.5 ? 1 : -1;
  // From a place along the drive and beside it to one seen from the house.
  const local = (t: number, off: number) => {
    const x = way.x + t * c - off * z - s.o.x, y = way.z + t * z + off * c - s.o.z;
    return [x * s.c + y * s.s, y * s.c - x * s.s] as const;
  };
  const turned = way.angle - s.o.angle;
  for (const e of [side, -side]) if (s.put('letterBox', ...local(0.75, e * 1.75), turned + PI / 2, way)) break;
  const n = many ? pick([4, 5, 6, 8]) : pick([2, 2, 2, 3, 3]);
  // They stand in a row along the drive with their fronts to it.
  let left = n;
  for (const e of [side, -side]) for (let t = 1.7; t < way.length - 0.4 && left; t += 0.72) if (s.put('bin', ...local(t, e * 1.88), turned + (e > 0 ? PI : 0), way)) left--;
  if (many) {
    if (rng() < 0.7) s.put('bikeRack', ...local(way.length - 1, -side * 2.6), turned, way);
    return;
  }
  const chance = rng(), big: Kind | '' = chance < 0.17 ? 'trailer' : chance < 0.2 ? 'caravan' : chance < 0.215 ? 'boat' : chance < 0.23 ? 'container' : chance < 0.29 ? 'bikeRack' : chance < 0.32 ? 'basket' : '';
  if (big) {
    const off = 1.45 + sizes[big].w / 2;
    for (const e of [side, -side]) if ([way.length * 0.5, way.length * 0.75, way.length].some((t) => s.put(big, ...local(t, e * off), turned + (big === 'basket' ? e * PI : PI / 2), way))) break;
  }
  // Bicycles lean against the wall of the house.
  if (rng() < 0.32) for (let i = 0; i < pick([1, 1, 2]); i++) {
    const e = rng() < 0.5 ? 1 : -1;
    if (rng() < 0.5) s.some('bicycle', [-s.o.w / 2 + 1, s.o.w / 2 - 1], [s.o.d / 2 + 0.34, s.o.d / 2 + 0.4], 0, 4);
    else for (let k = 0; k < 4; k++) if (s.put('bicycle', e * (s.o.w / 2 + 0.36), s.between(-s.o.d / 3, s.o.d / 3), PI / 2)) break;
  }
}

// Round a block of flats or a terrace: what they share.
function shared(s: Setter, front: number, deep: number, behind: number, door: number, chance: (share: number) => boolean, pick: <T>(list: readonly T[]) => T) {
  const { w } = s.o;
  s.some('letterBank', [door - 3, door + 3], [front + 0.35, front + 0.5], 0);
  if (chance(0.7)) s.some('bikeRack', [-w / 2, w / 2], [front + 1.2, front + Math.max(1.3, deep - 1)], 0);
  if (chance(0.3)) s.some('deepBins', [-w / 2, w / 2], [front + 1.4, front + Math.max(1.5, deep - 0.8)], 0);
  if (chance(0.1)) s.some('saleBoard', [-w / 2, w / 2], [front + deep - 0.8, front + deep - 0.4], 0);
  for (let u = -w / 2 + 1; u < w / 2; u += 4.5) if (chance(0.55)) s.some(pick(['shrub', 'rose', 'hydrangea', 'ball', 'rhododendron'] as const), [u, u + 3], [front + 1.1, front + Math.max(1.2, Math.min(3, deep))]);
  if (behind > 2.5) for (let u = -w / 2; u < w / 2; u += 7) {
    if (chance(0.5)) s.some('table', [u, u + 5], [-front - behind + 1, -front - 1.6], 0);
    if (chance(0.4)) s.some('shrub', [u, u + 5], [-front - behind + 1, -front - 1]);
    if (chance(0.12)) s.some('trampoline', [u, u + 6], [-front - behind + 1, -front - 2]);
  }
}
// A hut among the allotments: beds in rows, and somewhere to sit.
function allotment(s: Setter, front: number) {
  const { w } = s.o, wide = [-w / 2 - 4, w / 2 + 4] as const;
  s.some('table', [-w / 2, w / 2], [front + 1.4, front + 3], 0);
  s.some('parasol', [-w / 2, w / 2], [front + 1, front + 4]);
  for (let i = 0; i < 5; i++) s.some('vegetables', wide, i < 3 ? [front + 1.5, front + 9] : [-front - 7, -front - 1.4], 0);
  s.some('greenhouse', wide, [-front - 6, -front - 1.8], 0);
  for (const kind of ['shrub', 'sapling', 'rose', 'flowers', 'flagpole'] as const) s.some(kind, wide, [front + 1, front + 9]);
}
