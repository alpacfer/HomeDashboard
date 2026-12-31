import { BEAM, INDOORS, matrix, PART, POSE } from '@/lib/street/gpu/pose';
import { Room } from '@/lib/street/gpu/room';
import { Stream, type Shape } from '@/lib/street/gpu/stream';
import { DYES, ROWS, type Clothes } from '@/lib/street/gpu/wardrobe';
import { texture, UNIT, type GL } from './chip';

// Everybody who moves. Each part of them is a mesh and a place. The corners of the meshes are a texture,
// and so are the places, with a row for every part: then one order draws all of them. See
// lib/street/gpu/stream.
const TALL = 2048, WIDE = 4;
// A row of the texture of corners has so many, each in two of its cells, and there are so many rows.
const LINE = 1024, LINES = 384;

export class Cast {
  private readonly room = new Room(LINE * LINES);
  private readonly shapes: (Shape | undefined)[] = [];
  private readonly stream = new Stream();
  private readonly shape: WebGLVertexArrayObject;
  private readonly refs: WebGLBuffer;
  private readonly thirds: WebGLBuffer;
  private rows = new Float32Array(TALL * WIDE * 4);
  private lights: number[] = [];
  private on?: object;
  // The headlights: which row theirs begin with, and how many there are.
  beams = { first: 0, many: 0 };

  constructor(private readonly gl: GL) {
    texture(gl, UNIT.parts, gl.TEXTURE_2D, { filter: gl.NEAREST });
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WIDE, TALL);
    texture(gl, UNIT.dyes, gl.TEXTURE_2D, { filter: gl.NEAREST });
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, DYES, ROWS);
    texture(gl, UNIT.corners, gl.TEXTURE_2D, { filter: gl.NEAREST });
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, LINE * 2, LINES);
    this.shape = gl.createVertexArray()!;
    this.refs = gl.createBuffer()!;
    this.thirds = gl.createBuffer()!;
    gl.bindVertexArray(this.shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.refs);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.thirds);
    gl.bindVertexArray(null);
  }

  dress({ meshes, dyes, drop }: Clothes) {
    const { gl, room, shapes } = this;
    for (const id of drop) {
      const shape = shapes[id];
      if (shape) room.give(shape.at, shape.corners);
      shapes[id] = undefined;
    }
    gl.activeTexture(gl.TEXTURE0 + UNIT.corners);
    for (const { id, vertices, indices, whole, corners } of meshes) {
      const at = corners ? room.take(corners) : undefined;
      shapes[id] = at === undefined ? undefined : { at, corners, indices, whole };
      if (at === undefined) continue;
      const cells = new Uint32Array(vertices);
      // As much of a row as there is left of it, then whole rows, then the rest.
      for (let done = 0; done < corners; ) {
        const x = (at + done) % LINE, y = Math.floor((at + done) / LINE), left = corners - done, high = x || left < LINE ? 1 : Math.floor(left / LINE), wide = Math.min(LINE - x, left);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x * 2, y, wide * 2, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, cells, done * 8);
        done += wide * high;
      }
    }
    gl.activeTexture(gl.TEXTURE0 + UNIT.dyes);
    for (const { row, colours } of dyes) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, DYES, 1, gl.RGBA, gl.UNSIGNED_BYTE, colours);
  }

  // Where everybody is now. `moment` is what the list of them is of: as long as that is the same, only
  // their places are other ones.
  place(parts: Float32Array, count: number, moment: object) {
    const { gl, rows, stream, shapes } = this;
    if (moment !== this.on) {
      this.on = moment;
      this.lights = [];
      for (let i = 0, k = 0; i < count; i++, k += PART) if (parts[k + 3] & BEAM) this.lights.push(k);
      const other = stream.build(parts, count, (k) => (parts[k + 3] & BEAM ? undefined : shapes[parts[k + 1]]), TALL - this.lights.length);
      if (other) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.refs);
        gl.bufferData(gl.ARRAY_BUFFER, stream.refs, gl.STREAM_DRAW, 0, stream.corners);
        gl.bindVertexArray(this.shape);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, stream.thirds, gl.STREAM_DRAW, 0, stream.all);
        gl.bindVertexArray(null);
      }
      this.beams = { first: stream.many, many: this.lights.length };
    }
    const all = stream.many + this.lights.length;
    for (let row = 0; row < all; row++) {
      const at = row * 16, k = row < stream.many ? stream.rows[row] : this.lights[row - stream.many];
      matrix(rows, at, parts[k + POSE], parts[k + POSE + 1], parts[k + POSE + 2], parts[k + POSE + 3], parts[k + POSE + 4], parts[k + POSE + 5], parts[k + POSE + 6], parts[k + POSE + 7]);
      rows[at + 12] = row < stream.many ? parts[k + 2] : parts[k + 1] / 10;
      rows[at + 13] = parts[k + 4];
      rows[at + 14] = parts[k + 3] & INDOORS ? 1 : 0;
    }
    if (!all) return;
    gl.activeTexture(gl.TEXTURE0 + UNIT.parts);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, all, gl.RGBA, gl.FLOAT, rows);
  }

  get corners() {
    return this.room.used;
  }
  // How many corners of triangles have holes in them, or have not.
  many(cut: boolean) {
    return cut ? this.stream.all - this.stream.whole : this.stream.whole;
  }
  draw(cut: boolean) {
    const { gl } = this, many = this.many(cut);
    if (!many) return;
    gl.bindVertexArray(this.shape);
    gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_INT, cut ? this.stream.whole * 4 : 0);
    gl.bindVertexArray(null);
  }
}
