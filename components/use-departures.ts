'use client';

import { useEffect, useState } from 'react';
import { validTransitData, type TransitData } from '@/lib/data/transit';
import { debugFlags } from '@/lib/shared/debug-flags';
import { onRefreshTriggers } from './refresh-triggers';

// The departures behind the bus ticker and LEAVE NOW. The browser only ever
// asks /api/departures, which holds the credential and chooses the provider
// (docs/TRANSPORT.md).

// A request that never settles would leave `pending` set for good and end all
// refreshing on a display nobody reloads, so every request has its own
// deadline and its own controller.
const REQUEST_TIMEOUT_MS = 12_000;
// Also what keeps the Render instance awake while the TV is showing it
// (docs/DEPLOYMENT.md).
const REFRESH_MS = 120_000;

export type Departures = { data: TransitData | null; failed: boolean };

export function useDepartures(): Departures {
  const [departures, setDepartures] = useState<Departures>({ data: null, failed: false });
  useEffect(() => {
    let active = true;
    let pending = false;
    let inFlight: AbortController | null = null;
    // Debug: `?transit=demo|stale|expired|down` asks the route for a synthetic
    // board instead of a provider, dated or refused. See lib/shared/debug-flags.ts.
    const transit = debugFlags(window.location.search).transit;
    const endpointQuery = transit === 'live' ? '' : '?demo=' + transit;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      const controller = new AbortController();
      inFlight = controller;
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch('/api/departures' + endpointQuery, { cache: 'no-store', signal: controller.signal });
        // The status first: a Render 502 page is HTML, and reading it as JSON
        // would report a parse error where the real reason is the status.
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const value: unknown = await response.json();
        if (!validTransitData(value)) throw new Error('unusable payload');
        if (value.status === 'unavailable') throw new Error('every provider failed');
        if (active) setDepartures({ data: value, failed: false });
      } catch (error) {
        if (!active) return;
        // The one line that explains a ticker of dashes when the display is
        // inspected over remote debugging, as the weather's does.
        console.warn('[transit] refresh failed: ' + (controller.signal.aborted ? 'timeout' : error instanceof Error ? error.message : 'network error'));
        setDepartures(current => ({ ...current, failed: true }));
      } finally {
        window.clearTimeout(timeout);
        if (inFlight === controller) inFlight = null;
        pending = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    const off = onRefreshTriggers(() => void refresh(), { keys: ['Enter'] });
    return () => {
      active = false;
      inFlight?.abort();
      window.clearInterval(timer);
      off();
    };
  }, []);
  return departures;
}
