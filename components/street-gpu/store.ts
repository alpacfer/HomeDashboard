import { Room } from '@/lib/street/gpu/room';
import { STRIDE, type Solid } from '@/lib/street/gpu/vertex';
import { portion, type Span } from '@/lib/street/gpu/runs';
import type { GL } from './chip';

// Everything that stands still on the graphics chip, in a few long lists. The chip is asked for
// another one when all of them are full, and gets it back when there is nothing in it any more: at dusk
// there are two copies of the street for a while, and a television has little memory.

// Corners and thirds of triangles in one list. The largest thing there is has sixteen thousand. Each of the
// runs of lib/street/gpu/vertex has its own part of every list, so that all of one kind lies side by side.
const CORNERS = 98304, ROOMS = [118784, 1536, 24576, 3072, 45056], STARTS = ROOMS.map((_, k) => ROOMS.slice(0, k).reduce((sum, n) => sum + n, 0)), THIRDS = ROOMS.reduce((sum, n) => sum + n, 0);

type Page = { corners: Room; rooms: Room[]; vertices: WebGLBuffer; indices: WebGLBuffer; shape: WebGLVertexArrayObject };
export type Kept = { page: number; at: number; size: number; lists: Span[] };

export class Store {
  readonly pages: (Page | undefined)[] = [];

  constructor(private readonly gl: GL) {}

  add({ vertices, indices, runs, corners }: Solid): Kept | undefined {
    const { gl, pages } = this;
    if (!corners || corners > CORNERS || runs.some((many, k) => many > ROOMS[k])) return undefined;
    for (let page = 0; ; page++) {
      // First whatever there is, and then a new one in the first empty place.
      if (page === pages.length) {
        const gone = pages.indexOf(undefined);
        page = gone < 0 ? page : gone;
        pages[page] = this.page();
      }
      const on = pages[page];
      if (!on) continue;
      const { corners: room, vertices: list, indices: order, shape } = on, at = room.take(corners);
      if (at === undefined) continue;
      // Each of the runs in its own part of the list, or none of them.
      const got = runs.map((many, k) => on.rooms[k].take(many));
      if (got.includes(undefined)) {
        room.give(at, corners);
        got.forEach((from, k) => from !== undefined && on.rooms[k].give(from, runs[k]));
        continue;
      }
      const lists = runs.map((many, k): Span => ({ page, from: STARTS[k] + got[k]!, many }));
      for (let i = 0; i < indices.length; i++) indices[i] += at;
      gl.bindBuffer(gl.ARRAY_BUFFER, list);
      gl.bufferSubData(gl.ARRAY_BUFFER, at * STRIDE, vertices);
      // The order of the corners belongs to the shape, so that has to be on for this.
      gl.bindVertexArray(shape);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      let first = 0;
      for (const { from, many } of lists) {
        if (many) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, from * 4, indices, first, many);
        first += many;
      }
      gl.bindVertexArray(null);
      return { page, at, size: corners, lists };
    }
  }

  // What it leaves is nothing: triangles whose three corners are one. See `runs`.
  drop({ page: number, at, size, lists }: Kept) {
    const { gl } = this, page = this.pages[number]!;
    page.corners.give(at, size);
    lists.forEach(({ from, many }, k) => page.rooms[k].give(from - STARTS[k], many));
    if (!page.corners.used) {
      this.pages[number] = undefined;
      gl.deleteVertexArray(page.shape);
      gl.deleteBuffer(page.vertices);
      gl.deleteBuffer(page.indices);
      return;
    }
    gl.bindVertexArray(page.shape);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, page.indices);
    for (const { from, many } of lists) if (many) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, from * 4, new Uint32Array(many));
    gl.bindVertexArray(null);
  }

  get corners() {
    return this.pages.reduce((sum, page) => sum + (page?.corners.used ?? 0), 0);
  }

  private page(): Page {
    const { gl } = this, vertices = gl.createBuffer()!, indices = gl.createBuffer()!, shape = gl.createVertexArray()!;
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, CORNERS * STRIDE, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, THIRDS * 4, gl.STATIC_DRAW);
    // As ./vertex in lib/street/gpu has them.
    for (const [place, size, type, at] of [[0, 3, gl.FLOAT, 0], [1, 2, gl.FLOAT, 12], [2, 4, gl.UNSIGNED_BYTE, 20], [3, 4, gl.UNSIGNED_BYTE, 24], [4, 4, gl.BYTE, 28], [5, 4, gl.BYTE, 32]]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, type, false, STRIDE, at);
    }
    gl.bindVertexArray(null);
    return { corners: new Room(CORNERS), rooms: ROOMS.map((n) => new Room(n)), vertices, indices, shape };
  }
}

// Many orders in one call, where the browser has that. It checks every call and sends it to another
// process, and both take longer than what the chip's own driver does for an order.
export type Many = { multiDrawElementsWEBGL(mode: number, counts: Int32Array, from: number, type: number, offsets: Int32Array, at: number, draws: number): void };

// What of a store is drawn in one pass, page by page.
export class Batch {
  private pages = new Int32Array(256);
  private counts = new Int32Array(256);
  private offsets = new Int32Array(256);
  private readonly together: Many | null;
  draws = 0;
  triangles = 0;

  constructor(private readonly gl: GL, private readonly store: Store) {
    this.together = gl.getExtension('WEBGL_multi_draw') as Many | null;
  }

  clear() {
    this.draws = this.triangles = 0;
  }

  readonly put = (page: number, from: number, many: number) => {
    const at = this.draws++;
    if (at === this.pages.length) [this.pages, this.counts, this.offsets] = [this.pages, this.counts, this.offsets].map((old) => {
      const made = new Int32Array(old.length * 2);
      made.set(old);
      return made;
    });
    this.pages[at] = page;
    this.counts[at] = many;
    this.offsets[at] = from * 4;
    this.triangles += many / 3;
  };

  // Puts a part of all this into another batch: see `portion`.
  part(from: number, many: number, into: Batch) {
    into.clear();
    portion(this.pages, this.counts, this.offsets, this.draws, from, many, into.put);
  }

  draw() {
    const { gl, pages, counts, offsets, store, together, draws } = this;
    for (let i = 0, next = 0; i < draws; i = next) {
      while (next < draws && pages[next] === pages[i]) next++;
      // What was put here some pictures ago may be gone by now.
      const page = store.pages[pages[i]];
      if (!page) continue;
      gl.bindVertexArray(page.shape);
      if (together) together.multiDrawElementsWEBGL(gl.TRIANGLES, counts, i, gl.UNSIGNED_INT, offsets, i, next - i);
      else for (let k = i; k < next; k++) gl.drawElements(gl.TRIANGLES, counts[k], gl.UNSIGNED_INT, offsets[k]);
    }
    gl.bindVertexArray(null);
  }
}
