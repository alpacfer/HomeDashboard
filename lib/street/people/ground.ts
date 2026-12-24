// What stands in the way of somebody on foot, and where: the walls, posts, hedges,
// benches and parked cars of the block, filed by the square they are in, so that
// whoever takes a step looks at the few beside them and not at two hundred.
import type { Body } from '@/lib/street/physics';
import { signals } from '@/lib/street/traffic';

// A rectangle on the ground: its middle, the way it lies, and half its length and width.
export type Block = { x: number; z: number; c: number; s: number; length: number; width: number };

const CELL = 5, REACH = 3, SIZE = 90, HALF = (SIZE * CELL) / 2;
const cellOf = (x: number, z: number) => {
  const u = Math.floor((x + HALF) / CELL), v = Math.floor((z + HALF) / CELL);
  return u < 0 || v < 0 || u >= SIZE || v >= SIZE ? -1 : v * SIZE + u;
};

// How far a place is from a rectangle, and less than 0 inside it.
export function away(b: Block, x: number, z: number) {
  const dx = x - b.x, dz = z - b.z;
  const u = Math.abs(dx * b.c + dz * b.s) - b.length, v = Math.abs(dz * b.c - dx * b.s) - b.width;
  if (u <= 0 || v <= 0) return Math.max(u, v);
  return Math.sqrt(u * u + v * v);
}

// The posts of the traffic lights are none of the fixtures, because their lamps change.
const posts = signals.map(({ x, z, angle }) => ({ x, z, angle, length: 0.18, width: 0.18 }));

const none: readonly Block[] = [];
export class Ground {
  private cells = new Map<number, Block[]>();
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
      if (kind === 'wall' || kind === 'pole' || kind === 'parked') this.file(fixtures[i]);
    }
    for (const post of posts) this.file(post);
  }
  private file({ x, z, angle, length, width }: Pick<Body, 'x' | 'z' | 'angle' | 'length' | 'width'>) {
    const block = { x, z, c: Math.cos(angle), s: Math.sin(angle), length: length / 2, width: width / 2 };
    const spanX = Math.abs(block.c) * block.length + Math.abs(block.s) * block.width + REACH;
    const spanZ = Math.abs(block.s) * block.length + Math.abs(block.c) * block.width + REACH;
    for (let u = x - spanX; u < x + spanX + CELL; u += CELL) for (let v = z - spanZ; v < z + spanZ + CELL; v += CELL) {
      const cell = cellOf(u, v);
      if (cell < 0) continue;
      const cx = (Math.floor(u / CELL) + 0.5) * CELL, cz = (Math.floor(v / CELL) + 0.5) * CELL;
      if (away(block, cx, cz) > CELL * 0.71 + REACH) continue;
      const list = this.cells.get(cell);
      if (!list) this.cells.set(cell, [block]);
      else if (!list.includes(block)) list.push(block);
    }
  }

  // Everything within three metres of a place, and perhaps a little more.
  around(x: number, z: number) {
    return this.cells.get(cellOf(x, z)) ?? none;
  }
}
