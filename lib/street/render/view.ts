// The conductor: what is drawn in a frame, in which order, and what is kept
// from the frame before.
import { createFrame, type Frame } from '@/lib/shared/pixel';
import {
  atmosphere,
  Exposed,
  GroundWeather,
  lampReflections,
  paintSurfaces,
  precipitation,
  Rounds,
  SurfaceMaps,
  type WeatherBuffer,
} from '@/lib/street/weather';
import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import { Cast, covered, drawActor, gather, type Stage } from './actors';
import { blockBounds, drawBlock, roadSurface, Tiles, type Bound } from './block';
import { findGlows, glowsChanged, lampGlows, lampPools, Lamps, type Glow } from './lamps';
import { HEIGHT, Lens, WIDTH, type Camera } from './lens';
import type { Ground, Instance, Mesh } from './mesh';
import { ACTOR, Raster, Shades } from './raster';
import { heightMap, sameShape, sunlight } from './shadows';
import { bearings, Sky } from './sky';
import { StillLayer } from './still';

export class StreetView implements Stage {
  // The camera holds still for a whole shot, so everything but the actors and
  // the falling rain or snow is the same picture from one frame to the next.
  // Keep it in layers, each until something it is made of changes:
  //   bare       the block alone, with its depth and surface IDs
  //   lit        bare, with the sky behind it and the sun or the lamps on it
  //   weathered  lit, with wet asphalt, puddles and snow
  // A frame starts as a copy of lit or weathered. Actors go on top, and only
  // the pixels they cover are lit again. Those that stand still have a layer of
  // their own, ./still, which any of the three can lie under.
  private previous?: Camera;
  private readonly bare: Uint32Array;
  private readonly bareDepth: Float32Array;
  private readonly bareMaterials: Uint8Array;
  private readonly lit: Uint32Array;
  private weathered?: Uint32Array;
  private exposed?: Exposed;
  private readonly rounds = new Rounds();
  private origin = 0;
  readonly frame: Frame = createFrame(WIDTH, HEIGHT);
  // Off, a 320 x 180 world is left as drawn, packed at the start of the buffer.
  doubled = true;
  readonly lens: Lens;
  readonly raster: Raster;
  private readonly sky: Sky;
  private readonly tiles: Tiles;
  private readonly cast = new Cast();
  private readonly still = new StillLayer();
  private readonly lamps = new Lamps();
  private glows: Glow[] = [];
  private light: Light = 'day';
  private air = atmosphere('partly', 'day');
  private readonly shades = new Shades(this.air);
  private weather = new GroundWeather();
  private maps?: SurfaceMaps;
  // The block, and what is worked out once from its mesh.
  private block?: Mesh;
  private bounds: Bound[] = [];
  ground: Ground = () => 0;
  private shelter = new Float32Array(0);
  private shadows = new Float32Array(0);

  constructor(zoom: 1 | 2 = 1) {
    const lens = (this.lens = new Lens(zoom));
    this.raster = new Raster(lens, new Uint32Array(this.frame.data.buffer), this.shades);
    this.sky = new Sky(lens);
    this.tiles = new Tiles(lens);
    const size = lens.width * lens.height;
    this.bare = new Uint32Array(size);
    this.bareDepth = new Float32Array(size);
    this.bareMaterials = new Uint8Array(size);
    this.lit = new Uint32Array(size);
  }

