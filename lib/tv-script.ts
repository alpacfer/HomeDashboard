// What is on Home TV and what Ramona says: which scene is on air, the pages of
// her speech bubble, the bus ticker, when to cut to LEAVE NOW, and the light in
// the studio window. Pure and driven by the clock alone, so the same moment
// always draws the same frame and every rule here has a test. The drawing is
// lib/tv-scenes.ts; the data arrives from components/home-tv.tsx.

import { buildRibbon, rainHeadline, type RibbonHour } from './forecast-summary';
import { solarElevation, type ConditionKind, type WeatherHour } from './weather';
import type { ForecastDay } from './daily-forecast';
import { BOARD_EXPIRED_MS, LINES, boardKey, departureIncidents, nextCompactDeparture, type Departure, type TransitData } from './transit';
import { copenhagenClock, copenhagenHour } from './copenhagen';
import { FONT_TEXT, wrapText } from './pixel';

export const SCENES = ['studio', 'weather', 'week', 'leave'] as const;
export type Scene = (typeof SCENES)[number];
export const LIGHTS = ['night', 'dawn', 'day', 'dusk'] as const;
export type Light = (typeof LIGHTS)[number];

// ---------- the forecast, as the scenes need it ----------

// A forecast older than this is still the best answer there is, but the studio
// monitor says it is old rather than presenting it as current.
export const WEATHER_STALE_MS = 45 * 60_000;

export type ForecastView = {
  ribbon: RibbonHour[];
  headline: string;
  wet: boolean;
  temperature: number;
  kind: ConditionKind;
  high: number;
  low: number;
};

// Built once an hour by the component, not every frame: the window only moves
// on the hour. Null rather than a short window, as lib/forecast-summary.ts does.
export function forecastView(hours: WeatherHour[] | null, now: Date): ForecastView | null {
  if (!hours?.length) return null;
  const at = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
  const ribbon = buildRibbon(hours, at);
  if (!ribbon.length) return null;
  const headline = rainHeadline(ribbon, at);
  const temperatures = ribbon.map(entry => entry.temperature);
  return {
    ribbon,
    headline: headline?.text ?? '',
    wet: headline?.wet ?? false,
    temperature: ribbon[0].temperature,
    kind: ribbon[0].kind,
    high: Math.max(...temperatures),
    low: Math.min(...temperatures),
  };
}

// Six cells across the eighteen hours, three hours apart, for the weather wall.
export function hourCells(ribbon: RibbonHour[]): RibbonHour[] {
  return ribbon.filter((_, index) => index % 3 === 0).slice(0, 6);
}

const DESCRIBED: Record<ConditionKind, string> = {
  clear: 'clear', partly: 'partly cloudy', cloudy: 'cloudy', overcast: 'grey', fog: 'foggy', drizzle: 'drizzly',
  rain: 'raining', 'heavy-rain': 'pouring', sleet: 'sleeting', snow: 'snowing',
};

export const degrees = (value: number) => Math.round(value) + '°';

// ---------- the sky in the window ----------

// Civil twilight either side of the horizon is dawn or dusk, by the half of
// the day it falls in. Computed, like lib/weather.ts's isDaylight, rather than
// asked of a provider.
export function lightAt(timestamp: number): Light {
  const elevation = solarElevation(timestamp);
  if (elevation > 6) return 'day';
  if (elevation < -6) return 'night';
  return copenhagenHour(timestamp) < 12 ? 'dawn' : 'dusk';
}

// ---------- departures ----------

export type TickerItem = { line: string; destination: string; minutes: number | null; expected: number | null };

export const countdown = (departure: Departure, now: number) => Math.max(0, Math.ceil((departure.expected - now) / 60_000));

// The next departure on every board, in the order lib/transit.ts lists them.
// nextCompactDeparture already refuses a board older than the expiry and skips
// cancelled services, so a stale feed shows dashes rather than old times.
export function tickerItems(data: TransitData | null, now: number): TickerItem[] {
  return LINES.flatMap(line => line.directions.map(direction => {
    const departure = nextCompactDeparture(data, boardKey(line.id, direction.key), now);
    return {
      line: line.id,
      destination: direction.destination,
      minutes: departure ? countdown(departure, now) : null,
      expected: departure?.expected ?? null,
    };
  }));
}

// A board moved in time by `ms`. With the clock pinned (`?time=`), a board
// from the real now would be hours old or hours ahead of the clock on screen;
// moving it by the same offset keeps every countdown as it really is.
export function shiftTransit(data: TransitData | null, ms: number): TransitData | null {
  if (!data || !ms) return data;
  const boards: Record<string, Departure[]> = {};
  for (const [key, departures] of Object.entries(data.boards)) {
    boards[key] = departures.map(departure => ({ ...departure, scheduled: departure.scheduled + ms, expected: departure.expected + ms }));
  }
  return { ...data, generatedAt: data.generatedAt + ms, boards };
}

