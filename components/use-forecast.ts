'use client';

import { useEffect, useState } from 'react';
import { reviveWeatherHours, type WeatherHour } from '@/lib/data/weather';
import { SOURCES, type SourceName } from '@/lib/data/forecast-sources';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { demoWeatherHours } from '@/lib/data/weather-demo';
import { validStoredForecast, type StoredForecast } from '@/lib/data/stored-shapes';
import { readStored, writeStored } from './device-storage';
import { useProviderChain } from './use-provider-chain';

// The hourly forecast behind the studio monitor, the weather wall and what
// Ramona says about the sky. The fetch loop is components/use-provider-chain.ts;
// this hook adds what the forecast keeps between reloads and the debug modes.

const REFRESH_MS = 15 * 60 * 1000;
// Back off on failure, keep the last good run on screen, and never spin: the
// display is unattended for weeks and must survive an outage of any length
// without help.
const RETRY_BASE_MS = 20_000;
const RETRY_MAX_MS = 5 * 60 * 1000;
// DMI is asked first every refresh, but not once a minute during a multi-day
// outage: after it fails, the fallback leads for an hour before DMI is tried
// again.
const SOURCE_PENALTY_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;

// The last good forecast, so a reload shows it at once and its age decides how
// it is presented rather than the reload pretending nothing is known.
const STORAGE_KEY = 'home-dashboard:forecast-hours:v1';

export type Forecast = { hours: WeatherHour[] | null; source: SourceName | null; updatedAt: number | null; failed: boolean };

export function useForecast(): Forecast {
  const [forecast, setForecast] = useState<Forecast>({ hours: null, source: null, updatedAt: null, failed: false });

  useEffect(() => {
    // Every mode but `live` makes no request at all. `off`, `demo` and `dry`
    // draw a placeholder forecast so a capture of something else still shows
    // the weather in context; `none` leaves it genuinely empty, which is the
    // state a real outage produces. The placeholder is never a fallback: a
    // provider that fails on the wall leaves the last good answer up. The
    // source stays null so nothing credits a provider for invented data,
    // unless `?source=` names one on purpose.
    const flags = debugFlags(window.location.search);
    const mode = flags.weather;
    if (mode === 'none') return;
    // Off the effect body in both branches, because setting state
    // synchronously in an effect cascades a render.
    if (mode !== 'live') {
      const placeholder = window.setTimeout(() => {
        const at = pinnedNow(flags.time, new Date());
        const hours = demoWeatherHours(at, flags.condition);
        setForecast({
          hours: mode === 'dry' ? hours.map(hour => ({ ...hour, rain: 0, snow: 0, precipitation: 0 })) : hours,
          source: flags.source,
          updatedAt: at.getTime(),
          failed: false,
        });
      }, 0);
      return () => window.clearTimeout(placeholder);
    }
    const restore = window.setTimeout(() => {
      const saved = readStored(STORAGE_KEY, validStoredForecast);
      if (saved) setForecast({ hours: reviveWeatherHours(saved.hours), source: saved.source, updatedAt: saved.updatedAt, failed: false });
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  useProviderChain({
    tag: '[weather]',
    sources: SOURCES,
    refreshMs: REFRESH_MS,
    timeoutMs: REQUEST_TIMEOUT_MS,
    retryBaseMs: RETRY_BASE_MS,
    retryMaxMs: RETRY_MAX_MS,
    penaltyMs: SOURCE_PENALTY_MS,
    retryKeys: ['Enter', 'r', 'R'],
    parse: (body, entry) => {
      const parsed = entry.parse(body);
      return parsed?.length ? parsed : null;
    },
    onAnswer: (answer, entry) => {
      const updated = Date.now();
      setForecast({ hours: answer, source: entry.name, updatedAt: updated, failed: false });
      writeStored(STORAGE_KEY, { hours: answer, source: entry.name, updatedAt: updated } satisfies StoredForecast);
    },
    onFailure: () => setForecast(current => ({ ...current, failed: true })),
  });

  return forecast;
}
