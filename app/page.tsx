'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Poster from '@/components/poster';
import KeepAwake from '@/components/keep-awake';
import { onRefreshTriggers } from '@/components/refresh-triggers';
import { debugFlags, pinnedNow, type Design } from '@/lib/debug-flags';

// Fetched only when `?design=classic` asks for it, so the poster on the wall
// never downloads the painted card, the Tenant or Leaflet's loader.
const ClassicDashboard = dynamic(() => import('@/components/classic-dashboard'), { ssr: false });

export default function Home() {
  const [now, setNow] = useState<Date | null>(null);
  const [wall, setWall] = useState<Date | null>(null);
  const [design, setDesign] = useState<Design>('poster');

  useEffect(() => {
    // Debug: `?time=HH:MM` pins the clock to a Copenhagen time, and
    // `?design=classic` draws the old layout. See lib/debug-flags.ts.
    const flags = debugFlags(window.location.search);
    const pinned = flags.time;
    const tick = () => {
      const real = new Date();
      setWall(real);
      setNow(pinnedNow(pinned, real));
    };
    // Off the effect body, because setting state synchronously in an effect
    // cascades a render; and after the first paint, so the server's poster and
    // the browser's agree until the flag is read.
    const start = window.setTimeout(() => { setDesign(flags.design); tick(); }, 0);
    const clock = window.setInterval(tick, 1000);
    // A tab that was hidden or offline has a clock that may have stopped
    // ticking; catch it up the moment either comes back.
    const off = onRefreshTriggers(tick);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(clock);
      off();
    };
  }, []);

  if (design === 'classic') return <ClassicDashboard now={now} />;
  return <main className="poster-page">
    <KeepAwake />
    <Poster now={now} wall={wall} />
  </main>;
}
