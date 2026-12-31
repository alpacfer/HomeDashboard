// Debug flags read from the page URL. Everything here is for checking a
// change, and every flag defaults to normal behaviour, so a mistyped URL can
// never leave the wall display in a debug state.
//
//   ?weather=off   No weather or week request is made. Home TV is filled from
//                  lib/data/weather-demo.ts instead, so a capture of something else
//                  still shows the forecast in context. Nothing spends provider
//                  quota: Open-Meteo's is counted per address and shared with
//                  the display (lib/data/open-meteo-quota.ts). Use it for any
//                  screenshot that is not about the weather.
//   ?weather=demo  The same placeholder. Kept as its own word so a capture
//                  that is about the weather says so in its URL.
//   ?condition=   Pin the current hour of a demo to a weather condition.
//   ?weather=dry   The placeholder with every drop of rain taken out: the sun
//                  on the weather map instead of the rain cloud, and the dry
//                  headline. A live forecast will not produce it to order.
//   ?weather=none  No request and no placeholder: the genuinely unavailable
//                  state, the snow on the studio monitor. That is a state the
//                  display has to get right when every provider is down, so it
//                  stays reachable.
//   ?transit=demo  The departures are drawn from a synthetic answer that
//                  contains a cancellation, a long delay, an early departure, a
//                  platform change and two service messages. No provider is
//                  asked. A live feed almost never shows a disruption on
//                  demand, so this is the only way to see Ramona announce one.
//                  The data is built in the route handler and never ships to
//                  the browser (lib/data/transit-demo.ts).
//   ?transit=stale     The same synthetic board, dated four minutes ago: still
//                  inside the five-minute expiry, so the times still show.
//   ?transit=expired   Dated seven minutes ago: past the expiry, so the ticker
//                  shows dashes rather than times that may be wrong.
//   ?transit=down  The route answers 503 and the browser takes its real
//                  failure path, so the ticker says the bus times are off the
//                  air. Waiting for the network to fail on cue is not a method.
//   ?time=HH:MM    The page's clock reads this Copenhagen time instead of the
//                  real one; seconds still tick, so the minute still rolls.
//                  Everything that reads the clock follows: the light in the
//                  window, the greeting, the forecast's window and the bus
//                  countdowns.
//   ?source=<id>   Credits this provider in the page's licence link while the
//                  weather is a placeholder, so each credit can be checked
//                  without asking anyone for a forecast. One of google, dmi,
//                  open-meteo, met. Ignored when the weather is live: the mark
//                  there names whoever actually answered, and inventing that is
//                  the one thing a credit must never do.
//   ?scene=<name> Pins Home TV to studio, weather, week or leave and stops
//                  the running order. LEAVE NOW is otherwise only on air for
//                  the few minutes before a watched bus, so this is the only
//                  way to look at it on purpose. Unknown names are ignored.
//   ?sky=<light>   The studio window shows night, dawn, day or dusk instead of
//                  the light the sun's real elevation gives.
//   ?quality=full  The street only: holds it at 640 x 360 however slow the device
//                  is, and `half` holds it at 320 x 180. Without the flag it
//                  starts at the first and falls back to the second by itself.
//   ?gpu=off       The street only: the processor draws it, as it does where there is
//                  no graphics chip for WebGL 2. `on` insists on the chip, also on one
//                  that the browser only imitates, which is how a screenshot is taken.
//   ?shot=<name>   The street only: holds the camera to one way of filming, such as
//                  chase, dash, overhead or gull. The names are in
//                  lib/street/camera/rigs.ts. Where there is nobody to film like
//                  that, a still shot is on until there is.
//   ?perf=1        The street only: a panel over the picture with the frame
//                  rate, what a frame costs and what the browser is, for
//                  reading off the television itself.

import type { SourceName } from '@/lib/data/forecast-sources';
import { LIGHTS, type Light } from './light';

// Home TV's scenes, by the names ?scene= takes.
export const SCENES = ['studio', 'weather', 'week', 'leave'] as const;
export type Scene = (typeof SCENES)[number];

// The two sizes of the street, 640 x 360 and 320 x 180.
const QUALITIES = ['full', 'half'] as const;
export type Quality = (typeof QUALITIES)[number];

export type PinnedTime = { hour: number; minute: number };
export type Weather = 'live' | 'off' | 'demo' | 'dry' | 'none';
export type Transit = 'live' | 'demo' | 'stale' | 'expired' | 'down';
export type DebugFlags = {
  weather: Weather;
  condition: string | null;
  transit: Transit;
  time: PinnedTime | null;
  source: SourceName | null;
  scene: Scene | null;
  sky: Light | null;
  quality: Quality | null;
  gpu: 'on' | 'off' | null;
  shot: string | null;
  perf: boolean;
};

export function debugFlags(search: string): DebugFlags {
  const params = new URLSearchParams(search);
  const weather = params.get('weather');
  return {
    weather: weather === 'off' || weather === 'demo' || weather === 'dry' || weather === 'none' ? weather : 'live',
    condition: weather === 'demo' || weather === 'off' ? params.get('condition') : null,
    transit: parseTransit(params.get('transit')),
    time: parseTime(params.get('time')),
    source: parseSource(params.get('source')),
    scene: oneOf(SCENES, params.get('scene')),
    sky: oneOf(LIGHTS, params.get('sky')),
    quality: oneOf(QUALITIES, params.get('quality')),
    gpu: oneOf(['on', 'off'], params.get('gpu')),
    shot: /^[a-z]{1,20}$/.exec(params.get('shot') ?? '')?.[0] ?? null,
    perf: params.get('perf') === '1',
  };
}

const TRANSIT_STATES: readonly string[] = ['demo', 'stale', 'expired', 'down'];

function parseTransit(value: string | null): Transit {
  return TRANSIT_STATES.includes(value ?? '') ? value as Transit : 'live';
}

// URL ids rather than the provider names themselves, so the flag does not
// carry a space and a capital letter into a query string.
// A Map rather than an object literal: a plain lookup answers `?source=
// constructor` with something from Object.prototype, and this table decides
// what the display credits.
const SOURCE_IDS = new Map<string, SourceName>([
  ['google', 'Google'], ['dmi', 'DMI'], ['open-meteo', 'Open-Meteo'], ['met', 'MET Norway'],
]);

function parseSource(value: string | null): SourceName | null {
  return SOURCE_IDS.get(value ?? '') ?? null;
}

function oneOf<T extends string>(values: readonly T[], value: string | null): T | null {
  return values.find(candidate => candidate === value) ?? null;
}

function parseTime(value: string | null): PinnedTime | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

const wall = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

// `now` shifted by whole hours and minutes so that its Copenhagen wall clock
// reads the pinned time. Shifting rather than constructing keeps the seconds,
// so the clock ticks and rolls as it does live.
export function pinnedNow(time: PinnedTime | null, now: Date): Date {
  if (!time) return now;
  const parts = Object.fromEntries(wall.formatToParts(now).map(part => [part.type, part.value]));
  const shift = (time.hour - Number(parts.hour)) * 3_600_000 + (time.minute - Number(parts.minute)) * 60_000;
  return new Date(now.getTime() + shift);
}
