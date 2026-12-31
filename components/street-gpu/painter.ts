import { TALL, WIDE } from '@/lib/street/gpu/backdrop';
import { Frame } from '@/lib/street/gpu/frame';
import { skyFragment, skyVertex, STRIPS } from '@/lib/street/gpu/shaders/sky';
import { solidFragment, solidVertex, type Traits } from '@/lib/street/gpu/shaders/solid';
import { LEVELS, SIDE, STARTS, TEXEL, type Skin } from '@/lib/street/gpu/skins';
import { GROUND, LANES, STACK, type Delivery } from '@/lib/street/gpu/supply';
import type { Told } from '@/lib/street/gpu/teller';
import type { Eye } from '@/lib/street/gpu/timeline';
import { STACK as CLOTHS, type Clothes } from '@/lib/street/gpu/wardrobe';
import { CUT, LANE, MARK, WHOLE, WORD } from '@/lib/street/gpu/vertex';
import { atmosphere } from '@/lib/street/weather';
import { Air } from './air';
import { Cast } from './cast';
import { Program, texture, UNIT, type GL } from './chip';
import { Maps } from './maps';
import { Speech } from './speech';
import { Town } from './town';

// One picture of the street, drawn by the graphics chip. This is the order of it, and what does
// each of the steps is in the files beside this one. It knows no clock and no screen: whoever has
// it says where everybody is (lib/street/gpu/timeline).

export type Surface = HTMLCanvasElement | OffscreenCanvas;
export function contextOf(surface: Surface, options: WebGLContextAttributes = {}) {
  return surface.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, desynchronized: false, powerPreference: 'high-performance', ...options }) as GL | null;
}

// The maps that a picture needs in such a light and weather. Whoever moves is never wet.
const unitsOf = ({ sun, night, wet, white }: Traits, moving: boolean) =>
  ({ ...(sun ? { u_sun: UNIT.sun } : {}), ...(night ? { u_pools: UNIT.pools } : {}), ...((wet || white) && !moving ? { u_ground: UNIT.ground, u_lanes: UNIT.lanes, u_over: UNIT.over } : {}) }) as Record<string, number>;

export type Share = 'street' | 'holes' | 'people' | 'sky' | 'air';
export class Painter {
  private readonly frame = new Frame();
  private readonly solids = new Map<string, Program>();
  private readonly sky: Program;
  // How many times each pixel is looked at.
  readonly samples: number;
  private readonly smooth: boolean;
  // Looks along a texture that lies flat before the camera, for the signs on the road.
  private readonly lengthwise: WebGLSampler;
  private readonly numbers: WebGLBuffer;
  private readonly nothing: WebGLVertexArrayObject;
  private readonly maps: Maps;
  private readonly air: Air;
  private readonly speech: Speech;
  readonly town: Town;
  readonly cast: Cast;
  private readonly reaches = new Float32Array(126 * 2);
  private line?: number;
  // What is left out, to see how long the chip takes for it: see ./trial.
  without?: Share;

  constructor(private readonly gl: GL) {
    this.samples = gl.getParameter(gl.SAMPLES) as number;
    this.smooth = this.samples > 1;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.town = new Town(gl);
    this.cast = new Cast(gl);
    this.stack(UNIT.town, STACK);
    this.stack(UNIT.cast, CLOTHS);
    this.lengthwise = gl.createSampler()!;
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.samplerParameteri(this.lengthwise, name, value);
    const several = gl.getExtension('EXT_texture_filter_anisotropic');
    if (several) gl.samplerParameterf(this.lengthwise, several.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(several.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
    this.maps = new Maps(gl, this.town.spare);
    this.air = new Air(gl);
    this.speech = new Speech(gl);
    texture(gl, UNIT.ground, gl.TEXTURE_2D, { small: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT });
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, GROUND, GROUND);
    texture(gl, UNIT.lanes, gl.TEXTURE_2D, { wrap: gl.REPEAT });
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, LANES.squares * LANES.cells, LANES.squares * LANES.cells);
    for (const [unit, high] of [[UNIT.sky, TALL], [UNIT.woods, 1]]) {
      texture(gl, unit, gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDE, high);
    }
    this.sky = new Program(gl, skyVertex, skyFragment);
    this.begin();
    this.nothing = gl.createVertexArray()!;
    this.numbers = gl.createBuffer()!;
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.numbers);
    gl.bufferData(gl.UNIFORM_BUFFER, this.frame.block.byteLength, gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }

