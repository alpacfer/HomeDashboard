import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUS_TIMES_MAX, busBoards, dayFacts, FOOTER_TIMES, footerCells, footerText, headerDate, hourFacts, levelFacts, NO_FACTS, trainStatus, trainState, trainWords,
} from '../lib/level-facts.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { demoWeatherHours } from '../lib/weather-demo.ts';
import { forecastView } from '../lib/tv-script.ts';
import { pinnedNow } from '../lib/debug-flags.ts';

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
  assert.equal(trainWords({ line: 'A', state: 'late', delay: 6 }), 'A +6 MIN');
  assert.equal(trainWords({ line: 'A', state: 'on-time', delay: 0 }), 'A ON TIME');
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
