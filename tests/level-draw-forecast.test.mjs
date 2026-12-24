import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windDrift } from '../lib/level/draw.ts';
import { CYCLE_SECONDS, LEVEL_WIDTH } from '../lib/level/world.ts';
import { NO_FACTS } from '../lib/level/facts.ts';
import { demo, wintry, palette, watch, paletteOnly } from './helpers/level-draw.mjs';

test('the wind leans the rain and snow its way, and no further than a slant', () => {
  assert.equal(windDrift(NO_FACTS), -0.3, 'with no wind known, the old gentle lean');
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 30, gust: 40, across: 30 } }), 1.2);
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 30, gust: 40, across: -30 } }), -1.2);
  assert.equal(windDrift({ ...NO_FACTS, wind: { speed: 5, gust: 5, across: 0 } }), 0);
  // A gale draws on the palette, with every frame painted.
  const gale = { ...wintry, wind: { speed: 16, gust: 24, across: -14 }, outfit: 'wind' };
  watch(gale, 'day', 8, 0.7, (frame, level, t) => {
    for (let i = 0; i < frame.data.length; i += 4) {
      if (!palette.has(frame.data[i] + ',' + frame.data[i + 1] + ',' + frame.data[i + 2])) assert.fail('a gale at ' + t.toFixed(1) + ' s');
    }
  });
});

test('every kind of forecast hour is drawn from the palette, by day and by night', () => {
  const sets = [
    [[-6, 'clear'], [-2, 'clear'], [30, 'clear'], [26, 'partly'], [8, 'cloudy'], [4, 'overcast']],
    [[3, 'heavy-rain'], [1, 'snow'], [-1, 'snow'], [10, 'rain'], [30, 'clear'], [-5, 'clear']],
  ].map(list => list.map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: index > 3 })));
  const kinds = new Set();
  for (const hours of sets) {
    for (const wish of [{ hour: 'pond', drop: 'ski' }, { hour: 'icicles', rise: 'thermal' }, { hour: 'cart' }, { hour: 'sprinkler' }, { hour: 'clouds' }, { hour: 'boat' }, { hour: 'snowball' }]) {
      watch({ ...demo, hours }, 'day', CYCLE_SECONDS, 0.25, (frame, level, t) => {
        // Only while the hours are on screen.
        if (!level.props.some(prop => prop.kind === 'gate' && Math.abs(prop.x - level.x) < LEVEL_WIDTH)) return;
        for (const prop of level.props) kinds.add(prop.kind);
        paletteOnly(frame, JSON.stringify(wish) + ' at ' + t.toFixed(1) + ' s');
      }, wish);
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'flood', 'boat', 'slope', 'thermal']) assert.ok(kinds.has(kind), kind);
});
