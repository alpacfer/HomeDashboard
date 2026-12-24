import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUS_TIMES_MAX, busBoards, dayFacts, FOOTER_TIMES, footerCells, footerText, FREEZING_AT, GALE_FROM, HAT_BELOW, headerDate, hourFacts, levelFacts, NO_FACTS, outfitOf, skyFacts, SUNGLASSES_FROM,
  trainStatus, trainState, wallMinute, windFact,
} from '../lib/level/facts.ts';
import { demoTransitData } from '../lib/data/transit-demo.ts';
import { WARDROBE } from '../lib/level/art.ts';
import { demoWeatherHours } from '../lib/data/weather-demo.ts';
import { forecastView } from '../lib/data/forecast-view.ts';
import { pinnedNow } from '../lib/shared/debug-flags.ts';

// 18:42 Copenhagen on an ordinary evening.
const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const departure = (id, minutes, extra = {}) => ({
  id, scheduled: T + minutes * 60_000, expected: T + minutes * 60_000, cancelled: false, realtime: true, delay: 0,
  track: null, scheduledTrack: null, alerts: [], ...extra,
});
const ready = (boards, generatedAt = T) => ({ status: 'ready', generatedAt, source: 'rejseplanen', boards });

test('three boards, in the order the level drives them, each with the hour ahead as clock times', () => {
  const boards = busBoards(ready({
    '184:north': [departure('a', 4), departure('b', 19, { delay: 3 }), departure('c', 61)],
    '184:south': [departure('d', 2, { cancelled: true }), departure('e', 12, { delay: 1 })],
    '150S:south': [departure('f', 59.5)],
    '150S:north': [departure('g', 3)],
  }), T);
  assert.deepEqual(boards.map(board => board.line + ' ' + board.destination), ['184 LYNGBY', '184 NØRREPORT', '150S NØRREPORT']);
  assert.deepEqual(boards[0].times.map(time => time.clock), ['18:46', '19:01'], 'the one past the hour is left off');
  assert.deepEqual(boards[0].times.map(time => time.late), [false, true]);
  assert.deepEqual(boards[1].times.map(time => time.cancelled), [true, false]);
  assert.equal(boards[1].times[1].late, false, 'a minute late is not late');
  assert.equal(boards[2].times[0].minutes, 60, 'minutes round up, as a countdown does');
});

test('a bus never carries more times than it has room for, and nothing from a dead board', () => {
  const many = Array.from({ length: 20 }, (_, index) => departure('m' + index, 1 + index * 2));
  assert.equal(busBoards(ready({ '184:north': many }), T)[0].times.length, BUS_TIMES_MAX);
  assert.deepEqual(busBoards(ready({ '184:north': many }, T - 6 * 60_000), T)[0].times, [], 'expired');
  assert.deepEqual(busBoards({ status: 'error', generatedAt: T, boards: {} }, T)[0].times, []);
  assert.deepEqual(busBoards(null, T).map(board => board.times.length), [0, 0, 0]);
  const passed = busBoards(ready({ '184:north': [departure('p', -1), departure('q', 5)] }), T)[0].times;
  assert.deepEqual(passed.map(time => time.clock), ['18:47'], 'a bus that has gone is gone');
});

test('the train says one thing: on time, late by how much, cancelled, or nothing known', () => {
  const status = boards => trainStatus(ready(boards), T);
  assert.deepEqual(status({ 'A:north': [departure('a', 5), departure('b', 15)] }), { line: 'A', state: 'on-time', delay: 0 });
  assert.deepEqual(status({ 'A:north': [departure('a', 5, { delay: 1 }), departure('b', 15, { delay: 6 }), departure('c', 25, { delay: 20 })] }), { line: 'A', state: 'late', delay: 6 });
  assert.equal(status({ 'A:north': [departure('a', 5, { cancelled: true }), departure('b', 15)] }).state, 'cancelled');
  assert.equal(status({ 'A:north': [departure('a', 5), departure('b', 15, { cancelled: true, delay: 9 })] }).state, 'on-time');
  assert.equal(status({}).state, 'unknown');
  assert.equal(trainStatus(null, T).state, 'unknown');
  assert.equal(trainState({ line: 'A', state: 'late', delay: 6 }), '+6 MIN');
  assert.equal(trainState({ line: 'A', state: 'on-time', delay: 0 }), 'ON TIME');
});

