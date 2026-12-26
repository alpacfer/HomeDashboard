// The live film of the street: what the director asks for, out of the crew's plates. Those
// of a camera that stands still too: the view alone needs twice as long for such a picture
// as for the people in front of a plate, and half a second's work before the first.
//
// The view makes still pictures alone when there is no crew, or while it is not fit to work:
//
//   to a plate         what is on stays until the first plate is there
//   plates -> still    the camera slows down and stands while that is made, over half a second
//
// The camera never cuts, so whatever is drawn next is close to what is drawn now. Out in the town
// the houses are built as it comes near them, by those who paint and by the view.
import type { ForecastView } from '@/lib/data/forecast-view';
import type { Light } from '@/lib/shared/light';
import type { Frame } from '@/lib/shared/pixel';
import { Clearance, type Blinks, type Framing, type Stage, type StreetDirector } from './camera';
import { blinksOf, type Actor } from './model';
import type { Camera, Crew, Mesh, StreetView } from './render';

// What goes with a plate, for when it is shown: whom the camera is inside of, by name
// since the actor will be somebody else by then, who is in this picture only, and what is
// drawn over it.
export type Note = { hide?: string; about?: string; ready?: boolean; cast?: Actor[]; overlay: Framing['overlay'] };
// And what is on screen: whom the shot is with, whether the camera has their eyes, and where it is.
export type Shown = { picture?: Frame; overlay: Framing['overlay']; about?: string; ready?: boolean; own?: boolean; camera?: Camera; blinks?: Blinks };
export type Scene = Omit<Stage, 'space' | 'ahead' | 'weather' | 'near' | 'eye'> & { block: Mesh; forecast: ForecastView | null; light: Light; actors: Actor[];
  // Told in every frame where the camera on screen is and where the next one will be, before
  // anything is drawn: whoever is only there for a camera may still join in.
  watch?(now: Camera, next: Camera): void;
};

// From so far off a place is another one, to which nobody has built the way: time has jumped.
const FAR_OFF = 60;
// How much further ahead than usual a camera may be asked where it will be. After a pause the
// street is behind the clock for one picture, and whoever is followed brakes or turns meanwhile.
const FAR = 1.5;
// How many metres from one picture to the next are a camera on the move.
const MOVES = 0.06;
// For where it will be so many pictures later one gets ready what it must not run into.
const TENDS = 45;

export class Film {
  private space?: Clearance;
  // The still shot on screen, or the one it was before the camera moved.
  private still?: Framing;
  // Whether what is on screen came out of a plate.
  private rolling = false;
  // The camera of the picture on screen.
  private seen?: Camera;
  private overlay: Framing['overlay'];
  private blinks?: Blinks;
  private about?: string;
  private ready = false;
  private own = false;
  private last = -Infinity;
  // The moment that the street was last worked out for, and how far the next one is behind the
  // clock: see `moment`.
  private played = -Infinity;
  private behind = 0;
  // Where the camera was last.
  private at?: Camera;
  // And how far it goes from one picture to the next.
  private pace = { x: 0, z: 0 };
  // The place that everybody is ready for.
  private there?: Camera;
  // How much had been made of the town by the last frame.
  private work = 0;

  constructor(private readonly view: StreetView, readonly director: StreetDirector, private readonly crew?: Crew<Note>) {}

  // For which moment everybody is to be where they are in the next picture, which will be on
  // at `seconds`. That is the moment of the plate behind them. The two are the same unless a
  // picture or a plate was late: whoever the camera follows would jump back and forth then.
  moment(seconds: number) {
    const { crew, last, played } = this, goesOn = seconds >= last && seconds - last <= 1;
    const t = crew && goesOn ? crew.moment(seconds, played) : seconds;
    this.behind = seconds - t;
    return t;
  }

