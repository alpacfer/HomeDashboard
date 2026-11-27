'use client';

// The layout the poster replaced: the painted clock card with its Tenant, the
// weather card and week strip, and the rotating transport, fact and map panel.
// Kept whole behind `?design=classic` while the poster proves itself on the
// wall, and loaded only when asked for, so the poster does not ship it.

import { useState } from 'react';
import RotatingPanel from './rotating-panel';
import WeatherPanel from './weather-panel';
import WeekStrip from './week-strip';
import Clock from './clock';
import KeepAwake from './keep-awake';
import type { Conditions } from '@/lib/clock-conditions';
import { debugFlags } from '@/lib/debug-flags';
import type { Rotation } from '@/lib/panel-rotation';
import type { WorldSpotId } from '@/lib/clock-tenant';
import { useSceneSky } from './use-scene-sky';

export default function ClassicDashboard({ now }: { now: Date | null }) {
  // The current hour's temperature and wetness, reported by the weather panel
  // so the clock's Tenant can react to the sky without a second fetch.
  const [conditions, setConditions] = useState<Conditions | null>(null);
  const [activeScene, setActiveScene] = useState<Rotation['phase']>('transport');
  const mapSky = useSceneSky(now, null, null);
  const [petPreview] = useState<WorldSpotId | null>(() => typeof window === 'undefined' ? null : debugFlags(window.location.search).pet);
  const [petTravel] = useState<WorldSpotId | null>(() => typeof window === 'undefined' ? null : debugFlags(window.location.search).petTravel);

  return (
    <main className="dashboard">
      <KeepAwake />
      <aside className="display-shell" aria-label="Clock and weather">
        <Clock now={now} conditions={conditions} activeScene={activeScene} petPreview={petPreview} petTravel={petTravel} />
        <WeatherPanel now={now} onConditions={setConditions} />
        <WeekStrip now={now} />
      </aside>
      <RotatingPanel now={now} onSceneChange={setActiveScene} mapLight={mapSky?.light ?? null} />
    </main>
  );
}
