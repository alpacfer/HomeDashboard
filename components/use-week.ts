'use client';

import { useEffect, useState } from 'react';
import { DAILY_SOURCES } from '@/lib/data/daily-forecast';
import { debugFlags, pinnedNow } from '@/lib/shared/debug-flags';
import { demoDailyPayload } from '@/lib/data/weather-demo';
import { restorableWeek, validStoredWeek, type StoredWeek } from '@/lib/data/stored-shapes';
import { readStored, writeStored } from './device-storage';
import { useProviderChain } from './use-provider-chain';

// The seven days on the week wall. Deliberately a separate forecast from the
// hours: the Harmonie run behind them reaches only about two and a half days.

// Daily aggregates change with each model run, a few times a day. Hourly is
// already generous; anything faster spends Open-Meteo's quota on identical
// answers.
const REFRESH_MS = 60 * 60 * 1000;
const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;

// The raw body is kept, not the parsed week: "today" is dropped at parse time
// and moves at Copenhagen midnight, so the same body is re-read against the
// clock. Stored with the name of the provider that answered, because only that
// provider's parser can read it, and when, because a week from before an
// outage is not restored (lib/data/stored-shapes.ts).
const STORAGE_KEY = 'home-dashboard:forecast-week:v2';

export function useWeek(): StoredWeek | null {
  const [week, setWeek] = useState<StoredWeek | null>(null);

  useEffect(() => {
    // As components/use-forecast.ts: every debug mode but `none` fills the
    // week from a placeholder body, Open-Meteo-shaped so its own parser reads it.
    const flags = debugFlags(window.location.search);
    const mode = flags.weather;
    if (mode === 'none') return;
    if (mode !== 'live') {
      const placeholder = window.setTimeout(() => {
        const at = pinnedNow(flags.time, new Date());
        setWeek({ source: 'Open-Meteo', payload: demoDailyPayload(at), updatedAt: at.getTime() });
      }, 0);
      return () => window.clearTimeout(placeholder);
    }
    const restore = window.setTimeout(() => {
      const saved = restorableWeek(readStored(STORAGE_KEY, validStoredWeek), Date.now());
      if (saved) setWeek(saved);
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  // Every provider is asked every hour; none is penalised, since an hourly
  // refresh costs little and the week has fewer providers to fall back on.
  useProviderChain({
    tag: '[week]',
    sources: DAILY_SOURCES,
    refreshMs: REFRESH_MS,
    timeoutMs: REQUEST_TIMEOUT_MS,
    retryBaseMs: RETRY_BASE_MS,
    retryMaxMs: RETRY_MAX_MS,
    // Validation happens where "today" is known; an unusable body is a failed
    // attempt, and the last good week stays on screen.
    parse: (body, entry) => (entry.parse(body, new Date()) ? body : null),
    onAnswer: (payload, entry) => {
      const stored: StoredWeek = { source: entry.name, payload, updatedAt: Date.now() };
      setWeek(stored);
      writeStored(STORAGE_KEY, stored);
    },
  });

  return week;
}