test('six forecast hours three apart, and a week of highs and lows', () => {
  const view = forecastView(demoWeatherHours(AT), AT);
  const hours = hourFacts(view.ribbon);
  assert.equal(hours.length, 6);
  assert.match(hours[0].clock, /^\d\d:\d\d$/);
  assert.ok(hours.every(hour => Number.isInteger(hour.temperature)));
  assert.ok(hours.some(hour => hour.night), 'an October evening runs into the night');
  assert.deepEqual(hourFacts(null), []);
  const days = dayFacts(Array.from({ length: 9 }, (_, index) => ({
    date: '2026-10-0' + (index + 1), label: 'Monday', high: 11.6 + index, low: 3.4, precipitation: 0, snow: 0, cloud: 20, kind: 'clear',
  })));
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { label: 'MON', high: 12, low: 3, kind: 'clear' });
  assert.deepEqual(dayFacts(null), []);
});

test('the facts as a whole, and the footer that sums them up', () => {
  const view = forecastView(demoWeatherHours(AT), AT);
  const facts = levelFacts({ transit: demoTransitData(T), ribbon: view.ribbon, days: null, now: T });
  assert.equal(facts.boards.length, 3);
  assert.ok(facts.boards.every(board => board.times.length > 0));
  assert.equal(facts.kind, view.ribbon[0].kind);
  assert.equal(facts.temperature, Math.round(view.ribbon[0].temperature));
  const footer = footerText(facts);
  assert.match(footer, /184 LYNGBY \d\d:\d\d/);
  assert.match(footer, /150S NØRREPORT \d\d:\d\d/);
  assert.match(footer, /A TRAIN /);
  const cells = footerCells(facts);
  assert.deepEqual(cells.map(cell => cell.label), ['184 LYNGBY', '184 NØRREPORT', '150S NØRREPORT', 'A TRAIN'], 'four cells, and it is the A train');
  assert.ok(cells.slice(0, 3).every(cell => cell.values.length >= 2 && cell.values.length <= FOOTER_TIMES && cell.values.every(value => /^\d\d:\d\d$/.test(value.text))), 'the next few of each bus');
  assert.deepEqual(cells[3].values.map(value => value.text), [trainState(facts.train)]);
  // The next bus the footer names is one that runs: the demo cancels the first 184 to Nørreport.
  const south = facts.boards[1];
  assert.ok(south.times[0].cancelled);
  assert.ok(footer.includes('184 NØRREPORT ' + south.times.find(time => !time.cancelled).clock));
});

test('with no data at all there are still three empty boards and a train that says so', () => {
  assert.equal(NO_FACTS.boards.length, 3);
  assert.equal(NO_FACTS.train.state, 'unknown');
  assert.equal(NO_FACTS.temperature, null);
  assert.match(footerText(NO_FACTS), /184 LYNGBY --:--/);
  assert.match(footerText(NO_FACTS), /A TRAIN NO DATA/);
});