  draw(
    camera: Camera,
    light: Light,
    mesh: Mesh,
    actors: Instance[] = [],
    forecast: ForecastView | null = null,
    seconds = 0,
  ) {
    const { lens, raster } = this, { zoom } = lens;
    lens.aim(camera);
    const climate = this.weather.update(forecast, seconds);
    if (light !== this.light || climate.kind !== this.air.kind) {
      this.light = light;
      this.air = atmosphere(climate.kind, light);
      this.previous = undefined;
      this.sky.forget();
      this.shades.recolour(this.air);
    }
    if (this.block !== mesh) {
      this.previous = undefined;
      this.bounds = blockBounds(mesh);
      this.ground = roadSurface(mesh);
      if (!sameShape(this.block, mesh)) {
        this.shadows = new Float32Array(0);
        this.shelter = new Float32Array(0);
      }
      this.block = mesh;
    }
    const last = this.previous;
    const cut = !last || camera.x !== last.x || camera.z !== last.z || camera.height !== last.height ||
      camera.pitch !== last.pitch || camera.angle !== last.angle || camera.s !== last.s || camera.c !== last.c;
    if (cut) {
      this.previous = { ...camera };
      // Keep detail immediately below a high camera above the fog layer.
      raster.hazeStart = this.air.start + Math.max(0, camera.height - 8) * this.air.cloud * 0.78;
      this.keepBlock(mesh);
      this.exposed?.forget();
      this.still.forget();
    }

    const night = light === 'night';
    const drift = seconds * (climate.wx * 0.00034 + climate.wz * 0.00017);
    const origin = night ? 0 : Math.round((camera.angle + drift) * bearings);
    const relit = (night && this.lamps.update(mesh, actors)) || cut;
    if (night && relit) this.glows = findGlows(lens, this.bareDepth, this.lamps.active, this.air.kind === 'fog');
    if (relit) this.lightBlock(origin);
    else if (origin !== this.origin) {
      this.paintSky(this.lit, origin);
      if (this.weathered) this.paintSky(this.weathered, origin);
    }
    this.origin = origin;

    const settled = climate.wet || climate.cover, falling = climate.rain || climate.snow;
    if (settled || falling) {
      this.maps ??= new SurfaceMaps();
      if (!this.shelter.length) this.shelter = heightMap(mesh, true);
    }
    const { pixels, depth, materials } = raster;
    const buffer = {
      pixels,
      depth,
      material: materials,
      width: lens.width,
      height: lens.height,
      focal: lens.focal,
      sideRay: lens.sideRay,
      zoom,
      camera,
      cp: lens.cp,
      sp: lens.sp,
      climate,
      sky: { ...this.air, start: raster.hazeStart },
      shelter: this.shelter,
    };
    const { rounds } = this;
    if (rounds.next(buffer, this.exposed, relit)) this.weatherBlock(buffer, rounds.from, rounds.to, rounds.step);

    const { cast, still } = this;
    gather(this, actors, cast);
    if (still.follow(cast, seconds)) still.make(this, this.shades, cast, this.bareDepth, this.bareMaterials);
    pixels.set(settled ? this.weathered! : this.lit);
    if (still.size) raster.reset(still.depth, still.materials);
    else raster.reset(this.bareDepth, this.bareMaterials);
    for (let i = 0; i < cast.count; i++) if (!still.holds(i)) drawActor(this, raster, cast, i);
    if (night && glowsChanged(this.glows, depth)) {
      this.lightBlock(origin);
      if (settled) this.weatherBlock(buffer);
      const block = settled ? this.weathered! : this.lit, actor = ACTOR;
      for (let i = 0; i < block.length; i++) if (materials[i] !== actor) pixels[i] = block[i];
    }
    this.lightActors(raster);
    if (still.size) still.lay(pixels, materials, this.lightActors);
    if (falling) precipitation(buffer, this.maps!);
    if (zoom === 2 && this.doubled) this.doublePixels();
    return this.frame;
  }

  // Draw the block, once per shot, and keep a copy.
  private keepBlock(mesh: Mesh) {
    const { pixels, depth, materials } = this.raster;
    drawBlock(this.raster, mesh, this.bounds);
    this.bare.set(pixels.subarray(0, depth.length));
    this.bareDepth.set(depth);
    this.bareMaterials.set(materials);
    this.tiles.read(depth);
  }

  // The light of the moment on the actors in a raster.
  private readonly lightActors = (raster: Raster) => {
    const { lens, pixels, depth } = raster;
    if (this.light === 'night') {
      lampPools(lens, pixels, depth, this.lamps.pools, raster);
      lampGlows(lens, pixels, depth, this.glows, raster);
    } else if (this.air.sun > 0) sunlight(lens, pixels, depth, this.shadows, this.air.sun, raster);
  };

  private lightBlock(origin: number) {
    const { lens, lit, bareDepth } = this;
    this.still.stale = true;
    lit.set(this.bare);
    this.paintSky(lit, origin);
    if (this.light === 'night') {
      lampPools(lens, lit, bareDepth, this.lamps.pools);
      lampGlows(lens, lit, bareDepth, this.glows);
    } else if (this.air.sun > 0) {
      if (!this.shadows.length) this.shadows = heightMap(this.block!);
      sunlight(lens, lit, bareDepth, this.shadows, this.air.sun);
    }
  }

  // All of the ground, or the rows `Rounds` asks for, from what the light left.
  private weatherBlock(frame: WeatherBuffer, from = 0, to = frame.height, step = 1) {
    const { width, height } = frame, { lit } = this;
    const pixels = (this.weathered ??= new Uint32Array(lit.length));
    this.exposed ??= new Exposed(width, height);
    if (step === 1) pixels.set(lit.subarray(from * width, to * width), from * width);
    else
      for (let row = from; row < to; row += step)
        for (let i = row * width, end = i + width; i < end; i++) pixels[i] = lit[i];
    const buffer = { ...frame, pixels, depth: this.bareDepth, material: this.bareMaterials };
    paintSurfaces(buffer, this.maps!, this.exposed, from, to, step);
    if (this.light === 'night' && frame.climate.wet && this.lamps.active.length)
      lampReflections(buffer, this.maps!, this.lamps.active, from, to, step);
  }

  private paintSky(pixels: Uint32Array, origin: number) {
    this.sky.paint(pixels, this.bareDepth, this.air, this.light, origin);
  }

  hidden() {
    return covered(this.lens, this.tiles);
  }

  // The world occupies the first quarter of the output buffer. Expand
  // backwards so unread rows survive. The HUD is drawn afterwards at 1:1.
  private doublePixels() {
    const p = this.raster.pixels, { width, height } = this.lens;
    for (let y = height - 1; y >= 0; y--) {
      const source = y * width, target = y * 2 * WIDTH;
      for (let x = width - 1; x >= 0; x--) {
        const colour = p[source + x];
        p[target + 2 * x] = colour;
        p[target + 2 * x + 1] = colour;
      }
      p.copyWithin(target + WIDTH, target, target + WIDTH);
    }
  }
}
