import { layFor, type Lay } from '@/lib/street/gpu/frame';
import { LEAN } from '@/lib/street/gpu/shaders/common';
import { heightFragment, heightVertex } from '@/lib/street/gpu/shaders/solid';
import { poolFragment, poolVertex } from '@/lib/street/gpu/shaders/lights';
import type { Eye } from '@/lib/street/gpu/timeline';
import { Program, surface, texture, UNIT, type GL } from './chip';
import type { Batch } from './store';

// The maps that lie on the ground round the camera: how high everything is, seen along the sun
// and from straight above, and where the lamps shine. Each is drawn again only when the camera has
// come far enough, on the same cells, so nobody sees it happen.

// Cells to a side, and half of how many metres they are.
const SUN = { cells: 2048, half: 102.4 }, OVER = { cells: 1024, half: 85.12 }, POOLS = { cells: 512, half: 128 };
// How far the camera may get from the middle of what it was drawn for, as a share of that, and how
// long a map waits when only something far off has been built meanwhile.
const STRAYS = 0.12, PATIENCE = 1500;

type Map = { texture: WebGLTexture; surface: WebGLFramebuffer; cells: number; half: number; lay: Lay; drawn: number; stale: boolean };

export class Maps {
  private readonly programs: Program[];
  private readonly pool: Program;
  readonly sun: Map;
  readonly over: Map;
  readonly pools: Map;
  private readonly lamps: WebGLVertexArrayObject;
  // Where the lamps are, for whoever else draws something at each of them.
  readonly bulbs: WebGLBuffer;
  private many = 0;

  constructor(private readonly gl: GL) {
    this.programs = [false, true].map((cut) => new Program(gl, heightVertex(cut), heightFragment(cut)));
    this.pool = new Program(gl, poolVertex, poolFragment);
    this.sun = this.heights(UNIT.sun, SUN);
    this.over = this.heights(UNIT.over, OVER);
    // The same map without the comparing, for whoever wants to know how high it is.
    const plain = gl.createSampler()!;
    gl.samplerParameteri(plain, gl.TEXTURE_COMPARE_MODE, gl.NONE);
    gl.samplerParameteri(plain, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.samplerParameteri(plain, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0 + UNIT.tops);
    gl.bindTexture(gl.TEXTURE_2D, this.over.texture);
    gl.bindSampler(UNIT.tops, plain);
    const lit = texture(gl, UNIT.pools, gl.TEXTURE_2D);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, POOLS.cells, POOLS.cells);
    this.pools = { ...blank(POOLS), texture: lit, surface: surface(gl, gl.COLOR_ATTACHMENT0, lit) };
    this.bulbs = gl.createBuffer()!;
    this.lamps = gl.createVertexArray()!;
    gl.bindVertexArray(this.lamps);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bulbs);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }

  private heights(unit: number, size: { cells: number; half: number }): Map {
    const { gl } = this, made = texture(gl, unit, gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size.cells, size.cells);
    return { ...blank(size), texture: made, surface: surface(gl, gl.DEPTH_ATTACHMENT, made) };
  }

  // Something was built, or is gone. `now` is for what cannot wait.
  stale(now = false) {
    for (const map of [this.sun, this.over]) {
      map.stale = true;
      if (now) map.drawn = -Infinity;
    }
  }

  light(lamps: Float32Array) {
    const { gl } = this;
    this.many = lamps.length / 3;
    this.pools.stale = true;
    this.pools.drawn = -Infinity;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bulbs);
    gl.bufferData(gl.ARRAY_BUFFER, lamps, gl.STATIC_DRAW);
  }

  // Squares, one for every lamp, with the program that is on.
  atLamps() {
    const { gl } = this;
    gl.bindVertexArray(this.lamps);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.many);
    gl.bindVertexArray(null);
  }
  get burning() {
    return this.many;
  }

  // Whether a map has to be drawn again for this camera, and where it lies then.
  private due(map: Map, eye: Eye, ground: number, lean: readonly [number, number], now: number, share?: number) {
    const lay = layFor(eye, ground, map.half, map.cells, lean, share), far = Math.hypot(lay.x - map.lay.x, lay.z - map.lay.z);
    if (far < map.half * STRAYS && Math.abs(lay.top - map.lay.top) < 20 && !(map.stale && now - map.drawn > PATIENCE)) return false;
    map.lay = lay;
    map.drawn = now;
    map.stale = false;
    return true;
  }

  // `solids` puts everything that is on a map into a batch: first what is whole, then the rest.
  height(kind: 'sun' | 'over', eye: Eye, ground: number, now: number, solids: (lay: Lay, lean: readonly [number, number]) => readonly [Batch, Batch]) {
    const { gl } = this, map = this[kind], lean = kind === 'sun' ? LEAN : ([0, 0] as const);
    if (!this.due(map, eye, ground, lean, now)) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.surface);
    gl.viewport(0, 0, map.cells, map.cells);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const { x, z, half, top } = map.lay;
    solids(map.lay, lean).forEach((batch, i) => {
      const program = this.programs[i].use(i ? { u_skins: UNIT.town } : {});
      gl.uniform4f(program.at('u_map'), x, z, 1 / half, top);
      gl.uniform2f(program.at('u_lean'), lean[0], lean[1]);
      batch.draw();
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  shine(eye: Eye, now: number) {
    const { gl, pools } = this;
    if (!this.due(pools, eye, 0, [0, 0], now, 0.55)) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, pools.surface);
    gl.viewport(0, 0, pools.cells, pools.cells);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform4f(this.pool.use().at('u_map'), pools.lay.x, pools.lay.z, 1 / pools.half, 0);
    this.atLamps();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
const blank = ({ cells, half }: { cells: number; half: number }) => ({ cells, half, lay: { x: Infinity, z: 0, half, top: 0 }, drawn: -Infinity, stale: true });
