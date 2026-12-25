// Pictures made ahead of time, and each put on the screen when it is its turn.
//
// One picture in twenty-five takes twice as long to make as the others: somebody looks for
// a way out of a bay, a bus comes round the corner. Made at the moment it is needed it is
// late, and a few of those and the street gives up half of its size. But nobody presses a
// button here, so nobody can tell that what they see was made an eighth of a second ago.
// With a few in hand only the usual picture has to be made in time, and not the dearest.
//
// There are two sides to it. `Reel` is with whoever makes the pictures and says for which
// moment the next one is. `Projector` is with the screen, in a worker of its own if there can
// be one (components/street-screen.ts), so that it goes on while the page is at work.

// How many are in hand at most: a third of a second, and a megabyte each. A slow spell takes
// a second or two, with every picture a few milliseconds over, and four did not last. Nothing
// is seen of it: each is made for the moment at which it is on, the clock on the wall too.
export const AHEAD = 10;

// Shows them in the order in which they come, each for as many refreshes as it says.
export class Projector<Picture> {
  private readonly queue: { picture: Picture; every: number }[] = [];
  private last = -Infinity;
  private every = 1;
  private called = -Infinity;
  private readonly gaps: number[] = [];
  private told = false;
  // Milliseconds between two refreshes: 60 a second, or 50, as televisions have it.
  refresh = 1000 / 60;

  add(picture: Picture, every: number) {
    this.queue.push({ picture, every });
    this.told = false;
  }

  // At a refresh of the screen: the picture that goes on now, or nothing if the last one
  // stays. After a late one the next keeps its full distance: a short one would be a second
  // hitch.
  turn(stamp: number): Picture | undefined {
    this.listen(stamp - this.called);
    this.called = stamp;
    if (stamp - this.last < (this.every - 0.5) * this.refresh || !this.queue.length) return undefined;
    const { picture, every } = this.queue.shift()!;
    this.last = stamp;
    this.every = every;
    return picture;
  }

  // Whether another one should be on by now and there is none. True once for each that is
  // missing: whoever makes them stops waiting for the best one then.
  get dry() {
    if (this.told || this.queue.length || this.called - this.last < (this.every - 0.5) * this.refresh) return false;
    return (this.told = true);
  }

  // The middle of the last few gaps: now and then one is longer.
  private listen(gap: number) {
    if (gap < 4 || gap > 45 || this.gaps.push(gap) < 31) return;
    this.refresh = this.gaps.sort((a, b) => a - b)[15];
    this.gaps.length = 0;
  }
}

// For which moment to make the next one.
export class Reel {
  // On their way to the screen.
  waiting = 0;
  // When the last one went on, and the moment the last one was made for.
  private shown = -Infinity;
  private made = -Infinity;

  // One went on the screen, at this moment.
  on(stamp: number) {
    this.waiting = Math.max(0, this.waiting - 1);
    this.shown = stamp;
  }

  // None of those on their way will ever be seen.
  lose() {
    this.waiting = 0;
  }

  // The moment of the next picture, which is when it will be on, or nothing if there are
  // enough. `every` refreshes of so many milliseconds each is how long one stays.
  next(now: number, every: number, refresh: number, most = AHEAD) {
    if (this.waiting >= most) return undefined;
    const step = every * refresh, even = this.made + step;
    // When the first of those on their way goes on, or this one if there are none. Nothing may
    // have been heard of the last one for a while: at the start, and after a pause.
    let first = this.shown + step;
    if (!this.waiting || first < now - refresh) first = Math.max(first, now + refresh);
    const on = first + this.waiting * step;
    // The screen counts a little unevenly, and the street should not: it only moves on by
    // another amount when a picture has been late.
    return Math.abs(on - even) < 0.75 * refresh ? even : Math.max(on, this.made + refresh);
  }

  // It has been made, and is on its way.
  add(moment: number) {
    this.waiting++;
    this.made = moment;
  }
}
