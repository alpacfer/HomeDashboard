'use client';

import { useEffect, useState } from 'react';
import { reviveWeatherHours, type WeatherHour } from '@/lib/weather';
import { SOURCES, type SourceName } from '@/lib/forecast-sources';
import { debugFlags, pinnedNow } from '@/lib/debug-flags';
import { demoWeatherHours } from '@/lib/weather-demo';
import { validStoredForecast, type StoredForecast } from '@/lib/stored-shapes';
import { readStored, writeStored } from './device-storage';
import { useProviderChain } from './use-provider-chain';

// The hourly forecast both layouts draw: fetched, kept and restored here, so
// the poster and the classic card are two views of one loop rather than two
// loops spending one quota. Moved out of components/weather-panel.tsx intact.

const REFRESH_MS = 15 * 60 * 1000;
// Back off on failure, keep the last good run on screen, and never spin: the
// display is unattended for weeks and must survive an outage of any length
// without help.
const RETRY_BASE_MS = 20_000;
const RETRY_MAX_MS = 5 * 60 * 1000;
// DMI is asked first every refresh, but not once a minute during a multi-day
// outage: after it fails, the fallback leads for an hour before DMI is tried
// again. That keeps DMI the first opinion without spending a request on a
// provider that just refused one.
const SOURCE_PENALTY_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;

// Older than this, the forecast is drawn muted: it is still the best answer
// there is, but the viewer should know it is not current.
export const STALE_MS = 45 * 60 * 1000;

// The last good forecast, so a reload shows it at once and its age decides the
// styling rather than the reload pretending nothing is known.
const STORAGE_KEY = 'home-dashboard:forecast-hours:v1';

export type HourlyForecast = { hours: WeatherHour[] | null; source: SourceName | null; updatedAt: number | null; failed: boolean };

export function useHourlyForecast(): HourlyForecast {
  const [hours, setHours] = useState<WeatherHour[] | null>(null);
  const [source, setSource] = useState<SourceName | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Debug: every mode but `live` makes no request at all. `off` and `demo`
    // draw a placeholder forecast so a capture of something else still shows
    // the card in context; `none` leaves it genuinely empty, which is the
    // state a real outage produces. The placeholder is never a fallback: a
    // provider that fails on the wall shows the dot and the last good answer.
    // The source stays null, so nothing credits a provider for invented data,
    // unless `?source=` names one on purpose to photograph its mark.
    const flags = debugFlags(window.location.search);
    const mode = flags.weather;
    if (mode === 'none') return;
    // Off the effect body in both branches, because setting state
    // synchronously in an effect cascades a render.
    if (mode !== 'live') {
      // Built from the pinned clock, not the wall clock: the window has to
      // line up with the digits under `?time=` rather than draw a different
      // hour of the day beside them, and the age that decides whether the
      // forecast is drawn muted is measured against that same clock.
      const placeholder = window.setTimeout(() => {
        const at = pinnedNow(flags.time, new Date());
        setHours(demoWeatherHours(at));
        setUpdatedAt(at.getTime());
        setSource(flags.source);
      }, 0);
      return () => window.clearTimeout(placeholder);
    }
    const restore = window.setTimeout(() => {
      const saved = readStored(STORAGE_KEY, validStoredForecast);
      if (!saved) return;
      setHours(reviveWeatherHours(saved.hours));
      setSource(saved.source);
      setUpdatedAt(saved.updatedAt);
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  // Each provider is tried in preference order until one answers with a
  // forecast that parses; the loop itself is shared with the week.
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
      setHours(answer);
      setSource(entry.name);
      setUpdatedAt(updated);
      setFailed(false);
      writeStored(STORAGE_KEY, { hours: answer, source: entry.name, updatedAt: updated } satisfies StoredForecast);
    },
    onFailure: () => setFailed(true),
  });

  return { hours, source, updatedAt, failed };
}
