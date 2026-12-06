// What the level shows, worked out from the live data before any of it is
// drawn: the three bus boards with every departure in the next hour as a clock
// time, whether the train is on time, six forecast hours and the week's highs
// and lows. Pure, so the generator (lib/level-world.ts) and the drawing
// (lib/level-draw.ts) can be tested against fixed facts. See docs/LEVEL.md.

import { copenhagenClock, copenhagenDayKey } from './copenhagen';
import type { ForecastDay } from './daily-forecast';
import type { RibbonHour } from './forecast-summary';
import { BOARD_EXPIRED_MS, LINES, boardKey, type Departure, type TransitData } from './transit';
import { isDaylight, type ConditionKind } from './weather';

// The journeys the household makes. Change these, not the drawing.
export const WATCHED_BUSES = [
  { line: '184', direction: 'north' },
  { line: '184', direction: 'south' },
  { line: '150S', direction: 'south' },
] as const;
export const WATCHED_TRAIN = { line: 'A', direction: 'north' } as const;

export const NEXT_HOUR_MS = 3_600_000;
// A bus carries at most three rows of four times.
export const BUS_TIMES_MAX = 12;
// A minute late is noise; two is late.
export const LATE_MINUTES = 2;
// How many of the train's next departures decide its status.
const TRAIN_LOOKAHEAD = 2;

export type BusTime = { clock: string; minutes: number; late: boolean; cancelled: boolean };
export type BusBoard = { line: string; destination: string; times: BusTime[] };
export type TrainStatus = { line: string; state: 'on-time' | 'late' | 'cancelled' | 'unknown'; delay: number };
export type HourFact = { clock: string; temperature: number; kind: ConditionKind; night: boolean };
export type DayFact = { label: string; high: number; low: number; kind: ConditionKind };
export type LevelFacts = { boards: BusBoard[]; train: TrainStatus; hours: HourFact[]; days: DayFact[]; kind: ConditionKind | null; temperature: number | null };

function destinationOf(line: string, direction: string) {
  return LINES.find(entry => entry.id === line)?.directions.find(entry => entry.key === direction)?.destination ?? '';
}

// The departures of one board that are still to come within the hour. Nothing
// from a board past its expiry: a time that may be wrong is worse than none.
function upcoming(data: TransitData | null, line: string, direction: string, now: number): Departure[] {
  if (data?.status !== 'ready' || now - data.generatedAt > BOARD_EXPIRED_MS) return [];
  return (data.boards[boardKey(line, direction)] ?? [])
    .filter(departure => departure.expected >= now && departure.expected <= now + NEXT_HOUR_MS)
    .sort((a, b) => a.expected - b.expected);
}

export function busBoards(data: TransitData | null, now: number): BusBoard[] {
  return WATCHED_BUSES.map(({ line, direction }) => ({
    line,
    destination: destinationOf(line, direction).toUpperCase(),
    times: upcoming(data, line, direction, now).slice(0, BUS_TIMES_MAX).map(departure => ({
      clock: copenhagenClock(departure.expected),
      minutes: Math.max(0, Math.ceil((departure.expected - now) / 60_000)),
      late: !departure.cancelled && departure.delay >= LATE_MINUTES,
      cancelled: departure.cancelled,
    })),
  }));
}

// All the train has to say: on time or not. A cancelled next train outranks a
// late one, and the worst delay among the next two is the one reported.
export function trainStatus(data: TransitData | null, now: number): TrainStatus {
  const { line, direction } = WATCHED_TRAIN;
  const next = upcoming(data, line, direction, now).slice(0, TRAIN_LOOKAHEAD);
  if (!next.length) return { line, state: 'unknown', delay: 0 };
  if (next[0].cancelled) return { line, state: 'cancelled', delay: 0 };
  const delay = Math.max(...next.filter(departure => !departure.cancelled).map(departure => departure.delay));
  return delay >= LATE_MINUTES ? { line, state: 'late', delay } : { line, state: 'on-time', delay: 0 };
}

