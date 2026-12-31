// Where there is room for something small: what is already taken round a place by the houses,
// the hedges, the trees, the drives, the roads and the railway, and by what was put there
// before.
import { decks } from '../../plan/paving';
import { roadPose } from '../../traffic';
import { crossings, halfAt, nearest, roads, TRACK, WALK } from '../roads';
import { fenceSize, frontOf } from '../fronts';
import { homes as lived } from '../homes';
import { BRINK, rail } from '../rail';
import { taken } from '@/lib/street/plan/kongelysvej';
import { byCreek } from '../creek';
import { plotOf } from '../plots';
import { SIDE, tileOf, type Drive, type House, type Tile } from '../tiles';

type Rect = { x: number; z: number; c: number; s: number; w: number; d: number };
type Line = { x: number; z: number; c: number; s: number; length: number; half: number };
type Round = { x: number; z: number; r: number };
const outside = ({ x, z, c, s, w, d }: Rect, px: number, pz: number) => {
  const u = Math.abs((px - x) * c + (pz - z) * s) - w, v = Math.abs((pz - z) * c - (px - x) * s) - d;
  return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v);
};
const from = ({ x, z, c, s, length, half }: Line, px: number, pz: number) => {
  const t = Math.max(0, Math.min(length, (px - x) * c + (pz - z) * s));
  const u = px - x - t * c, v = pz - z - t * s;
  return Math.sqrt(u * u + v * v) - half;
};
const rectOf = (o: { x: number; z: number; angle: number }, w: number, d: number, u = 0, v = 0): Rect => {
  const c = Math.cos(o.angle), s = Math.sin(o.angle);
  return { x: o.x + c * u - s * v, z: o.z + s * u + c * v, c, s, w, d };
};
const lineOf = (o: { x: number; z: number; angle: number; length: number }, half: number): Line => ({ x: o.x, z: o.z, c: Math.cos(o.angle), s: Math.sin(o.angle), length: o.length, half });

// The ground of the Lidl and of the station, where everything has its place already.
const closed: readonly (readonly (readonly [number, number])[])[] = [
  [[-897, -615], [-884, -604.5], [-853, -595], [-838, -590.3], [-803, -583], [-803, -690], [-812, -694], [-828, -698.5], [-843, -720], [-852.5, -712], [-852.5, -703], [-878, -659.5]],
  [[-706, -560], [-664, -612], [-706, -690], [-726, -684], [-783, -655], [-783, -604], [-785.5, -575.5], [-767.5, -570], [-757, -564], [-752, -552], [-716, -570]],
];
export const shut = (x: number, z: number) => closed.some((line) => {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[i], [bx, bz] = line[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
});

const tracks = rail.slice(1).map(([bx, bz], i): Line => {
  const [ax, az] = rail[i], length = Math.hypot(bx - ax, bz - az);
  return { x: ax, z: az, c: (bx - ax) / length, s: (bz - az) / length, length, half: BRINK };
});

// The two streets that come out of the square, to the back of their pavements: they go on a
// little way past the edge of it, and Kongelysvej is none of the roads of the town.
const ELLEGÅRDSVEJ = halfAt(roads.avenue, 0) + TRACK + WALK;
const ours = decks.map(({ north, from, to, edge }): Line => {
  const a = roadPose(from, 0, north), b = roadPose(to, 0, north), length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x, z: a.z, c: (b.x - a.x) / length, s: (b.z - a.z) / length, length, half: north ? edge : ELLEGÅRDSVEJ };
});

// Where those walk who live here: from the pavement to the door, and round a car in the drive.
// The bins and the letter box may stand at its mouth.
const MOUTH = 3, ROUND = 2.2, PATH = 0.6;
const walks = lived.map(({ drive, walk }) => ({
  x: drive.x, z: drive.z,
  lines: [
    lineOf({ x: drive.x + MOUTH * Math.cos(drive.angle), z: drive.z + MOUTH * Math.sin(drive.angle), angle: drive.angle, length: drive.length - MOUTH }, ROUND),
    ...walk.slice(1).map((b, i) => lineOf({ ...walk[i], angle: Math.atan2(b.z - walk[i].z, b.x - walk[i].x), length: Math.hypot(b.x - walk[i].x, b.z - walk[i].z) }, PATH)),
  ],
}));

