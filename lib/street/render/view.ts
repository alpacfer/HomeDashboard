// The conductor: what is drawn in a frame, in which order, and what is kept
// from the frame before.
import { createFrame, type Frame } from '@/lib/shared/pixel';
import { APART, atmosphere, GroundWeather, precipitation, Rounds, SurfaceMaps } from '@/lib/street/weather';
import type { ForecastView } from '@/lib/data/forecast-view';
import { flat, type Land } from '@/lib/street/land';
import type { Light } from '@/lib/shared/light';
import { Cast, covered, drawActor, gather, type Stage } from './actors';
import { Afar } from './afar';
import { headlights } from './beams';
import { blockBounds, roadSurface } from './block';
import { glowsChanged, lampGlows, lampPools, Lamps } from './lamps';
import { HEIGHT, Lens, WIDTH, type Camera } from './lens';
import type { Ground, Instance, Mesh } from './mesh';
import { needsOf } from './needs';
import { Foreground } from './plates/over';
import type { Order, Plate, Soon } from './plates/plate';
import { ACTOR, PLAIN, Raster, Shades } from './raster';
import { sunny, unlit } from './reach';
import { HeightMap, sameShape, sunlight } from './shadows';
import { settled, Shot, weatherBuffer, type Scene } from './shot';
import { bearings, Sky } from './sky';
import { StillLayer } from './still';

// What is made in a quiet frame for when it will be needed: faces of the two
// height maps, or rows of the maps of puddles and snow.
const SPARE_FACES = 400, SPARE_ROWS = 2;
// And of the town, in faces built (see ./parts): two milliseconds on the stick for what is
// ahead of the camera, three for a place that will be cut to, and six for a shot that
// everybody waits for. After so many frames of that it is made at once.
const TENDED = 120, PREPARED = 200, AWAITED = 400, PATIENCE = 240;
// How far around a camera all of the town is there, whichever way it looks: it may turn, and
// must not run into anything.
const AROUND = 90;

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
  // Frames so far, and how many of them the next shot has waited for the town.
  private count = 0;
  private waited = 0;

  constructor(zoom: 1 | 2 = 1) {
    const air = atmosphere('partly', 'day');
    this.shades = new Shades(air);
    this.foreground = new Foreground(this.shades);
    this.wanted = zoom;
    this.resize(zoom);
    this.shot = new Shot(zoom, this.shades);
    this.scene = {
      mesh: [], bounds: [], light: 'day', air, climate: new GroundWeather().update(null, 0), sky: new Sky(),
      lamps: new Lamps(), maps: new SurfaceMaps(), shadows: new HeightMap([]), shelter: new HeightMap([], true), afar: new Afar(),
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
  // each call, and say whether it is time to go over to it. Until then go on drawing
  // the old one. At once when there is no picture to go on from: at the start, and
  // for a device that slept or a tool that skips ahead.
  //
  // Another size is another shot. A smaller one is for a device that is falling
  // behind, so it is made for the camera on screen too. A larger one comes
  // while the camera is on the move, where nobody sees it change.
  ready(camera: Camera, seconds: number) {
    const { shot, scene, wanted, moving } = this;
    if (!this.live(seconds) || (!moving && (!shot.camera || (shot.from(camera) && shot.zoom >= wanted)))) return true;
    if (this.next?.zoom !== wanted) this.next = new Shot(wanted, this.shades);
    const { next } = this;
    if (!next.from(camera)) {
      // What it sees of the town first, so that nothing is missing in it.
      const { afar } = scene, before = afar.work;
      const there = afar.prepare(camera, this.needs(camera, 0), ++this.waited > PATIENCE ? Infinity : AWAITED);
      this.busy = afar.work > before;
      if (!there) return false;
      this.waited = 0;
      next.begin(camera, scene.air);
      if (this.busy) return false;
    }
    if (next.done) return true;
    next.advance(scene, this.origin(camera, seconds));
    this.busy = true;
    return false;
  }

  // Get ready for a cut to a place that may be far off in the town, a little on each call,
  // and say whether it is. The picture on screen goes on as it is.
  prepare(camera: Camera) {
    const { afar } = this.scene;
    if (this.busy) return false;
    const before = afar.work, ready = afar.prepare(camera, this.needs(camera, Infinity), PREPARED);
    this.busy = afar.work > before;
    return ready;
  }

  // The same for whoever makes plates.
  soon(camera: Camera): Soon {
    const { light, climate } = this.scene;
    return { camera, light, climate };
  }

  private needs(camera: Camera, around = AROUND, drawn = true) {
    const { air, climate } = this.scene;
    return needsOf(camera, air, climate, true, around, drawn);
  }

  // The parts of the town, for whoever else has a use for them.
  get afar() {
    return this.scene.afar;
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
    this.count++;
    scene.climate = this.weather.update(forecast, seconds);
    if (light !== scene.light || scene.climate.kind !== scene.air.kind) this.recolour(light);
    if (this.block !== mesh) this.rebuild(mesh);
    if (light === 'night' && scene.lamps.update(mesh, actors)) {
      scene.afar.light(scene.lamps.active);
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
    this.rested(live, plate.order.camera, false);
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
    const town = scene.afar.parts && scene.afar, night = light === 'night', sun = !night && scene.air.sun > 0;
    for (let i = 0; i < cast.count; i++) {
      const at = cast.order[i];
      if (still.holds(at)) continue;
      if (cast.meshes[at].indoors) buffer.indoors = PLAIN;
      const plain = cast.meshes[at].indoors || (night ? unlit(cast, at, lens, scene.lamps, town?.pools) : !sun || sunny(cast, at, lens, scene.shadows, town?.sun));
      drawActor(this, raster, cast, at, plain ? PLAIN : ACTOR);
    }
    const halos = light === 'night' ? glowsChanged(shot.glows, depth, lens.height) : undefined;
    if (halos) {
      shot.shine(scene, halos.from, halos.to);
      if (wet) shot.coat(scene, halos.from, halos.to);
      still.stale = true;
      const block = wet ? shot.weathered! : shot.lit, actor = PLAIN;
      for (let i = halos.from * lens.width, end = halos.to * lens.width; i < end; i++)
        if ((materials[i] & actor) !== actor) pixels[i] = block[i];
    }
    this.lightActors(raster);
    if (still.size) still.lay(pixels, materials, this.lightActors);
    if (light === 'night') headlights(lens, pixels, depth, beams, this.land);
    if (climate.rain || climate.snow) precipitation(buffer, scene.maps);
    if (lens.zoom === 2 && this.doubled) this.doublePixels();

    this.rested(live && !cut, camera);
    return this.frame;
  }

  // The end of a frame, with what is left of its time.
  private rested(quiet: boolean, camera: Camera, drawn = true) {
    this.seconds = this.now;
    if (quiet && !this.busy) {
      const { afar } = this.scene, before = afar.work;
      afar.tend(camera, this.needs(camera, AROUND, drawn), this.count, TENDED);
      if (afar.work === before) this.spare();
    }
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
    scene.afar.follow(mesh);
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
    const { lens, pixels, depth } = raster, { light, air, lamps, shadows, afar } = this.scene, town = afar.parts && afar;
    if (light === 'night') {
      lampPools(lens, pixels, depth, lamps.pools, this.land, raster, 0, lens.height, town?.pools);
      lampGlows(lens, pixels, depth, this.shot.glows, raster);
    } else if (air.sun > 0) sunlight(lens, pixels, depth, shadows.whole, air.sun, raster, 0, lens.height, town?.sun);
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
