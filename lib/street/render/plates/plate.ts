// A plate is the block and its sky, lit and wet, as one camera sees it at one moment:
// everything that is behind the actors. Film calls a background that is shot by
// itself that. A camera that stands still has a `Shot`, made once. One that moves needs
// a new plate for every frame, and since it is known a moment before where it will
// be, they can be made ahead and by somebody else: see ./crew.
//
// A plate is one stretch of memory, so that it can be handed from one thread to
// another without copying it.
import type { Light } from '@/lib/shared/light';
import type { Frame } from '@/lib/shared/pixel';
import { flat } from '@/lib/street/land';
import { atmosphere, GroundWeather, lampReflections, paintMoving, SurfaceMaps, type Air, type Climate, type WeatherBuffer } from '@/lib/street/weather';
import { Afar } from '../afar';
import { HEIGHT, Lens, orbit, WIDTH, type Camera } from '../lens';
import { Lamps } from '../lamps';
import type { Mesh, Point } from '../mesh';
import { hazeEnd, hazeStart, needsOf } from '../needs';
import { Raster, Shades } from '../raster';
import { HeightMap, sameShape } from '../shadows';
import { Sky } from '../sky';
import { batchesOf, settle } from './batches';
import { Groups, readTiles } from './groups';
import { DarkShades, DEPENDS, lampsOn, lampsOver, sunOn, sunOver } from './light';
import { packed, type Packed } from './packed';
import { lampsInRain } from './rain';

// What a plate is ordered with. Plain data, to be sent as it is.
export type Order = {
  id: number;
  zoom: 1 | 2;
  camera: Camera;
  light: Light;
  climate: Climate;
  // The column of the drifting sky that is behind it.
  origin: number;
  // The street lamps that are out, as `Lamps` lists them.
  outages: string;
};
// A place that a camera is going to cut to.
export type Soon = Pick<Order, 'camera' | 'light' | 'climate'>;
export type Plate = {
  order: Order;
  buffer: ArrayBuffer;
  frame: Frame;
  pixels: Uint32Array;
  depth: Float32Array;
  marks: Uint8Array;
  // The farthest thing in every 8 x 8 pixels, for `covered`.
  farthest: Float32Array;
};

const measures = (zoom: 1 | 2) => {
  const width = WIDTH / zoom, height = HEIGHT / zoom, size = width * height;
  return { width, height, size, tiles: Math.ceil(width / 8) * Math.ceil(height / 8) };
};
export function plateBytes(zoom: 1 | 2) {
  const { size, tiles } = measures(zoom);
  return size * 9 + tiles * 4;
}
// The parts of a plate, whoever made it.
export function plateOf(order: Order, buffer: ArrayBuffer): Plate {
  const { width, height, size, tiles } = measures(order.zoom);
  return {
    order, buffer, frame: { width, height, data: new Uint8ClampedArray(buffer, 0, size * 4) },
    pixels: new Uint32Array(buffer, 0, size), depth: new Float32Array(buffer, size * 4, size),
    farthest: new Float32Array(buffer, size * 8, tiles), marks: new Uint8Array(buffer, size * 8 + tiles * 4, size),
  };
}

// Faces whose light is settled in one plate, so that no plate waits for all of them.
const SETTLED = 700;
// Plates to get warm with.
const TRIES = 8;
// What is done for later plates in each, in faces of the town built (see ../parts): about
// five milliseconds on the stick, of the hundred that there are. And for a place that somebody
// will cut to, each time one is asked.
const TENDED = 360, PREPARED = 400;
// How far around the camera all of the town is ready, in case it turns, in metres.
const AROUND = 110;

export class PlateMaker {
  private readonly lenses = { 1: new Lens(1), 2: new Lens(2) };
  private readonly groups = { 1: new Groups(this.lenses[1]), 2: new Groups(this.lenses[2]) };
  private readonly sky = new Sky();
  private readonly lamps = new Lamps();
  private readonly maps = new SurfaceMaps();
  private readonly dark = new DarkShades();
  private shades?: Shades;
  private light?: Light;
  private night?: boolean;
  private mesh: Mesh = [];
  private pack?: Packed;
  private shadows = new HeightMap([]);
  private shelter = new HeightMap([], true);
  // What light each face gets, how many faces that is known of, and nothing at all.
  private lit = new Uint8Array(0);
  private settled = 0;
  private none = new Uint8Array(0);
  // The town, as far as this one needs it.
  readonly afar = new Afar();

  // `build` gives the block by night or by day.
  constructor(private readonly build: (night: boolean) => Mesh) {}

  // Get ready for the plates of this light, before the first is wanted, and say how
  // many milliseconds a full one takes. The first ones are slow, since the code has
  // never run, and so are those that ask about shadows nobody has looked up yet.
  warm(light: Light) {
    this.stand(light === 'night');
    const { pack } = this;
    if (light !== 'night') while (this.settled < pack!.faces) this.settle(pack!, this.shadows.whole);
    const dry = new GroundWeather().update(null, 0), soaked: Climate = { ...dry, wet: 1, cover: 0.4, rain: 1 }, buffer = new ArrayBuffer(plateBytes(1));
    let took = Infinity;
    // Rain and snow first. They have maps to be made, and loops of their own to run in.
    for (let i = -3; i < TRIES; i++) {
      const began = performance.now();
      this.make({ id: 0, zoom: 1, camera: orbit((i + 3) * 24), light, climate: i < 0 ? soaked : dry, origin: 0, outages: '' }, buffer);
      // The usual of them, near enough: the best of the last few is too good.
      if (i >= TRIES / 2) took = Math.min(took, (performance.now() - began) * 1.25);
    }
    return took;
  }

