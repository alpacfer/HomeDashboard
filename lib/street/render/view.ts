// The conductor: what is drawn in a frame, in which order, and what is kept
// from the frame before.
import { createFrame, type Frame } from '@/lib/shared/pixel';
import { APART, atmosphere, GroundWeather, precipitation, Rounds, SurfaceMaps } from '@/lib/street/weather';
import type { ForecastView } from '@/lib/data/forecast-view';
import { flat, type Land } from '@/lib/street/land';
import type { Light } from '@/lib/shared/light';
import { Cast, covered, drawActor, gather, type Stage } from './actors';
import { headlights } from './beams';
import { blockBounds, roadSurface } from './block';
import { glowsChanged, lampGlows, lampPools, Lamps } from './lamps';
import { HEIGHT, Lens, WIDTH, type Camera } from './lens';
import type { Ground, Instance, Mesh } from './mesh';
import { Foreground } from './plates/over';
import type { Order, Plate } from './plates/plate';
import { ACTOR, Raster, Shades } from './raster';
import { HeightMap, sameShape, sunlight } from './shadows';
import { settled, Shot, weatherBuffer, type Scene } from './shot';
import { bearings, Sky } from './sky';
import { StillLayer } from './still';

// What is made in a quiet frame for when it will be needed: faces of the two
// height maps, or rows of the maps of puddles and snow.
const SPARE_FACES = 400, SPARE_ROWS = 2;

export class StreetView implements Stage {
  // A frame starts as a copy of the shot on screen: see ./shot. Actors go on top,
  // and only the pixels they cover are lit again. Those that stand still have a
  // layer of their own, ./still.
  private shot: Shot;
  // The one after it, once somebody has asked for it.
  private next?: Shot;
  readonly frame: Frame = createFrame(WIDTH, HEIGHT);
  // Off, a 320 x 180 world is left as drawn, packed at the start of the buffer.
  doubled = true;
  // The size to go over to: 1 for 640 x 360, 2 for 320 x 180. What is on screen
  // has the size of its shot, and `lens`, `raster` and `still` go with that.
  wanted: 1 | 2;
  lens!: Lens;
  raster!: Raster;
  private readonly shades: Shades;
  private readonly cast = new Cast();
  private still!: StillLayer;
  private readonly weather = new GroundWeather();
  private readonly rounds = new Rounds();
  private readonly scene: Scene;
  // The block, and what is worked out once from its mesh.
  private block?: Mesh;
  ground: Ground = () => 0;
  land: Land = flat;
  // When this frame is and when the last one was, and whether this one has had its
  // share of work.
  private now = -Infinity;
  private seconds = -Infinity;
  private busy = false;
  // What goes in front of a plate, and whether the last frame was one of those. The
  // shot from before them has missed all that has changed since.
  private readonly foreground: Foreground;
  private moving = false;

  constructor(zoom: 1 | 2 = 1) {
    const air = atmosphere('partly', 'day');
    this.shades = new Shades(air);
    this.foreground = new Foreground(this.shades);
    this.wanted = zoom;
    this.resize(zoom);
    this.shot = new Shot(zoom, this.shades);
    this.scene = {
      mesh: [], bounds: [], light: 'day', air, climate: new GroundWeather().update(null, 0), sky: new Sky(),
      lamps: new Lamps(), maps: new SurfaceMaps(), shadows: new HeightMap([]), shelter: new HeightMap([], true),
    };
  }

  // A picture of another size. The shots have theirs already, and what is known of
  // the block, its shadows and its weather is the same at any size.
  private resize(zoom: 1 | 2) {
    this.lens = new Lens(zoom);
    this.raster = new Raster(this.lens, new Uint32Array(this.frame.data.buffer), this.shades);
    this.still = new StillLayer();
  }

