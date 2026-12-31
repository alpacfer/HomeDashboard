import type { DebugFlags } from '@/lib/shared/debug-flags';
import { WIDTH } from '@/lib/street/render';
import { StreetCadence, StreetClock } from '@/lib/street/pace';
import { Reel } from '@/lib/street/reel';
import { Street } from '@/lib/street/street';
import { openCrew } from './street-crew';
import { StreetInputs, type Latest } from './street-inputs';
import { openScreen } from './street-screen';

// The street as the processor draws it, at 640 x 360 or half of that: where there is no graphics chip
// for it (./street-played), and for whoever would rather that nothing moves. Gives what ends it.
export function drawStreet(holder: HTMLElement, latest: { current: Latest }, flags: DebugFlags, calm: boolean) {
  const clock = new StreetClock(), cadence = new StreetCadence(flags.quality), reel = new Reel();
  let closed = false, asked = false, starved = false;
  // Pictures are made one after another, whenever there is one to make, with whatever else
  // the page has to do in between. A timer would wait four milliseconds each time.
  const turns = new MessageChannel();
  const wake = () => {
    if (asked || closed) return;
    asked = true;
    turns.port2.postMessage(null);
  };
  // Whoever would rather that nothing moves needs nobody to paint it.
  const plates = calm ? null : openCrew(wake);
  const street = new Street(flags.transit === 'demo' ? 0 : Date.now(), cadence.full, false, { shot: flags.shot ?? undefined, crew: plates?.crew ?? null });
  let perf: ReturnType<typeof import('./street-perf').openPerf> | undefined;
  if (flags.perf) void import('./street-perf').then(({ openPerf }) => {
    if (!closed) perf = openPerf(holder, cadence, plates?.crew);
  });
  const screen = openScreen(holder, calm, (news) => {
    if (news === 'dry') starved = true;
    else if (news === 'lost') reel.lose();
    else if (news === 'restored') street.refresh();
    else {
      const stamp = news.on - performance.timeOrigin;
      reel.on(stamp);
      cadence.heard(news.refresh);
      cadence.shown(stamp, latest.current.reduced, reel.waiting);
      perf?.shown(stamp);
    }
    wake();
  });
  const inputs = new StreetInputs(flags, (text) => screen.label(text));

  // Make the next picture. Says whether there may be another one to make.
  const make = () => {
    const state = latest.current, { reduced } = state, began = performance.now(), { beat } = cadence;
    const every = reduced ? Math.round(1000 / beat) : cadence.stays;
    const moment = reel.next(began, every, beat, reduced ? 1 : undefined);
    if (moment === undefined) return false;
    // Everything in it is as it will be when it is on, the clock on the wall too.
    const { now, seconds } = clock.tick(moment, Date.now(), began);
    // With some in hand there is time to wait for the plate of this one.
    if (!starved && !reduced && street.waits(seconds)) return false;
    starved = false;
    street.resize(cadence.full);
    const { world, instruments } = street.paint({ seconds, ...inputs.read(state, now, moment) }, reduced, perf?.simulated);
    const drawn = performance.now();
    // No world: the picture for this moment is late, and the last one stays.
    screen.show(world, instruments, every);
    reel.add(moment);
    if (!world) return true;
    const done = performance.now();
    cadence.record(done - began, world.width === WIDTH);
    perf?.frame(began, drawn, done, world);
    return true;
  };
  turns.port1.onmessage = () => {
    asked = false;
    if (!closed && !document.hidden && make()) wake();
  };
  document.addEventListener('visibilitychange', wake);
  wake();
  return () => {
    closed = true;
    document.removeEventListener('visibilitychange', wake);
    turns.port1.close();
    screen.close();
    plates?.close();
    perf?.close();
  };
}