export function transitOnAir(data: TransitData | null, now: number) {
  return data?.status === 'ready' && now - data.generatedAt <= BOARD_EXPIRED_MS;
}

const when = (item: TickerItem) => item.minutes === null || item.expected === null ? '--'
  : item.minutes < 60 ? item.minutes + ' MIN' : 'AT ' + copenhagenClock(item.expected);

export function tickerText(items: TickerItem[]): string {
  if (items.every(item => item.minutes === null)) return 'BUS TIMES ARE OFF THE AIR';
  return items.map(item => item.line + ' ' + item.destination.toUpperCase() + ' ' + when(item)).join('  *  ');
}

// Which departures are worth interrupting the programme for, and when. The
// window is the walk to the stop: early enough to make it, late enough that
// leaving now is the right advice. Change the boards to the journeys this
// household actually makes.
export const LEAVE_NOW = {
  boards: [{ line: '184', direction: 'north' }],
  fromMinutes: 3,
  toMinutes: 6,
  // Nobody is running for the 184 at three in the morning.
  quietFrom: 23,
  quietUntil: 6,
} as const;

export type LeaveNow = { line: string; destination: string; minutes: number };

export function leaveNow(data: TransitData | null, now: number): LeaveNow | null {
  const hour = copenhagenHour(now);
  if (hour >= LEAVE_NOW.quietFrom || hour < LEAVE_NOW.quietUntil) return null;
  let best: LeaveNow | null = null;
  for (const watch of LEAVE_NOW.boards) {
    const line = LINES.find(candidate => candidate.id === watch.line);
    const direction = line?.directions.find(candidate => candidate.key === watch.direction);
    if (!line || !direction) continue;
    const departure = nextCompactDeparture(data, boardKey(line.id, direction.key), now);
    if (!departure) continue;
    const minutes = countdown(departure, now);
    if (minutes < LEAVE_NOW.fromMinutes || minutes > LEAVE_NOW.toMinutes) continue;
    if (!best || minutes < best.minutes) best = { line: line.id, destination: direction.destination, minutes };
  }
  return best;
}

// ---------- the running order ----------

export const SCENE_MS: Record<Scene, number> = { studio: 30_000, weather: 20_000, week: 15_000, leave: 12_000 };

export type OnAir = { scene: Scene; elapsed: number };

// The programme is a fixed cycle read off the clock, so it needs no state and
// survives a reload where it was: the studio, then the weather wall, then the
// week, each only when it has something to show. While a watched bus is in
// its window, LEAVE NOW joins the cycle twice — after the studio and after
// the week — rather than taking the screen over: the walk window is minutes
// long, and a programme stuck on one scene for all of it stopped being a
// programme. The ticker carries the countdown in the meantime. A pinned scene
// (`?scene=`) overrides everything.
export function onAir(now: number, has: { weather: boolean; week: boolean; leave: boolean }, pinned: Scene | null = null): OnAir {
  if (pinned) return { scene: pinned, elapsed: now % 60_000 };
  const order: Scene[] = ['studio'];
  if (has.leave) order.push('leave');
  if (has.weather) order.push('weather');
  if (has.week) order.push('week');
  if (has.leave) order.push('leave');
  const cycle = order.reduce((total, scene) => total + SCENE_MS[scene], 0);
  let at = now % cycle;
  for (const scene of order) {
    if (at < SCENE_MS[scene]) return { scene, elapsed: at };
    at -= SCENE_MS[scene];
  }
  return { scene: 'studio', elapsed: 0 };
}

// ---------- the speech bubble ----------

// The bubble's text runs from x 6, and stops short of the arrow that says
// there is another page.
export const BUBBLE_WIDTH = 142;
export const PAGE_MS = 6_000;
export const CHAR_MS = 35;

export type BubbleContext = {
  now: number;
  view: ForecastView | null;
  days: ForecastDay[] | null;
  transit: TransitData | null;
  leave: LeaveNow | null;
};

function greeting(now: number) {
  const hour = copenhagenHour(now);
  if (hour >= 5 && hour < 11) return 'Good morning!';
  if (hour >= 11 && hour < 17) return 'Good afternoon!';
  if (hour >= 17 && hour < 23) return 'Good evening!';
  return 'Up late?';
}