// Six hours, three apart: enough to see the day turn without the level
// becoming a list.
export const HOUR_STEP = 3;
export const HOUR_COUNT = 6;

export function hourFacts(ribbon: RibbonHour[] | null): HourFact[] {
  return (ribbon ?? []).filter((_, index) => index % HOUR_STEP === 0).slice(0, HOUR_COUNT).map(hour => ({
    clock: copenhagenClock(hour.timestamp),
    temperature: Math.round(hour.temperature),
    kind: hour.kind,
    night: !isDaylight(hour.timestamp),
  }));
}

export function dayFacts(days: ForecastDay[] | null): DayFact[] {
  return (days ?? []).slice(0, 7).map(day => ({
    label: day.label.toUpperCase().slice(0, 3),
    high: Math.round(day.high),
    low: Math.round(day.low),
    kind: day.kind,
  }));
}

export function levelFacts(input: { transit: TransitData | null; ribbon: RibbonHour[] | null; days: ForecastDay[] | null; now: number }): LevelFacts {
  const hours = hourFacts(input.ribbon);
  return {
    boards: busBoards(input.transit, input.now),
    train: trainStatus(input.transit, input.now),
    hours,
    days: dayFacts(input.days),
    kind: input.ribbon?.[0]?.kind ?? null,
    temperature: input.ribbon?.length ? Math.round(input.ribbon[0].temperature) : null,
  };
}

// The facts with nothing in them: what the level runs on before any data has
// arrived, and when every source is down.
export const NO_FACTS: LevelFacts = levelFacts({ transit: null, ribbon: null, days: null, now: 0 });

export const WET_KINDS: readonly ConditionKind[] = ['drizzle', 'rain', 'heavy-rain', 'sleet'];

// What the train has to say, without its name: the words on its side.
export function trainState(train: TrainStatus): string {
  if (train.state === 'on-time') return 'ON TIME';
  if (train.state === 'late') return '+' + train.delay + ' MIN';
  if (train.state === 'cancelled') return 'CANCELLED';
  return 'NO DATA';
}
export const trainWords = (train: TrainStatus): string => train.line + ' ' + trainState(train);

// The footer's four cells, all on screen at once and never turning: each
// board with its next departures, and the train. The tone is what colour a
// value is drawn in. A cell is given more times than may fit; the drawing
// keeps the soonest that do.
export type Tone = 'time' | 'later' | 'good' | 'late' | 'bad' | 'none';
export type FooterCell = { label: string; values: { text: string; tone: Tone }[] };
export const FOOTER_TIMES = 3;

export function footerCells(facts: LevelFacts): FooterCell[] {
  const buses = facts.boards.map((board): FooterCell => {
    const next = board.times.filter(time => !time.cancelled).slice(0, FOOTER_TIMES);
    return {
      label: board.line + ' ' + board.destination,
      values: next.length ? next.map((time, index) => ({ text: time.clock, tone: time.late ? 'late' : index ? 'later' : 'time' })) : [{ text: '--:--', tone: 'none' }],
    };
  });
  const tone: Tone = facts.train.state === 'on-time' ? 'good' : facts.train.state === 'late' ? 'late' : facts.train.state === 'cancelled' ? 'bad' : 'none';
  return [...buses, { label: facts.train.line + ' TRAIN', values: [{ text: trainState(facts.train), tone }] }];
}

// The same as one line, for a screen reader: the canvas's label.
export function footerText(facts: LevelFacts): string {
  return footerCells(facts).map(cell => cell.label + ' ' + cell.values.map(value => value.text).join(' ')).join('  *  ');
}

// The header's date: SUN 6 DEC, from a Copenhagen day key.
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export function headerDate(now: number): string {
  const [year, month, day] = copenhagenDayKey(now).split('-').map(Number);
  // The key is already the Copenhagen date, so it is read as a date and never
  // passed through the device's time zone.
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay()] + ' ' + day + ' ' + MONTHS[month - 1];
}
