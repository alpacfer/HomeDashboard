'use client';

import { useEffect, useRef } from 'react';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { SOURCES } from '@/lib/data/forecast-sources';
import { WIDTH } from '@/lib/street/render';
import { Street, streetDemo, streetSummary } from '@/lib/street/street';
import { StreetCadence, StreetClock } from '@/lib/street/pace';
import { Reel } from '@/lib/street/reel';
import { forecastView } from '@/lib/data/forecast-view';
import { lightAt, type Light } from '@/lib/shared/light';
import { openCrew } from './street-crew';
import { openScreen } from './street-screen';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';

export default function StreetDashboard() {
  // The two canvases, which ./street-screen puts there.
  const holderRef = useRef<HTMLDivElement>(null);
  const { hours, source } = useForecast();
  const { data } = useDepartures();
  const reduced = useReducedMotion();
  const credit = SOURCES.find((entry) => entry.name === source)?.attribution;
  const latest = useRef({ hours, data, reduced });
  useEffect(() => {
    latest.current = { hours, data, reduced };
  }, [hours, data, reduced]);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const flags = debugFlags(window.location.search);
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
    // Whoever would rather that nothing moves needs nobody to paint it. Asked here,
    // because `reduced` is not known yet when the page has only just loaded.
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, plates = calm ? null : openCrew(wake);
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
    let update = 0,
      minute = -1;
    let previous = null as typeof latest.current | null;
    let weather = null as ReturnType<typeof forecastView>;
    let transit = null as typeof data;
    let light: Light = 'day';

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
      const at = pinnedNow(flags.time, new Date(now)), time = at.getTime();
      if (state !== previous || moment >= update) {
        if (state.hours !== previous?.hours || minute !== Math.floor(now / 60000)) {
          weather = forecastView(state.hours, at);
          minute = Math.floor(now / 60000);
        }
        transit = flags.transit === 'demo' ? streetDemo(state.data) : state.data;
        light = flags.sky ?? lightAt(time);
        screen.label(streetSummary(time, now, weather, transit));
        update = moment + 10000;
        previous = state;
      }
      street.resize(cadence.full);
      const { world, instruments } = street.paint({ seconds, now, time, light, transit, weather }, reduced, perf?.simulated);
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
  }, []);

  return (
    <main className="tv">
      <div ref={holderRef} />
      <a className="street-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        <span className="tv-credit">Map data © OpenStreetMap contributors, ODbL</span>
      </a>
      {credit && (
        <a className="tv-credit" href={credit.href} target="_blank" rel="noreferrer" tabIndex={-1}>
          {credit.credit}
        </a>
      )}
    </main>
  );
}
