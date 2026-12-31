import { layFor, type Lay } from '@/lib/street/gpu/frame';
import { LEAN } from '@/lib/street/gpu/shaders/common';
import { heightFragment, heightVertex } from '@/lib/street/gpu/shaders/solid';
import { poolFragment, poolVertex } from '@/lib/street/gpu/shaders/lights';
import type { Eye } from '@/lib/street/gpu/timeline';
import { Program, surface, texture, UNIT, type GL } from './chip';
import type { Batch } from './store';
import type { Lying } from './town';

// The maps that lie on the ground round the camera: how high everything is, seen along the sun
// and from straight above, and where the lamps shine. Each is drawn again only when the camera has
// come far enough, on the same cells, so nobody sees it happen.
//
// A map of heights is as many triangles as a picture, and every three or four seconds one picture had to draw one as
// well: two milliseconds more on the stick, just when there were none to spare. So there are two of each: one that is looked at, and behind it the next one, which is drawn
// a portion a picture and takes its place when it is done.

// Cells to a side, and half of how many metres they are.
const SUN = { cells: 2048, half: 102.4 }, OVER = { cells: 1024, half: 85.12 }, POOLS = { cells: 512, half: 128 };
// How far the camera may get from the middle of what it was drawn for, as a share of that, and how
// long a map waits when only something far off has been built meanwhile.
const STRAYS = 0.12, PATIENCE = 1500;
// So many corners of triangles are a portion. Farther than this, as a share again, there is no time for portions.
const PORTION = 30_000, LOST = 0.4;

type Sheet = { texture: WebGLTexture; surface: WebGLFramebuffer };
type Map = Sheet & { cells: number; half: number; lay: Lay; drawn: number; stale: boolean };
// The next one of a map: where it will lie, what is on it, and how much of that has been drawn.
type Next = { lay: Lay; batches: readonly [Batch, Batch]; done: number };
type Heights = Map & { back: Sheet; next?: Next };
const countOf = ([whole, cut]: Next['batches']) => (whole.triangles + cut.triangles) * 3;

export class Maps {
  private readonly programs: Program[];
  private readonly pool: Program;
  readonly sun: Heights;
  readonly over: Heights;
  private readonly some: Batch;
  // When a portion was last drawn. One a picture is enough.
  private worked = -Infinity;
  readonly pools: Map;
  private readonly lamps: WebGLVertexArrayObject;
  // Where the lamps are, for whoever else draws something at each of them.
  readonly bulbs: WebGLBuffer;
  private many = 0;

  constructor(private readonly gl: GL, some: Batch) {
    this.some = some;
    this.programs = [false, true].map((cut) => new Program(gl, heightVertex(cut), heightFragment(cut)));
    this.pool = new Program(gl, poolVertex, poolFragment);
    this.sun = this.heights(UNIT.sun, SUN);
    this.over = this.heights(UNIT.over, OVER);
    // The same map without the comparing, for whoever wants to know how high it is.
    const plain = gl.createSampler()!;
    gl.samplerParameteri(plain, gl.TEXTURE_COMPARE_MODE, gl.NONE);
    gl.samplerParameteri(plain, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.samplerParameteri(plain, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.show('over');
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

  private heights(unit: number, size: { cells: number; half: number }): Heights {
    const { gl } = this, sheet = () => {
      const made = texture(gl, unit, gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size.cells, size.cells);
      return { texture: made, surface: surface(gl, gl.DEPTH_ATTACHMENT, made) };
    };
    const back = sheet();
    return { ...blank(size), ...sheet(), back };
  }
  // Whoever looks at a map finds it at its unit, and the one from above at a second one.
  private show(kind: Lying) {
    const { gl } = this;
    for (const unit of kind === 'sun' ? [UNIT.sun] : [UNIT.over, UNIT.tops]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, this[kind].texture);
    }
  }

  // Something was built, or is gone. `now` is for what cannot wait.
  stale(now = false) {
    for (const map of [this.sun, this.over]) {
      map.stale = true;
      if (!now) continue;
      map.drawn = -Infinity;
      map.next = undefined;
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

  // Where a map has to be drawn again for this camera, if it has to.
  private due(map: Map, eye: Eye, ground: number, lean: readonly [number, number], now: number, share?: number): Lay | undefined {
    const lay = layFor(eye, ground, map.half, map.cells, lean, share), far = Math.hypot(lay.x - map.lay.x, lay.z - map.lay.z);
    if (far < map.half * STRAYS && Math.abs(lay.top - map.lay.top) < 20 && !(map.stale && now - map.drawn > PATIENCE)) return undefined;
    map.stale = false;
    return lay;
  }

  // `solids` puts everything that is on a map into two batches: what is whole, and the rest.
  height(kind: Lying, eye: Eye, ground: number, now: number, solids: (map: Lying, lay: Lay, lean: readonly [number, number]) => readonly [Batch, Batch]) {
    const map = this[kind], lean = kind === 'sun' ? LEAN : ([0, 0] as const);
    if (!map.next) {
      const lay = this.due(map, eye, ground, lean, now);
      if (!lay) return;
      map.next = { lay, batches: solids(kind, lay, lean), done: 0 };
    }
    const { next } = map, all = countOf(next.batches), whole = map.drawn === -Infinity || Math.hypot(next.lay.x - map.lay.x, next.lay.z - map.lay.z) > map.half * LOST;
    if (!whole && this.worked === now) return;
    this.worked = now;
    this.portion(map.back, map.cells, next, lean, whole ? all : PORTION);
    if (next.done < all) return;
    const { texture, surface } = map;
    Object.assign(map, map.back, { back: { texture, surface }, lay: next.lay, drawn: now, next: undefined });
    this.show(kind);
  }

  private portion({ surface }: Sheet, cells: number, next: Next, lean: readonly [number, number], most: number) {
    const { gl, some } = this, { lay: { x, z, half, top }, batches } = next;
    gl.bindFramebuffer(gl.FRAMEBUFFER, surface);
    gl.viewport(0, 0, cells, cells);
    if (!next.done) gl.clear(gl.DEPTH_BUFFER_BIT);
    let first = 0;
    batches.forEach((batch, i) => {
      const many = batch.triangles * 3, from = Math.max(0, next.done - first), end = Math.min(many, next.done + most - first);
      first += many;
      if (end <= from) return;
      batch.part(from, end - from, some);
      const program = this.programs[i].use(i ? { u_skins: UNIT.town } : {});
      gl.uniform4f(program.at('u_map'), x, z, 1 / half, top);
      gl.uniform2f(program.at('u_lean'), lean[0], lean[1]);
      some.draw();
    });
    next.done += most;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  shine(eye: Eye, now: number) {
    const { gl, pools } = this;
    const lay = this.due(pools, eye, 0, [0, 0], now, 0.55);
    if (!lay) return;
    pools.lay = lay;
    pools.drawn = now;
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
