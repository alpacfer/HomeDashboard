// The block as one camera sees it. The camera holds still for a whole shot, so
// everything but the actors and the falling rain or snow is the same picture
// from one frame to the next. It is kept in layers, each until something it is
// made of changes:
//   bare       the block alone, with its depth and surface IDs
//   lit        bare, with the sky behind it and the sun or the lamps on it
//   weathered  lit, with wet asphalt, puddles and snow
//
// All of it at once is several frames' worth of work. So the view has two of
// these: one on screen, and one that is made a part at a time for the next cut.
import type { Light } from '@/lib/shared/light';
import { flat } from '@/lib/street/land';
import {
  Exposed, paintGround, paintRipples, type Air, type Climate, type SurfaceMaps, type WeatherBuffer,
} from '@/lib/street/weather';
import { drawBlock, GROUP, Tiles, type Bound } from './block';
import { findGlows, lampGlows, lampPools, type Glow, type Lamps } from './lamps';
import { Lens, type Camera } from './lens';
import type { Mesh } from './mesh';
import { Raster, type Shades } from './raster';
import { sunlight, type HeightMap } from './shadows';
import type { Sky } from './sky';

// What a shot is taken of, whoever looks. The view keeps it up to date.
export type Scene = {
  mesh: Mesh;
  bounds: Bound[];
  light: Light;
  air: Air;
  climate: Climate;
  readonly sky: Sky;
  readonly lamps: Lamps;
  readonly maps: SurfaceMaps;
  // The ground as the sun sees it, and as the rain does.
  shadows: HeightMap;
  shelter: HeightMap;
};

// In how many parts the block is drawn, and then the rows are lit. The dearest
// of them is about a third of an ordinary frame, from every viewpoint.
const DRAWN = 8, LIT = 6;

// Whether there is water or snow on the ground.
export const settled = ({ wet, cover }: Climate) => wet > 0 || cover > 0;

const nowhere = new Float32Array(0);

// Keep detail immediately below a high camera above the fog layer.
export const hazeStart = (camera: Camera, { start, cloud }: Air) => start + Math.max(0, camera.height - 8) * cloud * 0.78;

// A raster as the weather wants it. In a dry street nothing asks for shelter.
export function weatherBuffer(raster: Raster, { mesh, air, climate, shelter }: Scene): WeatherBuffer {
  const { lens, pixels, depth, materials, hazeStart } = raster;
  const { width, height, focal, sideRay, zoom, camera, cp, sp } = lens;
  return {
    pixels, depth, material: materials, width, height, focal, sideRay, zoom, camera, cp, sp, climate, land: mesh.land,
    sky: { ...air, start: hazeStart }, shelter: settled(climate) || climate.rain || climate.snow ? shelter.whole : nowhere,
  };
}

export class Shot {
  // Where it is taken from. Nothing until it has been started.
  camera?: Camera;
  readonly bare: Raster;
  readonly lit: Uint32Array;
  weathered?: Uint32Array;
  exposed?: Exposed;
  readonly tiles: Tiles;
  glows: Glow[] = [];
  // The column of the drifting sky that is behind it.
  origin = 0;
  // Whether all of `weathered` was made along with the rest.
  coated = false;
  // How far the making of it has come: faces of the block, then rows of light.
  private faces = 0;
  private rows = 0;
  private drawn = false;

  constructor(zoom: 1 | 2, shades: Shades) {
    const lens = new Lens(zoom), size = lens.width * lens.height;
    this.bare = new Raster(lens, new Uint32Array(size), shades);
    this.lit = new Uint32Array(size);
    this.tiles = new Tiles(lens);
  }

  from({ x, z, height, pitch, angle, s, c, tele }: Camera) {
    const own = this.camera;
    return !!own && x === own.x && z === own.z && height === own.height && pitch === own.pitch &&
      angle === own.angle && s === own.s && c === own.c && tele === own.tele;
  }

  get zoom() {
    return this.bare.lens.zoom;
  }

  get done() {
    return this.drawn && this.rows === this.bare.lens.height;
  }

  // The block or the light it stands in is another one.
  forget() {
    this.camera = undefined;
    this.drawn = false;
  }

