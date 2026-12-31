import type { DebugFlags } from '@/lib/shared/debug-flags';
import { Moments } from '@/lib/street/gpu/pacing';
import { Teller } from '@/lib/street/gpu/teller';
import { StreetClock } from '@/lib/street/pace';
import { Street } from '@/lib/street/street';
import { openChip } from './street-gpu';
import { LAST } from './street-gpu/player';
import { StreetInputs, type Latest } from './street-inputs';

// The street as the graphics chip draws it. The page only works out where everybody is, some
// moments a second and a little ahead of time, and the chip fills in the pictures between them.
// Gives what ends it. `fail` is called when the chip is gone.
export function playStreet(holder: HTMLElement, latest: { current: Latest }, flags: DebugFlags, fail: () => void) {
  const clock = new StreetClock(), pace = new Moments(), { quality } = flags;
  let closed = false, asked = false;
  const turns = new MessageChannel();
  const wake = () => {
    if (asked || closed) return;
    asked = true;
    turns.port2.postMessage(null);
  };
  const street = new Street(flags.transit === 'demo' ? 0 : Date.now(), true, false, { shot: flags.shot ?? undefined, crew: null }), teller = new Teller(street);
  street.warm();
  let perf: ReturnType<typeof import('./street-perf').openChipPerf> | undefined;
  if (flags.perf) void import('./street-perf').then(({ openChipPerf }) => {
    if (!closed) perf = openChipPerf(holder);
  });
  const options = { least: quality === 'half' ? LAST : 0, most: quality === 'full' ? 1 : LAST, steady: flags.gpu === 'on', perf: flags.perf };
  const chip = openChip(holder, options, (news) => {
    if (closed) return;
    if (news === 'lost') return fail();
    const stamp = news.stamp - performance.timeOrigin;
    pace.on(news.t, stamp);
    if (news.stats) perf?.shown(stamp, news.stats, pace.perSecond);
    wake();
  });
  const inputs = new StreetInputs(flags, chip.label);

  // Work out the next moment. Says whether there may be another one.
  const make = () => {
    const began = performance.now(), next = pace.next(began);
    if (!next) return false;
    // Everything in it is as it will be when it is on, the clock on the wall too.
    const { now, seconds } = clock.tick(next.stamp, Date.now(), began);
    chip.add(teller.tell({ seconds, ...inputs.read(latest.current, now, next.stamp) }, next.at));
    const took = performance.now() - began;
    pace.took(took);
    perf?.made(began, took);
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
    chip.close();
    perf?.close();
  };
}