  // Make the shot from `camera` ready beside the one on screen, a part of it on
  // each call, and say whether it is time to cut to it. Until then go on drawing
  // the old one. At once when there is no picture to go on from: at the start, and
  // for a device that slept or a tool that skips ahead.
  //
  // Another size is another shot. A smaller one is for a device that is falling
  // behind, so it is made for the camera on screen too. A larger one waits for the
  // next cut, where nobody sees it change.
  ready(camera: Camera, seconds: number) {
    const { shot, scene, wanted, moving } = this;
    if (!this.live(seconds) || (!moving && (!shot.camera || (shot.from(camera) && shot.zoom >= wanted)))) return true;
    if (this.next?.zoom !== wanted) this.next = new Shot(wanted, this.shades);
    const { next } = this;
    if (!next.from(camera)) next.begin(camera, scene.air);
    if (next.done) return true;
    next.advance(scene, this.origin(camera, seconds));
    this.busy = true;
    return false;
  }

  draw(
    camera: Camera,
    light: Light,
    mesh: Mesh,
    actors: Instance[] = [],
    forecast: ForecastView | null = null,
    seconds = 0,
  ) {
    this.follow(light, mesh, actors, forecast, seconds);
    return this.film(camera, actors);
  }

  // The street as it is by now, whoever is going to look at it.
  follow(light: Light, mesh: Mesh, actors: Instance[], forecast: ForecastView | null, seconds: number) {
    const { scene } = this;
    this.now = seconds;
    scene.climate = this.weather.update(forecast, seconds);
    if (light !== scene.light || scene.climate.kind !== scene.air.kind) this.recolour(light);
    if (this.block !== mesh) this.rebuild(mesh);
    if (light === 'night' && scene.lamps.update(mesh, actors)) {
      this.shot.relight();
      this.next?.relight();
    }
  }

  // What a plate of it is ordered with, for a camera that will be there at `seconds`.
  order(camera: Camera, seconds: number): Omit<Order, 'id' | 'zoom'> {
    const { light, climate, lamps } = this.scene;
    return { camera, light, climate, origin: this.origin(camera, seconds), outages: light === 'night' ? lamps.outages : '' };
  }

  // One frame of a camera that moves: a plate made for it, with everybody in front.
  show(plate: Plate, actors: Instance[], beams = actors) {
    const { frame } = this, { zoom } = plate.order, live = this.live(this.now);
    this.foreground.draw(plate, this.scene, this.ground, this.land, this.scene.light, actors, beams);
    this.moving = true;
    this.rested(live);
    if (!this.doubled) return plate.frame;
    new Uint32Array(frame.data.buffer).set(plate.pixels);
    if (zoom === 2) this.doublePixels();
    return frame;
  }

  // One frame of a camera that holds still.
  film(camera: Camera, actors: Instance[], beams = actors) {
    const { scene, cast, rounds, wanted, now: seconds } = this, live = this.live(seconds), { light, climate } = scene;
    const { next } = this, made = next?.zoom === wanted && next.from(camera);
    // `busy` is the frame that made the last part of it, which has done enough.
    const cut = this.moving || !this.shot.from(camera) || (made && next.done && !this.busy && this.shot.zoom < wanted);
    if (cut) {
      this.moving = false;
      if (made) [this.shot, this.next] = [next, this.shot];
      else {
        if (this.shot.zoom !== wanted) this.shot = new Shot(wanted, this.shades);
        this.shot.begin(camera, scene.air);
      }
      if (this.lens.zoom !== wanted) this.resize(wanted);
      this.still.forget();
      rounds.again(this.lens.height);
    }
    const { shot, lens, raster, still } = this;
    lens.aim(camera);
    const origin = this.origin(camera, seconds), wet = settled(climate);
    raster.hazeStart = shot.bare.hazeStart;
    const relit = shot.finish(scene, origin);
    if (relit) still.stale = true;
    if (origin !== shot.origin) shot.drift(scene, origin);
    const buffer = weatherBuffer(raster, scene);
    if (rounds.next(buffer, shot.exposed, relit || (cut && !shot.coated))) {
      if (rounds.to) shot.coat(scene, rounds.from, rounds.to, rounds.step);
      if (rounds.last > rounds.first) shot.ripple(scene, rounds.first, rounds.last);
    }

    const { pixels, depth, materials } = raster, { bare } = shot;
    gather(this, actors, cast);
    if (still.follow(cast, seconds)) still.make(this, this.shades, cast, bare.depth, bare.materials);
    pixels.set(wet ? shot.weathered! : shot.lit);
    if (still.size) raster.reset(still.depth, still.materials);
    else raster.reset(bare.depth, bare.materials);
    for (let i = 0; i < cast.count; i++) if (!still.holds(i)) drawActor(this, raster, cast, i);
    const halos = light === 'night' ? glowsChanged(shot.glows, depth, lens.height) : undefined;
    if (halos) {
      shot.shine(scene, halos.from, halos.to);
      if (wet) shot.coat(scene, halos.from, halos.to);
      still.stale = true;
      const block = wet ? shot.weathered! : shot.lit, actor = ACTOR;
      for (let i = halos.from * lens.width, end = halos.to * lens.width; i < end; i++)
        if (materials[i] !== actor) pixels[i] = block[i];
    }
    this.lightActors(raster);
    if (still.size) still.lay(pixels, materials, this.lightActors);
    if (light === 'night') headlights(lens, pixels, depth, beams, this.land);
    if (climate.rain || climate.snow) precipitation(buffer, scene.maps);
    if (lens.zoom === 2 && this.doubled) this.doublePixels();

    this.rested(live && !cut);
    return this.frame;
  }

