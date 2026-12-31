import type { Frame } from '@/lib/street/gpu/frame';
import { Shower } from '@/lib/street/gpu/shower';
import { swarm } from '@/lib/street/weather';
import { fallFragment, fallVertex } from '@/lib/street/gpu/shaders/falling';
import { beamFragment, beamVertex, haloFragment, haloVertex, streakFragment, streakVertex } from '@/lib/street/gpu/shaders/lights';
import { Program, UNIT, type GL } from './chip';
import type { Maps } from './maps';
import type { Many } from './store';

// What is laid over a picture when all that is solid is there: the light of lamps and cars, and
// whatever falls out of the sky. All of it is made at the start: see `Program`.
const DROPS = 8800, FLAKES = 8200;

export class Air {
  private readonly nothing: WebGLVertexArrayObject;
  private readonly streak: Program;
  private readonly beam: Program;
  private readonly halo: Program;
  private readonly falls: Record<'rain' | 'snow', { shape: WebGLVertexArrayObject; shower: Shower; many: number; program: Program }>;

  // The columns of drops that are drawn: how many corners of each, and where in the list they begin.
  private readonly counts = new Int32Array(96);
  private readonly offsets = new Int32Array(96);
  private readonly together: Many | null;

  constructor(private readonly gl: GL) {
    this.together = gl.getExtension('WEBGL_multi_draw') as Many | null;
    this.nothing = gl.createVertexArray()!;
    this.streak = new Program(gl, streakVertex, streakFragment);
    this.beam = new Program(gl, beamVertex, beamFragment);
    this.halo = new Program(gl, haloVertex, haloFragment);
    this.falls = { rain: this.swarm(false), snow: this.swarm(true) };
  }

  draw({ frame, maps, beams, end, night, wet, rain, snow, inside }: { frame: Frame; maps: Maps; beams: { first: number; many: number }; end: number; night: boolean; wet: number; rain: number; snow: number; inside: boolean }) {
    const { gl } = this;
    if (!night && !rain && !snow) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (night) {
      if (wet > 0.05 && maps.burning) {
        this.streak.use({ u_ground: UNIT.ground, u_over: UNIT.over });
        maps.atLamps();
      }
      if (beams.many) {
        const program = this.beam.use({ u_parts: UNIT.parts });
        gl.uniform1i(program.at('u_first'), beams.first);
        gl.bindVertexArray(this.nothing);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, beams.many);
      }
      if (maps.burning) {
        const program = this.halo.use();
        gl.uniform1f(program.at('u_end'), end);
        maps.atLamps();
      }
    }
    for (const [kind, much] of [['rain', rain], ['snow', snow]] as const) {
      if (!much) continue;
      const { shape, shower, many, program } = this.falls[kind];
      program.use({ u_tops: UNIT.tops });
      gl.uniform1f(program.at('u_nearest'), inside ? 2.4 : 1.6);
      gl.bindVertexArray(shape);
      const { counts, offsets, together } = this;
      let draws = 0;
      shower.look(frame, Math.round(many * Math.min(1, much)), (from, more) => {
        // Columns that lie side by side in the list go together.
        if (draws && offsets[draws - 1] + counts[draws - 1] * 2 === from * 12) counts[draws - 1] += more * 6;
        else {
          offsets[draws] = from * 12;
          counts[draws++] = more * 6;
        }
      });
      if (together) together.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_SHORT, offsets, 0, draws);
      else for (let i = 0; i < draws; i++) gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_SHORT, offsets[i]);
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  private swarm(flake: boolean) {
    const { gl } = this, drops = swarm(flake, flake ? FLAKES : DROPS), { count, x, y, z, speed, gleam, number } = drops, shower = new Shower(drops);
    // Each of them four times, for its corners, and the two triangles between those.
    const rows = new Float32Array(count * 4 * 6), thirds = new Uint16Array(count * 6);
    shower.order.forEach((i, at) => {
      for (let k = 0; k < 4; k++) rows.set([x[i], y[i], z[i], Math.round((speed[i] / (flake ? 1.15 : 6.8) - 0.78) * 570), gleam[i], number[i]], (at * 4 + k) * 6);
      thirds.set([0, 1, 2, 2, 1, 3].map((k) => at * 4 + k), at * 6);
    });
    const shape = gl.createVertexArray()!;
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW);
    for (const [at, size, from] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 24, from);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, thirds, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { shape, shower, many: count, program: new Program(gl, fallVertex(flake), fallFragment(flake)) };
  }
}
