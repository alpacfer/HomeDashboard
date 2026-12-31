// The street as it is told to whoever draws it: one moment after the other, each with everything
// that a picture needs and the page alone knows. No picture is made here.
import type { ConditionKind } from '@/lib/data/weather';
import type { Light } from '@/lib/shared/light';
import type { Frame } from '@/lib/shared/pixel';
import { land } from '@/lib/street/land';
import { without } from '@/lib/street/film';
import { neighbourhood } from '@/lib/street/model';
import { hazeEnd, roadSurface, type Camera, type Ground } from '@/lib/street/render';
import type { Street } from '@/lib/street/street';
import type { Said } from '@/lib/street/talk';
import { atmosphere, GroundWeather, type Climate } from '@/lib/street/weather';
import { Parts } from './parts';
import type { Moment } from './timeline';
import { Wardrobe, type Clothes } from './wardrobe';

export type Told = Moment & {
  light: Light;
  kind: ConditionKind;
  climate: Climate;
  // How high the land is ahead of the camera, for the maps that lie on it.
  ground: number;
  // The lamps that somebody has run into, by number.
  out: number[];
  // Whether the camera sits in a car, where it does not rain.
  inside: boolean;
  said?: Said;
  clothes?: Clothes;
  // What is written over the street from now on, if it is something else.
  legend?: { buffer: ArrayBuffer; width: number };
};
type State = Parameters<Street['advance']>[0];
// The middle of the maps is so many metres ahead.
const AHEAD = 50;

export class Teller {
  private readonly parts = new Parts();
  private readonly weather = new GroundWeather();
  private wardrobe = new Wardrobe();
  private ground?: Ground;
  camera?: Camera;

  constructor(private readonly street: Street) {}

  // Whoever draws has lost everything, and starts again.
  forget() {
    this.wardrobe = new Wardrobe();
    this.street.talks.forget();
    this.street.refresh();
  }

  tell(state: State, at: number): Told {
    const { street } = this, { actors, seconds, night, framing } = street.advance(state), { camera, hide, cast, overlay, about } = framing!;
    const climate = this.weather.update(state.weather, seconds), { light } = state, seen = without(actors, hide?.key), all = cast?.length ? [...seen, ...cast] : seen;
    this.camera = camera;
    this.ground ??= roadSurface(neighbourhood(false));
    const { x, z, height, angle, pitch, tele = 1, c, s } = camera, far = hazeEnd(camera, atmosphere(climate.kind, light));
    const parts = this.parts.tell(all, camera, far, land, this.ground, night, this.wardrobe).slice(), glass = street.over(state, framing!, seconds, night);
    return {
      at, eye: [x, height, z, angle, pitch, tele], parts, light, kind: climate.kind, climate, ground: land(x - s * AHEAD, z - c * AHEAD),
      out: actors.flatMap(({ broken, bulb }) => (broken && bulb !== undefined ? [bulb] : [])), inside: overlay === 'wheel',
      said: street.talks.tell(camera, actors, !!about && hide?.key === about), clothes: this.wardrobe.send(),
      legend: glass ? sheet(glass) : undefined,
    };
  }
}
const sheet = ({ data, width }: Frame) => ({ buffer: data.slice().buffer as ArrayBuffer, width });