// The last few tiles that were asked for. Reading one is quick, but every cell asks for four.
const read = new Map<string, Tile>(), KEPT = 9;
export function tileAt(i: number, j: number): Tile {
  const key = i + ',' + j;
  let tile = read.get(key);
  if (tile) read.delete(key);
  else tile = tileOf(key);
  read.set(key, tile);
  if (read.size > KEPT) for (const [old] of read) {
    read.delete(old);
    break;
  }
  return tile;
}

const steps: (readonly [number, number])[] = [];
for (let u = -7; u <= 7; u += 0.5) for (let v = -7; v <= 7; v += 0.5) if (Math.hypot(u, v) <= 7) steps.push([u, v]);
steps.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

export type Home = { o: House; rect: Rect; shed: boolean };
// What is within `reach` of (x, z).
export class Room {
  readonly homes: Home[] = [];
  readonly tiles: Tile[] = [];
  private readonly hedges: Line[] = [];
  private readonly drives: (Line & { way: Drive })[] = [];
  private readonly lanes: Line[] = [];
  private readonly lots: Rect[] = [];
  private readonly trunks: Round[] = [];
  // In front of every door, and on its steps, one walks.
  private readonly doors: Rect[] = [];
  private readonly tracks: Line[] = [];
  private readonly walks: Line[];
  private readonly ours: Line[];
  private readonly taken: Round[] = [];
  private readonly roads;

  constructor(private readonly x: number, private readonly z: number, private readonly reach: number) {
    const near = (o: { x: number; z: number }, size: number) => Math.abs(o.x - x) < reach + size && Math.abs(o.z - z) < reach + size;
    for (let j = Math.floor((z - reach) / SIDE); j <= Math.floor((z + reach) / SIDE); j++) for (let i = Math.floor((x - reach) / SIDE); i <= Math.floor((x + reach) / SIDE); i++) {
      const tile = tileAt(i, j);
      this.tiles.push(tile);
      for (const o of tile.houses) if (near(o, (o.w + o.d) / 2)) {
        this.homes.push({ o, rect: rectOf(o, o.w / 2, o.d / 2), shed: o.style === 'shed' || o.style === 'garage' });
        if (o.style === 'shed' || o.style === 'garage') continue;
        const { door, foot } = plotOf(o);
        if (door) this.doors.push(rectOf(o, 0.75, 1.1 + foot, door.x, o.d / 2 + 1 + foot));
      }
      for (const o of tile.hedges) if (near(o, o.length)) this.hedges.push(lineOf(o, Math.max(0.08, fenceSize(frontOf(o).kind)[1] / 2)));
      for (const o of tile.drives) if (near(o, o.length)) this.drives.push({ ...lineOf(o, 1.4), way: o });
      for (const o of tile.lanes) if (near(o, o.length)) this.lanes.push(lineOf(o, o.half + (o.kind === 'street' ? 1.5 : 0.1)));
      for (const o of tile.lots) if (near(o, o.w + o.d)) this.lots.push(rectOf(o, o.w / 2, o.d / 2));
      for (const o of tile.trees) if (near(o, 2)) this.trunks.push({ x: o.x, z: o.z, r: o.kind === 'bush' || o.kind === 'column' || o.kind === 'spruce' ? o.height * 0.24 : 0.25 });
    }
    for (const o of tracks) if (from(o, x, z) < 1.5 * reach) this.tracks.push(o);
    this.ours = ours.filter((o) => from(o, x, z) < 1.5 * reach);
    this.walks = walks.filter((o) => near(o, 24)).flatMap((o) => o.lines);
    this.roads = Object.values(roads).filter((road) => nearest(road, x, z).away < reach + 16);
  }