  // Textures that lie on each other, each with its smaller copies. A road seen from its own height is
  // far shorter than wide on the screen. A chip can look at it several times for that, but that is
  // eight texels for nearly every pixel of the picture, and only words are any better for it: see `COLOURS`
  // in lib/street/gpu/shaders/solid.
  private stack(unit: number, many: number) {
    const { gl } = this;
    texture(gl, unit, gl.TEXTURE_2D_ARRAY, { small: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT });
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, LEVELS, gl.RG8, SIDE, SIDE, many);
  }
  private skins(unit: number, skins: readonly Skin[]) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    for (const { layer, texels } of skins) for (let k = 0; k < LEVELS; k++)
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, k, 0, 0, layer, SIDE >> k, SIDE >> k, 1, gl.RG, gl.UNSIGNED_BYTE, texels, STARTS[k] * TEXEL);
  }

  // How many orders the last picture took, and how many corners there are on the chip.
  get orders() {
    return this.town.batches.reduce((sum, { draws }) => sum + draws, 0) + Number(this.cast.many(false) > 0) + Number(this.cast.many(true) > 0);
  }
  get triangles() {
    return this.town.batches.reduce((sum, { triangles }) => sum + triangles, 0) + (this.cast.many(false) + this.cast.many(true)) / 3;
  }
  get corners() {
    return this.town.store.corners + this.cast.corners;
  }

  take(delivery: Delivery) {
    const { gl } = this, { skins, reaches, sky, ground, lanes } = delivery;
    if (skins) this.skins(UNIT.town, skins);
    if (reaches) reaches.forEach(([from, to], i) => this.reaches.set([from, Math.min(to, 1e9)], i * 2));
    if (sky) for (const [unit, high, pixels] of [[UNIT.sky, TALL, sky.pixels], [UNIT.woods, 1, sky.woods]] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, high, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }
    if (ground) {
      gl.activeTexture(gl.TEXTURE0 + UNIT.ground);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GROUND, GROUND, gl.RGBA, gl.UNSIGNED_BYTE, ground);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    if (lanes) {
      gl.activeTexture(gl.TEXTURE0 + UNIT.lanes);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, lanes.u, lanes.v, LANES.cells, LANES.cells, gl.RED, gl.UNSIGNED_BYTE, lanes.cells);
    }
    if (this.town.take(delivery)) this.maps.stale(delivery.ready !== undefined);
  }

  dress(clothes: Clothes) {
    this.skins(UNIT.cast, clothes.skins);
    this.cast.dress(clothes);
  }

  // Every pair of programs there can be, before the first picture. Whoever moves is never wet.
  private begin() {
    for (const [sun, night] of [[true, false], [false, false], [false, true]]) for (const kind of [{}, { cut: true }, { mark: true }]) {
      if (!kind.mark) this.solid({ sun, night, ...kind, parts: true });
      for (const wet of [false, true]) for (const white of [false, true]) this.solid({ sun, night, ...kind, wet, white });
    }
  }
  private solid({ parts = false, sun = false, night = false, wet = false, white = false, cut = false, mark = false }: Traits) {
    const traits = { parts, sun, night, wet: wet && !parts, white: white && !parts, cut, smooth: cut && this.smooth, mark }, key = Object.values(traits).map(Number).join('');
    let program = this.solids.get(key);
    if (!program) this.solids.set(key, (program = new Program(this.gl, solidVertex(traits), solidFragment(traits))));
    return program;
  }

  // What is laid over something else, by how much of each pixel it covers: see lib/street/gpu/paint.
  private lay(day: Traits, ...runs: number[]) {
    const { gl } = this, batches = runs.map((run) => this.town.batches[run]);
    if (this.without === 'street' || !batches.some(({ draws }) => draws)) return;
    this.solid({ ...day, mark: true }).use({ u_skins: UNIT.town, ...unitsOf(day, false) });
    gl.bindSampler(UNIT.town, this.lengthwise);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const batch of batches) batch.draw();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindSampler(UNIT.town, null);
  }

  // Until the chip has really done everything it was told. Nothing in a picture may ask for this.
  wait() {
    const { gl } = this;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  // The maps on the ground are drawn again with the next picture.
  redraw() {
    this.maps.stale(true);
  }

  // `now` is a clock in milliseconds, for the maps that are drawn from time to time.
  draw(told: Told, eye: Eye, parts: Float32Array, count: number, width: number, height: number, now: number, next?: { to?: Told; u: number }) {
    const { gl, frame, maps, town, cast } = this, { light, kind, climate, ground } = told, night = light === 'night', air = atmosphere(kind, light), wet = climate.wet > 0.02, white = climate.cover > 0.01;
    if (!town.ready) return false;
    const lamps = town.burning(told.out), sun = !night && air.sun > 0, falls = climate.rain > 0 || climate.snow > 0;
    if (lamps) maps.light(lamps);
    if (sun) maps.height('sun', eye, ground, now, town.on);
    if (wet || white || falls) maps.height('over', eye, ground, now, town.on);
    if (night) maps.shine(eye, now);
    frame.aim(eye, width, height, { air, climate, high: light === 'day' }, maps.sun.lay, maps.over.lay, maps.pools.lay);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.numbers);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame.block);
    town.look(frame);
    cast.place(parts, count, told);

    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const day = { sun, night, wet, white };
    // First whatever hides something, and then what has holes or is not all there.
    for (const cut of [false, true]) {
      if (cut) this.lay(day, LANE, MARK);
      if (cut && this.smooth) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      for (const moving of [true, false]) {
        const batch = town.batches[cut ? CUT : WHOLE];
        if (!(moving ? cast.many(cut) : batch.draws) || this.without === (moving ? 'people' : cut ? 'holes' : 'street')) continue;
        const program = this.solid({ ...day, cut, parts: moving });
        program.use({ u_skins: moving ? UNIT.cast : UNIT.town, ...unitsOf(day, moving), ...(moving ? { u_parts: UNIT.parts, u_dyes: UNIT.dyes, u_corners: UNIT.corners } : {}) });
        if (cut) gl.uniform2fv(program.at('u_reaches'), this.reaches);
        if (moving) cast.draw(cut);
        else batch.draw();
      }
    }
    if (this.smooth) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.sky.use({ u_panorama: UNIT.sky, u_woods: UNIT.woods });
    gl.bindVertexArray(this.nothing);
    if (this.without !== 'sky') gl.drawArrays(gl.TRIANGLE_STRIP, 0, STRIPS * 2 + 2);
    gl.bindVertexArray(null);
    this.lay(day, WORD);
    if (this.without !== 'air') this.air.draw({ frame, maps, beams: cast.beams, end: frame.end, night, wet: climate.wet, rain: climate.rain, snow: climate.snow, inside: told.inside });
    const { said } = told;
    if (said?.art && this.line !== said.line * 1000 + told.at) {
      this.line = said.line * 1000 + told.at;
      this.speech.art(said.art);
    }
    if (said) this.speech.draw(said, next?.to?.said, next?.u ?? 0);
    // Nobody wants to know any more how far away everything was, so it need not be kept.
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH]);
    return true;
  }
}
