// Everybody who moves, in one list that is drawn in one go. The meshes stay where they are, on the chip,
// and this list says for each corner which corner of the meshes it is and whose: one number, with
// the corner in its lower bits and the row of whoever has it in the upper ones. It is made anew for
// every moment of the street and not for every picture: between two moments only the rows change.
import { PART } from './pose';

// So many bits are the corner, and the rest the row.
export const BITS = 20, ROWS = 4096;
export type Shape = { at: number; corners: number; indices: Uint32Array; whole: number };

export class Stream {
  // The corners, and which three of them are a triangle: first of all that is whole, then of
  // whatever has holes in it.
  refs = new Uint32Array(32768);
  thirds = new Uint32Array(65536);
  corners = 0;
  whole = 0;
  all = 0;
  // Which part of the list of the moment has which row.
  readonly rows = new Int32Array(ROWS);
  private readonly shapes: Shape[] = [];
  many = 0;

  // `shapeOf` gives the mesh of a part, and nothing if there is none or it is no mesh. No more than
  // `most` of them have a row. Says whether it is another list than the last one: often nobody has come or gone.
  build(parts: Float32Array, count: number, shapeOf: (at: number) => Shape | undefined, most = ROWS): boolean {
    const { rows, shapes } = this, were = this.many;
    let corners = 0, thirds = 0, same = true;
    this.many = 0;
    for (let i = 0, k = 0; i < count && this.many < most; i++, k += PART) {
      const shape = shapeOf(k);
      if (!shape) continue;
      same &&= shapes[this.many] === shape;
      shapes[this.many] = shape;
      rows[this.many++] = k;
      corners += shape.corners;
      thirds += shape.indices.length;
    }
    if (same && were === this.many) return false;
    shapes.length = this.many;
    if (corners > this.refs.length) this.refs = new Uint32Array(corners * 2);
    if (thirds > this.thirds.length) this.thirds = new Uint32Array(thirds * 2);
    const { refs, thirds: list } = this;
    let at = 0;
    for (let row = 0; row < this.many; row++) {
      const { at: from, corners: size } = shapes[row], whose = row << BITS;
      for (let i = 0; i < size; i++) refs[at++] = whose | (from + i);
    }
    this.corners = at;
    let next = 0;
    for (const holes of [false, true]) {
      let first = 0;
      for (let row = 0; row < this.many; row++) {
        const { corners: size, indices, whole } = shapes[row];
        for (let i = holes ? whole : 0, end = holes ? indices.length : whole; i < end; i++) list[next++] = first + indices[i];
        first += size;
      }
      if (!holes) this.whole = next;
    }
    this.all = next;
    return true;
  }
}
