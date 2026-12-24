// The live film of the street: what the director asks for, made by the view alone when
// the camera stands still and out of the crew's plates when it moves.
//
//   still -> moving   the still shot stays on until the first plate is there
//   moving -> moving  one plate after another, whatever shot each of them is of
//   moving -> still   the camera goes on while the still shot is made, over half a second
import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import type { Frame } from '@/lib/shared/pixel';
import { Clearance, type Framing, type Stage, type StreetDirector } from './camera';
import type { Actor } from './model';
import type { Crew, Mesh, StreetView } from './render';

// What goes with a plate, for when it is shown: whom the camera is inside of, by name
// since the actor will be somebody else by then, who is in this picture only, and what is
// drawn over it.
export type Note = { hide?: string; cast?: Actor[]; overlay: Framing['overlay'] };
export type Scene = Omit<Stage, 'space' | 'ahead' | 'weather'> & { block: Mesh; forecast: ForecastView | null; light: Light; actors: Actor[] };

export class Film {
  private space?: Clearance;
  // The still shot on screen, or the one it was before the plates.
  private still?: Framing;
  private rolling = false;
  private overlay: Framing['overlay'];
  private last = -Infinity;

  constructor(private readonly view: StreetView, readonly director: StreetDirector, private readonly crew?: Crew<Note>) {}

  // The next picture, and what is drawn over it. No picture: the one on screen stays,
  // because the plate for this one is late.
  frame({ block, forecast, ...scene }: Scene): { picture?: Frame; overlay: Framing['overlay'] } {
    const { view, crew, director } = this, { t, light, actors } = scene;
    if (t < this.last || t - this.last > 1) {
      crew?.clear();
      this.rolling = false;
    }
    this.last = t;
    view.follow(light, block, actors, forecast, t);
    const open = !!crew?.open(light, t), ahead = crew?.ahead ?? 0;
    const cue = director.frame(this.stage({ block, forecast, ...scene }, ahead), open);
    if (cue.next && (!this.rolling && !this.still || view.ready(cue.next.camera, t))) {
      this.still = cue.next;
      this.rolling = false;
      crew?.clear();
      director.cut(t);
    } else if (cue.moving && crew) {
      const { camera, hide, cast, overlay } = cue.moving;
      crew.order(view.order(camera, t + ahead), view.wanted, t + ahead, { hide: hide?.key, cast, overlay }, cue.fresh);
    }

    const due = crew?.due(t);
    if (due) {
      const { plate, note } = due;
      this.rolling = true;
      this.overlay = note.overlay;
      const seen = without(actors, note.hide);
      return { picture: view.show(plate, note.cast?.length ? [...seen, ...note.cast] : seen, actors), overlay: this.overlay };
    }
    if (this.rolling || !this.still) return { overlay: this.overlay };
    const { camera, overlay } = this.still;
    this.overlay = overlay;
    return { picture: view.film(camera, actors), overlay };
  }

  // The same without a picture, for the tools that only need to have been there. Gives
  // the shot and its camera.
  skip(scene: Scene) {
    const cue = this.director.frame(this.stage(scene, 0));
    this.last = scene.t;
    // What was on screen is long gone.
    this.crew?.clear();
    this.rolling = false;
    if (cue.next) {
      this.still = cue.next;
      this.director.cut(scene.t);
    }
    return { shot: cue.next ? 'still' : cue.shot, ...(cue.next ?? cue.moving ?? this.still!) };
  }

  private stage({ block, forecast, ...scene }: Scene, ahead: number): Stage {
    // Night only changes the colours of the block, so one of these will do.
    this.space ??= new Clearance(block);
    return { ...scene, ahead, space: this.space, weather: forecast?.kind };
  }
}

// Everybody but the one whose eyes the camera has, and what they carry.
const without = (actors: Actor[], key?: string) => (key ? actors.filter((a) => a.key !== key && a.parentKey !== key) : actors);