function nextBus(transit: TransitData | null, now: number): string {
  if (!transitOnAir(transit, now)) return 'No bus times right now.';
  const items = tickerItems(transit, now).filter(item => item.minutes !== null);
  const watched = items.find(item => LEAVE_NOW.boards.some(watch => watch.line === item.line
    && LINES.find(line => line.id === item.line)?.directions.find(direction => direction.key === watch.direction)?.destination === item.destination));
  const pick = watched ?? [...items].sort((a, b) => (a.minutes ?? 0) - (b.minutes ?? 0))[0];
  if (!pick) return 'No buses in sight.';
  return 'The ' + pick.line + ' to ' + pick.destination + ' leaves ' + (pick.minutes! < 60 ? 'in ' + pick.minutes + ' min.' : when(pick).toLowerCase() + '.');
}

// Each message is one thought; the bubble pages through them two lines at a
// time. Everything is upper-cased at the end because the font has no lower case.
export function messages(scene: Scene, context: BubbleContext): string[] {
  const { now, view, days, transit, leave } = context;
  switch (scene) {
    case 'leave':
      return leave
        ? ['The ' + leave.line + ' to ' + leave.destination + ' leaves in ' + leave.minutes + ' min!', 'Grab your keys - go go go!']
        : ['Nothing to run for right now.'];
    case 'weather':
      return view
        ? [view.headline + '.', 'High ' + degrees(view.high) + ', low ' + degrees(view.low) + ' over the next ' + view.ribbon.length + ' hours.']
        : ['The forecast is off the air.'];
    case 'week': {
      if (!days?.length) return ['The week ahead is off the air.'];
      const warmest = days.reduce((best, day) => day.high > best.high ? day : best, days[0]);
      const wettest = days.reduce((best, day) => day.precipitation > best.precipitation ? day : best, days[0]);
      const wet = wettest.precipitation >= 1 ? 'Wettest on ' + wettest.label + '.' : 'A dry week ahead!';
      return ['Warmest on ' + warmest.label + ', ' + degrees(warmest.high) + '. ' + wet];
    }
    default: {
      const said = [greeting(now) + ' ' + nextBus(transit, now)];
      said.push(view ? "It's " + degrees(view.temperature) + ' and ' + DESCRIBED[view.kind] + '. ' + view.headline + '.' : 'The weather feed is off the air.');
      const disruption = disruptionLine(transit, now);
      if (disruption) said.push(disruption);
      return said;
    }
  }
}

// The worst thing happening on any board, said with the bus it happens to:
// "Cancelled" on its own does not say which bus not to wait for. Cancellations
// and service messages only, the two kinds that change a plan; a delay is
// already in the countdown.
export function disruptionLine(transit: TransitData | null, now: number): string | null {
  if (!transitOnAir(transit, now)) return null;
  let alert: string | null = null;
  for (const line of LINES) for (const direction of line.directions) {
    for (const departure of transit!.boards[boardKey(line.id, direction.key)] ?? []) {
      if (departure.expected < now) continue;
      // The line and the time, not the destination: short enough for one page.
      const bus = 'the ' + line.id;
      if (departure.cancelled) return 'Heads up: ' + bus + ' at ' + copenhagenClock(departure.scheduled) + ' is cancelled.';
      const message = departureIncidents(departure).find(incident => incident.kind === 'alert');
      if (message && !alert) alert = 'Heads up on ' + bus + ': ' + message.label.replace(/[.\s]+$/, '') + '.';
    }
  }
  return alert;
}

export type BubblePage = { lines: string[]; shown: number; more: boolean };

export function pages(text: string[]): string[][] {
  return text.flatMap(message => {
    const lines = wrapText(FONT_TEXT, message.toUpperCase(), BUBBLE_WIDTH);
    const out: string[][] = [];
    for (let i = 0; i < lines.length; i += 2) out.push(lines.slice(i, i + 2));
    return out;
  });
}

// The page on air and how much of it has been typed. Reduced motion shows the
// whole page at once rather than typing it out.
export function bubblePage(text: string[], elapsed: number, reducedMotion = false): BubblePage {
  const all = pages(text);
  if (!all.length) return { lines: [], shown: 0, more: false };
  const index = Math.floor(elapsed / PAGE_MS) % all.length;
  const lines = all[index];
  const length = lines.join('').length;
  const shown = reducedMotion ? length : Math.min(length, Math.floor((elapsed % PAGE_MS) / CHAR_MS));
  return { lines, shown, more: all.length > 1 };
}

// ---------- for the screen reader ----------

export function spokenSummary(now: number, view: ForecastView | null, transit: TransitData | null): string {
  const parts = ['Home TV. ' + copenhagenClock(now) + '.'];
  parts.push(view ? Math.round(view.temperature) + ' degrees, ' + DESCRIBED[view.kind] + '. ' + view.headline + '.' : 'Forecast unavailable.');
  const items = tickerItems(transit, now).filter(item => item.minutes !== null);
  parts.push(items.length
    ? items.map(item => item.line + ' to ' + item.destination + ' in ' + item.minutes + ' minutes').join(', ') + '.'
    : 'Departures unavailable.');
  return parts.join(' ');
}
