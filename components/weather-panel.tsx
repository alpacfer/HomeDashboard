'use client';

import { useEffect, useMemo } from 'react';
import { describeHour, isDaylight } from '@/lib/weather';
import { SOURCES } from '@/lib/forecast-sources';
import { buildRibbon, rainHeadline, temperatureTrack } from '@/lib/forecast-summary';
import type { Conditions } from '@/lib/clock-conditions';
import { STALE_MS, useHourlyForecast } from './use-hourly-forecast';
import WeatherWoodland from './weather-woodland';
import { useSceneSky } from './use-scene-sky';

import { copenhagenClock } from '@/lib/copenhagen';

export default function WeatherPanel({ now, onConditions }: { now: Date | null; onConditions?: (conditions: Conditions) => void }) {
  // Fetched, stored and restored in one place for both layouts.
  const { hours, source, updatedAt, failed } = useHourlyForecast();

  // The ribbon only moves on the hour, so it is rebuilt on the hour rather than
  // on every clock tick from the parent.
  const hourStamp = now ? Math.floor(now.getTime() / 3600000) : null;
  const view = useMemo(() => {
    if (!hours || hourStamp === null) return null;
    const at = new Date(hourStamp * 3600000);
    const ribbon = buildRibbon(hours, at);
    if (!ribbon.length) return null;
    return { ribbon, track: temperatureTrack(ribbon), headline: rainHeadline(ribbon, at), current: hours.find(hour => hour.timestamp === ribbon[0].timestamp) ?? null };
  }, [hours, hourStamp]);

  const current = view?.current ? describeHour(view.current) : null;
  const sky = useSceneSky(now, current?.kind ?? null, current?.band ?? null);

  // Report the current hour to the clock once per change, not once per tick.
  const reportedTemperature = view?.current?.temperature ?? null;
  const reportedWet = current?.wet ?? false;
  const reportedKind = current?.kind ?? null;
  const reportedBand = current?.band ?? null;
  useEffect(() => {
    onConditions?.({ temperature: reportedTemperature, wet: reportedWet, kind: reportedKind, band: reportedBand });
  }, [onConditions, reportedTemperature, reportedWet, reportedKind, reportedBand]);
  const daylight = view ? isDaylight(view.ribbon[0].timestamp + 1800000) : true;
  // Two separate facts. `stale` is about the data: older than STALE_MS, so the
  // card is drawn muted. `offline` is about the connection: the last refresh
  // failed, or there is nothing at all, so the dot appears. A refresh that
  // fails while the data is twenty minutes old shows the dot and nothing else;
  // the forecast on screen is still current and must not look broken.
  const age = now && updatedAt ? now.getTime() - updatedAt : null;
  const stale = age === null ? !hours : age > STALE_MS;
  const offline = failed || stale;
  const offlineDescription = offline
    ? (updatedAt ? 'Last updated at ' + copenhagenClock(updatedAt) + '. Press OK to retry.' : 'Forecast unavailable. Press OK to retry.')
    : '';
  const temperature = view?.current ? Math.round(view.current.temperature) : null;
  // The credit has to name the provider that actually answered, not the one we
  // asked first.
  const credit = (SOURCES.find(entry => entry.name === source) ?? SOURCES[0]).attribution;

  return <section className={'weather-band' + (stale ? ' stale' : '')} aria-label={'Weather. ' + offlineDescription}>
    <div className={'weather' + (current ? ' ct-hillside condition-' + current.kind : ' weather-empty') + (daylight ? '' : ' night') + (view?.headline?.wet ? ' raining-now' : '')}
      data-light={sky?.light} data-weather={sky?.weather} data-fall={sky?.fall}
      // Where each body is, as two fractions of one, plus what the moon looks
      // like: how much of it is lit, and how far its lit side is turned from
      // the right-hand edge it is drawn on. Not layout styles: the card has
      // none in it, and app/horizon.css owns every position on this painting.
      // These are the live half of a rule whose geometry was traced off the
      // artwork by npm run horizon, and they change once a minute.
      // `--moon-lit` is the only phase number written, because the stylesheet
      // derives both halves of the drawn shape from it — a bite out of the
      // crescent, a bulge on the gibbous — and one number cannot disagree with
      // itself the way two would.
      style={sky ? {
        '--sun-cross': sky.sun.cross.toFixed(4), '--sun-climb': sky.sun.climb.toFixed(4),
        '--moon-cross': sky.moon.cross.toFixed(4), '--moon-climb': sky.moon.climb.toFixed(4),
        '--moon-lit': sky.phase.illuminated.toFixed(4), '--moon-tilt': sky.phase.tilt.toFixed(1) + 'deg',
      } as React.CSSProperties : undefined}
      aria-label={current && temperature !== null ? temperature + ' degrees Celsius, ' + current.label : 'Weather unavailable'}>
      {current && <WeatherWoodland />}
      <span className="weather-landing" aria-hidden="true" />
      <p className="temperature" aria-hidden="true">{temperature ?? '—'}<span>°</span>{current && <small>{current.label}</small>}</p>
      <strong className="weather-headline" role={view ? undefined : 'status'}>{view?.headline?.text ?? (offline ? 'Forecast unavailable' : '···')}</strong>
      {offline && <span className="offline-dot" role="status" aria-label={offlineDescription} />}
    </div>

    {view && view.track ? <div className="rain-ribbon" role="group"
      aria-label={'Next ' + view.ribbon.length + ' hours. ' + (view.headline?.text ?? '') + '. Temperature between '
        + Math.round(view.track.low) + ' and ' + Math.round(view.track.high) + ' degrees. '
        + view.ribbon.filter(entry => entry.band !== 'dry')
          .map(entry => String(entry.hour).padStart(2, '0') + ':00 ' + entry.kind.replace('-', ' ') + ' ' + entry.millimetres.toFixed(1) + ' millimetres')
          .join(', ')}>
      {/* The linked monogram credits the provider that actually answered.
          Its accessible label carries the full attribution. */}
      <div className="ribbon-heading">
        <h2>Next {view.ribbon.length} hours</h2>
        {source && <a className="weather-credit" href={credit.href} target="_blank" rel="noreferrer" tabIndex={-1} aria-label={credit.credit}>{credit.mark}</a>}
        <span>{Math.round(view.track.high)}° / {Math.round(view.track.low)}°</span>
      </div>
      <div className="temperature-track" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={view.track.points} />
        </svg>
        <div className="track-marks" style={{ '--columns': view.ribbon.length } as React.CSSProperties}>
          {view.track.marks.map(mark => <span key={mark.timestamp}
            style={{ gridColumn: mark.index + 1, '--y': mark.y } as React.CSSProperties}>{mark.degrees}°</span>)}
        </div>
      </div>
      <div className="ribbon-bars" aria-hidden="true" style={{ '--columns': view.ribbon.length } as React.CSSProperties}>
        {view.ribbon.map(entry => <div key={entry.timestamp}
          className={'ribbon-bar band-' + entry.band + (entry.midnight ? ' day-break' : '') + (entry.kind === 'snow' || entry.kind === 'sleet' ? ' frozen' : '')}>
          <span style={{ height: (entry.height * 100).toFixed(1) + '%' }} />
        </div>)}
      </div>
      <div className="ribbon-ticks" aria-hidden="true" style={{ '--columns': view.ribbon.length } as React.CSSProperties}>
        {view.ribbon.map(entry => <span key={entry.timestamp} className={entry.midnight ? 'day-break' : undefined}>{entry.label}</span>)}
      </div>
    </div> : null}
  </section>;
}