test('the footer colours a late bus and a late train, and the header knows the day', () => {
  const late = { clock: '18:50', minutes: 8, late: true, cancelled: false };
  const gone = { clock: '18:44', minutes: 2, late: false, cancelled: true };
  const next = { clock: '19:05', minutes: 23, late: false, cancelled: false };
  const cells = footerCells({ ...NO_FACTS, boards: [{ line: '184', destination: 'LYNGBY', times: [gone, late, next, next, next] }, ...NO_FACTS.boards.slice(1)], train: { line: 'A', state: 'late', delay: 6 } });
  assert.deepEqual(cells[0].values, [{ text: '18:50', tone: 'late' }, { text: '19:05', tone: 'later' }, { text: '19:05', tone: 'later' }], 'the cancelled one is not the next bus');
  assert.deepEqual(cells[1].values, [{ text: '--:--', tone: 'none' }]);
  assert.deepEqual(cells[3].values, [{ text: '+6 MIN', tone: 'late' }]);
  const train = state => footerCells({ ...NO_FACTS, train: { line: 'A', state, delay: 0 } })[3].values[0].tone;
  assert.equal(train('cancelled'), 'bad');
  assert.equal(train('on-time'), 'good');
  assert.equal(headerDate(T), 'SUN 4 OCT');
  // Half past midnight in Copenhagen is still the day before in UTC.
  assert.equal(headerDate(Date.UTC(2026, 11, 5, 23, 30)), 'SUN 6 DEC');
});

test('a late bus says by how much, and every hour knows its sky: dawn and dusk too, and where the sun and moon are', () => {
  const [board] = busBoards(ready({ '184:north': [departure('a', 4, { delay: 6 }), departure('b', 19)] }), T);
  assert.deepEqual(board.times.map(time => [time.late, time.delay]), [[true, 6], [false, 0]]);
  // Three-hour steps from 03:00 on a December day: night, then dawn by nine, day at noon, dusk by three.
  const morning = pinnedNow({ hour: 3, minute: 0 }, new Date(Date.UTC(2026, 11, 7, 12)));
  const ribbon = Array.from({ length: 18 }, (_, index) => ({ timestamp: morning.getTime() + index * 3_600_000, temperature: 2, kind: 'cloudy' }));
  const hours = hourFacts(ribbon);
  assert.deepEqual(hours.map(hour => hour.light), ['night', 'night', 'dawn', 'day', 'dusk', 'night']);
  assert.ok(hours.every(hour => hour.sun >= -90 && hour.sun <= 90 && hour.moon >= -90 && hour.moon <= 90));
  assert.ok(hours[3].sun > 5 && hours[3].sun < 15, 'a December noon sun is low: ' + hours[3].sun.toFixed(1));
});

test('the sky now: a high summer sun, a low winter one, and a moon lit on one side', () => {
  const june = skyFacts(Date.UTC(2026, 5, 21, 11)), december = skyFacts(Date.UTC(2026, 11, 21, 11));
  assert.ok(june.sun > 55 && june.sun < 60, 'midsummer noon: ' + june.sun.toFixed(1));
  assert.ok(december.sun > 9 && december.sun < 13, 'midwinter noon: ' + december.sun.toFixed(1));
  // Full on the 24th of December 2026, new on the 9th.
  assert.ok(skyFacts(Date.UTC(2026, 11, 24, 2)).lit > 0.95);
  assert.ok(skyFacts(Date.UTC(2026, 11, 9, 12)).lit < 0.05);
  assert.equal(skyFacts(Date.UTC(2026, 11, 20, 20)).waxing, true, 'before full, lit on the right');
  assert.equal(skyFacts(Date.UTC(2026, 11, 28, 20)).waxing, false, 'after it, on the left');
  assert.equal(NO_FACTS.sky, null, 'no clock, no sky');
});

