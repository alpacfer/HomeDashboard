'use client';

import { useEffect, useRef } from 'react';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { SOURCES } from '@/lib/data/forecast-sources';
import type { Frame } from '@/lib/shared/pixel';
import { WIDTH, HEIGHT } from '@/lib/street/render';
import { Street, streetDemo, streetSummary } from '@/lib/street/street';
import { StreetCadence, StreetClock } from '@/lib/street/pace';
import { forecastView } from '@/lib/data/forecast-view';
import { lightAt, type Light } from '@/lib/shared/light';
import { openCrew } from './street-crew';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';

// A tightly packed RGBA buffer. Most layers repaint the same one, so it is wrapped once.
const wrap = ({ data, width, height }: Frame) => new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height);

export default function StreetDashboard() {
  const screenRef = useRef<HTMLCanvasElement>(null);
  const glass = useRef<HTMLCanvasElement>(null);
  const { hours, source } = useForecast();
  const { data } = useDepartures();
  const reduced = useReducedMotion();
  const credit = SOURCES.find((entry) => entry.name === source)?.attribution;
  const latest = useRef({ hours, data, reduced });
  useEffect(() => {
    latest.current = { hours, data, reduced };
  }, [hours, data, reduced]);

  useEffect(() => {
    const screen = screenRef.current, overlay = glass.current;
    const context = screen?.getContext('2d', { alpha: false });
    const instruments = overlay?.getContext('2d');
    if (!screen || !context || !overlay || !instruments) return;
    const flags = debugFlags(window.location.search);
    const clock = new StreetClock();
    const cadence = new StreetCadence(flags.quality);
    // Whoever would rather that nothing moves needs nobody to paint it. Asked here,
    // because `reduced` is not known yet when the page has only just loaded.
    const plates = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? null : openCrew();
    const street = new Street(flags.transit === 'demo' ? 0 : Date.now(), cadence.full, false, { shot: flags.shot ?? undefined, crew: plates?.crew ?? null });
    let perf: ReturnType<typeof import('./street-perf').openPerf> | undefined;
    let closed = false;
    if (flags.perf) void import('./street-perf').then(({ openPerf }) => {
      if (!closed) perf = openPerf(overlay, cadence, plates?.crew);
    });
    let image: ImageData | undefined, letters: ImageData | undefined;
    let request = 0,
      update = 0,
      minute = -1;
    let previous = null as typeof latest.current | null;
    let weather = null as ReturnType<typeof forecastView>;
    let transit = null as typeof data;
    let light: Light = 'day';

    const paint = (stamp: number) => {
      request = window.requestAnimationFrame(paint);
      const state = latest.current;
      if (document.hidden || !cadence.due(stamp, state.reduced)) return;
      const began = performance.now();
      const { now, seconds } = clock.tick(stamp, Date.now(), began);
      const at = pinnedNow(flags.time, new Date(now)), time = at.getTime();
      if (state !== previous || stamp >= update) {
        if (state.hours !== previous?.hours || minute !== Math.floor(now / 60000)) {
          weather = forecastView(state.hours, at);
          minute = Math.floor(now / 60000);
        }
        transit = flags.transit === 'demo' ? streetDemo(state.data) : state.data;
        light = flags.sky ?? lightAt(time);
        screen.setAttribute('aria-label', streetSummary(time, now, weather, transit));
        update = stamp + 10000;
        previous = state;
      }
      street.resize(cadence.full);
      const { world, instruments: legend } = street.paint({ seconds, now, time, light, transit, weather }, state.reduced, perf?.simulated);
      const drawn = performance.now();
      // No world: the picture for this moment is late, and the last one stays.
      if (world) {
        // The street changes size by itself. The stylesheet stretches either one
        // over the whole screen, by two or by four.
        if (screen.width !== world.width) {
          screen.width = world.width;
          screen.height = world.height;
        }
        // Of a camera that moves every picture comes in a memory of its own.
        if (image?.data !== world.data) image = wrap(world);
        context.putImageData(image, 0, 0);
      }
      if (legend) instruments.putImageData((letters ??= wrap(legend)), 0, 0);
      const done = performance.now();
      if (!world) return;
      cadence.record(done - began, world.width === WIDTH);
      perf?.frame(stamp, began, drawn, done, world);
    };
    request = window.requestAnimationFrame(paint);
    // The street is repainted every frame. The instruments are not, so a layer
    // the graphics driver dropped would stay empty until the next minute.
    const restore = () => street.refresh();
    overlay.addEventListener('contextrestored', restore);
    return () => {
      closed = true;
      window.cancelAnimationFrame(request);
      overlay.removeEventListener('contextrestored', restore);
      plates?.close();
      perf?.close();
    };
  }, []);

  return (
    <main className="tv">
      <canvas className="tv-screen" width={WIDTH} height={HEIGHT} ref={screenRef} role="img" aria-label="Kildegårds Plads" />
      <canvas className="street-instruments" width={WIDTH} height={HEIGHT} ref={glass} aria-hidden="true" />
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
