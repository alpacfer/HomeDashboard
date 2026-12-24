// Which rows of the ground to paint again in a frame.
import type { Exposed } from './ground';
import type { WeatherBuffer } from './surface';

// Water dries and snow settles by a hair in every frame, and ripples jump nine
// times a second. So the ground is done a part at a time, round and round: a
// frame costs the same as the one before it, and what is on screen is one round
// old at most.
//
// Nothing in the paint moves fast enough to see, and a round of that is every
// twelfth row, twelve times. A road of one colour takes its next shade all at
// once: spread over the rows it dissolves, where strips would draw a line across
// the street. Taken five apart, no two neighbours follow each other.
const COMB = 12, HOP = 5;
// The ripples are only a choice between colours that are known. A round of them
// is three strips, each with as much open ground as the next, which at 30 frames a
// second keeps them at their nine.
const STRIPS = 3;
// In the rain, how far the water has to rise before the paint goes round again.
// It rises for minutes on end, so what is on screen is a few seconds old, and one
// shade of colour behind at the few pixels that were due for the next.
const RISE = 0.002;
// Frames further apart than this many seconds have no round to be part of: a
// device that slept, reduced motion, a tool that skips ahead. Nor does a change
// this large, as when a new forecast arrives: it shows at once.
export const APART = 0.25;
const SUDDEN = 0.02;

export class Rounds {
  // The rows this frame has to paint: `from`, and every `step` after it.
  from = 0;
  to = 0;
  step = 1;
  // The rows it has to ruffle after that. Painting does its own.
  first = 0;
  last = 0;
  // Rows until all of the ground has seen the last change, and the last ripples.
  private left = 0;
  private calm = 0;
  private turn = 0;
  private painted = false;
  private wet = 0;
  private cover = 0;
  private rain = 0;
  private pulse = 0;
  private seconds = 0;
  // The water and the snow when the paint last set out.
  private water = 0;
  private snow = 0;
  private fresh = false;

  // The ground is that of a shot made over the last few frames, and what it was
  // painted for is as old as that. Go round it once, whether or not it changes.
  again(height: number) {
    this.left = this.calm = height;
    this.fresh = true;
  }

  // Whether a frame has ground to do. All of it when the block was `relit`.
  next({ climate, height }: WeatherBuffer, exposed: Exposed | undefined, relit: boolean) {
    const { wet, cover, rain, seconds } = climate, rippling = wet > 0 && rain > 0;
    const pulse = rippling ? Math.floor(seconds * 9) : 0;
    const leap = Math.abs(wet - this.wet) + Math.abs(cover - this.cover), gap = seconds - this.seconds;
    const other = rain !== this.rain || pulse !== this.pulse, changed = leap > 0 || other;
    const whole = relit || !this.painted || !exposed || (rippling && !exposed.ripples(climate)) ||
      (changed && (leap > SUDDEN || gap <= 0 || gap > APART));
    this.wet = wet;
    this.cover = cover;
    this.rain = rain;
    this.pulse = pulse;
    this.seconds = seconds;
    this.painted = wet > 0 || cover > 0;
    this.from = this.to = 0;
    this.first = 0;
    this.step = 1;
    if (!this.painted) {
      this.last = 0;
      return false;
    }
    if (whole) {
      this.to = height;
      this.left = this.calm = 0;
      this.water = wet;
      this.snow = cover;
      this.first = this.last = height;
      this.fresh = false;
      return true;
    }
    // The paint of a new shot is new enough for the rain, but its ripples are not.
    if (rippling && this.fresh) {
      this.left = 0;
      this.water = wet;
      this.snow = cover;
    }
    this.fresh = false;
    if (rippling ? Math.abs(wet - this.water) + Math.abs(cover - this.snow) >= RISE : changed) {
      this.left = height;
      this.water = wet;
      this.snow = cover;
    }
    if (this.left > 0) {
      this.turn = (this.turn + HOP) % COMB;
      this.from = this.turn;
      this.to = height;
      this.step = COMB;
      this.left -= Math.ceil((height - this.from) / COMB);
    }
    if (rippling && other) this.calm = height;
    // The next strip, from where the last one ended.
    this.first = this.last < height ? this.last : 0;
    if (rippling && this.calm > 0) {
      this.last = exposed.strip(this.first, STRIPS);
      this.calm -= this.last - this.first;
    } else this.first = this.last;
    return this.to > 0 || this.last > this.first;
  }
}
