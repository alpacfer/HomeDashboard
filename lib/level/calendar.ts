// Which special day or season it is on the wall, so the level can dress for it:
// nisser and a sleigh in December, a bonfire on Sankt Hans, a barrel on
// Fastelavn, pumpkins on Halloween.
//
// Everything is read from the Copenhagen calendar date (copenhagenDayKey),
// never the device's zone. Past that point the arithmetic is on civil dates
// only: a date becomes a day number through Date.UTC, which is pure arithmetic
// and reads no zone at all. The movable feasts hang off Easter, computed with
// the anonymous Gregorian algorithm, and the solstices off Meeus' series, so
// no year is hard-coded and the module keeps working without being touched.
//
// When several match, the order of DAYS decides: a named day before an Advent
// Sunday, an Advent Sunday before a solstice, and any day before the December
// season. specialDays() gives all of them in that order for a drawer that wants
// to layer, say, Lucia on top of the nisser.

import { copenhagenDayKey } from '@/lib/shared/copenhagen';

export type SpecialDayKind =
  | 'christmas-eve' | 'christmas-day' | 'new-years-eve' | 'new-years-day'
  | 'easter-sunday' | 'easter-monday' | 'fastelavn' | 'ascension' | 'whitsun' | 'whit-monday'
  | 'grundlovsdag' | 'sankt-hans' | 'halloween' | 'mortensaften' | 'lucia'
  | 'advent-1' | 'advent-2' | 'advent-3' | 'advent-4'
  | 'summer-solstice' | 'winter-solstice'
  | 'december';

export type SpecialDay = {
  /** Stable identifier; the drawing keys on this, never on the label. */
  kind: SpecialDayKind;
  /** Capitals for the 5 x 7 font, at most 18 characters. */
  label: string;
  /** True for a stretch of days (December), false for a single day. */
  season: boolean;
};

const DAY_MS = 86_400_000;

/** A civil date as a day number since 1970-01-01. Reads no time zone. */
const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) / DAY_MS;

/** 0 is Sunday. 1970-01-01 was a Thursday. */
const weekday = (day: number) => (((day + 4) % 7) + 7) % 7;

/** Easter Sunday of a Gregorian year, as [month, day]. Anonymous Gregorian algorithm. */
export function easterSunday(year: number): [month: number, day: number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

// Meeus, Astronomical Algorithms, chapter 27: the mean solstice (table 27.B)
// and its periodic correction (table 27.C). Good to a minute or so for
// 1000-3000, which only matters when a solstice falls near midnight.
const SOLSTICE_TERMS: readonly (readonly [number, number, number])[] = [
  [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112],
  [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906],
  [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
  [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328],
  [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848],
  [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];
const RAD = Math.PI / 180;
// TT runs about 69 s ahead of UTC in the 2020s; the error is far inside the
// accuracy of the series either way.
const DELTA_T_MS = 69_000;

/** The instant of the June or December solstice, as a UTC timestamp. */
export function solstice(year: number, which: 'june' | 'december'): number {
  const y = (year - 2000) / 1000;
  const jde0 = which === 'june'
    ? 2451716.56767 + 365241.62603 * y + 0.00325 * y ** 2 + 0.00888 * y ** 3 - 0.00030 * y ** 4
    : 2451900.05952 + 365242.74049 * y - 0.06223 * y ** 2 - 0.00823 * y ** 3 + 0.00032 * y ** 4;
  const t = (jde0 - 2451545.0) / 36525;
  const w = (35999.373 * t - 2.47) * RAD;
  const dLambda = 1 + 0.0334 * Math.cos(w) + 0.0007 * Math.cos(2 * w);
  const s = SOLSTICE_TERMS.reduce((sum, [a, b, c]) => sum + a * Math.cos((b + c * t) * RAD), 0);
  const jde = jde0 + (0.00001 * s) / dLambda;
  return (jde - 2440587.5) * DAY_MS - DELTA_T_MS;
}

/** The Copenhagen date of an instant, as a day number. */
const copenhagenDay = (at: number) => {
  const [year, month, day] = copenhagenDayKey(at).split('-').map(Number);
  return { year, month, day, number: dayNumber(year, month, day) };
};

type Today = { year: number; month: number; day: number; number: number };
type Rule = SpecialDay & { matches: (today: Today) => boolean };

const on = (month: number, day: number) => (t: Today) => t.month === month && t.day === day;
const fromEaster = (offset: number) => (t: Today) => {
  const [month, day] = easterSunday(t.year);
  return t.number === dayNumber(t.year, month, day) + offset;
};
/** Advent Sunday n, 1 to 4. The fourth is the last Sunday before 25 December. */
const advent = (n: number) => (t: Today) => {
  const christmas = dayNumber(t.year, 12, 25);
  const fourth = christmas - (weekday(christmas) || 7);
  return t.number === fourth - 7 * (4 - n);
};
const solsticeDay = (which: 'june' | 'december') => (t: Today) =>
  (t.month === (which === 'june' ? 6 : 12)) && copenhagenDay(solstice(t.year, which)).number === t.number;

const day = (kind: SpecialDayKind, label: string, matches: Rule['matches']): Rule => ({ kind, label, season: false, matches });

// In order of precedence: the first that matches is the day.
const DAYS: readonly Rule[] = [
  day('christmas-eve', 'JULEAFTEN', on(12, 24)),
  day('christmas-day', 'JULEDAG', on(12, 25)),
  day('new-years-eve', 'NYTÅRSAFTEN', on(12, 31)),
  day('new-years-day', 'NYTÅRSDAG', on(1, 1)),
  day('easter-sunday', 'PÅSKEDAG', fromEaster(0)),
  day('easter-monday', '2. PÅSKEDAG', fromEaster(1)),
  day('fastelavn', 'FASTELAVN', fromEaster(-49)),
  day('ascension', 'KRISTI HIMMELFART', fromEaster(39)),
  day('whitsun', 'PINSEDAG', fromEaster(49)),
  day('whit-monday', '2. PINSEDAG', fromEaster(50)),
  day('grundlovsdag', 'GRUNDLOVSDAG', on(6, 5)),
  day('sankt-hans', 'SANKT HANS AFTEN', on(6, 23)),
  day('halloween', 'HALLOWEEN', on(10, 31)),
  day('mortensaften', 'MORTENSAFTEN', on(11, 10)),
  day('lucia', 'LUCIA', on(12, 13)),
  day('advent-1', '1. SØNDAG I ADVENT', advent(1)),
  day('advent-2', '2. SØNDAG I ADVENT', advent(2)),
  day('advent-3', '3. SØNDAG I ADVENT', advent(3)),
  day('advent-4', '4. SØNDAG I ADVENT', advent(4)),
  day('summer-solstice', 'LONGEST DAY', solsticeDay('june')),
  day('winter-solstice', 'SHORTEST DAY', solsticeDay('december')),
  { kind: 'december', label: 'DECEMBER', season: true, matches: t => t.month === 12 && t.day <= 23 },
];

/** Every special day or season the instant falls in, most specific first. */
export function specialDays(timestamp: number): SpecialDay[] {
  const today = copenhagenDay(timestamp);
  return DAYS.filter(rule => rule.matches(today)).map(({ kind, label, season }) => ({ kind, label, season }));
}

/** The one special day or season the level dresses for, or null on an ordinary day. */
export function specialDay(timestamp: number): SpecialDay | null {
  return specialDays(timestamp)[0] ?? null;
}
