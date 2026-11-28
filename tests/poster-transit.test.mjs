import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdownWidth, destinationWidth, DOT_R, LINE, MARK_GAP, POSTER_WINDOW_MIN, RING_R, rhythm, routeStops, spread } from '../lib/poster-transit.ts';

// 11:40Z is 12:40 in Copenhagen on 27 November.
const NOW = Date.UTC(2026, 10, 27, 11, 40, 0);
const min = minutes => NOW + minutes * 60_000;
const at = minutes => LINE.x0 + minutes * LINE.pxPerMin;
const DESTINATION = 'NØRREPORT →';

function departure(id, minutes, extra = {}) {
  return { id, scheduled: min(minutes), expected: min(minutes), cancelled: false, realtime: true, delay: 0, track: null, scheduledTrack: null, alerts: [], ...extra };
}
const stopsOf = (board, destination = DESTINATION) => routeStops(board, NOW, destination).stops;

test('only the next hour is drawn', () => {
  const stops = stopsOf([departure('a', 9), departure('b', 39), departure('c', 69), departure('gone', -2)]);
  assert.deepEqual(stops.map(stop => stop.id), ['a', 'b']);
  assert.equal(POSTER_WINDOW_MIN, 60);
});

test('stops are placed at their expected time and labelled with the wall clock', () => {
  const [stop] = stopsOf([departure('a', 13, { scheduled: min(11), delay: 2 })]);
  assert.equal(stop.minutes, 13);
  assert.equal(stop.x, at(13));
  assert.equal(stop.labelX, at(13));
  assert.equal(stop.label, '12:53');
  assert.equal(stop.late, 2);
  assert.equal(stop.countdown, 13);
});

test('a cancelled departure is never next, and keeps its timetabled time', () => {
  const stops = stopsOf([departure('x', 4, { cancelled: true, expected: min(6), delay: 2 }), departure('b', 19)]);
  assert.equal(stops[0].cancelled, true);
  assert.equal(stops[0].next, false);
  assert.equal(stops[0].late, 0, 'a cancelled bus is not also late');
  assert.equal(stops[0].label, '12:44');
  assert.equal(stops[1].next, true);
});

test('labels that would overprint are dropped, never the next one', () => {
  // A cancellation just before the next bus, a bus clear of it, and one
  // four minutes behind that: far enough apart to be two rings, not to be
  // two times.
  const stops = stopsOf([departure('x', 3, { cancelled: true }), departure('a', 6), departure('b', 17), departure('c', 21)]);
  const shown = Object.fromEntries(stops.map(stop => [stop.id, stop.showLabel]));
  assert.deepEqual(shown, { x: false, a: true, b: true, c: false });
});

test('the next departure needs more room than the others, because its time is bigger', () => {
  // Eight minutes apart clears two ordinary times but not the next one's.
  assert.deepEqual(stopsOf([departure('a', 12), departure('b', 20), departure('c', 32)]).map(stop => stop.showLabel), [true, false, true]);
  assert.deepEqual(stopsOf([departure('n', 12), departure('a', 30), departure('b', 39)]).map(stop => stop.showLabel), [true, true, true],
    'two ordinary times nine minutes apart both fit');
});

test('an empty or missing board draws no stops and no countdown', () => {
  assert.deepEqual(routeStops(undefined, NOW), { stops: [], countdown: null });
  assert.deepEqual(routeStops([], NOW), { stops: [], countdown: null });
  assert.equal(routeStops([departure('x', 5, { cancelled: true })], NOW).countdown, null, 'no countdown to a bus that is not coming');
});

// The cases that drew one thing over another on the wall.

test('a bus leaving now keeps its time and countdown off the badge, and its dot on its time', () => {
  const { stops: [stop], countdown } = routeStops([departure('a', 0.3)], NOW, DESTINATION);
  assert.equal(stop.x, at(0.3), 'the dot does not move');
  assert.ok(stop.labelX - 45 >= LINE.barX + 10, 'the time starts clear of the badge');
  assert.ok(countdown.x - countdownWidth(countdown.text) / 2 >= LINE.barX + 10, 'the countdown starts clear of the badge');
});

test('in its last minute the countdown says "leaving", not "in 0 min"', () => {
  // Real departures fall on the minute and the poster reads the clock per
  // minute, so a bus due now has exactly zero minutes for a whole minute.
  assert.equal(routeStops([departure('a', 0)], NOW).countdown.text, 'leaving');
  assert.equal(routeStops([departure('a', 0.2)], NOW).countdown.text, 'in 1 min');
  assert.equal(routeStops([departure('a', 0, { delay: 3 })], NOW).countdown.text, '+3 min', 'a late bus says how late');
});

test('a countdown most of an hour out moves left of the destination rather than over it', () => {
  const { stops: [stop], countdown } = routeStops([departure('a', 52)], NOW, DESTINATION);
  const destinationLeft = LINE.labelRight - destinationWidth(DESTINATION);
  assert.ok(countdown.x + countdownWidth(countdown.text) / 2 <= destinationLeft - 10);
  assert.ok(countdown.x < stop.x);
  // Nearer, with room to spare, it stays over its dot.
  assert.equal(routeStops([departure('a', 30)], NOW, DESTINATION).countdown.x, at(30));
});

