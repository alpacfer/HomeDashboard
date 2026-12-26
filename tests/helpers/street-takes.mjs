// What a director makes of the street, take by take. Not a suite.
import { StreetDirector } from '../../lib/street/camera.ts';
import { pace, stages } from './street-stage.mjs';

// Every shot of a director on the real street: what, for how long, and of whom. `most` on the
// list is how fast the camera ever went and turned from one picture to the next.
// `meddle` may change what they see.
export function watch(options, director = new StreetDirector(options.seed), meddle) {
  return watchAll(options, [director], meddle)[0];
}

// The same for several directors at once. To play the street is dear, to film it is not.
export function watchAll(options, directors, meddle) {
  const rolls = directors.map((director) => ({ director, takes: Object.assign([], { most: { speed: 0, turn: 0 } }), was: undefined, last: undefined }));
  for (const each of stages(options)) for (const roll of rolls) {
    const { director, takes } = roll, at = meddle ? meddle(each) : each, cue = director.frame(at, true);
    // The view takes a moment to make a still shot.
    const due = cue.next && (roll.was ? (roll.was.waits = (roll.was.waits ?? 0) + 1) > 14 : true);
    if (cue.fresh || due) {
      if (due) director.cut(at.t);
      if (roll.was) roll.was.end = at.t;
      takes.push((roll.was = { shot: due ? 'still' : cue.shot, began: at.t, end: at.t }));
    }
    roll.was.end = at.t;
    // The camera as it was last, since it may have come from another shot.
    roll.was.camera = (cue.moving ?? cue.next)?.camera ?? roll.was.camera;
    if (roll.last) for (const [what, most] of Object.entries(pace(roll.last, roll.was.camera))) takes.most[what] = Math.max(takes.most[what], most);
    roll.last = { ...roll.was.camera };
  }
  return rolls.map(({ takes }) => takes);
}
export const lasts = ({ began, end }) => end - began;
