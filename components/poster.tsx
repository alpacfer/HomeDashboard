'use client';

// The display as one poster: a sun that runs off the corner with the clock on
// it, the buses as lines on a transit map, and the weather along the bottom.
// One SVG in a fixed 1280 x 720 viewBox, which is the Fire TV's only
// resolution, so every position is a number and nothing reflows.
//
// The data comes from the same hooks the classic layout uses. What to draw is
// worked out once a minute, not on every tick of the clock: nothing on the
// poster shows seconds, and on the stick a whole-tree render every second is
// the cost worth not paying.

import { useMemo } from 'react';
import { describeHour, isDaylight } from '@/lib/weather';
import { SOURCES } from '@/lib/forecast-sources';
import { buildRibbon, rainHeadline } from '@/lib/forecast-summary';
import { BOARD_EXPIRED_MS, boardFreshness, boardKey, serviceHeadway, type TransitData } from '@/lib/transit';
import { routeStops, rhythm } from '@/lib/poster-transit';
import { heroSpec, lollipops, posterDate, stations, tagLines } from '@/lib/poster-weather';
import { copenhagenClock } from '@/lib/copenhagen';
import { STALE_MS, useHourlyForecast } from './use-hourly-forecast';
import { useWeekForecast } from './use-week-forecast';
import { useDepartures } from './use-departures';
import { Hero, Hours, Week } from './poster-weather';
import { RouteLines, TrainLine, type Route } from './poster-transit';

const ROUTES: { id: string; tone: string; rows: [number, number]; directions: [{ key: string; destination: string }, { key: string; destination: string }] }[] = [
  { id: '150S', tone: 'line-150s', rows: [80, 186], directions: [{ key: 'south', destination: 'Nørreport' }, { key: 'north', destination: 'Kokkedal' }] },
  { id: '184', tone: 'line-184', rows: [296, 402], directions: [{ key: 'south', destination: 'Nørreport' }, { key: 'north', destination: 'Lyngby' }] },
];
const TRAIN_Y = 520;

function transitView(data: TransitData | null, failed: boolean, at: number) {
  const expired = !data || at - data.generatedAt > BOARD_EXPIRED_MS;
  const board = (line: string, direction: string) => expired ? undefined : data?.boards[boardKey(line, direction)];
  const routes: Route[] = ROUTES.map(route => ({
    ...route,
    directions: route.directions.map(direction => {
      // Upper case here, once, so the words measured for the countdown's
      // clearance are the words drawn.
      const destination = direction.destination.toUpperCase() + ' →';
      return { key: direction.key, destination, ...routeStops(board(route.id, direction.key), at, destination) };
    }) as Route['directions'],
  }));
  return {
    routes,
    beats: rhythm(board('A', 'north'), at),
    headway: expired ? null : serviceHeadway(data, 'A', 'north', at),
    freshness: boardFreshness(data, at, failed),
  };
}

// `now` is the clock the poster shows, which `?time=` can pin for a capture.
// `wall` is the real one. Departures are always read against the real clock:
// the boards are real times, and judging them by a pinned hour would empty
// every line or keep long-gone buses on it.
export default function Poster({ now, wall }: { now: Date | null; wall: Date | null }) {
  const forecast = useHourlyForecast();
  const week = useWeekForecast(now);
  const { data, failed } = useDepartures();

  // Everything below changes at most once a minute.
  const minute = now ? Math.floor(now.getTime() / 60_000) * 60_000 : null;
  const night = minute !== null && !isDaylight(minute);

  const weather = useMemo(() => {
    if (minute === null || !forecast.hours) return null;
    const hourStart = new Date(Math.floor(minute / 3_600_000) * 3_600_000);
    const ribbon = buildRibbon(forecast.hours, hourStart);
    if (!ribbon.length) return null;
    const current = forecast.hours.find(hour => hour.timestamp === ribbon[0].timestamp) ?? null;
    return { ribbon, current, condition: current ? describeHour(current) : null, headline: rainHeadline(ribbon, hourStart) };
  }, [forecast.hours, minute]);

  const age = minute !== null && forecast.updatedAt ? minute - forecast.updatedAt : null;
  const offline = forecast.failed || age === null || age > STALE_MS;
  const spec = heroSpec(weather?.condition?.kind ?? null, night);
  const temperature = weather?.current ? Math.round(weather.current.temperature) + '°' : '—°';
  const tag = weather?.headline ? tagLines(weather.headline.text) : tagLines(minute === null ? '' : 'Forecast unavailable');
  const hours = useMemo(() => weather ? stations(weather.ribbon) : [], [weather]);
  const days = useMemo(() => week ? lollipops(week) : [], [week]);
  const wallMinute = wall ? Math.floor(wall.getTime() / 60_000) * 60_000 : null;
  const transit = useMemo(() => wallMinute === null ? null : transitView(data, failed, wallMinute), [data, failed, wallMinute]);
  // The credit names the provider that actually answered. DMI's licence
  // requires it, and the link carries the full attribution.
  const credit = forecast.source ? (SOURCES.find(entry => entry.name === forecast.source) ?? SOURCES[0]).attribution : null;

  return <svg className={'poster ' + (night ? 'is-night' : 'is-day')} viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet"
    role="img" aria-label={minute === null ? 'Loading' : 'It is ' + copenhagenClock(minute) + '. ' + (weather?.condition ? temperature.replace('°', ' degrees') + ', ' + weather.condition.label + '. ' : '') + (weather?.headline?.text ?? '')}>
    <rect className="paper" x={0} y={0} width={1280} height={720} />
    <Hero spec={spec} time={minute === null ? '' : copenhagenClock(minute)} date={minute === null ? '' : posterDate(minute)}
      temperature={temperature} tag={tag} offline={!!weather && offline} />
    {transit && transit.routes.map(route => <RouteLines key={route.id} route={route} />)}
    {transit && <TrainLine beats={transit.beats} headway={transit.headway} y={TRAIN_Y} />}
    <Hours hours={hours} />
    <Week days={days} />
    <g className="corner">
      {transit?.freshness.severity && <text className={'freshness sev-' + transit.freshness.severity} x={credit ? 1196 : 1250} y={24}
        aria-label={transit.freshness.spoken}>{transit.freshness.label.toUpperCase()}</text>}
      {credit && <a href={credit.href} target="_blank" rel="noreferrer" tabIndex={-1} aria-label={credit.credit}>
        <text className="credit" x={1250} y={24}>{credit.mark}</text>
      </a>}
    </g>
  </svg>;
}