  // The next picture, and what is drawn over it. No picture: the one on screen stays,
  // because the plate for this one is late.
  frame({ block, forecast, watch, ...scene }: Scene): Shown {
    // Everybody is where they are at `t`. The crew goes by the clock.
    const { view, crew, director } = this, { t, light, actors } = scene, { behind } = this, clock = t + behind;
    this.behind = 0;
    if (clock < this.last || clock - this.last > 1) {
      crew?.clear();
      this.rolling = false;
    }
    this.last = clock;
    this.played = t;
    view.follow(light, block, actors, forecast, t);
    const open = !!crew?.open(light, clock), lead = crew?.ahead ?? 0, shownAt = clock + lead, ahead = behind + lead;
    const cue = director.frame(this.stage({ block, forecast, ...scene, t: clock, moment: t }, ahead), open);
    if (cue.next && open) {
      // To the crew it is a shot like any other, only that the camera stays where it is.
      this.still = cue.next;
      this.order(cue.next, shownAt, true);
      director.cut(clock);
    } else if (cue.next && (!this.rolling && !this.still || view.ready(cue.next.camera, t))) {
      this.still = cue.next;
      this.at = cue.next.camera;
      this.rolling = false;
      crew?.clear();
      director.cut(clock);
    } else if (cue.moving) {
      if (cue.fresh || !crew || ahead <= FAR * lead) this.order(cue.moving, shownAt, cue.fresh);
      if (cue.soon && open) this.approach(cue.soon);
    } else if (this.still && open) this.order(this.still, shownAt);
    // The crew has given up in the middle of a still shot.
    else if (this.still && this.rolling && !cue.next && view.ready(this.still.camera, t)) {
      this.rolling = false;
      crew?.clear();
    }
    // Not in a frame that follows one with work on the town in it.
    if (this.at && view.afar.work === this.work) this.space!.tend(this.at.x + TENDS * this.pace.x, this.at.z + TENDS * this.pace.z);
    this.work = view.afar.work;

    const due = crew?.due(clock);
    this.seen = due ? due.plate.order.camera : this.rolling ? this.seen : this.still?.camera;
    const next = (cue.next ?? cue.moving)?.camera ?? this.seen;
    if (next) watch?.(this.seen ?? next, next);
    if (due) {
      const { plate, note } = due;
      this.rolling = true;
      this.overlay = note.overlay;
      this.about = note.about;
      this.ready = !!note.ready;
      this.own = !!note.about && note.hide === note.about;
      const seen = without(actors, note.hide), driver = note.overlay === 'wheel' ? actors.find(({ key }) => key === note.hide) : undefined;
      this.blinks = driver && blinksOf(driver, t);
      return { picture: view.show(plate, note.cast?.length ? [...seen, ...note.cast] : seen, actors), overlay: this.overlay, about: this.about, ready: this.ready, own: this.own, camera: plate.order.camera, blinks: this.blinks };
    }
    // What is said goes on, also while the picture stays.
    if (this.rolling || !this.still) return { overlay: this.overlay, about: this.rolling ? this.about : undefined, ready: this.ready, own: this.own, blinks: this.blinks };
    const { camera, overlay } = this.still;
    this.overlay = overlay;
    return { picture: view.film(camera, actors), overlay };
  }

  // Whether the picture for this moment would do without its plate, which is being made.
  waits(t: number) {
    return t >= this.last && t - this.last <= 1 && !!this.crew?.waits(t);
  }

  // The same without a picture, for the tools that only need to have been there. Gives
  // the shot and its camera.
  skip(scene: Scene) {
    // The camera goes by the houses of the town, seen or not.
    if (!this.view.afar.parts) this.view.afar.follow(scene.block);
    const cue = this.director.frame(this.stage(scene, 0));
    this.last = this.played = scene.t;
    this.behind = 0;
    // What was on screen is long gone.
    this.crew?.clear();
    this.rolling = false;
    if (cue.next) {
      this.still = cue.next;
      this.director.cut(scene.t);
    }
    const { camera } = cue.next ?? cue.moving ?? this.still!;
    if (this.at) this.pace = { x: camera.x - this.at.x, z: camera.z - this.at.z };
    this.at = camera;
    this.space!.tend(camera.x + TENDS * this.pace.x, camera.z + TENDS * this.pace.z);
    scene.watch?.(camera, camera);
    return { shot: cue.next ? 'still' : cue.shot, ...(cue.next ?? cue.moving ?? this.still!) };
  }

  // The plate for this, to be shown at `time`. `fresh` is whether it is another shot.
  private order({ camera, hide, about, ready, cast, overlay }: Framing, time: number, fresh?: boolean) {
    const { view, crew } = this;
    if (!crew) return;
    // Nobody was told. The hands make all of it before the first plate, and are late.
    if (this.at && Math.hypot(this.at.x - camera.x, this.at.z - camera.z) > FAR_OFF) crew.excuse();
    // A larger picture comes while the camera is on the move: there is never a cut to hide it in.
    if (this.at) this.pace = { x: camera.x - this.at.x, z: camera.z - this.at.z };
    const moves = !!this.at && Math.hypot(this.at.x - camera.x, this.at.height - camera.height, this.at.z - camera.z) > MOVES;
    this.at = camera;
    crew.order(view.order(camera, time), view.wanted, time, { hide: hide?.key, about, ready, cast, overlay }, fresh || moves);
  }

  // It is known where the camera will be when this move is over. Whatever there is to build of
  // the town there is begun now, a little in every frame that has nothing else to do: by those
  // who paint and, once they are ready, by the view.
  private approach(place: Camera) {
    const { view, crew } = this;
    if (place === this.there) return;
    if ((!crew || crew.soon(view.soon(place))) && view.prepare(place)) this.there = place;
  }

  private stage({ block, forecast, ...scene }: Scene, ahead: number): Stage {
    // Night only changes the colours of the block, so one of these will do.
    this.space ??= new Clearance(block, this.view.afar);
    return { ...scene, ahead, space: this.space, weather: forecast?.kind };
  }
}

// Everybody but the one whose eyes the camera has, and what they carry. Lights that blink are
// somebody of their own, `aboard` the car.
export const without = (actors: Actor[], key?: string) => (key ? actors.filter((a) => a.key !== key && a.parentKey !== key && (a.aboard as Actor | undefined)?.key !== key) : actors);