  // The end of a frame, with what is left of its time.
  private rested(quiet: boolean) {
    this.seconds = this.now;
    if (quiet && !this.busy) this.spare();
    this.busy = false;
  }

  // Whether this frame follows the last one closely enough to go on from it.
  private live(seconds: number) {
    const gap = seconds - this.seconds;
    return gap > 0 && gap <= APART;
  }

  // The column of the sky that a camera faces. The clouds drift with the wind.
  private origin({ angle }: Camera, seconds: number) {
    const { light, climate: { wx, wz } } = this.scene;
    const drift = seconds * (wx * 0.00034 + wz * 0.00017);
    return light === 'night' ? 0 : Math.round((angle + drift) * bearings);
  }

  // Another time of day or another forecast: every colour is a different one.
  private recolour(light: Light) {
    const { scene } = this;
    scene.light = light;
    scene.air = atmosphere(scene.climate.kind, light);
    scene.sky.forget();
    this.shades.recolour(scene.air);
    this.shot.forget();
    this.next?.forget();
  }

  private rebuild(mesh: Mesh) {
    const { scene } = this;
    scene.mesh = mesh;
    scene.bounds = blockBounds(mesh);
    this.ground = roadSurface(mesh);
    this.land = mesh.land ?? flat;
    if (!sameShape(this.block, mesh)) {
      scene.shadows = new HeightMap(mesh);
      scene.shelter = new HeightMap(mesh, true);
    }
    this.block = mesh;
    this.shot.forget();
    this.next?.forget();
  }

  // Get a little further with what a shower, a snowfall or a sunrise will need.
  private spare() {
    const { shelter, shadows, maps } = this.scene;
    if (!shelter.grow(SPARE_FACES) && !shadows.grow(SPARE_FACES)) maps.prepare(SPARE_ROWS);
  }

  // The light of the moment on the actors in a raster.
  private readonly lightActors = (raster: Raster) => {
    const { lens, pixels, depth } = raster, { light, air, lamps, shadows } = this.scene;
    if (light === 'night') {
      lampPools(lens, pixels, depth, lamps.pools, this.land, raster);
      lampGlows(lens, pixels, depth, this.shot.glows, raster);
    } else if (air.sun > 0) sunlight(lens, pixels, depth, shadows.whole, air.sun, raster);
  };

  hidden() {
    return covered(this.lens, this.shot.tiles);
  }

  // The world occupies the first quarter of the output buffer. Expand
  // backwards so unread rows survive. The HUD is drawn afterwards at 1:1.
  private doublePixels() {
    const p = new Uint32Array(this.frame.data.buffer), width = WIDTH / 2, height = HEIGHT / 2;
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