test('bunched buses stay two marks, spread about their times rather than pushed later', () => {
  const stops = stopsOf([departure('late', 9, { scheduled: min(5), delay: 4 }), departure('on-time', 9.4)]);
  const [first, second] = stops;
  assert.ok(second.x - first.x >= DOT_R + RING_R + 2.5 + MARK_GAP - 1e-9, 'the dot and the ring do not touch');
  assert.ok(Math.abs((first.x + second.x) / 2 - (at(9) + at(9.4)) / 2) < 1e-9, 'the pair stays centred on its times');
  // A cancellation on the spot of the bus that runs instead.
  const [gone, running] = stopsOf([departure('x', 1, { cancelled: true }), departure('a', 1)]);
  assert.ok(running.x - gone.x >= DOT_R + RING_R + 2.5 + MARK_GAP - 1e-9);
  assert.ok(gone.x >= LINE.x0, 'nothing is drawn before now');
});

test('the spread moves each mark as little as the gaps allow', () => {
  assert.deepEqual(spread([0, 100, 200], [10, 10], 0, 1000), [0, 100, 200], 'marks already apart do not move');
  assert.deepEqual(spread([50, 50, 50], [10, 10], 0, 1000), [40, 50, 60], 'a convoy spreads about its time');
  assert.deepEqual(spread([0, 0], [10], 0, 1000), [0, 10], 'but not before the start of the line');
  assert.deepEqual(spread([100, 100], [10], 0, 105), [95, 105], 'nor past its end');
  assert.deepEqual(spread([], [], 0, 1000), []);
});

test('the train rhythm is one ring per departure in the hour, cancellations kept, bunching spread', () => {
  const beats = rhythm([departure('a', 5), departure('b', 15, { cancelled: true }), departure('c', 75)], NOW);
  assert.deepEqual(beats.map(beat => [beat.id, beat.minutes, beat.cancelled, beat.x]), [['a', 5, false, at(5)], ['b', 15, true, at(15)]]);
  const bunched = rhythm([departure('a', 10), departure('b', 10.5, { cancelled: true }), departure('c', 11)], NOW);
  for (let index = 1; index < bunched.length; index += 1) assert.ok(bunched[index].x - bunched[index - 1].x >= 2 * (RING_R + 2.5) + MARK_GAP - 1e-9);
});

// Every board at once: a few thousand random ones, bunched, cancelled, late and
// leaving now, each checked for the faults above. A seeded generator, so a
// failure is the same failure on the next run.
test('no board puts a mark on a mark, a word on a word, or either on the badge, the destination or the edge', () => {
  let seed = 7;
  const random = () => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed / 2_147_483_648; };
  const destinations = ['NØRREPORT →', 'KOKKEDAL →', 'LYNGBY →'];
  for (let round = 0; round < 3000; round += 1) {
    const count = 1 + Math.floor(random() * 9);
    // Clustered on purpose: half the boards put every bus in ten minutes.
    const span = random() < 0.5 ? 10 : 62;
    const board = Array.from({ length: count }, (_, index) => {
      const minutes = Math.round(random() * span * 10) / 10;
      const delay = random() < 0.25 ? 1 + Math.floor(random() * 15) : 0;
      return departure('d' + index, minutes, { cancelled: random() < 0.2, scheduled: min(minutes - delay), delay });
    });
    const destination = destinations[round % destinations.length];
    const { stops, countdown } = routeStops(board, NOW, destination);
    const where = 'board ' + round + ': ' + JSON.stringify(board.map(entry => [(entry.expected - NOW) / 60_000, entry.cancelled, entry.delay]));
    const outer = stop => stop.next ? DOT_R : RING_R + 2.5;
    for (let index = 1; index < stops.length; index += 1) {
      assert.ok(stops[index].x - stops[index - 1].x >= outer(stops[index]) + outer(stops[index - 1]) + MARK_GAP - 1e-6, 'marks touch on ' + where);
    }
    for (const stop of stops) assert.ok(stop.x >= LINE.x0 - 1e-6 && stop.x + outer(stop) <= LINE.end, 'a mark is off the line on ' + where);
    const shown = stops.filter(stop => stop.showLabel);
    const half = stop => (stop.next ? 90 : 74) / 2;
    assert.ok(stops.every(stop => !stop.next || stop.showLabel), 'the next time is hidden on ' + where);
    for (const stop of shown) assert.ok(stop.labelX - half(stop) >= LINE.barX + 10 && stop.labelX + half(stop) <= LINE.end - 10, 'a time is on the badge or the edge on ' + where);
    for (let index = 0; index < shown.length; index += 1) for (const other of shown.slice(index + 1)) {
      assert.ok(Math.abs(shown[index].labelX - other.labelX) >= half(shown[index]) + half(other), 'two times overprint on ' + where);
    }
    if (countdown) {
      const width = countdownWidth(countdown.text);
      assert.ok(countdown.x - width / 2 >= LINE.barX + 10, 'the countdown is on the badge on ' + where);
      assert.ok(countdown.x + width / 2 <= LINE.labelRight - destinationWidth(destination) - 10, 'the countdown is on the destination on ' + where);
    }
  }
});
