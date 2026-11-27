import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LABEL_HALF_MIN, NEXT_LABEL_HALF_MIN, POSTER_WINDOW_MIN, rhythm, routeStops } from '../lib/poster-transit.ts';

// 11:40Z is 12:40 in Copenhagen on 27 November.
const NOW = Date.UTC(2026, 10, 27, 11, 40, 0);
const min = minutes => NOW + minutes * 60_000;

function departure(id, minutes, extra = {}) {
  return { id, scheduled: min(minutes), expected: min(minutes), cancelled: false, realtime: true, delay: 0, track: null, scheduledTrack: null, alerts: [], ...extra };
}

test('only the next hour is drawn', () => {
  const stops = routeStops([departure('a', 9), departure('b', 39), departure('c', 69), departure('gone', -2)], NOW);
  assert.deepEqual(stops.map(stop => stop.id), ['a', 'b']);
  assert.equal(POSTER_WINDOW_MIN, 60);
});

test('stops are placed at their expected time and labelled with the wall clock', () => {
  const [stop] = routeStops([departure('a', 13, { scheduled: min(11), delay: 2 })], NOW);
  assert.equal(stop.minutes, 13);
  assert.equal(stop.label, '12:53');
  assert.equal(stop.late, 2);
  assert.equal(stop.countdown, 13);
});

test('a cancelled departure is never next, and keeps its timetabled time', () => {
  const stops = routeStops([departure('x', 4, { cancelled: true, expected: min(6), delay: 2 }), departure('b', 19)], NOW);
  assert.equal(stops[0].cancelled, true);
  assert.equal(stops[0].next, false);
  assert.equal(stops[0].late, 0, 'a cancelled bus is not also late');
  assert.equal(stops[0].label, '12:44');
  assert.equal(stops[1].next, true);
});

test('labels that would overprint are dropped, never the next one', () => {
  const clear = NEXT_LABEL_HALF_MIN + LABEL_HALF_MIN;
  const stops = routeStops([departure('x', 3, { cancelled: true }), departure('a', 6), departure('b', 6 + clear), departure('c', 6 + clear + 2)], NOW);
  const shown = Object.fromEntries(stops.map(stop => [stop.id, stop.showLabel]));
  assert.deepEqual(shown, { x: false, a: true, b: true, c: false });
});

test('the next departure needs more room than the others, because its time is bigger', () => {
  // Eight minutes apart clears two ordinary times but not the next one's.
  const stops = routeStops([departure('a', 9), departure('b', 17), departure('c', 29)], NOW);
  assert.deepEqual(stops.map(stop => stop.showLabel), [true, false, true]);
  const later = routeStops([departure('n', 2), departure('a', 20), departure('b', 29)], NOW);
  assert.deepEqual(later.map(stop => stop.showLabel), [true, true, true], 'two ordinary times nine minutes apart both fit');
});

test('an empty or missing board draws no stops', () => {
  assert.deepEqual(routeStops(undefined, NOW), []);
  assert.deepEqual(routeStops([], NOW), []);
});

test('the train rhythm is one beat per departure in the hour, cancellations kept', () => {
  const beats = rhythm([departure('a', 5), departure('b', 15, { cancelled: true }), departure('c', 75)], NOW);
  assert.deepEqual(beats.map(beat => [beat.id, beat.minutes, beat.cancelled]), [['a', 5, false], ['b', 15, true]]);
});
