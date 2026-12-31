// The few things that WebGL makes long-winded: a program out of two texts, a texture, a list.

export type GL = WebGL2RenderingContext;

// A program, with where its uniforms are. What it reads of a picture comes in one block. The chip is not
// asked how it went before the program is used for the first time, because that answer has to be waited for: so
// all of them can be begun at the start, and none holds a picture up on the evening when it begins to snow.
export class Program {
  readonly program: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private shaders: WebGLShader[];
  private ready = false;

  constructor(private readonly gl: GL, vertex: string, fragment: string) {
    const program = (this.program = gl.createProgram()!);
    this.shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, source]) => {
      const shader = gl.createShader(kind as number)!;
      gl.shaderSource(shader, source as string);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
  }

  private check() {
    const { gl, program, shaders } = this;
    this.ready = true;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error('[street] ' + [gl.getProgramInfoLog(program), ...shaders.map((shader) => gl.getShaderInfoLog(shader))].filter(Boolean).join('\n'));
    for (const shader of shaders) gl.deleteShader(shader);
    this.shaders = [];
    const block = gl.getUniformBlockIndex(program, 'Frame');
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(program, block, 0);
  }

  at(name: string) {
    let place = this.places.get(name);
    if (place === undefined) this.places.set(name, (place = this.gl.getUniformLocation(this.program, name)));
    return place;
  }

  // Use it, with its textures on the units given.
  use(units: Record<string, number> = {}) {
    if (!this.ready) this.check();
    this.gl.useProgram(this.program);
    for (const name in units) this.gl.uniform1i(this.at(name), units[name]);
    return this;
  }
}

type Options = { filter?: number; small?: number; wrap?: number };
export function texture(gl: GL, unit: number, target: number, { filter = gl.LINEAR, small = filter, wrap = gl.CLAMP_TO_EDGE }: Options = {}) {
  const made = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(target, made);
  for (const [name, value] of [[gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_MIN_FILTER, small], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(target, name, value);
  return made;
}

// Somewhere to draw that is not the screen.
export function surface(gl: GL, attachment: number, on: WebGLTexture) {
  const made = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, made);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, on, 0);
  if (attachment === gl.DEPTH_ATTACHMENT) {
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return made;
}

// Which texture is on which unit. Each stays there, so that nothing is ever bound anew in a picture.
export const UNIT = { town: 0, cast: 1, parts: 2, dyes: 3, sun: 4, over: 5, tops: 6, pools: 7, ground: 8, lanes: 9, sky: 10, woods: 11, art: 12, work: 13, corners: 14 } as const;
