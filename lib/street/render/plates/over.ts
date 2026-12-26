// The actors in front of a plate. It is used once, so they are drawn straight into it:
// no copy of the block is made, and nothing is kept for the next frame.
import { precipitation } from '@/lib/street/weather';
import type { Light } from '@/lib/shared/light';
import type { Land } from '@/lib/street/land';
import { Cast, covered, drawActor, gather, type Stage } from '../actors';
import { headlights } from '../beams';
import { findGlows, lampGlows, lampPools } from '../lamps';
import { Lens } from '../lens';
import type { Ground, Instance } from '../mesh';
import { blockEnd, hazeEnd, hazeStart } from '../needs';
import { ACTOR, PLAIN, Raster, type Shades } from '../raster';
import { sunny, unlit } from '../reach';
import { sunlight } from '../shadows';
import { weatherBuffer, type Scene } from '../shot';
import type { Plate } from './plate';

export class Foreground implements Stage {
  private readonly lenses = { 1: new Lens(1), 2: new Lens(2) };
  private readonly cast = new Cast();
  lens = this.lenses[1];
  raster!: Raster;
  ground: Ground = () => 0;
  land!: Land;
  private farthest: Float32Array = new Float32Array(0);

  constructor(private readonly shades: Shades) {}

  // `beams` are those whose headlights are on: also the car that the camera is in,
  // which nobody sees.
  draw(plate: Plate, scene: Scene, ground: Ground, land: Land, light: Light, actors: Instance[], beams = actors) {
    const { order, pixels, depth, marks } = plate, { shades, cast } = this;
    const lens = (this.lens = this.lenses[order.zoom]), { air, climate, lamps, shadows, maps, afar } = scene;
    lens.aim(order.camera);
    const raster = (this.raster = new Raster(lens, pixels, shades, undefined, depth, marks));
    raster.hazeStart = hazeStart(order.camera, air);
    raster.untouched();
    this.ground = ground;
    this.land = land;
    this.farthest = plate.farthest;
    gather(this, actors, cast);
    const town = afar.parts && afar, night = light === 'night', sun = !night && air.sun > 0;
    let inside = false;
    for (let i = 0; i < cast.count; i++) {
      const at = cast.order[i];
      if (cast.meshes[at].indoors) inside = true;
      const plain = cast.meshes[at].indoors || (night ? unlit(cast, at, lens, lamps, town?.pools) : !sun || sunny(cast, at, lens, shadows, town?.sun));
      drawActor(this, raster, cast, at, plain ? PLAIN : ACTOR);
    }
    if (night) {
      lampPools(lens, pixels, depth, lamps.pools, land, raster, 0, lens.height, town?.pools, order.zoom === 1);
      // What stands in front of a bulb by now hides its halo.
      const far = hazeEnd(order.camera, air), fog = air.kind === 'fog', glows = findGlows(lens, depth, lamps.active, fog, blockEnd(order.camera, far));
      for (const { lights } of afar.seen(lens, far, false)) findGlows(lens, depth, lights, fog, far, glows);
      lampGlows(lens, pixels, depth, glows);
      headlights(lens, pixels, depth, beams, land);
    } else if (sun) sunlight(lens, pixels, depth, shadows.whole, air.sun, raster, 0, lens.height, town?.sun, order.zoom === 1);
    if (climate.rain || climate.snow) precipitation(weatherBuffer(raster, scene, inside), maps);
  }

  hidden() {
    return covered(this.lens, { farthest: this.farthest, across: Math.ceil(this.lens.width / 8) });
  }
}
