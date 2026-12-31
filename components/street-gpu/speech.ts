import type { Said } from '@/lib/street/talk';
import { speechFragment, speechVertex } from '@/lib/street/gpu/shaders/speech';
import { Program, texture, UNIT, type GL } from './chip';

// The bubble of whoever is speaking, over the picture. The page draws the box with its words, and
// sends it again when there is another word in it; here it goes along with their head.

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
// Ink and white of lib/shared/tv-art.ts come with the bubble, so that there is one list of colours.
export class Speech {
  private readonly program: Program;
  private readonly list: WebGLBuffer;
  private readonly shape: WebGLVertexArrayObject;
  private readonly corners = new Float32Array(8 * 6 * 6);
  private count = 0;

  constructor(private readonly gl: GL) {
    this.program = new Program(gl, speechVertex, speechFragment);
    texture(gl, UNIT.art, gl.TEXTURE_2D);
    this.list = gl.createBuffer()!;
    this.shape = gl.createVertexArray()!;
    gl.bindVertexArray(this.shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    gl.bufferData(gl.ARRAY_BUFFER, this.corners.byteLength, gl.DYNAMIC_DRAW);
    for (const at of [0, 1]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 32, at * 16);
    }
    gl.bindVertexArray(null);
  }

  // The box as it is by now.
  art({ pixels, width, height }: NonNullable<Said['art']>) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + UNIT.art);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels));
  }

  // On the way from one moment to the next, if it is still the same one there.
  draw(said: Said, next: Said | undefined, u: number) {
    const { gl } = this, to = next?.line === said.line ? next : said, share = Math.hypot(to.x - said.x, to.y - said.y) < 40 ? u : 0;
    const x = mix(said.x, to.x, share), y = mix(said.y, to.y, share), tailX = mix(said.tail.x, to.tail.x, share), tailY = mix(said.tail.y, to.tail.y, share);
    const { width, height, think, from, ink, white } = said;
    this.count = 0;
    if (think) {
      const middle = x + width / 2, endX = Math.max(x + 18, Math.min(x + width - 18, tailX + (middle > tailX ? 9 : -9))), endY = from === 'below' ? y + 2 : y + height - 2;
      for (const [part, r] of [[0.12, 2.4], [0.6, 3.9]]) for (const [grow, colour] of [[1, ink], [0, white]] as const) {
        const cx = tailX + (endX - tailX) * part, cy = tailY + (endY - tailY) * part, w = r + grow, h = r * 0.8 + grow;
        this.square(cx - w, cy - h, cx + w, cy + h, [-1, -1, 1, 1], [...colour, 2]);
      }
    }
    this.square(x, y, x + width, y + height, [0, 0, 1, 1], [0, 0, 0, 0]);
    if (!think) {
      const middle = Math.max(x + 9, Math.min(x + width - 9, tailX)), up = from === 'below' ? -1 : 1, edge = up < 0 ? y : y + height;
      for (const [half, inside, tip, colour] of [[6, 0, 7, ink], [5, 1, 5.4, white]] as const) {
        this.corner(middle - half, edge - up * inside, 0, 0, [...colour, 1]);
        this.corner(middle + half, edge - up * inside, 0, 0, [...colour, 1]);
        this.corner(middle, edge + up * tip, 0, 0, [...colour, 1]);
      }
    }
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.program.use({ u_art: UNIT.art });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.corners, 0, this.count * 8);
    gl.bindVertexArray(this.shape);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }

  private corner(x: number, y: number, u: number, v: number, colour: readonly number[]) {
    this.corners.set([x, y, u, v, ...colour], this.count++ * 8);
  }
  private square(x0: number, y0: number, x1: number, y1: number, [u0, v0, u1, v1]: number[], colour: readonly number[]) {
    for (const [x, y, u, v] of [[x0, y0, u0, v0], [x1, y0, u1, v0], [x0, y1, u0, v1], [x0, y1, u0, v1], [x1, y0, u1, v0], [x1, y1, u1, v1]]) this.corner(x, y, u, v, colour);
  }
}