  // How far a place is behind the pavement of the nearest road.
  behind(x: number, z: number) {
    let least = Infinity;
    for (const road of this.roads) {
      const { d, off, away } = nearest(road, x, z), edge = halfAt(road, d) + TRACK + WALK;
      least = Math.min(least, (d < 0 || d > road.length ? away : Math.abs(off)) - edge);
    }
    for (const o of this.ours) least = Math.min(least, from(o, x, z));
    for (const { x: u, z: v } of Object.values(crossings)) least = Math.min(least, Math.hypot(u - x, v - z) - 24);
    return least;
  }
  // The house whose garden this is: the nearest one.
  owner(x: number, z: number): House | undefined {
    let least = Infinity, found: House | undefined;
    for (const { o, rect, shed } of this.homes) if (!shed) {
      const away = outside(rect, x, z);
      if (away < least) [least, found] = [away, o];
    }
    return found;
  }
  // Whether everything round a place has been read: what is further off may be a road.
  knows(x: number, z: number) {
    return Math.max(Math.abs(x - this.x), Math.abs(z - this.z)) < this.reach - 1;
  }
  // The drive that a place is next to.
  besides(x: number, z: number): Drive | undefined {
    let least = 3, found: Drive | undefined;
    for (const o of this.drives) {
      const away = from(o, x, z);
      if (away < least) [least, found] = [away, o.way];
    }
    return found;
  }
  // Whether something `r` round fits there. Nothing stands in a drive, and right beside one
  // only what belongs there: the bins and the letter box.
  free(x: number, z: number, r: number, beside = false) {
    for (const o of this.taken) if (Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
    for (const { rect } of this.homes) if (outside(rect, x, z) < r) return false;
    if (byCreek(x, z, r - 1) || taken(x, z, r)) return false;
    for (const o of this.hedges) if (from(o, x, z) < r) return false;
    for (const o of this.lanes) if (from(o, x, z) < r) return false;
    for (const o of this.drives) if (from(o, x, z) < r + (beside ? 0 : 0.95)) return false;
    for (const o of this.walks) if (from(o, x, z) < r) return false;
    for (const o of this.doors) if (outside(o, x, z) < r) return false;
    for (const o of this.lots) if (outside(o, x, z) < r) return false;
    for (const o of this.trunks) if (Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
    if (this.behind(x, z) < r) return false;
    for (const o of this.tracks) if (from(o, x, z) < r) return false;
    return !shut(x, z);
  }
  // Whether something of that size fits, turned that way.
  fits(x: number, z: number, angle: number, w: number, d: number, beside = true) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return rounds(w, d).every((p) => {
      const u = x + c * p.u - s * p.v, v = z + s * p.u + c * p.v;
      return this.knows(u, v) && this.free(u, v, p.r, beside);
    });
  }
  // The place nearest to a given one where it does, up to seven metres away: what was seen in
  // a picture is put down within a few steps of it, and the map has its own idea of the hedge.
  nearby(x: number, z: number, angle: number, w: number, d: number) {
    for (const [u, v] of steps) if (this.fits(x + u, z + v, angle, w, d)) return { x: x + u, z: z + v };
  }
  // Whether a side street or a drive goes over the pavement here.
  mouth(x: number, z: number, margin: number) {
    return this.lanes.some((o) => from({ ...o, x: o.x - 9 * o.c, z: o.z - 9 * o.s, length: o.length + 18 }, x, z) < margin) || this.drives.some((o) => from({ ...o, x: o.x - 7 * o.c, z: o.z - 7 * o.s, length: o.length + 7 }, x, z) < margin);
  }
  // Whether it stands in a drive itself.
  inDrive(x: number, z: number) {
    return this.drives.some((o) => from({ ...o, x: o.x - 3 * o.c, z: o.z - 3 * o.s, length: o.length + 3 }, x, z) < 0.3);
  }
  fill(x: number, z: number, angle: number, w: number, d: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const p of rounds(w, d)) this.taken.push({ x: x + c * p.u - s * p.v, z: z + s * p.u + c * p.v, r: p.r });
  }
}

// What is long is a row of round ones: where they are along it, and how large.
export function rounds(w: number, d: number): { u: number; v: number; r: number }[] {
  const r = Math.min(w, d) / 2, long = Math.max(w, d) / 2 - r, n = long < 0.05 ? 1 : 1 + Math.ceil(long / r);
  return Array.from({ length: n }, (_, i) => {
    const at = n === 1 ? 0 : -long + (2 * long * i) / (n - 1);
    return w > d ? { u: at, v: 0, r } : { u: 0, v: at, r };
  });
}
