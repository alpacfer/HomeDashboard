import { swarm } from '@/lib/street/weather';
import { fallFragment, fallVertex } from '@/lib/street/gpu/shaders/falling';
import { beamFragment, beamVertex, haloFragment, haloVertex, streakFragment, streakVertex } from '@/lib/street/gpu/shaders/lights';
import { Program, UNIT, type GL } from './chip';
import type { Maps } from './maps';

// What is laid over a picture when all that is solid is there: the light of lamps and cars, and
// whatever falls out of the sky. All of it is made at the start: see `Program`.
const DROPS = 8800, FLAKES = 8200;

export class Air {
  private readonly nothing: WebGLVertexArrayObject;
  private readonly streak: Program;
  private readonly beam: Program;
  private readonly halo: Program;
  private readonly falls: Record<'rain' | 'snow', { shape: WebGLVertexArrayObject; many: number; program: Program }>;

  constructor(private readonly gl: GL) {
    this.nothing = gl.createVertexArray()!;
    this.streak = new Program(gl, streakVertex, streakFragment);
    this.beam = new Program(gl, beamVertex, beamFragment);
    this.halo = new Program(gl, haloVertex, haloFragment);
    this.falls = { rain: this.swarm(false), snow: this.swarm(true) };
  }

  draw({ maps, beams, end, night, wet, rain, snow, inside }: { maps: Maps; beams: { first: number; many: number }; end: number; night: boolean; wet: number; rain: number; snow: number; inside: boolean }) {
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
      const { shape, many, program } = this.falls[kind];
      program.use({ u_tops: UNIT.tops });
      gl.uniform1f(program.at('u_nearest'), inside ? 2.4 : 1.6);
      gl.bindVertexArray(shape);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(many * Math.min(1, much)));
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  private swarm(flake: boolean) {
    const { gl } = this, { count, x, y, z, speed, gleam, number } = swarm(flake, flake ? FLAKES : DROPS), rows = new Float32Array(count * 6);
    // By number, so that a lighter shower has the first of them.
    for (let i = 0; i < count; i++) rows.set([x[i], y[i], z[i], Math.round((speed[i] / (flake ? 1.15 : 6.8) - 0.78) * 570), gleam[i], number[i]], number[i] * 6);
    const shape = gl.createVertexArray()!;
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW);
    for (const [at, size, from] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 24, from);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
    return { shape, many: count, program: new Program(gl, fallVertex(flake), fallFragment(flake)) };
  }
}
