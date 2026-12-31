'use client';

import { useEffect, useRef } from 'react';
import { debugFlags } from '@/lib/shared/debug-flags';
import { SOURCES } from '@/lib/data/forecast-sources';
import { drawStreet } from './street-drawn';
import { chipThere } from './street-gpu';
import type { Latest } from './street-inputs';
import { playStreet } from './street-played';
import { useDepartures } from './use-departures';
import { useForecast } from './use-forecast';
import { useReducedMotion } from './use-reduced-motion';

// After the chip has been lost so often, each time this soon after the last, the processor draws the
// street. As long after that the chip is tried again: nobody loads this page anew for weeks.
const TRIES = 4, SOON = 10 * 60_000;

export default function StreetDashboard() {
  // The two canvases, which ./street-screen puts there.
  const holderRef = useRef<HTMLDivElement>(null);
  const { hours, source } = useForecast();
  const { data } = useDepartures();
  const reduced = useReducedMotion();
  const credit = SOURCES.find((entry) => entry.name === source)?.attribution;
  const latest = useRef<Latest>({ hours, data, reduced });
  useEffect(() => {
    latest.current = { hours, data, reduced };
  }, [hours, data, reduced]);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const flags = debugFlags(window.location.search), still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    // Whoever would rather that nothing moves gets a still picture now and then, and that is no work for
    // a graphics chip. Asked here, because `reduced` is not known yet when the page has only just loaded.
    let lost = 0, at = -Infinity, had = false, timer = 0, close: () => void;
    const there = () => chipThere(flags.gpu === 'on');
    const open = () => {
      const calm = !!still?.matches, wanted = !calm && flags.gpu !== 'off', chip = wanted && lost < TRIES && there();
      had ||= chip;
      close = chip ? playStreet(holder, latest, flags, fail) : drawStreet(holder, latest, flags, calm);
      if (wanted && had && !chip) retry();
    };
    const again = () => {
      window.clearTimeout(timer);
      close();
      open();
    };
    const retry = () => {
      timer = window.setTimeout(() => {
        lost = 0;
        if (there()) again();
        else retry();
      }, SOON);
    };
    // Browsers take the chip away when a device wakes up or runs out of memory, and give it back.
    const fail = () => {
      const now = performance.now();
      lost = now - at < SOON ? lost + 1 : 1;
      at = now;
      again();
    };
    open();
    still?.addEventListener('change', again);
    return () => {
      still?.removeEventListener('change', again);
      window.clearTimeout(timer);
      close();
    };
  }, []);

  return (
    <main className="tv">
      <div ref={holderRef} />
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
