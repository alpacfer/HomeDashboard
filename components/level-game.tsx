'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { copenhagenClock } from '@/lib/shared/copenhagen';
import { DAILY_SOURCES, type ForecastDay } from '@/lib/data/daily-forecast';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { SOURCES } from '@/lib/data/forecast-sources';
import { drawLevel } from '@/lib/level/draw';
import { footerText, headerDate, levelFacts, NO_FACTS, type LevelFacts } from '@/lib/level/facts';
import { createLevel, LEVEL_HEIGHT, LEVEL_WIDTH, levelHold, levelWish, REDUCED_STEP_SECONDS, STEP_SECONDS, stepLevel } from '@/lib/level/world';
import { createFrame } from '@/lib/shared/pixel';
import type { RibbonHour } from '@/lib/data/forecast-summary';
import type { TransitData } from '@/lib/data/transit';
import { forecastView } from '@/lib/data/forecast-view';
import { lightAt } from '@/lib/shared/light';
import { shiftTransit } from '@/lib/data/transit-shift';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';
import { useWeek } from './use-week';

// Today is a level: the whole display as a platform game that plays itself,
// one 320 x 180 canvas the stylesheet scales by four. React owns the data; an
// animation frame steps the level thirty times a second and draws it through
// lib/level/draw.ts, which is pure. Nothing on the canvas re-renders React.

type OnScreen = { ribbon: RibbonHour[] | null; days: ForecastDay[] | null; transit: TransitData | null; reducedMotion: boolean };

// How often the facts the level is built from are worked out again. A bus
// leaves the next hour, and a countdown drops, a minute at a time.
const FACTS_MS = 10_000;
// A tab that was hidden comes back with minutes owed; the level is not owed them.
const MOST_STEPS = 4;
// How long she waits at the start for the first data before setting off
// without it. A level that began empty would drive its first bus with no
// times on it.
const START_WAIT_MS = 4_000;

export default function LevelGame() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const forecast = useForecast();
  const week = useWeek();
  const departures = useDepartures();
  const reducedMotion = useReducedMotion();

  // The hour, for the forecast window and "today" in the week, and the real
  // time for the screen reader. Null on the server, so the first render cannot
  // disagree with the client about the time.
  const [clock, setClock] = useState<{ hour: number; real: number } | null>(null);
  useEffect(() => {
    const flags = debugFlags(window.location.search);
    const update = () => {
      const real = Date.now();
      setClock({ hour: Math.floor(pinnedNow(flags.time, new Date(real)).getTime() / 3_600_000), real });
    };
    const start = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 15_000);
    return () => { window.clearTimeout(start); window.clearInterval(timer); };
  }, []);

  const hour = clock?.hour ?? null;
  const ribbon = useMemo(() => hour === null ? null : forecastView(forecast.hours, new Date(hour * 3_600_000))?.ribbon ?? null, [forecast.hours, hour]);
  const days = useMemo(() => {
    if (!week || hour === null) return null;
    const entry = DAILY_SOURCES.find(candidate => candidate.name === week.source);
    return entry?.parse(week.payload, new Date(hour * 3_600_000)) ?? null;
  }, [week, hour]);
  const source = SOURCES.find(entry => entry.name === forecast.source) ?? null;

  // The drawing loop reads the latest of all this through a ref, so data
  // arriving never restarts it, and the level never starts again.
  const latest = useRef<OnScreen>({ ribbon: null, days: null, transit: null, reducedMotion: false });
  useEffect(() => {
    latest.current = { ribbon, days, transit: departures.data, reducedMotion };
  });

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const flags = debugFlags(window.location.search);
    const hold = levelHold(window.location.search);
    const frame = createFrame(LEVEL_WIDTH, LEVEL_HEIGHT);
    const image = context.createImageData(LEVEL_WIDTH, LEVEL_HEIGHT);
    // A held level is the same level every time, so a screenshot can be compared.
    const level = createLevel(hold === null ? Date.now() : 7);
    level.wish = levelWish(window.location.search);
    const started = performance.now();
    let facts: LevelFacts = NO_FACTS, factsAt = -Infinity, factsOf: OnScreen | null = null;
    let last = started, owed = 0, held = false, request = 0, painted = 0;
    const paint = (at: number) => {
      drawLevel(frame, level, facts, { clock: copenhagenClock(at), date: headerDate(at), light: flags.sky ?? lightAt(at) });
      image.data.set(frame.data);
      context.putImageData(image, 0, 0);
    };

    const tick = (stamp: number) => {
      request = window.requestAnimationFrame(tick);
      const elapsed = (stamp - last) / 1000;
      last = stamp;
      // A hidden page draws nothing: there is nobody to see it.
      if (document.hidden) return;
      const real = Date.now();
      const at = pinnedNow(flags.time, new Date(real)).getTime();
      const state = latest.current;
      // Again when the data changes, and otherwise as the minutes pass.
      if (state !== factsOf || real - factsAt >= FACTS_MS) {
        facts = levelFacts({ transit: shiftTransit(state.transit, at - real), ribbon: state.ribbon, days: state.days, now: at });
        factsAt = real;
        factsOf = state;
      }
      if (level.time === 0 && !(state.transit && state.ribbon) && stamp - started < START_WAIT_MS) {
        paint(at);
        return;
      }
      let steps = 0;
      if (hold !== null) {
        if (held) return;
        steps = Math.round(hold / STEP_SECONDS);
        held = true;
      } else if (state.reducedMotion) {
        // Asked to hold still, the level is a slide show of itself: a still,
        // and a few seconds later the still from a few seconds on.
        // Between two stills the same one is painted again once a second: the
        // clock in it moves on.
        owed += elapsed;
        if (owed >= REDUCED_STEP_SECONDS || level.time === 0) {
          owed = 0;
          steps = Math.round(REDUCED_STEP_SECONDS / STEP_SECONDS);
        } else if (stamp - painted < 1000) return;
      } else {
        owed += elapsed;
        steps = Math.min(MOST_STEPS, Math.floor(owed / STEP_SECONDS));
        if (!steps) return;
        owed = Math.min(owed - steps * STEP_SECONDS, STEP_SECONDS);
      }
      for (let step = 0; step < steps; step++) stepLevel(level, STEP_SECONDS, facts);
      painted = stamp;
      paint(at);
    };
    request = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(request);
  }, []);

  const summary = useMemo(() => {
    if (!clock) return 'Today is a level';
    return footerText(levelFacts({ transit: departures.data, ribbon, days, now: clock.real }));
  }, [clock, departures.data, ribbon, days]);

  return <main className="tv">
    <canvas ref={canvas} className="tv-screen" width={LEVEL_WIDTH} height={LEVEL_HEIGHT} role="img" aria-label={summary} />
    {/* The provider's credit and terms, linked as its licence asks. It is kept
        in the page rather than drawn: the screen is for the level. */}
    {source && <a className="tv-credit" href={source.attribution.href} target="_blank" rel="noreferrer" tabIndex={-1}>{source.attribution.credit}</a>}
  </main>;
}