  begin(camera: Camera, air: Air) {
    this.camera = { ...camera };
    this.bare.lens.aim(this.camera);
    this.bare.hazeStart = hazeStart(camera, air);
    this.exposed?.forget();
    this.faces = 0;
    this.drawn = false;
    this.relight();
  }

  // Other lamps are lit. The block itself stays.
  relight() {
    this.rows = 0;
    this.coated = false;
  }

  // One part of what is still to do. `origin` is that of the sky by now.
  advance(scene: Scene, origin: number) {
    const { height } = this.bare.lens;
    if (!this.drawn) {
      this.draw(scene, this.faces + GROUP * Math.ceil(scene.bounds.length / DRAWN));
      return;
    }
    const from = this.rows, to = Math.min(height, from + Math.ceil(height / LIT));
    if (!from) this.look(scene, origin);
    this.tiles.read(this.bare.depth, from, to);
    this.shine(scene, from, to);
    const wet = settled(scene.climate);
    if (wet) this.coat(scene, from, to);
    this.coated = wet && (!from || this.coated);
    this.rows = to;
  }

  // All of what is still to do but the weather. Says whether there was anything.
  finish(scene: Scene, origin: number) {
    if (this.done) return false;
    const { height } = this.bare.lens;
    if (!this.drawn) this.draw(scene, scene.mesh.length);
    this.look(scene, origin);
    this.tiles.read(this.bare.depth);
    this.shine(scene);
    this.coated = false;
    this.rows = height;
    return true;
  }

  private draw({ mesh, bounds }: Scene, to: number) {
    const end = Math.min(mesh.length, to);
    drawBlock(this.bare, mesh, bounds, this.faces, end);
    this.faces = end;
    this.drawn = end === mesh.length;
  }

  // What can be seen of the lamps, and of the sky.
  private look({ light, air, lamps }: Scene, origin: number) {
    this.origin = origin;
    this.glows = light === 'night' ? findGlows(this.bare.lens, this.bare.depth, lamps.active, air.kind === 'fog') : [];
  }

  // Put the sky and the light on some rows of the block, or on all of them.
  shine({ mesh, light, air, sky, lamps, shadows }: Scene, from = 0, to = this.bare.lens.height) {
    const { lit } = this, { lens, pixels, depth } = this.bare, { width } = lens;
    lit.set(pixels.subarray(from * width, to * width), from * width);
    sky.paint(lit, depth, air, light, this.origin, from, to, lens);
    if (light === 'night') {
      lampPools(lens, lit, depth, lamps.pools, mesh.land ?? flat, undefined, from, to);
      lampGlows(lens, lit, depth, this.glows, undefined, from, to);
    } else if (air.sun > 0) sunlight(lens, lit, depth, shadows.whole, air.sun, undefined, from, to);
  }

  // Put the water and snow of the moment on some rows, over what the light left.
  coat(scene: Scene, from = 0, to = this.bare.lens.height, step = 1) {
    const { lit } = this, { width, height } = this.bare.lens, { light, lamps, maps } = scene;
    const pixels = (this.weathered ??= new Uint32Array(lit.length));
    this.exposed ??= new Exposed(width, height);
    if (step === 1) pixels.set(lit.subarray(from * width, to * width), from * width);
    else
      for (let row = from; row < to; row += step)
        for (let i = row * width, end = i + width; i < end; i++) pixels[i] = lit[i];
    const buffer = weatherBuffer(this.bare, scene);
    buffer.pixels = pixels;
    paintGround(buffer, maps, this.exposed, light === 'night' ? lamps.active : [], from, to, step);
  }

  // Let the drops of the moment ruffle the puddles on some rows, over ground that
  // `coat` has painted in this rain.
  ripple({ climate }: Scene, from: number, to: number) {
    paintRipples(this.weathered!, climate, this.exposed!, from, to);
  }

  // The sky has moved on.
  drift({ sky, air, light, climate }: Scene, origin: number) {
    const { lens, depth } = this.bare, { height } = lens;
    this.origin = origin;
    sky.paint(this.lit, depth, air, light, origin, 0, height, lens);
    if (this.weathered && settled(climate)) sky.paint(this.weathered, depth, air, light, origin, 0, height, lens);
  }
}
