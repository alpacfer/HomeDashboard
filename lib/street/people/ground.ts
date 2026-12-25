// What stands in the way of somebody on foot, and where: the walls, posts, hedges,
// benches and parked cars of the block, filed by the square they are in, so that
// whoever takes a step looks at the few beside them and not at two hundred.
import type { Body } from '@/lib/street/physics';
import { signals } from '@/lib/street/traffic';
import { townBlocks } from './town/blocks';

// A rectangle on the ground: its middle, the way it lies, and half its length and width.
export type Block = { x: number; z: number; c: number; s: number; length: number; width: number };

// The squares are numbered from far beyond the town, so that none of them is below nought.
const CELL = 5, REACH = 3, FROM = 1200, ROW = 1024;
const cellOf = (x: number, z: number) => Math.floor((z + FROM) / CELL) * ROW + Math.floor((x + FROM) / CELL);
type Cells = Map<number, Block[]>;

// How far a place is from a rectangle, and less than 0 inside it.
export function away(b: Block, x: number, z: number) {
  const dx = x - b.x, dz = z - b.z;
  const u = Math.abs(dx * b.c + dz * b.s) - b.length, v = Math.abs(dz * b.c - dx * b.s) - b.width;
  if (u <= 0 || v <= 0) return Math.max(u, v);
  return Math.sqrt(u * u + v * v);
}

// The posts of the traffic lights are none of the fixtures, because their lamps change.
const posts = signals.map(({ x, z, angle }) => ({ x, z, angle, length: 0.18, width: 0.18 }));

type Lying = Pick<Body, 'x' | 'z' | 'angle' | 'length' | 'width'>;
function file(cells: Cells, { x, z, angle, length, width }: Lying) {
  const block = { x, z, c: Math.cos(angle), s: Math.sin(angle), length: length / 2, width: width / 2 };
  const spanX = Math.abs(block.c) * block.length + Math.abs(block.s) * block.width + REACH;
  const spanZ = Math.abs(block.s) * block.length + Math.abs(block.c) * block.width + REACH;
  for (let u = x - spanX; u < x + spanX + CELL; u += CELL) for (let v = z - spanZ; v < z + spanZ + CELL; v += CELL) {
    const cx = (Math.floor(u / CELL) + 0.5) * CELL, cz = (Math.floor(v / CELL) + 0.5) * CELL;
    if (away(block, cx, cz) > CELL * 0.71 + REACH) continue;
    const cell = cellOf(u, v), list = cells.get(cell);
    if (!list) cells.set(cell, [block]);
    else if (!list.includes(block)) list.push(block);
  }
}
// The town stands as it stands, for everybody and by day and night. Where it begins the
// square has things of its own.
const BEGINS = -165, SHARED = -230;
let town: Cells | undefined;
function filed() {
  if (!town) {
    town = new Map();
    for (const block of townBlocks) file(town, block);
  }
  return town;
}

const none: readonly Block[] = [];
export class Ground {
  private cells: Cells = new Map();
  private readonly town = filed();
  private of?: readonly Body[];
  private first?: Body;

  // Takes in the fixtures of the block, once. Day and night have a list of their own.
  learn(fixtures: readonly Body[]) {
    if (this.of === fixtures && this.first === fixtures[0]) return;
    this.of = fixtures;
    this.first = fixtures[0];
    this.cells = new Map();
    for (let i = 0; i < fixtures.length; i++) {
      const { kind } = fixtures[i];
      if (kind === 'wall' || kind === 'pole' || kind === 'parked') file(this.cells, fixtures[i]);
    }
    for (const post of posts) file(this.cells, post);
    for (const block of townBlocks) if (block.x > SHARED) file(this.cells, block);
  }

  // Everything within three metres of a place, and perhaps a little more.
  around(x: number, z: number) {
    const cell = cellOf(x, z);
    return (x < BEGINS ? this.cells.get(cell) ?? this.town.get(cell) : this.cells.get(cell)) ?? none;
  }
}