test('she dresses for the weather now, with most of her clothes for wet, cold and wind', () => {
  const day = { sun: 30, moon: 0, lit: 0.5, waxing: true }, night = { ...day, sun: -20 };
  assert.equal(outfitOf('drizzle', 12, day), 'drizzle');
  assert.equal(outfitOf('rain', 15, day), 'rain');
  assert.equal(outfitOf('heavy-rain', 25, day), 'downpour', 'wet beats warm');
  assert.equal(outfitOf('sleet', 1, day), 'sleet');
  assert.equal(outfitOf('snow', -8, day), 'snow', 'snow beats a frost');
  assert.equal(outfitOf('cloudy', FREEZING_AT, day), 'freezing');
  assert.equal(outfitOf('cloudy', HAT_BELOW - 1, day), 'cold');
  assert.equal(outfitOf('fog', 8, day), 'fog');
  assert.equal(outfitOf('cloudy', 8, day, GALE_FROM), 'wind');
  assert.equal(outfitOf('rain', 8, day, GALE_FROM + 5), 'rain', 'in rain and wind, the rain hat');
  assert.equal(outfitOf('cloudy', 8, day, GALE_FROM - 1), 'mild');
  assert.equal(outfitOf('clear', SUNGLASSES_FROM, day), 'sun');
  assert.equal(outfitOf('clear', SUNGLASSES_FROM, night), 'mild', 'no sunglasses in the dark');
  assert.equal(outfitOf('overcast', SUNGLASSES_FROM + 5, day), 'mild');
  assert.equal(outfitOf(null, null, null), null);
  assert.equal(NO_FACTS.outfit, null);
  // Every kind she can be dressed for has more than one look, the wet and cold ones most.
  for (const [kind, looks] of Object.entries(WARDROBE)) assert.ok(looks.length >= 2, kind);
  const bad = ['drizzle', 'rain', 'downpour', 'sleet', 'snow', 'freezing', 'cold'].reduce((sum, kind) => sum + WARDROBE[kind].length, 0);
  assert.ok(bad >= 20, bad + ' looks for bad weather');
  assert.ok(WARDROBE.cold.every(look => look.breath) && WARDROBE.downpour.every(look => look.drips) && WARDROBE.fog.every(look => look.beam));
});

test('the wind as the level uses it: how hard, and which way across the screen', () => {
  // From the west it blows toward the east, the screen's right; from the east, to the left.
  assert.deepEqual(windFact({ windSpeed: 12, windGust: 20, windFrom: 270 }), { speed: 12, gust: 20, across: 12 });
  assert.ok(Math.abs(windFact({ windSpeed: 12, windFrom: 90 }).across + 12) < 1e-9);
  assert.ok(Math.abs(windFact({ windSpeed: 12, windFrom: 0 }).across) < 1e-9, 'from the north, nothing across');
  assert.equal(windFact({ windSpeed: 8 }).across, 8, 'no direction is read as the westerly it usually is');
  assert.equal(windFact({ windSpeed: 8, windGust: 3 }).gust, 8, 'a gust is never less than the wind');
  assert.equal(windFact({ windFrom: 270 }), null);
  assert.equal(windFact({ windSpeed: Number.NaN }), null);
  assert.equal(windFact(null), null);
  // The facts take the wind from the hour ahead, and dress her for a gale.
  const ribbon = forecastView(demoWeatherHours(AT), AT).ribbon;
  const gale = ribbon.map((hour, index) => index ? hour : { ...hour, kind: 'cloudy', temperature: 9, windSpeed: GALE_FROM + 4, windFrom: 250 });
  const facts = levelFacts({ transit: null, ribbon: gale, days: null, now: T });
  assert.equal(facts.wind.speed, GALE_FROM + 4);
  assert.ok(facts.wind.across > 0);
  assert.equal(facts.outfit, 'wind');
  assert.equal(NO_FACTS.wind, null);
});

test('the facts know the special day in Copenhagen, and nothing without a clock', () => {
  const eve = levelFacts({ transit: null, ribbon: null, days: null, now: Date.UTC(2026, 11, 24, 12) });
  assert.equal(eve.special.kind, 'christmas-eve');
  assert.equal(eve.special.season, false);
  assert.equal(NO_FACTS.special, null);
});

test('the wall clock is minutes since Copenhagen midnight, and no clock without a time', () => {
  const at = hour => pinnedNow({ hour, minute: 7 }, new Date(Date.UTC(2026, 11, 7, 12))).getTime();
  assert.equal(wallMinute(at(0)), 7);
  assert.equal(wallMinute(at(23)), 23 * 60 + 7);
  assert.equal(levelFacts({ transit: null, ribbon: null, days: null, now: at(9) }).clock, 9 * 60 + 7);
  assert.equal(levelFacts({ transit: null, ribbon: null, days: null, now: 0 }).clock, null);
});
