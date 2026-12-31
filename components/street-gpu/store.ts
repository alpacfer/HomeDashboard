import { Room } from '@/lib/street/gpu/room';
import { STRIDE, type Solid } from '@/lib/street/gpu/vertex';
import type { Span } from '@/lib/street/gpu/runs';
import type { GL } from './chip';

// Everything that stands still on the graphics chip, in a few long lists. The chip is asked for
// another one when all of them are full, and gets it back when there is nothing in it any more: at dusk
// there are two copies of the street for a while, and a television has little memory.

// Corners and thirds of triangles in one list. The largest thing there is has sixteen thousand. What
// has holes in it comes last in every list, so that all that is whole lies side by side.
const CORNERS = 98304, WHOLE = 118784, HOLED = 45056;

type Page = { corners: Room; whole: Room; holed: Room; vertices: WebGLBuffer; indices: WebGLBuffer; shape: WebGLVertexArrayObject };
export type Kept = { at: number; size: number; whole: Span; cut: Span };

export class Store {
  readonly pages: (Page | undefined)[] = [];

  constructor(private readonly gl: GL) {}

  add({ vertices, indices, whole, corners }: Solid): Kept | undefined {
    const { gl, pages } = this, holed = indices.length - whole;
    if (!corners || corners > CORNERS || whole > WHOLE || holed > HOLED) return undefined;
    for (let page = 0; ; page++) {
      // First whatever there is, and then a new one in the first empty place.
      if (page === pages.length) {
        const gone = pages.indexOf(undefined);
        page = gone < 0 ? page : gone;
        pages[page] = this.page();
      }
      const on = pages[page];
      if (!on) continue;
      const { corners: room, whole: one, holed: other, vertices: list, indices: order, shape } = on, at = room.take(corners);
      if (at === undefined) continue;
      const from = one.take(whole), next = from === undefined ? undefined : other.take(holed);
      if (from === undefined || next === undefined) {
        room.give(at, corners);
        if (from !== undefined) one.give(from, whole);
        continue;
      }
      for (let i = 0; i < indices.length; i++) indices[i] += at;
      gl.bindBuffer(gl.ARRAY_BUFFER, list);
      gl.bufferSubData(gl.ARRAY_BUFFER, at * STRIDE, vertices);
      // The order of the corners belongs to the shape, so that has to be on for this.
      gl.bindVertexArray(shape);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      if (whole) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, from * 4, indices, 0, whole);
      if (holed) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, (WHOLE + next) * 4, indices, whole, holed);
      gl.bindVertexArray(null);
      return { at, size: corners, whole: { page, from, many: whole }, cut: { page, from: WHOLE + next, many: holed } };
    }
  }

  // What it leaves is nothing: triangles whose three corners are one. See `runs`.
  drop({ at, size, whole, cut }: Kept) {
    const { gl } = this, page = this.pages[whole.page]!;
    page.corners.give(at, size);
    page.whole.give(whole.from, whole.many);
    page.holed.give(cut.from - WHOLE, cut.many);
    if (!page.corners.used) {
      this.pages[whole.page] = undefined;
      gl.deleteVertexArray(page.shape);
      gl.deleteBuffer(page.vertices);
      gl.deleteBuffer(page.indices);
      return;
    }
    gl.bindVertexArray(page.shape);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, page.indices);
    for (const { from, many } of [whole, cut]) if (many) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, from * 4, new Uint32Array(many));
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
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, (WHOLE + HOLED) * 4, gl.STATIC_DRAW);
    // As ./vertex in lib/street/gpu has them.
    for (const [place, size, type, at] of [[0, 3, gl.FLOAT, 0], [1, 2, gl.FLOAT, 12], [2, 4, gl.UNSIGNED_BYTE, 20], [3, 4, gl.UNSIGNED_BYTE, 24], [4, 4, gl.BYTE, 28], [5, 4, gl.BYTE, 32]]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, type, false, STRIDE, at);
    }
    gl.bindVertexArray(null);
    return { corners: new Room(CORNERS), whole: new Room(WHOLE), holed: new Room(HOLED), vertices, indices, shape };
  }
}

// What of a store is drawn in one pass, order by order.
export class Batch {
  private list = new Int32Array(3 * 256);
  draws = 0;
  triangles = 0;

  constructor(private readonly gl: GL, private readonly store: Store) {}

  clear() {
    this.draws = this.triangles = 0;
  }

  readonly put = (page: number, from: number, many: number) => {
    const at = this.draws++ * 3;
    if (at === this.list.length) {
      const old = this.list;
      (this.list = new Int32Array(old.length * 2)).set(old);
    }
    this.list[at] = page;
    this.list[at + 1] = from;
    this.list[at + 2] = many;
    this.triangles += many / 3;
  };

  draw() {
    const { gl, list, store } = this;
    for (let i = 0, page = -1; i < this.draws * 3; i += 3) {
      if (list[i] !== page) gl.bindVertexArray(store.pages[(page = list[i])]!.shape);
      gl.drawElements(gl.TRIANGLES, list[i + 2], gl.UNSIGNED_INT, list[i + 1] * 4);
    }
    gl.bindVertexArray(null);
  }
}
