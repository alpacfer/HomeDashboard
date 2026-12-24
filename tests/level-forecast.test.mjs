import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLevel, CYCLE_SECONDS, stepLevel, WISHES, HOURS, HOT, COLUMN_WIDTH, weekSink, CROSSINGS, TALLER } from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { demo, play, BUS_WISHES, HOUR_SETS, playHours } from './helpers/level-world.mjs';

test('every kind of forecast hour is clean, and each comes up by itself in its own weather', () => {
  // The obstacles' own wishes are played over the same hours in level-bag.test.mjs.
  playHours(Object.keys(WISHES).filter(key => !BUS_WISHES.includes(key) && key !== 'obstacle'));
  // Left to roll, each comes up on hours with its weather.
  const rolled = new Set();
  for (const hours of HOUR_SETS) {
    for (let seed = 1; seed <= 12; seed++) {
      const level = createLevel(seed);
      for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
        stepLevel(level, 1 / 30, { ...NO_FACTS, hours });
        for (const prop of level.props) rolled.add(prop.kind);
      }
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'boat', 'slope', 'thermal']) assert.ok(rolled.has(kind), kind + ' by itself');
  assert.ok(HOURS.length >= 12 && HOT === 23);
});

test('a wish for an hour its weather does not allow is not granted', () => {
  const hours = [[30, 'clear'], [28, 'clear'], [26, 'clear'], [27, 'clear'], [25, 'clear'], [24, 'clear']].map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: false }));
  const level = createLevel(5);
  level.wish = { hour: 'pond' };
  for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) stepLevel(level, 1 / 30, { ...NO_FACTS, hours });
  assert.ok(!level.props.some(prop => prop.kind === 'pond'), 'no pond on a hot day');
});

// Weeks that between them have every weather a column's top has a look for,
// days alike side by side, and much warmer days to get up to.
const WEEK_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const WEEKS = [
  [[6, 'clear'], [6, 'clear'], [7, 'snow'], [14, 'rain'], [3, 'clear'], [3, 'clear'], [9, 'cloudy']],
  [[2, 'snow'], [12, 'clear'], [12, 'clear'], [4, 'snow'], [20, 'clear'], [8, 'rain'], [8, 'partly']],
  [[10, 'rain'], [10, 'rain'], [25, 'clear'], [9, 'clear'], [9, 'clear'], [15, 'snow'], [1, 'clear']],
].map(list => list.map(([high, kind], index) => ({ label: WEEK_LABELS[index], high, low: high - 6, kind })));

test('every way across the week is clean, each column is up before she is on it, and each comes up by itself', () => {
  const seen = new Set();
  const look = level => {
    for (const prop of level.props) seen.add(prop.kind + (prop.kind === 'summit' ? ' ' + prop.what : ''));
    seen.add('pose ' + level.pose);
    // The column she is on, or coming down onto, has risen out of the water.
    for (const piece of level.grounds) {
      if (piece.skin !== 'column') continue;
      const target = level.jump ? level.jump.x1 : level.x;
      if ((level.x >= piece.x && level.x < piece.x + piece.w) || (target >= piece.x && target < piece.x + piece.w)) {
        assert.equal(weekSink(level, piece.x + COLUMN_WIDTH / 2), 0, 'a column still in the water under her');
      }
    }
  };
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => ['crossing', 'taller', 'glider'].includes(key))) {
    for (const name of names) {
      for (const [set, days] of WEEKS.entries()) {
        for (const seed of [1, 2]) {
          const { level } = play({ ...demo(), days }, seed, CYCLE_SECONDS + 5, 1 / 30, { [key]: name }, look);
          assert.equal(level.faults, 0, key + ' ' + name + ', week ' + set + ', seed ' + seed);
        }
      }
    }
  }
  for (const kind of ['summit parasol', 'summit snowcap', 'summit waterfall', 'summit picnic', 'summit lighthouse', 'rope', 'serpent', 'whale', 'bunting', 'glider', 'pose arch', 'pose glide', 'pose lift']) {
    assert.ok(seen.has(kind), kind);
  }
  const rolled = new Set();
  for (const days of WEEKS) {
    for (let seed = 1; seed <= 12; seed++) {
      const level = createLevel(seed);
      for (let t = 0; t < CYCLE_SECONDS; t += 1 / 30) {
        stepLevel(level, 1 / 30, { ...NO_FACTS, days });
        for (const prop of level.props) rolled.add(prop.kind);
      }
    }
  }
  for (const kind of ['rope', 'serpent', 'whale', 'glider']) assert.ok(rolled.has(kind), kind + ' by itself');
  assert.ok(CROSSINGS.length === 3 && TALLER.length === 2);
});
