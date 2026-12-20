'use client';

import { useEffect, useRef } from 'react';
import { debugFlags, pinnedNow } from '@/lib/debug-flags';
import { SOURCES } from '@/lib/forecast-sources';
import { WIDTH, HEIGHT } from '@/lib/street-render';
import { Street, StreetCadence, streetDemo, streetSummary } from '@/lib/street';
import { forecastView, lightAt } from '@/lib/tv-script';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';

export default function StreetDashboard() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { hours, source } = useForecast();
  const { data } = useDepartures();
  const reduced = useReducedMotion();
  const credit = SOURCES.find((entry) => entry.name === source)?.attribution;
  const latest = useRef({ hours, data, reduced });
  useEffect(() => {
    latest.current = { hours, data, reduced };
  }, [hours, data, reduced]);

  useEffect(() => {
    const screen = canvas.current;
    const context = screen?.getContext('2d', { alpha: false });
    if (!screen || !context) return;
    const flags = debugFlags(window.location.search);
    const start = Date.now();
    const fullDetail = new URLSearchParams(window.location.search).get('quality') === 'full';
    const street = new Street(flags.transit === 'demo' ? 0 : start, fullDetail);
    const cadence = new StreetCadence();
    let image: ImageData | undefined;
    let request = 0,
      update = 0,
      minute = -1;
    let previous = null as typeof latest.current | null;
    let weather = null as ReturnType<typeof forecastView>;
    let transit = null as typeof data;

    const paint = (stamp: number) => {
      request = window.requestAnimationFrame(paint);
      const state = latest.current;
      if (document.hidden || !cadence.due(stamp, state.reduced)) return;
      const began = performance.now();
      const now = Date.now();
      if (state !== previous || now >= update) {
        const at = pinnedNow(flags.time, new Date(now));
        if (state.hours !== previous?.hours || minute !== Math.floor(now / 60000)) {
          weather = forecastView(state.hours, at);
          minute = Math.floor(now / 60000);
        }
        transit = flags.transit === 'demo' ? streetDemo(state.data) : state.data;
        screen.setAttribute('aria-label', streetSummary(at.getTime(), now, weather, transit));
        update = now + 10000;
        previous = state;
      }
      const time = pinnedNow(flags.time, new Date(now)).getTime();
      const frame = street.draw(
        {
          seconds: Math.max(0, (now - start) / 1000),
          now,
          time,
          light: flags.sky ?? lightAt(time),
          transit,
          weather,
        },
        state.reduced,
      );
      // StreetView repaints the same tightly packed RGBA buffer every frame.
      if (image?.data !== frame.data) image = new ImageData(frame.data as Uint8ClampedArray<ArrayBuffer>, WIDTH, HEIGHT);
      context.putImageData(image, 0, 0);
      cadence.record(performance.now() - began);
    };
    request = window.requestAnimationFrame(paint);
    return () => window.cancelAnimationFrame(request);
  }, []);

  return (
    <main className="tv">
      <canvas className="tv-screen" width={WIDTH} height={HEIGHT} ref={canvas} role="img" aria-label="Kildegårds Plads" />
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
