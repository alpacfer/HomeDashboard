'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DAILY_SOURCES, type ForecastDay } from '@/lib/data/daily-forecast';
import { SOURCES } from '@/lib/data/forecast-sources';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { createFrame } from '@/lib/shared/pixel';
import { FRAME_MS, TV_HEIGHT, TV_WIDTH, drawTv } from '@/lib/tv/scenes';
import { WEATHER_STALE_MS, bubblePage, leaveNow, messages, onAir, spokenSummary, tickerItems, tickerText } from '@/lib/tv/script';
import { forecastView, type ForecastView } from '@/lib/data/forecast-view';
import { lightAt } from '@/lib/shared/light';
import { shiftTransit } from '@/lib/data/transit-shift';
import type { TransitData } from '@/lib/data/transit';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';
import { useWeek } from './use-week';

// Home TV: the whole display, one 160 x 90 canvas that the stylesheet scales
// up by a whole factor. React owns the data; one timer draws the frame from
// it eight times a second through lib/tv/scenes.ts, which is pure. Nothing on
// the canvas re-renders React, so the only renders are the data arriving and
// the minute changing.

type OnScreen = {
  view: ForecastView | null;
  days: ForecastDay[] | null;
  transit: TransitData | null;
  weatherOffline: boolean;
  reducedMotion: boolean;
};

export default function HomeTv() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const forecast = useForecast();
  const week = useWeek();
  const departures = useDepartures();
  const reducedMotion = useReducedMotion();

  // The minute, for everything that changes no faster than that: the forecast
  // window, "today" in the week, and the spoken summary. Null on the server,
  // so the first render cannot disagree with the client about the time.
  // The real time is kept beside it for the screen reader, which is told about
  // real departures even while the picture is pinned to another hour.
  const [clock, setClock] = useState<{ minute: number; real: number } | null>(null);
  useEffect(() => {
    const flags = debugFlags(window.location.search);
    const update = () => {
      const real = Date.now();
      setClock({ minute: Math.floor(pinnedNow(flags.time, new Date(real)).getTime() / 60_000), real });
    };
    const start = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15_000);
    return () => { window.clearTimeout(start); window.clearInterval(timer); };
  }, []);

  const minute = clock?.minute ?? null;
  const hour = minute === null ? null : Math.floor(minute / 60);
  const view = useMemo(() => hour === null ? null : forecastView(forecast.hours, new Date(hour * 3_600_000)), [forecast.hours, hour]);
  const days = useMemo(() => {
    if (!week || hour === null) return null;
    const entry = DAILY_SOURCES.find(candidate => candidate.name === week.source);
    return entry?.parse(week.payload, new Date(hour * 3_600_000)) ?? null;
  }, [week, hour]);
  const now = minute === null ? 0 : minute * 60_000;
  const weatherOffline = forecast.failed || !forecast.updatedAt || now - forecast.updatedAt > WEATHER_STALE_MS;
  const source = SOURCES.find(entry => entry.name === forecast.source) ?? null;

  // The drawing loop reads the latest of all this through a ref, so data
  // arriving never restarts the timer.
  const latest = useRef<OnScreen>({ view: null, days: null, transit: null, weatherOffline: true, reducedMotion: false });
  useEffect(() => {
    latest.current = { view, days, transit: departures.data, weatherOffline, reducedMotion };
  });

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const flags = debugFlags(window.location.search);
    const frame = createFrame(TV_WIDTH, TV_HEIGHT);
    const image = context.createImageData(TV_WIDTH, TV_HEIGHT);
    const draw = () => {
      // A hidden page draws nothing: there is nobody to see it, and the
      // stick's one slow core has better things to do.
      if (document.hidden) return;
      const real = Date.now();
      const at = pinnedNow(flags.time, new Date(real)).getTime();
      const state = latest.current;
      const transit = shiftTransit(state.transit, at - real);
      const leave = leaveNow(transit, at);
      const on = onAir(at, { weather: !!state.view, week: !!state.days?.length, leave: !!leave }, flags.scene);
      const said = messages(on.scene, { now: at, view: state.view, days: state.days, transit, leave });
      drawTv(frame, {
        now: at,
        scene: on.scene,
        elapsed: on.elapsed,
        light: flags.sky ?? lightAt(at),
        view: state.view,
        days: state.days,
        weatherOffline: state.weatherOffline,
        ticker: tickerText(tickerItems(transit, at)),
        leave,
        bubble: bubblePage(said, on.elapsed, state.reducedMotion),
        reducedMotion: state.reducedMotion,
      });
      image.data.set(frame.data);
      context.putImageData(image, 0, 0);
    };
    draw();
    const timer = window.setInterval(draw, FRAME_MS);
    return () => window.clearInterval(timer);
  }, []);

  const summary = clock ? spokenSummary(clock.real, view, departures.data) : 'Home TV';

  return <main className="tv">
    <canvas ref={canvas} className="tv-screen" width={TV_WIDTH} height={TV_HEIGHT} role="img" aria-label={summary} />
    {/* The provider's credit and terms, linked as its licence asks. It is kept
        in the page rather than drawn: the screen is for the forecast. */}
    {source && <a className="tv-credit" href={source.attribution.href} target="_blank" rel="noreferrer" tabIndex={-1}>{source.attribution.credit}</a>}
  </main>;
}