  make(order: Order, buffer = new ArrayBuffer(plateBytes(order.zoom))): Plate {
    const { zoom, camera, light, climate, origin, outages } = order, plate = plateOf(order, buffer);
    const night = light === 'night', lens = this.lenses[zoom];
    this.stand(night);
    const { mesh, sky, lamps, shadows, afar } = this, pack = this.pack!, air = this.under(light, climate.kind), shades = this.shades!;
    if (night) {
      lamps.light(mesh, outages);
      afar.light(lamps.active);
    }
    lens.aim(camera);
    const far = hazeEnd(camera, air), parts = afar.seen(lens, far);
    const raster = new Raster(lens, plate.pixels, shades, undefined, plate.depth, plate.marks);
    raster.hazeStart = hazeStart(camera, air);
    raster.depth.fill(0);
    raster.materials.fill(0);
    const shining = night || air.sun > 0, step = zoom === 1 ? 2 : 1;
    if (!night && shining) this.settle(pack, shadows.whole);
    if (shining) settle(parts, afar, camera, night ? undefined : shadows.whole);
    this.groups[zoom].draw(raster, batchesOf(pack, shining ? this.lit : this.none, parts, camera, far, night ? 'lamps' : shining ? 'sun' : 'none'), this.dark.under(shades));
    const town = afar.parts && afar, rainy = night && climate.wet > 0 && !climate.cover;
    if (rainy) lampsInRain(this.ground(raster, air, climate), this.maps, lamps.pools, step, town?.pools);
    else if (night) lampsOver(raster, lamps.pools, mesh.land ?? flat, step, town?.pools);
    else if (shining) sunOver(raster, shadows.whole, air.sun, step, town?.sun);
    readTiles(raster.depth, lens.width, lens.height, plate.farthest);
    sky.paint(raster.pixels, raster.depth, air, light, origin, 0, lens.height, lens, plate.farthest);
    if (climate.wet || climate.cover) this.weather(raster, air, climate, night ? [...lamps.active, ...parts.flatMap(({ lights }) => lights)] : [], step, rainy);
    afar.tend(camera, needsOf(camera, air, climate, false, AROUND), order.id, TENDED);
    return plate;
  }

  // Get a little further with the town around a place that a camera will cut to, and say
  // whether it is all there.
  prepare({ camera, light, climate }: Soon) {
    this.stand(light === 'night');
    return this.afar.prepare(camera, needsOf(camera, this.under(light, climate.kind), climate, false, Infinity), PREPARED);
  }

  // What the weather needs of a plate.
  private ground({ lens, pixels, depth, materials, hazeStart }: Raster, air: Air, climate: Climate): WeatherBuffer {
    const { width, height, focal, sideRay, zoom, camera, cp, sp } = lens;
    return {
      pixels, depth, material: materials, width, height, focal, sideRay, zoom, camera, cp, sp, climate, land: this.mesh.land,
      sky: { ...air, start: hazeStart }, shelter: this.shelter.whole, afar: this.afar.parts && this.afar.shelter,
    };
  }

  // The weather on the ground, but for what `lampsInRain` has done already.
  private weather(raster: Raster, air: Air, climate: Climate, lamps: readonly Point[], step: 1 | 2, rainy: boolean) {
    const buffer = this.ground(raster, air, climate);
    if (!rainy) paintMoving(buffer, this.maps, step);
    if (lamps.length && climate.wet) lampReflections(buffer, this.maps, lamps);
  }

  private stand(night: boolean) {
    if (this.night === night) return;
    this.night = night;
    const mesh = this.build(night);
    // Night only changes the colours, so the maps of the day still hold.
    if (!sameShape(this.mesh, mesh)) {
      this.shadows = new HeightMap(mesh);
      this.shelter = new HeightMap(mesh, true);
    }
    this.mesh = mesh;
    this.afar.follow(mesh);
    this.pack = packed(mesh);
    this.none = new Uint8Array(this.pack.faces);
    // Until it is known what a face gets, every pixel of it is asked.
    this.lit = new Uint8Array(this.pack.faces).fill(DEPENDS);
    this.settled = 0;
    if (night) lampsOn(this.pack, mesh.lights ?? [], this.lit);
  }

  private settle(pack: Packed, shadows: Float32Array) {
    const to = Math.min(pack.faces, this.settled + SETTLED);
    if (to > this.settled) sunOn(pack, shadows, this.lit, this.settled, to);
    this.settled = to;
  }

  private under(light: Light, kind: Climate['kind']) {
    const now = this.shades?.air;
    if (now && now.kind === kind && this.light === light) return now;
    const air = atmosphere(kind, light);
    this.light = light;
    this.sky.forget();
    if (this.shades) this.shades.recolour(air);
    else this.shades = new Shades(air);
    return air;
  }
}
