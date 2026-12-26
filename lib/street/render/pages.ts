// A map of the town seen from above, or along the rays of the sun, for a camera that may
// be anywhere in it. All of it at the size of the maps of the square would be a hundred
// megabytes. So it is cut into pages of 64 x 64 cells, and only those that a camera looks
// at are made, each when it is needed.
//
// A page holds what there is to know about its place, and that never changes. Forgetting
// one costs the time to make it again and nothing else, so the ones that nobody has asked
// for the longest make room for others. No picture depends on which are there.
export const PAGE = 64;
const BITS = 6, INSIDE = PAGE - 1, CELLS = PAGE * PAGE;
// Pages to a side of the whole world, whose origin is the corner in the middle.
const ACROSS = 256, WRAP = ACROSS - 1, MIDDLE = ACROSS / 2;
// The cell that x or z = 0 is in. What is less than that lies west or north.
export const ORIGIN = MIDDLE * PAGE;
// Steps to a metre in the cells of a map of heights, and what a place has where there is
// nothing at all.
export const FINE = 64, NOTHING = -32768;

// Fills in the cells of the page whose first one is (u, v), counted from the origin. They
// hold `empty` already. Says whether it had anything to put there.
export type Fill = (u: number, v: number, cells: Float32Array) => boolean;
const slate = new Float32Array(CELLS);

export class Pages {
  // Which page has a place. 0 is none, and 1 is the one for all places that are empty.
  private readonly table = new Int16Array(ACROSS * ACROSS);
  private cells = new Int16Array(0);
  // Of every page where it lies in the table, and when it was last asked for.
  private readonly places: Int32Array;
  private readonly used: Float64Array;
  private count = 2;
  private tick = 0;
  // How many were made in all.
  made = 0;

  // `scale` is how many cells there are to a metre, and `most` how many pages at a time.
  constructor(readonly scale: number, readonly most: number, private readonly empty: number, private readonly fill: Fill) {
    this.places = new Int32Array(most + 2);
    this.used = new Float64Array(most + 2);
  }

  // What the map has at a cell, counted so that none is negative: see ORIGIN. Makes the
  // page if it has to. Whole numbers in and out, or each would be an object to a loop over
  // the pixels.
  at(u: number, v: number) {
    const page = this.table[((v >> BITS) & WRAP) << 8 | ((u >> BITS) & WRAP)] || this.make(u >> BITS, v >> BITS);
    return this.cells[page << 12 | (v & INSIDE) << BITS | (u & INSIDE)];
  }

  // The same if the page is there. If not, nothing is made and nothing is known.
  peek(u: number, v: number): number | undefined {
    const page = this.table[((v >> BITS) & WRAP) << 8 | ((u >> BITS) & WRAP)];
    return page ? this.cells[page << 12 | (v & INSIDE) << BITS | (u & INSIDE)] : undefined;
  }

  // Whether no cell of an area is as high as its last number: from u and v, to u and v, and
  // that, as `Tops` has it. False as well if one of the pages is not there: nothing is made.
  below(area: Float64Array, corner: number) {
    const { table, cells } = this, limit = area[4];
    const left = (area[0] + corner) | 0, right = (area[2] + corner) | 0, bottom = (area[3] + corner) | 0;
    for (let v = (area[1] + corner) | 0; v <= bottom; v++) for (let u = left; u <= right; ) {
      const page = table[((v >> BITS) & WRAP) << 8 | ((u >> BITS) & WRAP)], next = ((u >> BITS) + 1) << BITS;
      if (!page) return false;
      if (page > 1) {
        const row = page << 12 | (v & INSIDE) << BITS;
        for (let i = row | (u & INSIDE), end = row | Math.min(INSIDE, right - u + (u & INSIDE)); i <= end; i++) if (cells[i] >= limit) return false;
      }
      u = next;
    }
    return true;
  }

  // Whether the page is there, by its number across and down. One that is asked for stays
  // for a while longer.
  has(across: number, down: number) {
    const page = this.table[(down & WRAP) << 8 | (across & WRAP)];
    if (page > 1) this.used[page] = ++this.tick;
    return page > 0;
  }

  make(across: number, down: number) {
    const { most, places, used, table, empty } = this, place = (down & WRAP) << 8 | (across & WRAP);
    if (table[place]) return table[place];
    this.made++;
    if (!this.cells.length) this.cells = new Int16Array((most + 2) * CELLS).fill(empty, 0, 2 * CELLS);
    // Making it may make others first, so the paper is only taken once it is written.
    slate.fill(empty);
    if (!this.fill((across - MIDDLE) * PAGE, (down - MIDDLE) * PAGE, slate)) return (table[place] = 1);
    let page = this.count;
    if (page < most + 2) this.count++;
    else {
      page = 2;
      for (let i = 3; i < most + 2; i++) if (used[i] < used[page]) page = i;
      if (places[page] >= 0) table[places[page]] = 0;
    }
    this.cells.set(slate, page * CELLS);
    places[page] = place;
    used[page] = ++this.tick;
    return (table[place] = page);
  }

  // Those that `gone` names, by their first cells, no longer hold.
  forget(gone: (u: number, v: number) => boolean = () => true) {
    const { table, used, places } = this;
    for (let place = 0; place < table.length; place++) {
      const page = table[place];
      if (!page || !gone(((place & WRAP) - MIDDLE) * PAGE, ((place >> 8) - MIDDLE) * PAGE)) continue;
      table[place] = 0;
      if (page < 2) continue;
      used[page] = 0;
      places[page] = -1;
    }
  }

  get bytes() {
    return this.cells.byteLength + this.table.byteLength;
  }
}
