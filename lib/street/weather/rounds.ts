// Which rows of the ground to paint again in a frame.
import type { Exposed } from './ground';
import type { WeatherBuffer } from './surface';

// Water dries and snow settles by a hair in every frame, and ripples jump nine
// times a second. So the ground is painted a part at a time, round and round: a
// frame costs the same as the one before it, and what is on screen is one round
// old at most.
//
// In the rain a round is three strips, each with as much open ground as the
// next, which at 30 frames a second keeps the ripples at their nine.
const STRIPS = 3;
// Otherwise nothing moves fast enough to see, and a round is every twelfth row,
// twelve times. A road of one colour takes its next shade all at once: spread
// over the rows it dissolves, where strips would draw a line across the street.
// Taken five apart, no two neighbours follow each other.
const COMB = 12, HOP = 5;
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
  // Rows until all of the ground has seen the last change.
  private left = 0;
  private turn = 0;
  private end = 0;
  private painted = false;
  private wet = 0;
  private cover = 0;
  private rain = 0;
  private pulse = 0;
  private seconds = 0;

  // The ground is that of a shot made over the last few frames, and what it was
  // painted for is as old as that. Go round it once, whether or not it changes.
  again(height: number) {
    this.left = height;
  }

  // Whether a frame has ground to paint. All of it when the block was `relit`.
  next({ climate, height }: WeatherBuffer, exposed: Exposed | undefined, relit: boolean) {
    const { wet, cover, rain, seconds } = climate, rippling = wet > 0 && rain > 0;
    const pulse = rippling ? Math.floor(seconds * 9) : 0;
    const leap = Math.abs(wet - this.wet) + Math.abs(cover - this.cover), gap = seconds - this.seconds;
    const changed = leap > 0 || rain !== this.rain || pulse !== this.pulse;
    const whole = relit || !this.painted || !exposed || (changed && (leap > SUDDEN || gap <= 0 || gap > APART));
    this.wet = wet;
    this.cover = cover;
    this.rain = rain;
    this.pulse = pulse;
    this.seconds = seconds;
    this.painted = wet > 0 || cover > 0;
    if (!this.painted) return false;
    if (changed) this.left = height;
    if (!whole && this.left <= 0) return false;
    this.from = 0;
    this.to = height;
    this.step = 1;
    if (whole) this.end = height;
    else if (rippling) {
      this.from = this.end < height ? this.end : 0;
      this.to = this.end = exposed.strip(this.from, STRIPS);
    } else {
      this.turn = (this.turn + HOP) % COMB;
      this.from = this.turn;
      this.step = COMB;
    }
    this.left -= Math.ceil((this.to - this.from) / this.step);
    return true;
  }
}
